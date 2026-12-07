import { Request, Response } from "express";
import { Prisma } from "@prisma/client";
import { prisma } from "../../config/db.js";
import { logAudit } from "../../utils/audit.js";
import { promoStats } from "../../services/promoService.js";

const toData = (b: any) => ({
  code: b.code,
  type: b.type,
  value: b.value,
  appliesTo: b.appliesTo,
  minTotal: b.minTotal ?? null,
  maxUses: b.maxUses ?? null,
  onePerUser: b.onePerUser,
  validFrom: b.validFrom ? new Date(b.validFrom) : null,
  validTo: b.validTo ? new Date(b.validTo) : null,
  isActive: b.isActive,
  note: b.note || null,
});

const datesOk = (d: ReturnType<typeof toData>) => !(d.validFrom && d.validTo && d.validFrom > d.validTo);

/** GET /admin/promo-codes – kódy se statistikou použití */
export const listPromoCodes = async (_req: Request, res: Response) => {
  const [codes, stats] = await Promise.all([prisma.promoCode.findMany({ orderBy: { createdAt: "desc" } }), promoStats()]);
  res.json({
    codes: codes.map((c) => ({ ...c, ...(stats.get(c.id) ?? { uses: 0, discount: 0, revenue: 0 }) })),
  });
};

/** POST /admin/promo-codes */
export const createPromoCode = async (req: Request, res: Response) => {
  const data = toData(req.body);
  if (!datesOk(data)) return res.status(400).json({ error: "Datum „do“ musí být po datu „od“." });
  try {
    const created = await prisma.promoCode.create({ data });
    await logAudit(req, "promo.create", "promo", created.code, { type: created.type, value: created.value });
    res.status(201).json({ code: created });
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
      return res.status(409).json({ error: "Kód se stejným názvem už existuje." });
    }
    throw err;
  }
};

/** PUT /admin/promo-codes/:id */
export const updatePromoCode = async (req: Request, res: Response) => {
  const id = String(req.params.id);
  const data = toData(req.body);
  if (!datesOk(data)) return res.status(400).json({ error: "Datum „do“ musí být po datu „od“." });
  const existing = await prisma.promoCode.findUnique({ where: { id } });
  if (!existing) return res.status(404).json({ error: "Kód nenalezen." });
  try {
    const updated = await prisma.promoCode.update({ where: { id }, data });
    await logAudit(req, "promo.update", "promo", updated.code, { isActive: updated.isActive, value: updated.value });
    res.json({ code: updated });
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
      return res.status(409).json({ error: "Kód se stejným názvem už existuje." });
    }
    throw err;
  }
};

/** DELETE /admin/promo-codes/:id – použitý kód jen vypneme (kvůli historii objednávek). */
export const deletePromoCode = async (req: Request, res: Response) => {
  const id = String(req.params.id);
  const code = await prisma.promoCode.findUnique({ where: { id } });
  if (!code) return res.status(404).json({ error: "Kód nenalezen." });
  const used = await prisma.order.count({ where: { promoCodeId: id } });
  if (used > 0) {
    await prisma.promoCode.update({ where: { id }, data: { isActive: false } });
    await logAudit(req, "promo.update", "promo", code.code, { isActive: false });
    return res.json({ status: "deactivated", message: "Kód už byl použit, proto jsme ho jen vypnuli – v objednávkách zůstává." });
  }
  await prisma.promoCode.delete({ where: { id } });
  await logAudit(req, "promo.delete", "promo", code.code);
  res.json({ status: "deleted" });
};
