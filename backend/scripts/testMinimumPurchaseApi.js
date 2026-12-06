import "dotenv/config";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import app from "../app.js";
import Product from "../models/Product.js";
import StoreSettings from "../models/StoreSettings.js";
import { assertMinimumPurchaseTestUri } from "../config/db.js";

const DATABASE_NAME = "mizumi_min_purchase_test";
const SKU_PREFIX = "MIZ-MIN-API-TEST-";
const uri = process.env.MONGODB_MIN_PURCHASE_TEST_URI?.trim();

if (!process.argv.includes("--minimum-purchase-test")) {
    throw new Error("Refusing to run. Pass --minimum-purchase-test explicitly.");
}
assertMinimumPurchaseTestUri(uri);

let server;
let product;

const requestOrder = async (baseUrl, productId, clientPrice = 1) => {
    const response = await fetch(`${baseUrl}/api/v1/orders`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
            customer: { name: "Minimum Purchase Test", phone: "9000000000", email: "minimum.test@example.com" },
            shippingAddress: {
                addressLine1: "Test Address",
                city: "Ranaghat",
                state: "West Bengal",
                postalCode: "741201",
                country: "India"
            },
            items: [{ productId, quantity: 1, price: clientPrice, subtotal: clientPrice }],
            paymentMethod: "phonepe",
            policyAcceptance: { accepted: true, version: "2026-11-18" }
        })
    });
    return { status: response.status, body: await response.json() };
};

try {
    await mongoose.connect(uri);
    if (mongoose.connection.name !== DATABASE_NAME) {
        throw new Error(`Connected to unexpected database "${mongoose.connection.name}".`);
    }

    await Product.deleteMany({ sku: { $regex: `^${SKU_PREFIX}` } });
    await StoreSettings.deleteMany({ _id: "store-settings" });

    product = await Product.create({
        sku: `${SKU_PREFIX}001`,
        name: "Synthetic Minimum Purchase Test Product",
        category: "aquarium-equipment",
        price: 400,
        stock: 20,
        isActive: true
    });

    await StoreSettings.create({ _id: "store-settings", minimumPurchaseAmount: 500 });

    server = app.listen(0, "127.0.0.1");
    await new Promise(resolve => server.once("listening", resolve));
    const address = server.address();
    const baseUrl = `http://127.0.0.1:${address.port}`;

    const below = await requestOrder(baseUrl, product._id, 999999);
    assert.equal(below.status, 400, "Below-minimum cart must be rejected.");
    assert.equal(below.body.code, "MINIMUM_PURCHASE_NOT_MET");
    assert.equal(below.body.subtotal, 400, "Client-submitted price must not affect server subtotal.");
    assert.equal(below.body.remainingAmount, 100);
    console.log("PASS: below-minimum cart rejected; browser price ignored.");

    product.price = 500;
    await product.save();
    const exact = await requestOrder(baseUrl, product._id, 1);
    assert.equal(exact.status, 503, "Exactly-at-minimum cart should pass minimum validation and reach the existing payment gate.");
    assert.match(exact.body.message, /payments are being configured/i);
    console.log("PASS: exact-minimum cart passes minimum validation.");

    await StoreSettings.updateOne({ _id: "store-settings" }, { $set: { minimumPurchaseAmount: 0 } });
    product.price = 1;
    await product.save();
    const disabled = await requestOrder(baseUrl, product._id, 999999);
    assert.equal(disabled.status, 503, "Zero minimum should disable the restriction.");
    assert.match(disabled.body.message, /payments are being configured/i);
    console.log("PASS: zero minimum disables restriction.");

    console.log("All minimum purchase API integration checks passed.");
} finally {
    if (server) await new Promise(resolve => server.close(resolve));
    if (mongoose.connection.readyState === 1) {
        await Product.deleteMany({ sku: { $regex: `^${SKU_PREFIX}` } });
        await StoreSettings.deleteMany({ _id: "store-settings" });
        await mongoose.disconnect();
    }
}
