import jwt from "jsonwebtoken";
import { prisma } from "../config/db.js";
import { Request, Response, NextFunction } from "express";

const userSelect = {
  id: true,
  firstName: true,
  lastName: true,
  email: true,
  role: true,
  cards: { orderBy: { assignedAt: "asc" as const } },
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
  deletedAt: true,
};

const readToken = (req: Request): string | undefined => {
  if (req.headers.authorization?.startsWith("Bearer ")) return req.headers.authorization.split(" ")[1];
  return req.cookies?.jwt || undefined;
};

/** Ověří token a vrátí uživatele, nebo null (neplatný, zneplatněný nebo smazaný účet). */
async function resolveUser(token: string) {
  const decoded = jwt.verify(token, process.env.JWT_SECRET as string) as { id: string; v?: number };
  const user = await prisma.user.findUnique({ where: { id: decoded.id }, select: userSelect });
  if (!user || user.deletedAt) return null;
  if ((decoded.v ?? 0) !== user.tokenVersion) return null;
  const { tokenVersion: _tv, deletedAt: _d, ...publicUser } = user;
  return publicUser;
}

export const authMiddleware = async (req: Request, res: Response, next: NextFunction) => {
  const token = readToken(req);
  if (!token) return res.status(401).json({ error: "Nejste přihlášeni." });

  try {
    const user = await resolveUser(token);
    if (!user) return res.status(401).json({ error: "Přihlášení vypršelo. Přihlaste se prosím znovu." });
    req.user = user as any;
    next();
  } catch {
    return res.status(401).json({ error: "Přihlášení vypršelo. Přihlaste se prosím znovu." });
  }
};

export const softAuth = async (req: Request, _res: Response, next: NextFunction) => {
  const token = readToken(req);
  if (!token) {
    req.user = null;
    return next();
  }
  try {
    req.user = ((await resolveUser(token)) as any) ?? null;
  } catch {
    req.user = null;
  }
  next();
};
