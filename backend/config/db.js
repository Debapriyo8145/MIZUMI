import mongoose from "mongoose";

const ANALYTICS_TEST_DATABASE = "mizumi_analytics_test";
const MINIMUM_PURCHASE_TEST_DATABASE = "mizumi_min_purchase_test";

function assertAnalyticsTestUri(uri) {
    if (!uri) {
        throw new Error("MONGODB_TEST_URI is required for analytics test mode.");
    }

    let databaseName;

    try {
        databaseName = new URL(uri).pathname.replace(/^\/+/, "");
    } catch {
        throw new Error("MONGODB_TEST_URI is not a valid MongoDB connection URI.");
    }

    if (databaseName !== ANALYTICS_TEST_DATABASE) {
        throw new Error(
            `Analytics test mode must connect only to "${ANALYTICS_TEST_DATABASE}". Refusing database "${databaseName || "(missing)"}".`
        );
    }
}

const connectDB = async (options = {}) => {
        try {
        // Backward compatibility: accept a URI string or an options object.
        const analyticsTest =
            typeof options === "object" && options !== null
                ? options.analyticsTest === true
                : false;

        const uri =
            typeof options === "string"
                ? options.trim()
                : analyticsTest
                    ? process.env.MONGODB_TEST_URI?.trim()
                    : process.env.MONGODB_URI?.trim();

        if (analyticsTest) {
            assertAnalyticsTestUri(uri);
        } else if (!uri) {
            throw new Error("MONGODB_URI is missing.");
        }

        await mongoose.connect(uri);

        console.log("MongoDB connected successfully!");
        console.log(`Database: ${mongoose.connection.name}`);
        console.log(`Mode: ${analyticsTest ? "ANALYTICS TEST" : "DEFAULT"}`);

    } catch (error) {
        console.error("MongoDB connection failed:", error.message);
        throw error;
    }
};


export function assertMinimumPurchaseTestUri(uri) {
    if (!uri) throw new Error("MONGODB_MIN_PURCHASE_TEST_URI is required for minimum purchase API tests.");
    let databaseName;
    try {
        databaseName = new URL(uri).pathname.split("/").filter(Boolean)[0] || "";
    } catch {
        throw new Error("MONGODB_MIN_PURCHASE_TEST_URI is not a valid MongoDB connection URI.");
    }
    if (databaseName !== MINIMUM_PURCHASE_TEST_DATABASE) {
        throw new Error(`Minimum purchase API tests may connect only to "${MINIMUM_PURCHASE_TEST_DATABASE}". Refusing database "${databaseName || "(missing)"}".`);
    }
}

export { assertAnalyticsTestUri };
export default connectDB;
