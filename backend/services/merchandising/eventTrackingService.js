import mongoose from "mongoose";
import CustomerEvent from "../../models/CustomerEvent.js";
import Product from "../../models/Product.js";
import FishSpecimen from "../../models/FishSpecimen.js";
import CustomerVisitorIdentity from "../../models/CustomerVisitorIdentity.js";

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const PRODUCT_EVENT_TYPES = new Set(["product_impression", "product_click", "product_view", "wishlist_add", "cart_add"]);
const SPECIMEN_EVENT_TYPES = new Set(["specimen_impression", "specimen_click", "specimen_view"]);
const SEARCH_EVENT_TYPES = new Set(["product_search", "specimen_search"]);

function clientError(message) {
    return Object.assign(new Error(message), { statusCode: 400 });
}

function normalizeSourcePage(value) {
    if (value === undefined || value === null || value === "") return "/";
    if (typeof value !== "string") throw clientError("Invalid source page.");
    const path = value.split(/[?#]/, 1)[0].trim();
    if (!path || path.length > 160 || !path.startsWith("/") || path.includes("..") ||
        /[\u0000-\u001f<>]/.test(path)) throw clientError("Invalid source page.");
    return path;
}

export function normalizeEventPayload(raw) {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) throw clientError("Each event must be an object.");
    const eventId = String(raw.eventId || "").trim();
    const visitorId = String(raw.visitorId || "").trim();
    const sessionId = String(raw.sessionId || "").trim();
    const eventType = String(raw.eventType || "").trim();

    if (!UUID_PATTERN.test(eventId)) throw clientError("Invalid event ID.");
    if (!UUID_PATTERN.test(visitorId)) throw clientError("Invalid visitor ID.");
    if (!UUID_PATTERN.test(sessionId)) throw clientError("Invalid session ID.");
    if (!PRODUCT_EVENT_TYPES.has(eventType) && !SPECIMEN_EVENT_TYPES.has(eventType) &&
        !SEARCH_EVENT_TYPES.has(eventType)) throw clientError("Unsupported event type.");

    const normalized = { eventId, visitorId, sessionId, eventType, sourcePage: normalizeSourcePage(raw.sourcePage) };
    if (PRODUCT_EVENT_TYPES.has(eventType)) {
        const productId = String(raw.productId || "").trim();
        if (!mongoose.isValidObjectId(productId)) throw clientError("A valid product ID is required for this event.");
        normalized.productId = productId;
    } else if (SPECIMEN_EVENT_TYPES.has(eventType)) {
        const specimenId = String(raw.specimenId || "").trim().toUpperCase();
        if (!/^[A-Z0-9-]{1,32}$/.test(specimenId)) throw clientError("A valid specimen ID is required for this event.");
        normalized.specimenId = specimenId;
    } else {
        const searchQuery = String(raw.searchQuery || "").trim();
        if (searchQuery.length < 2 || searchQuery.length > 120) {
            throw clientError("Search queries must contain between 2 and 120 characters.");
        }
        // Avoid retaining obvious email addresses or phone numbers typed into search.
        normalized.searchQuery = searchQuery
            .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, "[redacted]")
            .replace(/\+?\d[\d\s().-]{7,}\d/g, "[redacted]");
    }
    return normalized;
}

export function assertVisitorIdentityOwnership(visitorIds, customerId, linkedIdentities = []) {
    const owners = new Map(linkedIdentities.map(item => [String(item.visitorId), String(item.customerId)]));
    for (const visitorId of visitorIds) {
        const ownerId = owners.get(String(visitorId));
        if (!ownerId && customerId) {
            throw Object.assign(new Error("This browser identity must be linked to your account before activity can be recorded."),
                { statusCode: 409, code: "VISITOR_ID_NOT_LINKED" });
        }
        if (ownerId && (!customerId || ownerId !== String(customerId))) {
            throw Object.assign(new Error("This browser identity belongs to a different customer account."),
                { statusCode: 409, code: "VISITOR_ID_ALREADY_LINKED" });
        }
    }
}

export async function ingestCustomerEvents(rawEvents, customerId = null) {
    if (!Array.isArray(rawEvents) || rawEvents.length < 1 || rawEvents.length > 20) {
        throw clientError("Submit between 1 and 20 events per request.");
    }
    const normalized = rawEvents.map(normalizeEventPayload);
    const visitorIds = [...new Set(normalized.map(event => event.visitorId))];
    const linkedIdentities = await CustomerVisitorIdentity.find({
        visitorId: { $in: visitorIds }
    }).select("visitorId customerId").lean();
    assertVisitorIdentityOwnership(visitorIds, customerId, linkedIdentities);
    const prepared = [];

    for (const event of normalized) {
        const document = {
            eventId: event.eventId, eventType: event.eventType, visitorId: event.visitorId,
            sessionId: event.sessionId,
            customerId: customerId && mongoose.isValidObjectId(customerId) ? customerId : null,
            sourcePage: event.sourcePage
        };
        if (event.productId) {
            const product = await Product.findOne({ _id: event.productId, isActive: true })
                .select("_id name category subcategory price care specifications.scientificName specifications.careLevel").lean();
            if (!product) throw clientError("A product in the event is unavailable.");
            document.product = product._id;
            document.category = product.category || "";
            document.subcategory = product.subcategory || "";
            document.species = String(product.specifications?.scientificName || "").trim().slice(0, 120);
            document.itemPrice = Number.isFinite(Number(product.price)) ? Number(product.price) : null;
            // Ignore the Product schema's default "Beginner" label; only explicit care data is a tier signal.
            const explicitCare = String(product.specifications?.careLevel || "").trim();
            const legacyCare = String(product.care || "").trim();
            document.itemCareLevel = (explicitCare || (legacyCare.toLowerCase() !== "beginner" ? legacyCare : "")).slice(0, 80);
            document.itemTitle = String(product.name || "").trim().slice(0, 160);
        }
        if (event.specimenId) {
            const specimen = await FishSpecimen.findOne({ specimenId: event.specimenId })
                .select("_id species price grade variety title").lean();
            if (!specimen) throw clientError("A specimen in the event could not be found.");
            document.specimen = specimen._id;
            document.category = "premium-specimens";
            document.species = specimen.species || "";
            document.itemPrice = Number.isFinite(Number(specimen.price)) ? Number(specimen.price) : null;
            document.itemGrade = String(specimen.grade || "").trim().slice(0, 80);
            document.itemVariety = String(specimen.variety || "").trim().slice(0, 120);
            document.itemTitle = String(specimen.title || "").trim().slice(0, 160);
        }
        if (event.searchQuery) document.searchQuery = event.searchQuery;
        prepared.push(document);
    }

    let accepted = 0;
    let duplicates = 0;
    for (const document of prepared) {
        try {
            const result = await CustomerEvent.updateOne(
                { eventId: document.eventId },
                { $setOnInsert: document },
                { upsert: true }
            );
            if (result.upsertedCount === 1 || result.upsertedId) accepted++;
            else duplicates++;
        } catch (error) {
            if (error?.code === 11000) duplicates++;
            else throw error;
        }
    }
    return { accepted, duplicates };
}
