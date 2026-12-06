import test from "node:test";
import assert from "node:assert/strict";
import { getMinimumPurchaseStatus } from "../utils/minimumPurchase.js";

test("zero minimum disables the restriction", () => {
    assert.deepEqual(getMinimumPurchaseStatus(25, 0), {
        eligible: true, subtotal: 25, minimumPurchaseAmount: 0, remainingAmount: 0
    });
});

test("subtotal below minimum is rejected with exact remaining amount", () => {
    assert.deepEqual(getMinimumPurchaseStatus(350, 500), {
        eligible: false, subtotal: 350, minimumPurchaseAmount: 500, remainingAmount: 150
    });
});

test("subtotal exactly equal to minimum is eligible", () => {
    assert.equal(getMinimumPurchaseStatus(500, 500).eligible, true);
});

test("subtotal above minimum is eligible", () => {
    assert.equal(getMinimumPurchaseStatus(650, 500).eligible, true);
});

test("money comparisons are rounded to two decimal places", () => {
    assert.equal(getMinimumPurchaseStatus(499.999, 500).eligible, true);
});
