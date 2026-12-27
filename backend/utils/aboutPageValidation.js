import { isSafeContentUrl } from "./safeContentUrl.js";

const SECTION_TEXT_LIMITS = Object.freeze({
    eyebrow: 220,
    heading: 220,
    description: 1500,
    imageAlt: 220,
    caption: 220,
    buttonText: 220,
    buttonUrl: 500,
    imageUrl: 500
});
const URL_FIELDS = new Set(["buttonUrl", "imageUrl"]);
const ALLOWED_SECTION_FIELDS = new Set([
    "key", "isActive", "images", ...Object.keys(SECTION_TEXT_LIMITS)
]);
const isRecord = value => value !== null && typeof value === "object" && !Array.isArray(value);

export function validateAboutPagePayload(body, defaults) {
    const errors = [];
    if (!isRecord(body)) {
        return { valid: false, errors: ["Request body must be a JSON object."] };
    }
    if (Object.keys(body).some(key => key !== "sections")) {
        errors.push("Request body contains unsupported fields.");
    }
    if (!Array.isArray(body.sections) || body.sections.length !== defaults.length) {
        errors.push(`About page must contain exactly ${defaults.length} sections.`);
        return { valid: false, errors };
    }

    const incomingByKey = new Map();
    for (const section of body.sections) {
        if (!isRecord(section) || typeof section.key !== "string" || !section.key.trim()) {
            errors.push("Each About section must be an object with a valid key.");
            continue;
        }
        const key = section.key.trim();
        if (incomingByKey.has(key)) {
            errors.push(`Duplicate About section: ${key}.`);
            continue;
        }
        incomingByKey.set(key, section);
        if (!defaults.some(item => item.key === key)) {
            errors.push(`Unknown About section: ${key}.`);
        }
    }

    for (const item of defaults) {
        if (!incomingByKey.has(item.key)) errors.push(`Missing About section: ${item.key}.`);
    }
    if (errors.length) return { valid: false, errors };

    const sections = defaults.map(base => {
        const incoming = incomingByKey.get(base.key);
        const section = { key: base.key };

        for (const field of Object.keys(incoming)) {
            if (!ALLOWED_SECTION_FIELDS.has(field)) {
                errors.push(`Section ${base.key} contains unsupported field: ${field}.`);
            }
        }

        for (const [field, maxLength] of Object.entries(SECTION_TEXT_LIMITS)) {
            if (!Object.hasOwn(incoming, field)) continue;
            const value = incoming[field];
            if (typeof value !== "string") {
                errors.push(`Section ${base.key}.${field} must be a string.`);
                continue;
            }
            const clean = value.trim();
            if (clean.length > maxLength) {
                errors.push(`Section ${base.key}.${field} exceeds ${maxLength} characters.`);
                continue;
            }
            if (URL_FIELDS.has(field) && !isSafeContentUrl(clean, { allowEmpty: true, maxLength })) {
                errors.push(`Section ${base.key}.${field} must be an HTTPS URL or a relative path.`);
                continue;
            }
            section[field] = clean;
        }

        let images = [];
        if (Object.hasOwn(incoming, "images")) {
            if (!Array.isArray(incoming.images)) {
                errors.push(`Section ${base.key}.images must be an array.`);
            } else if (incoming.images.length > 12) {
                errors.push(`Section ${base.key} can contain no more than 12 images.`);
            } else {
                images = incoming.images.map((url, index) => {
                    if (typeof url !== "string" || !url.trim() ||
                        !isSafeContentUrl(url, { maxLength: 500 })) {
                        errors.push(`Section ${base.key}.images[${index}] must be a valid HTTPS URL or relative path.`);
                        return "";
                    }
                    return url.trim();
                });
            }
        } else if (typeof section.imageUrl === "string" && section.imageUrl) {
            images = [section.imageUrl];
        }

        section.images = images;
        section.imageUrl = images.length
            ? images[0]
            : (Object.hasOwn(incoming, "images") ? "" : section.imageUrl || "");

        if (Object.hasOwn(incoming, "isActive")) {
            if (typeof incoming.isActive !== "boolean") {
                errors.push(`Section ${base.key}.isActive must be a boolean.`);
            } else {
                section.isActive = incoming.isActive;
            }
        } else {
            section.isActive = base.isActive;
        }

        return section;
    });

    return errors.length ? { valid: false, errors } : { valid: true, sections };
}
