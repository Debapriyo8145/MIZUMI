import express from "express";
import rateLimit from "express-rate-limit";
import { ingestEvents } from "../controllers/eventController.js";
import { optionalProtectCustomer, protectCustomer } from "../middleware/customerAuthMiddleware.js";
import { getMyIntelligence, linkMyVisitorIdentity } from "../controllers/customerIntelligenceController.js";

const router = express.Router();
const profileLimiter = rateLimit({
    windowMs: 60 * 1000,
    limit: 15,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    message: { success: false, message: "Too many profile refresh requests. Please try again shortly." }
});

const eventLimiter = rateLimit({
    windowMs: 60 * 1000,
    limit: 60,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    message: { success: false, message: "Too many activity events. Please try again shortly." }
});

router.post("/", eventLimiter, optionalProtectCustomer, ingestEvents);
router.get("/profile", profileLimiter, protectCustomer, getMyIntelligence);
router.post("/profile/link", eventLimiter, protectCustomer, linkMyVisitorIdentity);
export default router;
