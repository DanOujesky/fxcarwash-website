import Stripe from "stripe";
import { Request, Response } from "express";
import { prisma } from "../config/db.js";
import { logger } from "../utils/logger.js";
import { SHIPPING_FEES, ALLOWED_CREDITS } from "../constants/products.js";
import { APP_URL } from "../config/company.js";
import { describePromo, findUsablePromo, promoApplies, PromoError } from "../services/promoService.js";
import type { PromoCode } from "@prisma/client";

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY as string);

export const MAX_CARDS_PER_ORDER = 20;

const fmt = (n: number) => n.toLocaleString("cs-CZ").replace(/ /g, " ");

/**
 * Cena a název položky se počítají výhradně na serveru – z prohlížeče bereme
 * jen zvolenou výši kreditu, počet kusů, kartu a způsob doručení.
 */
function resolveItem(item: any, userDiscount: number) {
  const credit = Number(item.credit);
  let baseCredit = credit;

  // Starší košíky mohly posílat kredit už navýšený o bonus
  if (!ALLOWED_CREDITS.includes(credit as any) && userDiscount > 0) {
    const derived = Math.round(credit / (1 + userDiscount / 100));
    if (ALLOWED_CREDITS.includes(derived as any)) baseCredit = derived;
  }
  if (!ALLOWED_CREDITS.includes(baseCredit as any)) return null;

  const delivery = !!item.delivery;
  const shipping = delivery ? (item.shipping === "op" ? "op" : "cp") : null;
  const quantity = delivery ? Math.floor(Number(item.quantity) || 1) : 1;
  if (quantity < 1 || quantity > MAX_CARDS_PER_ORDER) return null;
  const cardNumber = delivery ? null : String(item.cardNumber ?? "").trim();
  if (!delivery && !cardNumber) return null;

  const price = baseCredit + (shipping ? SHIPPING_FEES[shipping] ?? 0 : 0);
  const safeCredit = Math.round(baseCredit * (1 + userDiscount / 100));

  // Dárková karta – jen u nových karet
  const gift = delivery && item.gift && typeof item.gift === "object" ? item.gift : null;
  const giftTo = gift ? cleanText(gift.to, 60) : null;
  if (gift && (!giftTo || giftTo.length < 2)) return null;
  const giftFrom = gift ? cleanText(gift.from, 60) : null;
  const giftMessage = gift ? cleanText(gift.message, 240) : null;

  const name = delivery
    ? `${gift ? "Dárková F.X. karta" : "F.X. karta"} s kreditem ${fmt(baseCredit)} Kč`
    : `Dobití kreditu ${fmt(baseCredit)} Kč`;

  return { name, price, baseCredit, credit: safeCredit, quantity, delivery, shipping, cardNumber, giftTo, giftFrom, giftMessage };
}

/** Odstraní řídicí znaky a ořízne text (jméno, věnování na poukazu). */
function cleanText(value: unknown, max: number): string | null {
  const text = String(value ?? "")
    .replace(/[\u0000-\u0008\u000B-\u001F\u007F]/g, "")
    .replace(/[ \t]+/g, " ")
    .trim()
    .slice(0, max);
  return text || null;
}

type ResolvedItem = NonNullable<ReturnType<typeof resolveItem>>;

/**
 * Uplatní slevový kód na položky (mutuje je): sleva snižuje cenu kreditu,
 * bonus navyšuje připsaný kredit. Vrací ušetřenou částku v Kč.
 */
function applyPromo(items: ResolvedItem[], promo: PromoCode, userDiscount: number): number {
  let saved = 0;
  for (const i of items) {
    if (!promoApplies(promo, i.delivery)) continue;
    if (promo.type === "DISCOUNT_PERCENT") {
      const off = Math.round((i.baseCredit * promo.value) / 100);
      i.price -= off;
      saved += off * i.quantity;
      i.name += ` – sleva ${promo.value} % (kód ${promo.code})`;
    } else {
      i.credit = Math.round(i.baseCredit * (1 + (userDiscount + promo.value) / 100));
      i.name += ` + bonus ${promo.value} % kreditu (kód ${promo.code})`;
    }
  }
  return saved;
}

type CheckoutResult =
  | { ok: true; items: ResolvedItem[]; total: number; promo: PromoCode | null; promoDiscount: number }
  | { ok: false; status: number; body: Record<string, unknown> };

/** Sestaví a ověří košík – stejná logika pro náhled slevového kódu i pro platbu. */
async function buildCheckout(userId: string, userDiscount: number, rawItems: any[], promoCode: unknown): Promise<CheckoutResult> {
  if (!Array.isArray(rawItems) || rawItems.length === 0) {
    return { ok: false, status: 400, body: { error: "Košík je prázdný." } };
  }
  const totalCards = rawItems.filter((i: any) => i.delivery).reduce((s: number, i: any) => s + (Number(i.quantity) || 1), 0);
  if (totalCards > MAX_CARDS_PER_ORDER) {
    return { ok: false, status: 400, body: { error: `Najednou lze objednat nejvýše ${MAX_CARDS_PER_ORDER} karet. Pro větší počet nás prosím kontaktujte.` } };
  }

  const items: ResolvedItem[] = [];
  for (const raw of rawItems) {
    const resolved = resolveItem(raw, userDiscount);
    if (!resolved) {
      return { ok: false, status: 400, body: { error: "Košík obsahuje neplatnou položku. Odstraňte ji prosím a přidejte znovu." } };
    }
    items.push(resolved);
  }

  let promo: PromoCode | null = null;
  let promoDiscount = 0;
  if (promoCode) {
    try {
      promo = await findUsablePromo(promoCode, userId, items);
    } catch (err) {
      if (err instanceof PromoError) return { ok: false, status: 400, body: { error: err.message, promoError: true } };
      throw err;
    }
    promoDiscount = applyPromo(items, promo, userDiscount);
  }

  const total = items.reduce((sum, i) => sum + i.price * i.quantity, 0);
  return { ok: true, items, total, promo, promoDiscount };
}

/** Náhled slevového kódu v souhrnu objednávky (nic neukládá). */
export const previewPromo = async (req: Request, res: Response) => {
  if (!req.user?.id) return res.status(401).json({ error: "Pro uplatnění kódu se přihlaste." });
  const result = await buildCheckout(req.user.id, req.user.discount ?? 0, req.body?.items, req.body?.code || " ");
  if (!result.ok) return res.status(result.status).json(result.body);
  const promo = result.promo!;
  res.json({
    code: promo.code,
    label: describePromo(promo),
    type: promo.type,
    value: promo.value,
    appliesTo: promo.appliesTo,
    discount: result.promoDiscount,
    total: result.total,
    items: result.items.map((i) => ({ name: i.name, price: i.price, credit: i.credit, quantity: i.quantity })),
  });
};

export const payment = async (req: Request, res: Response) => {
  const { order } = req.body;

  if (!req.user?.id || !req.user.email) {
    return res.status(401).json({ error: "Pro dokončení objednávky se přihlaste." });
  }

  const userId = req.user.id;
  const userEmail = req.user.email;
  const userDiscount = req.user.discount ?? 0;

  const built = await buildCheckout(userId, userDiscount, order?.items, order?.promoCode);
  if (!built.ok) return res.status(built.status).json(built.body);
  const { items, promo, promoDiscount } = built;

  // Dobíjet lze jen vlastní aktivní kartu
  const topupNumbers = items.filter((i) => !i.delivery).map((i) => i.cardNumber!);
  if (topupNumbers.length) {
    const cards = await prisma.card.findMany({ where: { number: { in: topupNumbers } } });
    for (const num of topupNumbers) {
      const card = cards.find((c) => c.number === num);
      if (!card || card.userId !== userId) {
        return res.status(400).json({ error: `Kartu č. ${num} nelze dobít – nepatří k Vašemu účtu.` });
      }
      if (card.status !== "ASSIGNED") {
        return res.status(400).json({ error: `Karta č. ${num} je zablokovaná. Před dobitím ji prosím odblokujte.` });
      }
    }
  }

  const serverTotal = built.total;
  const deliveryCount = items.filter((i) => i.delivery).reduce((sum, i) => sum + i.quantity, 0);

  if (deliveryCount > 0) {
    const availableCards = await prisma.card.count({ where: { userId: null, status: "IN_STOCK" } });
    if (availableCards < deliveryCount) {
      logger.warn({ availableCards, needed: deliveryCount }, "Nedostatek karet ve skladu");
      return res.status(400).json({
        error:
          availableCards === 0
            ? "Karty momentálně nejsou skladem."
            : `Skladem ${availableCards === 1 ? "zbývá pouze 1 karta" : availableCards < 5 ? `zbývají pouze ${availableCards} karty` : `zbývá pouze ${availableCards} karet`}.`,
        availableCards,
        outOfStock: true,
      });
    }
  }

  try {
    await prisma.user.update({
      where: { id: userId },
      data: {
        phone: order.phone || undefined,
        address: order.address || undefined,
        city: order.city || undefined,
        zipCode: order.zipCode || undefined,
        country: order.country || undefined,
        companyName: order.companyName || undefined,
        companyICO: order.companyICO || undefined,
        companyDIC: order.companyDIC || undefined,
        companyAddress: order.companyAddress || undefined,
        companyCity: order.companyCity || undefined,
        companyZipCode: order.companyZipCode || undefined,
      },
    });

    // Objednávka se v DB vytvoří až po potvrzení platby webhookem.
    const session = await stripe.checkout.sessions.create({
      customer_email: userEmail,
      locale: "cs",
      line_items: items.map((i) => ({
        price_data: {
          currency: "czk",
          unit_amount: Math.round(i.price * 100),
          product_data: {
            name: i.name,
            description: i.delivery
              ? `Kredit ${fmt(i.credit)} Kč na kartu · ${i.shipping === "op" ? "osobní převzetí" : "Česká pošta"}${i.giftTo ? ` · dárek pro ${i.giftTo}` : ""}`
              : `Karta č. ${i.cardNumber} · připíšeme ${fmt(i.credit)} Kč`,
          },
        },
        quantity: i.quantity,
      })),
      mode: "payment",
      expires_at: Math.floor(Date.now() / 1000) + 60 * 60,
      metadata: { userId: String(userId) },
      success_url: `${APP_URL}/payment/success?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${APP_URL}/payment/cancel`,
    });

    await prisma.pendingCheckout.create({
      data: {
        id: session.id,
        userId,
        data: JSON.stringify({
          totalPrice: serverTotal,
          promoCodeId: promo?.id ?? null,
          promoCodeText: promo?.code ?? null,
          promoDiscount,
          address: order.address || null,
          city: order.city || null,
          zipCode: order.zipCode || null,
          country: order.country || null,
          phone: order.phone || null,
          companyName: order.companyName || null,
          companyAddress: order.companyAddress || null,
          companyCity: order.companyCity || null,
          companyDIC: order.companyDIC || null,
          companyICO: order.companyICO || null,
          companyZipCode: order.companyZipCode || null,
          items: items.map((i) => ({
            productId: null,
            name: i.name,
            price: i.price,
            credit: i.credit,
            quantity: i.quantity,
            delivery: i.delivery,
            cardNumber: i.cardNumber,
            shipping: i.shipping,
            giftTo: i.giftTo,
            giftFrom: i.giftFrom,
            giftMessage: i.giftMessage,
          })),
        }),
      },
    });

    logger.info({ sessionId: session.id, total: serverTotal, userId }, "Stripe session zahájena, čeká na platbu");
    res.json({ url: session.url });
  } catch (error: any) {
    logger.error({ error: error?.message, userId }, "Chyba při inicializaci platby");
    res.status(500).json({ error: "Platbu se nepodařilo zahájit. Zkuste to prosím znovu." });
  }
};

export const getOrderBySession = async (req: Request, res: Response) => {
  const sessionId = req.params.sessionId as string;
  const userId = req.user?.id;

  try {
    const order = await prisma.order.findUnique({
      where: { stripeId: sessionId },
      select: { orderFullNumber: true, orderIdentifier: true, totalPrice: true, userId: true },
    });

    if (!order || order.userId !== userId) {
      return res.status(404).json({ error: "Objednávka nenalezena" });
    }

    return res.json({
      orderFullNumber: order.orderFullNumber,
      orderIdentifier: order.orderIdentifier,
      totalPrice: order.totalPrice,
    });
  } catch (error) {
    logger.error({ error, sessionId }, "Chyba při načítání objednávky");
    return res.status(500).json({ error: "Chyba serveru" });
  }
};
