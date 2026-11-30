import express from "express";
import { getShippingSettings, updateShippingSettings } from "../controllers/shippingController.js";
import { protectAdmin } from "../middleware/authMiddleware.js";

const router = express.Router();
router.get("/", protectAdmin, getShippingSettings);
router.put("/", protectAdmin, updateShippingSettings);

export default router;
