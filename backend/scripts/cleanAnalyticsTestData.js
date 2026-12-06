import "dotenv/config";
import Product from "../models/Product.js";
import Order from "../models/Order.js";
import PaymentTransaction from "../models/PaymentTransaction.js";
import { connectAnalyticsTestDb, disconnectAnalyticsTestDb } from "./analyticsTestDb.js";

const MARKER = "MIZUMI_ANALYTICS_TEST_V1";

async function clean() {
    try {
        await connectAnalyticsTestDb();

        const orders = await Order.find({ customerNote: MARKER }).select("_id").lean();
        const orderIds = orders.map(order => order._id);

        const transactions = await PaymentTransaction.deleteMany({
            $or: [
                { "metadata.analyticsTestRun": MARKER },
                { order: { $in: orderIds } }
            ]
        });
        const deletedOrders = await Order.deleteMany({ customerNote: MARKER });
        const deletedProducts = await Product.deleteMany({ sku: /^ANALYTICS-TEST-/ });

        console.log("✅ Analytics test records removed.");
        console.log(`Orders removed: ${deletedOrders.deletedCount}`);
        console.log(`Payment transactions removed: ${transactions.deletedCount}`);
        console.log(`Test products removed: ${deletedProducts.deletedCount}`);
        console.log("Admin account and unrelated database records were not touched.");
    } catch (error) {
        console.error("❌ Analytics test cleanup failed:", error.message);
        process.exitCode = 1;
    } finally {
        await disconnectAnalyticsTestDb();
    }
}

clean();
