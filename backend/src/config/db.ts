import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { Pool } from "pg";
import { logger } from "../utils/logger.js";
const connectionString = process.env.DATABASE_URL;

const pool = new Pool({ connectionString });
// Přerušené nečinné spojení (restart databáze) nesmí shodit server – pool si otevře nové
pool.on("error", (err) => logger.warn({ err: err.message }, "Databáze přerušila nečinné spojení"));

const adapter = new PrismaPg(pool);

const prisma = new PrismaClient({
  adapter: adapter,

  log:
    process.env.NODE_ENV === "development"
      ? ["query", "error", "warn"]
      : ["error"],
});

const connectDB = async () => {
  try {
    await prisma.$connect();
    console.log("DB Connected via Prisma (using Postgres adapter)");
  } catch (error: unknown) {
    const err = error as Error;
    console.error(`Database connection error: ${err.message}`);
    process.exit(1);
  }
};

const disconnectDB = async () => {
  await prisma.$disconnect();
};

export { prisma, connectDB, disconnectDB };
