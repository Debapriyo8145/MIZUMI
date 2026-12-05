import express from "express";
import { overview, updateTarget } from "../controllers/analyticsController.js";
import { salesAnalytics } from "../controllers/salesAnalyticsController.js";
import { protectAdmin } from "../middleware/authMiddleware.js";

const router = express.Router();
router.get("/overview", protectAdmin, overview);
router.get("/sales", protectAdmin, salesAnalytics);
router.put("/target", protectAdmin, updateTarget);
export default router;
