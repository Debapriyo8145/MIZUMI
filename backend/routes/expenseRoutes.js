import express from "express";
import multer from "multer";
import {
    getExpenses,
    createExpense,
    importExpensesCsv,
    updateExpense
} from "../controllers/expenseController.js";
import { protectAdmin } from "../middleware/authMiddleware.js";

const router = express.Router();
const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 2 * 1024 * 1024, files: 1 },
    fileFilter: (req, file, callback) => {
        const validMime = ["text/csv", "application/vnd.ms-excel", "application/csv", "text/plain"].includes(file.mimetype);
        const validName = String(file.originalname || "").toLowerCase().endsWith(".csv");
        if (validMime || validName) return callback(null, true);
        return callback(new Error("Upload a CSV file."));
    }
});

router.use(protectAdmin);
router.get("/", getExpenses);
router.post("/", createExpense);
router.post("/import", (req, res, next) => {
    upload.single("file")(req, res, error => {
        if (!error) return next();
        return res.status(400).json({ success: false, message: error.message || "CSV upload failed." });
    });
}, importExpensesCsv);
router.patch("/:id", updateExpense);

export default router;
