import { Request } from "express";
import { prisma } from "../config/db.js";
import { logger } from "./logger.js";

/**
 * Záznam akce administrátora (kdo, co, nad čím). Selhání zápisu nikdy neshodí
 * samotnou akci – jen se zaloguje.
 */
export async function logAudit(
  req: Request,
  action: string,
  entityType?: string | null,
  entityId?: string | null,
  details?: Record<string, unknown>,
) {
  try {
    await prisma.auditLog.create({
      data: {
        actorId: req.user?.id ?? null,
        actorEmail: req.user?.email ?? null,
        action,
        entityType: entityType ?? null,
        entityId: entityId ?? null,
        details: (details ?? undefined) as any,
      },
    });
  } catch (err) {
    logger.warn({ err, action }, "Audit log: zápis selhal");
  }
}
