import test from "node:test";
import assert from "node:assert/strict";
import {
    allocateDiscoverySlots,
    buildPopularityStats,
    calculateBayesianConversionScore,
    calculateProductRankingScore,
    calculateSpecimenRankingScore,
    isVisitorIdentityAuthorizedForRanking,
    rankProductsBySignals,
    rankSpecimensBySignals
} from "../services/merchandising/automaticRankingService.js";

const now = new Date("2026-12-19T12:00:00.000Z");
const daysAgo = days => new Date(now.getTime() - days * 24 * 60 * 60 * 1000);
const ids = n => "64b0000000000000000000" + String(n).padStart(2, "0");

function product(n, fields = {}) {
    return {
        _id: ids(n),
        name: "Freshwater fish " + n,
        category: "fish",
        subcategory: "Betta",
        price: 300,
        stock: 5,
        image: "/images/fish-" + n + ".webp",
        gallery: [],
        description: "A well described freshwater fish with care guidance and relevant aquarium information.",
        size: "Small",
        specifications: {
            scientificName: "Betta splendens",
            origin: "Captive bred",
            waterTemperature: "24-28 C",
            temperament: "Semi-aggressive",
            diet: "Omnivore",
            careLevel: "Intermediate"
        },
        createdAt: daysAgo(30),
        ...fields
    };
}

function specimen(n, fields = {}) {
    return {
        _id: ids(n),
        specimenId: "MZ-00" + n,
        species: "Betta splendens",
        variety: "Halfmoon",
        title: "Individual Betta " + n,
        grade: "Standard",
        sex: "male",
        size: { value: 5, unit: "cm" },
        price: 2500,
        description: "An individually documented fish with clear specimen-specific information and care notes.",
        images: ["/images/specimen-" + n + ".webp", "/images/specimen-" + n + "-side.webp"],
        videoUrl: "https://example.test/specimen-" + n + ".mp4",
        careNotes: "Maintain stable water conditions.",
        createdAt: daysAgo(14),
        ...fields
    };
}

function profile(overrides = {}) {
    return {
        categoryInterests: [{ key: "fish", score: 10 }],
        subcategoryInterests: [{ key: "Betta", score: 10 }, { key: "Goldfish", score: 3 }],
        speciesInterests: [{ key: "Betta splendens", score: 10 }],
        searchTerms: [{ key: "betta", score: 4 }],
        priceTierAffinity: {
            budget: { score: 2 },
            standard: { score: 7 },
            premium: { score: 1 }
        },
        tierAffinity: {
            tier1: { score: 30 },
            tier2: { score: 80 },
            tier3: { score: 20 }
        },
        ...overrides
    };
}

test("Main Shop uses category, subcategory, species and tier affinity", () => {
    const betta = product(1, { subcategory: "Betta", specifications: { scientificName: "Betta splendens", careLevel: "Intermediate" } });
    const goldfish = product(2, {
        name: "Ranchu Goldfish",
        subcategory: "Goldfish",
        specifications: { scientificName: "Carassius auratus", careLevel: "Beginner" }
    });
    const ranked = rankProductsBySignals([goldfish, betta], {
        profile: profile(),
        now
    });
    assert.equal(ranked[0]._id, betta._id);
});

test("Tier 3 affinity favours beginner products without hiding other products", () => {
    const beginner = product(1, {
        name: "Beginner hardy Guppy starter fish",
        subcategory: "Guppy",
        specifications: { scientificName: "Poecilia reticulata", careLevel: "Beginner" }
    });
    const advanced = product(2, {
        name: "Advanced CO2 aquascaping equipment upgrade",
        category: "equipment",
        subcategory: "Canister Filters",
        specifications: { equipmentType: "Canister Filter" }
    });
    const tier3 = profile({
        tierAffinity: {
            tier1: { score: 10 }, tier2: { score: 20 }, tier3: { score: 95 }
        },
        categoryInterests: [{ key: "fish", score: 8 }],
        subcategoryInterests: [{ key: "Guppy", score: 8 }],
        speciesInterests: [],
        searchTerms: [{ key: "guppy", score: 2 }]
    });
    const ranked = rankProductsBySignals([advanced, beginner], { profile: tier3, now });
    assert.equal(ranked[0]._id, beginner._id);
    assert.equal(ranked.length, 2);
});

test("cold-start ranking still uses catalogue quality and freshness when no profile exists", () => {
    const complete = product(1, { createdAt: daysAgo(3) });
    const incomplete = product(2, {
        createdAt: daysAgo(90),
        image: "",
        gallery: [],
        description: "",
        specifications: {}
    });
    const ranked = rankProductsBySignals([incomplete, complete], { now });
    assert.equal(ranked[0]._id, complete._id);
});

test("out-of-stock products are kept at the end and never outrank available stock", () => {
    const unavailable = product(1, { stock: 0, createdAt: daysAgo(1) });
    const available = product(2, { stock: 1, createdAt: daysAgo(60) });
    const ranked = rankProductsBySignals([unavailable, available], { now });
    assert.equal(ranked[0]._id, available._id);
    assert.equal(ranked.at(-1)._id, unavailable._id);
});

test("purchase conversion uses Bayesian smoothing and a minimum sample threshold", () => {
    assert.equal(calculateBayesianConversionScore({
        impressions: 2, purchases: 1, verified: true
    }), 50);
    const lowConversion = calculateBayesianConversionScore({
        impressions: 100, purchases: 1, verified: true
    });
    const highConversion = calculateBayesianConversionScore({
        impressions: 100, purchases: 20, verified: true
    });
    assert.ok(highConversion > lowConversion);
    assert.equal(calculateBayesianConversionScore({
        impressions: 100, purchases: 20, verified: false
    }), 50);
});

test("Main Shop weighted score uses the seven specified factors", () => {
    const item = product(1);
    const row = calculateProductRankingScore(item, {
        profile: null,
        popularity: 5,
        impressions: 0,
        categoryPrices: [100, 200, 300, 400, 500],
        now
    });
    const p = row.parts;
    const expected = 0.25 * p.interest + 0.20 * p.conversion + 0.15 * p.value +
        0.15 * p.quality + 0.10 * p.popularity + 0.10 * p.freshness + 0.05 * p.discovery;
    assert.ok(Math.abs(row.score - expected) < 0.000001);
    assert.deepEqual(Object.keys(p).sort(), [
        "conversion", "discovery", "freshness", "interest", "popularity", "quality", "value"
    ]);
});

test("new products with limited exposure are selected for controlled discovery", () => {
    const rows = [];
    for (let n = 1; n <= 6; n++) {
        rows.push({
            item: product(n),
            score: 100 - n,
            parts: { interest: 80, impressions: 20 }
        });
    }
    rows.push({
        item: product(7, { createdAt: daysAgo(60) }),
        score: 70,
        parts: { interest: 75, impressions: 1 }
    });
    rows.push({
        item: product(8, { createdAt: daysAgo(60) }),
        score: 69,
        parts: { interest: 75, impressions: 2 }
    });
    rows.push({
        item: product(9, { createdAt: daysAgo(1) }),
        score: 45,
        parts: { interest: 60, impressions: 20 }
    });
    rows.push({
        item: product(10, { category: "plants", subcategory: "Aquatic Plants", createdAt: daysAgo(80) }),
        score: 35,
        parts: { interest: 45, impressions: 20 }
    });

    const ranked = allocateDiscoverySlots(rows, { now });
    assert.deepEqual(ranked.slice(0, 6).map(x => x._id), rows.slice(0, 6).map(x => x.item._id));
    assert.equal(ranked[6]._id, ids(7));
    assert.equal(ranked[7]._id, ids(8));
    assert.equal(ranked[8]._id, ids(9));
    assert.equal(ranked[9]._id, ids(10));
    assert.equal(new Set(ranked.map(x => x._id)).size, 10);
});

test("discovery allocation fills missing slots with the next best candidate", () => {
    const rows = [
        { item: product(1), score: 90, parts: { interest: 80, impressions: 10 } },
        { item: product(2), score: 80, parts: { interest: 70, impressions: 10 } },
        { item: product(3), score: 70, parts: { interest: 60, impressions: 10 } }
    ];
    const ranked = allocateDiscoverySlots(rows, { now });
    assert.deepEqual(ranked.map(x => x._id), rows.map(x => x.item._id));
});

test("global popularity uses event weights, event-specific decay and capped repeated impressions", () => {
    const events = [
        { product: ids(1), visitorId: "visitor-a", eventType: "product_impression", createdAt: daysAgo(0) },
        { product: ids(1), visitorId: "visitor-a", eventType: "product_impression", createdAt: daysAgo(0) },
        { product: ids(2), visitorId: "visitor-b", eventType: "cart_add", createdAt: daysAgo(14) },
        { product: ids(3), visitorId: "visitor-c", eventType: "wishlist_add", createdAt: daysAgo(30) }
    ];
    const stats = buildPopularityStats(events, "product", now);
    assert.equal(stats.get(ids(1)).impressions, 1);
    assert.equal(stats.get(ids(1)).score, 1);
    assert.ok(stats.get(ids(2)).score > stats.get(ids(3)).score);
});

test("Premium Specimens prioritises species and Tier 1/2 affinity without changing specimen identity", () => {
    const preferred = specimen(1, { species: "Betta splendens", specimenId: "MZ-BETTA-001" });
    const other = specimen(2, { species: "Carassius auratus", specimenId: "MZ-RANCHU-002" });
    const ranked = rankSpecimensBySignals([other, preferred], {
        profile: profile({
            speciesInterests: [{ key: "Betta splendens", score: 10 }],
            tierAffinity: { tier1: { score: 90 }, tier2: { score: 80 }, tier3: { score: 5 } }
        }),
        now
    });
    assert.equal(ranked[0].specimenId, "MZ-BETTA-001");
    assert.equal(ranked[1].specimenId, "MZ-RANCHU-002");
});

test("Premium Specimens formula uses verified quality as neutral until a grading rubric exists", () => {
    const item = specimen(1);
    const row = calculateSpecimenRankingScore(item, { now });
    const p = row.parts;
    const expected = 0.25 * p.interest + 0.25 * p.quality + 0.15 * p.uniqueness +
        0.15 * p.media + 0.10 * p.value + 0.10 * p.discovery;
    assert.ok(Math.abs(row.score - expected) < 0.000001);
    assert.equal(p.quality, 50);
    assert.equal(row.parts.media > 0, true);
});

test("free-text specimen grade is not interpreted as a numerical quality grade", () => {
    const standard = specimen(1, { grade: "Standard" });
    const showGrade = specimen(1, { grade: "Show Grade" });
    const a = calculateSpecimenRankingScore(standard, { now });
    const b = calculateSpecimenRankingScore(showGrade, { now });
    assert.equal(a.parts.quality, b.parts.quality);
    assert.equal(a.parts.quality, 50);
});

test("Premium Specimen catalogue distinctiveness is relative to the available catalogue only", () => {
    const one = specimen(1, { species: "Betta splendens", variety: "Halfmoon" });
    const several = [
        specimen(2, { species: "Carassius auratus", variety: "Ranchu" }),
        specimen(3, { species: "Carassius auratus", variety: "Ranchu" }),
        specimen(4, { species: "Carassius auratus", variety: "Ranchu" })
    ];
    const uniqueScore = calculateSpecimenRankingScore(one, { varietyCounts: new Map([["betta splendens|halfmoon", 1]]), now }).parts.uniqueness;
    const commonScore = calculateSpecimenRankingScore(several[0], { varietyCounts: new Map([["carassius auratus|ranchu", 3]]), now }).parts.uniqueness;
    assert.ok(uniqueScore > commonScore);
});


test("ranking privacy requires a consented valid visitor ID and matching account ownership", () => {
    const visitorId = "123e4567-e89b-42d3-a456-426614174001";
    const customerId = "64b000000000000000000099";
    assert.equal(isVisitorIdentityAuthorizedForRanking({ visitorId }), true);
    assert.equal(isVisitorIdentityAuthorizedForRanking({ visitorId: "invalid" }), false);
    assert.equal(isVisitorIdentityAuthorizedForRanking({
        visitorId,
        customerId,
        linkedIdentity: { customerId }
    }), true);
    assert.equal(isVisitorIdentityAuthorizedForRanking({
        visitorId,
        customerId,
        linkedIdentity: { customerId: "64b000000000000000000098" }
    }), false);
    assert.equal(isVisitorIdentityAuthorizedForRanking({
        visitorId,
        customerId
    }), false);
    assert.equal(isVisitorIdentityAuthorizedForRanking({
        visitorId,
        linkedIdentity: { customerId }
    }), false);
});
