import { Request, Response } from "express";
import bcrypt from "bcrypt";
import crypto from "crypto";
import { prisma } from "../config/db.js";
import { clearAuthCookie, generateToken } from "../utils/generateToken.js";
import { logger } from "../utils/logger.js";
import {
  sendAccountDeletedEmail,
  sendPasswordChangedEmail,
  sendPasswordResetCode,
  sendWelcomeEmail,
} from "../mails/accountMails.js";
import { updateCardHolderInNayax } from "../services/nayaxService.js";

const RESET_CODE_TTL_MS = 10 * 60 * 1000;
const MAX_RESET_ATTEMPTS = 5;

const GENERIC_CODE_ERROR = "Kód je neplatný nebo vypršel. Vyžádejte si prosím nový.";

/** Vyhledání účtu bez ohledu na velikost písmen v e-mailu (starší účty). */
const findByEmail = (email: string) =>
  prisma.user.findFirst({
    where: { email: { equals: email.trim(), mode: "insensitive" }, deletedAt: null },
  });

const safeEqual = (a: string, b: string) => {
  const ba = Buffer.from(a);
  const bb = Buffer.from(b);
  return ba.length === bb.length && crypto.timingSafeEqual(ba, bb);
};

/**
 * Ověření kódu pro obnovu hesla. Po 5 chybných pokusech se kód zneplatní
 * (ochrana proti zkoušení kódů z více IP adres).
 */
async function checkResetCode(email: string, code: string) {
  const user = await findByEmail(email);
  if (!user || !user.resetCode || !user.resetCodeExpiration) return { ok: false as const };

  if (new Date() > user.resetCodeExpiration || user.resetAttempts >= MAX_RESET_ATTEMPTS) {
    return { ok: false as const };
  }

  if (!safeEqual(user.resetCode, String(code))) {
    const attempts = user.resetAttempts + 1;
    await prisma.user.update({
      where: { id: user.id },
      data: attempts >= MAX_RESET_ATTEMPTS ? { resetAttempts: attempts, resetCode: null, resetCodeExpiration: null } : { resetAttempts: attempts },
    });
    return { ok: false as const };
  }
  return { ok: true as const, user };
}

const verifyResetCode = async (req: Request, res: Response) => {
  const { email, code } = req.body;
  const result = await checkResetCode(email, code);
  if (!result.ok) return res.status(400).json({ error: GENERIC_CODE_ERROR, valid: false });
  res.status(200).json({ status: "success", valid: true });
};

const setNewPassword = async (req: Request, res: Response) => {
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
      tokenVersion: { increment: 1 },
    },
  });

  sendPasswordChangedEmail(user).catch((err) => logger.warn({ err: err?.message }, "E-mail o změně hesla se nepodařilo odeslat"));

  res.status(200).json({ status: "success", message: "Heslo bylo úspěšně změněno" });
};

/** Změna hesla v profilu – ostatní přihlášení se odhlásí, aktuální zůstane. */
const changePassword = async (req: Request, res: Response) => {
  const userId = req.user?.id;
  if (!userId) return res.status(401).json({ error: "Nejste přihlášeni." });
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) return res.status(404).json({ error: "Účet nenalezen." });

  const valid = await bcrypt.compare(String(req.body.currentPassword ?? ""), user.password);
  if (!valid) return res.status(400).json({ error: "Současné heslo není správné.", field: "currentPassword" });

  const updated = await prisma.user.update({
    where: { id: userId },
    data: { password: await bcrypt.hash(req.body.newPassword, 10), tokenVersion: { increment: 1 }, resetCode: null, resetAttempts: 0 },
  });
  generateToken(updated.id, updated.tokenVersion, res);
  sendPasswordChangedEmail(updated).catch((err) => logger.warn({ err: err?.message }, "E-mail o změně hesla se nepodařilo odeslat"));
  res.json({ status: "success", message: "Heslo bylo změněno. Na ostatních zařízeních jste byli odhlášeni." });
};

const requestPasswordReset = async (req: Request, res: Response) => {
  const { email } = req.body;
  const genericOk = { status: "success", message: "Pokud je e-mail registrován, poslali jsme na něj ověřovací kód." };

  const user = await findByEmail(email);
  if (!user) return res.status(200).json(genericOk);

  const resetCode = crypto.randomInt(100000, 1000000).toString();
  await prisma.user.update({
    where: { id: user.id },
    data: { resetCode, resetCodeExpiration: new Date(Date.now() + RESET_CODE_TTL_MS), resetAttempts: 0 },
  });

  try {
    await sendPasswordResetCode(user, resetCode);
    res.status(200).json(genericOk);
  } catch (err: any) {
    logger.error({ err: err?.message }, "Kód pro obnovu hesla se nepodařilo odeslat");
    res.status(500).json({ error: "Ověřovací e-mail se nepodařilo odeslat. Zkuste to prosím znovu." });
  }
};

const register = async (req: Request, res: Response) => {
  const { firstName, lastName, email, password, marketingConsent } = req.body;

  const userExists = await findByEmail(email);
  if (userExists) {
    return res.status(400).json({ error: "Účet s tímto e-mailem už existuje. Zkuste se přihlásit nebo si obnovte heslo." });
  }

  const hashedPassword = await bcrypt.hash(password, 10);
  const newUser = await prisma.user.create({
    data: { firstName, lastName, email, password: hashedPassword, marketingConsent: !!marketingConsent },
  });

  sendWelcomeEmail(newUser).catch((err) => logger.warn({ err: err?.message }, "Uvítací e-mail se nepodařilo odeslat"));

  res.status(201).json({ status: "success", data: { user: { email: newUser.email } } });
};

const login = async (req: Request, res: Response) => {
  const { email, password } = req.body;
  const user = await findByEmail(email);

  // Stejná odpověď pro neexistující účet i špatné heslo
  const valid = user ? await bcrypt.compare(password, user.password) : false;
  if (!user || !valid) {
    return res.status(401).json({ error: "Nesprávný e-mail nebo heslo." });
  }

  generateToken(user.id, user.tokenVersion, res);
  res.status(200).json({ status: "success", data: { user: { id: user.id, email: user.email } } });
};

const logout = async (_req: Request, res: Response) => {
  clearAuthCookie(res);
  res.status(200).json({ status: "success", message: "Odhlášení proběhlo úspěšně." });
};

const getMe = (req: Request, res: Response) => {
  res.setHeader("Cache-Control", "no-store");
  res.status(200).json({ status: "success", user: req.user });
};

const updateProfile = async (req: Request, res: Response) => {
  const userId = req.user?.id;
  if (!userId) return res.status(401).json({ error: "Nejste přihlášeni." });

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
    companyCity,
  } = req.body;

  const emailChanged = !!email && email !== req.user?.email;
  if (emailChanged) {
    const existing = await findByEmail(email);
    if (existing && existing.id !== userId) {
      return res.status(409).json({ error: "Tento e-mail už používá jiný účet." });
    }
  }

  const updated = await prisma.user.update({
    where: { id: userId },
    data: {
      firstName,
      lastName,
      ...(email ? { email } : {}),
      phone,
      address,
      city,
      zipCode,
      country,
      ...(typeof marketingConsent === "boolean" ? { marketingConsent } : {}),
      companyName,
      companyICO,
      companyDIC,
      companyAddress,
      companyZipCode,
      companyCity,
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
      companyCity: true,
    },
  });

  // Držitel karty v Nayaxu musí odpovídat profilu (jméno, e-mail, telefon)
  const holderChanged =
    emailChanged ||
    (firstName && firstName !== req.user?.firstName) ||
    (lastName && lastName !== req.user?.lastName) ||
    (phone !== undefined && phone !== req.user?.phone);
  if (holderChanged) {
    const cards = await prisma.card.findMany({ where: { userId } });
    if (emailChanged) await prisma.card.updateMany({ where: { userId }, data: { email: updated.email } });
    for (const card of cards) {
      updateCardHolderInNayax(card, updated).catch((err) =>
        logger.warn({ err: err?.message, card: card.number }, "Aktualizace držitele karty v Nayaxu selhala"),
      );
    }
  }

  res.status(200).json({ status: "success", user: updated });
};

/** Export osobních údajů (GDPR – právo na přístup / přenositelnost). */
const exportMyData = async (req: Request, res: Response) => {
  const userId = req.user?.id;
  if (!userId) return res.status(401).json({ error: "Nejste přihlášeni." });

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
          items: { select: { name: true, quantity: true, price: true, credit: true, cardNumber: true } },
        },
      },
    },
  });

  res.setHeader("Content-Disposition", `attachment; filename="fxcarwash-moje-udaje.json"`);
  res.setHeader("Cache-Control", "no-store");
  res.json({ exportedAt: new Date().toISOString(), ...user });
};

/** Zrušení účtu: anonymizace osobních údajů (faktury zůstávají kvůli zákonné archivaci). */
const deleteAccount = async (req: Request, res: Response) => {
  const userId = req.user?.id;
  if (!userId) return res.status(401).json({ error: "Nejste přihlášeni." });

  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) return res.status(404).json({ error: "Účet nenalezen." });
  if (user.role === "ADMIN") return res.status(400).json({ error: "Administrátorský účet nelze zrušit tímto způsobem." });

  const valid = await bcrypt.compare(String(req.body.password ?? ""), user.password);
  if (!valid) return res.status(400).json({ error: "Nesprávné heslo." });

  const original = { firstName: user.firstName, email: user.email };
  const randomPassword = await bcrypt.hash(crypto.randomBytes(32).toString("hex"), 10);

  await prisma.$transaction([
    prisma.user.update({
      where: { id: userId },
      data: {
        firstName: "Smazaný",
        lastName: "účet",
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
        deletedAt: new Date(),
        tokenVersion: { increment: 1 },
      },
    }),
    prisma.card.updateMany({ where: { userId }, data: { email: null } }),
    prisma.cardWaitlist.deleteMany({ where: { OR: [{ userId }, { email: original.email }] } }),
  ]);

  clearAuthCookie(res);
  sendAccountDeletedEmail(original).catch((err) => logger.warn({ err: err?.message }, "E-mail o zrušení účtu se nepodařilo odeslat"));
  logger.info({ userId }, "Účet zrušen a anonymizován");
  res.json({ status: "success" });
};

export {
  register,
  login,
  logout,
  getMe,
  updateProfile,
  requestPasswordReset,
  verifyResetCode,
  setNewPassword,
  exportMyData,
  deleteAccount,
  changePassword,
};
