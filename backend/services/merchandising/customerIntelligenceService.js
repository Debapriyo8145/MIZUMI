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
    product_impression: 0.12,
    product_click: 0.40,
    product_view: 1,
    wishlist_add: 1.8,
    cart_add: 2.6,
    specimen_impression: 0.15,
    specimen_click: 0.5,
    specimen_view: 1.2,
    product_search: 0.55,
    specimen_search: 0.65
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

function aggregateInterests(events, field, now, halfLifeDays, bands = null) {
    const scores = new Map();
    const halfLifeMs = halfLifeDays * DAY_MS;

    for (const event of events) {
        const key = String(event[field] || "").trim();
        if (!key) continue;
        const eventTime = safeDate(event.createdAt);
        if (!eventTime) continue;
        const ageMs = Math.max(0, now.getTime() - eventTime.getTime());
        const decay = Math.pow(0.5, ageMs / halfLifeMs);
        const weight = (EVENT_WEIGHTS[event.eventType] || 0) * decay;
        if (weight <= 0) continue;

        const existing = scores.get(key) || { score: 0, interactions: 0, lastSeenAt: eventTime };
        existing.score += weight;
        existing.interactions += 1;
        if (eventTime > existing.lastSeenAt) existing.lastSeenAt = eventTime;
        scores.set(key, existing);
    }

    const total = [...scores.values()].reduce((sum, item) => sum + item.score, 0);
    return [...scores.entries()]
        .map(([key, value]) => ({
            key,
            score: round(value.score),
            sharePercent: total > 0 ? percent(value.score / total * 100) : 0,
            interactions: value.interactions,
            lastSeenAt: value.lastSeenAt
        }))
        .sort((a, b) => b.score - a.score || a.key.localeCompare(b.key))
        .slice(0, 20);
}

function buildTierAffinity(events, bands, now, halfLifeDays) {
    const scores = {
        budget: { score: 0, interactions: 0 },
        standard: { score: 0, interactions: 0 },
        premium: { score: 0, interactions: 0 }
    };
    const halfLifeMs = halfLifeDays * DAY_MS;

    for (const event of events) {
        if (event.itemPrice === null || event.itemPrice === undefined || event.itemPrice === "") continue;
        const price = Number(event.itemPrice);
        if (!Number.isFinite(price) || price < 0) continue;
        const tier = resolvePriceTier(event.category, price, bands);
        if (!tier) continue;
        const eventTime = safeDate(event.createdAt);
        if (!eventTime) continue;
        const ageMs = Math.max(0, now.getTime() - eventTime.getTime());
        const decay = Math.pow(0.5, ageMs / halfLifeMs);
        const score = (EVENT_WEIGHTS[event.eventType] || 0) * decay;
        if (score <= 0) continue;
        scores[tier].score += score;
        scores[tier].interactions += 1;
    }

    const total = Object.values(scores).reduce((sum, item) => sum + item.score, 0);
    return Object.fromEntries(Object.entries(scores).map(([tier, value]) => [tier, {
        score: round(value.score),
        sharePercent: total > 0 ? percent(value.score / total * 100) : 0,
        interactions: value.interactions
    }]));
}

function buildSearchTerms(events, now, halfLifeDays) {
    const scores = new Map();
    const halfLifeMs = halfLifeDays * DAY_MS;
    for (const event of events) {
        if (!["product_search", "specimen_search"].includes(event.eventType)) continue;
        const query = String(event.searchQuery || "").toLowerCase();
        const eventTime = safeDate(event.createdAt);
        if (!query || !eventTime) continue;
        const decay = Math.pow(0.5, Math.max(0, now.getTime() - eventTime.getTime()) / halfLifeMs);
        const weight = (EVENT_WEIGHTS[event.eventType] || 0) * decay;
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
    const total = [...scores.values()].reduce((sum, item) => sum + item.score, 0);
    return [...scores.entries()]
        .map(([key, value]) => ({
            key,
            score: round(value.score),
            sharePercent: total > 0 ? percent(value.score / total * 100) : 0,
            interactions: value.interactions,
            lastSeenAt: value.lastSeenAt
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
        categoryInterests: aggregateInterests(recentEvents, "category", now, RECENCY_HALF_LIFE_DAYS),
        subcategoryInterests: aggregateInterests(recentEvents, "subcategory", now, RECENCY_HALF_LIFE_DAYS),
        speciesInterests: aggregateInterests(recentEvents, "species", now, RECENCY_HALF_LIFE_DAYS),
        searchTerms: buildSearchTerms(recentEvents, now, RECENCY_HALF_LIFE_DAYS),
        priceTierAffinity: buildTierAffinity(recentEvents, bands, now, RECENCY_HALF_LIFE_DAYS),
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
