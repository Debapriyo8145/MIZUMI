
import express from "express";
import rateLimit from "express-rate-limit";

import {
    registerCustomer,
    loginCustomer,
    verifyCustomerEmail,
    resendCustomerVerification,
    updateUnverifiedCustomerEmail,
    requestCustomerPasswordReset,
    resetCustomerPassword,
    changeCustomerPassword,
    getMyCustomerProfile,
    updateMyCustomerProfile,
    logoutCustomer
} from "../controllers/customerAuthController.js";

import { protectCustomer } from "../middleware/customerAuthMiddleware.js";

const router = express.Router();

const registrationLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 5,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    message: {
        success: false,
        message: "Too many registration attempts. Please try again later."
    }
});

const customerLoginLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 5,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    message: {
        success: false,
        message: "Too many login attempts. Please try again after 15 minutes."
    }
});

const verificationLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 5,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    message: {
        success: false,
        message: "Too many verification requests. Please try again later."
    }
});

const passwordRecoveryLimiter = rateLimit({
    windowMs: 60 * 60 * 1000,
    limit: 5,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    message: {
        success: false,
        message: "Too many password recovery requests. Please try again later."
    }
});

// Public routes
router.post("/register", registrationLimiter, registerCustomer);
router.post("/login", customerLoginLimiter, loginCustomer);
router.post("/verify-email", verificationLimiter, verifyCustomerEmail);
router.post("/resend-verification", verificationLimiter, resendCustomerVerification);
router.post("/update-unverified-email", verificationLimiter, updateUnverifiedCustomerEmail);
router.post("/forgot-password", passwordRecoveryLimiter, requestCustomerPasswordReset);
router.post("/reset-password", passwordRecoveryLimiter, resetCustomerPassword);

// Protected routes
router.get("/me", protectCustomer, getMyCustomerProfile);
router.patch("/me", protectCustomer, updateMyCustomerProfile);
router.patch("/password", protectCustomer, changeCustomerPassword);

// Logout
router.post("/logout", logoutCustomer);

export default router;
