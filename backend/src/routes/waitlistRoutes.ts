import express from "express";
import { joinWaitlist } from "../controllers/waitlistController.js";
import { authMiddleware } from "../middleware/authMiddleware.js";

const router = express.Router();

router.post("/join", authMiddleware, joinWaitlist);
// Rozesílání pořadníku je v administraci: POST /admin/waitlist/notify

export default router;
