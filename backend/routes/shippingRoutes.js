import express from "express";
import { getShippingSettings, updateShippingSettings, getPublicShippingPolicies } from "../controllers/shippingController.js";
import { protectAdmin } from "../middleware/authMiddleware.js";
import { estimateCheckoutShipping } from "../controllers/shippingQuoteController.js";

const router = express.Router();
router.get("/public", getPublicShippingPolicies);
router.post("/estimate", estimateCheckoutShipping);
router.get("/", protectAdmin, getShippingSettings);
router.put("/", protectAdmin, updateShippingSettings);

export default router;
