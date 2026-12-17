import { Request, Response } from "express";
import type { CardStatus, Prisma } from "@prisma/client";
import { prisma } from "../../config/db.js";
import { logger } from "../../utils/logger.js";
import { returnCardToStock } from "../../services/cardReturn.js";
import { logAudit } from "../../utils/audit.js";
import { adjustCardCredit, createOrUpdateCardInNayax, releaseCardToPool, setCardStatusInNayax } from "../../services/nayaxService.js";

const PAGE_SIZE = 25;

/* ================================ zákazníci ================================ */

/** GET /admin/customers */
export const listCustomers = async (req: Request, res: Response) => {
  const q = String(req.query.q ?? "").trim();
  const page = Math.max(1, Number(req.query.page) || 1);

  const where: Prisma.UserWhereInput = { deletedAt: null };
  if (q) {
    where.OR = [
      { email: { contains: q, mode: "insensitive" } },
      { firstName: { contains: q, mode: "insensitive" } },
      { lastName: { contains: q, mode: "insensitive" } },
      { phone: { contains: q } },
      { companyName: { contains: q, mode: "insensitive" } },
      { companyICO: { contains: q } },
      { cards: { some: { number: q } } },
    ];
  }

  const [total, users] = await Promise.all([
    prisma.user.count({ where }),
    prisma.user.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      select: {
        id: true,
        firstName: true,
        lastName: true,
        email: true,
        phone: true,
        role: true,
        discount: true,
        companyName: true,
        createdAt: true,
        _count: { select: { cards: true } },
      },
    }),
  ]);

  const spent = await prisma.order.groupBy({
    by: ["userId"],
    where: { userId: { in: users.map((u) => u.id) }, status: { notIn: ["PENDING", "CANCELLED"] } },
    _sum: { totalPrice: true, refundedAmount: true },
    _count: true,
  });
  const spentBy = new Map(spent.map((s) => [s.userId, s]));

  res.json({
    page,
    pageSize: PAGE_SIZE,
    total,
    customers: users.map((u) => {
      const s = spentBy.get(u.id);
      return {
        ...u,
        cardCount: u._count.cards,
        orderCount: s?._count ?? 0,
        totalSpent: (s?._sum.totalPrice ?? 0) - (s?._sum.refundedAmount ?? 0),
      };
    }),
  });
};

/** GET /admin/customers/:id */
export const getCustomer = async (req: Request, res: Response) => {
  const id = String(req.params.id);
  const user = await prisma.user.findUnique({
    where: { id },
    select: {
      id: true,
      firstName: true,
      lastName: true,
      email: true,
      phone: true,
      role: true,
      discount: true,
      marketingConsent: true,
      address: true,
      city: true,
      zipCode: true,
      country: true,
      companyName: true,
      companyICO: true,
      companyDIC: true,
      companyAddress: true,
      companyZipCode: true,
      companyCity: true,
      createdAt: true,
      deletedAt: true,
      cards: { orderBy: { assignedAt: "asc" } },
      orders: {
        where: { status: { not: "PENDING" } },
        orderBy: { createdAt: "desc" },
        select: { id: true, orderIdentifier: true, createdAt: true, totalPrice: true, refundedAmount: true, status: true, shippingStatus: true },
      },
    },
  });
  if (!user) return res.status(404).json({ error: "Zákazník nenalezen" });

  const creditLogs = await prisma.creditLog.findMany({
    where: { userId: id },
    orderBy: { createdAt: "desc" },
    take: 50,
    include: { card: { select: { number: true } } },
  });

  res.json({ customer: user, creditLogs });
};

/** PATCH /admin/customers/:id – bonus % */
export const updateCustomer = async (req: Request, res: Response) => {
  const id = String(req.params.id);
  const discount = Number(req.body.discount);
  if (!Number.isInteger(discount) || discount < 0 || discount > 50) {
    return res.status(400).json({ error: "Bonus musí být celé číslo 0–50 %" });
  }
  const before = await prisma.user.findUnique({ where: { id }, select: { discount: true } });
  if (!before) return res.status(404).json({ error: "Zákazník nenalezen" });
  await prisma.user.update({ where: { id }, data: { discount } });
  await logAudit(req, "customer.discount", "user", id, { from: before.discount, to: discount });
  res.json({ success: true, message: `Bonus nastaven na ${discount} %` });
};

/** POST /admin/customers/:id/assign-card – ruční přiřazení karty ze skladu */
export const assignCardToCustomer = async (req: Request, res: Response) => {
  const userId = String(req.params.id);
  const requested = String(req.body.cardNumber ?? "").trim();
  const credit = Math.max(0, Math.round(Number(req.body.credit) || 0));
  const reason = String(req.body.reason ?? "").trim().slice(0, 200) || "Ruční přiřazení v administraci";

  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user || user.deletedAt) return res.status(404).json({ error: "Zákazník nenalezen" });

  const card = await prisma.$transaction(async (tx) => {
    const found = requested
      ? await tx.card.findFirst({ where: { number: requested, userId: null, status: "IN_STOCK" } })
      : await tx.card.findFirst({ where: { userId: null, status: "IN_STOCK" }, orderBy: { createdAt: "asc" } });
    if (!found) return null;
    await tx.card.update({ where: { id: found.id, userId: null, status: "IN_STOCK" }, data: { userId } });
    return found;
  });
  if (!card) return res.status(400).json({ error: requested ? `Karta ${requested} není volná ve skladu` : "Ve skladu není žádná volná karta" });

  try {
    const synced = await createOrUpdateCardInNayax(user, credit, card);
    await prisma.creditLog.create({
      data: { cardId: card.id, userId, amount: credit, balanceAfter: synced.credit, type: "MANUAL", reason, actorId: req.user?.id ?? null },
    });
    await logAudit(req, "card.assign", "card", card.number, { userId, credit, reason });
    res.json({ success: true, message: `Karta ${card.number} přiřazena${credit ? ` s kreditem ${credit} Kč` : ""}.` });
  } catch (err: any) {
    await releaseCardToPool(card.id);
    logger.error({ err: err?.message }, "Ruční přiřazení karty selhalo");
    res.status(500).json({ error: `Kartu se nepodařilo založit v Nayaxu: ${err?.message}` });
  }
};

/* ================================== karty ================================== */

/** GET /admin/cards – sklad a přehled karet */
export const listCards = async (req: Request, res: Response) => {
  const q = String(req.query.q ?? "").trim();
  const status = String(req.query.status ?? "");
  const page = Math.max(1, Number(req.query.page) || 1);

  const where: Prisma.CardWhereInput = {};
  if (status === "FREE") Object.assign(where, { status: "IN_STOCK", userId: null });
  else if (status) where.status = status as CardStatus;
  if (q) {
    where.OR = [
      { number: { contains: q } },
      { identifier: { contains: q, mode: "insensitive" } },
      { user: { email: { contains: q, mode: "insensitive" } } },
      { user: { lastName: { contains: q, mode: "insensitive" } } },
    ];
  }

  const [total, cards, groups] = await Promise.all([
    prisma.card.count({ where }),
    prisma.card.findMany({
      where,
      orderBy: [{ status: "asc" }, { number: "asc" }],
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      include: { user: { select: { id: true, firstName: true, lastName: true, email: true } } },
    }),
    prisma.card.groupBy({ by: ["status"], _count: true }),
  ]);

  const counts: Record<string, number> = { IN_STOCK: 0, ASSIGNED: 0, BLOCKED: 0, LOST: 0 };
  for (const g of groups) counts[g.status] = g._count;

  res.json({ page, pageSize: PAGE_SIZE, total, counts, cards });
};

/** POST /admin/cards/:number/credit – ruční úprava kreditu (+/-) */
export const adjustCredit = async (req: Request, res: Response) => {
  const number = String(req.params.number);
  const delta = Math.round(Number(req.body.delta));
  const reason = String(req.body.reason ?? "").trim().slice(0, 300);

  if (!Number.isFinite(delta) || delta === 0) return res.status(400).json({ error: "Zadejte kladnou nebo zápornou částku" });
  if (Math.abs(delta) > 50000) return res.status(400).json({ error: "Částka je příliš vysoká" });
  if (!reason) return res.status(400).json({ error: "Uveďte důvod úpravy" });

  const card = await prisma.card.findUnique({ where: { number } });
  if (!card || !card.userId) return res.status(404).json({ error: "Karta nenalezena nebo není přiřazena zákazníkovi" });

  try {
    const balance = await adjustCardCredit(card, delta);
    await prisma.$transaction([
      prisma.card.update({ where: { id: card.id }, data: { credit: balance } }),
      prisma.creditLog.create({
        data: { cardId: card.id, userId: card.userId, amount: delta, balanceAfter: balance, type: "MANUAL", reason, actorId: req.user?.id ?? null },
      }),
    ]);
    await logAudit(req, "card.credit_adjust", "card", number, { delta, reason, balance });
    res.json({ success: true, balance, message: `Kredit upraven o ${delta > 0 ? "+" : ""}${delta} Kč. Nový zůstatek ${balance} Kč.` });
  } catch (err: any) {
    logger.error({ err: err?.message, number }, "Úprava kreditu selhala");
    res.status(500).json({ error: `Úprava kreditu selhala: ${err?.message}` });
  }
};

/** POST /admin/cards/:number/status – aktivní / blokovaná / ztracená */
export const setCardStatus = async (req: Request, res: Response) => {
  const number = String(req.params.number);
  const status = String(req.body.status) as CardStatus;
  if (!["ASSIGNED", "BLOCKED", "LOST"].includes(status)) return res.status(400).json({ error: "Neplatný stav" });

  const card = await prisma.card.findUnique({ where: { number } });
  if (!card || !card.userId) return res.status(404).json({ error: "Karta nenalezena nebo není přiřazena" });

  try {
    await setCardStatusInNayax(card.identifier, status === "ASSIGNED");
    await prisma.card.update({ where: { id: card.id }, data: { status } });
    await logAudit(req, "card.status", "card", number, { from: card.status, to: status });
    res.json({ success: true, message: status === "ASSIGNED" ? "Karta aktivována" : status === "LOST" ? "Karta označena jako ztracená a zablokována" : "Karta zablokována" });
  } catch (err: any) {
    res.status(500).json({ error: `Změna stavu selhala: ${err?.message}` });
  }
};

/** POST /admin/cards/import – CSV: number,identifier */
export const importCards = async (req: Request, res: Response) => {
  const { csv } = req.body as { csv: string };
  if (!csv || typeof csv !== "string") return res.status(400).json({ error: "Chybí CSV data" });

  const lines = csv.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  let imported = 0;
  let existing = 0;
  const invalid: string[] = [];

  for (const line of lines) {
    if (/^(number|cislo|číslo)/i.test(line)) continue;
    const [number, identifier] = line.split(/[;,\t]/).map((p) => p?.trim());
    if (!number || !identifier || !/^\d{1,20}$/.test(number)) {
      invalid.push(line.slice(0, 40));
      continue;
    }
    const found = await prisma.card.findFirst({ where: { OR: [{ number }, { identifier }] } });
    if (found) {
      existing++;
      continue;
    }
    await prisma.card.create({ data: { number, identifier, status: "IN_STOCK" } });
    imported++;
  }

  await logAudit(req, "card.import", "card", null, { imported, existing, invalid: invalid.length });
  res.json({ imported, skipped: existing + invalid.length, existing, invalid });
};

/** POST /admin/cards/reclaim – vrácení karty do skladu */
export const reclaimCard = async (req: Request, res: Response) => {
  const cardNumber = String(req.body.cardNumber ?? "").trim();
  if (!cardNumber) return res.status(400).json({ error: "Chybí číslo karty" });

  const card = await prisma.card.findUnique({ where: { number: cardNumber } });
  if (!card) return res.status(404).json({ error: "Karta nenalezena" });
  if (!card.userId) return res.status(400).json({ error: "Karta není přiřazena žádnému zákazníkovi" });

  try {
    await returnCardToStock(card, { actorId: req.user?.id, reason: "Vrácení karty do skladu" });
  } catch (err: any) {
    logger.error({ err: err?.message, cardNumber }, "Vrácení karty do skladu selhalo");
    return res.status(500).json({ error: `Kartu se nepodařilo vrátit do skladu, zkuste to za chvíli znovu: ${err?.message}` });
  }
  await logAudit(req, "card.reclaim", "card", cardNumber, { fromUser: card.userId, credit: card.credit });
  res.json({ success: true, message: `Karta ${cardNumber} vrácena do skladu` });
};
