import { Request, Response } from "express";
import { prisma } from "../../config/db.js";
import { logger } from "../../utils/logger.js";
import { logAudit } from "../../utils/audit.js";
import { splitVat } from "../../services/invoiceService.js";
import { LOW_STOCK_THRESHOLD } from "../../constants/products.js";

const PAID = { notIn: ["PENDING", "CANCELLED"] as ("PENDING" | "CANCELLED")[] };

/* ================================ přehled ================================ */

/** GET /admin/stats */
export const getAdminStats = async (_req: Request, res: Response) => {
  try {
    const since = new Date();
    since.setDate(1);
    since.setHours(0, 0, 0, 0);
    since.setMonth(since.getMonth() - 11);

    const [cardGroups, orderAgg, ordersPaidCount, refundedCount, usersTotal, newUsers, toShip, problems, waitlist, creditAgg, monthlyRaw, topupAgg, newCardAgg] =
      await Promise.all([
        prisma.card.groupBy({ by: ["status"], _count: true }),
        prisma.order.aggregate({ where: { status: PAID }, _sum: { totalPrice: true, refundedAmount: true }, _count: true, _avg: { totalPrice: true } }),
        prisma.order.count({ where: { status: { in: ["PAID", "SHIPPED"] } } }),
        prisma.order.count({ where: { status: "REFUNDED" } }),
        prisma.user.count({ where: { deletedAt: null } }),
        prisma.user.count({ where: { deletedAt: null, createdAt: { gte: new Date(Date.now() - 30 * 24 * 3600 * 1000) } } }),
        prisma.order.count({ where: { status: "PAID", shippingStatus: "PENDING" } }),
        prisma.order.count({ where: { status: { notIn: ["PENDING", "REFUNDED"] }, items: { some: { fulfillment: { not: "DONE" } } } } }),
        prisma.cardWaitlist.count(),
        prisma.creditLog.aggregate({ where: { type: "ORDER" }, _sum: { amount: true } }),
        prisma.$queryRaw<{ month: Date; revenue: bigint; orders: bigint }[]>`
          SELECT date_trunc('month', "createdAt" AT TIME ZONE 'Europe/Prague') AS month,
                 SUM("totalPrice" - "refundedAmount")::bigint AS revenue,
                 COUNT(*)::bigint AS orders
          FROM "Order"
          WHERE "status" NOT IN ('PENDING', 'CANCELLED') AND "createdAt" >= ${since}
          GROUP BY 1 ORDER BY 1`,
        prisma.orderItem.aggregate({ where: { delivery: false, order: { status: PAID } }, _sum: { price: true }, _count: true }),
        prisma.orderItem.aggregate({ where: { delivery: true, order: { status: PAID } }, _sum: { quantity: true } }),
      ]);

    const cards = { inStock: 0, assigned: 0, blocked: 0, lost: 0, total: 0 };
    for (const g of cardGroups) {
      cards.total += g._count;
      if (g.status === "IN_STOCK") cards.inStock = g._count;
      if (g.status === "ASSIGNED") cards.assigned = g._count;
      if (g.status === "BLOCKED") cards.blocked = g._count;
      if (g.status === "LOST") cards.lost = g._count;
    }
    const freeCards = await prisma.card.count({ where: { status: "IN_STOCK", userId: null } });

    // 12 měsíců včetně prázdných
    const months: { month: string; revenue: number; orders: number }[] = [];
    for (let i = 0; i < 12; i++) {
      const d = new Date(since);
      d.setMonth(since.getMonth() + i);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
      const row = monthlyRaw.find((r) => {
        const m = new Date(r.month);
        return m.getFullYear() === d.getFullYear() && m.getMonth() === d.getMonth();
      });
      months.push({ month: key, revenue: Number(row?.revenue ?? 0), orders: Number(row?.orders ?? 0) });
    }

    const recent = await prisma.order.findMany({
      where: { status: { not: "PENDING" } },
      take: 8,
      orderBy: { createdAt: "desc" },
      select: { id: true, orderIdentifier: true, totalPrice: true, status: true, shippingStatus: true, createdAt: true, customerFirstName: true, customerLastName: true, user: { select: { email: true } } },
    });

    const revenue = (orderAgg._sum.totalPrice ?? 0) - (orderAgg._sum.refundedAmount ?? 0);

    res.json({
      cards: { ...cards, free: freeCards, lowStock: freeCards <= LOW_STOCK_THRESHOLD },
      orders: {
        total: orderAgg._count,
        paid: ordersPaidCount,
        refunded: refundedCount,
        revenue,
        avgOrder: Math.round(orderAgg._avg.totalPrice ?? 0),
        toShip,
        problems,
      },
      users: { total: usersTotal, newLast30Days: newUsers },
      waitlist,
      credit: {
        issued: creditAgg._sum.amount ?? 0,
        topups: topupAgg._count,
        topupRevenue: topupAgg._sum.price ?? 0,
        cardsSold: newCardAgg._sum.quantity ?? 0,
      },
      monthly: months,
      recentOrders: recent.map((o) => ({
        id: o.id,
        orderIdentifier: o.orderIdentifier,
        totalPrice: o.totalPrice,
        status: o.status,
        shippingStatus: o.shippingStatus,
        createdAt: o.createdAt,
        customer: `${o.customerFirstName ?? ""} ${o.customerLastName ?? ""}`.trim() || o.user.email,
      })),
    });
  } catch (error: any) {
    logger.error({ error: error?.message }, "getAdminStats error");
    res.status(500).json({ error: "Chyba serveru" });
  }
};

/* ================================ exporty ================================ */

const csvCell = (v: unknown) => {
  const s = v === null || v === undefined ? "" : String(v);
  return /[";\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
const num = (n: number) => n.toFixed(2).replace(".", ",");
const d = (x: Date) => x.toLocaleDateString("cs-CZ", { timeZone: "Europe/Prague" });

function sendCsv(res: Response, filename: string, header: string[], rows: unknown[][]) {
  // Středník + BOM = správné otevření v českém Excelu
  const body = [header, ...rows].map((r) => r.map(csvCell).join(";")).join("\r\n");
  res.setHeader("Content-Type", "text/csv; charset=utf-8");
  res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
  res.send("﻿" + body);
}

function range(req: Request) {
  const from = req.query.from ? new Date(String(req.query.from)) : new Date(new Date().getFullYear(), 0, 1);
  const toRaw = req.query.to ? new Date(String(req.query.to)) : new Date();
  const to = new Date(toRaw.getFullYear(), toRaw.getMonth(), toRaw.getDate(), 23, 59, 59, 999);
  return { from, to };
}

/** GET /admin/export/orders.csv */
export const exportOrders = async (req: Request, res: Response) => {
  const { from, to } = range(req);
  const orders = await prisma.order.findMany({
    where: { status: { not: "PENDING" }, createdAt: { gte: from, lte: to } },
    orderBy: { createdAt: "asc" },
    include: { items: true, user: { select: { email: true, firstName: true, lastName: true } } },
  });
  await logAudit(req, "export.orders", null, null, { from, to, count: orders.length });
  sendCsv(
    res,
    `objednavky_${from.toISOString().slice(0, 10)}_${to.toISOString().slice(0, 10)}.csv`,
    ["Datum", "Číslo objednávky", "Faktura", "Stav", "Doručení", "Zákazník", "E-mail", "Telefon", "Firma", "IČ", "Položky", "Karty", "Celkem Kč", "Vráceno Kč"],
    orders.map((o) => [
      d(o.createdAt),
      o.orderIdentifier,
      o.orderFullNumber,
      o.status,
      o.shippingStatus,
      `${o.customerFirstName ?? o.user.firstName} ${o.customerLastName ?? o.user.lastName}`,
      o.customerEmail ?? o.user.email,
      o.phone ?? "",
      o.companyName ?? "",
      o.companyICO ?? "",
      o.items.map((i) => `${i.quantity}× ${i.name}`).join(", "),
      o.items.flatMap((i) => (i.delivery ? i.assignedCards : i.cardNumber ? [i.cardNumber] : [])).join(", "),
      num(o.totalPrice),
      num(o.refundedAmount),
    ]),
  );
};

/** GET /admin/export/invoices.csv – podklad pro účetnictví */
export const exportInvoices = async (req: Request, res: Response) => {
  const { from, to } = range(req);
  const [orders, notes] = await Promise.all([
    prisma.order.findMany({
      where: { status: { not: "PENDING" }, createdAt: { gte: from, lte: to } },
      orderBy: { orderNumberCount: "asc" },
      include: { user: { select: { firstName: true, lastName: true } } },
    }),
    prisma.creditNote.findMany({ where: { createdAt: { gte: from, lte: to } }, orderBy: { numberCount: "asc" }, include: { order: true } }),
  ]);
  const rows: unknown[][] = [];
  for (const o of orders) {
    const v = splitVat(o.totalPrice);
    rows.push([
      "Faktura",
      o.orderFullNumber,
      d(o.invoiceIssuedAt ?? o.createdAt),
      d(o.createdAt),
      o.orderIdentifier,
      o.companyName || `${o.customerFirstName ?? o.user.firstName} ${o.customerLastName ?? o.user.lastName}`,
      o.companyICO ?? "",
      o.companyDIC ?? "",
      num(v.base),
      num(v.vat),
      num(v.gross),
      "Platební karta (Stripe)",
      "",
    ]);
  }
  for (const n of notes) {
    const v = splitVat(n.amount);
    rows.push([
      "Dobropis",
      n.number,
      d(n.createdAt),
      d(n.createdAt),
      n.order.orderIdentifier,
      n.order.companyName || `${n.order.customerFirstName ?? ""} ${n.order.customerLastName ?? ""}`.trim(),
      n.order.companyICO ?? "",
      n.order.companyDIC ?? "",
      num(-v.base),
      num(-v.vat),
      num(-v.gross),
      "Vráceno na kartu (Stripe)",
      n.order.orderFullNumber,
    ]);
  }
  await logAudit(req, "export.invoices", null, null, { from, to, invoices: orders.length, creditNotes: notes.length });
  sendCsv(
    res,
    `doklady_${from.toISOString().slice(0, 10)}_${to.toISOString().slice(0, 10)}.csv`,
    ["Typ", "Číslo dokladu", "Datum vystavení", "DUZP", "VS", "Odběratel", "IČ", "DIČ", "Základ 21 %", "DPH 21 %", "Celkem", "Úhrada", "K faktuře"],
    rows,
  );
};

/** GET /admin/export/customers.csv */
export const exportCustomers = async (req: Request, res: Response) => {
  const users = await prisma.user.findMany({
    where: { deletedAt: null, role: "USER" },
    orderBy: { createdAt: "asc" },
    include: { cards: { select: { number: true } } },
  });
  await logAudit(req, "export.customers", null, null, { count: users.length });
  sendCsv(
    res,
    `zakaznici_${new Date().toISOString().slice(0, 10)}.csv`,
    ["Registrace", "Jméno", "Příjmení", "E-mail", "Telefon", "Adresa", "Město", "PSČ", "Firma", "IČ", "DIČ", "Bonus %", "Souhlas s novinkami", "Karty"],
    users.map((u) => [
      d(u.createdAt),
      u.firstName,
      u.lastName,
      u.email,
      u.phone ?? "",
      u.address ?? "",
      u.city ?? "",
      u.zipCode ?? "",
      u.companyName ?? "",
      u.companyICO ?? "",
      u.companyDIC ?? "",
      u.discount,
      u.marketingConsent ? "ano" : "ne",
      u.cards.map((c) => c.number).join(", "),
    ]),
  );
};

/* ================================ audit log ================================ */

/** GET /admin/audit */
export const listAudit = async (req: Request, res: Response) => {
  const page = Math.max(1, Number(req.query.page) || 1);
  const entityId = req.query.entityId ? String(req.query.entityId) : undefined;
  // Technické značky o průběhu objednávek sem nepatří – historie je o zásazích lidí
  const where = { ...(entityId ? { entityId } : {}), action: { not: { startsWith: "system." } } };
  const [total, entries] = await Promise.all([
    prisma.auditLog.count({ where }),
    prisma.auditLog.findMany({ where, orderBy: { createdAt: "desc" }, skip: (page - 1) * 50, take: 50 }),
  ]);
  res.json({ page, pageSize: 50, total, entries });
};

/* ================================ oznámení ================================ */

const announcementData = (body: any) => {
  const text = String(body.text ?? "").trim().slice(0, 240);
  const linkUrl = String(body.linkUrl ?? "").trim().slice(0, 300) || null;
  const linkLabel = String(body.linkLabel ?? "").trim().slice(0, 40) || null;
  const variant = ["info", "warning", "promo"].includes(body.variant) ? body.variant : "info";
  const startsAt = body.startsAt ? new Date(body.startsAt) : null;
  const endsAt = body.endsAt ? new Date(body.endsAt) : null;
  if (linkUrl && !/^(https?:\/\/|\/)/.test(linkUrl)) throw new Error("Odkaz musí začínat https:// nebo /");
  return { text, linkUrl, linkLabel, variant, isActive: body.isActive !== false, startsAt, endsAt };
};

export const listAnnouncements = async (_req: Request, res: Response) => {
  res.json({ announcements: await prisma.announcement.findMany({ orderBy: { createdAt: "desc" } }) });
};

export const createAnnouncement = async (req: Request, res: Response) => {
  try {
    const data = announcementData(req.body);
    if (!data.text) return res.status(400).json({ error: "Text oznámení je povinný" });
    const a = await prisma.announcement.create({ data });
    await logAudit(req, "announcement.create", "announcement", a.id, { text: a.text });
    res.json({ success: true, announcement: a });
  } catch (err: any) {
    res.status(400).json({ error: err?.message });
  }
};

export const updateAnnouncement = async (req: Request, res: Response) => {
  try {
    const data = announcementData(req.body);
    if (!data.text) return res.status(400).json({ error: "Text oznámení je povinný" });
    const a = await prisma.announcement.update({ where: { id: String(req.params.id) }, data });
    await logAudit(req, "announcement.update", "announcement", a.id, { text: a.text, isActive: a.isActive });
    res.json({ success: true, announcement: a });
  } catch (err: any) {
    res.status(400).json({ error: err?.message });
  }
};

export const deleteAnnouncement = async (req: Request, res: Response) => {
  await prisma.announcement.deleteMany({ where: { id: String(req.params.id) } });
  await logAudit(req, "announcement.delete", "announcement", String(req.params.id));
  res.json({ success: true });
};

/** Veřejné: GET /announcements/active */
export const getActiveAnnouncement = async (_req: Request, res: Response) => {
  const now = new Date();
  const a = await prisma.announcement.findFirst({
    where: {
      isActive: true,
      AND: [{ OR: [{ startsAt: null }, { startsAt: { lte: now } }] }, { OR: [{ endsAt: null }, { endsAt: { gte: now } }] }],
    },
    orderBy: { updatedAt: "desc" },
    select: { id: true, text: true, linkUrl: true, linkLabel: true, variant: true, updatedAt: true },
  });
  res.setHeader("Cache-Control", "public, max-age=60");
  res.json({ announcement: a });
};
