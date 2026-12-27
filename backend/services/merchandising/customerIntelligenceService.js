import mongoose from "mongoose";
import CustomerProfile from "../../models/CustomerProfile.js";
import CustomerVisitorIdentity from "../../models/CustomerVisitorIdentity.js";
import CustomerEvent from "../../models/CustomerEvent.js";
import Product from "../../models/Product.js";
import FishSpecimen from "../../models/FishSpecimen.js";

const LOOKBACK_DAYS = 180;
const RECENCY_HALF_LIFE_DAYS = 30;
const MAX_EVENTS = 5000;
const MAX_CATALOGUE_PRICES = 7000;
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const DAY_MS = 24 * 60 * 60 * 1000;

const EVENT_WEIGHTS = Object.freeze({
    product_impression: 1,
    product_click: 2,
    product_view: 3,
    product_search: 4,
    wishlist_add: 6,
    cart_add: 8,
    specimen_impression: 1,
    specimen_click: 2,
    specimen_view: 3,
    specimen_search: 4,
    // Reserved for trusted backend integrations; browser event ingestion rejects these.
    purchase: 12,
    repeat_purchase: 15
});

const EVENT_HALF_LIFE_DAYS = Object.freeze({
    product_impression: 7,
    product_click: 7,
    product_view: 7,
    specimen_impression: 7,
    specimen_click: 7,
    specimen_view: 7,
    product_search: 14,
    specimen_search: 14,
    wishlist_add: 30,
    cart_add: 14,
    purchase: 90,
    repeat_purchase: 90
});

const SEARCH_STOP_WORDS = new Set([
    "the", "and", "for", "with", "from", "this", "that", "into", "your",
    "you", "are", "was", "how", "what", "where", "when", "best", "buy",
    "price", "available", "mizumi", "aquarium", "fish", "product"
]);

const round = value => Math.round((Number(value) + Number.EPSILON) * 10000) / 10000;
const percent = value => Math.round((Number(value) + Number.EPSILON) * 10) / 10;

function badRequest(message) {
    return Object.assign(new Error(message), { statusCode: 400 });
}

function objectId(value) {
    if (!mongoose.isValidObjectId(value)) throw badRequest("A valid customer account is required.");
    return new mongoose.Types.ObjectId(value);
}

function safeDate(value) {
    const date = value instanceof Date ? value : new Date(value);
    return Number.isFinite(date.getTime()) ? date : null;
}

function quantile(sortedValues, fraction) {
    if (!sortedValues.length) return null;
    const index = Math.min(sortedValues.length - 1, Math.max(0, Math.ceil((sortedValues.length - 1) * fraction)));
    return sortedValues[index];
}

/**
 * Price bands are relative to products in the same category where sufficient
 * catalogue data exists. Sparse categories fall back to the active catalogue.
 * No fixed rupee cut-offs are assumed.
 */
export function buildPriceBands(priceRows = []) {
    const grouped = new Map();
    const all = [];

    for (const row of priceRows) {
        const price = Number(row?.price);
        if (!Number.isFinite(price) || price < 0) continue;
        const category = String(row.category || "").trim().toLowerCase() || "__uncategorized__";
        if (!grouped.has(category)) grouped.set(category, []);
        grouped.get(category).push(price);
        all.push(price);
    }

    const makeBand = values => {
        const sorted = [...values].sort((a, b) => a - b);
        return {
            lowerUpper: quantile(sorted, 1 / 3),
            upperUpper: quantile(sorted, 2 / 3),
            sampleSize: sorted.length
        };
    };

    const allBand = makeBand(all);
    const byCategory = new Map();
    for (const [category, values] of grouped) {
        byCategory.set(category, values.length >= 3 ? makeBand(values) : allBand);
    }
    return { all: allBand, byCategory };
}

export function resolvePriceTier(category, price, bands) {
    if (price === null || price === undefined || price === "") return null;
    const value = Number(price);
    if (!Number.isFinite(value) || value < 0 || (bands?.all?.sampleSize || 0) < 3) return null;
    const key = String(category || "").trim().toLowerCase() || "__uncategorized__";
    const band = bands.byCategory?.get(key) || bands.all;
    if (band.lowerUpper === null || band.upperUpper === null) return null;
    if (value <= band.lowerUpper) return "budget";
    if (value <= band.upperUpper) return "standard";
    return "premium";
}

function effectiveEventWeight(event, now) {
    const eventTime = safeDate(event?.createdAt);
    const baseWeight = EVENT_WEIGHTS[event?.eventType] || 0;
    if (!eventTime || baseWeight <= 0) return 0;
    const halfLifeDays = EVENT_HALF_LIFE_DAYS[event.eventType] || RECENCY_HALF_LIFE_DAYS;
    const ageMs = Math.max(0, now.getTime() - eventTime.getTime());
    return baseWeight * Math.pow(0.5, ageMs / (halfLifeDays * DAY_MS));
}

function aggregateInterests(events, field, now) {
    const scores = new Map();
    for (const event of events) {
        const key = String(event[field] || "").trim();
        if (!key) continue;
        const eventTime = safeDate(event.createdAt);
        const weight = effectiveEventWeight(event, now);
        if (!eventTime || weight <= 0) continue;
        const row = scores.get(key) || { score: 0, interactions: 0, lastSeenAt: eventTime };
        row.score += weight;
        row.interactions += 1;
        if (eventTime > row.lastSeenAt) row.lastSeenAt = eventTime;
        scores.set(key, row);
    }
    const total = [...scores.values()].reduce((sum, row) => sum + row.score, 0);
    return [...scores.entries()]
        .map(([key, row]) => ({
            key,
            score: round(row.score),
            sharePercent: total > 0 ? percent(row.score / total * 100) : 0,
            interactions: row.interactions,
            lastSeenAt: row.lastSeenAt
        }))
        .sort((a, b) => b.score - a.score || a.key.localeCompare(b.key))
        .slice(0, 20);
}

function buildPriceTierAffinity(events, bands, now) {
    const scores = {
        budget: { score: 0, interactions: 0 },
        standard: { score: 0, interactions: 0 },
        premium: { score: 0, interactions: 0 }
    };
    for (const event of events) {
        if (event.itemPrice === null || event.itemPrice === undefined || event.itemPrice === "") continue;
        const price = Number(event.itemPrice);
        if (!Number.isFinite(price) || price < 0) continue;
        const tier = resolvePriceTier(event.category, price, bands);
        if (!tier) continue;
        const weight = effectiveEventWeight(event, now);
        if (weight <= 0) continue;
        scores[tier].score += weight;
        scores[tier].interactions += 1;
    }
    const total = Object.values(scores).reduce((sum, row) => sum + row.score, 0);
    return Object.fromEntries(Object.entries(scores).map(([tier, row]) => [tier, {
        // Keep the affinity score on the same 0–100 scale used by the profile
        // schema while preserving a diminishing return for repeated events.
        score: row.score > 0 ? round(100 * row.score / (row.score + 10)) : 0,
        sharePercent: total > 0 ? percent(row.score / total * 100) : 0,
        interactions: row.interactions
    }]));
}

function buildCustomerTierAffinity(events, bands, now) {
    const scores = {
        tier1: { score: 0, interactions: 0 },
        tier2: { score: 0, interactions: 0 },
        tier3: { score: 0, interactions: 0 }
    };
    const varieties = new Set();

    for (const event of events) {
        const weight = effectiveEventWeight(event, now);
        if (weight <= 0) continue;

        const type = String(event.eventType || "");
        const search = String(event.searchQuery || "").toLowerCase();
        const text = [
            search, event.category, event.subcategory, event.species,
            event.itemTitle, event.itemVariety, event.itemGrade, event.itemCareLevel
        ].filter(Boolean).join(" ").toLowerCase();
        const specimenActivity = type.startsWith("specimen_") || event.category === "premium-specimens";
        const beginnerIntent = /\b(beginner|starter|easy[- ]care|hardy|low[- ]maintenance|first[- ]aquarium)\b/.test(text);
        const developingIntent = /\b(aquascap\w*|co2|canister|sump|planted[- ]tank|upgrade|intermediate|advanced|comparison|compare)\b/.test(text);
        const collectorIntent = /\b(rare|show[- ]grade|high[- ]grade|collector|exhibition|champion)\b/.test(text);

        const priceTier = event.itemPrice === null || event.itemPrice === undefined
            ? null
            : resolvePriceTier(event.category, event.itemPrice, bands);

        const signal = { tier1: 0, tier2: 0, tier3: 0 };
        if (specimenActivity) {
            signal.tier1 = 1;
            signal.tier2 = 0.45;
            signal.tier3 = 0.05;
        }
        if (collectorIntent) {
            signal.tier1 = Math.max(signal.tier1, 0.95);
            signal.tier2 = Math.max(signal.tier2, 0.35);
        }
        if (developingIntent) {
            signal.tier2 = Math.max(signal.tier2, 0.85);
            signal.tier1 = Math.max(signal.tier1, 0.25);
        }
        if (beginnerIntent) {
            signal.tier3 = Math.max(signal.tier3, 0.85);
            signal.tier2 = Math.max(signal.tier2, 0.15);
        }

        const category = String(event.category || "").toLowerCase();
        if (/equipment|aquascap|plant/.test(category)) {
            signal.tier2 = Math.max(signal.tier2, 0.45);
            signal.tier3 = Math.max(signal.tier3, 0.15);
        }
        if (priceTier === "budget") signal.tier3 = Math.max(signal.tier3, 0.25);
        if (priceTier === "standard") signal.tier2 = Math.max(signal.tier2, 0.30);
        if (priceTier === "premium") {
            signal.tier2 = Math.max(signal.tier2, 0.35);
            signal.tier1 = Math.max(signal.tier1, 0.15);
        }

        for (const tier of ["tier1", "tier2", "tier3"]) {
            if (signal[tier] > 0) {
                scores[tier].score += weight * signal[tier];
                scores[tier].interactions += 1;
            }
        }

        if (type.startsWith("product_") || type === "wishlist_add" || type === "cart_add") {
            const variety = String(event.subcategory || event.species || "").trim().toLowerCase();
            if (variety) varieties.add(variety);
        }
    }

    if (varieties.size >= 3) {
        scores.tier2.score += Math.min(5, (varieties.size - 2) * 1.5);
        scores.tier2.interactions += 1;
    }

    const total = Object.values(scores).reduce((sum, row) => sum + row.score, 0);
    return Object.fromEntries(Object.entries(scores).map(([tier, row]) => [tier, {
        score: row.score > 0 ? round(100 * row.score / (row.score + 10)) : 0,
        sharePercent: total > 0 ? percent(row.score / total * 100) : 0,
        interactions: row.interactions
    }]));
}

function buildSearchTerms(events, now) {
    const scores = new Map();
    for (const event of events) {
        if (!["product_search", "specimen_search"].includes(event.eventType)) continue;
        const query = String(event.searchQuery || "").toLowerCase();
        const eventTime = safeDate(event.createdAt);
        const weight = effectiveEventWeight(event, now);
        if (!query || !eventTime || weight <= 0) continue;
        const terms = query.split(/[^a-z0-9-]+/i).filter(term =>
            term.length >= 2 && term.length <= 32 && !SEARCH_STOP_WORDS.has(term) && !/^\d+$/.test(term)
        );
        for (const term of new Set(terms)) {
            const row = scores.get(term) || { score: 0, interactions: 0, lastSeenAt: eventTime };
            row.score += weight;
            row.interactions += 1;
            if (eventTime > row.lastSeenAt) row.lastSeenAt = eventTime;
            scores.set(term, row);
        }
    }
    const total = [...scores.values()].reduce((sum, row) => sum + row.score, 0);
    return [...scores.entries()]
        .map(([key, row]) => ({
            key,
            score: round(row.score),
            sharePercent: total > 0 ? percent(row.score / total * 100) : 0,
            interactions: row.interactions,
            lastSeenAt: row.lastSeenAt
        }))
        .sort((a, b) => b.score - a.score || a.key.localeCompare(b.key))
        .slice(0, 12);
}

export function calculateCustomerIntelligence(events = [], priceRows = [], nowValue = new Date()) {
    const now = safeDate(nowValue) || new Date();
    const cutoff = now.getTime() - LOOKBACK_DAYS * DAY_MS;
    const recentEvents = events
        .filter(event => {
            const date = safeDate(event.createdAt);
            return date && date.getTime() >= cutoff && date.getTime() <= now.getTime() + 5 * 60 * 1000;
        })
        .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
        .slice(0, MAX_EVENTS);

    const bands = buildPriceBands(priceRows);
    const firstDates = recentEvents.map(event => safeDate(event.createdAt)).filter(Boolean);
    const lastActivityAt = firstDates.length ? new Date(Math.max(...firstDates.map(date => date.getTime()))) : null;
    const firstActivityAt = firstDates.length ? new Date(Math.min(...firstDates.map(date => date.getTime()))) : null;

    return {
        categoryInterests: aggregateInterests(recentEvents, "category", now),
        subcategoryInterests: aggregateInterests(recentEvents, "subcategory", now),
        speciesInterests: aggregateInterests(recentEvents, "species", now),
        searchTerms: buildSearchTerms(recentEvents, now),
        priceTierAffinity: buildPriceTierAffinity(recentEvents, bands, now),
        tierAffinity: buildCustomerTierAffinity(recentEvents, bands, now),
        intelligence: {
            eventsAnalyzed: recentEvents.length,
            lookbackDays: LOOKBACK_DAYS,
            recencyHalfLifeDays: RECENCY_HALF_LIFE_DAYS,
            firstActivityAt,
            lastActivityAt,
            lastCalculatedAt: now,
            purchaseSignalsAvailable: false
        }
    };
}

export async function linkCustomerVisitor(customerIdValue, visitorIdValue) {
    const customerId = objectId(customerIdValue);
    const visitorId = String(visitorIdValue || "").trim();
    if (!UUID_PATTERN.test(visitorId)) throw badRequest("Invalid visitor identifier.");

    const existing = await CustomerProfile.findOne({ customerId }).select("visitorIds").lean();
    const isNewVisitorForCustomer = !existing?.visitorIds?.includes(visitorId);
    if (existing?.visitorIds?.length >= 100 && !existing.visitorIds.includes(visitorId)) {
        throw Object.assign(new Error("This account has reached its browser identity limit."), { statusCode: 409 });
    }

    try {
        await CustomerVisitorIdentity.findOneAndUpdate(
            { visitorId, customerId },
            { $setOnInsert: { visitorId, customerId } },
            { upsert: true, new: true, setDefaultsOnInsert: true }
        );
    } catch (error) {
        if (error?.code === 11000) {
            throw Object.assign(new Error("This browser identity is already linked to another customer. A new personalisation identity is required."),
                { statusCode: 409, code: "VISITOR_ID_ALREADY_LINKED" });
        }
        throw error;
    }

    const linkedProfile = await CustomerProfile.findOneAndUpdate(
        { customerId },
        { $addToSet: { visitorIds: visitorId } },
        { upsert: true, new: true, setDefaultsOnInsert: true, runValidators: true }
    ).select("visitorIds").lean();

    const result = {
        customerId: String(customerId),
        visitorIdentityCount: linkedProfile?.visitorIds?.length || 0
    };

    // The first authenticated link folds pre-login anonymous events into the account profile.
    if (isNewVisitorForCustomer) {
        const rebuilt = await rebuildCustomerIntelligence(customerId);
        result.eventsAnalyzed = rebuilt.intelligence.eventsAnalyzed;
    }
    return result;
}

export async function rebuildCustomerIntelligence(customerIdValue, now = new Date()) {
    const customerId = objectId(customerIdValue);
    const profile = await CustomerProfile.findOne({ customerId }).select("visitorIds").lean();
    if (!profile) return getEmptyCustomerIntelligence(now);

    const visitorIds = [...new Set((profile.visitorIds || []).filter(id => UUID_PATTERN.test(id)))];
    const start = new Date(now.getTime() - LOOKBACK_DAYS * DAY_MS);
    const eventMatch = {
        createdAt: { $gte: start, $lte: new Date(now.getTime() + 5 * 60 * 1000) },
        $or: [
            { customerId },
            ...(visitorIds.length ? [{ visitorId: { $in: visitorIds } }] : [])
        ]
    };

    const [events, products, specimens] = await Promise.all([
        CustomerEvent.find(eventMatch).sort({ createdAt: -1 }).limit(MAX_EVENTS).lean(),
        Product.find({ isActive: true, stock: { $gt: 0 } })
            .select("category price").limit(MAX_CATALOGUE_PRICES).lean(),
        FishSpecimen.find({ isPublished: true, status: "available" })
            .select("price").limit(MAX_CATALOGUE_PRICES).lean()
    ]);

    const priceRows = [
        ...products.map(item => ({ category: item.category || "__uncategorized__", price: item.price })),
        ...specimens.map(item => ({ category: "premium-specimens", price: item.price }))
    ];
    const calculated = calculateCustomerIntelligence(events, priceRows, now);

    await CustomerProfile.updateOne(
        { customerId },
        { $set: calculated },
        { runValidators: true }
    );

    return {
        customerId: String(customerId),
        visitorIdentityCount: visitorIds.length,
        ...calculated
    };
}

function getEmptyCustomerIntelligence(now = new Date()) {
    return {
        customerId: null,
        visitorIdentityCount: 0,
        categoryInterests: [],
        subcategoryInterests: [],
        speciesInterests: [],
        searchTerms: [],
        priceTierAffinity: {
            budget: { score: 0, sharePercent: 0, interactions: 0 },
            standard: { score: 0, sharePercent: 0, interactions: 0 },
            premium: { score: 0, sharePercent: 0, interactions: 0 }
        },
        tierAffinity: {
            tier1: { score: 0, sharePercent: 0, interactions: 0 },
            tier2: { score: 0, sharePercent: 0, interactions: 0 },
            tier3: { score: 0, sharePercent: 0, interactions: 0 }
        },
        intelligence: {
            eventsAnalyzed: 0,
            lookbackDays: LOOKBACK_DAYS,
            recencyHalfLifeDays: RECENCY_HALF_LIFE_DAYS,
            firstActivityAt: null,
            lastActivityAt: null,
            lastCalculatedAt: now,
            purchaseSignalsAvailable: false
        }
    };
}

export async function getCustomerIntelligence(customerIdValue) {
    const customerId = objectId(customerIdValue);
    const exists = await CustomerProfile.exists({ customerId });
    if (!exists) {
        return { ...getEmptyCustomerIntelligence(), customerId: String(customerId) };
    }
    return rebuildCustomerIntelligence(customerId);
}
