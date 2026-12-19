import express from "express";
import {
    getPublicSpecimens,
    getPublicSpecimenById,
    getAdminSpecimens,
    createSpecimen,
    updateSpecimen,
    updateSpecimenStatus,
    uploadSpecimenImages
} from "../controllers/fishSpecimenController.js";
import { protectAdmin } from "../middleware/authMiddleware.js";
import { optionalProtectCustomer } from "../middleware/customerAuthMiddleware.js";
import uploadProductImageMiddleware from "../middleware/imageUpload.js";

const router = express.Router();

router.get("/", optionalProtectCustomer, getPublicSpecimens);
router.get("/admin", protectAdmin, getAdminSpecimens);
router.get("/:specimenId", getPublicSpecimenById);
router.post("/", protectAdmin, createSpecimen);
router.put("/:id", protectAdmin, updateSpecimen);
router.patch("/:id/status", protectAdmin, updateSpecimenStatus);
router.post("/:id/images", protectAdmin, (req, res, next) => {
    uploadProductImageMiddleware.array("images", 8)(req, res, error => {
        if (!error) return next();
        const message = error.code === "LIMIT_FILE_SIZE" ? "Each image must be 5 MB or smaller." : error.message || "Invalid image upload.";
        return res.status(400).json({ success: false, message });
    });
}, uploadSpecimenImages);

export default router;
