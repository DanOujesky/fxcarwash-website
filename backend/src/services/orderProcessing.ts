import { prisma } from "../config/db.js";
import { logger } from "../utils/logger.js";
import { sendLowStockAlert, sendNewOrderNotification, sendOrderCompletedEmail, sendOrderConfirmation } from "../mails/orderMails.js";
import { ensureInvoice, fulfillOrder, FullOrder, giftVoucherAttachment, isAutoRetryable, isStockLow, loadOrder } from "./orderService.js";

/**
 * Průběh objednávky si značíme do AuditLogu (entityId = id objednávky). Díky tomu po
 * výpadku nebo restartu serveru poznáme, co ještě chybí, a dokončíme to.
 */
export const ORDER_PAID_EVENT = "system.order_paid";
const CUSTOMER_MAIL_EVENT = "system.mail_customer";
const COMPANY_MAIL_EVENT = "system.mail_company";

const RECOVERY_INTERVAL_MS = 5 * 60_000;
const RECOVERY_WINDOW_MS = 14 * 24 * 3600_000;
/** Čerstvou objednávku může ještě zpracovávat webhook (i v právě končící instanci serveru). */
const RECOVERY_MIN_AGE_MS = 3 * 60_000;

const markDone = (action: string, orderId: string) => prisma.auditLog.create({ data: { action, entityType: "order", entityId: orderId } });

const openItems = (order: FullOrder) =>
  order.items
    .filter((i) => i.fulfillment !== "DONE")
    .map((i) => ({ itemId: i.id, itemName: i.name, error: i.fulfillmentError ?? "Čeká na zpracování" }));

/** Přílohy k e-mailu. Když se některá nepovede, e-mail musí odejít i bez ní. */
async function orderDocuments(order: FullOrder) {
  const fail = (what: string) => (err: any) => {
    logger.error({ orderId: order.id, err: err?.message }, what);
    return null;
  };
  const invoice = await ensureInvoice(order).catch(fail("Fakturu se nepodařilo vystavit"));
  const vouchers = await giftVoucherAttachment(order).catch(fail("Dárkový poukaz se nepodařilo vytvořit"));
  return { invoice, vouchers };
}

/** Potvrzení zákazníkovi a upozornění provozovateli – každý e-mail jen jednou. */
async function sendOrderMails(orderId: string) {
  const sent = await prisma.auditLog.findMany({
    where: { entityId: orderId, action: { in: [CUSTOMER_MAIL_EVENT, COMPANY_MAIL_EVENT] } },
    select: { action: true },
  });
  const missing = [CUSTOMER_MAIL_EVENT, COMPANY_MAIL_EVENT].filter((a) => !sent.some((s) => s.action === a));
  if (!missing.length) return;

  const order = await loadOrder(orderId);
  if (!order) return;
  const failures = openItems(order);
  const { invoice, vouchers } = await orderDocuments(order);

  await Promise.all(
    missing.map(async (action) => {
      try {
        if (action === CUSTOMER_MAIL_EVENT) await sendOrderConfirmation(order, invoice, failures, vouchers);
        else await sendNewOrderNotification(order, invoice, failures);
        await markDone(action, orderId);
      } catch (err: any) {
        logger.error({ orderId, mail: action, err: err?.message }, "E-mail k objednávce se nepodařilo odeslat");
      }
    }),
  );
}

/** Objednávka se dokončila až dodatečně – dáme vědět zákazníkovi i provozovateli. */
export async function sendCompletionMails(orderId: string): Promise<{ customerNotified: boolean }> {
  const order = await loadOrder(orderId);
  if (!order) return { customerNotified: false };
  const { invoice, vouchers } = await orderDocuments(order);
  const [customer, company] = await Promise.allSettled([
    sendOrderCompletedEmail(order, invoice, vouchers),
    sendNewOrderNotification(order, invoice, [], true),
  ]);
  for (const r of [customer, company]) {
    if (r.status === "rejected") logger.error({ orderId, err: String(r.reason) }, "E-mail o dokončení objednávky se nepodařilo odeslat");
  }
  return { customerNotified: customer.status === "fulfilled" };
}

/** Objednávky, které právě zpracovává webhook – automat je nechá být. */
const inProgress = new Set<string>();

/** Zpracování právě zaplacené objednávky (volá webhook ze Stripe). */
export async function processPaidOrder(orderId: string) {
  inProgress.add(orderId);
  await fulfillOrder(orderId).catch((err) => logger.error({ orderId, err: err?.message }, "Vyřízení objednávky selhalo"));
  try {
    await sendOrderMails(orderId);
    const stock = await isStockLow();
    const tookCard = await prisma.orderItem.count({ where: { orderId, delivery: true } });
    if (tookCard && stock.low) await sendLowStockAlert(stock.remaining);
  } catch (err: any) {
    logger.error({ orderId, err: err?.message }, "Chyba při odesílání e-mailů k objednávce");
  } finally {
    inProgress.delete(orderId);
  }
}

/** Dokončí objednávky, u kterých se napoprvé něco nepovedlo. */
export async function recoverOrders(now = Date.now()) {
  const paid = await prisma.auditLog.findMany({
    where: { action: ORDER_PAID_EVENT, createdAt: { gte: new Date(now - RECOVERY_WINDOW_MS), lte: new Date(now - RECOVERY_MIN_AGE_MS) } },
    select: { entityId: true },
    orderBy: { createdAt: "asc" },
  });

  for (const orderId of paid.flatMap((p) => p.entityId ?? [])) {
    if (inProgress.has(orderId)) continue;
    try {
      const order = await prisma.order.findUnique({
        where: { id: orderId },
        select: { status: true, refundedAmount: true, items: { select: { delivery: true, fulfillment: true, fulfillmentError: true, fulfillmentAttempts: true } } },
      });
      if (!order || (order.status !== "PAID" && order.status !== "SHIPPED")) continue;

      const customerKnows = (await prisma.auditLog.count({ where: { entityId: orderId, action: CUSTOMER_MAIL_EVENT } })) > 0;
      // Když se už vracely peníze, rozhoduje o zbytku objednávky člověk
      if (!order.refundedAmount && order.items.some((i) => i.fulfillment !== "DONE" && isAutoRetryable(i))) {
        const { completedNow } = await fulfillOrder(orderId, { auto: true });
        if (completedNow) {
          logger.info({ orderId }, "Objednávka automaticky dokončena");
          // Když zákazník ještě nic nedostal, stačí mu běžné potvrzení níže
          if (customerKnows) await sendCompletionMails(orderId);
        }
      }
      await sendOrderMails(orderId);
    } catch (err: any) {
      logger.error({ orderId, err: err?.message }, "Automatické dokončení objednávky selhalo");
    }
  }
}

/** Spustí pravidelnou kontrolu; vrací funkci pro zastavení. */
export function startOrderRecovery() {
  let busy = false;
  const timer = setInterval(async () => {
    if (busy) return;
    busy = true;
    await recoverOrders().catch((err) => logger.error({ err: err?.message }, "Kontrola nedokončených objednávek selhala"));
    busy = false;
  }, RECOVERY_INTERVAL_MS);
  return () => clearInterval(timer);
}
