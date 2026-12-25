import express from "express";
import multer from "multer";

import { protectAdmin } from "../middleware/authMiddleware.js";
import { handleImageUpload } from "../middleware/handleImageUpload.js";

import {
    getHero,
    updateHero,
    uploadHeroImage,
    uploadShopHeroImage,
    uploadShopCategoryImage,
    uploadShopCategoryHeroImage
} from "../controllers/heroController.js";

const router = express.Router();

const upload = multer({
    storage: multer.memoryStorage(),

    limits: {
        fileSize: 8 * 1024 * 1024
    },

    fileFilter: (req, file, callback) => {
        const allowedTypes = [
            "image/jpeg",
            "image/png",
            "image/webp"
        ];

        if (!allowedTypes.includes(file.mimetype)) {
            return callback(
                new Error("Only JPG, PNG and WebP images are allowed.")
            );
        }

        callback(null, true);
    }
});

// Public homepage content
router.get("/", getHero);

// Admin-only editing
router.put("/", protectAdmin, updateHero);

router.post(
    "/image",
    protectAdmin,
    handleImageUpload(upload.single("image")),
    uploadHeroImage
);

router.post(
    "/shop-hero-image/:category",
    protectAdmin,
    handleImageUpload(upload.single("image")),
    uploadShopCategoryHeroImage
);

router.post(
    "/shop-category-image/:category",
    protectAdmin,
    handleImageUpload(upload.single("image")),
    uploadShopCategoryImage
);

router.post(
    "/shop-image",
    protectAdmin,
    handleImageUpload(upload.single("image")),
    uploadShopHeroImage
);

export default router;
