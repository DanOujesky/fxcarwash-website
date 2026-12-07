import { Request, Response } from "express";
import { logger } from "../utils/logger.js";
import { sendContactAutoReply, sendContactToCompany } from "../mails/contactMails.js";

export const sendContactEmail = async (req: Request, res: Response) => {
  const { email, telephone, message } = req.body as { email: string; telephone: string; message: string };

  try {
    // Všechny hodnoty se v šabloně escapují (žádné vkládání HTML do e-mailu).
    await sendContactToCompany({ email, telephone, message });
    sendContactAutoReply({ email, telephone, message }).catch((err) =>
      logger.warn({ err: err?.message, email }, "Automatickou odpověď na kontaktní formulář se nepodařilo odeslat"),
    );
    logger.info({ email }, "Kontaktní formulář odeslán");
    res.status(200).json({ status: "success", message: "Zpráva byla úspěšně odeslána." });
  } catch (err: any) {
    logger.error({ err: err?.message }, "Chyba při odesílání kontaktního e-mailu");
    res.status(500).json({ error: "Zprávu se nepodařilo odeslat. Zkuste to prosím znovu, nebo nám zavolejte." });
  }
};
