import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import CustomerProfile from "../models/CustomerProfile.js";
import {
    buildPriceBands,
    calculateCustomerIntelligence,
    resolvePriceTier
} from "../services/merchandising/customerIntelligenceService.js";

const now = new Date("2026-12-19T12:00:00.000Z");

function event(eventType, fields = {}, ageDays = 0) {
    return {
        eventType,
        visitorId: "123e4567-e89b-42d3-a456-426614174001",
        createdAt: new Date(now.getTime() - ageDays * 24 * 60 * 60 * 1000),
        ...fields
    };
}

test("price bands are category-relative rather than fixed rupee thresholds", () => {
    const rows = [10,20,30,40,50,60,70,80,90].map(price => ({ category: "fish", price }));
    rows.push(...[1000,2000,3000,4000,5000].map(price => ({ category: "equipment", price })));
    const bands = buildPriceBands(rows);

    assert.equal(resolvePriceTier("fish", 20, bands), "budget");
    assert.equal(resolvePriceTier("fish", 50, bands), "standard");
    assert.equal(resolvePriceTier("fish", 90, bands), "premium");
    assert.equal(resolvePriceTier("equipment", 1000, bands), "budget");
    assert.equal(resolvePriceTier("equipment", 3500, bands), "standard");
});

test("price tier is unknown when catalogue evidence is too small", () => {
    const bands = buildPriceBands([{ category: "fish", price: 50 }, { category: "fish", price: 100 }]);
    assert.equal(resolvePriceTier("fish", 50, bands), null);
});

test("recent high-intent behaviour outweighs stale low-intent behaviour", () => {
    const events = [
        event("product_view", { category: "betta", subcategory: "Betta", species: "Betta splendens", itemPrice: 100 }, 60),
        event("cart_add", { category: "goldfish", subcategory: "Goldfish", species: "Carassius auratus", itemPrice: 250 }, 0),
        event("product_search", { searchQuery: "goldfish ranchu" }, 1)
    ];
    const prices = [
        ...[50,100,150,200,250,300,350,400,450].map(price => ({ category: "goldfish", price })),
        ...[30,60,90,120,150,180,210,240,270].map(price => ({ category: "betta", price }))
    ];

    const profile = calculateCustomerIntelligence(events, prices, now);

    assert.equal(profile.categoryInterests[0].key, "goldfish");
    assert.equal(profile.speciesInterests[0].key, "Carassius auratus");
    assert.ok(profile.priceTierAffinity.standard.interactions + profile.priceTierAffinity.budget.interactions +
        profile.priceTierAffinity.premium.interactions > 0);
    assert.ok(profile.searchTerms.some(term => term.key === "ranchu"));
    assert.equal(profile.intelligence.purchaseSignalsAvailable, false);
    for (const tier of ["tier1", "tier2", "tier3"]) {
        assert.ok(profile.tierAffinity[tier].score >= 0 && profile.tierAffinity[tier].score <= 100);
    }
});

test("wishlist and cart events carry greater weight than impressions", () => {
    const events = [
        event("product_impression", { category: "betta" }),
        event("cart_add", { category: "goldfish" })
    ];
    const profile = calculateCustomerIntelligence(events, [], now);
    assert.ok(profile.categoryInterests.find(x => x.key === "goldfish").score >
        profile.categoryInterests.find(x => x.key === "betta").score);
});

test("recency decay reduces the score of older interactions", () => {
    const events = [
        event("product_view", { category: "betta" }, 0),
        event("product_view", { category: "goldfish" }, 30)
    ];
    const profile = calculateCustomerIntelligence(events, [], now);
    const betta = profile.categoryInterests.find(x => x.key === "betta");
    const goldfish = profile.categoryInterests.find(x => x.key === "goldfish");
    assert.ok(betta.score > goldfish.score);
    assert.ok(goldfish.score < betta.score);
    assert.ok(goldfish.score > 0);
});

test("does not classify searches or events without server-derived item prices into a price tier", () => {
    const events = [
        event("product_search", { searchQuery: "goldfish", itemPrice: null }),
        event("product_view", { category: "goldfish", itemPrice: null })
    ];
    const prices = [50,100,150,200,250,300].map(price => ({ category: "goldfish", price }));
    const profile = calculateCustomerIntelligence(events, prices, now);
    assert.deepEqual(profile.priceTierAffinity, {
        budget: { score: 0, sharePercent: 0, interactions: 0 },
        standard: { score: 0, sharePercent: 0, interactions: 0 },
        premium: { score: 0, sharePercent: 0, interactions: 0 }
    });
});

test("price tier affinity scores stay within the profile schema range with high-volume activity", async () => {
    const events = Array.from({ length: 160 }, () =>
        event("product_view", { category: "fish", itemPrice: 10 })
    );
    const prices = [10, 20, 30, 40, 50, 60, 70, 80, 90]
        .map(price => ({ category: "fish", price }));

    const profile = calculateCustomerIntelligence(events, prices, now);

    for (const affinity of Object.values(profile.priceTierAffinity)) {
        assert.ok(affinity.score >= 0 && affinity.score <= 100);
    }
    assert.ok(profile.priceTierAffinity.budget.score > 0);
    const document = new CustomerProfile({
        customerId: new mongoose.Types.ObjectId(),
        priceTierAffinity: profile.priceTierAffinity
    });
    await assert.doesNotReject(() => document.validate());
});


test("beginner searches and care signals build Tier 3 affinity without location or personal attributes", () => {
    const result = calculateCustomerIntelligence([
        event("product_view", { category: "fish", subcategory: "Guppy", itemCareLevel: "Beginner" }),
        event("product_search", { searchQuery: "hardy beginner fish" })
    ], [], now);
    assert.ok(result.tierAffinity.tier3.score > result.tierAffinity.tier1.score);
    assert.ok(result.tierAffinity.tier3.score > 0);
});

test("premium specimen engagement builds overlapping Tier 1 and Tier 2 affinities", () => {
    const result = calculateCustomerIntelligence([
        event("specimen_view", { category: "premium-specimens", species: "Betta splendens", itemGrade: "Show grade" }),
        event("specimen_click", { category: "premium-specimens", species: "Betta splendens", itemGrade: "Show grade" })
    ], [], now);
    assert.ok(result.tierAffinity.tier1.score > 0);
    assert.ok(result.tierAffinity.tier2.score > 0);
    assert.ok(result.tierAffinity.tier1.score >= result.tierAffinity.tier3.score);
});

test("advanced aquarium searches and variety comparisons strengthen Tier 2 affinity", () => {
    const result = calculateCustomerIntelligence([
        event("product_search", { searchQuery: "advanced aquascaping co2 setup" }),
        event("product_view", { category: "equipment", subcategory: "Canister Filters" }),
        event("product_view", { category: "fish", subcategory: "Discus" }),
        event("product_view", { category: "fish", subcategory: "Angelfish" }),
        event("product_view", { category: "fish", subcategory: "Goldfish" })
    ], [], now);
    assert.ok(result.tierAffinity.tier2.score > result.tierAffinity.tier3.score);
});
