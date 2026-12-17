import { prisma } from "../config/db.js";
import { logger } from "../utils/logger.js";
import { addCreditToCard, assignCardFromPool, createOrUpdateCardInNayax, NAYAX_UNREACHABLE, releaseCardToPool } from "./nayaxService.js";
import crypto from "crypto";
import { renderGiftVoucherPdf, renderInvoicePdf } from "./invoiceService.js";
import { LOW_STOCK_THRESHOLD } from "../constants/products.js";

export const orderInclude = { items: true, user: true } as const;

export type FullOrder = NonNullable<Awaited<ReturnType<typeof loadOrder>>>;

export function loadOrder(orderId: string) {
  return prisma.order.findUnique({ where: { id: orderId }, include: orderInclude });
}

/** Fakturu vystavíme jednou a uložíme – při dalším stažení se jen načte. */
export async function ensureInvoice(order: FullOrder): Promise<Buffer> {
  if (order.invoicePdf) return Buffer.from(order.invoicePdf);
  const issuedAt = new Date();
  const pdf = await renderInvoicePdf(order, issuedAt);
  await prisma.order.update({
    where: { id: order.id },
    data: { invoicePdf: new Uint8Array(pdf), invoiceIssuedAt: issuedAt },
    select: { id: true },
  });
  order.invoicePdf = pdf as any;
  order.invoiceIssuedAt = issuedAt;
  return pdf;
}

export type FulfillmentFailure = { itemId: string; itemName: string; error: string; poolEmpty?: boolean };

const running = new Set<string>();

export const isFulfilling = (orderId: string) => running.has(orderId);

const MAX_AUTO_ATTEMPTS = 50;

/**
 * Smí položku bez dozoru zopakovat automat? Novou kartu ano (kredit se na ni nastavuje
 * napevno), dobití jen když požadavek prokazatelně neodešel – jinak hrozí dvojí připsání.
 */
export const isAutoRetryable = (item: { delivery: boolean; fulfillmentError: string | null; fulfillmentAttempts: number }) =>
  item.fulfillmentAttempts < MAX_AUTO_ATTEMPTS && (item.delivery || !!item.fulfillmentError?.includes(NAYAX_UNREACHABLE));

/**
 * Vyřízení zaplacené objednávky: přiřazení karet ze skladu (každý kus zvlášť),
 * založení v Nayaxu a dobití kreditu. Lze bezpečně volat opakovaně –
 * zpracuje jen to, co ještě vyřízené není.
 */
export async function fulfillOrder(orderId: string, opts: { auto?: boolean } = {}): Promise<{ failures: FulfillmentFailure[]; completedNow: boolean }> {
  if (running.has(orderId)) {
    throw new Error("Objednávka se právě zpracovává, zkuste to za chvíli.");
  }
  running.add(orderId);
  try {
    const order = await loadOrder(orderId);
    if (!order) throw new Error("Objednávka nenalezena");
    if (order.status === "PENDING" || order.status === "CANCELLED") {
      throw new Error("Objednávka není zaplacená");
    }
    if (order.status === "REFUNDED") throw new Error("Za objednávku se vrátily peníze, už se nevyřizuje.");

    const failures: FulfillmentFailure[] = [];
    const hadOpen = order.items.some((i) => i.fulfillment !== "DONE");

    for (const item of order.items) {
      if (item.fulfillment === "DONE") continue;
      if (opts.auto && !isAutoRetryable(item)) {
        failures.push({ itemId: item.id, itemName: item.name, error: item.fulfillmentError ?? "Čeká na zpracování" });
        continue;
      }

      let fulfilled = item.fulfilledQuantity;
      const assigned = [...item.assignedCards];
      let error: string | null = null;
      let poolEmpty = false;

      try {
        if (item.delivery) {
          // ---- nová karta: každý kus = jedna karta s kreditem ----
          while (fulfilled < item.quantity) {
            const card = await prisma.$transaction((tx) => assignCardFromPool(tx, order.userId));
            if (!card) {
              poolEmpty = true;
              throw new Error(`Ve skladu nejsou volné karty (vyřízeno ${fulfilled} z ${item.quantity} ks)`);
            }
            let synced;
            try {
              synced = await createOrUpdateCardInNayax(order.user, item.credit ?? 0, card);
            } catch (err) {
              await releaseCardToPool(card.id);
              throw err;
            }
            fulfilled += 1;
            assigned.push(card.number);
            await prisma.$transaction([
              ...(item.giftTo
                ? [
                    prisma.card.update({
                      where: { id: card.id },
                      data: {
                        giftTo: item.giftTo,
                        giftFrom: item.giftFrom,
                        giftMessage: item.giftMessage,
                        giftOrderId: order.id,
                        claimCode: generateClaimCode(),
                      },
                    }),
                  ]
                : []),
              prisma.orderItem.update({
                where: { id: item.id },
                data: { fulfilledQuantity: fulfilled, assignedCards: assigned },
              }),
              prisma.creditLog.create({
                data: {
                  cardId: card.id,
                  orderId: order.id,
                  userId: order.userId,
                  amount: item.credit ?? 0,
                  balanceAfter: synced.credit,
                  type: "ORDER",
                },
              }),
            ]);
            logger.info({ orderId, cardNumber: card.number }, "Karta přiřazena a založena v Nayaxu");
          }
        } else {
          // ---- dobití kreditu na existující kartu ----
          const remaining = item.quantity - fulfilled;
          if (remaining > 0) {
            const card = item.cardNumber ? await prisma.card.findUnique({ where: { number: item.cardNumber } }) : null;
            if (!card || card.userId !== order.userId || !card.identifier || !item.credit) {
              throw new Error("Karta nenalezena nebo nepatří zákazníkovi");
            }
            const amount = item.credit * remaining;
            const newBalance = await addCreditToCard(card.identifier, amount);
            fulfilled = item.quantity;
            await prisma.$transaction([
              prisma.card.update({ where: { id: card.id }, data: { credit: newBalance } }),
              prisma.orderItem.update({ where: { id: item.id }, data: { fulfilledQuantity: fulfilled } }),
              prisma.creditLog.create({
                data: { cardId: card.id, orderId: order.id, userId: order.userId, amount, balanceAfter: newBalance, type: "ORDER" },
              }),
            ]);
            logger.info({ orderId, cardNumber: card.number, amount, newBalance }, "Kredit dobit");
          }
        }
      } catch (err: any) {
        error = err?.message ?? String(err);
        logger.error({ orderId, itemId: item.id, error }, "Vyřízení položky selhalo");
      }

      const done = fulfilled >= item.quantity && !error;
      await prisma.orderItem.update({
        where: { id: item.id },
        data: {
          fulfillment: done ? "DONE" : "FAILED",
          fulfillmentError: done ? null : error,
          fulfillmentAttempts: { increment: 1 },
        },
      });
      if (!done) failures.push({ itemId: item.id, itemName: item.name, error: error ?? "Neznámá chyba", poolEmpty });
    }

    return { failures, completedNow: hadOpen && failures.length === 0 };
  } finally {
    running.delete(orderId);
  }
}

export async function availableCardCount() {
  return prisma.card.count({ where: { userId: null, status: "IN_STOCK" } });
}

export async function isStockLow() {
  const remaining = await availableCardCount();
  return { remaining, low: remaining <= LOW_STOCK_THRESHOLD };
}

/** Další číslo dokladu v řadě (např. 26FVE0012 / 26DOB0003). */
export async function nextCreditNoteNumber(tx: any) {
  const yearShort = new Date().getFullYear().toString().slice(-2);
  const last = await tx.creditNote.findFirst({
    where: { number: { startsWith: `${yearShort}DOB` } },
    orderBy: { numberCount: "desc" },
    select: { numberCount: true },
  });
  const next = (last?.numberCount ?? 0) + 1;
  return { number: `${yearShort}DOB${String(next).padStart(4, "0")}`, numberCount: next };
}

/* ---------- dárkové karty ---------- */

const CLAIM_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

/** Kód pro převzetí dárkové karty – 8 znaků bez zaměnitelných (0/O, 1/I). */
export function generateClaimCode() {
  const bytes = crypto.randomBytes(8);
  return Array.from(bytes, (b) => CLAIM_ALPHABET[b % CLAIM_ALPHABET.length]).join("");
}

export const formatClaimCode = (code: string) => `${code.slice(0, 4)}-${code.slice(4)}`;
export const normalizeClaimCode = (code: unknown) => String(code ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "");

/** PDF s dárkovými poukazy ke všem dárkovým kartám objednávky (nebo null). */
export async function giftVoucherAttachment(order: FullOrder) {
  const numbers = order.items.filter((i) => i.giftTo).flatMap((i) => i.assignedCards);
  if (!numbers.length) return null;
  const cards = await prisma.card.findMany({ where: { number: { in: numbers }, giftTo: { not: null }, giftOrderId: order.id }, orderBy: { number: "asc" } });
  if (!cards.length) return null;
  const pdf = await renderGiftVoucherPdf(cards);
  return { filename: `darkovy-poukaz-${order.orderIdentifier}.pdf`, content: pdf };
}
