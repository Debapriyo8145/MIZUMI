import "dotenv/config";
import express from "express";
import connectDB from "./config/db.js";
import app from "./app.js";
import { startPendingOrderExpiryJob } from "./services/pendingOrderExpiryService.js";

const PORT = process.env.PORT || 5000;

const startServer = async () => {
    try {
        const analyticsTest = process.argv.includes("--analytics-test");
        await connectDB({ analyticsTest });

        // Keep live order automation away from the isolated analytics seed DB.
        if (!analyticsTest) {
            startPendingOrderExpiryJob();
        } else {
            console.log("[OrderExpiry] Disabled in analytics test mode.");
        }

        app.listen(PORT, () => {
            console.log("----------------------------------------");
            console.log("🚀 MIZUMI Aquatics API is running");
            console.log(`🌐 Server: http://localhost:${PORT}`);
            console.log(`📦 API: http://localhost:${PORT}/api/v1`);
            console.log("----------------------------------------");
        });
    } catch (error) {
        console.error("❌ Server startup failed:", error);
        process.exit(1);
    }
};

startServer();
