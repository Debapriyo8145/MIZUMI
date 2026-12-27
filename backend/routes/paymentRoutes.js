import express from "express";
import rateLimit from "express-rate-limit";
import { verifyRazorpayPayment, handleRazorpayWebhook } from "../controllers/paymentController.js";
const router = express.Router();
const verifyLimiter = rateLimit({
    windowMs: 15 * 60 * 1000, limit: 20,
    standardHeaders: "draft-8", legacyHeaders: false,
    message: { success: false, message: "Too many payment verification attempts. Please try again later." }
});
router.post("/razorpay/verify", verifyLimiter, verifyRazorpayPayment);
router.post("/razorpay/webhook", handleRazorpayWebhook);
export default router;
