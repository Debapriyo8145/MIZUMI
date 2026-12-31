import test from "node:test";
import assert from "node:assert/strict";
import {
    EARLY_SUPPORTER_LIMIT,
    resolveCustomerBadgeKeys,
    isQualifyingPaymentTransaction,
    serializeCustomerBadges
} from "../utils/customerRecognitionRules.js";

test("does not award badges for unverified or absent activity", () => {
    assert.deepEqual(resolveCustomerBadgeKeys(), []);
    assert.deepEqual(resolveCustomerBadgeKeys({
        hasQualifyingPurchase: false,
        approvedAquariumContributions: 0,
        helpfulEndorsements: 0
    }), []);
});

test("awards the first purchase and early supporter only for a qualifying purchase", () => {
    assert.deepEqual(resolveCustomerBadgeKeys({
        hasQualifyingPurchase: true,
        earlySupporterSequence: 1
    }), ["early_supporter", "first_purchase"]);
    assert.deepEqual(resolveCustomerBadgeKeys({
        hasQualifyingPurchase: true,
        earlySupporterSequence: EARLY_SUPPORTER_LIMIT
    }), ["early_supporter", "first_purchase"]);
    assert.deepEqual(resolveCustomerBadgeKeys({
        hasQualifyingPurchase: true,
        earlySupporterSequence: EARLY_SUPPORTER_LIMIT + 1
    }), ["first_purchase"]);
});

test("awards aquarium milestones only for approved contributions", () => {
    assert.deepEqual(resolveCustomerBadgeKeys({ approvedAquariumContributions: 1 }), ["aquarium_enthusiast"]);
    assert.deepEqual(resolveCustomerBadgeKeys({ approvedAquariumContributions: 2 }), ["aquarium_enthusiast"]);
    assert.deepEqual(resolveCustomerBadgeKeys({ approvedAquariumContributions: 3 }), [
        "aquarium_enthusiast",
        "verified_aquarium_contributor"
    ]);
});

test("awards helpful community badge only after five distinct verified endorsements", () => {
    assert.deepEqual(resolveCustomerBadgeKeys({ helpfulEndorsements: 4 }), []);
    assert.deepEqual(resolveCustomerBadgeKeys({ helpfulEndorsements: 5 }), ["helpful_community_member"]);
});

test("badge serialization exposes only known, server-defined badge metadata", () => {
    const badges = serializeCustomerBadges([
        { key: "first_purchase", awardedAt: "2027-01-01T00:00:00.000Z" },
        { key: "admin_override", awardedAt: new Date() }
    ]);
    assert.equal(badges.length, 1);
    assert.equal(badges[0].name, "First Purchase");
});


test("requires a server-verified transaction with a remaining captured amount", () => {
    assert.equal(isQualifyingPaymentTransaction({
        status: "success",
        amount: 1200,
        refundedAmount: 0,
        lastVerifiedAt: new Date("2027-01-01T00:00:00.000Z")
    }), true);

    assert.equal(isQualifyingPaymentTransaction({
        status: "partially_refunded",
        amount: 1200,
        refundedAmount: 200,
        lastVerifiedAt: new Date("2027-01-01T00:00:00.000Z")
    }), true);
});

test("rejects pending, unverified, invalid and fully refunded payment records", () => {
    const verifiedAt = new Date("2027-01-01T00:00:00.000Z");
    assert.equal(isQualifyingPaymentTransaction({
        status: "pending", amount: 1200, refundedAmount: 0, lastVerifiedAt: verifiedAt
    }), false);
    assert.equal(isQualifyingPaymentTransaction({
        status: "success", amount: 1200, refundedAmount: 0, lastVerifiedAt: null
    }), false);
    assert.equal(isQualifyingPaymentTransaction({
        status: "refunded", amount: 1200, refundedAmount: 1200, lastVerifiedAt: verifiedAt
    }), false);
    assert.equal(isQualifyingPaymentTransaction({
        status: "success", amount: 1200, refundedAmount: 1200, lastVerifiedAt: verifiedAt
    }), false);
});
