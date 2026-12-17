import { COMPANY, SITE_URL } from "../config/company.js";

/* ------------------------------------------------------------------------
 * Jednotná e-mailová šablona F.X. CarWash
 * - tabulkový layout (Gmail, Outlook, Apple Mail, mobil)
 * - černobílý design podle webu, žádné emoji ani „marketingové“ barvy
 * - ke každému e-mailu se automaticky skládá i textová verze
 * ---------------------------------------------------------------------- */

export const esc = (value: unknown): string => {
  if (value === null || value === undefined) return "";
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
};

export const czk = (value: number) => `${Math.round(value).toLocaleString("cs-CZ").replace(/ /g, " ")} Kč`;

export const czDate = (date: Date | string) =>
  new Date(date).toLocaleDateString("cs-CZ", { day: "numeric", month: "numeric", year: "numeric", timeZone: "Europe/Prague" });

export const czDateTime = (date: Date | string) =>
  new Date(date).toLocaleString("cs-CZ", {
    day: "numeric",
    month: "numeric",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Europe/Prague",
  });

export type EmailBlock =
  | { type: "paragraph"; text: string }
  | { type: "items"; title?: string; items: { title: string; meta?: string[]; price?: string }[]; totals?: [string, string][] }
  | { type: "details"; title?: string; rows: [string, string][] }
  | { type: "address"; title: string; lines: string[] }
  | { type: "code"; code: string; caption?: string }
  | { type: "notice"; text: string; tone?: "info" | "warning" | "danger" }
  | { type: "steps"; title?: string; steps: string[] }
  | { type: "quote"; title?: string; text: string };

export type EmailOptions = {
  /** Krátký text zobrazený v náhledu ve schránce. */
  preheader: string;
  /** Malý nadpis nad hlavním nadpisem (např. „Objednávka 26FVE0012“). */
  kicker?: string;
  heading: string;
  greeting?: string;
  blocks: EmailBlock[];
  cta?: { label: string; url: string };
  /** Text pod tlačítkem (např. bezpečnostní upozornění). */
  afterCta?: string;
  /** Interní e-mail pro provozovatele – bez marketingové patičky. */
  internal?: boolean;
  /** Podpis – výchozí „Tým F.X. CarWash“. */
  signature?: boolean;
};

const FONT = "Helvetica, Arial, sans-serif";
const C = {
  ink: "#0b0b0b",
  text: "#2b2b2b",
  muted: "#6b6b6b",
  line: "#e6e6e6",
  soft: "#f5f5f5",
  page: "#efefef",
};

const toneColor = { info: "#0b0b0b", warning: "#a15c00", danger: "#b42318" } as const;
const toneBg = { info: "#f5f5f5", warning: "#fff7e8", danger: "#fef1f0" } as const;

function renderBlockHtml(b: EmailBlock): string {
  switch (b.type) {
    case "paragraph":
      return `<p style="margin:0 0 16px;font:15px/1.65 ${FONT};color:${C.text};">${esc(b.text).replace(/\n/g, "<br>")}</p>`;

    case "items": {
      const rows = b.items
        .map(
          (i) => `
        <tr>
          <td style="padding:14px 0;border-bottom:1px solid ${C.line};vertical-align:top;">
            <div style="font:600 15px/1.4 ${FONT};color:${C.ink};">${esc(i.title)}</div>
            ${(i.meta ?? []).map((m) => `<div style="font:13px/1.55 ${FONT};color:${C.muted};">${esc(m)}</div>`).join("")}
          </td>
          <td style="padding:14px 0 14px 16px;border-bottom:1px solid ${C.line};vertical-align:top;text-align:right;white-space:nowrap;font:600 15px/1.4 ${FONT};color:${C.ink};">${esc(i.price ?? "")}</td>
        </tr>`,
        )
        .join("");
      const totals = (b.totals ?? [])
        .map(
          ([label, value], idx, arr) => {
            const last = idx === arr.length - 1;
            return `
        <tr>
          <td style="padding:${last ? "14px" : "8px"} 0 0;font:${last ? "700 15px" : "14px"}/1.4 ${FONT};color:${last ? C.ink : C.muted};">${esc(label)}</td>
          <td style="padding:${last ? "14px" : "8px"} 0 0 16px;text-align:right;white-space:nowrap;font:${last ? "700 18px" : "14px"}/1.4 ${FONT};color:${last ? C.ink : C.muted};">${esc(value)}</td>
        </tr>`;
          },
        )
        .join("");
      return `
      ${b.title ? sectionTitle(b.title) : ""}
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 24px;border-top:2px solid ${C.ink};">
        ${rows}${totals}
      </table>`;
    }

    case "details":
      return `
      ${b.title ? sectionTitle(b.title) : ""}
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 24px;background:${C.soft};">
        <tr><td style="padding:18px 20px;">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
            ${b.rows
              .map(
                ([k, v]) => `
            <tr>
              <td style="padding:4px 12px 4px 0;font:13px/1.5 ${FONT};color:${C.muted};vertical-align:top;width:42%;">${esc(k)}</td>
              <td style="padding:4px 0;font:600 14px/1.5 ${FONT};color:${C.ink};vertical-align:top;">${esc(v).replace(/\n/g, "<br>")}</td>
            </tr>`,
              )
              .join("")}
          </table>
        </td></tr>
      </table>`;

    case "address":
      return `
      ${sectionTitle(b.title)}
      <p style="margin:0 0 24px;font:14px/1.6 ${FONT};color:${C.text};">${b.lines.filter(Boolean).map(esc).join("<br>")}</p>`;

    case "code":
      return `
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:8px 0 24px;">
        <tr><td align="center" style="padding:26px 16px;background:${C.soft};border:1px solid ${C.line};">
          <div style="font:700 34px/1 'Courier New', Courier, monospace;letter-spacing:10px;color:${C.ink};">${esc(b.code)}</div>
          ${b.caption ? `<div style="margin-top:12px;font:13px/1.5 ${FONT};color:${C.muted};">${esc(b.caption)}</div>` : ""}
        </td></tr>
      </table>`;

    case "notice": {
      const tone = b.tone ?? "info";
      return `
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 24px;">
        <tr><td style="padding:14px 18px;background:${toneBg[tone]};border-left:3px solid ${toneColor[tone]};font:14px/1.6 ${FONT};color:${C.text};">${esc(b.text).replace(/\n/g, "<br>")}</td></tr>
      </table>`;
    }

    case "steps":
      return `
      ${b.title ? sectionTitle(b.title) : ""}
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 24px;">
        ${b.steps
          .map(
            (s, i) => `
        <tr>
          <td style="width:34px;padding:0 0 12px;vertical-align:top;">
            <div style="width:24px;height:24px;background:${C.ink};color:#fff;font:700 12px/24px ${FONT};text-align:center;">${i + 1}</div>
          </td>
          <td style="padding:2px 0 12px;font:14px/1.6 ${FONT};color:${C.text};vertical-align:top;">${esc(s)}</td>
        </tr>`,
          )
          .join("")}
      </table>`;

    case "quote":
      return `
      ${b.title ? sectionTitle(b.title) : ""}
      <div style="margin:0 0 24px;padding:16px 20px;border:1px solid ${C.line};font:14px/1.65 ${FONT};color:${C.text};white-space:pre-wrap;">${esc(b.text)}</div>`;
  }
}

function sectionTitle(t: string) {
  return `<p style="margin:8px 0 10px;font:700 11px/1.4 ${FONT};letter-spacing:2px;text-transform:uppercase;color:${C.muted};">${esc(t)}</p>`;
}

function renderBlockText(b: EmailBlock): string {
  switch (b.type) {
    case "paragraph":
      return b.text;
    case "items": {
      const lines = [b.title ? b.title.toUpperCase() : "", "—".repeat(36)];
      for (const i of b.items) {
        lines.push(`${i.title}${i.price ? `  …  ${i.price}` : ""}`);
        for (const m of i.meta ?? []) lines.push(`  ${m}`);
      }
      lines.push("—".repeat(36));
      for (const [k, v] of b.totals ?? []) lines.push(`${k}: ${v}`);
      return lines.filter((l, idx) => l || idx > 0).join("\n");
    }
    case "details":
      return [b.title ? b.title.toUpperCase() : "", ...b.rows.map(([k, v]) => `${k}: ${v.replace(/\n/g, ", ")}`)].filter(Boolean).join("\n");
    case "address":
      return [b.title.toUpperCase(), ...b.lines.filter(Boolean)].join("\n");
    case "code":
      return `>>> ${b.code} <<<${b.caption ? `\n${b.caption}` : ""}`;
    case "notice":
      return `! ${b.text}`;
    case "steps":
      return [b.title ? b.title.toUpperCase() : "", ...b.steps.map((s, i) => `${i + 1}. ${s}`)].filter(Boolean).join("\n");
    case "quote":
      return [b.title ? b.title.toUpperCase() : "", b.text].filter(Boolean).join("\n");
  }
}

export function renderEmail(o: EmailOptions): { html: string; text: string } {
  // Logo má černé pozadí přímo v obrázku a pruh je přes gradient: Gmail v tmavém režimu
  // přebarví černou plochu na bílou (obrázky a gradienty ne) a bílé logo by na ní zmizelo
  const logoUrl = `${SITE_URL}/assets/images/email-logo-black.png`;
  const year = new Date().getFullYear();
  const signature = o.signature !== false && !o.internal;

  const body = o.blocks.map(renderBlockHtml).join("");

  const cta = o.cta
    ? `
      <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:8px 0 24px;">
        <tr><td bgcolor="${C.ink}" style="background:${C.ink};">
          <a href="${esc(o.cta.url)}" target="_blank" style="display:inline-block;padding:16px 30px;font:700 13px/1 ${FONT};letter-spacing:2px;text-transform:uppercase;color:#ffffff;text-decoration:none;">${esc(o.cta.label)} &nbsp;&rarr;</a>
        </td></tr>
      </table>
      ${o.afterCta ? `<p style="margin:0 0 16px;font:13px/1.6 ${FONT};color:${C.muted};">${esc(o.afterCta)}</p>` : ""}`
    : "";

  const footer = o.internal
    ? `<p style="margin:0;font:12px/1.6 ${FONT};color:${C.muted};">Automatická zpráva systému ${esc(COMPANY.brand)} · ${esc(COMPANY.web)}</p>`
    : `
      <p style="margin:0 0 6px;font:700 12px/1.6 ${FONT};letter-spacing:1px;text-transform:uppercase;color:${C.ink};">${esc(COMPANY.brand)}</p>
      <p style="margin:0 0 12px;font:12px/1.7 ${FONT};color:${C.muted};">
        Bezkontaktní mycí centrum · ${esc(COMPANY.washAddress)} · nonstop<br>
        <a href="mailto:${esc(COMPANY.email)}" style="color:${C.muted};text-decoration:underline;">${esc(COMPANY.email)}</a> · <a href="${esc(COMPANY.phoneHref)}" style="color:${C.muted};text-decoration:none;">${esc(COMPANY.phone)}</a> · <a href="${esc(SITE_URL)}" style="color:${C.muted};text-decoration:underline;">${esc(COMPANY.web)}</a>
      </p>
      <p style="margin:0;font:11px/1.6 ${FONT};color:#9a9a9a;">
        ${esc(COMPANY.legalName)}, ${esc(COMPANY.street)}, ${esc(COMPANY.zipCity)} · IČ ${esc(COMPANY.ico)}, DIČ ${esc(COMPANY.dic)}<br>
        © ${year} ${esc(COMPANY.legalName)} Tento e-mail se týká Vašeho účtu nebo objednávky, proto jej zasíláme i bez souhlasu s obchodními sděleními.
      </p>`;

  const html = `<!DOCTYPE html>
<html lang="cs" xmlns="http://www.w3.org/1999/xhtml">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="x-apple-disable-message-reformatting">
<meta name="color-scheme" content="light">
<meta name="supported-color-schemes" content="light">
<title>${esc(o.heading)}</title>
<style>
  body{margin:0;padding:0;-webkit-text-size-adjust:100%;}
  a{color:${C.ink};}
  @media only screen and (max-width:620px){
    .container{width:100%!important;}
    .px{padding-left:24px!important;padding-right:24px!important;}
    .logo{padding-left:8px!important;padding-right:8px!important;}
    .h1{font-size:24px!important;}
  }
</style>
</head>
<body style="margin:0;padding:0;background:${C.page};">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;">${esc(o.preheader)}&#8199;&#65279;&#847;&#8199;&#65279;&#847;&#8199;&#65279;&#847;&#8199;&#65279;&#847;</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${C.page}" style="background:${C.page};">
  <tr><td align="center" style="padding:32px 12px;">
    <table role="presentation" class="container" width="600" cellpadding="0" cellspacing="0" border="0" style="width:600px;max-width:600px;">
      <tr><td bgcolor="#0b0b0b" style="background-color:#0b0b0b;background-image:linear-gradient(#0b0b0b,#0b0b0b);padding:12px 24px;" class="logo">
        <a href="${esc(SITE_URL)}" target="_blank" style="text-decoration:none;">
          <img src="${esc(logoUrl)}" width="136" height="104" alt="${esc(COMPANY.brand)}" style="display:block;width:136px;height:104px;border:0;background-color:#0b0b0b;color:#ffffff;font:700 18px ${FONT};">
        </a>
      </td></tr>
      <tr><td bgcolor="#ffffff" style="background:#ffffff;padding:40px 40px 16px;" class="px">
        ${o.kicker ? `<p style="margin:0 0 10px;font:700 11px/1.4 ${FONT};letter-spacing:2px;text-transform:uppercase;color:${C.muted};">${esc(o.kicker)}</p>` : ""}
        <h1 class="h1" style="margin:0 0 24px;font:800 28px/1.2 ${FONT};letter-spacing:-0.3px;color:${C.ink};">${esc(o.heading)}</h1>
        ${o.greeting ? `<p style="margin:0 0 16px;font:15px/1.65 ${FONT};color:${C.text};">${esc(o.greeting)}</p>` : ""}
        ${body}
        ${cta}
        ${signature ? `<p style="margin:8px 0 24px;font:15px/1.65 ${FONT};color:${C.text};">S pozdravem<br><strong style="color:${C.ink};">Tým ${esc(COMPANY.brand)}</strong></p>` : ""}
      </td></tr>
      <tr><td bgcolor="#ffffff" style="background:#ffffff;padding:0 40px;" class="px"><div style="border-top:1px solid ${C.line};font-size:0;line-height:0;">&nbsp;</div></td></tr>
      <tr><td bgcolor="#ffffff" style="background:#ffffff;padding:24px 40px 32px;" class="px">${footer}</td></tr>
    </table>
  </td></tr>
</table>
</body>
</html>`;

  const textParts = [
    o.kicker ?? "",
    o.heading.toUpperCase(),
    "",
    o.greeting ?? "",
    ...o.blocks.map((b) => `${renderBlockText(b)}\n`),
    o.cta ? `${o.cta.label}: ${o.cta.url}\n` : "",
    o.afterCta ?? "",
    signature ? `S pozdravem\nTým ${COMPANY.brand}\n` : "",
    "—",
    o.internal
      ? `Automatická zpráva systému ${COMPANY.brand}`
      : `${COMPANY.brand} · ${COMPANY.washAddress}\n${COMPANY.email} · ${COMPANY.phone} · ${COMPANY.web}\n${COMPANY.legalName}, ${COMPANY.street}, ${COMPANY.zipCity}, IČ ${COMPANY.ico}`,
  ];
  const text = textParts
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

  return { html, text };
}
