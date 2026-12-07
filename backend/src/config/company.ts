/** Údaje provozovatele – používají se v e-mailech, fakturách a dobropisech. */
export const COMPANY = {
  brand: "F.X. CarWash",
  legalName: "F.X. CarWash s.r.o.",
  street: "Žižkova 1125",
  zipCity: "252 62 Horoměřice",
  ico: "23579102",
  dic: "CZ23579102",
  register: "Zapsaná v obchodním rejstříku vedeném Městským soudem v Praze, oddíl C, vložka 429539",
  email: "sales@fxcarwash.cz",
  phone: "+420 603 159 572",
  phoneHref: "tel:+420603159572",
  washAddress: "K Černému mostu, 330 12 Horní Bříza",
  web: "www.fxcarwash.cz",
  /** Volitelně: bankovní účet na faktuře (např. „123456789/0100“). */
  bankAccount: process.env.INVOICE_BANK_ACCOUNT || "",
} as const;

/** Veřejná adresa webu – pro odkazy a obrázky v e-mailech (nesmí být localhost). */
export const SITE_URL = (process.env.PUBLIC_SITE_URL || "https://www.fxcarwash.cz").replace(/\/$/, "");

/** Adresa aplikace (přihlášení, účet) – v produkci shodná se SITE_URL. */
export const APP_URL = (process.env.FRONTEND_URL || SITE_URL).replace(/\/$/, "");
