import mongoose from "mongoose";
import { createHash } from "node:crypto";
import CustomerEvent from "../../models/CustomerEvent.js";
import CustomerProfile from "../../models/CustomerProfile.js";
import CustomerVisitorIdentity from "../../models/CustomerVisitorIdentity.js";
import Product from "../../models/Product.js";
import FishSpecimen from "../../models/FishSpecimen.js";
import Order from "../../models/Order.js";
import PaymentTransaction from "../../models/PaymentTransaction.js";
import {
    calculateCustomerIntelligence,
    rebuildCustomerIntelligence,
    resolvePriceTier
} from "./customerIntelligenceService.js";

const DAY_MS = 24 * 60 * 60 * 1000;
const PROFILE_LOOKBACK_DAYS = 180;
const GLOBAL_LOOKBACK_DAYS = 45;
const GLOBAL_CACHE_MS = 5 * 60 * 1000;
const VISITOR_PROFILE_CACHE_MS = 15 * 1000;
const PROFILE_REFRESH_MS = 30 * 1000;
const MAX_PROFILE_EVENTS = 5000;
const MAX_GLOBAL_EVENTS = 20000;
const MAX_PRICE_ROWS = 7000;
const MAX_PRODUCTS_TO_RANK = 10000;
const MAX_RECENT_IMPRESSIONS = 2000;
const NEW_ARRIVAL_DAYS = 21;
const RECENT_EXPOSURE_DAYS = 7;

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const EVENT_WEIGHTS = Object.freeze({
    product_impression: 1,
    product_click: 2,
    product_view: 3,
    wishlist_add: 6,
    cart_add: 8,
    specimen_impression: 1,
    specimen_click: 2,
    specimen_view: 3
});

const EVENT_HALF_LIFE_DAYS = Object.freeze({
    product_impression: 7,
    product_click: 7,
    product_view: 7,
    specimen_impression: 7,
    specimen_click: 7,
    specimen_view: 7,
    wishlist_add: 30,
    cart_add: 14
});

const PRODUCT_FORMULA = Object.freeze({
    interest: 0.25,
    conversion: 0.20,
    value: 0.15,
    quality: 0.15,
    popularity: 0.10,
    freshness: 0.10,
    discovery: 0.05
});

const SPECIMEN_FORMULA = Object.freeze({
    interest: 0.25,
    quality: 0.25,
    uniqueness: 0.15,
    media: 0.15,
    value: 0.10,
    discovery: 0.10
});

const globalStatsCache = new Map();
const verifiedPurchaseCache = new Map();
const visitorProfileCache = new Map();

const clamp = value => Math.min(100, Math.max(0, Number(value) || 0));
const normalise = value => String(value ?? "").trim().toLowerCase().replace(/\s+/g, " ");
const asString = value => String(value ?? "").trim();
const idOf = item => String(item?._id || item?.id || "");

function safeDate(value) {
    const date = value instanceof Date ? value : new Date(value);
    return Number.isFinite(date.getTime()) ? date : null;
}

function nonEmpty(value) {
    if (value === null || value === undefined) return false;
    if (typeof value === "string") return value.trim().length > 0;
    if (typeof value === "number") return Number.isFinite(value);
    if (typeof value === "boolean") return true;
    return false;
}

function scoreRows(rows, value) {
    if (!Array.isArray(rows) || rows.length === 0) return null;
    const key = normalise(value);
    if (!key) return 0;
    const scores = rows.map(row => Math.max(0, Number(row?.score) || 0));
    const max = Math.max(0, ...scores);
    if (!max) return null;
    const row = rows.find(item => normalise(item?.key) === key);
    return row ? clamp((Number(row.score) || 0) / max * 100) : 0;
}

function searchMatchScore(rows, searchableText) {
    if (!Array.isArray(rows) || !rows.length) return null;
    const terms = rows.filter(row => normalise(row?.key) && Number(row?.score) > 0);
    if (!terms.length) return null;
    const total = terms.reduce((sum, row) => sum + Number(row.score), 0);
    if (!total) return null;
    const text = normalise(searchableText);
    const matched = terms.reduce((sum, row) => {
        const term = normalise(row.key);
        return text.includes(term) ? sum + Number(row.score) : sum;
    }, 0);
    return clamp(matched / total * 100);
}

function weightedMean(parts, fallback = 50) {
    const usable = parts.filter(part => part.value !== null && part.value !== undefined);
    if (!usable.length) return fallback;
    const weight = usable.reduce((sum, part) => sum + part.weight, 0);
    if (!weight) return fallback;
    return clamp(usable.reduce((sum, part) => sum + part.value * part.weight, 0) / weight);
}

export function isVisitorIdentityAuthorizedForRanking({ visitorId, customerId = null, linkedIdentity = null } = {}) {
    const id = String(visitorId || "").trim();
    if (!UUID_PATTERN.test(id)) return false;
    if (customerId && mongoose.isValidObjectId(customerId)) {
        return String(linkedIdentity?.customerId || "") === String(customerId);
    }
    return !linkedIdentity;
}

function tierScores(profile) {
    return {
        tier1: clamp(profile?.tierAffinity?.tier1?.score),
        tier2: clamp(profile?.tierAffinity?.tier2?.score),
        tier3: clamp(profile?.tierAffinity?.tier3?.score)
    };
}

export function hasPersonalizationSignals(profile) {
    if (!profile) return false;
    const interestRows = [
        profile.categoryInterests,
        profile.subcategoryInterests,
        profile.speciesInterests,
        profile.searchTerms
    ];
    if (interestRows.some(rows => Array.isArray(rows) && rows.some(row => Number(row?.score) > 0))) return true;
    const tiers = tierScores(profile);
    return tiers.tier1 > 0 || tiers.tier2 > 0 || tiers.tier3 > 0;
}

function productTraits(product) {
    const specs = product?.specifications && typeof product.specifications === "object" ? product.specifications : {};
    return [
        product?.name,
        product?.category,
        product?.subcategory,
        product?.tag,
        product?.description,
        (nonEmpty(product?.care) && normalise(product.care) !== "beginner" ? product.care : ""),
        specs.careLevel,
        specs.typeName,
        specs.temperament,
        specs.diet,
        specs.suitableAquariumType
    ].filter(Boolean).join(" ");
}

function productTierFit(product) {
    const text = normalise(productTraits(product));
    const beginner = /\b(beginner|starter|hardy|easy[- ]care|low[- ]maintenance|entry[- ]level)\b/.test(text);
    const developing = /\b(aquascap\w*|co2|canister|sump|planted[- ]tank|intermediate|advanced|upgrade|speciali[sz]ed)\b/.test(text);
    const collector = /\b(rare|show[- ]grade|high[- ]grade|collector|exhibition|champion|premium[- ]specimen)\b/.test(text);

    if (collector) return { tier1: 100, tier2: 78, tier3: 30 };
    if (developing) return { tier1: 68, tier2: 100, tier3: 42 };
    if (beginner) return { tier1: 28, tier2: 58, tier3: 100 };
    return { tier1: 50, tier2: 50, tier3: 50 };
}

function weightedTierFit(profile, fit) {
    const scores = tierScores(profile);
    const total = scores.tier1 + scores.tier2 + scores.tier3;
    if (!total) return 50;
    return clamp((
        scores.tier1 * fit.tier1 +
        scores.tier2 * fit.tier2 +
        scores.tier3 * fit.tier3
    ) / total);
}

function productInterestScore(product, profile) {
    if (!hasPersonalizationSignals(profile)) return 50;
    const specs = product?.specifications && typeof product.specifications === "object" ? product.specifications : {};
    const searchable = productTraits(product);
    const behaviour = weightedMean([
        { value: scoreRows(profile.categoryInterests, product.category), weight: 0.30 },
        { value: scoreRows(profile.subcategoryInterests, product.subcategory), weight: 0.30 },
        { value: scoreRows(profile.speciesInterests, specs.scientificName), weight: 0.25 },
        { value: searchMatchScore(profile.searchTerms, searchable), weight: 0.15 }
    ], 50);
    const segmentFit = weightedTierFit(profile, productTierFit(product));
    return clamp(behaviour * 0.75 + segmentFit * 0.25);
}

function productQualityScore(product) {
    const specs = product?.specifications && typeof product.specifications === "object" ? product.specifications : {};
    const images = [product?.image, ...(Array.isArray(product?.gallery) ? product.gallery : [])].filter(nonEmpty);
    const specKeys = [
        "scientificName", "origin", "size", "temperament", "diet",
        "waterTemperature", "phRange", "minimumTankSize", "careLevel",
        "growthRate", "lightRequirement", "co2Requirement", "brand",
        "modelName", "equipmentType", "dimensions", "compatibility",
        "foodType", "suitableSpecies"
    ];
    const specCount = specKeys.filter(key => nonEmpty(specs[key])).length;
    const care = nonEmpty(specs.careLevel) || (nonEmpty(product?.care) && normalise(product.care) !== "beginner");
    let score = 0;
    score += images.length ? 25 + Math.min(10, (images.length - 1) * 5) : 0;
    score += asString(product?.description).length >= 80 ? 20 : asString(product?.description).length >= 25 ? 10 : 0;
    score += Math.min(30, specCount * 5);
    score += care ? 15 : 0;
    score += nonEmpty(product?.size) || nonEmpty(specs.size) ? 10 : 0;
    return clamp(score);
}

function pricePercentile(price, comparablePrices) {
    const value = Number(price);
    if (!Number.isFinite(value) || !Array.isArray(comparablePrices) || comparablePrices.length < 3) return null;
    const sorted = comparablePrices.map(Number).filter(Number.isFinite).sort((a, b) => a - b);
    if (sorted.length < 3) return null;
    const below = sorted.filter(item => item < value).length;
    const equal = sorted.filter(item => item === value).length;
    return clamp(((below + equal / 2) / sorted.length) * 100);
}

function productValueScore(product, categoryPrices, qualityScore) {
    const percentile = pricePercentile(product.price, categoryPrices);
    if (percentile === null) return 50;
    // An in-catalogue position proxy: value is not equated with the lowest price.
    const pricePosition = clamp(100 - Math.abs(percentile - 45) * 1.15);
    return clamp(pricePosition * 0.55 + qualityScore * 0.45);
}

export function calculateBayesianConversionScore({
    impressions = 0,
    purchases = 0,
    priorRate = 0.02,
    priorImpressions = 50,
    minimumImpressions = 50,
    verified = false
} = {}) {
    const n = Math.max(0, Number(impressions) || 0);
    const conversions = Math.max(0, Number(purchases) || 0);
    const prior = Math.min(1, Math.max(0.0001, Number(priorRate) || 0.02));
    const priorN = Math.max(1, Number(priorImpressions) || 50);
    const minimum = Math.max(1, Number(minimumImpressions) || 50);
    if (!verified || n < minimum || conversions > n) return 50;

    const smoothedRate = (conversions + prior * priorN) / (n + priorN);
    return clamp(100 * smoothedRate / (smoothedRate + prior));
}

function freshnessScore(createdAt, now) {
    const date = safeDate(createdAt);
    if (!date) return 0;
    const ageDays = Math.max(0, (now.getTime() - date.getTime()) / DAY_MS);
    return clamp(100 * Math.exp(-ageDays / 45));
}

function scorePopularity(stats) {
    if (!stats) return 0;
    return Math.max(0, Number(stats.score) || 0);
}

function discoveryScore(item, {
    exposureById = new Map(),
    recentlyExposed = new Set(),
    now = new Date()
} = {}) {
    const id = idOf(item);
    const exposure = Number(exposureById.get(id)?.impressions ?? exposureById.get(id) ?? 0);
    const lowExposure = 100 / (1 + Math.log1p(Math.max(0, exposure)));
    const fresh = freshnessScore(item.createdAt, now);
    const recentPenalty = recentlyExposed.has(id) ? 35 : 0;
    return clamp(lowExposure * 0.60 + fresh * 0.40 - recentPenalty);
}

function stableCompare(a, b, getId = idOf) {
    const aDate = safeDate(a.createdAt)?.getTime() || 0;
    const bDate = safeDate(b.createdAt)?.getTime() || 0;
    return bDate - aDate || getId(a).localeCompare(getId(b));
}

function scoreProduct(product, context) {
    const quality = productQualityScore(product);
    const interest = productInterestScore(product, context.profile);
    const conversion = calculateBayesianConversionScore(context.performanceById.get(idOf(product)) || {});
    const value = productValueScore(product, comparableProductPrices(product, context.categoryPrices), quality);
    const popularity = clamp(context.popularityNormalised.get(idOf(product)) || 0);
    const freshness = freshnessScore(product.createdAt, context.now);
    const discovery = discoveryScore(product, context);
    const parts = {
        interest, conversion, value, quality,
        popularity, freshness, discovery
    };
    const score =
        PRODUCT_FORMULA.interest * interest +
        PRODUCT_FORMULA.conversion * conversion +
        PRODUCT_FORMULA.value * value +
        PRODUCT_FORMULA.quality * quality +
        PRODUCT_FORMULA.popularity * popularity +
        PRODUCT_FORMULA.freshness * freshness +
        PRODUCT_FORMULA.discovery * discovery;

    return { item: product, score: clamp(score), parts };
}

function specimenInterestScore(specimen, profile) {
    if (!hasPersonalizationSignals(profile)) return 50;
    const behaviour = weightedMean([
        { value: scoreRows(profile.speciesInterests, specimen.species), weight: 0.65 },
        { value: scoreRows(profile.categoryInterests, "premium-specimens"), weight: 0.20 },
        { value: searchMatchScore(profile.searchTerms, [specimen.title, specimen.species, specimen.variety].join(" ")), weight: 0.15 }
    ], 50);
    const tiers = tierScores(profile);
    const tierTotal = tiers.tier1 + tiers.tier2 + tiers.tier3;
    const segment = tierTotal
        ? (tiers.tier1 * 100 + tiers.tier2 * 75 + tiers.tier3 * 20) / tierTotal
        : 50;
    return clamp(behaviour * 0.75 + segment * 0.25);
}

function specimenDocumentationScore(specimen) {
    let score = 0;
    const images = Array.isArray(specimen.images) ? specimen.images.filter(nonEmpty) : [];
    score += images.length ? 25 + Math.min(10, (images.length - 1) * 5) : 0;
    score += nonEmpty(specimen.videoUrl) ? 10 : 0;
    score += nonEmpty(specimen.specimenId) ? 10 : 0;
    score += nonEmpty(specimen.species) ? 10 : 0;
    score += nonEmpty(specimen.size?.value) ? 10 : 0;
    score += !["", "unknown", "not_applicable"].includes(normalise(specimen.sex)) ? 5 : 0;
    score += nonEmpty(specimen.grade) ? 5 : 0;
    score += asString(specimen.description).length >= 80 ? 15 : asString(specimen.description).length >= 25 ? 8 : 0;
    score += nonEmpty(specimen.careNotes) ? 10 : 0;
    return clamp(score);
}

function catalogueDistinctivenessScore(specimen, varietyCounts) {
    const key = normalise(specimen.species) + "|" + normalise(specimen.variety || "__unspecified__");
    const count = Math.max(1, Number(varietyCounts.get(key)) || 1);
    // This is catalogue distinctiveness only, not a claim about biological rarity.
    return clamp(100 / (1 + 0.35 * Math.log2(count)));
}

function specimenValueScore(specimen, specimenPrices) {
    const percentile = pricePercentile(specimen.price, specimenPrices);
    if (percentile === null) return 50;
    return clamp(100 - Math.abs(percentile - 45) * 1.15);
}

function scoreSpecimen(specimen, context) {
    const interest = specimenInterestScore(specimen, context.profile);
    // FishSpecimen.grade is free-form; no calibrated numeric quality scale exists.
    // Keep Q neutral until MIZUMI defines and verifies a controlled grading rubric.
    const quality = 50;
    const uniqueness = catalogueDistinctivenessScore(specimen, context.varietyCounts);
    const media = specimenDocumentationScore(specimen);
    const value = specimenValueScore(specimen, context.specimenPrices);
    const discovery = discoveryScore(specimen, context);
    const parts = { interest, quality, uniqueness, media, value, discovery };
    const score =
        SPECIMEN_FORMULA.interest * interest +
        SPECIMEN_FORMULA.quality * quality +
        SPECIMEN_FORMULA.uniqueness * uniqueness +
        SPECIMEN_FORMULA.media * media +
        SPECIMEN_FORMULA.value * value +
        SPECIMEN_FORMULA.discovery * discovery;

    return { item: specimen, score: clamp(score), parts };
}

function buildNormalisedPopularity(statsById) {
    const values = [...statsById.values()].map(row => Math.max(0, Number(row.score) || 0));
    const max = Math.max(0, ...values);
    const logMax = Math.log1p(max);
    const output = new Map();
    for (const [id, row] of statsById) {
        output.set(id, logMax > 0 ? clamp(Math.log1p(Math.max(0, Number(row.score) || 0)) / logMax * 100) : 0);
    }
    return output;
}

export function buildPopularityStats(events = [], field = "product", nowValue = new Date()) {
    const now = safeDate(nowValue) || new Date();
    const totals = new Map();
    const dailyImpressionKeys = new Set();
    for (const event of events) {
        const id = String(event?.[field] || "");
        const weight = EVENT_WEIGHTS[event?.eventType] || 0;
        const date = safeDate(event?.createdAt);
        if (!id || !weight || !date) continue;

        // Count at most one impression per visitor/item/day to reduce refresh inflation.
        if (String(event.eventType).endsWith("_impression") && event.visitorId) {
            const day = date.toISOString().slice(0, 10);
            const key = id + "|" + event.visitorId + "|" + day;
            if (dailyImpressionKeys.has(key)) continue;
            dailyImpressionKeys.add(key);
        }

        const halfLife = EVENT_HALF_LIFE_DAYS[event.eventType] || 7;
        const ageDays = Math.max(0, (now.getTime() - date.getTime()) / DAY_MS);
        const effective = weight * Math.pow(0.5, ageDays / halfLife);
        const row = totals.get(id) || { score: 0, impressions: 0, clicks: 0, views: 0, wishlistAdds: 0, cartAdds: 0 };
        row.score += effective;
        if (event.eventType.endsWith("_impression")) row.impressions += 1;
        if (event.eventType.endsWith("_click")) row.clicks += 1;
        if (event.eventType.endsWith("_view")) row.views += 1;
        if (event.eventType === "wishlist_add") row.wishlistAdds += 1;
        if (event.eventType === "cart_add") row.cartAdds += 1;
        totals.set(id, row);
    }
    return totals;
}

export function calculateProductRankingScore(product, {
    profile = null,
    popularity = 0,
    impressions = 0,
    recentlyExposed = false,
    categoryPrices = [],
    performance = null,
    now = new Date()
} = {}) {
    const exposureById = new Map([[idOf(product), { impressions }]]);
    const recently = recentlyExposed ? new Set([idOf(product)]) : new Set();
    const stats = new Map([[idOf(product), { score: popularity, impressions }]]);
    const context = {
        profile,
        performanceById: new Map([[idOf(product), performance || {}]]),
        categoryPrices: new Map([
            [(normalise(product.category) || "__uncategorized__") + "|*", categoryPrices],
            [(normalise(product.category) || "__uncategorized__") + "|" + normalise(product.subcategory), categoryPrices]
        ]),
        popularityNormalised: buildNormalisedPopularity(stats),
        exposureById,
        recentlyExposed: recently,
        now
    };
    return scoreProduct(product, context);
}

export function calculateSpecimenRankingScore(specimen, {
    profile = null,
    popularity = 0,
    impressions = 0,
    recentlyExposed = false,
    specimenPrices = [],
    varietyCounts = new Map(),
    now = new Date()
} = {}) {
    const id = idOf(specimen);
    const stats = new Map([[id, { score: popularity, impressions }]]);
    const context = {
        profile,
        popularityNormalised: buildNormalisedPopularity(stats),
        exposureById: new Map([[id, { impressions }]]),
        recentlyExposed: recentlyExposed ? new Set([id]) : new Set(),
        specimenPrices,
        varietyCounts,
        now
    };
    return scoreSpecimen(specimen, context);
}

function compareScored(a, b) {
    return b.score - a.score || stableCompare(a.item, b.item);
}

export function allocateDiscoverySlots(scoredItems = [], {
    categoryFilter = "",
    recentlyExposed = new Set(),
    now = new Date(),
    blockSize = 10
} = {}) {
    const ordered = [...scoredItems].sort(compareScored);
    if (ordered.length <= 1) return ordered.map(row => row.item);

    const remaining = new Map(ordered.map(row => [idOf(row.item), row]));
    const result = [];
    const slots = ["top", "top", "top", "top", "top", "top", "underexposed", "underexposed", "new", "alternative"];

    function take(predicate, comparator = compareScored) {
        const candidates = [...remaining.values()].filter(predicate).sort(comparator);
        if (!candidates.length) return null;
        const selected = candidates[0];
        remaining.delete(idOf(selected.item));
        return selected;
    }

    while (remaining.size) {
        const blockStart = result.length;
        const block = [];
        const blockSlots = slots.slice(0, Math.max(1, Math.min(blockSize, slots.length)));

        for (const slot of blockSlots) {
            if (!remaining.size) break;
            let selected = null;
            if (slot === "top") {
                selected = take(() => true);
            } else if (slot === "underexposed") {
                selected = take(row => {
                    const exposure = Number(row.parts?.impressions ?? row.parts?.exposure ?? 0);
                    const relevance = Number(row.parts?.interest ?? row.score);
                    return !recentlyExposed.has(idOf(row.item)) && relevance >= 25 && exposure <= 3;
                }, (a, b) => {
                    const aExposure = Number(a.parts?.impressions ?? a.parts?.exposure ?? 0);
                    const bExposure = Number(b.parts?.impressions ?? b.parts?.exposure ?? 0);
                    return aExposure - bExposure || compareScored(a, b);
                });
            } else if (slot === "new") {
                selected = take(row => {
                    const createdAt = safeDate(row.item.createdAt);
                    return !recentlyExposed.has(idOf(row.item)) &&
                        createdAt && now.getTime() - createdAt.getTime() <= NEW_ARRIVAL_DAYS * DAY_MS;
                }, (a, b) => stableCompare(a.item, b.item) || compareScored(a, b));
            } else if (slot === "alternative") {
                const lockedCategory = normalise(categoryFilter);
                const dimensions = new Set(block.map(item => lockedCategory
                    ? normalise(item.subcategory || item.variety)
                    : normalise(item.category || item.species)));
                selected = take(row => {
                    const itemCategory = normalise(row.item.category);
                    const itemSubcategory = normalise(row.item.subcategory || row.item.variety);
                    const itemSpecies = normalise(row.item.species);
                    if (lockedCategory) {
                        // Candidates were already restricted by the requested category/branch.
                        // A parent category can expand to child slugs, so compare subcategories only.
                        return itemSubcategory && !dimensions.has(itemSubcategory);
                    }
                    const dimension = itemCategory || itemSpecies;
                    return dimension && !dimensions.has(dimension);
                });
            }

            if (!selected) selected = take(() => true);
            if (selected) {
                block.push(selected.item);
            }
        }

        result.push(...block);
        if (result.length === blockStart) break;
    }
    return result;
}

function groupProductPrices(products) {
    const byCategory = new Map();
    const bySubcategory = new Map();
    for (const product of products) {
        const category = normalise(product.category) || "__uncategorized__";
        const subcategory = normalise(product.subcategory);
        const price = Number(product.price);
        if (!Number.isFinite(price) || price < 0) continue;
        if (!byCategory.has(category)) byCategory.set(category, []);
        byCategory.get(category).push(price);
        if (subcategory) {
            const key = category + "|" + subcategory;
            if (!bySubcategory.has(key)) bySubcategory.set(key, []);
            bySubcategory.get(key).push(price);
        }
    }
    const result = new Map();
    for (const [category, prices] of byCategory) result.set(category + "|*", prices);
    for (const [key, prices] of bySubcategory) {
        if (prices.length >= 3) result.set(key, prices);
    }
    return result;
}

function comparableProductPrices(product, priceMap) {
    const category = normalise(product.category) || "__uncategorized__";
    const subcategory = normalise(product.subcategory);
    if (subcategory && priceMap.has(category + "|" + subcategory)) {
        return priceMap.get(category + "|" + subcategory);
    }
    return priceMap.get(category + "|*") || [];
}

function groupSpecimenVarieties(specimens) {
    const map = new Map();
    for (const specimen of specimens) {
        const key = normalise(specimen.species) + "|" + normalise(specimen.variety || "__unspecified__");
        map.set(key, (map.get(key) || 0) + 1);
    }
    return map;
}

function recentExposureMatch({ customerId, visitorId, profile, field, now }) {
    const since = new Date(now.getTime() - RECENT_EXPOSURE_DAYS * DAY_MS);
    const or = [];
    if (customerId && mongoose.isValidObjectId(customerId)) {
        or.push({ customerId });
        if (visitorId && UUID_PATTERN.test(visitorId)) or.push({ visitorId });
        const visitorIds = (profile?.visitorIds || []).filter(id => UUID_PATTERN.test(id));
        if (visitorIds.length) or.push({ visitorId: { $in: visitorIds } });
    } else if (visitorId && UUID_PATTERN.test(visitorId)) {
        or.push({ visitorId });
    }
    if (!or.length) return null;
    return {
        [field === "specimen" ? "specimen" : "product"]: { $exists: true },
        eventType: field === "specimen" ? "specimen_impression" : "product_impression",
        createdAt: { $gte: since, $lte: new Date(now.getTime() + 5 * 60 * 1000) },
        $or: or
    };
}

async function loadRecentExposure(options) {
    const filter = recentExposureMatch(options);
    if (!filter) return new Set();
    const field = options.field === "specimen" ? "specimen" : "product";
    const rows = await CustomerEvent.find(filter)
        .select(field)
        .sort({ createdAt: -1 })
        .limit(MAX_RECENT_IMPRESSIONS)
        .lean();
    return new Set(rows.map(row => String(row[field])).filter(Boolean));
}

async function loadPriceRows() {
    const [products, specimens] = await Promise.all([
        Product.find({ isActive: true, stock: { $gt: 0 } })
            .select("category subcategory price")
            .limit(MAX_PRICE_ROWS)
            .lean(),
        FishSpecimen.find({ isPublished: true, status: "available" })
            .select("price species variety")
            .limit(MAX_PRICE_ROWS)
            .lean()
    ]);
    return [
        ...products.map(row => ({ category: row.category || "__uncategorized__", subcategory: row.subcategory || "", price: row.price })),
        ...specimens.map(row => ({
            category: "premium-specimens",
            price: row.price,
            species: row.species || "",
            variety: row.variety || ""
        }))
    ];
}

function cacheHash(kind, ids) {
    const sorted = [...ids].map(String).sort();
    return kind + ":" + createHash("sha256").update(sorted.join(",")).digest("hex");
}

/**
 * Counts distinct products purchased in server-verified, non-cancelled orders.
 * A PaymentTransaction must be successful (or partially refunded), have a
 * server verification timestamp, and retain a positive refundable balance.
 * Browser event ingestion cannot create or alter these records.
 */
export function buildVerifiedProductPurchasePipeline(
    productIds,
    since,
    now,
    paymentCollectionName = "paymenttransactions"
) {
    const objectIds = (Array.isArray(productIds) ? productIds : [])
        .filter(id => mongoose.isValidObjectId(id))
        .map(id => new mongoose.Types.ObjectId(String(id)));

    if (!objectIds.length) return [];

    return [
        {
            $match: {
                paymentStatus: "paid",
                orderStatus: { $ne: "cancelled" },
                createdAt: { $gte: since, $lte: new Date(now.getTime() + 5 * 60 * 1000) },
                "items.product": { $in: objectIds }
            }
        },
        {
            $lookup: {
                from: paymentCollectionName,
                let: { orderId: "$_id" },
                pipeline: [
                    {
                        $match: {
                            $expr: {
                                $and: [
                                    { $eq: ["$order", "$orderId"] },
                                    { $in: ["$status", ["success", "partially_refunded"]] },
                                    { $eq: [{ $type: "$lastVerifiedAt" }, "date"] },
                                    { $lt: [
                                        { $ifNull: ["$refundedAmount", 0] },
                                        { $ifNull: ["$amount", 0] }
                                    ] }
                                ]
                            }
                        }
                    },
                    { $project: { _id: 1 } }
                ],
                as: "verifiedPayments"
            }
        },
        { $match: { $expr: { $gt: [{ $size: "$verifiedPayments" }, 0] } } },
        { $unwind: "$items" },
        { $match: { "items.product": { $in: objectIds } } },
        {
            $group: {
                _id: "$items.product",
                orderIds: { $addToSet: "$_id" }
            }
        },
        { $project: { purchases: { $size: "$orderIds" } } }
    ];
}

/**
 * Bayesian conversion is only enabled after the database contains at least
 * one verified payment in the active measurement window. This avoids
 * interpreting a disconnected payment integration as zero conversions.
 */
export function buildProductPerformanceMap(productIds, popularityById, purchaseCounts, purchaseDataAvailable) {
    return new Map((productIds || []).map(value => {
        const id = String(value);
        return [id, {
            impressions: Number(popularityById.get(id)?.impressions || 0),
            purchases: Number(purchaseCounts.get(id) || 0),
            verified: purchaseDataAvailable === true
        }];
    }));
}

async function loadVerifiedProductPurchases(ids, now) {
    if (!ids.length) return { counts: new Map(), available: false };

    const key = cacheHash("verified-purchases", ids);
    const cached = verifiedPurchaseCache.get(key);
    if (cached && cached.expiresAt > Date.now()) return cached.promise;

    const since = new Date(now.getTime() - GLOBAL_LOOKBACK_DAYS * DAY_MS);
    const until = new Date(now.getTime() + 5 * 60 * 1000);
    const pipeline = buildVerifiedProductPurchasePipeline(
        ids,
        since,
        now,
        PaymentTransaction.collection.name
    );

    const promise = Promise.all([
        PaymentTransaction.exists({
            order: { $ne: null },
            status: { $in: ["success", "partially_refunded"] },
            lastVerifiedAt: { $gte: since, $lte: until },
            $expr: {
                $lt: [
                    { $ifNull: ["$refundedAmount", 0] },
                    { $ifNull: ["$amount", 0] }
                ]
            }
        }),
        Order.aggregate(pipeline)
    ]).then(([verifiedPaymentExists, rows]) => ({
        available: Boolean(verifiedPaymentExists),
        counts: new Map(rows.map(row => [String(row._id), Number(row.purchases) || 0]))
    })).catch(error => {
        verifiedPurchaseCache.delete(key);
        throw error;
    });

    verifiedPurchaseCache.set(key, { expiresAt: Date.now() + GLOBAL_CACHE_MS, promise });
    if (verifiedPurchaseCache.size > 32) {
        verifiedPurchaseCache.delete(verifiedPurchaseCache.keys().next().value);
    }
    return promise;
}

async function loadGlobalStats(kind, ids, now) {
    if (!ids.length) return new Map();
    const key = cacheHash(kind, ids);
    const cached = globalStatsCache.get(key);
    if (cached && cached.expiresAt > Date.now()) return cached.promise;

    const field = kind === "specimen" ? "specimen" : "product";
    const eventTypes = kind === "specimen"
        ? ["specimen_impression", "specimen_click", "specimen_view"]
        : ["product_impression", "product_click", "product_view", "wishlist_add", "cart_add"];
    const since = new Date(now.getTime() - GLOBAL_LOOKBACK_DAYS * DAY_MS);
    const promise = CustomerEvent.find({
        [field]: { $in: ids },
        eventType: { $in: eventTypes },
        createdAt: { $gte: since, $lte: new Date(now.getTime() + 5 * 60 * 1000) }
    })
        .select(field + " eventType visitorId createdAt")
        .sort({ createdAt: -1 })
        .limit(MAX_GLOBAL_EVENTS)
        .lean()
        .then(events => buildPopularityStats(events, field, now))
        .catch(error => {
            globalStatsCache.delete(key);
            throw error;
        });

    globalStatsCache.set(key, { expiresAt: Date.now() + GLOBAL_CACHE_MS, promise });
    if (globalStatsCache.size > 32) globalStatsCache.delete(globalStatsCache.keys().next().value);
    return promise;
}

async function loadCustomerProfile({ customerId, visitorId, priceRows, now }) {
    const safeVisitorId = String(visitorId || "").trim();
    if (!UUID_PATTERN.test(safeVisitorId)) {
        return { profile: null, identityAllowed: false };
    }

    if (customerId && mongoose.isValidObjectId(customerId)) {
        // Account activity is used only when this consented browser is linked to this account.
        const linkedIdentity = await CustomerVisitorIdentity.findOne({ visitorId: safeVisitorId })
            .select("customerId")
            .lean();
        if (!isVisitorIdentityAuthorizedForRanking({
            visitorId: safeVisitorId,
            customerId,
            linkedIdentity
        })) {
            return { profile: null, identityAllowed: false };
        }

        const existing = await CustomerProfile.findOne({ customerId }).lean();
        if (!existing) return { profile: null, identityAllowed: true };
        const calculatedAt = safeDate(existing.intelligence?.lastCalculatedAt);
        if (calculatedAt && now.getTime() - calculatedAt.getTime() < PROFILE_REFRESH_MS) {
            return { profile: existing, identityAllowed: true };
        }
        const rebuilt = await rebuildCustomerIntelligence(customerId, now);
        return {
            profile: { ...rebuilt, visitorIds: existing.visitorIds || [] },
            identityAllowed: true
        };
    }

    // A browser identifier already associated with an account cannot be used anonymously.
    const linkedIdentity = await CustomerVisitorIdentity.findOne({ visitorId: safeVisitorId })
        .select("customerId")
        .lean();
    if (!isVisitorIdentityAuthorizedForRanking({ visitorId: safeVisitorId, linkedIdentity })) {
        return { profile: null, identityAllowed: false };
    }

    const hash = createHash("sha256").update(safeVisitorId).digest("hex");
    const cached = visitorProfileCache.get(hash);
    if (cached && cached.expiresAt > Date.now()) {
        return { profile: cached.profile, identityAllowed: true };
    }

    const since = new Date(now.getTime() - PROFILE_LOOKBACK_DAYS * DAY_MS);
    const events = await CustomerEvent.find({
        visitorId: safeVisitorId,
        createdAt: { $gte: since, $lte: new Date(now.getTime() + 5 * 60 * 1000) }
    })
        .select("eventType category subcategory species itemPrice itemCareLevel itemGrade itemVariety itemTitle searchQuery createdAt")
        .sort({ createdAt: -1 })
        .limit(MAX_PROFILE_EVENTS)
        .lean();

    const profile = events.length ? calculateCustomerIntelligence(events, priceRows, now) : null;
    visitorProfileCache.set(hash, { expiresAt: Date.now() + VISITOR_PROFILE_CACHE_MS, profile });
    if (visitorProfileCache.size > 1000) visitorProfileCache.delete(visitorProfileCache.keys().next().value);
    return { profile, identityAllowed: true };
}

async function buildRankingContext(items, {
    customerId = null,
    visitorId = null,
    now = new Date(),
    kind = "product"
} = {}) {
    const priceRows = await loadPriceRows();
    const identity = await loadCustomerProfile({ customerId, visitorId, priceRows, now });
    const profile = identity.profile;
    const ids = items.map(idOf).filter(id => mongoose.isValidObjectId(id));
    const [rawStats, recentlyExposed, purchaseStats] = await Promise.all([
        loadGlobalStats(kind, ids, now),
        identity.identityAllowed
            ? loadRecentExposure({ customerId, visitorId, profile, field: kind, now })
            : Promise.resolve(new Set()),
        kind === "product"
            ? loadVerifiedProductPurchases(ids, now)
            : Promise.resolve({ counts: new Map(), available: false })
    ]);

    const popularityNormalised = buildNormalisedPopularity(rawStats);
    const performanceById = kind === "product"
        ? buildProductPerformanceMap(ids, rawStats, purchaseStats.counts, purchaseStats.available)
        : new Map();
    const exposureById = new Map();
    for (const [id, stats] of rawStats) exposureById.set(id, stats);

    return {
        profile,
        popularityNormalised,
        exposureById,
        recentlyExposed,
        categoryPrices: groupProductPrices(priceRows.filter(row => row.category !== "premium-specimens")),
        specimenPrices: priceRows.filter(row => row.category === "premium-specimens").map(row => row.price),
        varietyCounts: groupSpecimenVarieties(priceRows.filter(row => row.category === "premium-specimens")),
        performanceById,
        personalized: hasPersonalizationSignals(profile),
        now
    };
}

export function rankProductsBySignals(products = [], options = {}) {
    const now = safeDate(options.now) || new Date();
    const available = products.filter(item => Number(item.stock) > 0);
    const unavailable = products.filter(item => !(Number(item.stock) > 0));
    const profile = options.profile || null;
    const popularityById = options.popularityById instanceof Map ? options.popularityById : new Map();
    const exposureById = options.exposureById instanceof Map ? options.exposureById : new Map();
    const recentlyExposed = options.recentlyExposed instanceof Set ? options.recentlyExposed : new Set();
    const priceRows = options.priceRows || [];
    const categoryPrices = options.categoryPrices instanceof Map ? options.categoryPrices : groupProductPrices(priceRows);
    const performanceById = options.performanceById instanceof Map ? options.performanceById : new Map();
    const popularityNormalised = options.popularityNormalised instanceof Map
        ? options.popularityNormalised
        : buildNormalisedPopularity(popularityById);
    const context = {
        profile, popularityNormalised, exposureById, recentlyExposed,
        categoryPrices, performanceById, now
    };

    const scored = available.map(product => {
        const stats = options.popularityById?.get?.(idOf(product));
        if (stats && !popularityNormalised.has(idOf(product))) {
            context.popularityNormalised.set(idOf(product), clamp(Number(stats.score) || 0));
        }
        const row = scoreProduct(product, context);
        row.parts.impressions = Number(exposureById.get(idOf(product))?.impressions || 0);
        return row;
    });

    const ranked = allocateDiscoverySlots(scored, {
        categoryFilter: options.categoryFilter || "",
        recentlyExposed,
        now
    });
    const unavailableSorted = unavailable.sort((a, b) => stableCompare(a, b));
    return [...ranked, ...unavailableSorted];
}

export function rankSpecimensBySignals(specimens = [], options = {}) {
    const now = safeDate(options.now) || new Date();
    const profile = options.profile || null;
    const popularityById = options.popularityById instanceof Map ? options.popularityById : new Map();
    const exposureById = options.exposureById instanceof Map ? options.exposureById : new Map();
    const recentlyExposed = options.recentlyExposed instanceof Set ? options.recentlyExposed : new Set();
    const specimenPrices = options.specimenPrices || [];
    const varietyCounts = options.varietyCounts instanceof Map ? options.varietyCounts : groupSpecimenVarieties(specimens);
    const popularityNormalised = options.popularityNormalised instanceof Map
        ? options.popularityNormalised
        : buildNormalisedPopularity(popularityById);
    const context = { profile, popularityNormalised, exposureById, recentlyExposed, specimenPrices, varietyCounts, now };

    const scored = specimens.map(specimen => {
        const stats = popularityById.get(idOf(specimen));
        if (stats && !popularityNormalised.has(idOf(specimen))) {
            context.popularityNormalised.set(idOf(specimen), clamp(Number(stats.score) || 0));
        }
        const row = scoreSpecimen(specimen, context);
        row.parts.impressions = Number(exposureById.get(idOf(specimen))?.impressions || 0);
        return row;
    });
    return allocateDiscoverySlots(scored, { recentlyExposed, now });
}

export async function rankProductsAutomatically(products = [], options = {}) {
    if (!Array.isArray(products) || products.length === 0) {
        return { products: [], personalized: false, strategyVersion: 1 };
    }
    if (products.length > MAX_PRODUCTS_TO_RANK) {
        throw Object.assign(new Error("The filtered catalogue exceeds the automatic ranking limit."), {
            statusCode: 503,
            code: "RANKING_CANDIDATE_LIMIT"
        });
    }

    const now = safeDate(options.now) || new Date();
    const eligible = products.filter(product => Number(product.stock) > 0);
    if (!eligible.length) {
        return {
            products: [...products].sort((a, b) => stableCompare(a, b)),
            personalized: false,
            strategyVersion: 1
        };
    }
    const context = await buildRankingContext(eligible, { ...options, now, kind: "product" });
    const ranked = rankProductsBySignals(products, {
        ...options,
        ...context,
        now,
        categoryFilter: options.categoryFilter || ""
    });
    return {
        products: ranked,
        personalized: context.personalized,
        strategyVersion: 1
    };
}

export async function rankSpecimensAutomatically(specimens = [], options = {}) {
    if (!Array.isArray(specimens) || specimens.length === 0) {
        return { specimens: [], personalized: false, strategyVersion: 1 };
    }

    const now = safeDate(options.now) || new Date();
    const context = await buildRankingContext(specimens, { ...options, now, kind: "specimen" });
    return {
        specimens: rankSpecimensBySignals(specimens, { ...context, now }),
        personalized: context.personalized,
        strategyVersion: 1
    };
}
