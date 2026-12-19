import express from "express";
import multer from "multer";
import { protectAdmin } from "../middleware/authMiddleware.js";
import { handleImageUpload } from "../middleware/handleImageUpload.js";
import { getReviewPhotos, uploadReviewPhoto, deleteReviewPhoto } from "../controllers/reviewController.js";
const router = express.Router();
const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 8 * 1024 * 1024, files: 1 },
    fileFilter: (req, file, callback) => {
        if (!["image/jpeg", "image/png", "image/webp"].includes(file.mimetype)) return callback(new Error("Only JPG, PNG and WebP images are allowed."));
        callback(null, true);
    }
});
router.get("/", getReviewPhotos);
router.post("/", protectAdmin, handleImageUpload(upload.single("image")), uploadReviewPhoto);
router.delete("/:id", protectAdmin, deleteReviewPhoto);
export default router;
