import test from "node:test";
import assert from "node:assert/strict";
import Product from "../models/Product.js";
import {
    PUBLIC_PRODUCT_FIELDS,
    PUBLIC_PRODUCT_PROJECTION,
    toPublicProduct,
    toPublicProducts
} from "../utils/publicProduct.js";

const rawProduct = () => ({
    _id: "64b000000000000000000001",
    sku: "FSH-001",
    name: "Betta",
    category: "betta",
    subcategory: "Male",
    price: 299,
    stock: 4,
    tag: "Popular",
    description: "Freshwater fish",
    image: "/uploads/betta.webp",
    gallery: ["/uploads/betta-2.webp"],
    specifications: {
        scientificName: "Betta splendens",
        waterTemperature: "24–28°C",
        privateCostNote: "do not expose"
    },
    size: "5 cm",
    care: "Intermediate",
    isActive: true,
    createdAt: new Date("2026-01-01T00:00:00.000Z"),
    updatedAt: new Date("2026-01-02T00:00:00.000Z"),
    pricing: { productCost: 100, packagingCost: 10, website: { paymentFeePercent: 2 }, marketplace: { commissionPercent: 15 } },
    shipping: { actualShippingCost: 90, packagingProfileId: "internal-profile", packageWeightKg: 2 },
    grossMargin: 189,
    internalNotes: "supplier discount"
});

test("public product projection is a positive allowlist, not an exclusion list", () => {
    assert.equal(PUBLIC_PRODUCT_PROJECTION, PUBLIC_PRODUCT_FIELDS.join(" "));
    for (const forbidden of ["pricing", "shipping", "grossMargin", "internalNotes", "updatedAt", "__v"]) {
        assert.equal(PUBLIC_PRODUCT_FIELDS.includes(forbidden), false, forbidden);
    }
    for (const required of ["_id", "sku", "name", "category", "subcategory", "price", "stock", "tag", "description", "image", "gallery", "specifications", "size", "care", "isActive", "createdAt"]) {
        assert.equal(PUBLIC_PRODUCT_FIELDS.includes(required), true, required);
    }
});

test("public serializer preserves storefront fields and strips internal and future fields", () => {
    const result = toPublicProduct(rawProduct());
    for (const field of ["_id", "sku", "name", "category", "subcategory", "price", "stock", "tag", "description", "image", "gallery", "size", "care", "isActive", "createdAt"]) {
        assert.ok(Object.hasOwn(result, field), field);
    }
    for (const field of ["pricing", "shipping", "grossMargin", "internalNotes", "updatedAt"]) {
        assert.equal(Object.hasOwn(result, field), false, field);
    }
    assert.deepEqual(result.specifications, {
        scientificName: "Betta splendens",
        waterTemperature: "24–28°C"
    });
});

test("serializer handles Mongoose documents without leaking nested private specification keys", () => {
    const document = new Product({
        sku: "EQP-001",
        name: "Filter",
        category: "filters-filtration",
        price: 999,
        stock: 3,
        specifications: { brand: "MIZUMI", modelName: "F-100", hiddenCost: 450 },
        pricing: { productCost: 450, packagingCost: 20 },
        shipping: { packageWeightKg: 3, packagingProfileId: "warehouse-only" }
    });
    const result = toPublicProduct(document);
    assert.equal(result.name, "Filter");
    assert.deepEqual(result.specifications, { brand: "MIZUMI", modelName: "F-100" });
    assert.equal(Object.hasOwn(result, "pricing"), false);
    assert.equal(Object.hasOwn(result, "shipping"), false);
});

test("array serializer applies the same allowlist to every product", () => {
    const result = toPublicProducts([rawProduct(), rawProduct()]);
    assert.equal(result.length, 2);
    for (const product of result) {
        assert.equal(Object.hasOwn(product, "pricing"), false);
        assert.equal(Object.hasOwn(product, "shipping"), false);
        assert.equal(Object.hasOwn(product, "internalNotes"), false);
    }
});
