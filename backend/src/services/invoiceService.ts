import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import puppeteer, { Browser } from "puppeteer";
import type { Card, CreditNote, Order, OrderItem } from "@prisma/client";
import { COMPANY } from "../config/company.js";
import { logger } from "../utils/logger.js";

type OrderForDoc = Order & {
  items: OrderItem[];
  user?: { firstName: string; lastName: string; email: string; address?: string | null; city?: string | null; zipCode?: string | null } | null;
};

const VAT_RATE = 0.21;

const esc = (value: unknown): string => {
  if (value === null || value === undefined) return "";
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
};

const money = (val: number) =>
  `${val.toLocaleString("cs-CZ", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}&nbsp;Kč`;

const date = (d: Date | string) =>
  new Date(d).toLocaleDateString("cs-CZ", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "Europe/Prague" });

/** Rozpočet DPH z ceny s DPH (koeficientový výpočet, zaokrouhlení na haléře). */
export const splitVat = (gross: number) => {
  const base = Math.round((gross / (1 + VAT_RATE)) * 100) / 100;
  return { base, vat: Math.round((gross - base) * 100) / 100, gross };
};

/* ---------- logo (bílé, vloženo přímo do PDF) ---------- */
let logoDataUri = "";
try {
  const here = path.dirname(fileURLToPath(import.meta.url));
  const candidates = [path.resolve(here, "..", "assets", "logo-white.png"), path.resolve(here, "..", "..", "assets", "logo-white.png")];
  const file = candidates.find((p) => fs.existsSync(p));
  if (file) logoDataUri = `data:image/png;base64,${fs.readFileSync(file).toString("base64")}`;
} catch {
  /* bez loga se použije textová značka */
}

/* ---------- sdílený headless prohlížeč (spouštět Chrome pro každou fakturu je drahé) ---------- */
let browserPromise: Promise<Browser> | null = null;

async function getBrowser(): Promise<Browser> {
  if (!browserPromise) {
    browserPromise = puppeteer.launch({ headless: true, args: ["--no-sandbox", "--disable-dev-shm-usage"] }).then((b) => {
      b.on("disconnected", () => {
        browserPromise = null;
      });
      return b;
    });
    browserPromise.catch(() => {
      browserPromise = null;
    });
  }
  return browserPromise;
}

async function htmlToPdf(html: string): Promise<Buffer> {
  const browser = await getBrowser();
  const page = await browser.newPage();
  try {
    await page.setContent(html, { waitUntil: "load" });
    const pdf = await page.pdf({ format: "A4", printBackground: true, margin: { top: "0", right: "0", bottom: "0", left: "0" } });
    return Buffer.from(pdf);
  } finally {
    await page.close().catch(() => undefined);
  }
}

/* ---------- popis položky na dokladu ---------- */
export function describeItem(item: OrderItem): { title: string; lines: string[] } {
  const lines: string[] = [];
  if (item.delivery) {
    const many = item.quantity > 1;
    if (item.credit) lines.push(`Kredit ${item.credit.toLocaleString("cs-CZ")} Kč${many ? " na každou kartu" : ""}`);
    if (item.assignedCards.length) lines.push(`${item.assignedCards.length > 1 ? "Čísla karet" : "Číslo karty"}: ${item.assignedCards.join(", ")}`);
    lines.push(`Doručení: ${item.shipping === "op" ? "osobní převzetí v mycím centru" : "Česká pošta"}`);
    if (item.giftTo) lines.push(`Dárek pro: ${item.giftTo}`);
  } else {
    if (item.cardNumber) lines.push(`Karta č. ${item.cardNumber}`);
    if (item.credit) lines.push(`Kredit na kartu ${item.credit.toLocaleString("cs-CZ")} Kč`);
  }
  return { title: item.name, lines };
}

function buyerBlock(order: OrderForDoc) {
  const name = order.companyName || [order.customerFirstName ?? order.user?.firstName, order.customerLastName ?? order.user?.lastName].filter(Boolean).join(" ");
  const street = order.companyName ? order.companyAddress : order.address || order.user?.address;
  const city = order.companyName
    ? [order.companyZipCode, order.companyCity].filter(Boolean).join(" ")
    : [order.zipCode || order.user?.zipCode, order.city || order.user?.city].filter(Boolean).join(" ");
  const tax = [order.companyICO ? `IČ: ${esc(order.companyICO)}` : "", order.companyDIC ? `DIČ: ${esc(order.companyDIC)}` : ""].filter(Boolean).join(" &nbsp;·&nbsp; ");
  const email = order.customerEmail ?? order.user?.email;
  return `
    <div class="party-name">${esc(name)}</div>
    <div class="party-detail">${[street, city].filter(Boolean).map(esc).join("<br>")}${email ? `<br>${esc(email)}` : ""}</div>
    ${tax ? `<div class="party-tax">${tax}</div>` : ""}`;
}

const STYLE = `
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body { font-family: "Helvetica Neue", Helvetica, Arial, sans-serif; font-size: 10px; color: #111; line-height: 1.5; }
  .band { background: #0b0b0b; color: #fff; padding: 34px 56px 30px; display: flex; justify-content: space-between; align-items: flex-end; }
  .band img { width: 120px; display: block; }
  .band .brand-text { font-size: 22px; font-weight: 800; letter-spacing: .06em; }
  .doc-label { font-size: 8px; font-weight: 700; letter-spacing: .22em; text-transform: uppercase; opacity: .7; text-align: right; margin-bottom: 6px; }
  .doc-number { font-size: 22px; font-weight: 800; letter-spacing: .02em; text-align: right; }
  .wrap { padding: 32px 56px 40px; }
  .meta { display: grid; grid-template-columns: repeat(4, 1fr); border: 1px solid #e4e4e4; margin-bottom: 26px; }
  .meta div { padding: 12px 14px; border-right: 1px solid #e4e4e4; }
  .meta div:last-child { border-right: 0; }
  .label { font-size: 7px; font-weight: 700; letter-spacing: .18em; text-transform: uppercase; color: #6b6b6b; margin-bottom: 5px; }
  .value { font-size: 10.5px; font-weight: 600; }
  .parties { display: flex; gap: 18px; margin-bottom: 26px; }
  .party { flex: 1; border: 1px solid #e4e4e4; padding: 16px 18px; }
  .party-name { font-size: 12px; font-weight: 700; margin-bottom: 4px; }
  .party-detail { color: #444; }
  .party-tax { margin-top: 8px; color: #444; }
  .party-reg { margin-top: 6px; font-size: 7.5px; color: #6b6b6b; }
  table.items { width: 100%; border-collapse: collapse; margin-bottom: 18px; }
  table.items th { font-size: 7px; font-weight: 700; letter-spacing: .14em; text-transform: uppercase; color: #6b6b6b; text-align: right; padding: 8px 6px; border-bottom: 2px solid #111; }
  table.items th:first-child, table.items td:first-child { text-align: left; padding-left: 0; }
  table.items td { padding: 10px 6px; border-bottom: 1px solid #ececec; text-align: right; vertical-align: top; white-space: nowrap; }
  table.items td:first-child { white-space: normal; }
  .item-title { font-weight: 700; font-size: 10.5px; }
  .item-line { color: #555; font-size: 9px; }
  .bottom { display: flex; justify-content: space-between; align-items: flex-start; gap: 24px; }
  .paid { border: 2px solid #111; padding: 12px 16px; max-width: 260px; }
  .paid strong { display: block; font-size: 11px; letter-spacing: .12em; text-transform: uppercase; margin-bottom: 3px; }
  .totals { width: 260px; }
  .totals .row { display: flex; justify-content: space-between; padding: 5px 0; color: #444; }
  .totals .grand { border-top: 2px solid #111; margin-top: 6px; padding-top: 10px; color: #111; font-size: 15px; font-weight: 800; }
  .vat-table { width: 100%; border-collapse: collapse; margin-top: 18px; }
  .vat-table th, .vat-table td { font-size: 8.5px; padding: 5px 6px; text-align: right; border-bottom: 1px solid #ececec; }
  .vat-table th { color: #6b6b6b; font-weight: 700; }
  .vat-table th:first-child, .vat-table td:first-child { text-align: left; padding-left: 0; }
  .note { margin-top: 22px; padding: 12px 14px; background: #f5f5f5; color: #333; }
  .footer { position: fixed; bottom: 0; left: 0; right: 0; padding: 14px 56px 22px; border-top: 1px solid #e4e4e4; display: flex; justify-content: space-between; font-size: 8px; color: #6b6b6b; }
`;

function supplierBlock() {
  return `
    <div class="party-name">${esc(COMPANY.legalName)}</div>
    <div class="party-detail">${esc(COMPANY.street)}<br>${esc(COMPANY.zipCity)}</div>
    <div class="party-tax">IČ: ${esc(COMPANY.ico)} &nbsp;·&nbsp; DIČ: ${esc(COMPANY.dic)}${COMPANY.bankAccount ? `<br>Bankovní účet: ${esc(COMPANY.bankAccount)}` : ""}</div>
    <div class="party-reg">${esc(COMPANY.register)}</div>`;
}

function shell(label: string, number: string, body: string) {
  const brand = logoDataUri ? `<img src="${logoDataUri}" alt="${esc(COMPANY.brand)}">` : `<div class="brand-text">F.X. CARWASH</div>`;
  return `<!DOCTYPE html><html lang="cs"><head><meta charset="utf-8"><style>${STYLE}</style></head><body>
  <div class="band">${brand}<div><div class="doc-label">${esc(label)}</div><div class="doc-number">${esc(number)}</div></div></div>
  <div class="wrap">${body}</div>
  <div class="footer"><span>${esc(COMPANY.legalName)} · ${esc(COMPANY.email)} · ${esc(COMPANY.phone)} · ${esc(COMPANY.web)}</span><span>Vystaveno elektronicky</span></div>
  </body></html>`;
}

/** Faktura – daňový doklad k zaplacené objednávce. */
export async function renderInvoicePdf(order: OrderForDoc, issuedAt: Date = order.invoiceIssuedAt ?? new Date()): Promise<Buffer> {
  const rows = order.items
    .map((item) => {
      const total = item.price * item.quantity;
      const { base, vat } = splitVat(total);
      const d = describeItem(item);
      return `<tr>
        <td><div class="item-title">${esc(d.title)}</div>${d.lines.map((l) => `<div class="item-line">${esc(l)}</div>`).join("")}</td>
        <td>${item.quantity}</td>
        <td>${money(item.price)}</td>
        <td>${money(base)}</td>
        <td>21 %</td>
        <td>${money(vat)}</td>
        <td><strong>${money(total)}</strong></td>
      </tr>`;
    })
    .join("");

  // Sleva ze slevového kódu jako samostatný záporný řádek, aby řádky dávaly součet faktury
  const discountRow = (() => {
    if (!order.promoDiscount) return "";
    const d = splitVat(order.promoDiscount);
    return `<tr>
        <td><div class="item-title">Sleva${order.promoCodeText ? ` – kód ${esc(order.promoCodeText)}` : ""}</div></td>
        <td>1</td>
        <td>−${money(d.gross)}</td>
        <td>−${money(d.base)}</td>
        <td>21 %</td>
        <td>−${money(d.vat)}</td>
        <td><strong>−${money(d.gross)}</strong></td>
      </tr>`;
  })();

  const { base, vat, gross } = splitVat(order.totalPrice);

  const body = `
    <div class="meta">
      <div><div class="label">Datum vystavení</div><div class="value">${date(issuedAt)}</div></div>
      <div><div class="label">Datum zdanitelného plnění</div><div class="value">${date(order.createdAt)}</div></div>
      <div><div class="label">Variabilní symbol</div><div class="value">${esc(order.orderIdentifier)}</div></div>
      <div><div class="label">Forma úhrady</div><div class="value">Platební karta online</div></div>
    </div>
    <div class="parties">
      <div class="party"><div class="label">Dodavatel</div>${supplierBlock()}</div>
      <div class="party"><div class="label">Odběratel</div>${buyerBlock(order)}</div>
    </div>
    <table class="items">
      <thead><tr><th style="width:38%">Popis plnění</th><th>Ks</th><th>Cena/ks</th><th>Základ</th><th>DPH %</th><th>DPH</th><th>Celkem</th></tr></thead>
      <tbody>${rows}${discountRow}</tbody>
    </table>
    <div class="bottom">
      <div class="paid"><strong>Uhrazeno</strong>Faktura byla zaplacena platební kartou dne <span style="white-space:nowrap">${date(order.createdAt)}</span>. Neplaťte.</div>
      <div class="totals">
        <div class="row"><span>Základ daně 21 %</span><span>${money(base)}</span></div>
        <div class="row"><span>DPH 21 %</span><span>${money(vat)}</span></div>
        <div class="row grand"><span>Celkem</span><span>${money(gross)}</span></div>
      </div>
    </div>
    <div class="note">Číslo objednávky: ${esc(order.orderIdentifier)}. Kredit lze čerpat v mycím centru F.X. CarWash, ${esc(COMPANY.washAddress)}.${order.promoCodeText ? ` Uplatněn slevový kód ${esc(order.promoCodeText)}${order.promoDiscount ? ` (sleva ${money(order.promoDiscount)})` : ""}.` : ""} Faktura je zároveň daňovým dokladem.</div>`;

  return htmlToPdf(shell("Faktura – daňový doklad", order.orderFullNumber, body));
}

/** Opravný daňový doklad (dobropis) k vrácené platbě. */
export async function renderCreditNotePdf(order: OrderForDoc, note: Pick<CreditNote, "number" | "amount" | "reason" | "createdAt">): Promise<Buffer> {
  const { base, vat, gross } = splitVat(note.amount);
  const body = `
    <div class="meta">
      <div><div class="label">Datum vystavení</div><div class="value">${date(note.createdAt)}</div></div>
      <div><div class="label">Datum zdanitelného plnění</div><div class="value">${date(note.createdAt)}</div></div>
      <div><div class="label">K faktuře</div><div class="value">${esc(order.orderFullNumber)}</div></div>
      <div><div class="label">Forma vrácení</div><div class="value">Na platební kartu</div></div>
    </div>
    <div class="parties">
      <div class="party"><div class="label">Dodavatel</div>${supplierBlock()}</div>
      <div class="party"><div class="label">Odběratel</div>${buyerBlock(order)}</div>
    </div>
    <table class="items">
      <thead><tr><th style="width:52%">Důvod opravy</th><th>Základ</th><th>DPH %</th><th>DPH</th><th>Celkem</th></tr></thead>
      <tbody><tr>
        <td><div class="item-title">Vrácení platby k faktuře ${esc(order.orderFullNumber)}</div><div class="item-line">${esc(note.reason)}</div></td>
        <td>−${money(base)}</td><td>21 %</td><td>−${money(vat)}</td><td><strong>−${money(gross)}</strong></td>
      </tr></tbody>
    </table>
    <div class="bottom">
      <div class="paid"><strong>Vráceno</strong>Částka ${money(gross)} byla vrácena na platební kartu, kterou byla objednávka zaplacena. Připsání trvá obvykle 5–10 dní.</div>
      <div class="totals">
        <div class="row"><span>Oprava základu 21 %</span><span>−${money(base)}</span></div>
        <div class="row"><span>Oprava DPH 21 %</span><span>−${money(vat)}</span></div>
        <div class="row grand"><span>Celkem</span><span>−${money(gross)}</span></div>
      </div>
    </div>`;

  return htmlToPdf(shell("Opravný daňový doklad", note.number, body));
}

/** Zavřít sdílený prohlížeč (při vypnutí serveru). */
/* ---------- dárkový poukaz ---------- */

const VOUCHER_STYLE = `
  * { box-sizing: border-box; margin: 0; padding: 0; }
  @page { size: A4; margin: 0; }
  body { font-family: "Helvetica Neue", Helvetica, Arial, sans-serif; color: #111; }
  .page { width: 210mm; height: 297mm; display: flex; flex-direction: column; page-break-after: always; }
  .page:last-child { page-break-after: auto; }
  .hero { background: #0b0b0b; color: #fff; padding: 22mm 20mm 18mm; flex: 0 0 auto; position: relative; overflow: hidden; }
  .hero::after { content: ""; position: absolute; right: -30mm; top: -30mm; width: 110mm; height: 110mm; border: 1px solid rgba(255,255,255,.12); transform: rotate(18deg); }
  .hero img { width: 46mm; display: block; margin-bottom: 18mm; }
  .hero .brand-text { font-size: 24px; font-weight: 800; letter-spacing: .06em; margin-bottom: 18mm; }
  .kicker { font-size: 9px; font-weight: 700; letter-spacing: .32em; text-transform: uppercase; opacity: .65; margin-bottom: 4mm; }
  .title { font-size: 40px; font-weight: 800; letter-spacing: .02em; text-transform: uppercase; line-height: 1.05; }
  .amount { margin-top: 10mm; font-size: 58px; font-weight: 800; letter-spacing: -.01em; }
  .amount small { font-size: 18px; font-weight: 600; opacity: .7; margin-left: 3mm; letter-spacing: .04em; }
  .body { padding: 14mm 20mm 0; flex: 1; }
  .to { font-size: 22px; font-weight: 700; margin-bottom: 6mm; }
  .to span { font-size: 10px; font-weight: 700; letter-spacing: .24em; text-transform: uppercase; color: #777; display: block; margin-bottom: 2mm; }
  .message { font-size: 15px; line-height: 1.6; color: #222; border-left: 3px solid #111; padding: 2mm 0 2mm 6mm; margin-bottom: 6mm; white-space: pre-line; font-style: italic; }
  .from { font-size: 13px; color: #444; margin-bottom: 10mm; }
  .codes { display: flex; gap: 6mm; margin-bottom: 9mm; }
  .code { flex: 1; border: 1.5px solid #111; padding: 5mm 6mm; }
  .code .label { font-size: 8px; font-weight: 700; letter-spacing: .22em; text-transform: uppercase; color: #6b6b6b; margin-bottom: 2mm; }
  .code .value { font-size: 20px; font-weight: 800; letter-spacing: .08em; font-family: "Courier New", monospace; }
  .how { font-size: 11px; line-height: 1.65; color: #333; }
  .how h3 { font-size: 9px; letter-spacing: .24em; text-transform: uppercase; margin-bottom: 3mm; color: #111; }
  .how ol { padding-left: 5mm; }
  .how li { margin-bottom: 1.5mm; }
  .foot { padding: 8mm 20mm 12mm; font-size: 8.5px; color: #6b6b6b; border-top: 1px solid #e4e4e4; display: flex; justify-content: space-between; }
`;

/** Dárkový poukaz k vytištění – jedna strana A4 na každou dárkovou kartu. */
export async function renderGiftVoucherPdf(cards: Card[]): Promise<Buffer> {
  const brand = logoDataUri ? `<img src="${logoDataUri}" alt="${esc(COMPANY.brand)}">` : `<div class="brand-text">F.X. CARWASH</div>`;
  const pages = cards
    .map((card) => {
      const code = card.claimCode ? `${card.claimCode.slice(0, 4)}-${card.claimCode.slice(4)}` : null;
      return `<section class="page">
        <div class="hero">
          ${brand}
          <div class="kicker">Mycí centrum Horní Bříza</div>
          <div class="title">Dárkový poukaz</div>
          <div class="amount">${card.credit.toLocaleString("cs-CZ")}<small>KČ KREDITU</small></div>
        </div>
        <div class="body">
          <div class="to"><span>Pro</span>${esc(card.giftTo)}</div>
          ${card.giftMessage ? `<div class="message">${esc(card.giftMessage)}</div>` : ""}
          ${card.giftFrom ? `<div class="from">S přáním od: <strong>${esc(card.giftFrom)}</strong></div>` : ""}
          <div class="codes">
            <div class="code"><div class="label">Číslo karty</div><div class="value">${esc(card.number)}</div></div>
            ${code ? `<div class="code"><div class="label">Kód pro převzetí</div><div class="value">${esc(code)}</div></div>` : ""}
          </div>
          <div class="how">
            <h3>Jak poukaz použít</h3>
            <ol>
              <li>Kartu přiložte ke čtečce v kterémkoli boxu nebo u vysavače – kredit se odečítá podle doby mytí. Otevřeno nonstop.</li>
              <li>Chcete vidět zůstatek a dobíjet online? Zaregistrujte se na ${esc(COMPANY.web)}, v sekci Moje karty klikněte na „Dostali jste kartu darem?“ a zadejte číslo karty a kód pro převzetí.</li>
              <li>Kredit platí 24 měsíců od nabití (podle obchodních podmínek). Adresa: ${esc(COMPANY.washAddress)}.</li>
            </ol>
          </div>
        </div>
        <div class="foot"><span>${esc(COMPANY.legalName)} · ${esc(COMPANY.web)} · ${esc(COMPANY.phone)}</span><span>Poukaz není daňovým dokladem</span></div>
      </section>`;
    })
    .join("");
  const html = `<!DOCTYPE html><html lang="cs"><head><meta charset="utf-8"><style>${VOUCHER_STYLE}</style></head><body>${pages}</body></html>`;
  return htmlToPdf(html);
}

export async function closeInvoiceBrowser() {
  if (!browserPromise) return;
  try {
    const b = await browserPromise;
    await b.close();
  } catch (err) {
    logger.warn({ err }, "Zavření prohlížeče pro PDF selhalo");
  }
}
