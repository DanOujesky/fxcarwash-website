import Stripe from "stripe";
import { prisma } from "../config/db.js";
import { Request, Response } from "express";
import { logger } from "../utils/logger.js";
import { ensureInvoice, fulfillOrder, giftVoucherAttachment, isStockLow, loadOrder, FulfillmentFailure } from "../services/orderService.js";
import { sendLowStockAlert, sendNewOrderNotification, sendOrderConfirmation } from "../mails/orderMails.js";

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!);

type PendingItem = {
  productId: string | null;
  name: string;
  price: number;
  credit: number | null;
  quantity: number;
  delivery: boolean;
  cardNumber: string | null;
  shipping: string | null;
  giftTo?: string | null;
  giftFrom?: string | null;
  giftMessage?: string | null;
};

export const handleStripeWebhook = async (req: Request, res: Response) => {
  const sig = req.headers["stripe-signature"];
  let event: Stripe.Event;

  try {
    event = stripe.webhooks.constructEvent(req.body, sig as string, process.env.STRIPE_WEBHOOK_SECRET!);
  } catch (err: any) {
    logger.warn({ err: err.message }, "Stripe webhook – neplatný podpis");
    return res.status(400).send(`Webhook Error: ${err.message}`);
  }

  // Nezaplacené (vypršelé) checkouty uklidíme
  if (event.type === "checkout.session.expired") {
    const session = event.data.object as Stripe.Checkout.Session;
    await prisma.pendingCheckout.deleteMany({ where: { id: session.id } }).catch(() => undefined);
    return res.json({ received: true });
  }

  if (event.type !== "checkout.session.completed") {
    return res.json({ received: true });
  }

  const session = event.data.object as Stripe.Checkout.Session;
  if (session.payment_status !== "paid") {
    logger.warn({ sessionId: session.id, status: session.payment_status }, "Webhook: session dokončena, ale nezaplacena");
    return res.json({ received: true });
  }

  const metaUserId = session.metadata?.userId;
  if (!metaUserId) {
    logger.error({ sessionId: session.id }, "Webhook: chybí userId v metadata");
    return res.status(400).send("Missing metadata");
  }

  let orderId: string;

  try {
    // Idempotence – Stripe může webhook poslat vícekrát
    const existing = await prisma.order.findUnique({ where: { stripeId: session.id }, select: { id: true } });
    if (existing) {
      logger.info({ sessionId: session.id }, "Webhook: objednávka již zpracována (duplikát)");
      return res.status(200).json({ message: "Already processed" });
    }

    const checkout = await prisma.pendingCheckout.findUnique({ where: { id: session.id } });
    if (!checkout) {
      logger.error({ sessionId: session.id }, "Webhook: PendingCheckout nenalezena");
      return res.status(200).json({ message: "Checkout not found" });
    }
    if (checkout.userId !== metaUserId) {
      logger.error({ sessionId: session.id, metaUserId, checkoutUserId: checkout.userId }, "Webhook: userId neodpovídá checkoutu");
      return res.status(400).send("User mismatch");
    }

    const data = JSON.parse(checkout.data) as Record<string, any> & { items: PendingItem[]; totalPrice: number };
    const user = await prisma.user.findUnique({ where: { id: checkout.userId } });
    if (!user) {
      logger.error({ sessionId: session.id }, "Webhook: uživatel neexistuje");
      return res.status(200).json({ message: "User not found" });
    }

    const paymentIntent = typeof session.payment_intent === "string" ? session.payment_intent : session.payment_intent?.id ?? null;
    const hasDelivery = data.items.some((i) => i.delivery);
    // Kód mohl být mezitím smazán – objednávku i tak založíme (sleva už je v ceně)
    const promoCodeId = data.promoCodeId
      ? (await prisma.promoCode.findUnique({ where: { id: data.promoCodeId }, select: { id: true } }))?.id ?? null
      : null;

    const order = await prisma.$transaction(async (tx) => {
      const yearShort = new Date().getFullYear().toString().slice(-2);
      const fullYear = new Date().getFullYear();

      const lastOrder = await tx.order.findFirst({
        where: { orderFullNumber: { startsWith: `${yearShort}FVE` } },
        orderBy: { orderNumberCount: "desc" },
        select: { orderNumberCount: true },
      });
      const nextNumber = (lastOrder?.orderNumberCount ?? 0) + 1;
      const padded = nextNumber.toString().padStart(4, "0");

      const created = await tx.order.create({
        data: {
          userId: checkout.userId,
          totalPrice: data.totalPrice,
          orderIdentifier: Number(`${fullYear}${padded}`),
          orderNumberCount: nextNumber,
          orderFullNumber: `${yearShort}FVE${padded}`,
          stripeId: session.id,
          stripePaymentIntent: paymentIntent,
          status: "PAID",
          customerFirstName: user.firstName,
          customerLastName: user.lastName,
          customerEmail: user.email,
          shippingStatus: hasDelivery ? "PENDING" : "NOT_REQUIRED",
          promoCodeId,
          promoCodeText: data.promoCodeText ?? null,
          promoDiscount: Number(data.promoDiscount) || 0,
          address: data.address,
          city: data.city,
          zipCode: data.zipCode,
          country: data.country,
          phone: data.phone,
          companyName: data.companyName,
          companyAddress: data.companyAddress,
          companyCity: data.companyCity,
          companyDIC: data.companyDIC,
          companyICO: data.companyICO,
          companyZipCode: data.companyZipCode,
          items: {
            create: data.items.map((item) => ({
              productId: null,
              name: item.name,
              price: item.price,
              credit: item.credit,
              quantity: item.quantity,
              delivery: item.delivery,
              cardNumber: item.cardNumber || null,
              shipping: item.shipping || null,
              giftTo: item.giftTo || null,
              giftFrom: item.giftFrom || null,
              giftMessage: item.giftMessage || null,
            })),
          },
        },
      });

      await tx.pendingCheckout.delete({ where: { id: session.id } });
      return created;
    });
    orderId = order.id;
    logger.info({ orderId, userId: order.userId }, "Objednávka vytvořena (PAID)");
  } catch (err: any) {
    logger.error({ sessionId: session.id, err: err?.message }, "Kritická chyba při vytváření objednávky z webhooku");
    // 500 => Stripe webhook zopakuje
    return res.status(500).send("Internal Server Error");
  }

  // Objednávka je uložená – Stripe už nemusí nic opakovat. Zbytek řešíme sami
  // a případné chyby jsou vidět v administraci (Objednávky → Problémy).
  res.status(200).json({ received: true });

  let failures: FulfillmentFailure[] = [];
  try {
    failures = (await fulfillOrder(orderId)).failures;
  } catch (err: any) {
    logger.error({ orderId, err: err?.message }, "Vyřízení objednávky selhalo");
    failures = [{ itemId: "-", itemName: "Celá objednávka", error: err?.message ?? "Neznámá chyba" }];
  }

  try {
    const order = await loadOrder(orderId);
    if (!order) return;
    const invoice = await ensureInvoice(order);
    const vouchers = await giftVoucherAttachment(order).catch((err) => {
      logger.error({ orderId, err: err?.message }, "Dárkový poukaz se nepodařilo vytvořit");
      return null;
    });

    const results = await Promise.allSettled([
      sendOrderConfirmation(order, invoice, failures, vouchers),
      sendNewOrderNotification(order, invoice, failures),
    ]);
    results.forEach((r, i) => {
      if (r.status === "rejected") logger.error({ orderId, emailIndex: i, error: String(r.reason) }, "Potvrzovací e-mail se nepodařilo odeslat");
    });

    if (order.items.some((i) => i.delivery)) {
      const stock = await isStockLow();
      if (stock.low) await sendLowStockAlert(stock.remaining);
    }
    logger.info({ orderId, failures: failures.length }, "Webhook zpracován");
  } catch (err: any) {
    logger.error({ orderId, err: err?.message }, "Chyba při vystavení faktury nebo odeslání e-mailů");
  }
};
