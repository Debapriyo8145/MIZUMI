// Public catalogue contract. Add fields here only after confirming they are required by the storefront.
export const PUBLIC_PRODUCT_FIELDS = Object.freeze([
    "_id", "sku", "name", "category", "subcategory", "price", "oldPrice", "stock", "tag",
    "description", "image", "gallery", "specifications", "size", "care", "isActive", "createdAt"
]);

// These are the category-defined specification fields consumed by the storefront.
// Unknown Mixed-schema properties (including internal notes/costs) are never serialized.
export const PUBLIC_PRODUCT_SPECIFICATION_FIELDS = Object.freeze([
    "scientificName", "origin", "size", "temperament", "diet",
    "waterTemperature", "phRange", "minimumTankSize", "careLevel",
    "growthRate", "lightRequirement", "co2Requirement", "placement", "temperature",
    "brand", "modelName", "equipmentType", "powerConsumption", "voltage",
    "dimensions", "compatibility", "material", "typeName", "weight", "colour",
    "suitableAquariumType", "foodType", "suitableSpecies", "pelletSize",
    "feedingInstructions", "netWeight", "expiryInformation"
]);

export const PUBLIC_PRODUCT_PROJECTION = PUBLIC_PRODUCT_FIELDS.join(" ");

export function toPublicSpecifications(value) {
    if (!value || typeof value !== "object" || Array.isArray(value)) return {};
    const result = {};
    for (const key of PUBLIC_PRODUCT_SPECIFICATION_FIELDS) {
        if (!Object.hasOwn(value, key)) continue;
        const item = value[key];
        if (typeof item === "string" || typeof item === "boolean" ||
            (typeof item === "number" && Number.isFinite(item))) {
            result[key] = item;
        }
    }
    return result;
}

export function toPublicProduct(product) {
    if (!product || typeof product !== "object") return product;
    const source = typeof product.toObject === "function" ? product.toObject() : product;
    const result = {};
    for (const field of PUBLIC_PRODUCT_FIELDS) {
        if (!Object.hasOwn(source, field)) continue;
        result[field] = field === "specifications"
            ? toPublicSpecifications(source[field])
            : source[field];
    }
    return result;
}

export function toPublicProducts(products) {
    return Array.isArray(products) ? products.map(toPublicProduct) : [];
}
