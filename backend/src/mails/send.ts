import { resend } from "../utils/mailer.js";
import { COMPANY } from "../config/company.js";
import { logger } from "../utils/logger.js";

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
  const from = process.env.EMAIL_FROM;
  if (!from) throw new Error("EMAIL_FROM není nastaven");

  const senderName = opts.kind === "system" ? `${COMPANY.brand} – systém` : COMPANY.brand;

  const { data, error } = await resend.emails.send({
    from: `${senderName} <${from}>`,
    to: opts.to,
    subject: opts.subject,
    html: opts.html,
    text: opts.text,
    replyTo: opts.replyTo ?? (opts.kind === "system" ? undefined : COMPANY.email),
    attachments: opts.attachments,
  });

  if (error) {
    logger.error({ error, subject: opts.subject }, "Resend odmítl e-mail");
    throw new Error(`E-mail se nepodařilo odeslat: ${error.message}`);
  }
  return data;
}

/** Adresa provozovatele pro interní upozornění. */
export const companyInbox = () => process.env.FXCARWASH_EMAIL || COMPANY.email;
