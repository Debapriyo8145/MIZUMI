import express from "express";
import rateLimit from "express-rate-limit";
import { ingestEvents } from "../controllers/eventController.js";
import { optionalProtectCustomer } from "../middleware/customerAuthMiddleware.js";

const router = express.Router();
const eventLimiter = rateLimit({
    windowMs: 60 * 1000,
    limit: 60,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    message: { success: false, message: "Too many activity events. Please try again shortly." }
});

router.post("/", eventLimiter, optionalProtectCustomer, ingestEvents);
export default router;
