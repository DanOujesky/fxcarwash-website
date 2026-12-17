import { resend } from "../utils/mailer.js";
import { COMPANY } from "../config/company.js";
import { logger } from "../utils/logger.js";
import crypto from "crypto";
import fs from "fs";
import path from "path";

type Attachment = { filename: string; content: Buffer };

/**
 * Odeslání e-mailu přes Resend. Na rozdíl od přímého volání `resend.emails.send`
 * vyhodí chybu, když Resend odeslání odmítne (Resend chyby nevyhazuje, jen je vrací).
 */
export async function sendMail(opts: {
  to: string | string[];
  subject: string;
  html: string;
  text: string;
  replyTo?: string;
  attachments?: Attachment[];
  /** "system" = interní upozornění pro provozovatele */
  kind?: "customer" | "system";
}) {
  // Náhled bez odeslání (scripts/preview-mails.ts): e-mail a přílohy se uloží do složky
  const previewDir = process.env.MAIL_PREVIEW_DIR;
  if (previewDir) return savePreview(previewDir, opts);

  const from = process.env.EMAIL_FROM;
  if (!from) throw new Error("EMAIL_FROM není nastaven");

  const senderName = opts.kind === "system" ? `${COMPANY.brand} – systém` : COMPANY.brand;

  const payload = {
    from: `${senderName} <${from}>`,
    to: opts.to,
    subject: opts.subject,
    html: opts.html,
    text: opts.text,
    replyTo: opts.replyTo ?? (opts.kind === "system" ? undefined : COMPANY.email),
    attachments: opts.attachments,
  };

  // Krátký výpadek nebo limit Resendu zkusíme znovu; díky klíči se e-mail nikdy nepošle dvakrát
  const idempotencyKey = crypto.randomUUID();
  let { data, error } = await resend.emails.send(payload, { idempotencyKey });
  for (const delay of [1_000, 4_000]) {
    if (!error || (error.statusCode && error.statusCode !== 429 && error.statusCode < 500)) break;
    await new Promise((resolve) => setTimeout(resolve, delay));
    ({ data, error } = await resend.emails.send(payload, { idempotencyKey }));
  }

  if (error) {
    logger.error({ error, subject: opts.subject }, "Resend odmítl e-mail");
    throw new Error(`E-mail se nepodařilo odeslat: ${error.message}`);
  }
  return data;
}

/** Adresa provozovatele pro interní upozornění. */
export const companyInbox = () => process.env.FXCARWASH_EMAIL || COMPANY.email;

/** Seznam e-mailů uložených v režimu náhledu (MAIL_PREVIEW_DIR). */
export const previewLog: { file: string; to: string; subject: string; kind: string; attachments: string[] }[] = [];

function savePreview(dir: string, opts: { to: string | string[]; subject: string; html: string; attachments?: Attachment[]; kind?: string }) {
  fs.mkdirSync(dir, { recursive: true });
  const n = String(previewLog.length + 1).padStart(2, "0");
  const slug = opts.subject
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 50);
  const file = `${n}-${slug}.html`;
  fs.writeFileSync(path.join(dir, file), opts.html);
  const attachments = (opts.attachments ?? []).map((a) => {
    const name = `${n}-${a.filename}`;
    fs.writeFileSync(path.join(dir, name), a.content);
    return name;
  });
  previewLog.push({ file, to: ([] as string[]).concat(opts.to).join(", "), subject: opts.subject, kind: opts.kind ?? "customer", attachments });
  return { id: `preview-${n}` };
}
