// Internal cost and channel-fee details must never leave public product APIs.
export const PUBLIC_PRODUCT_EXCLUSION = "-pricing";

export function toPublicProduct(product) {
    if (!product || typeof product !== "object") return product;
    const result = typeof product.toObject === "function" ? product.toObject() : { ...product };
    delete result.pricing;
    return result;
}

export function toPublicProducts(products) {
    return Array.isArray(products) ? products.map(toPublicProduct) : [];
}
