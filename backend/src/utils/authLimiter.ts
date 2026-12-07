import rateLimit from "express-rate-limit";

export const spamLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 600,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    status: 429,
    message:
      "Příliš mnoho požadavků z této IP adresy, zkuste to prosím později.",
  },
  handler: (req, res, next, options) => {
    console.warn(`Rate limit překročen pro IP: ${req.ip}`);
    res.status(options.statusCode).json({ error: "Příliš mnoho požadavků. Zkuste to prosím za chvíli." });
  },
});

export const registerLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 5,
  message: { error: "Příliš mnoho pokusů, zkuste to prosím za 15 minut." },
});

export const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 8,
  skipSuccessfulRequests: true,
  message: { error: "Příliš mnoho pokusů, zkuste to prosím za 15 minut." },
});
export const orderLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  message: { error: "Příliš mnoho pokusů o platbu. Zkuste to prosím za 15 minut." },
});

export const requestResetLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 3,
  message: { error: "Příliš mnoho žádostí o e-mail. Zkuste to prosím za 15 minut." },
});

export const verifyCodeLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  message: { error: "Příliš mnoho pokusů, zkuste to prosím za 15 minut." },
});

export const newPasswordLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 5,
  message: { error: "Příliš mnoho pokusů, zkuste to prosím za 15 minut." },
});

export const contactLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 5,
  message: { error: "Příliš mnoho zpráv, zkuste to prosím za hodinu." },
});

/** Zkoušení slevových kódů a kódů dárkových karet – ochrana proti hádání. */
export const codeGuessLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 15,
  skipSuccessfulRequests: true,
  message: { error: "Příliš mnoho pokusů o zadání kódu. Zkuste to prosím za 15 minut." },
});
