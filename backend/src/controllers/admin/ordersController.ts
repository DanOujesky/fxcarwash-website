import { Request, Response } from "express";
import Stripe from "stripe";
import type { Prisma, ShippingStatus } from "@prisma/client";
import { prisma } from "../../config/db.js";
import { logger } from "../../utils/logger.js";
import { logAudit } from "../../utils/audit.js";
import { ensureInvoice, fulfillOrder, loadOrder, nextCreditNoteNumber, giftVoucherAttachment } from "../../services/orderService.js";
import { sendCompletionMails } from "../../services/orderProcessing.js";
import { renderCreditNotePdf } from "../../services/invoiceService.js";
import {
  sendInvoiceCopyEmail,
  sendReadyForPickupEmail,
  sendRefundEmail,
  sendShippedEmail,
} from "../../mails/orderMails.js";

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY as string);

const PAGE_SIZE = 25;

const customerName = (o: { customerFirstName: string | null; customerLastName: string | null; user?: { firstName: string; lastName: string } | null }) =>
  `${o.customerFirstName ?? o.user?.firstName ?? ""} ${o.customerLastName ?? o.user?.lastName ?? ""}`.trim();

/** GET /admin/orders – seznam s hledáním a filtry */
export const listOrders = async (req: Request, res: Response) => {
  const q = String(req.query.q ?? "").trim();
  const status = String(req.query.status ?? "");
  const shipping = String(req.query.shipping ?? "");
  const problems = req.query.problems === "1";
  const from = req.query.from ? new Date(String(req.query.from)) : null;
  const to = req.query.to ? new Date(String(req.query.to)) : null;
  const page = Math.max(1, Number(req.query.page) || 1);

  const where: Prisma.OrderWhereInput = { status: { not: "PENDING" } };
  const and: Prisma.OrderWhereInput[] = [];
  if (q) {
    const num = Number(q.replace(/\s/g, ""));
    and.push({
      OR: [
        { orderFullNumber: { contains: q, mode: "insensitive" } },
        ...(Number.isFinite(num) && num > 0 ? [{ orderIdentifier: num }] : []),
        { customerEmail: { contains: q, mode: "insensitive" } },
        { customerLastName: { contains: q, mode: "insensitive" } },
        { customerFirstName: { contains: q, mode: "insensitive" } },
        { companyName: { contains: q, mode: "insensitive" } },
        { items: { some: { OR: [{ cardNumber: q }, { assignedCards: { has: q } }] } } },
      ],
    });
  }
  if (status) and.push({ status: status as any });
  if (shipping) and.push({ shippingStatus: shipping as ShippingStatus });
  if (problems) and.push({ items: { some: { fulfillment: { not: "DONE" } } } });
  if (from && !isNaN(+from)) and.push({ createdAt: { gte: from } });
  if (to && !isNaN(+to)) and.push({ createdAt: { lte: new Date(+to + 24 * 3600 * 1000 - 1) } });
  if (and.length) where.AND = and;

  const [total, rows, problemCount, toShipCount] = await Promise.all([
    prisma.order.count({ where }),
    prisma.order.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      select: {
        id: true,
        orderIdentifier: true,
        orderFullNumber: true,
        createdAt: true,
        totalPrice: true,
        refundedAmount: true,
        status: true,
        shippingStatus: true,
        customerFirstName: true,
        customerLastName: true,
        customerEmail: true,
        companyName: true,
        user: { select: { firstName: true, lastName: true, email: true } },
        items: { select: { name: true, quantity: true, delivery: true, shipping: true, fulfillment: true } },
      },
    }),
    prisma.order.count({ where: { status: { not: "PENDING" }, items: { some: { fulfillment: { not: "DONE" } } } } }),
    prisma.order.count({ where: { status: "PAID", shippingStatus: "PENDING" } }),
  ]);

  res.json({
    page,
    pageSize: PAGE_SIZE,
    total,
    counts: { problems: problemCount, toShip: toShipCount },
    orders: rows.map((o) => ({
      id: o.id,
      orderIdentifier: o.orderIdentifier,
      orderFullNumber: o.orderFullNumber,
      createdAt: o.createdAt,
      totalPrice: o.totalPrice,
      refundedAmount: o.refundedAmount,
      status: o.status,
      shippingStatus: o.shippingStatus,
      customerName: customerName(o),
      customerEmail: o.customerEmail ?? o.user.email,
      companyName: o.companyName,
      summary: o.items.map((i) => `${i.quantity > 1 ? `${i.quantity}× ` : ""}${i.name}`).join(", "),
      pickup: o.items.some((i) => i.delivery && i.shipping === "op"),
      hasProblem: o.items.some((i) => i.fulfillment !== "DONE"),
    })),
  });
};

/** GET /admin/orders/:id – detail */
export const getOrder = async (req: Request, res: Response) => {
  const order = await prisma.order.findUnique({
    where: { id: String(req.params.id) },
    include: {
      items: true,
      user: { select: { id: true, firstName: true, lastName: true, email: true, phone: true, discount: true, deletedAt: true } },
      creditNotes: { select: { id: true, number: true, amount: true, reason: true, createdAt: true } },
    },
  });
  if (!order || order.status === "PENDING") return res.status(404).json({ error: "Objednávka nenalezena" });
  const { invoicePdf, ...rest } = order;
  res.json({ order: { ...rest, hasInvoice: !!invoicePdf, customerName: customerName(order), customerEmail: order.customerEmail ?? order.user.email } });
};

/** GET /admin/orders/:id/invoice – PDF faktury */
export const downloadInvoice = async (req: Request, res: Response) => {
  const order = await loadOrder(String(req.params.id));
  if (!order || order.status === "PENDING") return res.status(404).json({ error: "Objednávka nenalezena" });
  try {
    const pdf = await ensureInvoice(order);
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `inline; filename="faktura-${order.orderFullNumber}.pdf"`);
    res.send(pdf);
  } catch (err: any) {
    logger.error({ err: err?.message }, "Fakturu se nepodařilo vygenerovat");
    res.status(500).json({ error: "Fakturu se nepodařilo vygenerovat" });
  }
};

/** POST /admin/orders/:id/resend-invoice */
export const resendInvoice = async (req: Request, res: Response) => {
  const order = await loadOrder(String(req.params.id));
  if (!order || order.status === "PENDING") return res.status(404).json({ error: "Objednávka nenalezena" });
  try {
    const pdf = await ensureInvoice(order);
    await sendInvoiceCopyEmail(order, pdf);
    await logAudit(req, "order.invoice_resent", "order", order.id, { orderIdentifier: order.orderIdentifier });
    res.json({ success: true, message: `Faktura odeslána na ${order.customerEmail ?? order.user.email}` });
  } catch (err: any) {
    res.status(500).json({ error: err?.message ?? "Fakturu se nepodařilo odeslat" });
  }
};

/** POST /admin/orders/:id/fulfill – zopakovat vyřízení (přiřazení karet / dobití) */
export const retryFulfillment = async (req: Request, res: Response) => {
  const id = String(req.params.id);
  try {
    const { failures, completedNow } = await fulfillOrder(id);
    await logAudit(req, "order.fulfill_retry", "order", id, { failures: failures.map((f) => f.error) });
    const customerNotified = completedNow && (await sendCompletionMails(id)).customerNotified;
    if (failures.length) {
      return res.status(409).json({ error: failures.map((f) => `${f.itemName}: ${f.error}`).join(" · "), failures });
    }
    res.json({
      success: true,
      message: !completedNow
        ? "Objednávka už byla vyřízená."
        : customerNotified
          ? "Objednávka je vyřízená, zákazník dostal e-mail s fakturou."
          : "Objednávka je vyřízená, ale e-mail zákazníkovi se nepodařilo odeslat.",
    });
  } catch (err: any) {
    res.status(400).json({ error: err?.message ?? "Vyřízení se nezdařilo" });
  }
};

/** POST /admin/orders/:id/shipping – stav doručení */
export const updateShipping = async (req: Request, res: Response) => {
  const id = String(req.params.id);
  const status = String(req.body.status) as ShippingStatus;
  const trackingNumber = typeof req.body.trackingNumber === "string" ? req.body.trackingNumber.trim().slice(0, 40) : undefined;
  const notify = req.body.notify !== false;

  if (!["PENDING", "SHIPPED", "READY_FOR_PICKUP", "DELIVERED"].includes(status)) {
    return res.status(400).json({ error: "Neplatný stav" });
  }

  const order = await loadOrder(id);
  if (!order || order.status === "PENDING") return res.status(404).json({ error: "Objednávka nenalezena" });
  if (order.shippingStatus === "NOT_REQUIRED") return res.status(400).json({ error: "Objednávka neobsahuje fyzickou kartu" });
  if (status !== "PENDING" && !order.refundedAmount && order.items.some((i) => i.delivery && i.fulfillment !== "DONE")) {
    return res.status(400).json({ error: "Objednávka ještě nemá přiřazené všechny karty. Nejdřív ji dokončete tlačítkem „Zkusit znovu“." });
  }

  const now = new Date();
  const updated = await prisma.order.update({
    where: { id },
    data: {
      shippingStatus: status,
      ...(trackingNumber !== undefined ? { trackingNumber: trackingNumber || null } : {}),
      ...(status === "SHIPPED" ? { shippedAt: now } : {}),
      ...(status === "READY_FOR_PICKUP" ? { readyAt: now } : {}),
      ...(status === "DELIVERED" ? { deliveredAt: now } : {}),
      ...(status === "SHIPPED" && order.status === "PAID" ? { status: "SHIPPED" } : {}),
    },
    include: { items: true, user: true },
  });

  let mailInfo = "";
  if (notify && (status === "SHIPPED" || status === "READY_FOR_PICKUP")) {
    try {
      if (status === "SHIPPED") await sendShippedEmail(updated);
      else await sendReadyForPickupEmail(updated);
      mailInfo = " Zákazník dostal e-mail.";
    } catch (err: any) {
      mailInfo = ` E-mail se nepodařilo odeslat: ${err?.message}`;
    }
  }

  await logAudit(req, "order.shipping", "order", id, { status, trackingNumber, notified: notify });
  res.json({ success: true, message: `Stav uložen.${mailInfo}` });
};

/** PATCH /admin/orders/:id/note – interní poznámka */
export const updateOrderNote = async (req: Request, res: Response) => {
  const id = String(req.params.id);
  const adminNote = typeof req.body.adminNote === "string" ? req.body.adminNote.slice(0, 2000) : null;
  await prisma.order.update({ where: { id }, data: { adminNote } });
  await logAudit(req, "order.note", "order", id);
  res.json({ success: true });
};

/** POST /admin/orders/:id/refund – vrácení peněz přes Stripe + dobropis */
export const refundOrder = async (req: Request, res: Response) => {
  const id = String(req.params.id);
  const amount = Math.round(Number(req.body.amount));
  const reason = String(req.body.reason ?? "").trim().slice(0, 300);
  const notify = req.body.notify !== false;

  const order = await loadOrder(id);
  if (!order || order.status === "PENDING") return res.status(404).json({ error: "Objednávka nenalezena" });

  const refundable = order.totalPrice - order.refundedAmount;
  if (!Number.isFinite(amount) || amount <= 0) return res.status(400).json({ error: "Zadejte částku k vrácení" });
  if (amount > refundable) return res.status(400).json({ error: `Vrátit lze nejvýše ${refundable} Kč` });
  if (!reason) return res.status(400).json({ error: "Uveďte důvod vrácení (zobrazí se na dobropisu)" });

  let paymentIntent = order.stripePaymentIntent;
  try {
    if (!paymentIntent && order.stripeId) {
      const session = await stripe.checkout.sessions.retrieve(order.stripeId);
      paymentIntent = typeof session.payment_intent === "string" ? session.payment_intent : session.payment_intent?.id ?? null;
    }
    if (!paymentIntent) return res.status(400).json({ error: "K objednávce chybí platba ve Stripe" });

    const refund = await stripe.refunds.create(
      { payment_intent: paymentIntent, amount: amount * 100, metadata: { orderId: id, reason } },
      { idempotencyKey: `refund-${id}-${order.refundedAmount}-${amount}` },
    );

    const note = await prisma.$transaction(async (tx) => {
      const num = await nextCreditNoteNumber(tx);
      const created = await tx.creditNote.create({
        data: { ...num, orderId: id, amount, reason, stripeRefundId: refund.id, actorId: req.user?.id ?? null },
      });
      const newRefunded = order.refundedAmount + amount;
      await tx.order.update({
        where: { id },
        data: {
          refundedAmount: newRefunded,
          stripePaymentIntent: paymentIntent,
          ...(newRefunded >= order.totalPrice ? { status: "REFUNDED" } : {}),
        },
      });
      return created;
    });

    const pdf = await renderCreditNotePdf(order, note);
    await prisma.creditNote.update({ where: { id: note.id }, data: { pdf: new Uint8Array(pdf) } });

    let mailInfo = "";
    if (notify) {
      try {
        await sendRefundEmail(order, note, pdf);
        mailInfo = " Zákazník dostal e-mail s dobropisem.";
      } catch (err: any) {
        mailInfo = ` E-mail se nepodařilo odeslat: ${err?.message}`;
      }
    }

    await logAudit(req, "order.refund", "order", id, { amount, reason, creditNote: note.number, stripeRefundId: refund.id });
    res.json({
      success: true,
      message: `Vráceno ${amount} Kč, dobropis ${note.number}.${mailInfo} Nezapomeňte případně odečíst kredit z karty zákazníka.`,
    });
  } catch (err: any) {
    logger.error({ err: err?.message, orderId: id }, "Vrácení platby selhalo");
    res.status(500).json({ error: `Vrácení se nezdařilo: ${err?.message ?? "neznámá chyba"}` });
  }
};

/** GET /admin/credit-notes/:id/pdf */
export const downloadCreditNote = async (req: Request, res: Response) => {
  const note = await prisma.creditNote.findUnique({ where: { id: String(req.params.id) } });
  if (!note) return res.status(404).json({ error: "Dobropis nenalezen" });
  let pdf: Buffer | null = note.pdf ? Buffer.from(note.pdf) : null;
  if (!pdf) {
    const order = await loadOrder(note.orderId);
    if (!order) return res.status(404).json({ error: "Objednávka nenalezena" });
    const fresh = await renderCreditNotePdf(order, note);
    await prisma.creditNote.update({ where: { id: note.id }, data: { pdf: new Uint8Array(fresh) } });
    pdf = fresh;
  }
  res.setHeader("Content-Type", "application/pdf");
  res.setHeader("Content-Disposition", `inline; filename="dobropis-${note.number}.pdf"`);
  res.send(pdf);
};

/** GET /admin/orders/:id/gift-vouchers – dárkové poukazy k objednávce (PDF) */
export const downloadGiftVouchers = async (req: Request, res: Response) => {
  const order = await loadOrder(String(req.params.id));
  if (!order) return res.status(404).json({ error: "Objednávka nenalezena" });
  try {
    const file = await giftVoucherAttachment(order);
    if (!file) return res.status(404).json({ error: "K objednávce zatím nejsou přiřazené dárkové karty." });
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `inline; filename="${file.filename}"`);
    res.send(file.content);
  } catch (err: any) {
    logger.error({ err: err?.message }, "Dárkový poukaz se nepodařilo vygenerovat");
    res.status(500).json({ error: "Dárkový poukaz se nepodařilo vygenerovat" });
  }
};
