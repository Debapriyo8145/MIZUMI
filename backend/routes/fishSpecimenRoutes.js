import express from "express";
import {
    getPublicSpecimens,
    getPublicSpecimenById,
    getAdminSpecimens,
    createSpecimen,
    updateSpecimen,
    updateSpecimenStatus
} from "../controllers/fishSpecimenController.js";
import { protectAdmin } from "../middleware/authMiddleware.js";

const router = express.Router();

router.get("/", getPublicSpecimens);
router.get("/admin", protectAdmin, getAdminSpecimens);
router.get("/:specimenId", getPublicSpecimenById);
router.post("/", protectAdmin, createSpecimen);
router.put("/:id", protectAdmin, updateSpecimen);
router.patch("/:id/status", protectAdmin, updateSpecimenStatus);

export default router;
