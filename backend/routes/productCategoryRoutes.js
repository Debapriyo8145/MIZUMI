import express from "express";
import { getProductCategories } from "../controllers/productCategoryController.js";
import { protectAdmin } from "../middleware/authMiddleware.js";

const router = express.Router();

// Static read-only category catalogue. Category editing is intentionally disabled.
router.get("/", protectAdmin, getProductCategories);

export default router;
