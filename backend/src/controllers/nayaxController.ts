import { Response, Request } from "express";
import { prisma } from "../config/db.js";
import { getCardBalance, setCardStatusInNayax } from "../services/nayaxService.js";
import { logger } from "../utils/logger.js";

/**
 * Načte aktuální zůstatky karet z Nayaxu. Karty dohledáváme podle jejich
 * identifikátoru (ne podle e-mailu) – funguje i po změně e-mailu v profilu.
 */
export const refreshCards = async (req: Request, res: Response) => {
  const userId = req.user?.id;
  if (!userId) return res.status(401).json({ error: "Nejste přihlášeni." });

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
      } catch (error: any) {
        logger.warn({ userId, card: card.number, error: error?.message }, "Nayax: zůstatek karty se nepodařilo načíst");
      }
    }),
  );

  return res.json({ cards });
};

export const toggleCardStatus = async (req: Request, res: Response) => {
  try {
    const cardNumber = String(req.params.cardNumber);
    const userId = req.user?.id;

    if (!/^\d{1,20}$/.test(cardNumber)) {
      return res.status(400).json({ error: "Neplatné číslo karty." });
    }

    const card = await prisma.card.findUnique({ where: { number: cardNumber } });
    if (!card || !userId || card.userId !== userId) {
      return res.status(404).json({ error: "Karta nenalezena." });
    }
    if (card.status !== "ASSIGNED" && card.status !== "BLOCKED") {
      return res.status(400).json({ error: "Stav této karty nelze změnit. Kontaktujte nás prosím." });
    }

    const activate = card.status === "BLOCKED";
    await setCardStatusInNayax(card.identifier, activate);

    const updated = await prisma.card.update({
      where: { number: cardNumber },
      data: { status: activate ? "ASSIGNED" : "BLOCKED" },
    });
    logger.info({ cardNumber, newStatus: updated.status }, "Stav karty změněn zákazníkem");

    res.json({ message: activate ? "Karta byla odblokována." : "Karta byla zablokována.", newStatus: updated.status });
  } catch (error: any) {
    logger.error({ error: error?.message }, "Chyba při změně stavu karty");
    res.status(500).json({ error: "Stav karty se nepodařilo změnit. Zkuste to prosím znovu." });
  }
};
