import type { CreditNote, Order, OrderItem } from "@prisma/client";
import { APP_URL, COMPANY } from "../config/company.js";
import { describeItem, splitVat } from "../services/invoiceService.js";
import { czDateTime, czk, EmailBlock, renderEmail } from "./layout.js";
import { companyInbox, sendMail } from "./send.js";
import type { FulfillmentFailure } from "../services/orderService.js";

type Attachment = { filename: string; content: Buffer };

type OrderMailData = Order & {
  items: OrderItem[];
  user: { firstName: string; lastName: string; email: string; phone?: string | null };
};

const customerEmail = (o: OrderMailData) => o.customerEmail || o.user.email;
const customerFirstName = (o: OrderMailData) => o.customerFirstName || o.user.firstName;
const hello = (o: OrderMailData) => `Dobrý den, ${customerFirstName(o)},`;

const invoiceAttachment = (o: OrderMailData, pdf: Buffer | null): Attachment[] =>
  pdf ? [{ filename: `faktura-${o.orderFullNumber}.pdf`, content: pdf }] : [];

const czCount = (n: number, one: string, few: string, many: string) => `${n} ${n === 1 ? one : n >= 2 && n <= 4 ? few : many}`;

function itemsBlock(order: OrderMailData, title = "Souhrn objednávky"): EmailBlock {
  const { base, vat } = splitVat(order.totalPrice);
  return {
    type: "items",
    title,
    items: order.items.map((i) => {
      const d = describeItem(i);
      const qty = i.quantity > 1 ? [`Počet: ${i.quantity} ks`] : [];
      return { title: d.title, meta: [...qty, ...d.lines], price: czk(i.price * i.quantity) };
    }),
    totals: [
      ...(order.promoCodeText && order.promoDiscount ? [[`Sleva (kód ${order.promoCodeText})`, `−${czk(order.promoDiscount)}`] as [string, string]] : []),
      ["Základ DPH 21 %", czk(base)],
      ["DPH 21 %", czk(vat)],
      ["Celkem zaplaceno", czk(order.totalPrice)],
    ],
  };
}

function addressBlocks(order: OrderMailData): EmailBlock[] {
  const blocks: EmailBlock[] = [];
  const needsPost = order.items.some((i) => i.delivery && i.shipping !== "op");
  if (needsPost && order.address) {
    blocks.push({
      type: "address",
      title: "Doručovací adresa",
      lines: [`${customerFirstName(order)} ${order.customerLastName || order.user.lastName}`, order.address, `${order.zipCode ?? ""} ${order.city ?? ""}`.trim(), order.country ?? ""],
    });
  }
  if (order.companyName) {
    blocks.push({
      type: "address",
      title: "Fakturační údaje",
      lines: [
        order.companyName,
        order.companyAddress ?? "",
        `${order.companyZipCode ?? ""} ${order.companyCity ?? ""}`.trim(),
        [order.companyICO ? `IČ ${order.companyICO}` : "", order.companyDIC ? `DIČ ${order.companyDIC}` : ""].filter(Boolean).join(", "),
      ],
    });
  }
  return blocks;
}

function nextSteps(order: OrderMailData, hasProblem: boolean): EmailBlock | null {
  if (hasProblem) return null;
  const steps: string[] = [];
  const delivery = order.items.filter((i) => i.delivery);
  const topups = order.items.filter((i) => !i.delivery);
  if (delivery.some((i) => i.shipping !== "op")) {
    steps.push("Karty připravíme a odešleme Českou poštou, obvykle do 2 pracovních dnů. Číslo zásilky Vám pošleme e-mailem.");
  }
  if (delivery.some((i) => i.shipping === "op")) {
    steps.push(`Jakmile bude karta připravená k vyzvednutí v mycím centru (${COMPANY.washAddress}), dáme Vám vědět e-mailem.`);
  }
  if (delivery.length) steps.push("Kredit je na kartě nahraný – po převzetí můžete rovnou mýt.");
  if (delivery.some((i) => i.giftTo)) {
    steps.push("Dárkový poukaz s věnováním je v příloze – vytiskněte ho a předejte spolu s kartou. Obdarovaný si kartu může přidat do svého účtu kódem z poukazu.");
  }
  if (topups.length) steps.push("Kredit je na kartě připsaný a můžete ho ihned využít v mycím centru.");
  return steps.length ? { type: "steps", title: "Co bude dál", steps } : null;
}

/* -------------------------------------------------------------------------- */

/** Potvrzení objednávky zákazníkovi + faktura v příloze. */
export async function sendOrderConfirmation(order: OrderMailData, invoicePdf: Buffer | null, failures: FulfillmentFailure[] = [], vouchers: Attachment | null = null) {
  const hasProblem = failures.length > 0;
  const onlyTopup = order.items.every((i) => !i.delivery);
  const firstTopup = order.items.find((i) => !i.delivery);

  // Když se kredit nepodařilo připsat, nesmíme tvrdit, že je připsaný
  const credited = onlyTopup && !hasProblem;
  const subject = credited && firstTopup?.cardNumber
    ? `Kredit byl připsán na kartu č. ${firstTopup.cardNumber}`
    : onlyTopup
      ? `Platba za dobití kreditu přijata – objednávka č. ${order.orderIdentifier}`
      : `Potvrzení objednávky č. ${order.orderIdentifier}`;

  const invoiceText = invoicePdf
    ? "Platba proběhla v pořádku a fakturu – daňový doklad – najdete v příloze tohoto e-mailu."
    : "Platba proběhla v pořádku. Fakturu – daňový doklad – Vám pošleme v samostatném e-mailu.";
  const blocks: EmailBlock[] = [
    { type: "paragraph", text: `${onlyTopup ? "děkujeme za dobití kreditu." : "děkujeme za objednávku."} ${invoiceText}` },
  ];
  if (hasProblem) {
    blocks.push({
      type: "notice",
      tone: "warning",
      text: "Část objednávky dokončujeme ručně. Nemusíte nic dělat – jakmile bude vše hotové, pošleme Vám e-mail. Nejpozději do následujícího pracovního dne.",
    });
  }
  blocks.push(itemsBlock(order));
  const steps = nextSteps(order, hasProblem);
  if (steps) blocks.push(steps);
  blocks.push(...addressBlocks(order));
  blocks.push({
    type: "details",
    rows: [
      ["Číslo objednávky", String(order.orderIdentifier)],
      ["Číslo faktury", order.orderFullNumber],
      ["Datum", czDateTime(order.createdAt)],
      ["Platba", "Platební karta – zaplaceno"],
    ],
  });

  const mail = renderEmail({
    preheader: credited ? `Kredit je připsaný. Celkem ${czk(order.totalPrice)}.` : `Objednávka č. ${order.orderIdentifier} je zaplacená. Celkem ${czk(order.totalPrice)}.`,
    kicker: `Objednávka č. ${order.orderIdentifier}`,
    heading: credited ? "Kredit je připsaný" : onlyTopup ? "Platba přijata" : "Děkujeme za objednávku",
    greeting: hello(order),
    blocks,
    cta: { label: "Moje karty", url: `${APP_URL}/moje-karty` },
  });

  await sendMail({
    to: customerEmail(order),
    subject,
    ...mail,
    attachments: [...invoiceAttachment(order, invoicePdf), ...(vouchers ? [vouchers] : [])],
  });
}

/** Objednávka byla dodatečně dokončena (po ručním vyřízení v administraci). */
export async function sendOrderCompletedEmail(order: OrderMailData, invoicePdf: Buffer | null = null, vouchers: Attachment | null = null) {
  const cards = order.items.flatMap((i) => i.assignedCards);
  const steps = nextSteps(order, false);
  const mail = renderEmail({
    preheader: "Vaše objednávka je kompletně vyřízená.",
    kicker: `Objednávka č. ${order.orderIdentifier}`,
    heading: "Objednávka je dokončená",
    greeting: hello(order),
    blocks: [
      { type: "paragraph", text: `omlouváme se za zdržení. Vaši objednávku jsme dokončili.${invoicePdf ? " Fakturu – daňový doklad – najdete v příloze." : ""}` },
      ...(cards.length ? [{ type: "details", rows: [[cards.length > 1 ? "Čísla karet" : "Číslo karty", cards.join(", ")]] } as EmailBlock] : []),
      itemsBlock(order, "Obsah objednávky"),
      ...(steps ? [steps] : []),
    ],
    cta: { label: "Moje karty", url: `${APP_URL}/moje-karty` },
  });
  await sendMail({ to: customerEmail(order), subject: `Objednávka č. ${order.orderIdentifier} je dokončená`, ...mail, attachments: [...invoiceAttachment(order, invoicePdf), ...(vouchers ? [vouchers] : [])] });
}

/** Karta byla odeslána poštou. */
export async function sendShippedEmail(order: OrderMailData) {
  const cards = order.items.filter((i) => i.delivery).flatMap((i) => i.assignedCards);
  const tracking = order.trackingNumber?.trim();
  const trackUrl = tracking ? `https://www.postaonline.cz/trackandtrace/-/zasilka/cislo?parcelNumbers=${encodeURIComponent(tracking)}` : null;
  const mail = renderEmail({
    preheader: tracking ? `Číslo zásilky: ${tracking}` : "Vaše F.X. karta je na cestě.",
    kicker: `Objednávka č. ${order.orderIdentifier}`,
    heading: cards.length > 1 ? "Karty jsou na cestě" : "Karta je na cestě",
    greeting: hello(order),
    blocks: [
      {
        type: "paragraph",
        text: `právě jsme ${cards.length > 1 ? "Vaše F.X. karty předali" : "Vaši F.X. kartu předali"} České poště. Doručení obvykle trvá 1–2 pracovní dny.`,
      },
      {
        type: "details",
        rows: [
          ...(cards.length ? ([[cards.length > 1 ? "Čísla karet" : "Číslo karty", cards.join(", ")]] as [string, string][]) : []),
          ...(tracking ? ([["Číslo zásilky", tracking]] as [string, string][]) : []),
          ["Adresa", [order.address, `${order.zipCode ?? ""} ${order.city ?? ""}`.trim()].filter(Boolean).join(", ")],
        ],
      },
      { type: "paragraph", text: "Kredit je na kartě už nahraný, takže po doručení můžete rovnou vyrazit mýt." },
    ],
    cta: trackUrl ? { label: "Sledovat zásilku", url: trackUrl } : { label: "Moje karty", url: `${APP_URL}/moje-karty` },
  });
  await sendMail({ to: customerEmail(order), subject: `${cards.length > 1 ? "Vaše karty jsou" : "Vaše karta je"} na cestě – objednávka č. ${order.orderIdentifier}`, ...mail });
}

/** Karta je připravená k osobnímu vyzvednutí. */
export async function sendReadyForPickupEmail(order: OrderMailData) {
  const cards = order.items.filter((i) => i.delivery).flatMap((i) => i.assignedCards);
  const mail = renderEmail({
    preheader: `Vyzvednout si ji můžete v mycím centru, ${COMPANY.washAddress}.`,
    kicker: `Objednávka č. ${order.orderIdentifier}`,
    heading: cards.length > 1 ? "Karty jsou připravené k vyzvednutí" : "Karta je připravená k vyzvednutí",
    greeting: hello(order),
    blocks: [
      { type: "paragraph", text: `${cards.length > 1 ? "Vaše F.X. karty jsou připravené" : "Vaše F.X. karta je připravená"} k vyzvednutí. Kredit je už nahraný.` },
      {
        type: "details",
        rows: [
          ["Místo", `Mycí centrum F.X. CarWash\n${COMPANY.washAddress}`],
          ...(cards.length ? ([[cards.length > 1 ? "Čísla karet" : "Číslo karty", cards.join(", ")]] as [string, string][]) : []),
          ["Číslo objednávky", String(order.orderIdentifier)],
        ],
      },
      { type: "paragraph", text: `Čas předání si prosím domluvte na telefonu ${COMPANY.phone}. Při převzetí stačí sdělit číslo objednávky.` },
    ],
  });
  await sendMail({ to: customerEmail(order), subject: `Karta je připravená k vyzvednutí – objednávka č. ${order.orderIdentifier}`, ...mail });
}

/** Vrácení peněz + dobropis. */
export async function sendRefundEmail(order: OrderMailData, note: Pick<CreditNote, "number" | "amount" | "reason">, pdf: Buffer) {
  const mail = renderEmail({
    preheader: `Vrátili jsme Vám ${czk(note.amount)}.`,
    kicker: `Objednávka č. ${order.orderIdentifier}`,
    heading: "Peníze jsme Vám vrátili",
    greeting: hello(order),
    blocks: [
      {
        type: "paragraph",
        text: `vrátili jsme Vám ${czk(note.amount)} na platební kartu, kterou jste objednávku zaplatili. Připsání na účet obvykle trvá 5–10 dní podle Vaší banky.`,
      },
      {
        type: "details",
        rows: [
          ["Vrácená částka", czk(note.amount)],
          ["Důvod", note.reason],
          ["Opravný doklad", note.number],
          ["K faktuře", order.orderFullNumber],
        ],
      },
      { type: "paragraph", text: "Opravný daňový doklad (dobropis) najdete v příloze. Pokud máte jakýkoliv dotaz, stačí odpovědět na tento e-mail." },
    ],
  });
  await sendMail({
    to: customerEmail(order),
    subject: `Vrácení platby k objednávce č. ${order.orderIdentifier}`,
    ...mail,
    attachments: [{ filename: `dobropis-${note.number}.pdf`, content: pdf }],
  });
}

/** Karty jsou opět skladem (pořadník). */
export async function sendWaitlistAvailableEmail(entry: { firstName: string; email: string }) {
  const mail = renderEmail({
    preheader: "F.X. karty jsou znovu k dispozici. Objednat si je můžete online.",
    kicker: "Pořadník na F.X. karty",
    heading: "Karty jsou opět skladem",
    greeting: `Dobrý den, ${entry.firstName},`,
    blocks: [
      {
        type: "paragraph",
        text: "zapsali jste se do pořadníku na F.X. kartu a máme dobrou zprávu – karty jsou znovu skladem. Objednávku teď můžete dokončit online.",
      },
      { type: "paragraph", text: "Zásoba je omezená, proto doporučujeme objednat co nejdříve." },
    ],
    cta: { label: "Objednat F.X. kartu", url: `${APP_URL}/objednat-kartu` },
  });
  await sendMail({ to: entry.email, subject: "F.X. karty jsou opět skladem", ...mail });
}

/* ----------------------------- interní e-maily ----------------------------- */

/** Nová objednávka – pro provozovatele. */
export async function sendNewOrderNotification(order: OrderMailData, invoicePdf: Buffer | null, failures: FulfillmentFailure[] = [], resolved = false) {
  const delivery = order.items.filter((i) => i.delivery);
  const blocks: EmailBlock[] = [];
  if (failures.length) {
    blocks.push({
      type: "notice",
      tone: "danger",
      text: `Objednávku se nepodařilo celou vyřídit automaticky:\n${failures.map((f) => `• ${f.itemName}: ${f.error}`).join("\n")}\nVyřešte ji v administraci (Objednávky → Problémy).`,
    });
  }
  if (resolved) {
    blocks.push({ type: "notice", tone: "info", text: "Objednávka, která se nejdřív nepodařila celá vyřídit, je teď hotová. Čísla karet najdete u položek níže." });
  }
  if (!invoicePdf) {
    blocks.push({ type: "notice", tone: "danger", text: "Fakturu se nepodařilo vytvořit a zákazník ji nedostal. Pošlete mu ji z administrace (detail objednávky → Faktura)." });
  }
  if (delivery.length) {
    const toShip = delivery.reduce((s, i) => s + i.quantity, 0);
    const pickup = delivery.some((i) => i.shipping === "op");
    blocks.push({
      type: "notice",
      tone: "warning",
      text: `Připravit ${czCount(toShip, "kartu", "karty", "karet")} – ${pickup ? "osobní převzetí" : "odeslat Českou poštou"}. Po odeslání označte objednávku v administraci, zákazník dostane e-mail.`,
    });
  }
  blocks.push({
    type: "details",
    title: "Zákazník",
    rows: [
      ["Jméno", `${order.customerFirstName || order.user.firstName} ${order.customerLastName || order.user.lastName}`],
      ["E-mail", customerEmail(order)],
      ["Telefon", order.phone || "neuvedeno"],
      ...(order.companyName ? ([["Firma", `${order.companyName}${order.companyICO ? `, IČ ${order.companyICO}` : ""}`]] as [string, string][]) : []),
      ...(delivery.some((i) => i.shipping !== "op") && order.address
        ? ([["Doručit na", `${order.address}, ${order.zipCode ?? ""} ${order.city ?? ""}`]] as [string, string][])
        : []),
    ],
  });
  blocks.push(itemsBlock(order, "Položky"));

  const mail = renderEmail({
    preheader: `${czk(order.totalPrice)} · ${order.customerFirstName || order.user.firstName} ${order.customerLastName || order.user.lastName}`,
    kicker: `Objednávka č. ${order.orderIdentifier} · faktura ${order.orderFullNumber}`,
    heading: resolved ? "Objednávka je dokončená" : failures.length ? "Nová objednávka – vyžaduje zásah" : "Nová objednávka",
    blocks,
    cta: { label: "Otevřít v administraci", url: `${APP_URL}/admin?tab=objednavky&order=${order.id}` },
    internal: true,
  });
  await sendMail({
    to: companyInbox(),
    kind: "system",
    replyTo: customerEmail(order),
    subject: `${resolved ? "[VYŘEŠENO] " : failures.length ? "[ZÁSAH] " : ""}Objednávka č. ${order.orderIdentifier} – ${czk(order.totalPrice)} – ${order.customerLastName || order.user.lastName}`,
    ...mail,
    attachments: invoiceAttachment(order, invoicePdf),
  });
}

/** Nízká zásoba karet ve skladu. */
export async function sendLowStockAlert(remaining: number) {
  const mail = renderEmail({
    preheader: `Ve skladu ${remaining >= 2 && remaining <= 4 ? "zbývají" : "zbývá"} ${czCount(remaining, "karta", "karty", "karet")}.`,
    kicker: "Sklad karet",
    heading: remaining === 0 ? "Sklad karet je prázdný" : "Dochází karty",
    blocks: [
      {
        type: "notice",
        tone: remaining === 0 ? "danger" : "warning",
        text:
          remaining === 0
            ? "Ve skladu nezbývá žádná volná karta. Zákazníci si teď nemohou novou kartu objednat (mohou se zapsat do pořadníku)."
            : `Ve skladu ${remaining >= 2 && remaining <= 4 ? "zbývají" : "zbývá"} ${czCount(remaining, "volná karta", "volné karty", "volných karet")}. Doplňte zásobu, ať zákazníkům karty nedojdou.`,
      },
      {
        type: "steps",
        title: "Jak doplnit",
        steps: ["Připravte CSV s čísly a identifikátory nových karet.", "V administraci otevřete Karty → Import karet.", "Po importu rozešlete upozornění lidem z pořadníku."],
      },
    ],
    cta: { label: "Otevřít sklad karet", url: `${APP_URL}/admin?tab=karty` },
    internal: true,
  });
  await sendMail({ to: companyInbox(), kind: "system", subject: `Sklad karet: zbývá ${remaining} ks`, ...mail });
}

/** Kopie faktury (odeslaná z administrace na žádost zákazníka). */
export async function sendInvoiceCopyEmail(order: OrderMailData, invoicePdf: Buffer) {
  const mail = renderEmail({
    preheader: `Faktura ${order.orderFullNumber} v příloze.`,
    kicker: `Objednávka č. ${order.orderIdentifier}`,
    heading: "Faktura k objednávce",
    greeting: hello(order),
    blocks: [
      { type: "paragraph", text: `v příloze posíláme fakturu – daňový doklad č. ${order.orderFullNumber} k Vaší objednávce ze dne ${czDateTime(order.createdAt)}.` },
      { type: "details", rows: [["Číslo faktury", order.orderFullNumber], ["Částka", czk(order.totalPrice)], ["Stav", "Uhrazeno"]] },
    ],
  });
  await sendMail({
    to: customerEmail(order),
    subject: `Faktura ${order.orderFullNumber} – F.X. CarWash`,
    ...mail,
    attachments: [{ filename: `faktura-${order.orderFullNumber}.pdf`, content: invoicePdf }],
  });
}

/** Obdarovaný si přidal dárkovou kartu do svého účtu – dáme vědět dárci. */
export async function sendGiftClaimedEmail(giver: { firstName: string; email: string }, card: { number: string; giftTo: string | null }) {
  const mail = renderEmail({
    preheader: `Dárková karta č. ${card.number} je předaná.`,
    kicker: "Dárková karta",
    heading: "Dárek dorazil",
    greeting: `Dobrý den, ${giver.firstName},`,
    blocks: [
      {
        type: "paragraph",
        text: `${card.giftTo ? `${card.giftTo} si` : "Obdarovaný si"} právě přidal(a) dárkovou kartu č. ${card.number} do svého účtu. Karta se Vám proto už nebude zobrazovat v sekci Moje karty.`,
      },
      { type: "paragraph", text: "Děkujeme, že jste darovali mytí u nás." },
    ],
  });
  await sendMail({ to: giver.email, subject: "Dárková karta byla předána", ...mail });
}
