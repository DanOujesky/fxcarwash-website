/**
 * Náhled všech e-mailů a PDF (faktura, dobropis, dárkový poukaz) s vymyšlenými daty.
 * Nic se neodesílá, nepotřebuje databázi, Stripe ani Nayax.
 *
 *   npm run preview:mails --workspace backend
 *
 * Výsledek: backend/mail-preview/index.html (otevře se v prohlížeči).
 */
import path from "path";
import fs from "fs";
import { exec } from "child_process";
import { fileURLToPath } from "url";

const here = path.dirname(fileURLToPath(import.meta.url));
const outDir = path.resolve(here, "../mail-preview");
fs.rmSync(outDir, { recursive: true, force: true });

process.env.MAIL_PREVIEW_DIR = outDir;
// Resend klient vyžaduje klíč už při importu – v náhledu se nepoužije
process.env.EMAIL_PASS ||= "re_preview";

const { previewLog } = await import("../src/mails/send.js");
const account = await import("../src/mails/accountMails.js");
const contact = await import("../src/mails/contactMails.js");
const orders = await import("../src/mails/orderMails.js");
const docs = await import("../src/services/invoiceService.js");

const now = new Date();
const user = { firstName: "Jan", lastName: "Novák", email: "jan.novak@example.cz", phone: "+420 777 123 456" };

let itemSeq = 0;
const item = (o: Record<string, unknown>) =>
  ({
    id: `item-${++itemSeq}`,
    orderId: "order",
    productId: null,
    name: "F.X. karta",
    price: 1000,
    quantity: 1,
    credit: 1000,
    cardNumber: null,
    delivery: false,
    shipping: null,
    fulfillment: "DONE",
    fulfilledQuantity: 1,
    fulfillmentError: null,
    fulfillmentAttempts: 1,
    assignedCards: [],
    giftTo: null,
    giftFrom: null,
    giftMessage: null,
    ...o,
  }) as any;

const order = (n: number, items: any[], extra: Record<string, unknown> = {}) =>
  ({
    id: `order-${n}`,
    orderFullNumber: `26FVE000${n}`,
    orderNumberCount: n,
    orderIdentifier: Number(`202600${n}`),
    userId: "user",
    totalPrice: items.reduce((s, i) => s + i.price * i.quantity, 0) - Number(extra.promoDiscount ?? 0),
    currency: "CZK",
    phone: user.phone,
    address: "Dlouhá 12",
    zipCode: "301 00",
    city: "Plzeň",
    country: "Česká republika",
    companyName: null,
    companyICO: null,
    companyDIC: null,
    companyAddress: null,
    companyZipCode: null,
    companyCity: null,
    status: "PAID",
    stripeId: `cs_test_${n}`,
    stripePaymentIntent: null,
    customerFirstName: user.firstName,
    customerLastName: user.lastName,
    customerEmail: user.email,
    shippingStatus: items.some((i) => i.delivery) ? "PENDING" : "NOT_REQUIRED",
    trackingNumber: null,
    shippedAt: null,
    readyAt: null,
    deliveredAt: null,
    adminNote: null,
    invoicePdf: null,
    invoiceIssuedAt: now,
    refundedAmount: 0,
    promoCodeId: null,
    promoCodeText: null,
    promoDiscount: 0,
    createdAt: now,
    updatedAt: now,
    items,
    user,
    ...extra,
  }) as any;

// 1) Dárková karta poštou + slevový kód + firemní údaje
const giftOrder = order(
  1,
  [
    item({
      name: "Dárková F.X. karta s kreditem 1 500 Kč",
      price: 1500,
      credit: 1500,
      delivery: true,
      shipping: "cp",
      assignedCards: ["141"],
      giftTo: "Petra Nováková",
      giftFrom: "Honza",
      giftMessage: "Všechno nejlepší k narozeninám! Ať se auto leskne.",
    }),
  ],
  {
    promoCodeText: "LETO10",
    promoDiscount: 150,
    companyName: "Novák Auto s.r.o.",
    companyICO: "12345678",
    companyDIC: "CZ12345678",
    companyAddress: "Průmyslová 5",
    companyZipCode: "301 00",
    companyCity: "Plzeň",
  },
);
// 2) Dobití kreditu na existující kartu
const topupOrder = order(2, [item({ name: "Dobití kreditu na kartu 140", price: 500, credit: 550, cardNumber: "140" })]);
// 3) Nová karta k osobnímu vyzvednutí
const pickupOrder = order(3, [item({ name: "F.X. karta s kreditem 1 000 Kč", delivery: true, shipping: "op", assignedCards: ["142"] })], {
  trackingNumber: null,
});
const shippedOrder = { ...giftOrder, shippingStatus: "SHIPPED", trackingNumber: "DR1234567890C", shippedAt: now };

const giftCard = {
  id: "card",
  number: "141",
  identifier: "X",
  cardId: null,
  email: null,
  credit: 1500,
  status: "ACTIVE",
  name: null,
  userId: "user",
  createdAt: now,
  assignedAt: now,
  giftTo: "Petra Nováková",
  giftFrom: "Honza",
  giftMessage: "Všechno nejlepší k narozeninám! Ať se auto leskne.",
  claimCode: "K7MP4XQ2",
  giftOrderId: giftOrder.id,
} as any;

console.log("Vytvářím PDF…");
const invoice = await docs.renderInvoicePdf(giftOrder);
const topupInvoice = await docs.renderInvoicePdf(topupOrder);
const voucher = { filename: "darkovy-poukaz.pdf", content: await docs.renderGiftVoucherPdf([giftCard]) };
const note = { number: "26DOB0001", amount: 500, reason: "Zákazník si to rozmyslel", createdAt: now };
const creditNote = await docs.renderCreditNotePdf({ ...topupOrder, refundedAmount: 500 }, note);

console.log("Vytvářím e-maily…");
const failures = [{ itemId: "item-x", itemName: "Dobití kreditu na kartu 140", error: "Nayax: karta nenalezena" }];

await account.sendWelcomeEmail(user);
await account.sendPasswordResetCode(user, "482913");
await account.sendPasswordChangedEmail(user);
await account.sendAccountDeletedEmail(user);
await contact.sendContactAutoReply({ email: user.email, telephone: user.phone, message: "Dobrý den, máte otevřeno i o svátcích?" });
await contact.sendContactToCompany({ email: user.email, telephone: user.phone, message: "Dobrý den, máte otevřeno i o svátcích?" });
await orders.sendOrderConfirmation(giftOrder, invoice, [], voucher);
await orders.sendOrderConfirmation(topupOrder, topupInvoice);
await orders.sendOrderConfirmation(topupOrder, topupInvoice, failures);
await orders.sendNewOrderNotification(giftOrder, invoice);
await orders.sendNewOrderNotification(topupOrder, topupInvoice, failures);
await orders.sendOrderCompletedEmail(giftOrder, invoice, voucher);
await orders.sendShippedEmail(shippedOrder);
await orders.sendOrderConfirmation(pickupOrder, invoice);
await orders.sendRefundEmail({ ...topupOrder, refundedAmount: 500 }, note, creditNote);
await orders.sendInvoiceCopyEmail(giftOrder, invoice);
await orders.sendGiftClaimedEmail(user, giftCard);
await orders.sendWaitlistAvailableEmail(user);
await orders.sendLowStockAlert(3);
await docs.closeInvoiceBrowser();

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
const rows = previewLog
  .map(
    (m) => `<li data-file="${m.file}"><b>${esc(m.subject)}</b><small>${m.kind === "system" ? "pro provozovatele" : "pro zákazníka"} · ${esc(m.to)}</small>${m.attachments
      .map((a) => `<a href="${a}" target="_blank">📎 ${esc(a.replace(/^\d+-/, ""))}</a>`)
      .join("")}</li>`,
  )
  .join("");
fs.writeFileSync(
  path.join(outDir, "index.html"),
  `<!DOCTYPE html><html lang="cs"><head><meta charset="utf-8"><title>Náhled e-mailů – F.X. CarWash</title><style>
  body{margin:0;display:flex;height:100vh;font-family:system-ui,sans-serif;background:#f2f2f2}
  ul{list-style:none;margin:0;padding:12px;width:360px;overflow:auto;background:#111;color:#eee;box-sizing:border-box}
  li{padding:10px 12px;border-radius:8px;cursor:pointer;margin-bottom:4px}
  li:hover,li.on{background:#2a2a2a} li b{display:block;font-size:14px} li small{color:#999;font-size:12px}
  li a{display:block;color:#7fb8ff;font-size:12px;margin-top:4px}
  iframe{flex:1;border:0;background:#fff}
  </style></head><body><ul>${rows}</ul><iframe name="v"></iframe><script>
  const lis=[...document.querySelectorAll('li')];
  const show=(li)=>{lis.forEach(l=>l.classList.toggle('on',l===li));document.querySelector('iframe').src=li.dataset.file;};
  lis.forEach(li=>li.addEventListener('click',e=>{if(e.target.tagName!=='A')show(li)}));show(lis[0]);
  </script></body></html>`,
);

const index = path.join(outDir, "index.html");
console.log(`Hotovo: ${previewLog.length} e-mailů → ${index}`);
if (!process.argv.includes("--no-open")) {
  exec(process.platform === "win32" ? `start "" "${index}"` : `${process.platform === "darwin" ? "open" : "xdg-open"} "${index}"`);
}
process.exit(0);
