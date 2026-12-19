import test from "node:test";
import assert from "node:assert/strict";
import { normalizeEventPayload } from "../services/merchandising/eventTrackingService.js";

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

test("rejects unsafe page paths", () => {
    assert.throws(() => normalizeEventPayload({ ...base, sourcePage: "/../admin", eventType: "product_search", searchQuery: "fish" }), /Invalid source page/);
});
