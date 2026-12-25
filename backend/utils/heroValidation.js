import { isSafeContentUrl } from "./safeContentUrl.js";

const STRING_LIMITS = Object.freeze({
    eyebrow: 100,
    heading: 180,
    description: 500,
    primaryButtonText: 60,
    primaryButtonUrl: 300,
    secondaryButtonText: 60,
    secondaryButtonUrl: 300,
    heroNote: 150,
    imageUrl: 1000,
    shopImageUrl: 1000,
    shopEyebrow: 100,
    shopHeading: 180,
    shopDescription: 500,
    shopNote: 180,
    shopCollectionEyebrow: 100,
    shopCollectionHeading: 120,
    shopCollectionHint: 180,
    shopProductsEyebrow: 100,
    shopProductsHeading: 120,
    shopProductsDescription: 300,
    shopCareEyebrow: 100,
    shopCareHeading: 180,
    shopCareDescription: 400,
    shopCareButtonText: 60,
    shopCareButtonUrl: 300
});
const URL_FIELDS = new Set(["primaryButtonUrl", "secondaryButtonUrl", "imageUrl", "shopImageUrl", "shopCareButtonUrl"]);
const SHOP_HERO_CATEGORIES = new Set(["fish", "plants", "equipment", "food"]);
const NUMERIC_FIELDS = new Set(["imagePositionX", "imagePositionY", "overlayOpacity"]);
const ALLOWED_FIELDS = new Set([
    ...Object.keys(STRING_LIMITS),
    ...NUMERIC_FIELDS,
    "shopHeroImages",
    "isActive"
]);
const isRecord = value => value !== null && typeof value === "object" && !Array.isArray(value);

export function validateHeroPayload(body) {
    const errors = [];
    if (!isRecord(body)) {
        return { valid: false, errors: ["Request body must be a JSON object."] };
    }
    const keys = Object.keys(body);
    if (!keys.length) errors.push("No Hero changes were provided.");
    for (const key of keys) {
        if (!ALLOWED_FIELDS.has(key)) errors.push(`Unsupported Hero field: ${key}.`);
    }

    const updates = {};
    for (const [field, maxLength] of Object.entries(STRING_LIMITS)) {
        if (!Object.hasOwn(body, field)) continue;
        const value = body[field];
        if (typeof value !== "string") {
            errors.push(`${field} must be a string.`);
            continue;
        }
        const clean = value.trim();
        if (clean.length > maxLength) {
            errors.push(`${field} exceeds ${maxLength} characters.`);
            continue;
        }
        if (URL_FIELDS.has(field) && !isSafeContentUrl(clean, {
            allowEmpty: true,
            maxLength
        })) {
            errors.push(`${field} must be an HTTPS URL or a relative path.`);
            continue;
        }
        updates[field] = clean;
    }

    if (Object.hasOwn(body, "shopHeroImages")) {
        if (!isRecord(body.shopHeroImages)) {
            errors.push("shopHeroImages must be an object.");
        } else {
            for (const [category, value] of Object.entries(body.shopHeroImages)) {
                if (!SHOP_HERO_CATEGORIES.has(category)) {
                    errors.push(`Unsupported Shop hero category: ${category}.`);
                    continue;
                }
                if (typeof value !== "string") {
                    errors.push(`shopHeroImages.${category} must be a string.`);
                    continue;
                }
                const clean = value.trim();
                if (clean.length > 1000 || !isSafeContentUrl(clean, { allowEmpty: true, maxLength: 1000 })) {
                    errors.push(`shopHeroImages.${category} must be an HTTPS URL or a relative path.`);
                    continue;
                }
                // Use dotted paths so saving or removing one category preserves the others.
                updates[`shopHeroImages.${category}`] = clean;
            }
            if (!Object.keys(body.shopHeroImages).length) {
                errors.push("shopHeroImages must contain at least one category.");
            }
        }
    }

    for (const field of NUMERIC_FIELDS) {
        if (!Object.hasOwn(body, field)) continue;
        const value = body[field];
        if (!((typeof value === "number" && Number.isFinite(value)) ||
            (typeof value === "string" && value.trim() !== "" && Number.isFinite(Number(value.trim()))))) {
            errors.push(`${field} must be a valid number between 0 and 100.`);
            continue;
        }
        const number = Number(value);
        if (number < 0 || number > 100) {
            errors.push(`${field} must be between 0 and 100.`);
            continue;
        }
        updates[field] = number;
    }

    if (Object.hasOwn(body, "isActive")) {
        if (typeof body.isActive !== "boolean") {
            errors.push("isActive must be true or false.");
        } else {
            updates.isActive = body.isActive;
        }
    }

    return errors.length ? { valid: false, errors } : { valid: true, updates };
}
