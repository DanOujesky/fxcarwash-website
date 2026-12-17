import "dotenv/config";
import express from "express";
import helmet from "helmet";
import cors from "cors";
import cookieParser from "cookie-parser";
import { spamLimiter } from "./utils/authLimiter.js";
import { logger } from "./utils/logger.js";
import { UPLOADS_DIR } from "./utils/uploads.js";
import newsRoutes from "./routes/newsRoutes.js";
import authRoutes from "./routes/authRoutes.js";
import paymentRoutes from "./routes/paymentRoutes.js";
import webhookRoutes from "./routes/webhookRoutes.js";
import nayaxRoutes from "./routes/nayaxRoutes.js";
import waitlistRoutes from "./routes/waitlistRoutes.js";
import adminRoutes from "./routes/adminRoutes.js";
import contactRoutes from "./routes/contactRoutes.js";
import { getActiveAnnouncement } from "./controllers/admin/miscController.js";
import { closeInvoiceBrowser } from "./services/invoiceService.js";
import { startOrderRecovery } from "./services/orderProcessing.js";
import { connectDB, disconnectDB } from "./config/db.js";

const app = express();

app.set("trust proxy", 1);
app.use(helmet());
const ALLOWED_ORIGINS = (process.env.ALLOWED_ORIGINS || process.env.FRONTEND_URL || "")
  .split(",")
  .map((o) => o.trim())
  .filter(Boolean);

app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin || ALLOWED_ORIGINS.includes(origin)) {
        callback(null, true);
      } else {
        callback(new Error("CORS: origin není povolen"));
      }
    },
    credentials: true,
  }),
);

logger.info({ UPLOADS_DIR }, "serving uploads from");
app.use("/uploads", (_req, res, next) => {
  res.setHeader("Cross-Origin-Resource-Policy", "cross-origin");
  next();
}, express.static(UPLOADS_DIR, {
  fallthrough: false,
  maxAge: "7d",
}));
app.use("/api", webhookRoutes);

app.use(express.json({ limit: "10kb" }));
app.use(cookieParser());
app.use(express.urlencoded({ extended: true, limit: "10kb" }));

app.use(spamLimiter);

app.use("/news", newsRoutes);
app.use("/auth", authRoutes);
app.use("/payment", paymentRoutes);
app.use("/nayax", nayaxRoutes);
app.use("/waitlist", waitlistRoutes);
app.use("/admin", adminRoutes);
app.use("/contact", contactRoutes);
app.get("/announcements/active", getActiveAnnouncement);

const PORT = process.env.PORT || 5001;

async function startServer() {
  try {
    await connectDB();
    const server = app.listen(PORT, () => {
      logger.info({ port: PORT }, "Server spuštěn");
    });

    const stopOrderRecovery = startOrderRecovery();

    process.on("unhandledRejection", (err) => {
      logger.error({ err }, "Unhandled Promise Rejection");
      server.close(async () => {
        await disconnectDB();
        process.exit(1);
      });
    });

    process.on("SIGTERM", async () => {
      logger.info("SIGTERM přijat, ukončuji server...");
      stopOrderRecovery();
      server.close(async () => {
        await closeInvoiceBrowser();
        await disconnectDB();
        process.exit(0);
      });
    });
  } catch (error) {
    logger.error({ error }, "Nepodařilo se spustit server");
    process.exit(1);
  }
}

startServer();

process.on("uncaughtException", async (err) => {
  logger.error({ err }, "Uncaught Exception");
  await disconnectDB();
  process.exit(1);
});
