import { Request, Response } from "express";
import { prisma } from "../config/db.js";
import { logger } from "../utils/logger.js";
import { logAudit } from "../utils/audit.js";
import { normalizeClaimCode } from "../services/orderService.js";
import { renderGiftVoucherPdf } from "../services/invoiceService.js";
import { updateCardHolderInNayax } from "../services/nayaxService.js";
import { sendGiftClaimedEmail } from "../mails/orderMails.js";

const INVALID = "Číslo karty nebo kód pro převzetí nesedí. Zkontrolujte je prosím podle dárkového poukazu.";

/** Obdarovaný si přidá dárkovou kartu do svého účtu (číslo karty + kód z poukazu). */
export const claimGiftCard = async (req: Request, res: Response) => {
  const user = req.user;
  if (!user?.id) return res.status(401).json({ error: "Nejste přihlášeni." });
  const uid: string = user.id;

  const number = String(req.body.number ?? "").replace(/\s+/g, "");
  const code = normalizeClaimCode(req.body.code);
  const card = await prisma.card.findUnique({ where: { number } });
  if (!card || !card.claimCode || card.claimCode !== code) return res.status(400).json({ error: INVALID });
  if (card.status === "LOST") return res.status(400).json({ error: "Tato karta je vedená jako ztracená. Kontaktujte nás prosím." });
  if (card.userId === uid) {
    await prisma.card.update({ where: { id: card.id }, data: { claimCode: null } });
    return res.json({ status: "success", message: "Tuto kartu už máte ve svém účtu." });
  }

  const previousOwnerId = card.userId;
  const updated = await prisma.$transaction(async (tx) => {
    const c = await tx.card.update({
      where: { id: card.id },
      data: { userId: uid, email: user.email, claimCode: null, assignedAt: new Date() },
    });
    await tx.creditLog.create({
      data: {
        cardId: card.id,
        userId: uid,
        amount: 0,
        balanceAfter: card.credit,
        type: "TRANSFER",
        reason: "Převzetí dárkové karty",
      },
    });
    return c;
  });

  updateCardHolderInNayax(updated, user as any).catch((err) =>
    logger.warn({ err: err?.message, card: card.number }, "Aktualizace držitele dárkové karty v Nayaxu selhala"),
  );
  await logAudit(req, "card.gift_claim", "card", card.number, { from: previousOwnerId, to: uid });

  if (previousOwnerId) {
    const giver = await prisma.user.findUnique({ where: { id: previousOwnerId }, select: { firstName: true, email: true, deletedAt: true } });
    if (giver && !giver.deletedAt) {
      sendGiftClaimedEmail(giver, card).catch((err) => logger.warn({ err: err?.message }, "E-mail o předání dárku se nepodařilo odeslat"));
    }
  }

  logger.info({ card: card.number, userId: uid }, "Dárková karta převzata");
  res.json({ status: "success", message: `Karta č. ${card.number} je ve Vašem účtu.` });
};

/** Dárkový poukaz k vytištění – jen pro majitele karty, dokud ji obdarovaný nepřevzal. */
export const downloadGiftVoucher = async (req: Request, res: Response) => {
  const userId = req.user?.id;
  if (!userId) return res.status(401).json({ error: "Nejste přihlášeni." });
  const card = await prisma.card.findUnique({ where: { number: String(req.params.number) } });
  if (!card || card.userId !== userId || !card.giftTo) return res.status(404).json({ error: "Poukaz nenalezen." });
  const pdf = await renderGiftVoucherPdf([card]);
  res.setHeader("Content-Type", "application/pdf");
  res.setHeader("Content-Disposition", `attachment; filename="darkovy-poukaz-${card.number}.pdf"`);
  res.setHeader("Cache-Control", "no-store");
  res.send(pdf);
};
