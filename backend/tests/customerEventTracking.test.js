import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import CustomerEvent from "../models/CustomerEvent.js";
import Product from "../models/Product.js";
import CustomerVisitorIdentity from "../models/CustomerVisitorIdentity.js";
import { assertVisitorIdentityOwnership, ingestCustomerEvents, normalizeEventPayload } from "../services/merchandising/eventTrackingService.js";

const base = {
    eventId: "123e4567-e89b-42d3-a456-426614174000",
    visitorId: "123e4567-e89b-42d3-a456-426614174001",
    sessionId: "123e4567-e89b-42d3-a456-426614174002",
    sourcePage: "/shop.html?search=private#results"
};

test("normalizes product activity and strips query strings from the page path", () => {
    const result = normalizeEventPayload({
        ...base, eventType: "product_impression", productId: "64b000000000000000000001",
        category: "forged", price: 9999, customerId: "64b000000000000000000002"
    });
    assert.equal(result.productId, "64b000000000000000000001");
    assert.equal(result.sourcePage, "/shop.html");
    assert.equal(Object.hasOwn(result, "category"), false);
    assert.equal(Object.hasOwn(result, "price"), false);
    assert.equal(Object.hasOwn(result, "customerId"), false);
});

test("normalizes stable specimen IDs", () => {
    const result = normalizeEventPayload({ ...base, eventType: "specimen_click", specimenId: "mz-aro-001" });
    assert.equal(result.specimenId, "MZ-ARO-001");
});

test("accepts bounded product and specimen searches", () => {
    assert.equal(normalizeEventPayload({ ...base, eventType: "product_search", searchQuery: "goldfish" }).searchQuery, "goldfish");
    assert.equal(normalizeEventPayload({ ...base, eventType: "specimen_search", searchQuery: "flowerhorn" }).searchQuery, "flowerhorn");
});

test("rejects untrusted purchase events", () => {
    assert.throws(() => normalizeEventPayload({ ...base, eventType: "purchase", productId: "64b000000000000000000001" }), /Unsupported event type/);
});

test("rejects malformed identifiers and missing product references", () => {
    assert.throws(() => normalizeEventPayload({ ...base, eventType: "product_click", productId: "bad" }), /valid product ID/);
    assert.throws(() => normalizeEventPayload({ ...base, visitorId: "bad", eventType: "product_click", productId: "64b000000000000000000001" }), /visitor ID/);
});

test("rejects too-short or overlong search queries", () => {
    assert.throws(() => normalizeEventPayload({ ...base, eventType: "product_search", searchQuery: "x" }), /between 2 and 120/);
    assert.throws(() => normalizeEventPayload({ ...base, eventType: "product_search", searchQuery: "x".repeat(121) }), /between 2 and 120/);
});

test("redacts obvious contact details from search text", () => {
    const result = normalizeEventPayload({
        ...base,
        eventType: "product_search",
        searchQuery: "email debu@example.com phone 9876543210"
    });
    assert.equal(result.searchQuery, "email [redacted] phone [redacted]");
});

test("rejects unsafe page paths", () => {
    assert.throws(() => normalizeEventPayload({ ...base, sourcePage: "/../admin", eventType: "product_search", searchQuery: "fish" }), /Invalid source page/);
});

test("deduplicates ingestion retries and derives product category from MongoDB", async () => {
    const originalFindOne = Product.findOne;
    const originalUpdateOne = CustomerEvent.updateOne;
    const originalIdentityFind = CustomerVisitorIdentity.find;
    const productObjectId = new mongoose.Types.ObjectId("64b000000000000000000001");
    const customerObjectId = new mongoose.Types.ObjectId("64b000000000000000000002");
    const inserted = new Set();
    const savedDocuments = [];

    CustomerVisitorIdentity.find = () => ({ select: () => ({ lean: async () => [{ visitorId: base.visitorId, customerId: customerObjectId }] }) });
    Product.findOne = () => ({
        select: () => ({
            lean: async () => ({ _id: productObjectId, name: "Betta splendens", category: "fish", subcategory: "Betta", price: 125, care: "Intermediate", specifications: { scientificName: "Betta splendens" } })
        })
    });
    CustomerEvent.updateOne = async (filter, update) => {
        if (inserted.has(filter.eventId)) return { upsertedCount: 0, upsertedId: null };
        inserted.add(filter.eventId);
        savedDocuments.push(update.$setOnInsert);
        return { upsertedCount: 1, upsertedId: productObjectId };
    };

    try {
        const event = {
            ...base,
            eventType: "product_impression",
            productId: String(productObjectId),
            category: "forged-category",
            price: 1
        };
        const first = await ingestCustomerEvents([event], customerObjectId);
        const retry = await ingestCustomerEvents([event], customerObjectId);

        assert.deepEqual(first, { accepted: 1, duplicates: 0 });
        assert.deepEqual(retry, { accepted: 0, duplicates: 1 });
        assert.equal(savedDocuments[0].category, "fish");
        assert.equal(savedDocuments[0].subcategory, "Betta");
        assert.equal(savedDocuments[0].species, "Betta splendens");
        assert.equal(savedDocuments[0].itemPrice, 125);
        assert.equal(savedDocuments[0].itemCareLevel, "Intermediate");
        assert.equal(savedDocuments[0].itemTitle, "Betta splendens");
        assert.equal(String(savedDocuments[0].customerId), String(customerObjectId));
        assert.equal(Object.hasOwn(savedDocuments[0], "price"), false);
    } finally {
        Product.findOne = originalFindOne;
        CustomerEvent.updateOne = originalUpdateOne;
        CustomerVisitorIdentity.find = originalIdentityFind;
    }
});

test("prevents a browser identity from being linked to two customer accounts", () => {
    const visitorId = base.visitorId;
    const owner = "64b000000000000000000099";
    const other = "64b000000000000000000098";
    assert.doesNotThrow(() => assertVisitorIdentityOwnership([visitorId], owner, [{ visitorId, customerId: owner }]));
    assert.throws(() => assertVisitorIdentityOwnership([visitorId], other, [{ visitorId, customerId: owner }]), error => error.statusCode === 409);
    assert.throws(() => assertVisitorIdentityOwnership([visitorId], null, [{ visitorId, customerId: owner }]), error => error.statusCode === 409);
    assert.throws(() => assertVisitorIdentityOwnership([visitorId], owner, []), error => error.statusCode === 409);
});

test("rejects event batches larger than twenty", async () => {
    await assert.rejects(
        () => ingestCustomerEvents(Array.from({ length: 21 }, () => ({}))),
        /between 1 and 20 events/
    );
});
