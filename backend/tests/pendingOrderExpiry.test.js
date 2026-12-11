import test from "node:test";
import assert from "node:assert/strict";
import {
    PENDING_ORDER_EXPIRY_MS,
    getPendingOrderExpiryCutoff,
    isExpiredPendingOrder
} from "../services/pendingOrderExpiryService.js";

test("pending order expiry is exactly 72 hours", () => {
    const now = new Date("2026-12-11T12:00:00.000Z");
    const cutoff = getPendingOrderExpiryCutoff(now);
    assert.equal(now.getTime() - cutoff.getTime(), 72 * 60 * 60 * 1000);
    assert.equal(PENDING_ORDER_EXPIRY_MS, 72 * 60 * 60 * 1000);
});

test("only pending orders at or older than the cutoff expire", () => {
    const now = new Date("2026-12-11T12:00:00.000Z");
    const cutoff = getPendingOrderExpiryCutoff(now);

    assert.equal(isExpiredPendingOrder({ orderStatus: "pending", createdAt: cutoff }, now), true);
    assert.equal(isExpiredPendingOrder({ orderStatus: "pending", createdAt: new Date(cutoff.getTime() + 1) }, now), false);

    for (const orderStatus of ["processing", "confirmed", "shipped", "delivered", "cancelled"]) {
        assert.equal(isExpiredPendingOrder({
            orderStatus,
            createdAt: new Date(cutoff.getTime() - 1000)
        }, now), false);
    }
});

test("missing or invalid creation dates never expire", () => {
    const now = new Date("2026-12-11T12:00:00.000Z");
    assert.equal(isExpiredPendingOrder({ orderStatus: "pending" }, now), false);
    assert.equal(isExpiredPendingOrder({ orderStatus: "pending", createdAt: "invalid" }, now), false);
});
