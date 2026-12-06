import "dotenv/config";
import bcrypt from "bcryptjs";
import Admin from "../models/Admin.js";
import { connectAnalyticsTestDb, disconnectAnalyticsTestDb } from "./analyticsTestDb.js";

async function seedAdmin() {
    try {
        await connectAnalyticsTestDb();

        const email = (
            process.env.ANALYTICS_TEST_ADMIN_EMAIL || process.env.ADMIN_EMAIL || ""
        ).trim().toLowerCase();
        const password =
            process.env.ANALYTICS_TEST_ADMIN_PASSWORD || process.env.ADMIN_PASSWORD || "";

        if (!email || !password) {
            throw new Error(
                "Set ANALYTICS_TEST_ADMIN_EMAIL and ANALYTICS_TEST_ADMIN_PASSWORD in .env."
            );
        }
        if (bcrypt.truncates(password)) {
            throw new Error("The test admin password exceeds bcrypt's 72-byte limit.");
        }

        const existing = await Admin.findOne({ email });
        if (existing) {
            console.log("Test admin already exists; no changes made.");
            return;
        }

        await Admin.create({
            email,
            password: await bcrypt.hash(password, 12),
            role: "admin"
        });

        console.log("✅ Analytics test admin created.");
        console.log(`📧 Login email: ${email}`);
        console.log("Use the test admin password configured in .env.");
    } catch (error) {
        console.error("❌ Test admin setup failed:", error.message);
        process.exitCode = 1;
    } finally {
        await disconnectAnalyticsTestDb();
    }
}

seedAdmin();
