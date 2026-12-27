import test from "node:test";
import assert from "node:assert/strict";
import Product from "../models/Product.js";
import {
    getProducts,
    getProductById
} from "../controllers/productController.js";
import { PUBLIC_PRODUCT_PROJECTION } from "../utils/publicProduct.js";

function response() {
    return {
        statusCode: 200,
        body: null,
        status(code) { this.statusCode = code; return this; },
        json(body) { this.body = body; return this; }
    };
}
const publicProductFixture = () => ({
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
    specifications: { scientificName: "Betta splendens", hiddenCost: 120 },
    size: "5 cm",
    care: "Intermediate",
    isActive: true,
    createdAt: new Date("2026-01-01T00:00:00.000Z"),
    pricing: { productCost: 100, packagingCost: 20, marketplace: { commissionPercent: 12 } },
    shipping: { actualShippingCost: 80, packageWeightKg: 2 },
    internalMargin: 99,
    futurePrivateField: "never public"
});

test("public product listing controller uses the DB allowlist and preserves storefront fields", async t => {
    let selectedProjection = "";
    const query = {
        select(value) { selectedProjection = value; return this; },
        sort() { return this; },
        skip() { return this; },
        limit() { return this; },
        lean: async () => [publicProductFixture()]
    };
    t.mock.method(Product, "countDocuments", async () => 1);
    t.mock.method(Product, "find", () => query);

    const res = response();
    await getProducts({ query: { sort: "name" } }, res);
    assert.equal(res.statusCode, 200);
    assert.equal(selectedProjection, PUBLIC_PRODUCT_PROJECTION);
    assert.equal(res.body.products.length, 1);
    const product = res.body.products[0];
    for (const field of ["_id", "sku", "name", "category", "subcategory", "price", "stock", "tag", "description", "image", "gallery", "specifications", "size", "care", "isActive", "createdAt"]) {
        assert.ok(Object.hasOwn(product, field), field);
    }
    for (const field of ["pricing", "shipping", "internalMargin", "futurePrivateField"]) {
        assert.equal(Object.hasOwn(product, field), false, field);
    }
    assert.deepEqual(product.specifications, { scientificName: "Betta splendens" });
});

test("shop collection and product-type filters intersect instead of overriding each other", async t => {
    let selectedFilter;
    const query = {
        select() { return this; },
        sort() { return this; },
        skip() { return this; },
        limit() { return this; },
        lean: async () => []
    };
    t.mock.method(Product, "countDocuments", async filter => {
        selectedFilter = filter;
        return 0;
    });
    t.mock.method(Product, "find", filter => {
        selectedFilter = filter;
        return query;
    });

    const res = response();
    await getProducts({ query: { category: "fish", types: "plants", sort: "name" } }, res);

    assert.equal(res.statusCode, 200);
    assert.deepEqual(selectedFilter.category, { $in: [] });
    assert.equal(res.body.totalProducts, 0);
});

test("matching shop collection and product-type filters keep the shared category branch", async t => {
    let selectedFilter;
    const query = {
        select() { return this; },
        sort() { return this; },
        skip() { return this; },
        limit() { return this; },
        lean: async () => []
    };
    t.mock.method(Product, "countDocuments", async filter => {
        selectedFilter = filter;
        return 0;
    });
    t.mock.method(Product, "find", filter => {
        selectedFilter = filter;
        return query;
    });

    const res = response();
    await getProducts({ query: { category: "fish", types: "fish", sort: "name" } }, res);

    assert.equal(res.statusCode, 200);
    assert.ok(selectedFilter.category.$in.includes("fish"));
    assert.ok(selectedFilter.category.$in.includes("betta"));
});

test("single public product controller serializes Mongoose documents through the allowlist", async t => {
    const document = new Product(publicProductFixture());
    t.mock.method(Product, "findOne", () => ({
        select: async () => document
    }));

    const res = response();
    await getProductById({ params: { id: "64b000000000000000000001" } }, res);
    assert.equal(res.statusCode, 200);
    assert.equal(res.body.product.name, "Betta");
    assert.equal(Object.hasOwn(res.body.product, "pricing"), false);
    assert.equal(Object.hasOwn(res.body.product, "shipping"), false);
    assert.deepEqual(res.body.product.specifications, { scientificName: "Betta splendens" });
});

test("single product endpoint returns 404 for missing products", async t => {
    t.mock.method(Product, "findOne", () => ({ select: async () => null }));
    const res = response();
    await getProductById({ params: { id: "64b000000000000000000001" } }, res);
    assert.equal(res.statusCode, 404);
    assert.equal(res.body.success, false);
});

test("single product endpoint returns 400 for invalid object IDs without querying MongoDB", async t => {
    const stub = t.mock.method(Product, "findOne", () => {
        throw new Error("The database should not be queried for invalid IDs.");
    });
    const res = response();
    await getProductById({ params: { id: "not-an-object-id" } }, res);
    assert.equal(res.statusCode, 400);
    assert.equal(stub.mock.callCount(), 0);
});
