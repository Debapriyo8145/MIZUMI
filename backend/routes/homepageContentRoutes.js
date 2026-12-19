import express from "express";
import { protectAdmin } from "../middleware/authMiddleware.js";
import { getHomepageContent, updateHomepageContent } from "../controllers/homepageContentController.js";

const router = express.Router();
router.get("/", getHomepageContent);
router.put("/", protectAdmin, updateHomepageContent);
export default router;
