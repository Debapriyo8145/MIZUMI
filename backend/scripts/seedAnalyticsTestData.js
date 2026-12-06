import "dotenv/config";
import mongoose from "mongoose";
import Product from "../models/Product.js";
import Order from "../models/Order.js";
import PaymentTransaction from "../models/PaymentTransaction.js";
import { connectAnalyticsTestDb, disconnectAnalyticsTestDb } from "./analyticsTestDb.js";

const MARKER = "MIZUMI_ANALYTICS_TEST_V1";
const PRODUCTS = [
    { sku: "ANALYTICS-TEST-FISH-001", name: "Test Red Guppy", category: "guppy", price: 180, cost: 65 },
    { sku: "ANALYTICS-TEST-FISH-002", name: "Test Goldfish", category: "goldfish", price: 250, cost: 110 },
    { sku: "ANALYTICS-TEST-FOOD-001", name: "Test Fish Food", category: "fish-food", price: 320, cost: 140 },
    { sku: "ANALYTICS-TEST-EQUIP-001", name: "Test Sponge Filter", category: "aquarium-equipment", price: 450, cost: 210 }
];

const CUSTOMERS = [
    { name: "Asha Test", email: "asha.analytics.test@example.com", phone: "9000000001" },
    { name: "Rohan Test", email: "rohan.analytics.test@example.com", phone: "9000000002" },
    { name: "Mira Test", email: "mira.analytics.test@example.com", phone: "9000000003" },
    { name: "Arjun Test", email: "arjun.analytics.test@example.com", phone: "9000000004" },
    { name: "Diya Test", email: "diya.analytics.test@example.com", phone: "9000000005" },
    { name: "Kabir Test", email: "kabir.analytics.test@example.com", phone: "9000000006" },
    { name: "Neha Test", email: "neha.analytics.test@example.com", phone: "9000000007" },
    { name: "Ishan Test", email: "ishan.analytics.test@example.com", phone: "9000000008" },
    { name: "Tara Test", email: "tara.analytics.test@example.com", phone: "9000000009" },
    { name: "Dev Test", email: "dev.analytics.test@example.com", phone: "9000000010" }
];

// daysAgo values deliberately cover recent, older, repeat, unpaid and cancelled cases.
const ORDER_CASES = [
    [0, 55, 0, 2, "paid", "delivered", 0],
    [0, 18, 1, 1, "paid", "delivered", 0],
    [0, 3, 2, 2, "paid", "processing", 0],
    [1, 42, 3, 1, "paid", "delivered", 0],
    [1, 6, 0, 3, "paid", "shipped", 0],
    [2, 21, 1, 2, "paid", "delivered", 0],
    [2, 2, 2, 1, "paid", "processing", 100],
    [3, 68, 3, 1, "paid", "delivered", 0],
    [3, 37, 0, 2, "paid", "delivered", 0],
    [3, 9, 1, 1, "paid", "shipped", 0],
    [4, 4, 2, 2, "paid", "processing", 0],
    [5, 29, 3, 1, "paid", "delivered", 0],
    [5, 11, 0, 1, "paid", "shipped", 0],
    [6, 16, 1, 2, "paid", "delivered", 0],
    [7, 61, 2, 1, "paid", "delivered", 0],
    [7, 7, 3, 2, "paid", "processing", 0],
    [8, 5, 0, 1, "paid", "processing", 0],
    [9, 13, 1, 1, "paid", "delivered", 0],
    [9, 1, 3, 1, "paid", "processing", 0],
    [4, 1, 0, 1, "pending", "pending", 0],
    [6, 8, 2, 1, "paid", "cancelled", 0],
    [8, 22, 3, 1, "paid", "cancelled", 0]
];

const money = value => Math.round((value + Number.EPSILON) * 100) / 100;

async function removePreviousSeed() {
    const oldOrders = await Order.find({ customerNote: MARKER }).select("_id").lean();
    const orderIds = oldOrders.map(order => order._id);

    await PaymentTransaction.deleteMany({
        $or: [
            { "metadata.analyticsTestRun": MARKER },
            { order: { $in: orderIds } }
        ]
    });
    await Order.deleteMany({ customerNote: MARKER });
    await Product.deleteMany({ sku: /^ANALYTICS-TEST-/ });
}

async function seed() {
    try {
        await connectAnalyticsTestDb();
        await removePreviousSeed();

        const products = [];
        for (const item of PRODUCTS) {
            products.push(await Product.create({
                sku: item.sku,
                name: item.name,
                category: item.category,
                price: item.price,
                stock: 100,
                isActive: true,
                description: "Synthetic product used only for MIZUMI analytics testing.",
                pricing: {
                    productCost: item.cost,
                    packagingCost: 10,
                    website: { sellingPriceBeforeGst: item.price }
                }
            }));
        }

        const createdOrders = [];
        const now = new Date();

        for (let index = 0; index < ORDER_CASES.length; index += 1) {
            const [customerIndex, daysAgo, productIndex, quantity, paymentStatus, orderStatus, refundAmount] = ORDER_CASES[index];
            const customer = CUSTOMERS[customerIndex];
            const product = products[productIndex];
            const unitPrice = product.price;
            const subtotal = money(unitPrice * quantity);
            const shippingFee = 80;
            const total = subtotal + shippingFee;
            const createdAt = new Date(now.getTime() - daysAgo * 24 * 60 * 60 * 1000);
            const itemCost = PRODUCTS[productIndex].cost * quantity;

            const [order] = await Order.create([{
                orderNumber: `MIZ-TEST-${Date.now()}-${String(index + 1).padStart(3, "0")}`,
                customer,
                shippingAddress: {
                    addressLine1: "Analytics Test Address",
                    addressLine2: "",
                    city: "Ranaghat",
                    state: "West Bengal",
                    postalCode: "741201",
                    country: "India"
                },
                items: [{
                    product: product._id,
                    sku: product.sku,
                    name: product.name,
                    price: unitPrice,
                    quantity,
                    subtotal,
                    costSnapshot: {
                        productCostPerUnit: PRODUCTS[productIndex].cost,
                        packagingCostPerUnit: 10,
                        otherCostPerUnit: 0,
                        totalUnitCost: PRODUCTS[productIndex].cost + 10,
                        totalLineCost: itemCost + quantity * 10,
                        capturedAt: createdAt
                    }
                }],
                subtotal,
                shippingFee,
                discount: 0,
                total,
                paymentMethod: "phonepe",
                paymentStatus,
                orderStatus,
                policyAcceptance: {
                    accepted: true,
                    version: "analytics-test-v1",
                    acceptedAt: createdAt
                },
                customerNote: MARKER,
                createdAt,
                updatedAt: createdAt
            }]);

            createdOrders.push({ order, total, refundAmount, paymentStatus, index });
        }

        let transactionCount = 0;
        for (const entry of createdOrders) {
            if (entry.paymentStatus !== "paid" || entry.refundAmount <= 0) continue;

            const refund = Math.min(entry.refundAmount, entry.total);
            const fullyRefunded = refund >= entry.total;

            await PaymentTransaction.create({
                order: entry.order._id,
                orderNumber: entry.order.orderNumber,
                gateway: "phonepe",
                environment: "sandbox",
                merchantOrderId: `ANALYTICS-TEST-TXN-${entry.index + 1}`,
                amount: entry.total,
                amountPaise: Math.round(entry.total * 100),
                status: fullyRefunded ? "refunded" : "partially_refunded",
                refundedAmount: refund,
                refunds: [{
                    merchantRefundId: `ANALYTICS-TEST-REFUND-${entry.index + 1}`,
                    amount: refund,
                    status: "success",
                    reason: "Synthetic analytics test refund",
                    completedAt: entry.order.createdAt
                }],
                metadata: { analyticsTestRun: MARKER }
            });
            transactionCount += 1;
        }

        console.log("✅ Analytics test data seeded.");
        console.log(`Products: ${products.length}`);
        console.log(`Orders: ${createdOrders.length}`);
        console.log(`Refund transactions: ${transactionCount}`);
        console.log("All generated orders are marked and isolated in mizumi_analytics_test.");
    } catch (error) {
        console.error("❌ Analytics test data seeding failed:", error.message);
        process.exitCode = 1;
    } finally {
        await disconnectAnalyticsTestDb();
    }
}

seed();
