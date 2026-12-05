import express from "express";
import { overview, updateTarget } from "../controllers/analyticsController.js";
import { salesAnalytics } from "../controllers/salesAnalyticsController.js";
import { customerAnalytics, customerPurchaseHistory } from "../controllers/customerAnalyticsController.js";
import { protectAdmin } from "../middleware/authMiddleware.js";

const router = express.Router();
router.get("/overview", protectAdmin, overview);
router.get("/sales", protectAdmin, salesAnalytics);
router.get("/customers", protectAdmin, customerAnalytics);
router.post("/customers/history", protectAdmin, customerPurchaseHistory);
router.put("/target", protectAdmin, updateTarget);
export default router;
