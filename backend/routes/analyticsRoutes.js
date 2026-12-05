import express from "express";
import {overview,updateTarget} from "../controllers/analyticsController.js";
import {protectAdmin} from "../middleware/authMiddleware.js";
const router=express.Router();
router.get("/overview",protectAdmin,overview);
router.put("/target",protectAdmin,updateTarget);
export default router;
