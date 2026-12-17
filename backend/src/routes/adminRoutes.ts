import express from "express";
import { authMiddleware } from "../middleware/authMiddleware.js";
import { adminMiddleware } from "../middleware/adminMiddleware.js";
import { getNews, createNews, updateNews, deleteNews, uploadImages, seedLegacyNews } from "../controllers/adminController.js";
import {
  listOrders,
  getOrder,
  downloadInvoice,
  resendInvoice,
  retryFulfillment,
  updateShipping,
  updateOrderNote,
  refundOrder,
  settleRefundedCards,
  downloadCreditNote,
  downloadGiftVouchers,
} from "../controllers/admin/ordersController.js";
import { listPromoCodes, createPromoCode, updatePromoCode, deletePromoCode } from "../controllers/admin/promoController.js";
import { promoCodeSchema } from "@shared/index.js";
import { validateRequest } from "../middleware/validateRequest.js";
import {
  listCustomers,
  getCustomer,
  updateCustomer,
  assignCardToCustomer,
  listCards,
  adjustCredit,
  setCardStatus,
  importCards,
  reclaimCard,
} from "../controllers/admin/customersController.js";
import {
  getAdminStats,
  exportOrders,
  exportInvoices,
  exportCustomers,
  listAudit,
  listAnnouncements,
  createAnnouncement,
  updateAnnouncement,
  deleteAnnouncement,
} from "../controllers/admin/miscController.js";
import { listWaitlist, notifyWaitlist, removeWaitlistEntry } from "../controllers/waitlistController.js";

const router = express.Router();

router.use(authMiddleware, adminMiddleware);

// Přehled
router.get("/stats", getAdminStats);

// Objednávky
router.get("/orders", listOrders);
router.get("/orders/:id", getOrder);
router.get("/orders/:id/invoice", downloadInvoice);
router.get("/orders/:id/gift-vouchers", downloadGiftVouchers);
router.post("/orders/:id/resend-invoice", resendInvoice);
router.post("/orders/:id/fulfill", retryFulfillment);
router.post("/orders/:id/shipping", updateShipping);
router.patch("/orders/:id/note", updateOrderNote);
router.post("/orders/:id/refund", refundOrder);
router.post("/orders/:id/cards", settleRefundedCards);
router.get("/credit-notes/:id/pdf", downloadCreditNote);

// Zákazníci
router.get("/customers", listCustomers);
router.get("/customers/:id", getCustomer);
router.patch("/customers/:id", updateCustomer);
router.post("/customers/:id/assign-card", assignCardToCustomer);

// Karty
router.get("/cards", listCards);
router.post("/cards/import", importCards);
router.post("/cards/reclaim", reclaimCard);
router.post("/cards/:number/credit", adjustCredit);
router.post("/cards/:number/status", setCardStatus);

// Pořadník
router.get("/waitlist", listWaitlist);
router.post("/waitlist/notify", notifyWaitlist);
router.delete("/waitlist/:id", removeWaitlistEntry);

// Exporty
router.get("/export/orders.csv", exportOrders);
router.get("/export/invoices.csv", exportInvoices);
router.get("/export/customers.csv", exportCustomers);

// Audit log
router.get("/audit", listAudit);

// Slevové kódy
router.get("/promo-codes", listPromoCodes);
router.post("/promo-codes", validateRequest(promoCodeSchema), createPromoCode);
router.put("/promo-codes/:id", validateRequest(promoCodeSchema), updatePromoCode);
router.delete("/promo-codes/:id", deletePromoCode);

// Oznámení na webu
router.get("/announcements", listAnnouncements);
router.post("/announcements", createAnnouncement);
router.put("/announcements/:id", updateAnnouncement);
router.delete("/announcements/:id", deleteAnnouncement);

// Novinky
router.get("/news", getNews);
router.post("/news/seed", seedLegacyNews);
router.post("/news/upload", uploadImages);
router.post("/news", createNews);
router.put("/news/:id", updateNews);
router.delete("/news/:id", deleteNews);

export default router;
