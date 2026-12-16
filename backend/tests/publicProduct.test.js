import test from "node:test";
import assert from "node:assert/strict";
import { PUBLIC_PRODUCT_EXCLUSION, toPublicProduct, toPublicProducts } from "../utils/publicProduct.js";

test("public product queries exclude the internal pricing object", () => {
    assert.equal(PUBLIC_PRODUCT_EXCLUSION, "-pricing");
});

test("removes internal costs and marketplace fees while preserving storefront fields", () => {
    const source = {
        _id: "product-id", name: "Blue Betta", price: 399, stock: 4,
        image: "/uploads/blue-betta.webp",
        pricing: { productCost: 120, packagingCost: 25, website: { actualShippingCost: 80 }, marketplace: { commissionPercent: 17 } }
    };
    assert.deepEqual(toPublicProduct(source), {
        _id: "product-id", name: "Blue Betta", price: 399, stock: 4, image: "/uploads/blue-betta.webp"
    });
    assert.ok(Object.hasOwn(source, "pricing"), "source must not be mutated");
});

test("handles Mongoose-like documents through their toObject method", () => {
    const result = toPublicProduct({ toObject() { return { name: "Goldfish", price: 250, pricing: { productCost: 40 } }; } });
    assert.deepEqual(result, { name: "Goldfish", price: 250 });
});

test("sanitizes product lists and safely handles non-array input", () => {
    assert.deepEqual(toPublicProducts([
        { name: "Fish", pricing: { productCost: 10 } },
        { name: "Plant", pricing: { productCost: 5 } }
    ]), [{ name: "Fish" }, { name: "Plant" }]);
    assert.deepEqual(toPublicProducts(null), []);
});
