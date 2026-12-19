import "dotenv/config";
import mongoose from "mongoose";
import { assertAnalyticsTestUri } from "../config/db.js";

export async function connectAnalyticsTestDb() {
    if (!process.argv.includes("--analytics-test")) {
        throw new Error("Refusing to run: pass --analytics-test explicitly.");
    }

    const uri = process.env.MONGODB_TEST_URI?.trim();
    assertAnalyticsTestUri(uri);
    await mongoose.connect(uri);

    if (mongoose.connection.name !== "mizumi_analytics_test") {
        await mongoose.disconnect();
        throw new Error("Connected database does not match the analytics test database.");
    }

    console.log("🧪 Connected to isolated database: mizumi_analytics_test");
}

export async function disconnectAnalyticsTestDb() {
    await mongoose.disconnect();
}
