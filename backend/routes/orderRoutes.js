
import express from "express";
import rateLimit from "express-rate-limit";

import {
    createOrder,
    getMyOrders,
    getMyOrderById,
    getOrders,
    getOrderById,
    updateOrderStatus,
    updateOrderShipping,
    confirmOrderShipping,
    saveOrderShippingLabel,
    getOrderStats
} from "../controllers/orderController.js";

import { protectAdmin } from "../middleware/authMiddleware.js";

import {
    protectCustomer,
    optionalProtectCustomer
} from "../middleware/customerAuthMiddleware.js";


const router = express.Router();

const checkoutLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 10,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    message: {
        success: false,
        message: "Too many checkout attempts. Please try again in 15 minutes."
    }
});


/* -------------------- CREATE ORDER -------------------- */

// Guest checkout remains available.
// Logged-in customer orders are linked to their account.
router.post("/", checkoutLimiter, optionalProtectCustomer, createOrder);


/* -------------------- CUSTOMER ORDER HISTORY -------------------- */

// These must appear before the admin /:id route.
router.get("/my", protectCustomer, getMyOrders);
router.get("/my/:id", protectCustomer, getMyOrderById);


/* -------------------- ADMIN ROUTES -------------------- */

router.get("/stats", protectAdmin, getOrderStats);

router.get("/", protectAdmin, getOrders);

router.patch("/:id/shipping", protectAdmin, updateOrderShipping);
router.patch("/:id/shipping/confirm", protectAdmin, confirmOrderShipping);
router.patch("/:id/shipping-label", protectAdmin, saveOrderShippingLabel);

router.get("/:id", protectAdmin, getOrderById);

router.patch("/:id/status", protectAdmin, updateOrderStatus);


export default router;
