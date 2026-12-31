
import "dotenv/config";
import express from "express";
import cors from "cors";
import helmet from "helmet";
import cookieParser from "cookie-parser";
import mongoose from "mongoose";


import productRoutes from "./routes/productRoutes.js";
import fishSpecimenRoutes from "./routes/fishSpecimenRoutes.js";
import authRoutes from "./routes/authRoutes.js";
import orderRoutes from "./routes/orderRoutes.js";
import paymentRoutes from "./routes/paymentRoutes.js";
import analyticsRoutes from "./routes/analyticsRoutes.js";
import eventRoutes from "./routes/eventRoutes.js";
import customerAuthRoutes from "./routes/customerAuthRoutes.js";
import customerAddressRoutes from "./routes/customerAddressRoutes.js";
import customerIdentityRoutes from "./routes/customerIdentityRoutes.js";
import announcementRoutes from "./routes/announcementRoutes.js";
import contactRoutes from "./routes/contactRoutes.js";
import newsletterRoutes from "./routes/newsletterRoutes.js";
import heroRoutes from "./routes/heroRoutes.js";
import reviewRoutes from "./routes/reviewRoutes.js";

import aboutRoutes from "./routes/aboutRoutes.js";
import homepageContentRoutes from "./routes/homepageContentRoutes.js";
import settingsRoutes from "./routes/settingsRoutes.js";
import shippingRoutes from "./routes/shippingRoutes.js";
import productCategoryRoutes from "./routes/productCategoryRoutes.js";
import { mountProductImageStaticDirectories } from "./middleware/productImageStatic.js";
import {
    uploadDirectory,
    homepageMediaUploadDirectory,
    ensureUploadDirectory
} from "./config/uploads.js";

// =====================================================
// MIZUMI AQUATICS — EXPRESS SERVER
// =====================================================

const app = express();
const PORT = process.env.PORT || 5000;

// =====================================================
// CORS CONFIGURATION
// =====================================================

const allowedOrigins = new Set();
const configuredFrontendUrls = [
    process.env.FRONTEND_URL,
    ...(process.env.FRONTEND_URLS || "").split(",")
].map(value => value?.trim()).filter(Boolean);

for (const frontendUrl of configuredFrontendUrls) {
    try {
        allowedOrigins.add(new URL(frontendUrl).origin);
    } catch {
        throw new Error("FRONTEND_URL and FRONTEND_URLS must contain valid absolute URLs.");
    }
}

// Local development origins are never enabled in production.
if (process.env.NODE_ENV !== "production") {
    allowedOrigins.add("http://localhost:5500");
    allowedOrigins.add("http://127.0.0.1:5500");
}

app.use(cors({
    origin: (origin, callback) => {
        if (!origin || allowedOrigins.has(origin)) {
            return callback(null, true);
        }

        return callback(new Error("Not allowed by CORS"));
    },
    credentials: true
}));

// =====================================================
// SECURITY AND REQUEST MIDDLEWARE
// =====================================================

app.use(express.json({
    limit: "1mb",
    verify: (req, res, buffer) => {
        if (req.originalUrl === "/api/v1/payments/razorpay/webhook") req.rawBody = Buffer.from(buffer);
    }
}));
app.use(express.urlencoded({ extended: true, limit: "100kb", parameterLimit: 100 }));
app.use(cookieParser());

app.use(helmet({
    crossOriginResourcePolicy: {
        policy: "cross-origin"
    }
}));

// =====================================================
// LOCAL PRODUCT IMAGE STORAGE
// =====================================================

// Create the upload directory if it does not exist.
ensureUploadDirectory();

// Keep the public image URL stable. In development, Index Manager thumbnails
// live outside the Live Server workspace and are checked first; existing and
// regular product images continue to be served from the product directory.
mountProductImageStaticDirectories(app, [homepageMediaUploadDirectory, uploadDirectory]);

// =====================================================
// API ROUTES
// =====================================================

app.use("/api/v1/products", productRoutes);
app.use("/api/v1/specimens", fishSpecimenRoutes);
app.use("/api/v1/auth", authRoutes);
app.use("/api/v1/orders", orderRoutes);
app.use("/api/v1/payments", paymentRoutes);
app.use("/api/v1/analytics", analyticsRoutes);
app.use("/api/v1/events", eventRoutes);
app.use("/api/v1/customer-auth", customerAuthRoutes);
app.use("/api/v1/customer-addresses", customerAddressRoutes);
app.use("/api/v1/customer-identity", customerIdentityRoutes);
app.use("/api/v1/contact", contactRoutes);
app.use("/api/v1/newsletter", newsletterRoutes);
app.use("/api/v1/announcement", announcementRoutes);
app.use("/api/v1/hero", heroRoutes);
app.use("/api/v1/reviews", reviewRoutes);
app.use("/api/v1/about", aboutRoutes);
app.use("/api/v1/homepage-content", homepageContentRoutes);
app.use("/api/v1/settings", settingsRoutes);
app.use("/api/v1/shipping", shippingRoutes);
app.use("/api/v1/categories", productCategoryRoutes);
// =====================================================
// WELCOME ROUTE
// =====================================================

app.get("/", (req, res) => {
    res.status(200).json({
        success: true,
        message: "Welcome to MIZUMI Aquatics API 🐠",
        version: "1.0.0"
    });
});

// =====================================================
// HEALTH CHECK
// =====================================================

app.get("/api/v1/health", (req, res) => {
    const databaseConnected = mongoose.connection.readyState === 1;
    res.status(databaseConnected ? 200 : 503).json({
        success: databaseConnected,
        message: databaseConnected
            ? "MIZUMI backend is running!"
            : "MIZUMI backend database is unavailable.",
        database: databaseConnected ? "Connected" : "Disconnected"
    });
});

// =====================================================
// JSON 404 HANDLER — MUST REMAIN AFTER ALL ROUTES
// =====================================================

app.use((req, res) => {
    return res.status(404).json({
        success: false,
        message: "API endpoint not found."
    });
});

export default app;
