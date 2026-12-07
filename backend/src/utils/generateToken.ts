import jwt, { SignOptions } from "jsonwebtoken";
import { Response } from "express";

const cookieBase = () => {
  const isProd = process.env.NODE_ENV === "production";
  return {
    httpOnly: true,
    secure: isProd,
    sameSite: (isProd ? "lax" : "strict") as "lax" | "strict",
    ...(isProd && process.env.COOKIE_DOMAIN ? { domain: process.env.COOKIE_DOMAIN } : {}),
  };
};

/**
 * Vydá přihlašovací JWT do HttpOnly cookie. `tokenVersion` se zvýší při změně
 * hesla nebo zrušení účtu – tím se zneplatní všechna starší přihlášení.
 */
export const generateToken = (userId: string, tokenVersion: number, res: Response): string => {
  const secret = process.env.JWT_SECRET;
  if (!secret) throw new Error("JWT_SECRET není definován v .env souboru!");

  const expiresIn = (process.env.JWT_EXPIRES_IN || "30d") as SignOptions["expiresIn"];
  const token = jwt.sign({ id: userId, v: tokenVersion }, secret, { expiresIn });

  const days = parseInt(process.env.JWT_COOKIE_EXPIRES_IN || "30", 10);
  res.cookie("jwt", token, { ...cookieBase(), maxAge: days * 24 * 60 * 60 * 1000 });
  return token;
};

export const clearAuthCookie = (res: Response) => {
  res.cookie("jwt", "", { ...cookieBase(), expires: new Date(0) });
};
