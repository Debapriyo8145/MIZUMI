import express from "express";
import {
    getProductCategories,
    createProductCategory,
    updateProductCategory
} from "../controllers/productCategoryController.js";
import { protectAdmin } from "../middleware/authMiddleware.js";

const router = express.Router();

router.get("/", protectAdmin, getProductCategories);
router.post("/", protectAdmin, createProductCategory);
router.put("/:slug", protectAdmin, updateProductCategory);

export default router;
