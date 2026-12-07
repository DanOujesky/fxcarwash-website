import { Request, Response } from "express";
import { prisma } from "../config/db.js";
import { logger } from "../utils/logger.js";
import { sendWaitlistAvailableEmail } from "../mails/orderMails.js";
import { logAudit } from "../utils/audit.js";

export const joinWaitlist = async (req: Request, res: Response) => {
  if (!req.user?.email) return res.status(401).json({ error: "Nejste přihlášeni." });

  const { email, firstName, lastName, id: userId } = req.user as { email: string; firstName: string; lastName: string; id: string };

  try {
    const existing = await prisma.cardWaitlist.findUnique({ where: { email } });
    if (existing) {
      return res.status(200).json({ message: "V pořadníku už jste. Jakmile budou karty skladem, napíšeme Vám.", alreadyJoined: true });
    }
    await prisma.cardWaitlist.create({ data: { email, firstName, lastName, userId } });
    logger.info({ email }, "Uživatel přidán do pořadníku na karty");
    return res.status(201).json({ message: "Zapsali jsme Vás do pořadníku. Jakmile budou karty skladem, napíšeme Vám." });
  } catch (error) {
    logger.error({ error, email }, "Chyba při přidávání do pořadníku");
    return res.status(500).json({ error: "Do pořadníku se nepodařilo zapsat. Zkuste to prosím znovu." });
  }
};

/* ------------------------------ administrace ------------------------------ */

export const listWaitlist = async (_req: Request, res: Response) => {
  const entries = await prisma.cardWaitlist.findMany({ orderBy: { createdAt: "asc" } });
  res.json({ entries });
};

export const notifyWaitlist = async (req: Request, res: Response) => {
  try {
    const waitlist = await prisma.cardWaitlist.findMany();
    if (waitlist.length === 0) return res.status(200).json({ message: "Pořadník je prázdný.", sent: 0, errors: [] });

    let sent = 0;
    const errors: string[] = [];
    const sentIds: string[] = [];

    for (const entry of waitlist) {
      try {
        await sendWaitlistAvailableEmail(entry);
        sent++;
        sentIds.push(entry.id);
      } catch (err: any) {
        logger.error({ err: err?.message, email: entry.email }, "E-mail z pořadníku se nepodařilo odeslat");
        errors.push(entry.email);
      }
    }

    // Z pořadníku odebereme jen ty, kterým e-mail opravdu odešel
    await prisma.cardWaitlist.deleteMany({ where: { id: { in: sentIds } } });
    await logAudit(req, "waitlist.notify", "waitlist", null, { sent, failed: errors.length });

    return res.status(200).json({
      message: errors.length ? `Odesláno ${sent} e-mailů, ${errors.length} se nepodařilo odeslat.` : `Odesláno ${sent} e-mailů.`,
      sent,
      errors,
    });
  } catch (error) {
    logger.error({ error }, "Chyba při rozesílání pořadníku");
    return res.status(500).json({ error: "Chyba serveru" });
  }
};

export const removeWaitlistEntry = async (req: Request, res: Response) => {
  await prisma.cardWaitlist.deleteMany({ where: { id: String(req.params.id) } });
  await logAudit(req, "waitlist.remove", "waitlist", String(req.params.id));
  res.json({ success: true });
};
