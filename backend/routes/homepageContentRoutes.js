import express from "express";
import { protectAdmin } from "../middleware/authMiddleware.js";
import { getHomepageContent, updateHomepageContent, uploadHomepageMediaThumbnail } from "../controllers/homepageContentController.js";
import uploadProductImageMiddleware from "../middleware/imageUpload.js";
import { handleImageUpload } from "../middleware/handleImageUpload.js";

const router = express.Router();
router.get("/", getHomepageContent);
router.post("/media-image", protectAdmin, handleImageUpload(uploadProductImageMiddleware.single("image")), uploadHomepageMediaThumbnail);
router.put("/", protectAdmin, updateHomepageContent);
export default router;
