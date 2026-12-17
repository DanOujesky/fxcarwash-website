import type { Card } from "@prisma/client";
import { prisma } from "../config/db.js";
import { logger } from "../utils/logger.js";
import { adjustCardCredit, getCardBalance, resetCardInNayax, setCardStatusInNayax } from "./nayaxService.js";
import type { FullOrder } from "./orderService.js";

/** Co s kartami po vrácení peněz: zpět do skladu / zablokovat (má je zákazník) / nechat být. */
export type CardAction = "stock" | "block" | "keep";

/**
 * Vrátí kartu do skladu: vynuluje kredit v Nayaxu, odpojí ji od zákazníka a smaže dárkové
 * údaje i kód. Když Nayax neodpoví, karta zůstane zákazníkovi a jde to zkusit znovu.
 */
export async function returnCardToStock(card: Card, opts: { orderId?: string; actorId?: string | null; reason: string }) {
  if (!card.userId) return;
  const balance = await resetCardInNayax(card.identifier);
  // Zablokovaná nebo ztracená karta by po dalším prodeji nefungovala
  if (card.status !== "ASSIGNED") await setCardStatusInNayax(card.identifier, true);

  await prisma.$transaction([
    prisma.card.update({
      where: { id: card.id, userId: card.userId },
      data: {
        status: "IN_STOCK",
        userId: null,
        assignedAt: null,
        credit: 0,
        email: null,
        name: null,
        cardId: null,
        giftTo: null,
        giftFrom: null,
        giftMessage: null,
        giftOrderId: null,
        claimCode: null,
      },
    }),
    prisma.creditLog.create({
      data: {
        cardId: card.id,
        userId: card.userId,
        orderId: opts.orderId ?? null,
        amount: -(balance ?? card.credit),
        balanceAfter: 0,
        type: "MANUAL",
        reason: opts.reason,
        actorId: opts.actorId ?? null,
      },
    }),
  ]);
}

/**
 * Karty z objednávky, které zákazník pořád má. Karta se mezitím mohla vrátit do skladu a prodat
 * znovu – poznáme to podle záznamu o uvolnění nebo podle pozdějšího přiřazení.
 */
export async function cardsHeldFromOrder(order: { id: string; userId: string; items: { assignedCards: string[] }[] }) {
  const numbers = order.items.flatMap((i) => i.assignedCards);
  if (!numbers.length) return [];
  const cards = await prisma.card.findMany({
    where: { number: { in: numbers }, userId: order.userId },
    include: { creditLogs: { where: { orderId: order.id }, orderBy: { createdAt: "desc" }, take: 1 } },
    orderBy: { number: "asc" },
  });
  return cards.filter(({ assignedAt, creditLogs: [log] }) => log?.type === "ORDER" && (!assignedAt || +assignedAt <= +log.createdAt + 5_000));
}

/** Uvolní nebo zablokuje karty z objednávky. Chyba u jedné karty nezastaví ostatní. */
export async function settleOrderCards(order: FullOrder, action: CardAction, actorId: string | null) {
  const done: string[] = [];
  const failed: string[] = [];
  if (action === "keep") return { done, failed };

  for (const card of await cardsHeldFromOrder(order)) {
    try {
      if (action === "stock") {
        await returnCardToStock(card, { orderId: order.id, actorId, reason: `Vrácená objednávka č. ${order.orderIdentifier}` });
      } else if (card.status === "ASSIGNED") {
        await setCardStatusInNayax(card.identifier, false);
        await prisma.card.update({ where: { id: card.id }, data: { status: "BLOCKED" } });
      }
      done.push(card.number);
    } catch (err: any) {
      logger.error({ orderId: order.id, card: card.number, action, err: err?.message }, "Kartu z vrácené objednávky se nepodařilo zpracovat");
      failed.push(card.number);
    }
  }
  return { done, failed };
}

/** Odečte z karet kredit dobitý touto objednávkou (nejvýš tolik, kolik na kartě zbývá). */
export async function takeBackTopups(order: FullOrder, actorId: string | null) {
  const notes: string[] = [];
  for (const item of order.items) {
    const credited = (item.credit ?? 0) * item.fulfilledQuantity;
    if (item.delivery || !item.cardNumber || credited <= 0) continue;
    try {
      const card = await prisma.card.findUnique({ where: { number: item.cardNumber } });
      if (!card || card.userId !== order.userId) {
        notes.push(`Karta ${item.cardNumber} už zákazníkovi nepatří, kredit se neodečetl.`);
        continue;
      }
      const current = await getCardBalance(card.identifier);
      if (current == null) throw new Error("Karta v Nayaxu nenalezena");
      const taken = Math.min(Math.max(current, 0), credited);
      const balance = taken ? await adjustCardCredit(card, -taken) : current;
      await prisma.$transaction([
        prisma.card.update({ where: { id: card.id }, data: { credit: balance } }),
        prisma.creditLog.create({
          data: { cardId: card.id, userId: card.userId, orderId: order.id, amount: -taken, balanceAfter: balance, type: "MANUAL", reason: `Vrácená objednávka č. ${order.orderIdentifier}`, actorId },
        }),
      ]);
      notes.push(`Z karty ${card.number} odečteno ${taken} Kč${taken < credited ? ` z ${credited} Kč (zbytek už zákazník utratil)` : ""}.`);
    } catch (err: any) {
      logger.error({ orderId: order.id, card: item.cardNumber, err: err?.message }, "Kredit z vráceného dobití se nepodařilo odečíst");
      notes.push(`Kredit z karty ${item.cardNumber} se nepodařilo odečíst, upravte ho prosím v detailu zákazníka.`);
    }
  }
  return notes;
}
