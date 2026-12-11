import "dotenv/config";
import Product from "../models/Product.js";
import Order from "../models/Order.js";
import PaymentTransaction from "../models/PaymentTransaction.js";
import { connectAnalyticsTestDb, disconnectAnalyticsTestDb } from "./analyticsTestDb.js";

const MARKER = "MIZUMI_ANALYTICS_TEST_V1";

const PRODUCTS = [
    { sku: "ANALYTICS-TEST-FISH-001", name: "Test Red Guppy Pair", category: "guppy", price: 180, cost: 65 },
    { sku: "ANALYTICS-TEST-FISH-002", name: "Test Fancy Goldfish", category: "goldfish", price: 350, cost: 150 },
    { sku: "ANALYTICS-TEST-FISH-003", name: "Test Betta Male", category: "betta", price: 280, cost: 110 },
    { sku: "ANALYTICS-TEST-FISH-004", name: "Test Neon Tetra Group", category: "tetras", price: 220, cost: 90 },
    { sku: "ANALYTICS-TEST-FISH-005", name: "Test Angelfish", category: "angelfish", price: 300, cost: 125 },
    { sku: "ANALYTICS-TEST-FISH-006", name: "Test Discus Juvenile", category: "discus", price: 950, cost: 520 },
    { sku: "ANALYTICS-TEST-FISH-007", name: "Test Molly Pair", category: "mollies", price: 160, cost: 60 },
    { sku: "ANALYTICS-TEST-FISH-008", name: "Test Corydoras Catfish", category: "catfish", price: 240, cost: 105 },
    { sku: "ANALYTICS-TEST-PLANT-001", name: "Test Java Fern", category: "aquatic-plants", price: 190, cost: 75 },
    { sku: "ANALYTICS-TEST-PLANT-002", name: "Test Anubias Nana", category: "aquatic-plants", price: 260, cost: 115 },
    { sku: "ANALYTICS-TEST-FOOD-001", name: "Test Premium Fish Food", category: "fish-food", price: 320, cost: 140 },
    { sku: "ANALYTICS-TEST-FOOD-002", name: "Test Shrimp Pellets", category: "fish-food", price: 210, cost: 85 },
    { sku: "ANALYTICS-TEST-EQUIP-001", name: "Test Sponge Filter", category: "aquarium-equipment", price: 450, cost: 210 },
    { sku: "ANALYTICS-TEST-EQUIP-002", name: "Test Internal Power Filter", category: "filters", price: 780, cost: 390 },
    { sku: "ANALYTICS-TEST-EQUIP-003", name: "Test LED Aquarium Light", category: "lighting", price: 1250, cost: 690 },
    { sku: "ANALYTICS-TEST-SUB-001", name: "Test Black Aquarium Gravel", category: "substrate", price: 280, cost: 120 },
    { sku: "ANALYTICS-TEST-WATER-001", name: "Test Water Conditioner", category: "water-conditioner", price: 240, cost: 95 },
    { sku: "ANALYTICS-TEST-AQUASCAPE-001", name: "Test Aquascaping Tool Set", category: "aquascaping-tools", price: 620, cost: 300 },
    { sku: "ANALYTICS-TEST-DECOR-001", name: "Test Driftwood Decor", category: "aquarium-decor", price: 540, cost: 260 },
    { sku: "ANALYTICS-TEST-ACCESSORY-001", name: "Test Aquarium Air Pump", category: "accessories", price: 680, cost: 340 }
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

const REFUND_ORDER_INDEXES = new Set([6, 19, 32, 45, 58, 71, 84]);
const PAYMENT_STATUSES = ["paid", "paid", "paid", "paid", "paid", "pending", "failed", "paid", "paid", "paid"];
const ORDER_STATUSES = [
    "delivered", "delivered", "shipped", "processing", "confirmed",
    "pending", "cancelled", "delivered", "processing", "shipped"
];

const money = value => Math.round((value + Number.EPSILON) * 100) / 100;
const dayMs = 24 * 60 * 60 * 1000;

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

        // Generate 100 distinct randomized timestamps spread across the last year.
        // Randomize within each interval to guarantee broad coverage, then shuffle
        // so order creation sequence does not follow chronological order.
        const rangeStart = now.getTime() - 365 * dayMs;
        const intervalMs = (365 * dayMs) / 100;
        const orderDates = Array.from({ length: 100 }, (_, slot) => {
            const intervalStart = rangeStart + slot * intervalMs;
            return new Date(intervalStart + Math.floor(Math.random() * intervalMs));
        });

        for (let i = orderDates.length - 1; i > 0; i -= 1) {
            const j = Math.floor(Math.random() * (i + 1));
            [orderDates[i], orderDates[j]] = [orderDates[j], orderDates[i]];
        }

        for (let index = 0; index < 100; index += 1) {
            const customerIndex = (index * 7 + Math.floor(index / 5)) % CUSTOMERS.length;
            const customer = CUSTOMERS[customerIndex];
            const primaryProductIndex = (index * 3 + Math.floor(index / 4)) % products.length;
            const secondaryProductIndex = (primaryProductIndex + 5 + (index % 7)) % products.length;
            const itemCount = index % 4 === 0 ? 3 : index % 3 === 0 ? 2 : 1;
            const selectedIndexes = [primaryProductIndex];
            if (itemCount >= 2) selectedIndexes.push(secondaryProductIndex);
            if (itemCount === 3) selectedIndexes.push((secondaryProductIndex + 7) % products.length);

            const createdAt = orderDates[index];
            let paymentStatus = PAYMENT_STATUSES[index % PAYMENT_STATUSES.length];
            let orderStatus = ORDER_STATUSES[(index * 3 + Math.floor(index / 10)) % ORDER_STATUSES.length];

            const isRefundOrder = REFUND_ORDER_INDEXES.has(index);
            const isFullRefund = [19, 45, 71].includes(index);

            if (isRefundOrder) {
                paymentStatus = isFullRefund ? "refunded" : "paid";
                orderStatus = "delivered";
            } else if (paymentStatus === "pending") {
                orderStatus = "pending";
            } else if (paymentStatus === "failed") {
                orderStatus = "cancelled";
            }

            const items = selectedIndexes.map((productIndex, itemPosition) => {
                const product = products[productIndex];
                const quantity = 1 + ((index + itemPosition) % 3);
                const unitPrice = product.price;
                const subtotal = money(unitPrice * quantity);
                const productCost = PRODUCTS[productIndex].cost;
                const packagingCost = 10;

                return {
                    product: product._id,
                    sku: product.sku,
                    name: product.name,
                    price: unitPrice,
                    quantity,
                    subtotal,
                    costSnapshot: {
                        productCostPerUnit: productCost,
                        packagingCostPerUnit: packagingCost,
                        otherCostPerUnit: 0,
                        totalUnitCost: productCost + packagingCost,
                        totalLineCost: (productCost + packagingCost) * quantity,
                        capturedAt: createdAt
                    }
                };
            });

            const subtotal = money(items.reduce((sum, item) => sum + item.subtotal, 0));
            const shippingFee = index % 5 === 0 ? 0 : index % 4 === 0 ? 120 : 80;
            const discount = index % 9 === 0 ? money(subtotal * 0.05) : 0;
            const total = money(subtotal + shippingFee - discount);
            const refundAmount = isRefundOrder
                ? (isFullRefund ? total : money(Math.min(total, Math.max(50, total * (0.2 + (index % 3) * 0.1)))))
                : 0;

            const order = new Order({
                orderNumber: `MIZ-TEST-${String(index + 1).padStart(4, "0")}-${Date.now()}`,
                customer,
                shippingAddress: {
                    addressLine1: "Analytics Test Address",
                    addressLine2: "",
                    city: "Ranaghat",
                    state: "West Bengal",
                    postalCode: "741201",
                    country: "India"
                },
                items,
                subtotal,
                shippingFee,
                discount,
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
            });

            // Disable Mongoose's automatic timestamps for this save so the
            // historical createdAt/updatedAt values above are preserved.
            await order.save({ timestamps: false });

            createdOrders.push({ order, total, refundAmount, paymentStatus, index, isFullRefund });
        }

        let transactionCount = 0;
        for (const entry of createdOrders) {
            if (entry.refundAmount <= 0) continue;

            await PaymentTransaction.create({
                order: entry.order._id,
                orderNumber: entry.order.orderNumber,
                gateway: "phonepe",
                environment: "sandbox",
                merchantOrderId: `ANALYTICS-TEST-TXN-${entry.index + 1}`,
                amount: entry.total,
                amountPaise: Math.round(entry.total * 100),
                status: entry.isFullRefund ? "refunded" : "partially_refunded",
                refundedAmount: entry.refundAmount,
                refunds: [{
                    merchantRefundId: `ANALYTICS-TEST-REFUND-${entry.index + 1}`,
                    amount: entry.refundAmount,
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
