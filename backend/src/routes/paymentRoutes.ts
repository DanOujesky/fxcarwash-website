import express from "express";
import { paymentSchema } from "@shared/index.js";
import { payment, getOrderBySession, previewPromo } from "../controllers/paymentController.js";
import { validateRequest } from "../middleware/validateRequest.js";
import { authMiddleware } from "../middleware/authMiddleware.js";
import { codeGuessLimiter, orderLimiter } from "../utils/authLimiter.js";

const router = express.Router();

router.post(
  "/create-checkout-session",
  orderLimiter,
  authMiddleware,
  validateRequest(paymentSchema),
  payment,
);

router.post("/promo", codeGuessLimiter, authMiddleware, previewPromo);

router.get("/order-by-session/:sessionId", authMiddleware, getOrderBySession);

export default router;
