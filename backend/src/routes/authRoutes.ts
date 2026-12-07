import express from "express";
import {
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
} from "../controllers/authController.js";
import { claimGiftCard, downloadGiftVoucher } from "../controllers/giftController.js";
import {
  registerSchema,
  loginSchema,
  newPasswordSchema,
  forgetPasswordSchema,
  resetPasswordSchema,
  updateProfileSchema,
  deleteAccountSchema,
  changePasswordSchema,
  claimCardSchema,
} from "@shared/index.js";
import { validateRequest } from "../middleware/validateRequest.js";
import { authMiddleware, softAuth } from "../middleware/authMiddleware.js";
import {
  registerLimiter,
  loginLimiter,
  requestResetLimiter,
  verifyCodeLimiter,
  newPasswordLimiter,
  codeGuessLimiter,
} from "../utils/authLimiter.js";

const router = express.Router();

router.post(
  "/register",
  registerLimiter,
  validateRequest(registerSchema),
  register,
);
router.post("/login", loginLimiter, validateRequest(loginSchema), login);
router.post("/logout", logout);
router.get("/me", softAuth, getMe);
router.patch("/profile", authMiddleware, validateRequest(updateProfileSchema), updateProfile);

router.post(
  "/email-verification",
  requestResetLimiter,
  validateRequest(forgetPasswordSchema),
  requestPasswordReset,
);
router.post(
  "/verify-reset-code",
  verifyCodeLimiter,
  validateRequest(resetPasswordSchema),
  verifyResetCode,
);
router.post(
  "/newPassword",
  newPasswordLimiter,
  validateRequest(newPasswordSchema),
  setNewPassword,
);
router.post("/change-password", newPasswordLimiter, authMiddleware, validateRequest(changePasswordSchema), changePassword);
router.post("/cards/claim", codeGuessLimiter, authMiddleware, validateRequest(claimCardSchema), claimGiftCard);
router.get("/cards/:number/voucher", authMiddleware, downloadGiftVoucher);
router.get("/export", authMiddleware, exportMyData);
router.post("/delete-account", newPasswordLimiter, authMiddleware, validateRequest(deleteAccountSchema), deleteAccount);

export default router;
