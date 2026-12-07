import type { PromoCode } from "@prisma/client";
import { prisma } from "../config/db.js";

export const PROMO_SCOPE_LABEL: Record<PromoCode["appliesTo"], string> = {
  ALL: "na všechno",
  NEW_CARD: "jen na nové karty",
  TOPUP: "jen na dobití kreditu",
};

export const normalizeCode = (code: unknown) =>
  String(code ?? "")
    .trim()
    .toUpperCase()
    .replace(/\s+/g, "");

/** Krátký popis akce pro zákazníka – „Sleva 10 %“ / „Bonus +20 % kreditu“. */
export const describePromo = (p: Pick<PromoCode, "type" | "value">) =>
  p.type === "DISCOUNT_PERCENT" ? `Sleva ${p.value} %` : `Bonus +${p.value} % kreditu`;

export const promoApplies = (p: Pick<PromoCode, "appliesTo">, delivery: boolean) =>
  p.appliesTo === "ALL" || (p.appliesTo === "NEW_CARD" ? delivery : !delivery);

export class PromoError extends Error {}

/** Počet zaplacených objednávek, ve kterých byl kód použit. */
async function usageCount(promoId: string, userId?: string) {
  return prisma.order.count({
    where: { promoCodeId: promoId, status: { notIn: ["PENDING", "CANCELLED"] }, ...(userId ? { userId } : {}) },
  });
}

/**
 * Najde kód a ověří, že ho zákazník může použít. Při neplatnosti vyhodí
 * PromoError se srozumitelnou českou hláškou.
 */
export async function findUsablePromo(rawCode: unknown, userId: string, items: { delivery: boolean; price: number; quantity: number }[]) {
  const code = normalizeCode(rawCode);
  if (!code) throw new PromoError("Zadejte slevový kód.");
  const promo = await prisma.promoCode.findUnique({ where: { code } });
  const now = new Date();
  if (!promo || !promo.isActive) throw new PromoError("Tento slevový kód neexistuje nebo už neplatí.");
  if (promo.validFrom && promo.validFrom > now) throw new PromoError("Tento slevový kód zatím neplatí.");
  if (promo.validTo && promo.validTo < now) throw new PromoError("Platnost tohoto slevového kódu vypršela.");

  if (!items.some((i) => promoApplies(promo, i.delivery))) {
    throw new PromoError(`Kód platí ${PROMO_SCOPE_LABEL[promo.appliesTo]}.`);
  }
  const total = items.reduce((s, i) => s + i.price * i.quantity, 0);
  if (promo.minTotal && total < promo.minTotal) {
    throw new PromoError(`Kód platí pro objednávky od ${promo.minTotal.toLocaleString("cs-CZ")} Kč.`);
  }
  if (promo.maxUses && (await usageCount(promo.id)) >= promo.maxUses) {
    throw new PromoError("Tento slevový kód už byl vyčerpán.");
  }
  if (promo.onePerUser && (await usageCount(promo.id, userId)) > 0) {
    throw new PromoError("Tento slevový kód jste už použili.");
  }
  return promo;
}

/** Statistiky použití kódů pro administraci. */
export async function promoStats() {
  const rows = await prisma.order.groupBy({
    by: ["promoCodeId"],
    where: { promoCodeId: { not: null }, status: { notIn: ["PENDING", "CANCELLED"] } },
    _count: { _all: true },
    _sum: { promoDiscount: true, totalPrice: true },
  });
  return new Map(rows.map((r) => [r.promoCodeId!, { uses: r._count._all, discount: r._sum.promoDiscount ?? 0, revenue: r._sum.totalPrice ?? 0 }]));
}
