export const AQUARIUM_CATEGORIES = Object.freeze([
    "fish", "plants", "invertebrates", "equipment", "food"
]);
export const AQUARIUM_STYLES = Object.freeze([
    "planted", "community", "goldfish", "nano", "aquascape", "shrimp", "biotope", "other"
]);
export const EXPERIENCE_LEVELS = Object.freeze([
    "beginner", "intermediate", "experienced", "advanced"
]);

const cleanText = value => typeof value === "string" ? value.trim() : "";
const uniqueChoices = (value, allowed, max, label, errors) => {
    if (!Array.isArray(value)) {
        errors.push(label + " must be a list.");
        return [];
    }
    const normalized = [...new Set(value.map(item => cleanText(item).toLowerCase()))];
    if (normalized.length > max || normalized.some(item => !allowed.includes(item))) {
        errors.push("Choose valid " + label.toLowerCase() + " (up to " + max + ").");
        return [];
    }
    return normalized;
};

export function validateAquariumProfilePayload(body, current = {}) {
    const input = body && typeof body === "object" && !Array.isArray(body) ? body : {};
    const errors = [];
    const displayName = cleanText(input.displayName);
    const bio = cleanText(input.bio);
    const experienceLevel = cleanText(input.experienceLevel).toLowerCase();
    const publicProfileEnabled = input.publicProfileEnabled;

    if (displayName.length > 60 || (displayName && displayName.length < 2)) {
        errors.push("Display name must contain between 2 and 60 characters.");
    }
    if (bio.length > 250) errors.push("Aquarium bio cannot exceed 250 characters.");
    if (experienceLevel && !EXPERIENCE_LEVELS.includes(experienceLevel)) {
        errors.push("Choose a valid aquarium experience level.");
    }
    if (typeof publicProfileEnabled !== "boolean") {
        errors.push("Choose whether your aquarium profile should be public.");
    }
    const favoriteCategories = uniqueChoices(input.favoriteCategories, AQUARIUM_CATEGORIES, 5, "Favourite categories", errors);
    const aquariumStyles = uniqueChoices(input.aquariumStyles, AQUARIUM_STYLES, 8, "Aquarium styles", errors);
    if (publicProfileEnabled === true && displayName.length < 2) {
        errors.push("Add a display name before enabling your public aquarium profile.");
    }

    return {
        valid: errors.length === 0,
        errors,
        profile: {
            displayName,
            bio,
            experienceLevel,
            favoriteCategories,
            aquariumStyles,
            publicProfileEnabled
        }
    };
}

export function validateAquariumShowcasePayload(body) {
    const input = body && typeof body === "object" && !Array.isArray(body) ? body : {};
    const errors = [];
    const title = cleanText(input.title);
    const setupType = cleanText(input.setupType).toLowerCase();
    const description = cleanText(input.description);
    const imageUrl = cleanText(input.imageUrl);

    if (title.length < 2 || title.length > 70) {
        errors.push("Setup title must contain between 2 and 70 characters.");
    }
    if (!AQUARIUM_STYLES.includes(setupType)) {
        errors.push("Choose a valid aquarium setup type.");
    }
    if (description.length > 280) errors.push("Setup description cannot exceed 280 characters.");
    if (imageUrl) {
        try {
            const parsed = new URL(imageUrl);
            if (parsed.protocol !== "https:" || !parsed.hostname || parsed.username || parsed.password || imageUrl.length > 800) {
                errors.push("Use a valid HTTPS image URL.");
            }
        } catch {
            errors.push("Use a valid HTTPS image URL.");
        }
    }

    return {
        valid: errors.length === 0,
        errors,
        item: { title, setupType, description, imageUrl }
    };
}
