import express from "express";
import rateLimit from "express-rate-limit";
import { subscribeNewsletter } from "../controllers/newsletterController.js";

const router = express.Router();

const newsletterLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 5,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
        success: false,
        message: "Too many subscription attempts. Please try again in 15 minutes."
    }
});

router.post("/", newsletterLimiter, subscribeNewsletter);

export default router;
