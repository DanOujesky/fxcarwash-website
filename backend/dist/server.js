// src/server.ts
import "dotenv/config";
import express9 from "express";
import helmet from "helmet";
import cors from "cors";
import cookieParser from "cookie-parser";

// src/utils/authLimiter.ts
import rateLimit from "express-rate-limit";
var spamLimiter = rateLimit({
  windowMs: 15 * 60 * 1e3,
  max: 600,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    status: 429,
    message: "P\u0159\xEDli\u0161 mnoho po\u017Eadavk\u016F z t\xE9to IP adresy, zkuste to pros\xEDm pozd\u011Bji."
  },
  handler: (req, res, next, options) => {
    console.warn(`Rate limit p\u0159ekro\u010Den pro IP: ${req.ip}`);
    res.status(options.statusCode).json({ error: "P\u0159\xEDli\u0161 mnoho po\u017Eadavk\u016F. Zkuste to pros\xEDm za chv\xEDli." });
  }
});
var registerLimiter = rateLimit({
  windowMs: 15 * 60 * 1e3,
  max: 5,
  message: { error: "P\u0159\xEDli\u0161 mnoho pokus\u016F, zkuste to pros\xEDm za 15 minut." }
});
var loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1e3,
  max: 8,
  skipSuccessfulRequests: true,
  message: { error: "P\u0159\xEDli\u0161 mnoho pokus\u016F, zkuste to pros\xEDm za 15 minut." }
});
var orderLimiter = rateLimit({
  windowMs: 15 * 60 * 1e3,
  max: 10,
  message: { error: "P\u0159\xEDli\u0161 mnoho pokus\u016F o platbu. Zkuste to pros\xEDm za 15 minut." }
});
var requestResetLimiter = rateLimit({
  windowMs: 15 * 60 * 1e3,
  max: 3,
  message: { error: "P\u0159\xEDli\u0161 mnoho \u017E\xE1dost\xED o e-mail. Zkuste to pros\xEDm za 15 minut." }
});
var verifyCodeLimiter = rateLimit({
  windowMs: 15 * 60 * 1e3,
  max: 10,
  message: { error: "P\u0159\xEDli\u0161 mnoho pokus\u016F, zkuste to pros\xEDm za 15 minut." }
});
var newPasswordLimiter = rateLimit({
  windowMs: 15 * 60 * 1e3,
  max: 5,
  message: { error: "P\u0159\xEDli\u0161 mnoho pokus\u016F, zkuste to pros\xEDm za 15 minut." }
});
var contactLimiter = rateLimit({
  windowMs: 60 * 60 * 1e3,
  max: 5,
  message: { error: "P\u0159\xEDli\u0161 mnoho zpr\xE1v, zkuste to pros\xEDm za hodinu." }
});
var codeGuessLimiter = rateLimit({
  windowMs: 15 * 60 * 1e3,
  max: 15,
  skipSuccessfulRequests: true,
  message: { error: "P\u0159\xEDli\u0161 mnoho pokus\u016F o zad\xE1n\xED k\xF3du. Zkuste to pros\xEDm za 15 minut." }
});

// src/utils/logger.ts
import pino from "pino";
var logger = pino({
  level: process.env.NODE_ENV === "production" ? "info" : "debug",
  transport: process.env.NODE_ENV !== "production" ? { target: "pino-pretty" } : void 0
});

// src/utils/uploads.ts
import path from "path";
import fs from "fs/promises";
import fsSync from "fs";
import crypto from "crypto";
import sharp from "sharp";
import { fileURLToPath } from "url";
var __filename = fileURLToPath(import.meta.url);
var __dirname = path.dirname(__filename);
var UPLOADS_DIR = process.env.UPLOADS_DIR ? path.resolve(process.env.UPLOADS_DIR) : path.resolve(__dirname, "..", "uploads");
var MAX_IMAGE_WIDTH = 1920;
var WEBP_QUALITY = 82;
sharp.cache(false);
sharp.concurrency(1);
fsSync.mkdirSync(UPLOADS_DIR, { recursive: true });
function randomName() {
  return `${Date.now()}-${crypto.randomBytes(6).toString("hex")}.webp`;
}
async function processImageToWebp(buffer) {
  const filename = randomName();
  const target = path.join(UPLOADS_DIR, filename);
  await sharp(buffer, { failOn: "error" }).rotate().resize({
    width: MAX_IMAGE_WIDTH,
    withoutEnlargement: true,
    fit: "inside"
  }).webp({ quality: WEBP_QUALITY, effort: 4 }).toFile(target);
  return filename;
}
function isManagedUploadName(name) {
  if (typeof name !== "string") return false;
  if (name.startsWith("/") || name.startsWith("http://") || name.startsWith("https://")) {
    return false;
  }
  return /^[A-Za-z0-9._-]+$/.test(name) && !name.includes("..");
}
async function deleteUploadedImage(name) {
  if (!isManagedUploadName(name)) return;
  const target = path.join(UPLOADS_DIR, name);
  const resolved = path.resolve(target);
  if (!resolved.startsWith(path.resolve(UPLOADS_DIR) + path.sep)) return;
  try {
    await fs.unlink(resolved);
  } catch (err) {
    if (err?.code !== "ENOENT") {
      logger.warn({ err, name }, "deleteUploadedImage failed");
    }
  }
}
async function deleteUploadedImages(names) {
  await Promise.all(names.map((n) => deleteUploadedImage(n)));
}
function diffRemovedImages(oldList, newList) {
  const keep = new Set(newList);
  return oldList.filter((n) => !keep.has(n));
}

// src/routes/newsRoutes.ts
import express from "express";

// src/config/db.ts
import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { Pool } from "pg";
var connectionString = process.env.DATABASE_URL;
var pool = new Pool({ connectionString });
var adapter = new PrismaPg(pool);
var prisma = new PrismaClient({
  adapter,
  log: process.env.NODE_ENV === "development" ? ["query", "error", "warn"] : ["error"]
});
var connectDB = async () => {
  try {
    await prisma.$connect();
    console.log("DB Connected via Prisma (using Postgres adapter)");
  } catch (error) {
    const err = error;
    console.error(`Database connection error: ${err.message}`);
    process.exit(1);
  }
};
var disconnectDB = async () => {
  await prisma.$disconnect();
};

// src/routes/newsRoutes.ts
var router = express.Router();
router.get("/", async (_req, res) => {
  try {
    const now = /* @__PURE__ */ new Date();
    const news = await prisma.news.findMany({
      // Koncepty a novinky s budoucím datem zveřejnění se nezobrazují
      where: { isDraft: false, OR: [{ publishAt: null }, { publishAt: { lte: now } }] },
      orderBy: { createdAt: "desc" },
      select: { id: true, title: true, text: true, images: true }
    });
    const mapped = news.map((n) => ({
      id: n.id,
      title: n.title,
      text: n.text,
      image: n.images
    }));
    return res.json(mapped);
  } catch {
    return res.status(500).json({ error: "Chyba serveru" });
  }
});
var newsRoutes_default = router;

// src/routes/authRoutes.ts
import express2 from "express";

// src/controllers/authController.ts
import bcrypt from "bcrypt";
import crypto2 from "crypto";

// src/utils/generateToken.ts
import jwt from "jsonwebtoken";
var cookieBase = () => {
  const isProd = process.env.NODE_ENV === "production";
  return {
    httpOnly: true,
    secure: isProd,
    sameSite: isProd ? "lax" : "strict",
    ...isProd && process.env.COOKIE_DOMAIN ? { domain: process.env.COOKIE_DOMAIN } : {}
  };
};
var generateToken = (userId, tokenVersion, res) => {
  const secret = process.env.JWT_SECRET;
  if (!secret) throw new Error("JWT_SECRET nen\xED definov\xE1n v .env souboru!");
  const expiresIn = process.env.JWT_EXPIRES_IN || "30d";
  const token = jwt.sign({ id: userId, v: tokenVersion }, secret, { expiresIn });
  const days = parseInt(process.env.JWT_COOKIE_EXPIRES_IN || "30", 10);
  res.cookie("jwt", token, { ...cookieBase(), maxAge: days * 24 * 60 * 60 * 1e3 });
  return token;
};
var clearAuthCookie = (res) => {
  res.cookie("jwt", "", { ...cookieBase(), expires: /* @__PURE__ */ new Date(0) });
};

// src/config/company.ts
var COMPANY = {
  brand: "F.X. CarWash",
  legalName: "F.X. CarWash s.r.o.",
  street: "\u017Di\u017Ekova 1125",
  zipCity: "252 62 Horom\u011B\u0159ice",
  ico: "23579102",
  dic: "CZ23579102",
  register: "Zapsan\xE1 v obchodn\xEDm rejst\u0159\xEDku veden\xE9m M\u011Bstsk\xFDm soudem v Praze, odd\xEDl C, vlo\u017Eka 429539",
  email: "sales@fxcarwash.cz",
  phone: "+420 603 159 572",
  phoneHref: "tel:+420603159572",
  washAddress: "K \u010Cern\xE9mu mostu, 330 12 Horn\xED B\u0159\xEDza",
  web: "www.fxcarwash.cz",
  /** Volitelně: bankovní účet na faktuře (např. „123456789/0100“). */
  bankAccount: process.env.INVOICE_BANK_ACCOUNT || ""
};
var SITE_URL = (process.env.PUBLIC_SITE_URL || "https://www.fxcarwash.cz").replace(/\/$/, "");
var APP_URL = (process.env.FRONTEND_URL || SITE_URL).replace(/\/$/, "");

// src/mails/layout.ts
var esc = (value) => {
  if (value === null || value === void 0) return "";
  return String(value).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
};
var czk = (value) => `${Math.round(value).toLocaleString("cs-CZ").replace(/ /g, " ")} K\u010D`;
var czDateTime = (date2) => new Date(date2).toLocaleString("cs-CZ", {
  day: "numeric",
  month: "numeric",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Europe/Prague"
});
var FONT = "Helvetica, Arial, sans-serif";
var C = {
  ink: "#0b0b0b",
  text: "#2b2b2b",
  muted: "#6b6b6b",
  line: "#e6e6e6",
  soft: "#f5f5f5",
  page: "#efefef"
};
var toneColor = { info: "#0b0b0b", warning: "#a15c00", danger: "#b42318" };
var toneBg = { info: "#f5f5f5", warning: "#fff7e8", danger: "#fef1f0" };
function renderBlockHtml(b) {
  switch (b.type) {
    case "paragraph":
      return `<p style="margin:0 0 16px;font:15px/1.65 ${FONT};color:${C.text};">${esc(b.text).replace(/\n/g, "<br>")}</p>`;
    case "items": {
      const rows = b.items.map(
        (i) => `
        <tr>
          <td style="padding:14px 0;border-bottom:1px solid ${C.line};vertical-align:top;">
            <div style="font:600 15px/1.4 ${FONT};color:${C.ink};">${esc(i.title)}</div>
            ${(i.meta ?? []).map((m) => `<div style="font:13px/1.55 ${FONT};color:${C.muted};">${esc(m)}</div>`).join("")}
          </td>
          <td style="padding:14px 0 14px 16px;border-bottom:1px solid ${C.line};vertical-align:top;text-align:right;white-space:nowrap;font:600 15px/1.4 ${FONT};color:${C.ink};">${esc(i.price ?? "")}</td>
        </tr>`
      ).join("");
      const totals = (b.totals ?? []).map(
        ([label, value], idx, arr) => {
          const last = idx === arr.length - 1;
          return `
        <tr>
          <td style="padding:${last ? "14px" : "8px"} 0 0;font:${last ? "700 15px" : "14px"}/1.4 ${FONT};color:${last ? C.ink : C.muted};">${esc(label)}</td>
          <td style="padding:${last ? "14px" : "8px"} 0 0 16px;text-align:right;white-space:nowrap;font:${last ? "700 18px" : "14px"}/1.4 ${FONT};color:${last ? C.ink : C.muted};">${esc(value)}</td>
        </tr>`;
        }
      ).join("");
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
            ${b.rows.map(
        ([k, v]) => `
            <tr>
              <td style="padding:4px 12px 4px 0;font:13px/1.5 ${FONT};color:${C.muted};vertical-align:top;width:42%;">${esc(k)}</td>
              <td style="padding:4px 0;font:600 14px/1.5 ${FONT};color:${C.ink};vertical-align:top;">${esc(v).replace(/\n/g, "<br>")}</td>
            </tr>`
      ).join("")}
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
        ${b.steps.map(
        (s, i) => `
        <tr>
          <td style="width:34px;padding:0 0 12px;vertical-align:top;">
            <div style="width:24px;height:24px;background:${C.ink};color:#fff;font:700 12px/24px ${FONT};text-align:center;">${i + 1}</div>
          </td>
          <td style="padding:2px 0 12px;font:14px/1.6 ${FONT};color:${C.text};vertical-align:top;">${esc(s)}</td>
        </tr>`
      ).join("")}
      </table>`;
    case "quote":
      return `
      ${b.title ? sectionTitle(b.title) : ""}
      <div style="margin:0 0 24px;padding:16px 20px;border:1px solid ${C.line};font:14px/1.65 ${FONT};color:${C.text};white-space:pre-wrap;">${esc(b.text)}</div>`;
  }
}
function sectionTitle(t) {
  return `<p style="margin:8px 0 10px;font:700 11px/1.4 ${FONT};letter-spacing:2px;text-transform:uppercase;color:${C.muted};">${esc(t)}</p>`;
}
function renderBlockText(b) {
  switch (b.type) {
    case "paragraph":
      return b.text;
    case "items": {
      const lines = [b.title ? b.title.toUpperCase() : "", "\u2014".repeat(36)];
      for (const i of b.items) {
        lines.push(`${i.title}${i.price ? `  \u2026  ${i.price}` : ""}`);
        for (const m of i.meta ?? []) lines.push(`  ${m}`);
      }
      lines.push("\u2014".repeat(36));
      for (const [k, v] of b.totals ?? []) lines.push(`${k}: ${v}`);
      return lines.filter((l, idx) => l || idx > 0).join("\n");
    }
    case "details":
      return [b.title ? b.title.toUpperCase() : "", ...b.rows.map(([k, v]) => `${k}: ${v.replace(/\n/g, ", ")}`)].filter(Boolean).join("\n");
    case "address":
      return [b.title.toUpperCase(), ...b.lines.filter(Boolean)].join("\n");
    case "code":
      return `>>> ${b.code} <<<${b.caption ? `
${b.caption}` : ""}`;
    case "notice":
      return `! ${b.text}`;
    case "steps":
      return [b.title ? b.title.toUpperCase() : "", ...b.steps.map((s, i) => `${i + 1}. ${s}`)].filter(Boolean).join("\n");
    case "quote":
      return [b.title ? b.title.toUpperCase() : "", b.text].filter(Boolean).join("\n");
  }
}
function renderEmail(o) {
  const logoUrl = `${SITE_URL}/assets/images/email-logo.png`;
  const year = (/* @__PURE__ */ new Date()).getFullYear();
  const signature = o.signature !== false && !o.internal;
  const body = o.blocks.map(renderBlockHtml).join("");
  const cta = o.cta ? `
      <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:8px 0 24px;">
        <tr><td bgcolor="${C.ink}" style="background:${C.ink};">
          <a href="${esc(o.cta.url)}" target="_blank" style="display:inline-block;padding:16px 30px;font:700 13px/1 ${FONT};letter-spacing:2px;text-transform:uppercase;color:#ffffff;text-decoration:none;">${esc(o.cta.label)} &nbsp;&rarr;</a>
        </td></tr>
      </table>
      ${o.afterCta ? `<p style="margin:0 0 16px;font:13px/1.6 ${FONT};color:${C.muted};">${esc(o.afterCta)}</p>` : ""}` : "";
  const footer = o.internal ? `<p style="margin:0;font:12px/1.6 ${FONT};color:${C.muted};">Automatick\xE1 zpr\xE1va syst\xE9mu ${esc(COMPANY.brand)} \xB7 ${esc(COMPANY.web)}</p>` : `
      <p style="margin:0 0 6px;font:700 12px/1.6 ${FONT};letter-spacing:1px;text-transform:uppercase;color:${C.ink};">${esc(COMPANY.brand)}</p>
      <p style="margin:0 0 12px;font:12px/1.7 ${FONT};color:${C.muted};">
        Bezkontaktn\xED myc\xED centrum \xB7 ${esc(COMPANY.washAddress)} \xB7 nonstop<br>
        <a href="mailto:${esc(COMPANY.email)}" style="color:${C.muted};text-decoration:underline;">${esc(COMPANY.email)}</a> \xB7 <a href="${esc(COMPANY.phoneHref)}" style="color:${C.muted};text-decoration:none;">${esc(COMPANY.phone)}</a> \xB7 <a href="${esc(SITE_URL)}" style="color:${C.muted};text-decoration:underline;">${esc(COMPANY.web)}</a>
      </p>
      <p style="margin:0;font:11px/1.6 ${FONT};color:#9a9a9a;">
        ${esc(COMPANY.legalName)}, ${esc(COMPANY.street)}, ${esc(COMPANY.zipCity)} \xB7 I\u010C ${esc(COMPANY.ico)}, DI\u010C ${esc(COMPANY.dic)}<br>
        \xA9 ${year} ${esc(COMPANY.legalName)}. Tento e-mail se t\xFDk\xE1 Va\u0161eho \xFA\u010Dtu nebo objedn\xE1vky, proto jej zas\xEDl\xE1me i bez souhlasu s obchodn\xEDmi sd\u011Blen\xEDmi.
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
    .h1{font-size:24px!important;}
  }
</style>
</head>
<body style="margin:0;padding:0;background:${C.page};">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;">${esc(o.preheader)}&#8199;&#65279;&#847;&#8199;&#65279;&#847;&#8199;&#65279;&#847;&#8199;&#65279;&#847;</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${C.page}" style="background:${C.page};">
  <tr><td align="center" style="padding:32px 12px;">
    <table role="presentation" class="container" width="600" cellpadding="0" cellspacing="0" border="0" style="width:600px;max-width:600px;">
      <tr><td bgcolor="#0b0b0b" style="background:#0b0b0b;padding:28px 40px;" class="px">
        <a href="${esc(SITE_URL)}" target="_blank" style="text-decoration:none;">
          <img src="${esc(logoUrl)}" width="104" alt="${esc(COMPANY.brand)}" style="display:block;width:104px;height:auto;border:0;color:#ffffff;font:700 18px ${FONT};">
        </a>
      </td></tr>
      <tr><td bgcolor="#ffffff" style="background:#ffffff;padding:40px 40px 16px;" class="px">
        ${o.kicker ? `<p style="margin:0 0 10px;font:700 11px/1.4 ${FONT};letter-spacing:2px;text-transform:uppercase;color:${C.muted};">${esc(o.kicker)}</p>` : ""}
        <h1 class="h1" style="margin:0 0 24px;font:800 28px/1.2 ${FONT};letter-spacing:-0.3px;color:${C.ink};">${esc(o.heading)}</h1>
        ${o.greeting ? `<p style="margin:0 0 16px;font:15px/1.65 ${FONT};color:${C.text};">${esc(o.greeting)}</p>` : ""}
        ${body}
        ${cta}
        ${signature ? `<p style="margin:8px 0 24px;font:15px/1.65 ${FONT};color:${C.text};">S pozdravem<br><strong style="color:${C.ink};">T\xFDm ${esc(COMPANY.brand)}</strong></p>` : ""}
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
    ...o.blocks.map((b) => `${renderBlockText(b)}
`),
    o.cta ? `${o.cta.label}: ${o.cta.url}
` : "",
    o.afterCta ?? "",
    signature ? `S pozdravem
T\xFDm ${COMPANY.brand}
` : "",
    "\u2014",
    o.internal ? `Automatick\xE1 zpr\xE1va syst\xE9mu ${COMPANY.brand}` : `${COMPANY.brand} \xB7 ${COMPANY.washAddress}
${COMPANY.email} \xB7 ${COMPANY.phone} \xB7 ${COMPANY.web}
${COMPANY.legalName}, ${COMPANY.street}, ${COMPANY.zipCity}, I\u010C ${COMPANY.ico}`
  ];
  const text = textParts.join("\n").replace(/\n{3,}/g, "\n\n").trim();
  return { html, text };
}

// src/utils/mailer.ts
import nodemailer from "nodemailer";
import { Resend } from "resend";
var transporter = nodemailer.createTransport({
  host: process.env.EMAIL_HOST,
  port: Number(process.env.EMAIL_PORT) || 587,
  secure: false,
  auth: {
    user: "resend",
    pass: process.env.EMAIL_PASS
  },
  tls: {
    rejectUnauthorized: true
  }
});
var resend = new Resend(process.env.EMAIL_PASS);

// src/mails/send.ts
async function sendMail(opts) {
  const from = process.env.EMAIL_FROM;
  if (!from) throw new Error("EMAIL_FROM nen\xED nastaven");
  const senderName = opts.kind === "system" ? `${COMPANY.brand} \u2013 syst\xE9m` : COMPANY.brand;
  const { data, error } = await resend.emails.send({
    from: `${senderName} <${from}>`,
    to: opts.to,
    subject: opts.subject,
    html: opts.html,
    text: opts.text,
    replyTo: opts.replyTo ?? (opts.kind === "system" ? void 0 : COMPANY.email),
    attachments: opts.attachments
  });
  if (error) {
    logger.error({ error, subject: opts.subject }, "Resend odm\xEDtl e-mail");
    throw new Error(`E-mail se nepoda\u0159ilo odeslat: ${error.message}`);
  }
  return data;
}
var companyInbox = () => process.env.FXCARWASH_EMAIL || COMPANY.email;

// src/mails/accountMails.ts
var hello = (p) => p.firstName ? `Dobr\xFD den, ${p.firstName},` : "Dobr\xFD den,";
async function sendWelcomeEmail(user) {
  const mail = renderEmail({
    preheader: "V\xE1\u0161 \xFA\u010Det je p\u0159ipraven\xFD. Objednejte si F.X. kartu a myjte v\xFDhodn\u011Bji.",
    kicker: "V\xEDtejte",
    heading: "V\xE1\u0161 \xFA\u010Det je p\u0159ipraven\xFD",
    greeting: hello(user),
    blocks: [
      {
        type: "paragraph",
        text: "d\u011Bkujeme za registraci v myc\xEDm centru F.X. CarWash. Ve sv\xE9m \xFA\u010Dtu si m\u016F\u017Eete objednat p\u0159edplacenou F.X. kartu, dob\xEDjet na ni kredit a m\xEDt p\u0159ehled o jej\xEDm z\u016Fstatku."
      },
      {
        type: "steps",
        title: "Jak za\u010D\xEDt",
        steps: [
          "Objednejte si F.X. kartu a zvolte v\xFD\u0161i kreditu.",
          "Kartu V\xE1m po\u0161leme po\u0161tou, nebo si ji vyzvednete p\u0159\xEDmo v myc\xEDm centru.",
          "U myc\xEDho boxu kartu p\u0159ilo\u017Ete ke \u010Dte\u010Dce a myjte \u2013 platba se strhne z kreditu.",
          "Kredit kdykoliv dobijete online, bez cesty na my\u010Dku."
        ]
      }
    ],
    cta: { label: "Objednat F.X. kartu", url: `${APP_URL}/objednat-kartu` }
  });
  await sendMail({ to: user.email, subject: "V\xEDtejte v F.X. CarWash", ...mail });
}
async function sendPasswordResetCode(user, code) {
  const mail = renderEmail({
    preheader: `V\xE1\u0161 ov\u011B\u0159ovac\xED k\xF3d: ${code}. Plat\xED 10 minut.`,
    kicker: "Obnova hesla",
    heading: "Ov\u011B\u0159ovac\xED k\xF3d",
    greeting: hello(user),
    blocks: [
      { type: "paragraph", text: "obdr\u017Eeli jsme \u017E\xE1dost o obnoven\xED hesla k Va\u0161emu \xFA\u010Dtu. Pro pokra\u010Dov\xE1n\xED zadejte tento k\xF3d:" },
      { type: "code", code, caption: "K\xF3d plat\xED 10 minut." },
      {
        type: "notice",
        tone: "warning",
        text: "Pokud jste o zm\u011Bnu hesla ne\u017E\xE1dali, tento e-mail ignorujte \u2013 Va\u0161e heslo z\u016Fst\xE1v\xE1 beze zm\u011Bny. K\xF3d nikomu nesd\u011Blujte, na\u0161i pracovn\xEDci se na n\u011Bj nikdy neptaj\xED."
      }
    ]
  });
  await sendMail({ to: user.email, subject: `${code} je V\xE1\u0161 ov\u011B\u0159ovac\xED k\xF3d`, ...mail });
}
async function sendPasswordChangedEmail(user) {
  const mail = renderEmail({
    preheader: "Heslo k Va\u0161emu \xFA\u010Dtu bylo pr\xE1v\u011B zm\u011Bn\u011Bno.",
    kicker: "Zabezpe\u010Den\xED \xFA\u010Dtu",
    heading: "Heslo bylo zm\u011Bn\u011Bno",
    greeting: hello(user),
    blocks: [
      {
        type: "paragraph",
        text: "potvrzujeme, \u017Ee heslo k Va\u0161emu \xFA\u010Dtu F.X. CarWash bylo pr\xE1v\u011B zm\u011Bn\u011Bno. Ze v\u0161ech ostatn\xEDch za\u0159\xEDzen\xED jsme V\xE1s z bezpe\u010Dnostn\xEDch d\u016Fvod\u016F odhl\xE1sili."
      },
      {
        type: "notice",
        tone: "danger",
        text: `Pokud jste heslo nem\u011Bnili, ihned n\xE1m napi\u0161te na ${COMPANY.email} nebo zavolejte na ${COMPANY.phone}.`
      }
    ],
    cta: { label: "P\u0159ihl\xE1sit se", url: `${APP_URL}/login` }
  });
  await sendMail({ to: user.email, subject: "Heslo k Va\u0161emu \xFA\u010Dtu bylo zm\u011Bn\u011Bno", ...mail });
}
async function sendAccountDeletedEmail(user) {
  const mail = renderEmail({
    preheader: "V\xE1\u0161 \xFA\u010Det byl zru\u0161en a osobn\xED \xFAdaje odstran\u011Bny.",
    kicker: "Zru\u0161en\xED \xFA\u010Dtu",
    heading: "V\xE1\u0161 \xFA\u010Det byl zru\u0161en",
    greeting: hello(user),
    blocks: [
      {
        type: "paragraph",
        text: "na Va\u0161i \u017E\xE1dost jsme zru\u0161ili \xFA\u010Det v F.X. CarWash a odstranili osobn\xED \xFAdaje, kter\xE9 u\u017E nepot\u0159ebujeme. \xDAdaje na vydan\xFDch faktur\xE1ch mus\xEDme ze z\xE1kona uchov\xE1vat po dobu 10 let."
      },
      {
        type: "paragraph",
        text: "Va\u0161e F.X. karty funguj\xED d\xE1l \u2013 zb\xFDvaj\xEDc\xED kredit m\u016F\u017Eete norm\xE1ln\u011B vy\u010Derpat v myc\xEDm centru. Online dob\xEDjen\xED u\u017E ale nebude mo\u017En\xE9."
      },
      { type: "paragraph", text: "D\u011Bkujeme, \u017Ee jste u n\xE1s myli. Kdykoliv se k n\xE1m m\u016F\u017Eete vr\xE1tit." }
    ]
  });
  await sendMail({ to: user.email, subject: "V\xE1\u0161 \xFA\u010Det byl zru\u0161en", ...mail });
}

// src/services/nayaxService.ts
var BASE_URL = process.env.NAYAX_BASE_URL;
var NAYAX_TOKEN = process.env.NAYAX_TOKEN;
var ACTOR_ID = Number(process.env.NAYAX_ACTOR_ID);
var fetchNayax = async (endpoint, options = {}) => {
  const url = `${BASE_URL}${endpoint}`;
  const defaultHeaders = {
    accept: "application/json",
    "content-type": "application/json",
    Authorization: `Bearer ${NAYAX_TOKEN}`
  };
  logger.info(
    { url, method: options.method || "GET" },
    "Nayax API \u2192 odes\xEDl\xE1m request"
  );
  const response = await fetch(url, {
    ...options,
    headers: { ...defaultHeaders, ...options.headers }
  });
  const responseText = await response.text();
  if (!response.ok) {
    logger.error(
      {
        url,
        status: response.status,
        responseBody: responseText?.substring(0, 2e3)
      },
      "Nayax API \u2190 chyba"
    );
    throw new Error(
      `Nayax API Error [${response.status}]: ${responseText || response.statusText}`
    );
  }
  if (!responseText || !responseText.trim()) {
    logger.info({ url, status: response.status }, "Nayax API \u2190 pr\xE1zdn\xE1 odpov\u011B\u010F");
    return null;
  }
  try {
    const parsed = JSON.parse(responseText);
    logger.info(
      {
        url,
        status: response.status,
        hasCardDetails: !!parsed?.CardDetails,
        cardID: parsed?.CardDetails?.CardID ?? null
      },
      "Nayax API \u2190 odpov\u011B\u010F OK"
    );
    return parsed;
  } catch {
    logger.warn(
      { url, responseText: responseText.substring(0, 500) },
      "Nayax API \u2190 odpov\u011B\u010F nen\xED JSON"
    );
    return responseText;
  }
};
var assignCardFromPool = async (tx, userId) => {
  const card = await tx.card.findFirst({
    where: { userId: null, status: "IN_STOCK" },
    orderBy: { createdAt: "asc" }
  });
  if (!card) return null;
  await tx.card.update({
    where: { id: card.id, userId: null, status: "IN_STOCK" },
    data: { userId }
  });
  return card;
};
var getCardByIdentifier = async (identifier) => {
  return fetchNayax(
    `/operational/v1/cards?CardUniqueIdentifier=${encodeURIComponent(identifier)}`,
    { method: "GET" }
  );
};
var createCardInNayax = async (user, credit, card) => {
  const requestBody = {
    CardDetails: {
      ActorID: ACTOR_ID,
      CardUniqueIdentifier: card.identifier,
      CardDisplayNumber: card.number,
      CardTypeID: 33,
      PhysicalTypeID: 30000530,
      Notes: null,
      Status: 1,
      ExternalApplicationUserID: null
    },
    CardHolderDetails: {
      CardHolderName: `${user.firstName} ${user.lastName}`,
      UserIdentity: null,
      CountryID: null,
      MobileNumber: user.phone ? user.phone.replace(/\s+/g, "") : null,
      Email: user.email,
      MemberTypeID: null
    },
    CardCreditAttributes: {
      CurrencyID: null,
      Credit: credit,
      RevalueCredit: 0,
      CreditTypeMoneyBit: true,
      CreditAccumulateBit: true,
      CreditSingleUseBit: false,
      RevalueCashBit: true,
      RevalueCreditCardBit: true,
      AmountMonthlyReload: 0,
      TransactionsMonthlyReload: 0,
      DiscountTypeBit: 0,
      DiscountValue: 0
    },
    CardCreditLimits: {
      AmountDailyLimit: 0,
      AmountWeeklyLimit: 0,
      AmountMonthlyLimit: 0,
      TransactionsDailyLimit: 0,
      TransactionsWeeklyLimit: 0,
      TransactionsMonthlyLimit: 0,
      DiscountTransactionsTotalLimit: 0,
      MaxRevalueAmountLimit: 0,
      WeekDayLimitEnabledBit: false,
      WeekDayAmountLimit: "0",
      WeekDayTransactionLimit: "0"
    },
    CardDateRules: {
      ActivationDate: null,
      ExpirationDate: null,
      RevalueExpirationDate: null,
      SetSingleUseDate: null,
      RemoveSingleUseDate: null
    }
  };
  logger.info(
    {
      cardIdentifier: card.identifier,
      cardNumber: card.number,
      actorId: ACTOR_ID,
      credit,
      email: user.email
    },
    "Nayax: vytv\xE1\u0159\xEDme kartu \u2014 request body"
  );
  return fetchNayax(`/operational/v2/cards`, {
    method: "POST",
    body: JSON.stringify(requestBody)
  });
};
var updateCardInNayax = async (user, credit, card, existingCard) => {
  if (!card.cardId)
    throw new Error("Missing Nayax CardId for update operation.");
  const requestBody = {
    CardDetails: {
      ...existingCard.CardDetails,
      Status: 1
    },
    CardHolderDetails: {
      ...existingCard.CardHolderDetails,
      CardHolderName: `${user.firstName} ${user.lastName}`,
      Email: user.email,
      MobileNumber: user.phone ? user.phone.replace(/\s+/g, "") : null,
      MemberTypeID: null
    },
    CardCreditAttributes: {
      ...existingCard.CardCreditAttributes,
      Credit: credit
    },
    CardCreditLimits: existingCard.CardCreditLimits || {},
    CardDateRules: existingCard.CardDateRules || null,
    CardRevalueRewardRules: existingCard.CardRevalueRewardRules || null,
    GroupLocationLimits: existingCard.GroupLocationLimits || null
  };
  logger.info(
    {
      cardId: card.cardId,
      cardIdentifier: card.identifier,
      credit
    },
    "Nayax: aktualizujeme kartu \u2014 request body"
  );
  return fetchNayax(`/operational/v2/cards/${card.cardId}`, {
    method: "PUT",
    body: JSON.stringify(requestBody)
  });
};
var createOrUpdateCardInNayax = async (user, credit, card) => {
  try {
    logger.info(
      {
        cardId: card.id,
        cardIdentifier: card.identifier,
        cardNumber: card.number,
        existingCardId: card.cardId,
        credit,
        userEmail: user.email
      },
      "createOrUpdateCardInNayax: start"
    );
    let existingCard = null;
    try {
      const existingCardResponse = await getCardByIdentifier(card.identifier);
      logger.info(
        {
          cardIdentifier: card.identifier,
          responseIsArray: Array.isArray(existingCardResponse),
          responseLength: Array.isArray(existingCardResponse) ? existingCardResponse.length : "N/A",
          responseType: typeof existingCardResponse
        },
        "Nayax lookup: v\xFDsledek"
      );
      if (Array.isArray(existingCardResponse) && existingCardResponse.length > 0) {
        existingCard = existingCardResponse[0];
      }
    } catch (lookupErr) {
      if (lookupErr.message?.includes("[404]")) {
        logger.info(
          { cardIdentifier: card.identifier },
          "Karta nenalezena v Nayax (404) \u2014 vytvo\u0159\xEDme novou"
        );
      } else {
        logger.error(
          { cardIdentifier: card.identifier, error: lookupErr.message },
          "Nayax lookup: neo\u010Dek\xE1van\xE1 chyba"
        );
        throw lookupErr;
      }
    }
    const cardExists = !!existingCard;
    let resolvedNayaxCardId;
    if (!cardExists) {
      logger.info(
        { cardIdentifier: card.identifier },
        "Karta neexistuje v Nayax \u2014 vytv\xE1\u0159\xEDme novou"
      );
      const createResponse = await createCardInNayax(user, credit, card);
      logger.info(
        {
          cardIdentifier: card.identifier,
          responseCardID: createResponse?.CardDetails?.CardID,
          responseStatus: createResponse?.CardDetails?.Status,
          responseCredit: createResponse?.CardCreditAttributes?.Credit
        },
        "Nayax CREATE: odpov\u011B\u010F"
      );
      let cardIdFromResponse = createResponse?.CardDetails?.CardID;
      if (cardIdFromResponse == null) {
        logger.warn(
          { cardIdentifier: card.identifier },
          "CREATE response missing CardID \u2014 re-fetching"
        );
        const refetch = await getCardByIdentifier(card.identifier);
        const refetchedCard = Array.isArray(refetch) ? refetch[0] : refetch;
        cardIdFromResponse = refetchedCard?.CardDetails?.CardID;
        logger.info(
          { cardIdentifier: card.identifier, refetchedCardID: cardIdFromResponse },
          "Re-fetch v\xFDsledek"
        );
      }
      if (cardIdFromResponse == null) {
        throw new Error(
          `Cannot resolve Nayax CardID for newly created card (identifier: ${card.identifier})`
        );
      }
      resolvedNayaxCardId = String(cardIdFromResponse);
    } else {
      const knownCardId = card.cardId ?? existingCard?.CardDetails?.CardID;
      if (!knownCardId) {
        throw new Error(
          `Card exists in Nayax but CardID is missing (identifier: ${card.identifier})`
        );
      }
      logger.info(
        { cardIdentifier: card.identifier, nayaxCardId: knownCardId },
        "Karta existuje v Nayax \u2014 aktualizujeme"
      );
      const updateResponse = await updateCardInNayax(
        user,
        credit,
        { ...card, cardId: knownCardId },
        existingCard
      );
      resolvedNayaxCardId = String(
        updateResponse?.CardDetails?.CardID ?? knownCardId
      );
    }
    logger.info(
      {
        cardDbId: card.id,
        cardIdentifier: card.identifier,
        resolvedNayaxCardId,
        credit
      },
      "Ukl\xE1d\xE1me kartu do DB"
    );
    const updatedCard = await prisma.card.update({
      where: { id: card.id },
      data: {
        cardId: resolvedNayaxCardId,
        email: user.email,
        assignedAt: /* @__PURE__ */ new Date(),
        status: "ASSIGNED",
        userId: user.id,
        credit
      }
    });
    logger.info(
      {
        cardDbId: updatedCard.id,
        cardId: updatedCard.cardId,
        status: updatedCard.status,
        credit: updatedCard.credit,
        assignedAt: updatedCard.assignedAt
      },
      "Karta \xFAsp\u011B\u0161n\u011B ulo\u017Eena do DB"
    );
    return updatedCard;
  } catch (error) {
    logger.error(
      {
        error: error.message,
        stack: error.stack,
        cardDbId: card.id,
        cardIdentifier: card.identifier
      },
      "CHYBA: createOrUpdateCardInNayax selhalo"
    );
    throw new Error(`Failed to sync card with Nayax: ${error.message}`);
  }
};
var addCreditToCard = async (cardIdentifier, credit) => {
  const data = await fetchNayax(
    `/operational/v1/cards/${encodeURIComponent(cardIdentifier)}/credit/add?CardCredit=${credit}`,
    { method: "POST" }
  );
  logger.info(
    { cardIdentifier, credit, responseValue: data?.value },
    "addCreditToCard: odpov\u011B\u010F"
  );
  if (data?.value != null) return Math.round(data.value);
  logger.warn(
    { cardIdentifier },
    "addCreditToCard: response missing value \u2014 re-fetching balance"
  );
  const cardData = await getCardByIdentifier(cardIdentifier);
  const fetched = Array.isArray(cardData) ? cardData[0] : cardData;
  const balance = fetched?.CardCreditAttributes?.Credit;
  if (balance == null) {
    throw new Error(
      `Cannot determine new balance for card ${cardIdentifier} after credit add`
    );
  }
  return Math.round(balance);
};
var releaseCardToPool = async (cardDbId) => {
  try {
    await prisma.card.update({
      where: { id: cardDbId },
      data: { userId: null, status: "IN_STOCK", assignedAt: null }
    });
  } catch (err) {
    logger.error({ cardDbId, error: err?.message }, "Nepoda\u0159ilo se vr\xE1tit kartu do skladu");
  }
};
var firstCard = (resp) => Array.isArray(resp) ? resp[0] : resp;
var getCardBalance = async (identifier) => {
  const card = firstCard(await getCardByIdentifier(identifier));
  const credit = card?.CardCreditAttributes?.Credit;
  return credit == null ? null : Math.round(credit);
};
var adjustCardCredit = async (card, delta) => {
  if (delta > 0) return addCreditToCard(card.identifier, delta);
  const existing = firstCard(await getCardByIdentifier(card.identifier));
  if (!existing) throw new Error("Karta v Nayaxu nenalezena");
  const current = Math.round(existing.CardCreditAttributes?.Credit ?? 0);
  const next = current + delta;
  if (next < 0) throw new Error(`Na kart\u011B je jen ${current} K\u010D, nelze ode\u010D\xEDst ${-delta} K\u010D`);
  const cardId = card.cardId ?? existing.CardDetails?.CardID;
  if (!cardId) throw new Error("Chyb\xED Nayax CardID");
  await fetchNayax(`/operational/v2/cards/${cardId}`, {
    method: "PUT",
    body: JSON.stringify({
      ...existing,
      CardCreditAttributes: { ...existing.CardCreditAttributes, Credit: next }
    })
  });
  return next;
};
var updateCardHolderInNayax = async (card, holder) => {
  const existing = firstCard(await getCardByIdentifier(card.identifier));
  if (!existing) return;
  const cardId = card.cardId ?? existing.CardDetails?.CardID;
  if (!cardId) return;
  await fetchNayax(`/operational/v2/cards/${cardId}`, {
    method: "PUT",
    body: JSON.stringify({
      ...existing,
      CardHolderDetails: {
        ...existing.CardHolderDetails,
        CardHolderName: `${holder.firstName} ${holder.lastName}`,
        Email: holder.email,
        MobileNumber: holder.phone ? holder.phone.replace(/\s+/g, "") : existing.CardHolderDetails?.MobileNumber ?? null
      }
    })
  });
};
var setCardStatusInNayax = async (identifier, active) => {
  const resp = await fetchNayax(`/operational/v1/cards/${identifier}/status/${active ? 1 : 2}`, { method: "POST" });
  if (!resp || resp.Ok !== true) throw new Error(`Nayax odm\xEDtl zm\u011Bnu stavu: ${resp?.Message ?? "nezn\xE1m\xE1 chyba"}`);
};

// src/controllers/authController.ts
var RESET_CODE_TTL_MS = 10 * 60 * 1e3;
var MAX_RESET_ATTEMPTS = 5;
var GENERIC_CODE_ERROR = "K\xF3d je neplatn\xFD nebo vypr\u0161el. Vy\u017E\xE1dejte si pros\xEDm nov\xFD.";
var findByEmail = (email) => prisma.user.findFirst({
  where: { email: { equals: email.trim(), mode: "insensitive" }, deletedAt: null }
});
var safeEqual = (a, b) => {
  const ba = Buffer.from(a);
  const bb = Buffer.from(b);
  return ba.length === bb.length && crypto2.timingSafeEqual(ba, bb);
};
async function checkResetCode(email, code) {
  const user = await findByEmail(email);
  if (!user || !user.resetCode || !user.resetCodeExpiration) return { ok: false };
  if (/* @__PURE__ */ new Date() > user.resetCodeExpiration || user.resetAttempts >= MAX_RESET_ATTEMPTS) {
    return { ok: false };
  }
  if (!safeEqual(user.resetCode, String(code))) {
    const attempts = user.resetAttempts + 1;
    await prisma.user.update({
      where: { id: user.id },
      data: attempts >= MAX_RESET_ATTEMPTS ? { resetAttempts: attempts, resetCode: null, resetCodeExpiration: null } : { resetAttempts: attempts }
    });
    return { ok: false };
  }
  return { ok: true, user };
}
var verifyResetCode = async (req, res) => {
  const { email, code } = req.body;
  const result = await checkResetCode(email, code);
  if (!result.ok) return res.status(400).json({ error: GENERIC_CODE_ERROR, valid: false });
  res.status(200).json({ status: "success", valid: true });
};
var setNewPassword = async (req, res) => {
  const { email, code, newPassword } = req.body;
  const result = await checkResetCode(email, code);
  if (!result.ok) return res.status(400).json({ error: GENERIC_CODE_ERROR, valid: false });
  const hashedPassword = await bcrypt.hash(newPassword, 10);
  const user = await prisma.user.update({
    where: { id: result.user.id },
    data: {
      password: hashedPassword,
      resetCode: null,
      resetCodeExpiration: null,
      resetAttempts: 0,
      // Zneplatní všechna dosavadní přihlášení
      tokenVersion: { increment: 1 }
    }
  });
  sendPasswordChangedEmail(user).catch((err) => logger.warn({ err: err?.message }, "E-mail o zm\u011Bn\u011B hesla se nepoda\u0159ilo odeslat"));
  res.status(200).json({ status: "success", message: "Heslo bylo \xFAsp\u011B\u0161n\u011B zm\u011Bn\u011Bno" });
};
var changePassword = async (req, res) => {
  const userId = req.user?.id;
  if (!userId) return res.status(401).json({ error: "Nejste p\u0159ihl\xE1\u0161eni." });
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) return res.status(404).json({ error: "\xDA\u010Det nenalezen." });
  const valid = await bcrypt.compare(String(req.body.currentPassword ?? ""), user.password);
  if (!valid) return res.status(400).json({ error: "Sou\u010Dasn\xE9 heslo nen\xED spr\xE1vn\xE9.", field: "currentPassword" });
  const updated = await prisma.user.update({
    where: { id: userId },
    data: { password: await bcrypt.hash(req.body.newPassword, 10), tokenVersion: { increment: 1 }, resetCode: null, resetAttempts: 0 }
  });
  generateToken(updated.id, updated.tokenVersion, res);
  sendPasswordChangedEmail(updated).catch((err) => logger.warn({ err: err?.message }, "E-mail o zm\u011Bn\u011B hesla se nepoda\u0159ilo odeslat"));
  res.json({ status: "success", message: "Heslo bylo zm\u011Bn\u011Bno. Na ostatn\xEDch za\u0159\xEDzen\xEDch jste byli odhl\xE1\u0161eni." });
};
var requestPasswordReset = async (req, res) => {
  const { email } = req.body;
  const genericOk = { status: "success", message: "Pokud je e-mail registrov\xE1n, poslali jsme na n\u011Bj ov\u011B\u0159ovac\xED k\xF3d." };
  const user = await findByEmail(email);
  if (!user) return res.status(200).json(genericOk);
  const resetCode = crypto2.randomInt(1e5, 1e6).toString();
  await prisma.user.update({
    where: { id: user.id },
    data: { resetCode, resetCodeExpiration: new Date(Date.now() + RESET_CODE_TTL_MS), resetAttempts: 0 }
  });
  try {
    await sendPasswordResetCode(user, resetCode);
    res.status(200).json(genericOk);
  } catch (err) {
    logger.error({ err: err?.message }, "K\xF3d pro obnovu hesla se nepoda\u0159ilo odeslat");
    res.status(500).json({ error: "Ov\u011B\u0159ovac\xED e-mail se nepoda\u0159ilo odeslat. Zkuste to pros\xEDm znovu." });
  }
};
var register = async (req, res) => {
  const { firstName, lastName, email, password, marketingConsent } = req.body;
  const userExists = await findByEmail(email);
  if (userExists) {
    return res.status(400).json({ error: "\xDA\u010Det s t\xEDmto e-mailem u\u017E existuje. Zkuste se p\u0159ihl\xE1sit nebo si obnovte heslo." });
  }
  const hashedPassword = await bcrypt.hash(password, 10);
  const newUser = await prisma.user.create({
    data: { firstName, lastName, email, password: hashedPassword, marketingConsent: !!marketingConsent }
  });
  sendWelcomeEmail(newUser).catch((err) => logger.warn({ err: err?.message }, "Uv\xEDtac\xED e-mail se nepoda\u0159ilo odeslat"));
  res.status(201).json({ status: "success", data: { user: { email: newUser.email } } });
};
var login = async (req, res) => {
  const { email, password } = req.body;
  const user = await findByEmail(email);
  const valid = user ? await bcrypt.compare(password, user.password) : false;
  if (!user || !valid) {
    return res.status(401).json({ error: "Nespr\xE1vn\xFD e-mail nebo heslo." });
  }
  generateToken(user.id, user.tokenVersion, res);
  res.status(200).json({ status: "success", data: { user: { id: user.id, email: user.email } } });
};
var logout = async (_req, res) => {
  clearAuthCookie(res);
  res.status(200).json({ status: "success", message: "Odhl\xE1\u0161en\xED prob\u011Bhlo \xFAsp\u011B\u0161n\u011B." });
};
var getMe = (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  res.status(200).json({ status: "success", user: req.user });
};
var updateProfile = async (req, res) => {
  const userId = req.user?.id;
  if (!userId) return res.status(401).json({ error: "Nejste p\u0159ihl\xE1\u0161eni." });
  const {
    firstName,
    lastName,
    email,
    phone,
    address,
    city,
    zipCode,
    country,
    marketingConsent,
    companyName,
    companyICO,
    companyDIC,
    companyAddress,
    companyZipCode,
    companyCity
  } = req.body;
  const emailChanged = !!email && email !== req.user?.email;
  if (emailChanged) {
    const existing = await findByEmail(email);
    if (existing && existing.id !== userId) {
      return res.status(409).json({ error: "Tento e-mail u\u017E pou\u017E\xEDv\xE1 jin\xFD \xFA\u010Det." });
    }
  }
  const updated = await prisma.user.update({
    where: { id: userId },
    data: {
      firstName,
      lastName,
      ...email ? { email } : {},
      phone,
      address,
      city,
      zipCode,
      country,
      ...typeof marketingConsent === "boolean" ? { marketingConsent } : {},
      companyName,
      companyICO,
      companyDIC,
      companyAddress,
      companyZipCode,
      companyCity
    },
    select: {
      id: true,
      firstName: true,
      lastName: true,
      email: true,
      phone: true,
      address: true,
      city: true,
      zipCode: true,
      country: true,
      discount: true,
      marketingConsent: true,
      companyName: true,
      companyICO: true,
      companyDIC: true,
      companyAddress: true,
      companyZipCode: true,
      companyCity: true
    }
  });
  const holderChanged = emailChanged || firstName && firstName !== req.user?.firstName || lastName && lastName !== req.user?.lastName || phone !== void 0 && phone !== req.user?.phone;
  if (holderChanged) {
    const cards = await prisma.card.findMany({ where: { userId } });
    if (emailChanged) await prisma.card.updateMany({ where: { userId }, data: { email: updated.email } });
    for (const card of cards) {
      updateCardHolderInNayax(card, updated).catch(
        (err) => logger.warn({ err: err?.message, card: card.number }, "Aktualizace dr\u017Eitele karty v Nayaxu selhala")
      );
    }
  }
  res.status(200).json({ status: "success", user: updated });
};
var exportMyData = async (req, res) => {
  const userId = req.user?.id;
  if (!userId) return res.status(401).json({ error: "Nejste p\u0159ihl\xE1\u0161eni." });
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      firstName: true,
      lastName: true,
      email: true,
      phone: true,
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
      discount: true,
      marketingConsent: true,
      createdAt: true,
      cards: { select: { number: true, credit: true, status: true, assignedAt: true } },
      orders: {
        where: { status: { not: "PENDING" } },
        orderBy: { createdAt: "desc" },
        select: {
          orderIdentifier: true,
          orderFullNumber: true,
          createdAt: true,
          totalPrice: true,
          status: true,
          items: { select: { name: true, quantity: true, price: true, credit: true, cardNumber: true } }
        }
      }
    }
  });
  res.setHeader("Content-Disposition", `attachment; filename="fxcarwash-moje-udaje.json"`);
  res.setHeader("Cache-Control", "no-store");
  res.json({ exportedAt: (/* @__PURE__ */ new Date()).toISOString(), ...user });
};
var deleteAccount = async (req, res) => {
  const userId = req.user?.id;
  if (!userId) return res.status(401).json({ error: "Nejste p\u0159ihl\xE1\u0161eni." });
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) return res.status(404).json({ error: "\xDA\u010Det nenalezen." });
  if (user.role === "ADMIN") return res.status(400).json({ error: "Administr\xE1torsk\xFD \xFA\u010Det nelze zru\u0161it t\xEDmto zp\u016Fsobem." });
  const valid = await bcrypt.compare(String(req.body.password ?? ""), user.password);
  if (!valid) return res.status(400).json({ error: "Nespr\xE1vn\xE9 heslo." });
  const original = { firstName: user.firstName, email: user.email };
  const randomPassword = await bcrypt.hash(crypto2.randomBytes(32).toString("hex"), 10);
  await prisma.$transaction([
    prisma.user.update({
      where: { id: userId },
      data: {
        firstName: "Smazan\xFD",
        lastName: "\xFA\u010Det",
        email: `smazano-${userId}@deleted.invalid`,
        password: randomPassword,
        phone: null,
        address: null,
        city: null,
        zipCode: null,
        country: null,
        companyName: null,
        companyICO: null,
        companyDIC: null,
        companyAddress: null,
        companyZipCode: null,
        companyCity: null,
        resetCode: null,
        resetCodeExpiration: null,
        marketingConsent: false,
        deletedAt: /* @__PURE__ */ new Date(),
        tokenVersion: { increment: 1 }
      }
    }),
    prisma.card.updateMany({ where: { userId }, data: { email: null } }),
    prisma.cardWaitlist.deleteMany({ where: { OR: [{ userId }, { email: original.email }] } })
  ]);
  clearAuthCookie(res);
  sendAccountDeletedEmail(original).catch((err) => logger.warn({ err: err?.message }, "E-mail o zru\u0161en\xED \xFA\u010Dtu se nepoda\u0159ilo odeslat"));
  logger.info({ userId }, "\xDA\u010Det zru\u0161en a anonymizov\xE1n");
  res.json({ status: "success" });
};

// src/utils/audit.ts
async function logAudit(req, action, entityType, entityId, details) {
  try {
    await prisma.auditLog.create({
      data: {
        actorId: req.user?.id ?? null,
        actorEmail: req.user?.email ?? null,
        action,
        entityType: entityType ?? null,
        entityId: entityId ?? null,
        details: details ?? void 0
      }
    });
  } catch (err) {
    logger.warn({ err, action }, "Audit log: z\xE1pis selhal");
  }
}

// src/services/orderService.ts
import crypto3 from "crypto";

// src/services/invoiceService.ts
import fs2 from "fs";
import path2 from "path";
import { fileURLToPath as fileURLToPath2 } from "url";
import puppeteer from "puppeteer";
var VAT_RATE = 0.21;
var esc2 = (value) => {
  if (value === null || value === void 0) return "";
  return String(value).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
};
var money = (val) => `${val.toLocaleString("cs-CZ", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}&nbsp;K\u010D`;
var date = (d2) => new Date(d2).toLocaleDateString("cs-CZ", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "Europe/Prague" });
var splitVat = (gross) => {
  const base = Math.round(gross / (1 + VAT_RATE) * 100) / 100;
  return { base, vat: Math.round((gross - base) * 100) / 100, gross };
};
var logoDataUri = "";
try {
  const here = path2.dirname(fileURLToPath2(import.meta.url));
  const candidates = [path2.resolve(here, "..", "assets", "logo-white.png"), path2.resolve(here, "..", "..", "assets", "logo-white.png")];
  const file = candidates.find((p) => fs2.existsSync(p));
  if (file) logoDataUri = `data:image/png;base64,${fs2.readFileSync(file).toString("base64")}`;
} catch {
}
var browserPromise = null;
async function getBrowser() {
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
async function htmlToPdf(html) {
  const browser = await getBrowser();
  const page = await browser.newPage();
  try {
    await page.setContent(html, { waitUntil: "load" });
    const pdf = await page.pdf({ format: "A4", printBackground: true, margin: { top: "0", right: "0", bottom: "0", left: "0" } });
    return Buffer.from(pdf);
  } finally {
    await page.close().catch(() => void 0);
  }
}
function describeItem(item) {
  const lines = [];
  if (item.delivery) {
    if (item.credit) lines.push(`Kredit ${item.credit.toLocaleString("cs-CZ")} K\u010D na ka\u017Edou kartu`);
    if (item.assignedCards.length) lines.push(`\u010C\xEDsla karet: ${item.assignedCards.join(", ")}`);
    lines.push(`Doru\u010Den\xED: ${item.shipping === "op" ? "osobn\xED p\u0159evzet\xED v myc\xEDm centru" : "\u010Cesk\xE1 po\u0161ta"}`);
    if (item.giftTo) lines.push(`D\xE1rek pro: ${item.giftTo}`);
  } else {
    if (item.cardNumber) lines.push(`Karta \u010D. ${item.cardNumber}`);
    if (item.credit) lines.push(`P\u0159ipsan\xFD kredit ${item.credit.toLocaleString("cs-CZ")} K\u010D`);
  }
  return { title: item.name, lines };
}
function buyerBlock(order) {
  const name = order.companyName || [order.customerFirstName ?? order.user?.firstName, order.customerLastName ?? order.user?.lastName].filter(Boolean).join(" ");
  const street = order.companyName ? order.companyAddress : order.address || order.user?.address;
  const city = order.companyName ? [order.companyZipCode, order.companyCity].filter(Boolean).join(" ") : [order.zipCode || order.user?.zipCode, order.city || order.user?.city].filter(Boolean).join(" ");
  const tax = [order.companyICO ? `I\u010C: ${esc2(order.companyICO)}` : "", order.companyDIC ? `DI\u010C: ${esc2(order.companyDIC)}` : ""].filter(Boolean).join(" &nbsp;\xB7&nbsp; ");
  const email = order.customerEmail ?? order.user?.email;
  return `
    <div class="party-name">${esc2(name)}</div>
    <div class="party-detail">${[street, city].filter(Boolean).map(esc2).join("<br>")}${email ? `<br>${esc2(email)}` : ""}</div>
    ${tax ? `<div class="party-tax">${tax}</div>` : ""}`;
}
var STYLE = `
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
    <div class="party-name">${esc2(COMPANY.legalName)}</div>
    <div class="party-detail">${esc2(COMPANY.street)}<br>${esc2(COMPANY.zipCity)}</div>
    <div class="party-tax">I\u010C: ${esc2(COMPANY.ico)} &nbsp;\xB7&nbsp; DI\u010C: ${esc2(COMPANY.dic)}${COMPANY.bankAccount ? `<br>Bankovn\xED \xFA\u010Det: ${esc2(COMPANY.bankAccount)}` : ""}</div>
    <div class="party-reg">${esc2(COMPANY.register)}</div>`;
}
function shell(label, number, body) {
  const brand = logoDataUri ? `<img src="${logoDataUri}" alt="${esc2(COMPANY.brand)}">` : `<div class="brand-text">F.X. CARWASH</div>`;
  return `<!DOCTYPE html><html lang="cs"><head><meta charset="utf-8"><style>${STYLE}</style></head><body>
  <div class="band">${brand}<div><div class="doc-label">${esc2(label)}</div><div class="doc-number">${esc2(number)}</div></div></div>
  <div class="wrap">${body}</div>
  <div class="footer"><span>${esc2(COMPANY.legalName)} \xB7 ${esc2(COMPANY.email)} \xB7 ${esc2(COMPANY.phone)} \xB7 ${esc2(COMPANY.web)}</span><span>Vystaveno elektronicky</span></div>
  </body></html>`;
}
async function renderInvoicePdf(order, issuedAt = order.invoiceIssuedAt ?? /* @__PURE__ */ new Date()) {
  const rows = order.items.map((item) => {
    const total = item.price * item.quantity;
    const { base: base2, vat: vat2 } = splitVat(total);
    const d2 = describeItem(item);
    return `<tr>
        <td><div class="item-title">${esc2(d2.title)}</div>${d2.lines.map((l) => `<div class="item-line">${esc2(l)}</div>`).join("")}</td>
        <td>${item.quantity}</td>
        <td>${money(item.price)}</td>
        <td>${money(base2)}</td>
        <td>21 %</td>
        <td>${money(vat2)}</td>
        <td><strong>${money(total)}</strong></td>
      </tr>`;
  }).join("");
  const { base, vat, gross } = splitVat(order.totalPrice);
  const body = `
    <div class="meta">
      <div><div class="label">Datum vystaven\xED</div><div class="value">${date(issuedAt)}</div></div>
      <div><div class="label">Datum zdaniteln\xE9ho pln\u011Bn\xED</div><div class="value">${date(order.createdAt)}</div></div>
      <div><div class="label">Variabiln\xED symbol</div><div class="value">${esc2(order.orderIdentifier)}</div></div>
      <div><div class="label">Forma \xFAhrady</div><div class="value">Platebn\xED karta online</div></div>
    </div>
    <div class="parties">
      <div class="party"><div class="label">Dodavatel</div>${supplierBlock()}</div>
      <div class="party"><div class="label">Odb\u011Bratel</div>${buyerBlock(order)}</div>
    </div>
    <table class="items">
      <thead><tr><th style="width:38%">Popis pln\u011Bn\xED</th><th>Ks</th><th>Cena/ks</th><th>Z\xE1klad</th><th>DPH %</th><th>DPH</th><th>Celkem</th></tr></thead>
      <tbody>${rows}</tbody>
    </table>
    <div class="bottom">
      <div class="paid"><strong>Uhrazeno</strong>Faktura byla zaplacena platebn\xED kartou dne ${date(order.createdAt)}. Nepla\u0165te.</div>
      <div class="totals">
        <div class="row"><span>Z\xE1klad dan\u011B 21 %</span><span>${money(base)}</span></div>
        <div class="row"><span>DPH 21 %</span><span>${money(vat)}</span></div>
        <div class="row grand"><span>Celkem</span><span>${money(gross)}</span></div>
      </div>
    </div>
    <div class="note">\u010C\xEDslo objedn\xE1vky: ${esc2(order.orderIdentifier)}. Kredit lze \u010Derpat v myc\xEDm centru F.X. CarWash, ${esc2(COMPANY.washAddress)}.${order.promoCodeText ? ` Uplatn\u011Bn slevov\xFD k\xF3d ${esc2(order.promoCodeText)}${order.promoDiscount ? ` (sleva ${money(order.promoDiscount)})` : ""}.` : ""} Faktura je z\xE1rove\u0148 da\u0148ov\xFDm dokladem.</div>`;
  return htmlToPdf(shell("Faktura \u2013 da\u0148ov\xFD doklad", order.orderFullNumber, body));
}
async function renderCreditNotePdf(order, note) {
  const { base, vat, gross } = splitVat(note.amount);
  const body = `
    <div class="meta">
      <div><div class="label">Datum vystaven\xED</div><div class="value">${date(note.createdAt)}</div></div>
      <div><div class="label">Datum zdaniteln\xE9ho pln\u011Bn\xED</div><div class="value">${date(note.createdAt)}</div></div>
      <div><div class="label">K faktu\u0159e</div><div class="value">${esc2(order.orderFullNumber)}</div></div>
      <div><div class="label">Forma vr\xE1cen\xED</div><div class="value">Na platebn\xED kartu</div></div>
    </div>
    <div class="parties">
      <div class="party"><div class="label">Dodavatel</div>${supplierBlock()}</div>
      <div class="party"><div class="label">Odb\u011Bratel</div>${buyerBlock(order)}</div>
    </div>
    <table class="items">
      <thead><tr><th style="width:52%">D\u016Fvod opravy</th><th>Z\xE1klad</th><th>DPH %</th><th>DPH</th><th>Celkem</th></tr></thead>
      <tbody><tr>
        <td><div class="item-title">Vr\xE1cen\xED platby k faktu\u0159e ${esc2(order.orderFullNumber)}</div><div class="item-line">${esc2(note.reason)}</div></td>
        <td>\u2212${money(base)}</td><td>21 %</td><td>\u2212${money(vat)}</td><td><strong>\u2212${money(gross)}</strong></td>
      </tr></tbody>
    </table>
    <div class="bottom">
      <div class="paid"><strong>Vr\xE1ceno</strong>\u010C\xE1stka ${money(gross)} byla vr\xE1cena na platebn\xED kartu, kterou byla objedn\xE1vka zaplacena. P\u0159ips\xE1n\xED trv\xE1 obvykle 5\u201310 dn\xED.</div>
      <div class="totals">
        <div class="row"><span>Oprava z\xE1kladu 21 %</span><span>\u2212${money(base)}</span></div>
        <div class="row"><span>Oprava DPH 21 %</span><span>\u2212${money(vat)}</span></div>
        <div class="row grand"><span>Celkem</span><span>\u2212${money(gross)}</span></div>
      </div>
    </div>`;
  return htmlToPdf(shell("Opravn\xFD da\u0148ov\xFD doklad", note.number, body));
}
var VOUCHER_STYLE = `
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
async function renderGiftVoucherPdf(cards) {
  const brand = logoDataUri ? `<img src="${logoDataUri}" alt="${esc2(COMPANY.brand)}">` : `<div class="brand-text">F.X. CARWASH</div>`;
  const pages = cards.map((card) => {
    const code = card.claimCode ? `${card.claimCode.slice(0, 4)}-${card.claimCode.slice(4)}` : null;
    return `<section class="page">
        <div class="hero">
          ${brand}
          <div class="kicker">Myc\xED centrum Horn\xED B\u0159\xEDza</div>
          <div class="title">D\xE1rkov\xFD poukaz</div>
          <div class="amount">${card.credit.toLocaleString("cs-CZ")}<small>K\u010C KREDITU</small></div>
        </div>
        <div class="body">
          <div class="to"><span>Pro</span>${esc2(card.giftTo)}</div>
          ${card.giftMessage ? `<div class="message">${esc2(card.giftMessage)}</div>` : ""}
          ${card.giftFrom ? `<div class="from">S p\u0159\xE1n\xEDm od: <strong>${esc2(card.giftFrom)}</strong></div>` : ""}
          <div class="codes">
            <div class="code"><div class="label">\u010C\xEDslo karty</div><div class="value">${esc2(card.number)}</div></div>
            ${code ? `<div class="code"><div class="label">K\xF3d pro p\u0159evzet\xED</div><div class="value">${esc2(code)}</div></div>` : ""}
          </div>
          <div class="how">
            <h3>Jak poukaz pou\u017E\xEDt</h3>
            <ol>
              <li>Kartu p\u0159ilo\u017Ete ke \u010Dte\u010Dce v kter\xE9mkoli boxu nebo u vysava\u010De \u2013 kredit se ode\u010D\xEDt\xE1 podle doby myt\xED. Otev\u0159eno nonstop.</li>
              <li>Chcete vid\u011Bt z\u016Fstatek a dob\xEDjet online? Zaregistrujte se na ${esc2(COMPANY.web)}, v sekci Moje karty zvolte \u201EP\u0159idat d\xE1rkovou kartu\u201C a zadejte \u010D\xEDslo karty a k\xF3d pro p\u0159evzet\xED.</li>
              <li>Kredit plat\xED 24 m\u011Bs\xEDc\u016F od nabit\xED (podle obchodn\xEDch podm\xEDnek). Adresa: ${esc2(COMPANY.washAddress)}.</li>
            </ol>
          </div>
        </div>
        <div class="foot"><span>${esc2(COMPANY.legalName)} \xB7 ${esc2(COMPANY.web)} \xB7 ${esc2(COMPANY.phone)}</span><span>Poukaz nen\xED da\u0148ov\xFDm dokladem</span></div>
      </section>`;
  }).join("");
  const html = `<!DOCTYPE html><html lang="cs"><head><meta charset="utf-8"><style>${VOUCHER_STYLE}</style></head><body>${pages}</body></html>`;
  return htmlToPdf(html);
}
async function closeInvoiceBrowser() {
  if (!browserPromise) return;
  try {
    const b = await browserPromise;
    await b.close();
  } catch (err) {
    logger.warn({ err }, "Zav\u0159en\xED prohl\xED\u017Ee\u010De pro PDF selhalo");
  }
}

// src/constants/products.ts
var ALLOWED_CREDITS = [
  500,
  1e3,
  1500,
  2e3,
  2500,
  3e3,
  4e3,
  5e3,
  6e3,
  7e3,
  8e3,
  9e3,
  1e4
];
var SHIPPING_FEES = {
  cp: 0,
  op: 0
};
var LOW_STOCK_THRESHOLD = 6;

// src/services/orderService.ts
var orderInclude = { items: true, user: true };
function loadOrder(orderId) {
  return prisma.order.findUnique({ where: { id: orderId }, include: orderInclude });
}
async function ensureInvoice(order) {
  if (order.invoicePdf) return Buffer.from(order.invoicePdf);
  const issuedAt = /* @__PURE__ */ new Date();
  const pdf = await renderInvoicePdf(order, issuedAt);
  await prisma.order.update({
    where: { id: order.id },
    data: { invoicePdf: new Uint8Array(pdf), invoiceIssuedAt: issuedAt }
  });
  order.invoicePdf = pdf;
  order.invoiceIssuedAt = issuedAt;
  return pdf;
}
var running = /* @__PURE__ */ new Set();
async function fulfillOrder(orderId) {
  if (running.has(orderId)) {
    throw new Error("Objedn\xE1vka se pr\xE1v\u011B zpracov\xE1v\xE1, zkuste to za chv\xEDli.");
  }
  running.add(orderId);
  try {
    const order = await loadOrder(orderId);
    if (!order) throw new Error("Objedn\xE1vka nenalezena");
    if (order.status === "PENDING" || order.status === "CANCELLED") {
      throw new Error("Objedn\xE1vka nen\xED zaplacen\xE1");
    }
    const failures = [];
    const hadOpen = order.items.some((i) => i.fulfillment !== "DONE");
    for (const item of order.items) {
      if (item.fulfillment === "DONE") continue;
      let fulfilled = item.fulfilledQuantity;
      const assigned = [...item.assignedCards];
      let error = null;
      let poolEmpty = false;
      try {
        if (item.delivery) {
          while (fulfilled < item.quantity) {
            const card = await prisma.$transaction((tx) => assignCardFromPool(tx, order.userId));
            if (!card) {
              poolEmpty = true;
              throw new Error(`Ve skladu nejsou voln\xE9 karty (vy\u0159\xEDzeno ${fulfilled} z ${item.quantity} ks)`);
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
              ...item.giftTo ? [
                prisma.card.update({
                  where: { id: card.id },
                  data: {
                    giftTo: item.giftTo,
                    giftFrom: item.giftFrom,
                    giftMessage: item.giftMessage,
                    giftOrderId: order.id,
                    claimCode: generateClaimCode()
                  }
                })
              ] : [],
              prisma.orderItem.update({
                where: { id: item.id },
                data: { fulfilledQuantity: fulfilled, assignedCards: assigned }
              }),
              prisma.creditLog.create({
                data: {
                  cardId: card.id,
                  orderId: order.id,
                  userId: order.userId,
                  amount: item.credit ?? 0,
                  balanceAfter: synced.credit,
                  type: "ORDER"
                }
              })
            ]);
            logger.info({ orderId, cardNumber: card.number }, "Karta p\u0159i\u0159azena a zalo\u017Eena v Nayaxu");
          }
        } else {
          const remaining = item.quantity - fulfilled;
          if (remaining > 0) {
            const card = item.cardNumber ? await prisma.card.findUnique({ where: { number: item.cardNumber } }) : null;
            if (!card || card.userId !== order.userId || !card.identifier || !item.credit) {
              throw new Error("Karta nenalezena nebo nepat\u0159\xED z\xE1kazn\xEDkovi");
            }
            const amount = item.credit * remaining;
            const newBalance = await addCreditToCard(card.identifier, amount);
            fulfilled = item.quantity;
            await prisma.$transaction([
              prisma.card.update({ where: { id: card.id }, data: { credit: newBalance } }),
              prisma.orderItem.update({ where: { id: item.id }, data: { fulfilledQuantity: fulfilled } }),
              prisma.creditLog.create({
                data: { cardId: card.id, orderId: order.id, userId: order.userId, amount, balanceAfter: newBalance, type: "ORDER" }
              })
            ]);
            logger.info({ orderId, cardNumber: card.number, amount, newBalance }, "Kredit dobit");
          }
        }
      } catch (err) {
        error = err?.message ?? String(err);
        logger.error({ orderId, itemId: item.id, error }, "Vy\u0159\xEDzen\xED polo\u017Eky selhalo");
      }
      const done = fulfilled >= item.quantity && !error;
      await prisma.orderItem.update({
        where: { id: item.id },
        data: {
          fulfillment: done ? "DONE" : "FAILED",
          fulfillmentError: done ? null : error,
          fulfillmentAttempts: { increment: 1 }
        }
      });
      if (!done) failures.push({ itemId: item.id, itemName: item.name, error: error ?? "Nezn\xE1m\xE1 chyba", poolEmpty });
    }
    return { failures, completedNow: hadOpen && failures.length === 0 };
  } finally {
    running.delete(orderId);
  }
}
async function availableCardCount() {
  return prisma.card.count({ where: { userId: null, status: "IN_STOCK" } });
}
async function isStockLow() {
  const remaining = await availableCardCount();
  return { remaining, low: remaining <= LOW_STOCK_THRESHOLD };
}
async function nextCreditNoteNumber(tx) {
  const yearShort = (/* @__PURE__ */ new Date()).getFullYear().toString().slice(-2);
  const last = await tx.creditNote.findFirst({
    where: { number: { startsWith: `${yearShort}DOB` } },
    orderBy: { numberCount: "desc" },
    select: { numberCount: true }
  });
  const next = (last?.numberCount ?? 0) + 1;
  return { number: `${yearShort}DOB${String(next).padStart(4, "0")}`, numberCount: next };
}
var CLAIM_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
function generateClaimCode() {
  const bytes = crypto3.randomBytes(8);
  return Array.from(bytes, (b) => CLAIM_ALPHABET[b % CLAIM_ALPHABET.length]).join("");
}
var normalizeClaimCode = (code) => String(code ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "");
async function giftVoucherAttachment(order) {
  const numbers = order.items.filter((i) => i.giftTo).flatMap((i) => i.assignedCards);
  if (!numbers.length) return null;
  const cards = await prisma.card.findMany({ where: { number: { in: numbers }, giftTo: { not: null } }, orderBy: { number: "asc" } });
  if (!cards.length) return null;
  const pdf = await renderGiftVoucherPdf(cards);
  return { filename: `darkovy-poukaz-${order.orderIdentifier}.pdf`, content: pdf };
}

// src/mails/orderMails.ts
var customerEmail = (o) => o.customerEmail || o.user.email;
var customerFirstName = (o) => o.customerFirstName || o.user.firstName;
var hello2 = (o) => `Dobr\xFD den, ${customerFirstName(o)},`;
var czCount = (n, one, few, many) => `${n} ${n === 1 ? one : n >= 2 && n <= 4 ? few : many}`;
function itemsBlock(order, title = "Souhrn objedn\xE1vky") {
  const { base, vat } = splitVat(order.totalPrice);
  return {
    type: "items",
    title,
    items: order.items.map((i) => {
      const d2 = describeItem(i);
      const qty = i.quantity > 1 ? [`Po\u010Det: ${i.quantity} ks`] : [];
      return { title: d2.title, meta: [...qty, ...d2.lines], price: czk(i.price * i.quantity) };
    }),
    totals: [
      ...order.promoCodeText && order.promoDiscount ? [[`Sleva (k\xF3d ${order.promoCodeText})`, `\u2212${czk(order.promoDiscount)}`]] : [],
      ["Z\xE1klad DPH 21 %", czk(base)],
      ["DPH 21 %", czk(vat)],
      ["Celkem zaplaceno", czk(order.totalPrice)]
    ]
  };
}
function addressBlocks(order) {
  const blocks = [];
  const needsPost = order.items.some((i) => i.delivery && i.shipping !== "op");
  if (needsPost && order.address) {
    blocks.push({
      type: "address",
      title: "Doru\u010Dovac\xED adresa",
      lines: [`${customerFirstName(order)} ${order.customerLastName || order.user.lastName}`, order.address, `${order.zipCode ?? ""} ${order.city ?? ""}`.trim(), order.country ?? ""]
    });
  }
  if (order.companyName) {
    blocks.push({
      type: "address",
      title: "Faktura\u010Dn\xED \xFAdaje",
      lines: [
        order.companyName,
        order.companyAddress ?? "",
        `${order.companyZipCode ?? ""} ${order.companyCity ?? ""}`.trim(),
        [order.companyICO ? `I\u010C ${order.companyICO}` : "", order.companyDIC ? `DI\u010C ${order.companyDIC}` : ""].filter(Boolean).join(", ")
      ]
    });
  }
  return blocks;
}
function nextSteps(order, hasProblem) {
  if (hasProblem) return null;
  const steps = [];
  const delivery = order.items.filter((i) => i.delivery);
  const topups = order.items.filter((i) => !i.delivery);
  if (delivery.some((i) => i.shipping !== "op")) {
    steps.push("Karty p\u0159iprav\xEDme a ode\u0161leme \u010Ceskou po\u0161tou, obvykle do 2 pracovn\xEDch dn\u016F. \u010C\xEDslo z\xE1silky V\xE1m po\u0161leme e-mailem.");
  }
  if (delivery.some((i) => i.shipping === "op")) {
    steps.push(`Jakmile bude karta p\u0159ipraven\xE1 k vyzvednut\xED v myc\xEDm centru (${COMPANY.washAddress}), d\xE1me V\xE1m v\u011Bd\u011Bt e-mailem.`);
  }
  if (delivery.length) steps.push("Kredit je na kart\u011B nahran\xFD \u2013 po p\u0159evzet\xED m\u016F\u017Eete rovnou m\xFDt.");
  if (delivery.some((i) => i.giftTo)) {
    steps.push("D\xE1rkov\xFD poukaz s v\u011Bnov\xE1n\xEDm je v p\u0159\xEDloze \u2013 vytiskn\u011Bte ho a p\u0159edejte spolu s kartou. Obdarovan\xFD si kartu m\u016F\u017Ee p\u0159idat do sv\xE9ho \xFA\u010Dtu k\xF3dem z poukazu.");
  }
  if (topups.length) steps.push("Kredit je na kart\u011B p\u0159ipsan\xFD a m\u016F\u017Eete ho ihned vyu\u017E\xEDt v myc\xEDm centru.");
  return steps.length ? { type: "steps", title: "Co bude d\xE1l", steps } : null;
}
async function sendOrderConfirmation(order, invoicePdf, failures = [], vouchers = null) {
  const hasProblem = failures.length > 0;
  const onlyTopup = order.items.every((i) => !i.delivery);
  const firstTopup = order.items.find((i) => !i.delivery);
  const subject = onlyTopup && firstTopup?.cardNumber ? `Kredit byl p\u0159ips\xE1n na kartu \u010D. ${firstTopup.cardNumber}` : `Potvrzen\xED objedn\xE1vky \u010D. ${order.orderIdentifier}`;
  const blocks = [
    {
      type: "paragraph",
      text: onlyTopup ? "d\u011Bkujeme za dobit\xED kreditu. Platba prob\u011Bhla v po\u0159\xE1dku a fakturu \u2013 da\u0148ov\xFD doklad \u2013 najdete v p\u0159\xEDloze tohoto e-mailu." : "d\u011Bkujeme za objedn\xE1vku. Platba prob\u011Bhla v po\u0159\xE1dku a fakturu \u2013 da\u0148ov\xFD doklad \u2013 najdete v p\u0159\xEDloze tohoto e-mailu."
    }
  ];
  if (hasProblem) {
    blocks.push({
      type: "notice",
      tone: "warning",
      text: "\u010C\xE1st objedn\xE1vky dokon\u010Dujeme ru\u010Dn\u011B. Nemus\xEDte nic d\u011Blat \u2013 jakmile bude v\u0161e hotov\xE9, po\u0161leme V\xE1m e-mail. Nejpozd\u011Bji do n\xE1sleduj\xEDc\xEDho pracovn\xEDho dne."
    });
  }
  blocks.push(itemsBlock(order));
  const steps = nextSteps(order, hasProblem);
  if (steps) blocks.push(steps);
  blocks.push(...addressBlocks(order));
  blocks.push({
    type: "details",
    rows: [
      ["\u010C\xEDslo objedn\xE1vky", String(order.orderIdentifier)],
      ["\u010C\xEDslo faktury", order.orderFullNumber],
      ["Datum", czDateTime(order.createdAt)],
      ["Platba", "Platebn\xED karta \u2013 zaplaceno"]
    ]
  });
  const mail = renderEmail({
    preheader: onlyTopup ? `Kredit je p\u0159ipsan\xFD. Celkem ${czk(order.totalPrice)}.` : `Objedn\xE1vka \u010D. ${order.orderIdentifier} je zaplacen\xE1. Celkem ${czk(order.totalPrice)}.`,
    kicker: `Objedn\xE1vka \u010D. ${order.orderIdentifier}`,
    heading: onlyTopup ? "Kredit je p\u0159ipsan\xFD" : "D\u011Bkujeme za objedn\xE1vku",
    greeting: hello2(order),
    blocks,
    cta: { label: "Moje karty", url: `${APP_URL}/moje-karty` }
  });
  await sendMail({
    to: customerEmail(order),
    subject,
    ...mail,
    attachments: [{ filename: `faktura-${order.orderFullNumber}.pdf`, content: invoicePdf }, ...vouchers ? [vouchers] : []]
  });
}
async function sendOrderCompletedEmail(order, vouchers = null) {
  const cards = order.items.flatMap((i) => i.assignedCards);
  const mail = renderEmail({
    preheader: "V\u0161e je hotov\xE9 \u2013 karty a kredit jsou p\u0159ipraven\xE9.",
    kicker: `Objedn\xE1vka \u010D. ${order.orderIdentifier}`,
    heading: "Objedn\xE1vka je dokon\u010Den\xE1",
    greeting: hello2(order),
    blocks: [
      { type: "paragraph", text: "omlouv\xE1me se za zdr\u017Een\xED. Va\u0161i objedn\xE1vku jsme dokon\u010Dili a v\u0161e je p\u0159ipraven\xE9." },
      ...cards.length ? [{ type: "details", rows: [["\u010C\xEDsla karet", cards.join(", ")]] }] : [],
      ...vouchers ? [{ type: "paragraph", text: "D\xE1rkov\xFD poukaz s v\u011Bnov\xE1n\xEDm najdete v p\u0159\xEDloze \u2013 sta\u010D\xED ho vytisknout." }] : [],
      itemsBlock(order, "Obsah objedn\xE1vky")
    ],
    cta: { label: "Moje karty", url: `${APP_URL}/moje-karty` }
  });
  await sendMail({ to: customerEmail(order), subject: `Objedn\xE1vka \u010D. ${order.orderIdentifier} je dokon\u010Den\xE1`, ...mail, attachments: vouchers ? [vouchers] : void 0 });
}
async function sendShippedEmail(order) {
  const cards = order.items.filter((i) => i.delivery).flatMap((i) => i.assignedCards);
  const tracking = order.trackingNumber?.trim();
  const trackUrl = tracking ? `https://www.postaonline.cz/trackandtrace/-/zasilka/cislo?parcelNumbers=${encodeURIComponent(tracking)}` : null;
  const mail = renderEmail({
    preheader: tracking ? `\u010C\xEDslo z\xE1silky: ${tracking}` : "Va\u0161e F.X. karta je na cest\u011B.",
    kicker: `Objedn\xE1vka \u010D. ${order.orderIdentifier}`,
    heading: cards.length > 1 ? "Karty jsou na cest\u011B" : "Karta je na cest\u011B",
    greeting: hello2(order),
    blocks: [
      {
        type: "paragraph",
        text: `pr\xE1v\u011B jsme ${cards.length > 1 ? "Va\u0161e F.X. karty p\u0159edali" : "Va\u0161i F.X. kartu p\u0159edali"} \u010Cesk\xE9 po\u0161t\u011B. Doru\u010Den\xED obvykle trv\xE1 1\u20132 pracovn\xED dny.`
      },
      {
        type: "details",
        rows: [
          ...cards.length ? [["\u010C\xEDsla karet", cards.join(", ")]] : [],
          ...tracking ? [["\u010C\xEDslo z\xE1silky", tracking]] : [],
          ["Adresa", [order.address, `${order.zipCode ?? ""} ${order.city ?? ""}`.trim()].filter(Boolean).join(", ")]
        ]
      },
      { type: "paragraph", text: "Kredit je na kart\u011B u\u017E nahran\xFD, tak\u017Ee po doru\u010Den\xED m\u016F\u017Eete rovnou vyrazit m\xFDt." }
    ],
    cta: trackUrl ? { label: "Sledovat z\xE1silku", url: trackUrl } : { label: "Moje karty", url: `${APP_URL}/moje-karty` }
  });
  await sendMail({ to: customerEmail(order), subject: `${cards.length > 1 ? "Va\u0161e karty jsou" : "Va\u0161e karta je"} na cest\u011B \u2013 objedn\xE1vka \u010D. ${order.orderIdentifier}`, ...mail });
}
async function sendReadyForPickupEmail(order) {
  const cards = order.items.filter((i) => i.delivery).flatMap((i) => i.assignedCards);
  const mail = renderEmail({
    preheader: `Vyzvednout si ji m\u016F\u017Eete v myc\xEDm centru, ${COMPANY.washAddress}.`,
    kicker: `Objedn\xE1vka \u010D. ${order.orderIdentifier}`,
    heading: cards.length > 1 ? "Karty jsou p\u0159ipraven\xE9 k vyzvednut\xED" : "Karta je p\u0159ipraven\xE1 k vyzvednut\xED",
    greeting: hello2(order),
    blocks: [
      { type: "paragraph", text: `${cards.length > 1 ? "Va\u0161e F.X. karty jsou p\u0159ipraven\xE9" : "Va\u0161e F.X. karta je p\u0159ipraven\xE1"} k vyzvednut\xED. Kredit je u\u017E nahran\xFD.` },
      {
        type: "details",
        rows: [
          ["M\xEDsto", `Myc\xED centrum F.X. CarWash
${COMPANY.washAddress}`],
          ...cards.length ? [["\u010C\xEDsla karet", cards.join(", ")]] : [],
          ["\u010C\xEDslo objedn\xE1vky", String(order.orderIdentifier)]
        ]
      },
      { type: "paragraph", text: `\u010Cas p\u0159ed\xE1n\xED si pros\xEDm domluvte na telefonu ${COMPANY.phone}. P\u0159i p\u0159evzet\xED sta\u010D\xED sd\u011Blit \u010D\xEDslo objedn\xE1vky.` }
    ]
  });
  await sendMail({ to: customerEmail(order), subject: `Karta je p\u0159ipraven\xE1 k vyzvednut\xED \u2013 objedn\xE1vka \u010D. ${order.orderIdentifier}`, ...mail });
}
async function sendRefundEmail(order, note, pdf) {
  const mail = renderEmail({
    preheader: `Vr\xE1tili jsme V\xE1m ${czk(note.amount)}.`,
    kicker: `Objedn\xE1vka \u010D. ${order.orderIdentifier}`,
    heading: "Pen\xEDze jsme V\xE1m vr\xE1tili",
    greeting: hello2(order),
    blocks: [
      {
        type: "paragraph",
        text: `vr\xE1tili jsme V\xE1m ${czk(note.amount)} na platebn\xED kartu, kterou jste objedn\xE1vku zaplatili. P\u0159ips\xE1n\xED na \xFA\u010Det obvykle trv\xE1 5\u201310 dn\xED podle Va\u0161\xED banky.`
      },
      {
        type: "details",
        rows: [
          ["Vr\xE1cen\xE1 \u010D\xE1stka", czk(note.amount)],
          ["D\u016Fvod", note.reason],
          ["Opravn\xFD doklad", note.number],
          ["K faktu\u0159e", order.orderFullNumber]
        ]
      },
      { type: "paragraph", text: "Opravn\xFD da\u0148ov\xFD doklad (dobropis) najdete v p\u0159\xEDloze. Pokud m\xE1te jak\xFDkoliv dotaz, sta\u010D\xED odpov\u011Bd\u011Bt na tento e-mail." }
    ]
  });
  await sendMail({
    to: customerEmail(order),
    subject: `Vr\xE1cen\xED platby k objedn\xE1vce \u010D. ${order.orderIdentifier}`,
    ...mail,
    attachments: [{ filename: `dobropis-${note.number}.pdf`, content: pdf }]
  });
}
async function sendWaitlistAvailableEmail(entry) {
  const mail = renderEmail({
    preheader: "F.X. karty jsou znovu k dispozici. Objednat si je m\u016F\u017Eete online.",
    kicker: "Po\u0159adn\xEDk na F.X. karty",
    heading: "Karty jsou op\u011Bt skladem",
    greeting: `Dobr\xFD den, ${entry.firstName},`,
    blocks: [
      {
        type: "paragraph",
        text: "zapsali jste se do po\u0159adn\xEDku na F.X. kartu a m\xE1me dobrou zpr\xE1vu \u2013 karty jsou znovu skladem. Objedn\xE1vku te\u010F m\u016F\u017Eete dokon\u010Dit online."
      },
      { type: "paragraph", text: "Z\xE1soba je omezen\xE1, proto doporu\u010Dujeme objednat co nejd\u0159\xEDve." }
    ],
    cta: { label: "Objednat F.X. kartu", url: `${APP_URL}/objednat-kartu` }
  });
  await sendMail({ to: entry.email, subject: "F.X. karty jsou op\u011Bt skladem", ...mail });
}
async function sendNewOrderNotification(order, invoicePdf, failures = []) {
  const delivery = order.items.filter((i) => i.delivery);
  const blocks = [];
  if (failures.length) {
    blocks.push({
      type: "notice",
      tone: "danger",
      text: `Objedn\xE1vku se nepoda\u0159ilo celou vy\u0159\xEDdit automaticky:
${failures.map((f) => `\u2022 ${f.itemName}: ${f.error}`).join("\n")}
Vy\u0159e\u0161te ji v administraci (Objedn\xE1vky \u2192 Probl\xE9my).`
    });
  }
  if (delivery.length) {
    const toShip = delivery.reduce((s, i) => s + i.quantity, 0);
    const pickup = delivery.some((i) => i.shipping === "op");
    blocks.push({
      type: "notice",
      tone: "warning",
      text: `P\u0159ipravit ${czCount(toShip, "kartu", "karty", "karet")} \u2013 ${pickup ? "osobn\xED p\u0159evzet\xED" : "odeslat \u010Ceskou po\u0161tou"}. Po odesl\xE1n\xED ozna\u010Dte objedn\xE1vku v administraci, z\xE1kazn\xEDk dostane e-mail.`
    });
  }
  blocks.push({
    type: "details",
    title: "Z\xE1kazn\xEDk",
    rows: [
      ["Jm\xE9no", `${order.customerFirstName || order.user.firstName} ${order.customerLastName || order.user.lastName}`],
      ["E-mail", customerEmail(order)],
      ["Telefon", order.phone || "neuvedeno"],
      ...order.companyName ? [["Firma", `${order.companyName}${order.companyICO ? `, I\u010C ${order.companyICO}` : ""}`]] : [],
      ...delivery.some((i) => i.shipping !== "op") && order.address ? [["Doru\u010Dit na", `${order.address}, ${order.zipCode ?? ""} ${order.city ?? ""}`]] : []
    ]
  });
  blocks.push(itemsBlock(order, "Polo\u017Eky"));
  const mail = renderEmail({
    preheader: `${czk(order.totalPrice)} \xB7 ${order.customerFirstName || order.user.firstName} ${order.customerLastName || order.user.lastName}`,
    kicker: `Objedn\xE1vka \u010D. ${order.orderIdentifier} \xB7 faktura ${order.orderFullNumber}`,
    heading: failures.length ? "Nov\xE1 objedn\xE1vka \u2013 vy\u017Eaduje z\xE1sah" : "Nov\xE1 objedn\xE1vka",
    blocks,
    cta: { label: "Otev\u0159\xEDt v administraci", url: `${APP_URL}/admin?tab=objednavky&order=${order.id}` },
    internal: true
  });
  await sendMail({
    to: companyInbox(),
    kind: "system",
    replyTo: customerEmail(order),
    subject: `${failures.length ? "[Z\xC1SAH] " : ""}Objedn\xE1vka \u010D. ${order.orderIdentifier} \u2013 ${czk(order.totalPrice)} \u2013 ${order.customerLastName || order.user.lastName}`,
    ...mail,
    attachments: [{ filename: `faktura-${order.orderFullNumber}.pdf`, content: invoicePdf }]
  });
}
async function sendLowStockAlert(remaining) {
  const mail = renderEmail({
    preheader: `Ve skladu zb\xFDv\xE1 ${czCount(remaining, "karta", "karty", "karet")}.`,
    kicker: "Sklad karet",
    heading: remaining === 0 ? "Sklad karet je pr\xE1zdn\xFD" : "Doch\xE1z\xED karty",
    blocks: [
      {
        type: "notice",
        tone: remaining === 0 ? "danger" : "warning",
        text: remaining === 0 ? "Ve skladu nezb\xFDv\xE1 \u017E\xE1dn\xE1 voln\xE1 karta. Z\xE1kazn\xEDci si te\u010F nemohou novou kartu objednat (mohou se zapsat do po\u0159adn\xEDku)." : `Ve skladu zb\xFDv\xE1 ${czCount(remaining, "voln\xE1 karta", "voln\xE9 karty", "voln\xFDch karet")}. Dopl\u0148te z\xE1sobu, a\u0165 z\xE1kazn\xEDk\u016Fm karty nedojdou.`
      },
      {
        type: "steps",
        title: "Jak doplnit",
        steps: ["P\u0159ipravte CSV s \u010D\xEDsly a identifik\xE1tory nov\xFDch karet.", "V administraci otev\u0159ete Karty \u2192 Import karet.", "Po importu roze\u0161lete upozorn\u011Bn\xED lidem z po\u0159adn\xEDku."]
      }
    ],
    cta: { label: "Otev\u0159\xEDt sklad karet", url: `${APP_URL}/admin?tab=karty` },
    internal: true
  });
  await sendMail({ to: companyInbox(), kind: "system", subject: `Sklad karet: zb\xFDv\xE1 ${remaining} ks`, ...mail });
}
async function sendInvoiceCopyEmail(order, invoicePdf) {
  const mail = renderEmail({
    preheader: `Faktura ${order.orderFullNumber} v p\u0159\xEDloze.`,
    kicker: `Objedn\xE1vka \u010D. ${order.orderIdentifier}`,
    heading: "Faktura k objedn\xE1vce",
    greeting: hello2(order),
    blocks: [
      { type: "paragraph", text: `v p\u0159\xEDloze pos\xEDl\xE1me fakturu \u2013 da\u0148ov\xFD doklad \u010D. ${order.orderFullNumber} k Va\u0161\xED objedn\xE1vce ze dne ${czDateTime(order.createdAt)}.` },
      { type: "details", rows: [["\u010C\xEDslo faktury", order.orderFullNumber], ["\u010C\xE1stka", czk(order.totalPrice)], ["Stav", "Uhrazeno"]] }
    ]
  });
  await sendMail({
    to: customerEmail(order),
    subject: `Faktura ${order.orderFullNumber} \u2013 F.X. CarWash`,
    ...mail,
    attachments: [{ filename: `faktura-${order.orderFullNumber}.pdf`, content: invoicePdf }]
  });
}
async function sendGiftClaimedEmail(giver, card) {
  const mail = renderEmail({
    preheader: `D\xE1rkov\xE1 karta \u010D. ${card.number} je p\u0159edan\xE1.`,
    kicker: "D\xE1rkov\xE1 karta",
    heading: "D\xE1rek dorazil",
    greeting: `Dobr\xFD den, ${giver.firstName},`,
    blocks: [
      {
        type: "paragraph",
        text: `${card.giftTo ? `${card.giftTo} si` : "Obdarovan\xFD si"} pr\xE1v\u011B p\u0159idal(a) d\xE1rkovou kartu \u010D. ${card.number} do sv\xE9ho \xFA\u010Dtu. Karta se V\xE1m proto u\u017E nebude zobrazovat v sekci Moje karty.`
      },
      { type: "paragraph", text: "D\u011Bkujeme, \u017Ee jste darovali myt\xED u n\xE1s." }
    ]
  });
  await sendMail({ to: giver.email, subject: "D\xE1rkov\xE1 karta byla p\u0159ed\xE1na", ...mail });
}

// src/controllers/giftController.ts
var INVALID = "\u010C\xEDslo karty nebo k\xF3d pro p\u0159evzet\xED nesed\xED. Zkontrolujte je pros\xEDm podle d\xE1rkov\xE9ho poukazu.";
var claimGiftCard = async (req, res) => {
  const user = req.user;
  if (!user?.id) return res.status(401).json({ error: "Nejste p\u0159ihl\xE1\u0161eni." });
  const uid = user.id;
  const number = String(req.body.number ?? "").replace(/\s+/g, "");
  const code = normalizeClaimCode(req.body.code);
  const card = await prisma.card.findUnique({ where: { number } });
  if (!card || !card.claimCode || card.claimCode !== code) return res.status(400).json({ error: INVALID });
  if (card.status === "LOST") return res.status(400).json({ error: "Tato karta je veden\xE1 jako ztracen\xE1. Kontaktujte n\xE1s pros\xEDm." });
  if (card.userId === uid) {
    await prisma.card.update({ where: { id: card.id }, data: { claimCode: null } });
    return res.json({ status: "success", message: "Tuto kartu u\u017E m\xE1te ve sv\xE9m \xFA\u010Dtu." });
  }
  const previousOwnerId = card.userId;
  const updated = await prisma.$transaction(async (tx) => {
    const c = await tx.card.update({
      where: { id: card.id },
      data: { userId: uid, email: user.email, claimCode: null, assignedAt: /* @__PURE__ */ new Date() }
    });
    await tx.creditLog.create({
      data: {
        cardId: card.id,
        userId: uid,
        amount: 0,
        balanceAfter: card.credit,
        type: "TRANSFER",
        reason: "P\u0159evzet\xED d\xE1rkov\xE9 karty"
      }
    });
    return c;
  });
  updateCardHolderInNayax(updated, user).catch(
    (err) => logger.warn({ err: err?.message, card: card.number }, "Aktualizace dr\u017Eitele d\xE1rkov\xE9 karty v Nayaxu selhala")
  );
  await logAudit(req, "card.gift_claim", "card", card.number, { from: previousOwnerId, to: uid });
  if (previousOwnerId) {
    const giver = await prisma.user.findUnique({ where: { id: previousOwnerId }, select: { firstName: true, email: true, deletedAt: true } });
    if (giver && !giver.deletedAt) {
      sendGiftClaimedEmail(giver, card).catch((err) => logger.warn({ err: err?.message }, "E-mail o p\u0159ed\xE1n\xED d\xE1rku se nepoda\u0159ilo odeslat"));
    }
  }
  logger.info({ card: card.number, userId: uid }, "D\xE1rkov\xE1 karta p\u0159evzata");
  res.json({ status: "success", message: `Karta \u010D. ${card.number} je ve Va\u0161em \xFA\u010Dtu.` });
};
var downloadGiftVoucher = async (req, res) => {
  const userId = req.user?.id;
  if (!userId) return res.status(401).json({ error: "Nejste p\u0159ihl\xE1\u0161eni." });
  const card = await prisma.card.findUnique({ where: { number: String(req.params.number) } });
  if (!card || card.userId !== userId || !card.giftTo) return res.status(404).json({ error: "Poukaz nenalezen." });
  const pdf = await renderGiftVoucherPdf([card]);
  res.setHeader("Content-Type", "application/pdf");
  res.setHeader("Content-Disposition", `attachment; filename="darkovy-poukaz-${card.number}.pdf"`);
  res.setHeader("Cache-Control", "no-store");
  res.send(pdf);
};

// ../shared/src/schemas/auth.schema.ts
import { z } from "zod";
var normalizeName = (val) => {
  const t = val.trim().replace(/s+/g, " ");
  if (t !== t.toLowerCase() && t !== t.toUpperCase()) return t;
  return t.toLowerCase().split(/([s-])/).map((part) => part.length > 0 ? part.charAt(0).toUpperCase() + part.slice(1) : part).join("");
};
var emailField = z.string().trim().toLowerCase().email("Zadejte platnou e-mailovou adresu");
var loginPassword = z.string().min(1, "Zadejte heslo").max(100, "Heslo je p\u0159\xEDli\u0161 dlouh\xE9");
var registerSchema = z.object({
  firstName: z.string().min(2, "Jm\xE9no mus\xED m\xEDt aspo\u0148 2 znaky").max(50, "Jm\xE9no je p\u0159\xEDli\u0161 dlouh\xE9").trim().transform(normalizeName),
  lastName: z.string().min(2, "P\u0159\xEDjmen\xED mus\xED m\xEDt aspo\u0148 2 znaky").max(50, "P\u0159\xEDjmen\xED je p\u0159\xEDli\u0161 dlouh\xE9").trim().transform(normalizeName),
  email: emailField,
  password: z.string().min(8, "Heslo mus\xED m\xEDt alespo\u0148 8 znak\u016F").max(50, "Heslo je p\u0159\xEDli\u0161 dlouh\xE9").regex(/[0-9]/, "Heslo mus\xED obsahovat alespo\u0148 jedno \u010D\xEDslo"),
  marketingConsent: z.boolean().optional()
});
var loginSchema = z.object({
  email: emailField,
  password: loginPassword
});
var deleteAccountSchema = z.object({
  password: loginPassword
});
var changePasswordSchema = z.object({
  currentPassword: loginPassword,
  newPassword: z.string().min(8, "Heslo mus\xED m\xEDt alespo\u0148 8 znak\u016F").max(50, "Heslo je p\u0159\xEDli\u0161 dlouh\xE9").regex(/[0-9]/, "Heslo mus\xED obsahovat alespo\u0148 jedno \u010D\xEDslo")
}).refine((d2) => d2.currentPassword !== d2.newPassword, {
  message: "Nov\xE9 heslo mus\xED b\xFDt jin\xE9 ne\u017E sou\u010Dasn\xE9",
  path: ["newPassword"]
});
var claimCardSchema = z.object({
  number: z.string().trim().min(3, "Zadejte \u010D\xEDslo karty").max(30, "Neplatn\xE9 \u010D\xEDslo karty"),
  code: z.string().trim().toUpperCase().regex(/^[A-Z0-9 -]{6,14}$/, "Neplatn\xFD k\xF3d pro p\u0159evzet\xED")
});
var forgetPasswordSchema = z.object({
  email: emailField
});
var newPasswordSchema = z.object({
  email: emailField,
  code: z.string().length(6, "Neplatn\xFD ov\u011B\u0159ovac\xED k\xF3d"),
  newPassword: z.string().min(8, "Heslo mus\xED m\xEDt alespo\u0148 8 znak\u016F").max(50, "Heslo je p\u0159\xEDli\u0161 dlouh\xE9").regex(/[0-9]/, "Heslo mus\xED obsahovat alespo\u0148 jedno \u010D\xEDslo")
});
var resetPasswordSchema = z.object({
  email: emailField,
  code: z.string().length(6, "Neplatn\xFD ov\u011B\u0159ovac\xED k\xF3d")
});
var updateProfileSchema = z.object({
  firstName: z.string().min(2, "Jm\xE9no mus\xED m\xEDt aspo\u0148 2 znaky").max(50, "Jm\xE9no je p\u0159\xEDli\u0161 dlouh\xE9").trim().optional(),
  lastName: z.string().min(2, "P\u0159\xEDjmen\xED mus\xED m\xEDt aspo\u0148 2 znaky").max(50, "P\u0159\xEDjmen\xED je p\u0159\xEDli\u0161 dlouh\xE9").trim().optional(),
  email: emailField.optional(),
  marketingConsent: z.boolean().optional(),
  phone: z.string().max(20, "Telefon je p\u0159\xEDli\u0161 dlouh\xFD").trim().optional().nullable(),
  address: z.string().max(100, "Adresa je p\u0159\xEDli\u0161 dlouh\xE1").trim().optional().nullable(),
  city: z.string().max(50, "M\u011Bsto je p\u0159\xEDli\u0161 dlouh\xE9").trim().optional().nullable(),
  zipCode: z.string().max(10, "PS\u010C je p\u0159\xEDli\u0161 dlouh\xE9").trim().optional().nullable(),
  country: z.string().max(50, "St\xE1t je p\u0159\xEDli\u0161 dlouh\xFD").trim().optional().nullable(),
  companyName: z.string().max(100, "N\xE1zev firmy je p\u0159\xEDli\u0161 dlouh\xFD").trim().optional().nullable(),
  companyICO: z.string().max(20, "I\u010CO je p\u0159\xEDli\u0161 dlouh\xE9").trim().optional().nullable(),
  companyDIC: z.string().max(20, "DI\u010C je p\u0159\xEDli\u0161 dlouh\xE9").trim().optional().nullable(),
  companyAddress: z.string().max(100, "Adresa firmy je p\u0159\xEDli\u0161 dlouh\xE1").trim().optional().nullable(),
  companyZipCode: z.string().max(10, "PS\u010C firmy je p\u0159\xEDli\u0161 dlouh\xE9").trim().optional().nullable(),
  companyCity: z.string().max(50, "M\u011Bsto firmy je p\u0159\xEDli\u0161 dlouh\xE9").trim().optional().nullable()
});
var contactSchema = z.object({
  email: z.string().email("Zadejte platnou e-mailovou adresu"),
  telephone: z.string().trim().regex(/^[\d+() -]{7,20}$/, "Neplatn\xFD form\xE1t telefonu"),
  message: z.string().trim().min(5, "Zpr\xE1va mus\xED m\xEDt alespo\u0148 5 znak\u016F").max(2e3, "Zpr\xE1va je p\u0159\xEDli\u0161 dlouh\xE1")
});

// ../shared/src/schemas/order.schema.ts
import { z as z2 } from "zod";
var zipCodeValidation = z2.string().trim().transform((val) => val.replace(/\s+/g, "")).refine((val) => /^\d{5}$/.test(val), {
  message: "PS\u010C mus\xED m\xEDt 5 \u010D\xEDslic"
});
var addressValidation = z2.string().trim().min(5, "Zadejte pros\xEDm kompletn\xED adresu").refine((val) => /\d/.test(val), {
  message: "V adrese chyb\xED \u010D\xEDslo popisn\xE9 nebo orienta\u010Dn\xED"
});
var cityValidation = z2.string().trim().min(2, "M\u011Bsto mus\xED m\xEDt alespo\u0148 2 znaky");
var phoneValidation = z2.string().trim().regex(
  /^(\+?\d{1,3})?[\s-]?\d{3}[\s-]?\d{3}[\s-]?\d{3}$/,
  "Neplatn\xFD form\xE1t telefonu"
);
var icoValidation = z2.string().trim().transform((val) => val.replace(/\s+/g, "")).refine((val) => /^\d{8}$/.test(val), {
  message: "I\u010CO mus\xED m\xEDt 8 \u010D\xEDslic"
});
var dicValidation = z2.string().trim().transform((val) => val.replace(/\s+/g, "")).refine((val) => /^CZ\d{8,10}$/.test(val), {
  message: "DI\u010C mus\xED b\xFDt ve form\xE1tu CZ12345678"
});
var orderFormSchema = z2.object({
  shipping: z2.enum(["cp", "op"], {
    message: "Vyberte zp\u016Fsob doru\u010Den\xED"
  }),
  quantity: z2.coerce.number({
    message: "Mno\u017Estv\xED mus\xED b\xFDt \u010D\xEDslo"
  }).int("Mno\u017Estv\xED mus\xED b\xFDt cel\xE9 \u010D\xEDslo").min(1, "Minim\xE1ln\xED mno\u017Estv\xED je 1").max(20, "Najednou lze objednat nejv\xFD\u0161e 20 karet"),
  address: z2.string().optional(),
  city: z2.string().optional(),
  zipCode: z2.string().optional(),
  credit: z2.coerce.number({
    message: "Kredit mus\xED b\xFDt \u010D\xEDslo"
  }).min(10, "Minim\xE1ln\xED \u010D\xE1stka je 10 K\u010D").max(5e4, "Maxim\xE1ln\xED \u010D\xE1stka je 50 000 K\u010D")
}).superRefine((data, ctx) => {
  if (data.shipping === "cp") {
    const addressResult = addressValidation.safeParse(data.address);
    if (!addressResult.success) {
      for (const issue of addressResult.error.issues) {
        ctx.addIssue({
          code: z2.ZodIssueCode.custom,
          path: ["address"],
          message: issue.message
        });
      }
    }
    const cityResult = cityValidation.safeParse(data.city);
    if (!cityResult.success) {
      ctx.addIssue({
        code: z2.ZodIssueCode.custom,
        path: ["city"],
        message: cityResult.error.issues[0].message
      });
    }
    const zipResult = zipCodeValidation.safeParse(data.zipCode);
    if (!zipResult.success) {
      ctx.addIssue({
        code: z2.ZodIssueCode.custom,
        path: ["zipCode"],
        message: zipResult.error.issues[0].message
      });
    }
  }
});
var addCreditSchema = z2.object({
  cardNumber: z2.string().trim().min(1, "Mus\xEDte vybrat kartu"),
  credit: z2.number({
    message: "Kredit mus\xED b\xFDt \u010D\xEDslo"
  }).min(500, "Minim\xE1ln\xED v\xFD\u0161e kreditu je 500 K\u010D").max(1e4, "Maxim\xE1ln\xED v\xFD\u0161e kreditu je 10 000 K\u010D")
});
var newCardSchema = z2.object({
  shipping: z2.enum(["cp", "op"], {
    message: "Zvolte zp\u016Fsob dopravy"
  }),
  quantity: z2.number({
    message: "Mno\u017Estv\xED mus\xED b\xFDt \u010D\xEDslo"
  }).int("Mno\u017Estv\xED mus\xED b\xFDt cel\xE9 \u010D\xEDslo").min(1, "Minim\xE1ln\xED mno\u017Estv\xED je 1 kus").max(20, "Najednou lze objednat nejv\xFD\u0161e 20 karet"),
  credit: z2.number({
    message: "Kredit mus\xED b\xFDt \u010D\xEDslo"
  }).min(500, "Minim\xE1ln\xED v\xFD\u0161e kreditu je 500 K\u010D").max(1e4, "Maxim\xE1ln\xED v\xFD\u0161e kreditu je 10 000 K\u010D"),
  isGift: z2.boolean().optional(),
  giftTo: z2.string().trim().max(60, "Jm\xE9no je p\u0159\xEDli\u0161 dlouh\xE9").optional(),
  giftFrom: z2.string().trim().max(60, "Jm\xE9no je p\u0159\xEDli\u0161 dlouh\xE9").optional(),
  giftMessage: z2.string().trim().max(240, "V\u011Bnov\xE1n\xED m\u016F\u017Ee m\xEDt nejv\xFD\u0161e 240 znak\u016F").optional()
}).refine((d2) => !d2.isGift || d2.giftTo && d2.giftTo.length >= 2, {
  message: "Napi\u0161te, komu kartu darujete",
  path: ["giftTo"]
});
var deliverySchema = z2.object({
  phone: phoneValidation,
  address: addressValidation,
  zipCode: zipCodeValidation,
  city: cityValidation,
  country: z2.string().trim().min(2, "Zem\u011B je povinn\xE1"),
  isCompany: z2.boolean(),
  companyName: z2.string().optional(),
  companyICO: z2.string().optional(),
  companyDIC: z2.string().optional(),
  companyAddress: z2.string().optional(),
  companyZipCode: z2.string().optional(),
  companyCity: z2.string().optional()
}).superRefine((data, ctx) => {
  if (data.isCompany) {
    const companyNameResult = z2.string().trim().min(2, "N\xE1zev firmy je povinn\xFD").safeParse(data.companyName);
    if (!companyNameResult.success) {
      ctx.addIssue({
        code: z2.ZodIssueCode.custom,
        path: ["companyName"],
        message: companyNameResult.error.issues[0].message
      });
    }
    const icoResult = icoValidation.safeParse(data.companyICO);
    if (!icoResult.success) {
      ctx.addIssue({
        code: z2.ZodIssueCode.custom,
        path: ["companyICO"],
        message: icoResult.error.issues[0].message
      });
    }
    if (data.companyDIC) {
      const dicResult = dicValidation.safeParse(data.companyDIC);
      if (!dicResult.success) {
        ctx.addIssue({
          code: z2.ZodIssueCode.custom,
          path: ["companyDIC"],
          message: dicResult.error.issues[0].message
        });
      }
    }
    const companyAddressResult = addressValidation.safeParse(
      data.companyAddress
    );
    if (!companyAddressResult.success) {
      ctx.addIssue({
        code: z2.ZodIssueCode.custom,
        path: ["companyAddress"],
        message: companyAddressResult.error.issues[0].message
      });
    }
    const companyCityResult = cityValidation.safeParse(data.companyCity);
    if (!companyCityResult.success) {
      ctx.addIssue({
        code: z2.ZodIssueCode.custom,
        path: ["companyCity"],
        message: companyCityResult.error.issues[0].message
      });
    }
    const companyZipResult = zipCodeValidation.safeParse(data.companyZipCode);
    if (!companyZipResult.success) {
      ctx.addIssue({
        code: z2.ZodIssueCode.custom,
        path: ["companyZipCode"],
        message: companyZipResult.error.issues[0].message
      });
    }
  }
});
var orderItemSchema = z2.object({
  id: z2.string(),
  temp_id: z2.string().optional(),
  name: z2.string(),
  credit: z2.number().positive(),
  delivery: z2.boolean(),
  cardNumber: z2.string().optional(),
  quantity: z2.number().int().positive(),
  price: z2.number().positive(),
  shipping: z2.string().optional(),
  gift: z2.object({
    to: z2.string().trim().min(2, "Napi\u0161te, komu kartu darujete").max(60),
    from: z2.string().trim().max(60).optional(),
    message: z2.string().trim().max(240).optional()
  }).optional()
});
var orderSchema = z2.object({
  id: z2.string().uuid().optional(),
  items: z2.array(orderItemSchema).min(1, "Ko\u0161\xEDk nesm\xED b\xFDt pr\xE1zdn\xFD"),
  price: z2.coerce.number().positive("Cena mus\xED b\xFDt kladn\xE1"),
  email: z2.string().email("Neplatn\xFD form\xE1t e-mailu"),
  phone: phoneValidation.optional().or(z2.literal("")),
  address: addressValidation.optional().or(z2.literal("")),
  zipCode: zipCodeValidation.optional().or(z2.literal("")),
  city: cityValidation.optional().or(z2.literal("")),
  country: z2.string().trim().min(2, "Zem\u011B je povinn\xE1").optional(),
  companyName: z2.string().trim().min(2).optional().or(z2.literal("")),
  companyICO: icoValidation.optional().or(z2.literal("")),
  companyDIC: dicValidation.optional().or(z2.literal("")),
  companyAddress: addressValidation.optional().or(z2.literal("")),
  companyZipCode: zipCodeValidation.optional().or(z2.literal("")),
  companyCity: cityValidation.optional().or(z2.literal("")),
  promoCode: z2.string().trim().max(40).optional().or(z2.literal(""))
});
var paymentSchema = z2.object({
  order: orderSchema,
  paymentMethod: z2.enum(["card", "transfer", "cod"]).optional()
});
var promoCodeSchema = z2.object({
  code: z2.string().trim().toUpperCase().regex(/^[A-Z0-9_-]{3,30}$/, "K\xF3d m\u016F\u017Ee obsahovat jen p\xEDsmena bez diakritiky, \u010D\xEDslice, - a _ (3\u201330 znak\u016F)"),
  type: z2.enum(["DISCOUNT_PERCENT", "BONUS_PERCENT"]),
  value: z2.number().int().min(1, "Hodnota mus\xED b\xFDt aspo\u0148 1 %").max(100, "Hodnota m\u016F\u017Ee b\xFDt nejv\xFD\u0161e 100 %"),
  appliesTo: z2.enum(["ALL", "NEW_CARD", "TOPUP"]).default("ALL"),
  minTotal: z2.number().int().min(0).nullable().optional(),
  maxUses: z2.number().int().min(1).nullable().optional(),
  onePerUser: z2.boolean().default(true),
  validFrom: z2.string().datetime().nullable().optional(),
  validTo: z2.string().datetime().nullable().optional(),
  isActive: z2.boolean().default(true),
  note: z2.string().trim().max(200).nullable().optional()
}).refine((d2) => d2.type !== "DISCOUNT_PERCENT" || d2.value <= 50, {
  message: "Sleva z ceny m\u016F\u017Ee b\xFDt nejv\xFD\u0161e 50 %",
  path: ["value"]
});

// src/middleware/validateRequest.ts
import { ZodError } from "zod";
var validateRequest = (schema) => {
  return async (req, res, next) => {
    try {
      const validatedData = await schema.parseAsync(req.body);
      req.body = validatedData;
      next();
    } catch (error) {
      if (error instanceof ZodError) {
        return res.status(400).json({
          success: false,
          message: "Chyba validace",
          errors: error.flatten().fieldErrors
        });
      }
      next(error);
    }
  };
};

// src/middleware/authMiddleware.ts
import jwt2 from "jsonwebtoken";
var userSelect = {
  id: true,
  firstName: true,
  lastName: true,
  email: true,
  role: true,
  cards: { orderBy: { assignedAt: "asc" } },
  discount: true,
  phone: true,
  address: true,
  city: true,
  country: true,
  zipCode: true,
  marketingConsent: true,
  companyName: true,
  companyAddress: true,
  companyCity: true,
  companyDIC: true,
  companyICO: true,
  companyZipCode: true,
  tokenVersion: true,
  deletedAt: true
};
var readToken = (req) => {
  if (req.headers.authorization?.startsWith("Bearer ")) return req.headers.authorization.split(" ")[1];
  return req.cookies?.jwt || void 0;
};
async function resolveUser(token) {
  const decoded = jwt2.verify(token, process.env.JWT_SECRET);
  const user = await prisma.user.findUnique({ where: { id: decoded.id }, select: userSelect });
  if (!user || user.deletedAt) return null;
  if ((decoded.v ?? 0) !== user.tokenVersion) return null;
  const { tokenVersion: _tv, deletedAt: _d, ...publicUser } = user;
  return publicUser;
}
var authMiddleware = async (req, res, next) => {
  const token = readToken(req);
  if (!token) return res.status(401).json({ error: "Nejste p\u0159ihl\xE1\u0161eni." });
  try {
    const user = await resolveUser(token);
    if (!user) return res.status(401).json({ error: "P\u0159ihl\xE1\u0161en\xED vypr\u0161elo. P\u0159ihlaste se pros\xEDm znovu." });
    req.user = user;
    next();
  } catch {
    return res.status(401).json({ error: "P\u0159ihl\xE1\u0161en\xED vypr\u0161elo. P\u0159ihlaste se pros\xEDm znovu." });
  }
};
var softAuth = async (req, _res, next) => {
  const token = readToken(req);
  if (!token) {
    req.user = null;
    return next();
  }
  try {
    req.user = await resolveUser(token) ?? null;
  } catch {
    req.user = null;
  }
  next();
};

// src/routes/authRoutes.ts
var router2 = express2.Router();
router2.post(
  "/register",
  registerLimiter,
  validateRequest(registerSchema),
  register
);
router2.post("/login", loginLimiter, validateRequest(loginSchema), login);
router2.post("/logout", logout);
router2.get("/me", softAuth, getMe);
router2.patch("/profile", authMiddleware, validateRequest(updateProfileSchema), updateProfile);
router2.post(
  "/email-verification",
  requestResetLimiter,
  validateRequest(forgetPasswordSchema),
  requestPasswordReset
);
router2.post(
  "/verify-reset-code",
  verifyCodeLimiter,
  validateRequest(resetPasswordSchema),
  verifyResetCode
);
router2.post(
  "/newPassword",
  newPasswordLimiter,
  validateRequest(newPasswordSchema),
  setNewPassword
);
router2.post("/change-password", newPasswordLimiter, authMiddleware, validateRequest(changePasswordSchema), changePassword);
router2.post("/cards/claim", codeGuessLimiter, authMiddleware, validateRequest(claimCardSchema), claimGiftCard);
router2.get("/cards/:number/voucher", authMiddleware, downloadGiftVoucher);
router2.get("/export", authMiddleware, exportMyData);
router2.post("/delete-account", newPasswordLimiter, authMiddleware, validateRequest(deleteAccountSchema), deleteAccount);
var authRoutes_default = router2;

// src/routes/paymentRoutes.ts
import express3 from "express";

// src/controllers/paymentController.ts
import Stripe from "stripe";

// src/services/promoService.ts
var PROMO_SCOPE_LABEL = {
  ALL: "na v\u0161echno",
  NEW_CARD: "jen na nov\xE9 karty",
  TOPUP: "jen na dobit\xED kreditu"
};
var normalizeCode = (code) => String(code ?? "").trim().toUpperCase().replace(/\s+/g, "");
var describePromo = (p) => p.type === "DISCOUNT_PERCENT" ? `Sleva ${p.value} %` : `Bonus +${p.value} % kreditu`;
var promoApplies = (p, delivery) => p.appliesTo === "ALL" || (p.appliesTo === "NEW_CARD" ? delivery : !delivery);
var PromoError = class extends Error {
};
async function usageCount(promoId, userId) {
  return prisma.order.count({
    where: { promoCodeId: promoId, status: { notIn: ["PENDING", "CANCELLED"] }, ...userId ? { userId } : {} }
  });
}
async function findUsablePromo(rawCode, userId, items) {
  const code = normalizeCode(rawCode);
  if (!code) throw new PromoError("Zadejte slevov\xFD k\xF3d.");
  const promo = await prisma.promoCode.findUnique({ where: { code } });
  const now = /* @__PURE__ */ new Date();
  if (!promo || !promo.isActive) throw new PromoError("Tento slevov\xFD k\xF3d neexistuje nebo u\u017E neplat\xED.");
  if (promo.validFrom && promo.validFrom > now) throw new PromoError("Tento slevov\xFD k\xF3d zat\xEDm neplat\xED.");
  if (promo.validTo && promo.validTo < now) throw new PromoError("Platnost tohoto slevov\xE9ho k\xF3du vypr\u0161ela.");
  if (!items.some((i) => promoApplies(promo, i.delivery))) {
    throw new PromoError(`K\xF3d plat\xED ${PROMO_SCOPE_LABEL[promo.appliesTo]}.`);
  }
  const total = items.reduce((s, i) => s + i.price * i.quantity, 0);
  if (promo.minTotal && total < promo.minTotal) {
    throw new PromoError(`K\xF3d plat\xED pro objedn\xE1vky od ${promo.minTotal.toLocaleString("cs-CZ")} K\u010D.`);
  }
  if (promo.maxUses && await usageCount(promo.id) >= promo.maxUses) {
    throw new PromoError("Tento slevov\xFD k\xF3d u\u017E byl vy\u010Derp\xE1n.");
  }
  if (promo.onePerUser && await usageCount(promo.id, userId) > 0) {
    throw new PromoError("Tento slevov\xFD k\xF3d jste u\u017E pou\u017Eili.");
  }
  return promo;
}
async function promoStats() {
  const rows = await prisma.order.groupBy({
    by: ["promoCodeId"],
    where: { promoCodeId: { not: null }, status: { notIn: ["PENDING", "CANCELLED"] } },
    _count: { _all: true },
    _sum: { promoDiscount: true, totalPrice: true }
  });
  return new Map(rows.map((r) => [r.promoCodeId, { uses: r._count._all, discount: r._sum.promoDiscount ?? 0, revenue: r._sum.totalPrice ?? 0 }]));
}

// src/controllers/paymentController.ts
var stripe = new Stripe(process.env.STRIPE_SECRET_KEY);
var MAX_CARDS_PER_ORDER = 20;
var fmt = (n) => n.toLocaleString("cs-CZ").replace(/ /g, " ");
function resolveItem(item, userDiscount) {
  const credit = Number(item.credit);
  let baseCredit = credit;
  if (!ALLOWED_CREDITS.includes(credit) && userDiscount > 0) {
    const derived = Math.round(credit / (1 + userDiscount / 100));
    if (ALLOWED_CREDITS.includes(derived)) baseCredit = derived;
  }
  if (!ALLOWED_CREDITS.includes(baseCredit)) return null;
  const delivery = !!item.delivery;
  const shipping = delivery ? item.shipping === "op" ? "op" : "cp" : null;
  const quantity = delivery ? Math.floor(Number(item.quantity) || 1) : 1;
  if (quantity < 1 || quantity > MAX_CARDS_PER_ORDER) return null;
  const cardNumber = delivery ? null : String(item.cardNumber ?? "").trim();
  if (!delivery && !cardNumber) return null;
  const price = baseCredit + (shipping ? SHIPPING_FEES[shipping] ?? 0 : 0);
  const safeCredit = Math.round(baseCredit * (1 + userDiscount / 100));
  const gift = delivery && item.gift && typeof item.gift === "object" ? item.gift : null;
  const giftTo = gift ? cleanText(gift.to, 60) : null;
  if (gift && (!giftTo || giftTo.length < 2)) return null;
  const giftFrom = gift ? cleanText(gift.from, 60) : null;
  const giftMessage = gift ? cleanText(gift.message, 240) : null;
  const name = delivery ? `${gift ? "D\xE1rkov\xE1 F.X. karta" : "F.X. karta"} s kreditem ${fmt(baseCredit)} K\u010D` : `Dobit\xED kreditu ${fmt(baseCredit)} K\u010D`;
  return { name, price, baseCredit, credit: safeCredit, quantity, delivery, shipping, cardNumber, giftTo, giftFrom, giftMessage };
}
function cleanText(value, max) {
  const text = String(value ?? "").replace(/[\u0000-\u0008\u000B-\u001F\u007F]/g, "").replace(/[ \t]+/g, " ").trim().slice(0, max);
  return text || null;
}
function applyPromo(items, promo, userDiscount) {
  let saved = 0;
  for (const i of items) {
    if (!promoApplies(promo, i.delivery)) continue;
    if (promo.type === "DISCOUNT_PERCENT") {
      const off = Math.round(i.baseCredit * promo.value / 100);
      i.price -= off;
      saved += off * i.quantity;
      i.name += ` \u2013 sleva ${promo.value} % (k\xF3d ${promo.code})`;
    } else {
      i.credit = Math.round(i.baseCredit * (1 + (userDiscount + promo.value) / 100));
      i.name += ` + bonus ${promo.value} % kreditu (k\xF3d ${promo.code})`;
    }
  }
  return saved;
}
async function buildCheckout(userId, userDiscount, rawItems, promoCode) {
  if (!Array.isArray(rawItems) || rawItems.length === 0) {
    return { ok: false, status: 400, body: { error: "Ko\u0161\xEDk je pr\xE1zdn\xFD." } };
  }
  const totalCards = rawItems.filter((i) => i.delivery).reduce((s, i) => s + (Number(i.quantity) || 1), 0);
  if (totalCards > MAX_CARDS_PER_ORDER) {
    return { ok: false, status: 400, body: { error: `Najednou lze objednat nejv\xFD\u0161e ${MAX_CARDS_PER_ORDER} karet. Pro v\u011Bt\u0161\xED po\u010Det n\xE1s pros\xEDm kontaktujte.` } };
  }
  const items = [];
  for (const raw of rawItems) {
    const resolved = resolveItem(raw, userDiscount);
    if (!resolved) {
      return { ok: false, status: 400, body: { error: "Ko\u0161\xEDk obsahuje neplatnou polo\u017Eku. Odstra\u0148te ji pros\xEDm a p\u0159idejte znovu." } };
    }
    items.push(resolved);
  }
  let promo = null;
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
var previewPromo = async (req, res) => {
  if (!req.user?.id) return res.status(401).json({ error: "Pro uplatn\u011Bn\xED k\xF3du se p\u0159ihlaste." });
  const result = await buildCheckout(req.user.id, req.user.discount ?? 0, req.body?.items, req.body?.code || " ");
  if (!result.ok) return res.status(result.status).json(result.body);
  const promo = result.promo;
  res.json({
    code: promo.code,
    label: describePromo(promo),
    type: promo.type,
    value: promo.value,
    appliesTo: promo.appliesTo,
    discount: result.promoDiscount,
    total: result.total,
    items: result.items.map((i) => ({ name: i.name, price: i.price, credit: i.credit, quantity: i.quantity }))
  });
};
var payment = async (req, res) => {
  const { order } = req.body;
  if (!req.user?.id || !req.user.email) {
    return res.status(401).json({ error: "Pro dokon\u010Den\xED objedn\xE1vky se p\u0159ihlaste." });
  }
  const userId = req.user.id;
  const userEmail = req.user.email;
  const userDiscount = req.user.discount ?? 0;
  const built = await buildCheckout(userId, userDiscount, order?.items, order?.promoCode);
  if (!built.ok) return res.status(built.status).json(built.body);
  const { items, promo, promoDiscount } = built;
  const topupNumbers = items.filter((i) => !i.delivery).map((i) => i.cardNumber);
  if (topupNumbers.length) {
    const cards = await prisma.card.findMany({ where: { number: { in: topupNumbers } } });
    for (const num2 of topupNumbers) {
      const card = cards.find((c) => c.number === num2);
      if (!card || card.userId !== userId) {
        return res.status(400).json({ error: `Kartu \u010D. ${num2} nelze dob\xEDt \u2013 nepat\u0159\xED k Va\u0161emu \xFA\u010Dtu.` });
      }
      if (card.status !== "ASSIGNED") {
        return res.status(400).json({ error: `Karta \u010D. ${num2} je zablokovan\xE1. P\u0159ed dobit\xEDm ji pros\xEDm odblokujte.` });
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
        error: availableCards === 0 ? "Karty moment\xE1ln\u011B nejsou skladem." : `Skladem ${availableCards === 1 ? "zb\xFDv\xE1 pouze 1 karta" : availableCards < 5 ? `zb\xFDvaj\xED pouze ${availableCards} karty` : `zb\xFDv\xE1 pouze ${availableCards} karet`}.`,
        availableCards,
        outOfStock: true
      });
    }
  }
  try {
    await prisma.user.update({
      where: { id: userId },
      data: {
        phone: order.phone || void 0,
        address: order.address || void 0,
        city: order.city || void 0,
        zipCode: order.zipCode || void 0,
        country: order.country || void 0,
        companyName: order.companyName || void 0,
        companyICO: order.companyICO || void 0,
        companyDIC: order.companyDIC || void 0,
        companyAddress: order.companyAddress || void 0,
        companyCity: order.companyCity || void 0,
        companyZipCode: order.companyZipCode || void 0
      }
    });
    const session = await stripe.checkout.sessions.create({
      customer_email: userEmail,
      locale: "cs",
      line_items: items.map((i) => ({
        price_data: {
          currency: "czk",
          unit_amount: Math.round(i.price * 100),
          product_data: {
            name: i.name,
            description: i.delivery ? `Kredit ${fmt(i.credit)} K\u010D na kartu \xB7 ${i.shipping === "op" ? "osobn\xED p\u0159evzet\xED" : "\u010Cesk\xE1 po\u0161ta"}${i.giftTo ? ` \xB7 d\xE1rek pro ${i.giftTo}` : ""}` : `Karta \u010D. ${i.cardNumber} \xB7 p\u0159ip\xED\u0161eme ${fmt(i.credit)} K\u010D`
          }
        },
        quantity: i.quantity
      })),
      mode: "payment",
      expires_at: Math.floor(Date.now() / 1e3) + 60 * 60,
      metadata: { userId: String(userId) },
      success_url: `${APP_URL}/payment/success?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${APP_URL}/payment/cancel`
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
            giftMessage: i.giftMessage
          }))
        })
      }
    });
    logger.info({ sessionId: session.id, total: serverTotal, userId }, "Stripe session zah\xE1jena, \u010Dek\xE1 na platbu");
    res.json({ url: session.url });
  } catch (error) {
    logger.error({ error: error?.message, userId }, "Chyba p\u0159i inicializaci platby");
    res.status(500).json({ error: "Platbu se nepoda\u0159ilo zah\xE1jit. Zkuste to pros\xEDm znovu." });
  }
};
var getOrderBySession = async (req, res) => {
  const sessionId = req.params.sessionId;
  const userId = req.user?.id;
  try {
    const order = await prisma.order.findUnique({
      where: { stripeId: sessionId },
      select: { orderFullNumber: true, orderIdentifier: true, totalPrice: true, userId: true }
    });
    if (!order || order.userId !== userId) {
      return res.status(404).json({ error: "Objedn\xE1vka nenalezena" });
    }
    return res.json({
      orderFullNumber: order.orderFullNumber,
      orderIdentifier: order.orderIdentifier,
      totalPrice: order.totalPrice
    });
  } catch (error) {
    logger.error({ error, sessionId }, "Chyba p\u0159i na\u010D\xEDt\xE1n\xED objedn\xE1vky");
    return res.status(500).json({ error: "Chyba serveru" });
  }
};

// src/routes/paymentRoutes.ts
var router3 = express3.Router();
router3.post(
  "/create-checkout-session",
  orderLimiter,
  authMiddleware,
  validateRequest(paymentSchema),
  payment
);
router3.post("/promo", codeGuessLimiter, authMiddleware, previewPromo);
router3.get("/order-by-session/:sessionId", authMiddleware, getOrderBySession);
var paymentRoutes_default = router3;

// src/routes/webhookRoutes.ts
import express4 from "express";

// src/controllers/webhookController.ts
import Stripe2 from "stripe";
var stripe2 = new Stripe2(process.env.STRIPE_SECRET_KEY);
var handleStripeWebhook = async (req, res) => {
  const sig = req.headers["stripe-signature"];
  let event;
  try {
    event = stripe2.webhooks.constructEvent(req.body, sig, process.env.STRIPE_WEBHOOK_SECRET);
  } catch (err) {
    logger.warn({ err: err.message }, "Stripe webhook \u2013 neplatn\xFD podpis");
    return res.status(400).send(`Webhook Error: ${err.message}`);
  }
  if (event.type === "checkout.session.expired") {
    const session2 = event.data.object;
    await prisma.pendingCheckout.deleteMany({ where: { id: session2.id } }).catch(() => void 0);
    return res.json({ received: true });
  }
  if (event.type !== "checkout.session.completed") {
    return res.json({ received: true });
  }
  const session = event.data.object;
  if (session.payment_status !== "paid") {
    logger.warn({ sessionId: session.id, status: session.payment_status }, "Webhook: session dokon\u010Dena, ale nezaplacena");
    return res.json({ received: true });
  }
  const metaUserId = session.metadata?.userId;
  if (!metaUserId) {
    logger.error({ sessionId: session.id }, "Webhook: chyb\xED userId v metadata");
    return res.status(400).send("Missing metadata");
  }
  let orderId;
  try {
    const existing = await prisma.order.findUnique({ where: { stripeId: session.id }, select: { id: true } });
    if (existing) {
      logger.info({ sessionId: session.id }, "Webhook: objedn\xE1vka ji\u017E zpracov\xE1na (duplik\xE1t)");
      return res.status(200).json({ message: "Already processed" });
    }
    const checkout = await prisma.pendingCheckout.findUnique({ where: { id: session.id } });
    if (!checkout) {
      logger.error({ sessionId: session.id }, "Webhook: PendingCheckout nenalezena");
      return res.status(200).json({ message: "Checkout not found" });
    }
    if (checkout.userId !== metaUserId) {
      logger.error({ sessionId: session.id, metaUserId, checkoutUserId: checkout.userId }, "Webhook: userId neodpov\xEDd\xE1 checkoutu");
      return res.status(400).send("User mismatch");
    }
    const data = JSON.parse(checkout.data);
    const user = await prisma.user.findUnique({ where: { id: checkout.userId } });
    if (!user) {
      logger.error({ sessionId: session.id }, "Webhook: u\u017Eivatel neexistuje");
      return res.status(200).json({ message: "User not found" });
    }
    const paymentIntent = typeof session.payment_intent === "string" ? session.payment_intent : session.payment_intent?.id ?? null;
    const hasDelivery = data.items.some((i) => i.delivery);
    const promoCodeId = data.promoCodeId ? (await prisma.promoCode.findUnique({ where: { id: data.promoCodeId }, select: { id: true } }))?.id ?? null : null;
    const order = await prisma.$transaction(async (tx) => {
      const yearShort = (/* @__PURE__ */ new Date()).getFullYear().toString().slice(-2);
      const fullYear = (/* @__PURE__ */ new Date()).getFullYear();
      const lastOrder = await tx.order.findFirst({
        where: { orderFullNumber: { startsWith: `${yearShort}FVE` } },
        orderBy: { orderNumberCount: "desc" },
        select: { orderNumberCount: true }
      });
      const nextNumber = (lastOrder?.orderNumberCount ?? 0) + 1;
      const padded = nextNumber.toString().padStart(4, "0");
      const created = await tx.order.create({
        data: {
          userId: checkout.userId,
          totalPrice: data.totalPrice,
          orderIdentifier: Number(`${fullYear}${padded}`),
          orderNumberCount: nextNumber,
          orderFullNumber: `${yearShort}FVE${padded}`,
          stripeId: session.id,
          stripePaymentIntent: paymentIntent,
          status: "PAID",
          customerFirstName: user.firstName,
          customerLastName: user.lastName,
          customerEmail: user.email,
          shippingStatus: hasDelivery ? "PENDING" : "NOT_REQUIRED",
          promoCodeId,
          promoCodeText: data.promoCodeText ?? null,
          promoDiscount: Number(data.promoDiscount) || 0,
          address: data.address,
          city: data.city,
          zipCode: data.zipCode,
          country: data.country,
          phone: data.phone,
          companyName: data.companyName,
          companyAddress: data.companyAddress,
          companyCity: data.companyCity,
          companyDIC: data.companyDIC,
          companyICO: data.companyICO,
          companyZipCode: data.companyZipCode,
          items: {
            create: data.items.map((item) => ({
              productId: null,
              name: item.name,
              price: item.price,
              credit: item.credit,
              quantity: item.quantity,
              delivery: item.delivery,
              cardNumber: item.cardNumber || null,
              shipping: item.shipping || null,
              giftTo: item.giftTo || null,
              giftFrom: item.giftFrom || null,
              giftMessage: item.giftMessage || null
            }))
          }
        }
      });
      await tx.pendingCheckout.delete({ where: { id: session.id } });
      return created;
    });
    orderId = order.id;
    logger.info({ orderId, userId: order.userId }, "Objedn\xE1vka vytvo\u0159ena (PAID)");
  } catch (err) {
    logger.error({ sessionId: session.id, err: err?.message }, "Kritick\xE1 chyba p\u0159i vytv\xE1\u0159en\xED objedn\xE1vky z webhooku");
    return res.status(500).send("Internal Server Error");
  }
  res.status(200).json({ received: true });
  let failures = [];
  try {
    failures = (await fulfillOrder(orderId)).failures;
  } catch (err) {
    logger.error({ orderId, err: err?.message }, "Vy\u0159\xEDzen\xED objedn\xE1vky selhalo");
    failures = [{ itemId: "-", itemName: "Cel\xE1 objedn\xE1vka", error: err?.message ?? "Nezn\xE1m\xE1 chyba" }];
  }
  try {
    const order = await loadOrder(orderId);
    if (!order) return;
    const invoice = await ensureInvoice(order);
    const vouchers = await giftVoucherAttachment(order).catch((err) => {
      logger.error({ orderId, err: err?.message }, "D\xE1rkov\xFD poukaz se nepoda\u0159ilo vytvo\u0159it");
      return null;
    });
    const results = await Promise.allSettled([
      sendOrderConfirmation(order, invoice, failures, vouchers),
      sendNewOrderNotification(order, invoice, failures)
    ]);
    results.forEach((r, i) => {
      if (r.status === "rejected") logger.error({ orderId, emailIndex: i, error: String(r.reason) }, "Potvrzovac\xED e-mail se nepoda\u0159ilo odeslat");
    });
    if (order.items.some((i) => i.delivery)) {
      const stock = await isStockLow();
      if (stock.low) await sendLowStockAlert(stock.remaining);
    }
    logger.info({ orderId, failures: failures.length }, "Webhook zpracov\xE1n");
  } catch (err) {
    logger.error({ orderId, err: err?.message }, "Chyba p\u0159i vystaven\xED faktury nebo odesl\xE1n\xED e-mail\u016F");
  }
};

// src/routes/webhookRoutes.ts
var router4 = express4.Router();
router4.post(
  "/webhook",
  express4.raw({ type: "application/json" }),
  handleStripeWebhook
);
var webhookRoutes_default = router4;

// src/routes/nayaxRoutes.ts
import express5 from "express";

// src/controllers/nayaxController.ts
var refreshCards = async (req, res) => {
  const userId = req.user?.id;
  if (!userId) return res.status(401).json({ error: "Nejste p\u0159ihl\xE1\u0161eni." });
  const cards = await prisma.card.findMany({ where: { userId }, orderBy: { assignedAt: "asc" } });
  await Promise.all(
    cards.map(async (card) => {
      if (!card.identifier) return;
      try {
        const balance = await getCardBalance(card.identifier);
        if (balance !== null && balance !== card.credit) {
          await prisma.card.update({ where: { id: card.id }, data: { credit: balance } });
          card.credit = balance;
        }
      } catch (error) {
        logger.warn({ userId, card: card.number, error: error?.message }, "Nayax: z\u016Fstatek karty se nepoda\u0159ilo na\u010D\xEDst");
      }
    })
  );
  return res.json({ cards });
};
var toggleCardStatus = async (req, res) => {
  try {
    const cardNumber = String(req.params.cardNumber);
    const userId = req.user?.id;
    if (!/^\d{1,20}$/.test(cardNumber)) {
      return res.status(400).json({ error: "Neplatn\xE9 \u010D\xEDslo karty." });
    }
    const card = await prisma.card.findUnique({ where: { number: cardNumber } });
    if (!card || !userId || card.userId !== userId) {
      return res.status(404).json({ error: "Karta nenalezena." });
    }
    if (card.status !== "ASSIGNED" && card.status !== "BLOCKED") {
      return res.status(400).json({ error: "Stav t\xE9to karty nelze zm\u011Bnit. Kontaktujte n\xE1s pros\xEDm." });
    }
    const activate = card.status === "BLOCKED";
    await setCardStatusInNayax(card.identifier, activate);
    const updated = await prisma.card.update({
      where: { number: cardNumber },
      data: { status: activate ? "ASSIGNED" : "BLOCKED" }
    });
    logger.info({ cardNumber, newStatus: updated.status }, "Stav karty zm\u011Bn\u011Bn z\xE1kazn\xEDkem");
    res.json({ message: activate ? "Karta byla odblokov\xE1na." : "Karta byla zablokov\xE1na.", newStatus: updated.status });
  } catch (error) {
    logger.error({ error: error?.message }, "Chyba p\u0159i zm\u011Bn\u011B stavu karty");
    res.status(500).json({ error: "Stav karty se nepoda\u0159ilo zm\u011Bnit. Zkuste to pros\xEDm znovu." });
  }
};

// src/routes/nayaxRoutes.ts
var router5 = express5.Router();
router5.get("/refreshCards", authMiddleware, refreshCards);
router5.post("/toggleCardStatus/:cardNumber", authMiddleware, toggleCardStatus);
var nayaxRoutes_default = router5;

// src/routes/waitlistRoutes.ts
import express6 from "express";

// src/controllers/waitlistController.ts
var joinWaitlist = async (req, res) => {
  if (!req.user?.email) return res.status(401).json({ error: "Nejste p\u0159ihl\xE1\u0161eni." });
  const { email, firstName, lastName, id: userId } = req.user;
  try {
    const existing = await prisma.cardWaitlist.findUnique({ where: { email } });
    if (existing) {
      return res.status(200).json({ message: "V po\u0159adn\xEDku u\u017E jste. Jakmile budou karty skladem, nap\xED\u0161eme V\xE1m.", alreadyJoined: true });
    }
    await prisma.cardWaitlist.create({ data: { email, firstName, lastName, userId } });
    logger.info({ email }, "U\u017Eivatel p\u0159id\xE1n do po\u0159adn\xEDku na karty");
    return res.status(201).json({ message: "Zapsali jsme V\xE1s do po\u0159adn\xEDku. Jakmile budou karty skladem, nap\xED\u0161eme V\xE1m." });
  } catch (error) {
    logger.error({ error, email }, "Chyba p\u0159i p\u0159id\xE1v\xE1n\xED do po\u0159adn\xEDku");
    return res.status(500).json({ error: "Do po\u0159adn\xEDku se nepoda\u0159ilo zapsat. Zkuste to pros\xEDm znovu." });
  }
};
var listWaitlist = async (_req, res) => {
  const entries = await prisma.cardWaitlist.findMany({ orderBy: { createdAt: "asc" } });
  res.json({ entries });
};
var notifyWaitlist = async (req, res) => {
  try {
    const waitlist = await prisma.cardWaitlist.findMany();
    if (waitlist.length === 0) return res.status(200).json({ message: "Po\u0159adn\xEDk je pr\xE1zdn\xFD.", sent: 0, errors: [] });
    let sent = 0;
    const errors = [];
    const sentIds = [];
    for (const entry of waitlist) {
      try {
        await sendWaitlistAvailableEmail(entry);
        sent++;
        sentIds.push(entry.id);
      } catch (err) {
        logger.error({ err: err?.message, email: entry.email }, "E-mail z po\u0159adn\xEDku se nepoda\u0159ilo odeslat");
        errors.push(entry.email);
      }
    }
    await prisma.cardWaitlist.deleteMany({ where: { id: { in: sentIds } } });
    await logAudit(req, "waitlist.notify", "waitlist", null, { sent, failed: errors.length });
    return res.status(200).json({
      message: errors.length ? `Odesl\xE1no ${sent} e-mail\u016F, ${errors.length} se nepoda\u0159ilo odeslat.` : `Odesl\xE1no ${sent} e-mail\u016F.`,
      sent,
      errors
    });
  } catch (error) {
    logger.error({ error }, "Chyba p\u0159i rozes\xEDl\xE1n\xED po\u0159adn\xEDku");
    return res.status(500).json({ error: "Chyba serveru" });
  }
};
var removeWaitlistEntry = async (req, res) => {
  await prisma.cardWaitlist.deleteMany({ where: { id: String(req.params.id) } });
  await logAudit(req, "waitlist.remove", "waitlist", String(req.params.id));
  res.json({ success: true });
};

// src/routes/waitlistRoutes.ts
var router6 = express6.Router();
router6.post("/join", authMiddleware, joinWaitlist);
var waitlistRoutes_default = router6;

// src/routes/adminRoutes.ts
import express7 from "express";

// src/middleware/adminMiddleware.ts
var adminMiddleware = (req, res, next) => {
  if (!req.user || req.user.role !== "ADMIN") {
    return res.status(403).json({ error: "P\u0159\xEDstup odep\u0159en" });
  }
  next();
};

// src/controllers/adminController.ts
import multer from "multer";
var MAX_UPLOAD_BYTES = 15 * 1024 * 1024;
var MAX_UPLOAD_COUNT = 10;
var uploadMiddleware = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_UPLOAD_BYTES, files: MAX_UPLOAD_COUNT },
  fileFilter: (_req, file, cb) => {
    if (file.mimetype.startsWith("image/")) cb(null, true);
    else cb(new Error("Pouze obr\xE1zky"));
  }
}).array("images", MAX_UPLOAD_COUNT);
var uploadImages = (req, res) => {
  uploadMiddleware(req, res, async (err) => {
    if (err) return res.status(400).json({ error: err.message });
    const files = req.files ?? [];
    if (files.length === 0) return res.json({ urls: [] });
    try {
      const urls = [];
      for (const file of files) {
        const filename = await processImageToWebp(file.buffer);
        urls.push(filename);
      }
      return res.json({ urls });
    } catch (error) {
      logger.error({ error }, "uploadImages: konverze do WebP selhala");
      return res.status(400).json({ error: "Obr\xE1zek nelze zpracovat" });
    }
  });
};
function sanitizeImageList(input) {
  if (!Array.isArray(input)) return [];
  return input.filter((s) => typeof s === "string" && s.length > 0 && s.length < 512);
}
var LEGACY_NEWS = [
  {
    title: "Slavnostn\xED otev\u0159en\xED myc\xEDho centra v sobotu 18.4.2026 od 10 hodin",
    text: "P\u0159ije\u010Fte se k n\xE1m pod\xEDvat, klob\xE1sy z grilu a n\xE1poje zdarma pro v\u0161echny z\xE1kazn\xEDky do vy\u010Derp\xE1n\xED z\xE1sob. R\xE1di se s v\xE1mi setk\xE1me osobn\u011B. T\u011B\u0161\xEDme se na v\xE1s!",
    images: ["/images/IMG_3217.jpg", "/images/IMG_3167.jpg", "/images/IMG_3250.jpg", "/images/IMG_3184.jpg", "/images/IMG_3174.jpg"]
  },
  {
    title: "Online n\xE1kup a dobit\xED fx karet",
    text: "Ji\u017E brzy pro v\xE1s spust\xEDme mo\u017Enost nakoupit si online zv\xFDhodn\u011Bn\xE9 v\u011Brnostn\xED fx karty.",
    images: ["/images/IMG_3217.jpg", "/images/IMG_3167.jpg", "/images/IMG_3250.jpg", "/images/IMG_3184.jpg", "/images/IMG_3174.jpg"]
  },
  {
    title: "M\xE1me otev\u0159eno!",
    text: "Po t\xFDdnu zku\u0161ebn\xEDho provozu m\xE1me otev\u0159eno pro v\u0161echny z\xE1kazn\xEDky nonstop. M\u016F\u017Eete u n\xE1s platit v hotovosti i platebn\xED kartou. Myc\xED centrum je vybaveno m\u011Bni\u010Dkou pen\u011Bz. K dispozici je v\xFDkonn\xFD vysava\u010D a mo\u017Enost dopln\u011Bn\xED nemrznouc\xED sm\u011Bsi do ost\u0159ikova\u010D\u016F ( -20 \xB0C).",
    images: ["/images/IMG_3217.jpg", "/images/IMG_3167.jpg", "/images/IMG_3250.jpg", "/images/IMG_3184.jpg", "/images/IMG_3174.jpg"]
  },
  {
    title: "Otev\u0159en\xED se bl\xED\u017E\xED",
    text: "U\u017E fini\u0161ujeme, lad\xEDme posledn\xED detaily a testujeme kvalitu myt\xED pro 100% spokojenost na\u0161ich budouc\xEDch z\xE1kazn\xEDk\u016F. P\u0159edb\u011B\u017En\xFD term\xEDn otev\u0159en\xED myc\xEDho centra je 17.12.2025.",
    images: ["/images/Image-10.jpg", "/images/Image-12.jpg", "/images/Image-16.jpg", "/images/Image-13.jpg", "/images/Image-15.jpg"]
  },
  {
    title: "Pr\xE1ce fini\u0161uj\xED. Pl\xE1n dokon\u010Den\xED: prosinec 2025",
    text: "V\u0161e b\u011B\u017E\xED dle pl\xE1nu a v prosinci 2025 bychom m\u011Bli m\xEDt kompletn\u011B hotovo. \u010Cek\xE1 n\xE1s dod\xE1vka samotn\xE9 konstrukce myc\xEDho centra a jej\xED napojen\xED na s\xEDt\u011B. Finalizujeme tak\xE9 \xFApravy okol\xED, kter\xE9 bychom V\xE1m r\xE1di zp\u0159\xEDjemnili. O term\xEDnu otev\u0159en\xED V\xE1s budeme brzy informovat.",
    images: ["/images/IMG_2523.jpg", "/images/image_3.jpg", "/images/image_1.jpg", "/images/image_2.jpg", "/images/image_5.jpg"]
  },
  {
    title: "Zah\xE1jen\xED v\xFDstavby myc\xEDho centra",
    text: "Projekt v\xFDstavby myc\xEDho centra v Horn\xED B\u0159\xEDze za\u010Dal v pr\u016Fb\u011Bhu roku 2024, kdy jsme se intenzivn\u011B v\u011Bnovali v\xFDb\u011Bru kvalitn\xEDho a spolehliv\xE9ho partnera pro realizaci v\xFDstavby. T\xEDmto partnerem se pro n\xE1s stala spole\u010Dnost MY WASH Technology s.r.o. Stavebn\xED pr\xE1ce p\u0159\xEDmo na m\xEDst\u011B za\u010Daly v l\xE9t\u011B 2025 a ji\u017E koncem srpna se poda\u0159ilo dokon\u010Dit a kompletn\u011B p\u0159ipravit z\xE1klady. U\u017E to pro V\xE1s chyst\xE1me!",
    images: ["/images/car-news-image-2.jpg", "/images/car-news-image-1.jpg"]
  }
];
var seedLegacyNews = async (req, res) => {
  try {
    const creatorId = req.user?.id;
    if (!creatorId) return res.status(401).json({ error: "Unauthorized" });
    const legacyTitles = new Set(LEGACY_NEWS.map((n) => n.title));
    const existing = await prisma.news.findMany({
      select: { id: true, title: true, images: true }
    });
    if (existing.length > 0) {
      let fixed = 0;
      for (const item of existing) {
        if (!legacyTitles.has(item.title)) continue;
        const hasWrongPaths = item.images.some((img) => !img.startsWith("/") && !img.startsWith("http"));
        if (hasWrongPaths) {
          const fixedImages = item.images.map(
            (img) => !img.startsWith("/") && !img.startsWith("http") ? `/images/${img}` : img
          );
          await prisma.news.update({
            where: { id: item.id },
            data: { images: fixedImages }
          });
          fixed++;
        }
      }
      return res.json({ skipped: true, message: "DB ji\u017E obsahuje novinky", fixed });
    }
    for (const item of LEGACY_NEWS) {
      await prisma.news.create({
        data: {
          title: item.title,
          text: item.text,
          images: item.images,
          creatorId
        }
      });
    }
    return res.json({ imported: LEGACY_NEWS.length });
  } catch (error) {
    logger.error({ error }, "seedLegacyNews error");
    return res.status(500).json({ error: "Chyba serveru" });
  }
};
function parsePublishing(body) {
  const isDraft = body?.isDraft === true;
  const publishAt = body?.publishAt ? new Date(body.publishAt) : null;
  if (publishAt && isNaN(+publishAt)) throw new Error("Neplatn\xE9 datum zve\u0159ejn\u011Bn\xED");
  return { isDraft, publishAt };
}
var getNews = async (req, res) => {
  try {
    const news = await prisma.news.findMany({
      orderBy: { createdAt: "desc" },
      select: { id: true, title: true, text: true, images: true, createdAt: true, isDraft: true, publishAt: true }
    });
    const mapped = news.map((n) => ({
      id: n.id,
      title: n.title,
      text: n.text,
      image: n.images,
      createdAt: n.createdAt,
      isDraft: n.isDraft,
      publishAt: n.publishAt
    }));
    return res.json(mapped);
  } catch (error) {
    logger.error({ error }, "getNews error");
    return res.status(500).json({ error: "Chyba serveru" });
  }
};
var createNews = async (req, res) => {
  try {
    const { title, text, images } = req.body;
    const titleStr = typeof title === "string" ? title.trim() : "";
    const textStr = typeof text === "string" ? text.trim() : "";
    if (!titleStr || !textStr) {
      return res.status(400).json({ error: "N\xE1zev a text jsou povinn\xE9" });
    }
    const creatorId = req.user?.id;
    if (!creatorId) return res.status(401).json({ error: "Unauthorized" });
    const cleanImages = sanitizeImageList(images);
    const publishing = parsePublishing(req.body);
    const news = await prisma.news.create({
      data: {
        title: titleStr,
        text: textStr,
        images: cleanImages,
        creatorId,
        ...publishing,
        ...publishing.publishAt ? { createdAt: publishing.publishAt } : {}
      }
    });
    await logAudit(req, "news.create", "news", news.id, { title: titleStr, ...publishing });
    return res.json({ success: true, id: news.id });
  } catch (error) {
    logger.error({ error }, "createNews error");
    if (error?.message?.startsWith("Neplatn\xE9")) return res.status(400).json({ error: error.message });
    return res.status(500).json({ error: "Chyba serveru" });
  }
};
var updateNews = async (req, res) => {
  try {
    const { id } = req.params;
    const { title, text, images } = req.body;
    const titleStr = typeof title === "string" ? title.trim() : "";
    const textStr = typeof text === "string" ? text.trim() : "";
    if (!titleStr || !textStr) {
      return res.status(400).json({ error: "N\xE1zev a text jsou povinn\xE9" });
    }
    const existing = await prisma.news.findUnique({
      where: { id: String(id) },
      select: { images: true }
    });
    if (!existing) return res.status(404).json({ error: "Novinka nenalezena" });
    const nextImages = sanitizeImageList(images);
    const removed = diffRemovedImages(existing.images, nextImages);
    const publishing = parsePublishing(req.body);
    await prisma.news.update({
      where: { id: String(id) },
      data: {
        title: titleStr,
        text: textStr,
        images: nextImages,
        ...publishing,
        ...publishing.publishAt ? { createdAt: publishing.publishAt } : {}
      }
    });
    await logAudit(req, "news.update", "news", String(id), { title: titleStr, ...publishing });
    if (removed.length > 0) {
      deleteUploadedImages(removed).catch(
        (err) => logger.warn({ err, removed }, "updateNews: \xFAklid star\xFDch soubor\u016F selhal")
      );
    }
    return res.json({ success: true });
  } catch (error) {
    logger.error({ error }, "updateNews error");
    return res.status(500).json({ error: "Chyba serveru" });
  }
};
var deleteNews = async (req, res) => {
  try {
    const { id } = req.params;
    const existing = await prisma.news.findUnique({
      where: { id: String(id) },
      select: { images: true }
    });
    if (!existing) return res.status(404).json({ error: "Novinka nenalezena" });
    const images = existing.images;
    await prisma.news.delete({ where: { id: String(id) } });
    await logAudit(req, "news.delete", "news", String(id));
    if (images.length > 0) {
      deleteUploadedImages(images).catch(
        (err) => logger.warn({ err, images }, "deleteNews: \xFAklid soubor\u016F selhal")
      );
    }
    return res.json({ success: true });
  } catch (error) {
    logger.error({ error }, "deleteNews error");
    return res.status(500).json({ error: "Chyba serveru" });
  }
};

// src/controllers/admin/ordersController.ts
import Stripe3 from "stripe";
var stripe3 = new Stripe3(process.env.STRIPE_SECRET_KEY);
var PAGE_SIZE = 25;
var customerName = (o) => `${o.customerFirstName ?? o.user?.firstName ?? ""} ${o.customerLastName ?? o.user?.lastName ?? ""}`.trim();
var listOrders = async (req, res) => {
  const q = String(req.query.q ?? "").trim();
  const status = String(req.query.status ?? "");
  const shipping = String(req.query.shipping ?? "");
  const problems = req.query.problems === "1";
  const from = req.query.from ? new Date(String(req.query.from)) : null;
  const to = req.query.to ? new Date(String(req.query.to)) : null;
  const page = Math.max(1, Number(req.query.page) || 1);
  const where = { status: { not: "PENDING" } };
  const and = [];
  if (q) {
    const num2 = Number(q.replace(/\s/g, ""));
    and.push({
      OR: [
        { orderFullNumber: { contains: q, mode: "insensitive" } },
        ...Number.isFinite(num2) && num2 > 0 ? [{ orderIdentifier: num2 }] : [],
        { customerEmail: { contains: q, mode: "insensitive" } },
        { customerLastName: { contains: q, mode: "insensitive" } },
        { customerFirstName: { contains: q, mode: "insensitive" } },
        { companyName: { contains: q, mode: "insensitive" } },
        { items: { some: { OR: [{ cardNumber: q }, { assignedCards: { has: q } }] } } }
      ]
    });
  }
  if (status) and.push({ status });
  if (shipping) and.push({ shippingStatus: shipping });
  if (problems) and.push({ items: { some: { fulfillment: { not: "DONE" } } } });
  if (from && !isNaN(+from)) and.push({ createdAt: { gte: from } });
  if (to && !isNaN(+to)) and.push({ createdAt: { lte: new Date(+to + 24 * 3600 * 1e3 - 1) } });
  if (and.length) where.AND = and;
  const [total, rows, problemCount, toShipCount] = await Promise.all([
    prisma.order.count({ where }),
    prisma.order.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      select: {
        id: true,
        orderIdentifier: true,
        orderFullNumber: true,
        createdAt: true,
        totalPrice: true,
        refundedAmount: true,
        status: true,
        shippingStatus: true,
        customerFirstName: true,
        customerLastName: true,
        customerEmail: true,
        companyName: true,
        user: { select: { firstName: true, lastName: true, email: true } },
        items: { select: { name: true, quantity: true, delivery: true, shipping: true, fulfillment: true } }
      }
    }),
    prisma.order.count({ where: { status: { not: "PENDING" }, items: { some: { fulfillment: { not: "DONE" } } } } }),
    prisma.order.count({ where: { status: "PAID", shippingStatus: "PENDING" } })
  ]);
  res.json({
    page,
    pageSize: PAGE_SIZE,
    total,
    counts: { problems: problemCount, toShip: toShipCount },
    orders: rows.map((o) => ({
      id: o.id,
      orderIdentifier: o.orderIdentifier,
      orderFullNumber: o.orderFullNumber,
      createdAt: o.createdAt,
      totalPrice: o.totalPrice,
      refundedAmount: o.refundedAmount,
      status: o.status,
      shippingStatus: o.shippingStatus,
      customerName: customerName(o),
      customerEmail: o.customerEmail ?? o.user.email,
      companyName: o.companyName,
      summary: o.items.map((i) => `${i.quantity > 1 ? `${i.quantity}\xD7 ` : ""}${i.name}`).join(", "),
      pickup: o.items.some((i) => i.delivery && i.shipping === "op"),
      hasProblem: o.items.some((i) => i.fulfillment !== "DONE")
    }))
  });
};
var getOrder = async (req, res) => {
  const order = await prisma.order.findUnique({
    where: { id: String(req.params.id) },
    include: {
      items: true,
      user: { select: { id: true, firstName: true, lastName: true, email: true, phone: true, discount: true, deletedAt: true } },
      creditNotes: { select: { id: true, number: true, amount: true, reason: true, createdAt: true } }
    }
  });
  if (!order || order.status === "PENDING") return res.status(404).json({ error: "Objedn\xE1vka nenalezena" });
  const { invoicePdf, ...rest } = order;
  res.json({ order: { ...rest, hasInvoice: !!invoicePdf, customerName: customerName(order), customerEmail: order.customerEmail ?? order.user.email } });
};
var downloadInvoice = async (req, res) => {
  const order = await loadOrder(String(req.params.id));
  if (!order || order.status === "PENDING") return res.status(404).json({ error: "Objedn\xE1vka nenalezena" });
  try {
    const pdf = await ensureInvoice(order);
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `inline; filename="faktura-${order.orderFullNumber}.pdf"`);
    res.send(pdf);
  } catch (err) {
    logger.error({ err: err?.message }, "Fakturu se nepoda\u0159ilo vygenerovat");
    res.status(500).json({ error: "Fakturu se nepoda\u0159ilo vygenerovat" });
  }
};
var resendInvoice = async (req, res) => {
  const order = await loadOrder(String(req.params.id));
  if (!order || order.status === "PENDING") return res.status(404).json({ error: "Objedn\xE1vka nenalezena" });
  try {
    const pdf = await ensureInvoice(order);
    await sendInvoiceCopyEmail(order, pdf);
    await logAudit(req, "order.invoice_resent", "order", order.id, { orderIdentifier: order.orderIdentifier });
    res.json({ success: true, message: `Faktura odesl\xE1na na ${order.customerEmail ?? order.user.email}` });
  } catch (err) {
    res.status(500).json({ error: err?.message ?? "Fakturu se nepoda\u0159ilo odeslat" });
  }
};
var retryFulfillment = async (req, res) => {
  const id = String(req.params.id);
  try {
    const { failures, completedNow } = await fulfillOrder(id);
    await logAudit(req, "order.fulfill_retry", "order", id, { failures: failures.map((f) => f.error) });
    if (completedNow) {
      const order = await loadOrder(id);
      const vouchers = order ? await giftVoucherAttachment(order).catch(() => null) : null;
      if (order) sendOrderCompletedEmail(order, vouchers).catch((err) => logger.warn({ err: err?.message }, "E-mail o dokon\u010Den\xED se nepoda\u0159ilo odeslat"));
    }
    if (failures.length) {
      return res.status(409).json({ error: failures.map((f) => `${f.itemName}: ${f.error}`).join(" \xB7 "), failures });
    }
    res.json({ success: true, message: completedNow ? "Objedn\xE1vka je vy\u0159\xEDzen\xE1, z\xE1kazn\xEDk dostal e-mail." : "Objedn\xE1vka u\u017E byla vy\u0159\xEDzen\xE1." });
  } catch (err) {
    res.status(400).json({ error: err?.message ?? "Vy\u0159\xEDzen\xED se nezda\u0159ilo" });
  }
};
var updateShipping = async (req, res) => {
  const id = String(req.params.id);
  const status = String(req.body.status);
  const trackingNumber = typeof req.body.trackingNumber === "string" ? req.body.trackingNumber.trim().slice(0, 40) : void 0;
  const notify = req.body.notify !== false;
  if (!["PENDING", "SHIPPED", "READY_FOR_PICKUP", "DELIVERED"].includes(status)) {
    return res.status(400).json({ error: "Neplatn\xFD stav" });
  }
  const order = await loadOrder(id);
  if (!order || order.status === "PENDING") return res.status(404).json({ error: "Objedn\xE1vka nenalezena" });
  if (order.shippingStatus === "NOT_REQUIRED") return res.status(400).json({ error: "Objedn\xE1vka neobsahuje fyzickou kartu" });
  const now = /* @__PURE__ */ new Date();
  const updated = await prisma.order.update({
    where: { id },
    data: {
      shippingStatus: status,
      ...trackingNumber !== void 0 ? { trackingNumber: trackingNumber || null } : {},
      ...status === "SHIPPED" ? { shippedAt: now } : {},
      ...status === "READY_FOR_PICKUP" ? { readyAt: now } : {},
      ...status === "DELIVERED" ? { deliveredAt: now } : {},
      ...status === "SHIPPED" && order.status === "PAID" ? { status: "SHIPPED" } : {}
    },
    include: { items: true, user: true }
  });
  let mailInfo = "";
  if (notify && (status === "SHIPPED" || status === "READY_FOR_PICKUP")) {
    try {
      if (status === "SHIPPED") await sendShippedEmail(updated);
      else await sendReadyForPickupEmail(updated);
      mailInfo = " Z\xE1kazn\xEDk dostal e-mail.";
    } catch (err) {
      mailInfo = ` E-mail se nepoda\u0159ilo odeslat: ${err?.message}`;
    }
  }
  await logAudit(req, "order.shipping", "order", id, { status, trackingNumber, notified: notify });
  res.json({ success: true, message: `Stav ulo\u017Een.${mailInfo}` });
};
var updateOrderNote = async (req, res) => {
  const id = String(req.params.id);
  const adminNote = typeof req.body.adminNote === "string" ? req.body.adminNote.slice(0, 2e3) : null;
  await prisma.order.update({ where: { id }, data: { adminNote } });
  await logAudit(req, "order.note", "order", id);
  res.json({ success: true });
};
var refundOrder = async (req, res) => {
  const id = String(req.params.id);
  const amount = Math.round(Number(req.body.amount));
  const reason = String(req.body.reason ?? "").trim().slice(0, 300);
  const notify = req.body.notify !== false;
  const order = await loadOrder(id);
  if (!order || order.status === "PENDING") return res.status(404).json({ error: "Objedn\xE1vka nenalezena" });
  const refundable = order.totalPrice - order.refundedAmount;
  if (!Number.isFinite(amount) || amount <= 0) return res.status(400).json({ error: "Zadejte \u010D\xE1stku k vr\xE1cen\xED" });
  if (amount > refundable) return res.status(400).json({ error: `Vr\xE1tit lze nejv\xFD\u0161e ${refundable} K\u010D` });
  if (!reason) return res.status(400).json({ error: "Uve\u010Fte d\u016Fvod vr\xE1cen\xED (zobraz\xED se na dobropisu)" });
  let paymentIntent = order.stripePaymentIntent;
  try {
    if (!paymentIntent && order.stripeId) {
      const session = await stripe3.checkout.sessions.retrieve(order.stripeId);
      paymentIntent = typeof session.payment_intent === "string" ? session.payment_intent : session.payment_intent?.id ?? null;
    }
    if (!paymentIntent) return res.status(400).json({ error: "K objedn\xE1vce chyb\xED platba ve Stripe" });
    const refund = await stripe3.refunds.create(
      { payment_intent: paymentIntent, amount: amount * 100, metadata: { orderId: id, reason } },
      { idempotencyKey: `refund-${id}-${order.refundedAmount}-${amount}` }
    );
    const note = await prisma.$transaction(async (tx) => {
      const num2 = await nextCreditNoteNumber(tx);
      const created = await tx.creditNote.create({
        data: { ...num2, orderId: id, amount, reason, stripeRefundId: refund.id, actorId: req.user?.id ?? null }
      });
      const newRefunded = order.refundedAmount + amount;
      await tx.order.update({
        where: { id },
        data: {
          refundedAmount: newRefunded,
          stripePaymentIntent: paymentIntent,
          ...newRefunded >= order.totalPrice ? { status: "REFUNDED" } : {}
        }
      });
      return created;
    });
    const pdf = await renderCreditNotePdf(order, note);
    await prisma.creditNote.update({ where: { id: note.id }, data: { pdf: new Uint8Array(pdf) } });
    let mailInfo = "";
    if (notify) {
      try {
        await sendRefundEmail(order, note, pdf);
        mailInfo = " Z\xE1kazn\xEDk dostal e-mail s dobropisem.";
      } catch (err) {
        mailInfo = ` E-mail se nepoda\u0159ilo odeslat: ${err?.message}`;
      }
    }
    await logAudit(req, "order.refund", "order", id, { amount, reason, creditNote: note.number, stripeRefundId: refund.id });
    res.json({
      success: true,
      message: `Vr\xE1ceno ${amount} K\u010D, dobropis ${note.number}.${mailInfo} Nezapome\u0148te p\u0159\xEDpadn\u011B ode\u010D\xEDst kredit z karty z\xE1kazn\xEDka.`
    });
  } catch (err) {
    logger.error({ err: err?.message, orderId: id }, "Vr\xE1cen\xED platby selhalo");
    res.status(500).json({ error: `Vr\xE1cen\xED se nezda\u0159ilo: ${err?.message ?? "nezn\xE1m\xE1 chyba"}` });
  }
};
var downloadCreditNote = async (req, res) => {
  const note = await prisma.creditNote.findUnique({ where: { id: String(req.params.id) } });
  if (!note) return res.status(404).json({ error: "Dobropis nenalezen" });
  let pdf = note.pdf ? Buffer.from(note.pdf) : null;
  if (!pdf) {
    const order = await loadOrder(note.orderId);
    if (!order) return res.status(404).json({ error: "Objedn\xE1vka nenalezena" });
    const fresh = await renderCreditNotePdf(order, note);
    await prisma.creditNote.update({ where: { id: note.id }, data: { pdf: new Uint8Array(fresh) } });
    pdf = fresh;
  }
  res.setHeader("Content-Type", "application/pdf");
  res.setHeader("Content-Disposition", `inline; filename="dobropis-${note.number}.pdf"`);
  res.send(pdf);
};
var downloadGiftVouchers = async (req, res) => {
  const order = await loadOrder(String(req.params.id));
  if (!order) return res.status(404).json({ error: "Objedn\xE1vka nenalezena" });
  try {
    const file = await giftVoucherAttachment(order);
    if (!file) return res.status(404).json({ error: "K objedn\xE1vce zat\xEDm nejsou p\u0159i\u0159azen\xE9 d\xE1rkov\xE9 karty." });
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `inline; filename="${file.filename}"`);
    res.send(file.content);
  } catch (err) {
    logger.error({ err: err?.message }, "D\xE1rkov\xFD poukaz se nepoda\u0159ilo vygenerovat");
    res.status(500).json({ error: "D\xE1rkov\xFD poukaz se nepoda\u0159ilo vygenerovat" });
  }
};

// src/controllers/admin/promoController.ts
import { Prisma } from "@prisma/client";
var toData = (b) => ({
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
  note: b.note || null
});
var datesOk = (d2) => !(d2.validFrom && d2.validTo && d2.validFrom > d2.validTo);
var listPromoCodes = async (_req, res) => {
  const [codes, stats] = await Promise.all([prisma.promoCode.findMany({ orderBy: { createdAt: "desc" } }), promoStats()]);
  res.json({
    codes: codes.map((c) => ({ ...c, ...stats.get(c.id) ?? { uses: 0, discount: 0, revenue: 0 } }))
  });
};
var createPromoCode = async (req, res) => {
  const data = toData(req.body);
  if (!datesOk(data)) return res.status(400).json({ error: "Datum \u201Edo\u201C mus\xED b\xFDt po datu \u201Eod\u201C." });
  try {
    const created = await prisma.promoCode.create({ data });
    await logAudit(req, "promo.create", "promo", created.code, { type: created.type, value: created.value });
    res.status(201).json({ code: created });
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
      return res.status(409).json({ error: "K\xF3d se stejn\xFDm n\xE1zvem u\u017E existuje." });
    }
    throw err;
  }
};
var updatePromoCode = async (req, res) => {
  const id = String(req.params.id);
  const data = toData(req.body);
  if (!datesOk(data)) return res.status(400).json({ error: "Datum \u201Edo\u201C mus\xED b\xFDt po datu \u201Eod\u201C." });
  const existing = await prisma.promoCode.findUnique({ where: { id } });
  if (!existing) return res.status(404).json({ error: "K\xF3d nenalezen." });
  try {
    const updated = await prisma.promoCode.update({ where: { id }, data });
    await logAudit(req, "promo.update", "promo", updated.code, { isActive: updated.isActive, value: updated.value });
    res.json({ code: updated });
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
      return res.status(409).json({ error: "K\xF3d se stejn\xFDm n\xE1zvem u\u017E existuje." });
    }
    throw err;
  }
};
var deletePromoCode = async (req, res) => {
  const id = String(req.params.id);
  const code = await prisma.promoCode.findUnique({ where: { id } });
  if (!code) return res.status(404).json({ error: "K\xF3d nenalezen." });
  const used = await prisma.order.count({ where: { promoCodeId: id } });
  if (used > 0) {
    await prisma.promoCode.update({ where: { id }, data: { isActive: false } });
    await logAudit(req, "promo.update", "promo", code.code, { isActive: false });
    return res.json({ status: "deactivated", message: "K\xF3d u\u017E byl pou\u017Eit, proto jsme ho jen vypnuli \u2013 v objedn\xE1vk\xE1ch z\u016Fst\xE1v\xE1." });
  }
  await prisma.promoCode.delete({ where: { id } });
  await logAudit(req, "promo.delete", "promo", code.code);
  res.json({ status: "deleted" });
};

// src/controllers/admin/customersController.ts
var PAGE_SIZE2 = 25;
var listCustomers = async (req, res) => {
  const q = String(req.query.q ?? "").trim();
  const page = Math.max(1, Number(req.query.page) || 1);
  const where = { deletedAt: null };
  if (q) {
    where.OR = [
      { email: { contains: q, mode: "insensitive" } },
      { firstName: { contains: q, mode: "insensitive" } },
      { lastName: { contains: q, mode: "insensitive" } },
      { phone: { contains: q } },
      { companyName: { contains: q, mode: "insensitive" } },
      { companyICO: { contains: q } },
      { cards: { some: { number: q } } }
    ];
  }
  const [total, users] = await Promise.all([
    prisma.user.count({ where }),
    prisma.user.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * PAGE_SIZE2,
      take: PAGE_SIZE2,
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
        _count: { select: { cards: true } }
      }
    })
  ]);
  const spent = await prisma.order.groupBy({
    by: ["userId"],
    where: { userId: { in: users.map((u) => u.id) }, status: { notIn: ["PENDING", "CANCELLED"] } },
    _sum: { totalPrice: true, refundedAmount: true },
    _count: true
  });
  const spentBy = new Map(spent.map((s) => [s.userId, s]));
  res.json({
    page,
    pageSize: PAGE_SIZE2,
    total,
    customers: users.map((u) => {
      const s = spentBy.get(u.id);
      return {
        ...u,
        cardCount: u._count.cards,
        orderCount: s?._count ?? 0,
        totalSpent: (s?._sum.totalPrice ?? 0) - (s?._sum.refundedAmount ?? 0)
      };
    })
  });
};
var getCustomer = async (req, res) => {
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
        select: { id: true, orderIdentifier: true, createdAt: true, totalPrice: true, refundedAmount: true, status: true, shippingStatus: true }
      }
    }
  });
  if (!user) return res.status(404).json({ error: "Z\xE1kazn\xEDk nenalezen" });
  const creditLogs = await prisma.creditLog.findMany({
    where: { userId: id },
    orderBy: { createdAt: "desc" },
    take: 50,
    include: { card: { select: { number: true } } }
  });
  res.json({ customer: user, creditLogs });
};
var updateCustomer = async (req, res) => {
  const id = String(req.params.id);
  const discount = Number(req.body.discount);
  if (!Number.isInteger(discount) || discount < 0 || discount > 50) {
    return res.status(400).json({ error: "Bonus mus\xED b\xFDt cel\xE9 \u010D\xEDslo 0\u201350 %" });
  }
  const before = await prisma.user.findUnique({ where: { id }, select: { discount: true } });
  if (!before) return res.status(404).json({ error: "Z\xE1kazn\xEDk nenalezen" });
  await prisma.user.update({ where: { id }, data: { discount } });
  await logAudit(req, "customer.discount", "user", id, { from: before.discount, to: discount });
  res.json({ success: true, message: `Bonus nastaven na ${discount} %` });
};
var assignCardToCustomer = async (req, res) => {
  const userId = String(req.params.id);
  const requested = String(req.body.cardNumber ?? "").trim();
  const credit = Math.max(0, Math.round(Number(req.body.credit) || 0));
  const reason = String(req.body.reason ?? "").trim().slice(0, 200) || "Ru\u010Dn\xED p\u0159i\u0159azen\xED v administraci";
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user || user.deletedAt) return res.status(404).json({ error: "Z\xE1kazn\xEDk nenalezen" });
  const card = await prisma.$transaction(async (tx) => {
    const found = requested ? await tx.card.findFirst({ where: { number: requested, userId: null, status: "IN_STOCK" } }) : await tx.card.findFirst({ where: { userId: null, status: "IN_STOCK" }, orderBy: { createdAt: "asc" } });
    if (!found) return null;
    await tx.card.update({ where: { id: found.id, userId: null, status: "IN_STOCK" }, data: { userId } });
    return found;
  });
  if (!card) return res.status(400).json({ error: requested ? `Karta ${requested} nen\xED voln\xE1 ve skladu` : "Ve skladu nen\xED \u017E\xE1dn\xE1 voln\xE1 karta" });
  try {
    const synced = await createOrUpdateCardInNayax(user, credit, card);
    await prisma.creditLog.create({
      data: { cardId: card.id, userId, amount: credit, balanceAfter: synced.credit, type: "MANUAL", reason, actorId: req.user?.id ?? null }
    });
    await logAudit(req, "card.assign", "card", card.number, { userId, credit, reason });
    res.json({ success: true, message: `Karta ${card.number} p\u0159i\u0159azena${credit ? ` s kreditem ${credit} K\u010D` : ""}.` });
  } catch (err) {
    await releaseCardToPool(card.id);
    logger.error({ err: err?.message }, "Ru\u010Dn\xED p\u0159i\u0159azen\xED karty selhalo");
    res.status(500).json({ error: `Kartu se nepoda\u0159ilo zalo\u017Eit v Nayaxu: ${err?.message}` });
  }
};
var listCards = async (req, res) => {
  const q = String(req.query.q ?? "").trim();
  const status = String(req.query.status ?? "");
  const page = Math.max(1, Number(req.query.page) || 1);
  const where = {};
  if (status === "FREE") Object.assign(where, { status: "IN_STOCK", userId: null });
  else if (status) where.status = status;
  if (q) {
    where.OR = [
      { number: { contains: q } },
      { identifier: { contains: q, mode: "insensitive" } },
      { user: { email: { contains: q, mode: "insensitive" } } },
      { user: { lastName: { contains: q, mode: "insensitive" } } }
    ];
  }
  const [total, cards, groups] = await Promise.all([
    prisma.card.count({ where }),
    prisma.card.findMany({
      where,
      orderBy: [{ status: "asc" }, { number: "asc" }],
      skip: (page - 1) * PAGE_SIZE2,
      take: PAGE_SIZE2,
      include: { user: { select: { id: true, firstName: true, lastName: true, email: true } } }
    }),
    prisma.card.groupBy({ by: ["status"], _count: true })
  ]);
  const counts = { IN_STOCK: 0, ASSIGNED: 0, BLOCKED: 0, LOST: 0 };
  for (const g of groups) counts[g.status] = g._count;
  res.json({ page, pageSize: PAGE_SIZE2, total, counts, cards });
};
var adjustCredit = async (req, res) => {
  const number = String(req.params.number);
  const delta = Math.round(Number(req.body.delta));
  const reason = String(req.body.reason ?? "").trim().slice(0, 300);
  if (!Number.isFinite(delta) || delta === 0) return res.status(400).json({ error: "Zadejte kladnou nebo z\xE1pornou \u010D\xE1stku" });
  if (Math.abs(delta) > 5e4) return res.status(400).json({ error: "\u010C\xE1stka je p\u0159\xEDli\u0161 vysok\xE1" });
  if (!reason) return res.status(400).json({ error: "Uve\u010Fte d\u016Fvod \xFApravy" });
  const card = await prisma.card.findUnique({ where: { number } });
  if (!card || !card.userId) return res.status(404).json({ error: "Karta nenalezena nebo nen\xED p\u0159i\u0159azena z\xE1kazn\xEDkovi" });
  try {
    const balance = await adjustCardCredit(card, delta);
    await prisma.$transaction([
      prisma.card.update({ where: { id: card.id }, data: { credit: balance } }),
      prisma.creditLog.create({
        data: { cardId: card.id, userId: card.userId, amount: delta, balanceAfter: balance, type: "MANUAL", reason, actorId: req.user?.id ?? null }
      })
    ]);
    await logAudit(req, "card.credit_adjust", "card", number, { delta, reason, balance });
    res.json({ success: true, balance, message: `Kredit upraven o ${delta > 0 ? "+" : ""}${delta} K\u010D. Nov\xFD z\u016Fstatek ${balance} K\u010D.` });
  } catch (err) {
    logger.error({ err: err?.message, number }, "\xDAprava kreditu selhala");
    res.status(500).json({ error: `\xDAprava kreditu selhala: ${err?.message}` });
  }
};
var setCardStatus = async (req, res) => {
  const number = String(req.params.number);
  const status = String(req.body.status);
  if (!["ASSIGNED", "BLOCKED", "LOST"].includes(status)) return res.status(400).json({ error: "Neplatn\xFD stav" });
  const card = await prisma.card.findUnique({ where: { number } });
  if (!card || !card.userId) return res.status(404).json({ error: "Karta nenalezena nebo nen\xED p\u0159i\u0159azena" });
  try {
    await setCardStatusInNayax(card.identifier, status === "ASSIGNED");
    await prisma.card.update({ where: { id: card.id }, data: { status } });
    await logAudit(req, "card.status", "card", number, { from: card.status, to: status });
    res.json({ success: true, message: status === "ASSIGNED" ? "Karta aktivov\xE1na" : status === "LOST" ? "Karta ozna\u010Dena jako ztracen\xE1 a zablokov\xE1na" : "Karta zablokov\xE1na" });
  } catch (err) {
    res.status(500).json({ error: `Zm\u011Bna stavu selhala: ${err?.message}` });
  }
};
var importCards = async (req, res) => {
  const { csv } = req.body;
  if (!csv || typeof csv !== "string") return res.status(400).json({ error: "Chyb\xED CSV data" });
  const lines = csv.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  let imported = 0;
  let existing = 0;
  const invalid = [];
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
var reclaimCard = async (req, res) => {
  const cardNumber = String(req.body.cardNumber ?? "").trim();
  if (!cardNumber) return res.status(400).json({ error: "Chyb\xED \u010D\xEDslo karty" });
  const card = await prisma.card.findUnique({ where: { number: cardNumber } });
  if (!card) return res.status(404).json({ error: "Karta nenalezena" });
  if (!card.userId) return res.status(400).json({ error: "Karta nen\xED p\u0159i\u0159azena \u017E\xE1dn\xE9mu z\xE1kazn\xEDkovi" });
  await prisma.card.update({
    where: { number: cardNumber },
    data: { status: "IN_STOCK", userId: null, assignedAt: null, credit: 0, email: null, name: null, cardId: null }
  });
  await logAudit(req, "card.reclaim", "card", cardNumber, { fromUser: card.userId, credit: card.credit });
  res.json({ success: true, message: `Karta ${cardNumber} vr\xE1cena do skladu` });
};

// src/controllers/admin/miscController.ts
var PAID = { notIn: ["PENDING", "CANCELLED"] };
var getAdminStats = async (_req, res) => {
  try {
    const since = /* @__PURE__ */ new Date();
    since.setDate(1);
    since.setHours(0, 0, 0, 0);
    since.setMonth(since.getMonth() - 11);
    const [cardGroups, orderAgg, ordersPaidCount, refundedCount, usersTotal, newUsers, toShip, problems, waitlist, creditAgg, monthlyRaw, topupAgg, newCardAgg] = await Promise.all([
      prisma.card.groupBy({ by: ["status"], _count: true }),
      prisma.order.aggregate({ where: { status: PAID }, _sum: { totalPrice: true, refundedAmount: true }, _count: true, _avg: { totalPrice: true } }),
      prisma.order.count({ where: { status: { in: ["PAID", "SHIPPED"] } } }),
      prisma.order.count({ where: { status: "REFUNDED" } }),
      prisma.user.count({ where: { deletedAt: null } }),
      prisma.user.count({ where: { deletedAt: null, createdAt: { gte: new Date(Date.now() - 30 * 24 * 3600 * 1e3) } } }),
      prisma.order.count({ where: { status: "PAID", shippingStatus: "PENDING" } }),
      prisma.order.count({ where: { status: { not: "PENDING" }, items: { some: { fulfillment: { not: "DONE" } } } } }),
      prisma.cardWaitlist.count(),
      prisma.creditLog.aggregate({ where: { type: "ORDER" }, _sum: { amount: true } }),
      prisma.$queryRaw`
          SELECT date_trunc('month', "createdAt" AT TIME ZONE 'Europe/Prague') AS month,
                 SUM("totalPrice" - "refundedAmount")::bigint AS revenue,
                 COUNT(*)::bigint AS orders
          FROM "Order"
          WHERE "status" NOT IN ('PENDING', 'CANCELLED') AND "createdAt" >= ${since}
          GROUP BY 1 ORDER BY 1`,
      prisma.orderItem.aggregate({ where: { delivery: false, order: { status: PAID } }, _sum: { price: true }, _count: true }),
      prisma.orderItem.aggregate({ where: { delivery: true, order: { status: PAID } }, _sum: { quantity: true } })
    ]);
    const cards = { inStock: 0, assigned: 0, blocked: 0, lost: 0, total: 0 };
    for (const g of cardGroups) {
      cards.total += g._count;
      if (g.status === "IN_STOCK") cards.inStock = g._count;
      if (g.status === "ASSIGNED") cards.assigned = g._count;
      if (g.status === "BLOCKED") cards.blocked = g._count;
      if (g.status === "LOST") cards.lost = g._count;
    }
    const freeCards = await prisma.card.count({ where: { status: "IN_STOCK", userId: null } });
    const months = [];
    for (let i = 0; i < 12; i++) {
      const d2 = new Date(since);
      d2.setMonth(since.getMonth() + i);
      const key = `${d2.getFullYear()}-${String(d2.getMonth() + 1).padStart(2, "0")}`;
      const row = monthlyRaw.find((r) => {
        const m = new Date(r.month);
        return m.getFullYear() === d2.getFullYear() && m.getMonth() === d2.getMonth();
      });
      months.push({ month: key, revenue: Number(row?.revenue ?? 0), orders: Number(row?.orders ?? 0) });
    }
    const recent = await prisma.order.findMany({
      where: { status: { not: "PENDING" } },
      take: 8,
      orderBy: { createdAt: "desc" },
      select: { id: true, orderIdentifier: true, totalPrice: true, status: true, shippingStatus: true, createdAt: true, customerFirstName: true, customerLastName: true, user: { select: { email: true } } }
    });
    const revenue = (orderAgg._sum.totalPrice ?? 0) - (orderAgg._sum.refundedAmount ?? 0);
    res.json({
      cards: { ...cards, free: freeCards, lowStock: freeCards <= LOW_STOCK_THRESHOLD },
      orders: {
        total: orderAgg._count,
        paid: ordersPaidCount,
        refunded: refundedCount,
        revenue,
        avgOrder: Math.round(orderAgg._avg.totalPrice ?? 0),
        toShip,
        problems
      },
      users: { total: usersTotal, newLast30Days: newUsers },
      waitlist,
      credit: {
        issued: creditAgg._sum.amount ?? 0,
        topups: topupAgg._count,
        topupRevenue: topupAgg._sum.price ?? 0,
        cardsSold: newCardAgg._sum.quantity ?? 0
      },
      monthly: months,
      recentOrders: recent.map((o) => ({
        id: o.id,
        orderIdentifier: o.orderIdentifier,
        totalPrice: o.totalPrice,
        status: o.status,
        shippingStatus: o.shippingStatus,
        createdAt: o.createdAt,
        customer: `${o.customerFirstName ?? ""} ${o.customerLastName ?? ""}`.trim() || o.user.email
      }))
    });
  } catch (error) {
    logger.error({ error: error?.message }, "getAdminStats error");
    res.status(500).json({ error: "Chyba serveru" });
  }
};
var csvCell = (v) => {
  const s = v === null || v === void 0 ? "" : String(v);
  return /[";\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
var num = (n) => n.toFixed(2).replace(".", ",");
var d = (x) => x.toLocaleDateString("cs-CZ", { timeZone: "Europe/Prague" });
function sendCsv(res, filename, header, rows) {
  const body = [header, ...rows].map((r) => r.map(csvCell).join(";")).join("\r\n");
  res.setHeader("Content-Type", "text/csv; charset=utf-8");
  res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
  res.send("\uFEFF" + body);
}
function range(req) {
  const from = req.query.from ? new Date(String(req.query.from)) : new Date((/* @__PURE__ */ new Date()).getFullYear(), 0, 1);
  const toRaw = req.query.to ? new Date(String(req.query.to)) : /* @__PURE__ */ new Date();
  const to = new Date(toRaw.getFullYear(), toRaw.getMonth(), toRaw.getDate(), 23, 59, 59, 999);
  return { from, to };
}
var exportOrders = async (req, res) => {
  const { from, to } = range(req);
  const orders = await prisma.order.findMany({
    where: { status: { not: "PENDING" }, createdAt: { gte: from, lte: to } },
    orderBy: { createdAt: "asc" },
    include: { items: true, user: { select: { email: true, firstName: true, lastName: true } } }
  });
  await logAudit(req, "export.orders", null, null, { from, to, count: orders.length });
  sendCsv(
    res,
    `objednavky_${from.toISOString().slice(0, 10)}_${to.toISOString().slice(0, 10)}.csv`,
    ["Datum", "\u010C\xEDslo objedn\xE1vky", "Faktura", "Stav", "Doru\u010Den\xED", "Z\xE1kazn\xEDk", "E-mail", "Telefon", "Firma", "I\u010C", "Polo\u017Eky", "Karty", "Celkem K\u010D", "Vr\xE1ceno K\u010D"],
    orders.map((o) => [
      d(o.createdAt),
      o.orderIdentifier,
      o.orderFullNumber,
      o.status,
      o.shippingStatus,
      `${o.customerFirstName ?? o.user.firstName} ${o.customerLastName ?? o.user.lastName}`,
      o.customerEmail ?? o.user.email,
      o.phone ?? "",
      o.companyName ?? "",
      o.companyICO ?? "",
      o.items.map((i) => `${i.quantity}\xD7 ${i.name}`).join(", "),
      o.items.flatMap((i) => i.delivery ? i.assignedCards : i.cardNumber ? [i.cardNumber] : []).join(", "),
      num(o.totalPrice),
      num(o.refundedAmount)
    ])
  );
};
var exportInvoices = async (req, res) => {
  const { from, to } = range(req);
  const [orders, notes] = await Promise.all([
    prisma.order.findMany({
      where: { status: { not: "PENDING" }, createdAt: { gte: from, lte: to } },
      orderBy: { orderNumberCount: "asc" },
      include: { user: { select: { firstName: true, lastName: true } } }
    }),
    prisma.creditNote.findMany({ where: { createdAt: { gte: from, lte: to } }, orderBy: { numberCount: "asc" }, include: { order: true } })
  ]);
  const rows = [];
  for (const o of orders) {
    const v = splitVat(o.totalPrice);
    rows.push([
      "Faktura",
      o.orderFullNumber,
      d(o.invoiceIssuedAt ?? o.createdAt),
      d(o.createdAt),
      o.orderIdentifier,
      o.companyName || `${o.customerFirstName ?? o.user.firstName} ${o.customerLastName ?? o.user.lastName}`,
      o.companyICO ?? "",
      o.companyDIC ?? "",
      num(v.base),
      num(v.vat),
      num(v.gross),
      "Platebn\xED karta (Stripe)",
      ""
    ]);
  }
  for (const n of notes) {
    const v = splitVat(n.amount);
    rows.push([
      "Dobropis",
      n.number,
      d(n.createdAt),
      d(n.createdAt),
      n.order.orderIdentifier,
      n.order.companyName || `${n.order.customerFirstName ?? ""} ${n.order.customerLastName ?? ""}`.trim(),
      n.order.companyICO ?? "",
      n.order.companyDIC ?? "",
      num(-v.base),
      num(-v.vat),
      num(-v.gross),
      "Vr\xE1ceno na kartu (Stripe)",
      n.order.orderFullNumber
    ]);
  }
  await logAudit(req, "export.invoices", null, null, { from, to, invoices: orders.length, creditNotes: notes.length });
  sendCsv(
    res,
    `doklady_${from.toISOString().slice(0, 10)}_${to.toISOString().slice(0, 10)}.csv`,
    ["Typ", "\u010C\xEDslo dokladu", "Datum vystaven\xED", "DUZP", "VS", "Odb\u011Bratel", "I\u010C", "DI\u010C", "Z\xE1klad 21 %", "DPH 21 %", "Celkem", "\xDAhrada", "K faktu\u0159e"],
    rows
  );
};
var exportCustomers = async (req, res) => {
  const users = await prisma.user.findMany({
    where: { deletedAt: null, role: "USER" },
    orderBy: { createdAt: "asc" },
    include: { cards: { select: { number: true } } }
  });
  await logAudit(req, "export.customers", null, null, { count: users.length });
  sendCsv(
    res,
    `zakaznici_${(/* @__PURE__ */ new Date()).toISOString().slice(0, 10)}.csv`,
    ["Registrace", "Jm\xE9no", "P\u0159\xEDjmen\xED", "E-mail", "Telefon", "Adresa", "M\u011Bsto", "PS\u010C", "Firma", "I\u010C", "DI\u010C", "Bonus %", "Souhlas s novinkami", "Karty"],
    users.map((u) => [
      d(u.createdAt),
      u.firstName,
      u.lastName,
      u.email,
      u.phone ?? "",
      u.address ?? "",
      u.city ?? "",
      u.zipCode ?? "",
      u.companyName ?? "",
      u.companyICO ?? "",
      u.companyDIC ?? "",
      u.discount,
      u.marketingConsent ? "ano" : "ne",
      u.cards.map((c) => c.number).join(", ")
    ])
  );
};
var listAudit = async (req, res) => {
  const page = Math.max(1, Number(req.query.page) || 1);
  const entityId = req.query.entityId ? String(req.query.entityId) : void 0;
  const where = entityId ? { entityId } : {};
  const [total, entries] = await Promise.all([
    prisma.auditLog.count({ where }),
    prisma.auditLog.findMany({ where, orderBy: { createdAt: "desc" }, skip: (page - 1) * 50, take: 50 })
  ]);
  res.json({ page, pageSize: 50, total, entries });
};
var announcementData = (body) => {
  const text = String(body.text ?? "").trim().slice(0, 240);
  const linkUrl = String(body.linkUrl ?? "").trim().slice(0, 300) || null;
  const linkLabel = String(body.linkLabel ?? "").trim().slice(0, 40) || null;
  const variant = ["info", "warning", "promo"].includes(body.variant) ? body.variant : "info";
  const startsAt = body.startsAt ? new Date(body.startsAt) : null;
  const endsAt = body.endsAt ? new Date(body.endsAt) : null;
  if (linkUrl && !/^(https?:\/\/|\/)/.test(linkUrl)) throw new Error("Odkaz mus\xED za\u010D\xEDnat https:// nebo /");
  return { text, linkUrl, linkLabel, variant, isActive: body.isActive !== false, startsAt, endsAt };
};
var listAnnouncements = async (_req, res) => {
  res.json({ announcements: await prisma.announcement.findMany({ orderBy: { createdAt: "desc" } }) });
};
var createAnnouncement = async (req, res) => {
  try {
    const data = announcementData(req.body);
    if (!data.text) return res.status(400).json({ error: "Text ozn\xE1men\xED je povinn\xFD" });
    const a = await prisma.announcement.create({ data });
    await logAudit(req, "announcement.create", "announcement", a.id, { text: a.text });
    res.json({ success: true, announcement: a });
  } catch (err) {
    res.status(400).json({ error: err?.message });
  }
};
var updateAnnouncement = async (req, res) => {
  try {
    const data = announcementData(req.body);
    if (!data.text) return res.status(400).json({ error: "Text ozn\xE1men\xED je povinn\xFD" });
    const a = await prisma.announcement.update({ where: { id: String(req.params.id) }, data });
    await logAudit(req, "announcement.update", "announcement", a.id, { text: a.text, isActive: a.isActive });
    res.json({ success: true, announcement: a });
  } catch (err) {
    res.status(400).json({ error: err?.message });
  }
};
var deleteAnnouncement = async (req, res) => {
  await prisma.announcement.deleteMany({ where: { id: String(req.params.id) } });
  await logAudit(req, "announcement.delete", "announcement", String(req.params.id));
  res.json({ success: true });
};
var getActiveAnnouncement = async (_req, res) => {
  const now = /* @__PURE__ */ new Date();
  const a = await prisma.announcement.findFirst({
    where: {
      isActive: true,
      AND: [{ OR: [{ startsAt: null }, { startsAt: { lte: now } }] }, { OR: [{ endsAt: null }, { endsAt: { gte: now } }] }]
    },
    orderBy: { updatedAt: "desc" },
    select: { id: true, text: true, linkUrl: true, linkLabel: true, variant: true, updatedAt: true }
  });
  res.setHeader("Cache-Control", "public, max-age=60");
  res.json({ announcement: a });
};

// src/routes/adminRoutes.ts
var router7 = express7.Router();
router7.use(authMiddleware, adminMiddleware);
router7.get("/stats", getAdminStats);
router7.get("/orders", listOrders);
router7.get("/orders/:id", getOrder);
router7.get("/orders/:id/invoice", downloadInvoice);
router7.get("/orders/:id/gift-vouchers", downloadGiftVouchers);
router7.post("/orders/:id/resend-invoice", resendInvoice);
router7.post("/orders/:id/fulfill", retryFulfillment);
router7.post("/orders/:id/shipping", updateShipping);
router7.patch("/orders/:id/note", updateOrderNote);
router7.post("/orders/:id/refund", refundOrder);
router7.get("/credit-notes/:id/pdf", downloadCreditNote);
router7.get("/customers", listCustomers);
router7.get("/customers/:id", getCustomer);
router7.patch("/customers/:id", updateCustomer);
router7.post("/customers/:id/assign-card", assignCardToCustomer);
router7.get("/cards", listCards);
router7.post("/cards/import", importCards);
router7.post("/cards/reclaim", reclaimCard);
router7.post("/cards/:number/credit", adjustCredit);
router7.post("/cards/:number/status", setCardStatus);
router7.get("/waitlist", listWaitlist);
router7.post("/waitlist/notify", notifyWaitlist);
router7.delete("/waitlist/:id", removeWaitlistEntry);
router7.get("/export/orders.csv", exportOrders);
router7.get("/export/invoices.csv", exportInvoices);
router7.get("/export/customers.csv", exportCustomers);
router7.get("/audit", listAudit);
router7.get("/promo-codes", listPromoCodes);
router7.post("/promo-codes", validateRequest(promoCodeSchema), createPromoCode);
router7.put("/promo-codes/:id", validateRequest(promoCodeSchema), updatePromoCode);
router7.delete("/promo-codes/:id", deletePromoCode);
router7.get("/announcements", listAnnouncements);
router7.post("/announcements", createAnnouncement);
router7.put("/announcements/:id", updateAnnouncement);
router7.delete("/announcements/:id", deleteAnnouncement);
router7.get("/news", getNews);
router7.post("/news/seed", seedLegacyNews);
router7.post("/news/upload", uploadImages);
router7.post("/news", createNews);
router7.put("/news/:id", updateNews);
router7.delete("/news/:id", deleteNews);
var adminRoutes_default = router7;

// src/routes/contactRoutes.ts
import express8 from "express";

// src/mails/contactMails.ts
async function sendContactToCompany(msg) {
  const mail = renderEmail({
    preheader: msg.message.slice(0, 120),
    kicker: "Kontaktn\xED formul\xE1\u0159",
    heading: "Nov\xE1 zpr\xE1va z webu",
    blocks: [
      { type: "details", rows: [["E-mail", msg.email], ["Telefon", msg.telephone]] },
      { type: "quote", title: "Zpr\xE1va", text: msg.message },
      { type: "paragraph", text: "Na tento e-mail sta\u010D\xED odpov\u011Bd\u011Bt \u2013 odpov\u011B\u010F p\u016Fjde p\u0159\xEDmo z\xE1kazn\xEDkovi." }
    ],
    internal: true
  });
  await sendMail({ to: companyInbox(), kind: "system", replyTo: msg.email, subject: `Zpr\xE1va z webu \u2013 ${msg.email}`, ...mail });
}
async function sendContactAutoReply(msg) {
  const mail = renderEmail({
    preheader: "Va\u0161i zpr\xE1vu jsme p\u0159ijali, ozveme se nejpozd\u011Bji do jednoho pracovn\xEDho dne.",
    kicker: "Kontaktn\xED formul\xE1\u0159",
    heading: "Zpr\xE1vu jsme p\u0159ijali",
    greeting: "Dobr\xFD den,",
    blocks: [
      {
        type: "paragraph",
        text: "d\u011Bkujeme za Va\u0161i zpr\xE1vu. Ozveme se V\xE1m co nejd\u0159\xEDve, nejpozd\u011Bji do jednoho pracovn\xEDho dne."
      },
      // Text zprávy záměrně necitujeme – formulář by šel zneužít k rozesílání spamu na cizí adresy.
      { type: "paragraph", text: `Pokud sp\u011Bch\xE1te, zavolejte n\xE1m na ${COMPANY.phone}.` }
    ],
    cta: { label: "Nav\u0161t\xEDvit web", url: `${SITE_URL}/horni-briza` }
  });
  await sendMail({ to: msg.email, subject: "Va\u0161i zpr\xE1vu jsme p\u0159ijali \u2013 F.X. CarWash", ...mail });
}

// src/controllers/contactController.ts
var sendContactEmail = async (req, res) => {
  const { email, telephone, message } = req.body;
  try {
    await sendContactToCompany({ email, telephone, message });
    sendContactAutoReply({ email, telephone, message }).catch(
      (err) => logger.warn({ err: err?.message, email }, "Automatickou odpov\u011B\u010F na kontaktn\xED formul\xE1\u0159 se nepoda\u0159ilo odeslat")
    );
    logger.info({ email }, "Kontaktn\xED formul\xE1\u0159 odesl\xE1n");
    res.status(200).json({ status: "success", message: "Zpr\xE1va byla \xFAsp\u011B\u0161n\u011B odesl\xE1na." });
  } catch (err) {
    logger.error({ err: err?.message }, "Chyba p\u0159i odes\xEDl\xE1n\xED kontaktn\xEDho e-mailu");
    res.status(500).json({ error: "Zpr\xE1vu se nepoda\u0159ilo odeslat. Zkuste to pros\xEDm znovu, nebo n\xE1m zavolejte." });
  }
};

// src/routes/contactRoutes.ts
var router8 = express8.Router();
router8.post("/", contactLimiter, validateRequest(contactSchema), sendContactEmail);
var contactRoutes_default = router8;

// src/server.ts
var app = express9();
app.set("trust proxy", 1);
app.use(helmet());
var ALLOWED_ORIGINS = (process.env.ALLOWED_ORIGINS || process.env.FRONTEND_URL || "").split(",").map((o) => o.trim()).filter(Boolean);
app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin || ALLOWED_ORIGINS.includes(origin)) {
        callback(null, true);
      } else {
        callback(new Error("CORS: origin nen\xED povolen"));
      }
    },
    credentials: true
  })
);
logger.info({ UPLOADS_DIR }, "serving uploads from");
app.use("/uploads", (_req, res, next) => {
  res.setHeader("Cross-Origin-Resource-Policy", "cross-origin");
  next();
}, express9.static(UPLOADS_DIR, {
  fallthrough: false,
  maxAge: "7d"
}));
app.use("/api", webhookRoutes_default);
app.use(express9.json({ limit: "10kb" }));
app.use(cookieParser());
app.use(express9.urlencoded({ extended: true, limit: "10kb" }));
app.use(spamLimiter);
app.use("/news", newsRoutes_default);
app.use("/auth", authRoutes_default);
app.use("/payment", paymentRoutes_default);
app.use("/nayax", nayaxRoutes_default);
app.use("/waitlist", waitlistRoutes_default);
app.use("/admin", adminRoutes_default);
app.use("/contact", contactRoutes_default);
app.get("/announcements/active", getActiveAnnouncement);
var PORT = process.env.PORT || 5001;
async function startServer() {
  try {
    await connectDB();
    const server = app.listen(PORT, () => {
      logger.info({ port: PORT }, "Server spu\u0161t\u011Bn");
    });
    process.on("unhandledRejection", (err) => {
      logger.error({ err }, "Unhandled Promise Rejection");
      server.close(async () => {
        await disconnectDB();
        process.exit(1);
      });
    });
    process.on("SIGTERM", async () => {
      logger.info("SIGTERM p\u0159ijat, ukon\u010Duji server...");
      server.close(async () => {
        await closeInvoiceBrowser();
        await disconnectDB();
        process.exit(0);
      });
    });
  } catch (error) {
    logger.error({ error }, "Nepoda\u0159ilo se spustit server");
    process.exit(1);
  }
}
startServer();
process.on("uncaughtException", async (err) => {
  logger.error({ err }, "Uncaught Exception");
  await disconnectDB();
  process.exit(1);
});
//# sourceMappingURL=server.js.map