import test from "node:test";
import assert from "node:assert/strict";
import { PUBLIC_PRODUCT_FIELDS, toPublicProduct } from "../utils/publicProduct.js";

test("public product responses include an explicitly configured old price", () => {
    assert.ok(PUBLIC_PRODUCT_FIELDS.includes("oldPrice"));
    const product = toPublicProduct({
        _id: "product-test",
        name: "Ashian Arowana",
        price: 5000,
        oldPrice: 6500
    });
    assert.equal(product.oldPrice, 6500);
    assert.equal(product.price, 5000);
});

test("legacy products without an old price remain valid and do not invent one", () => {
    const product = toPublicProduct({
        _id: "legacy-product",
        name: "Legacy product",
        price: 500
    });
    assert.equal(Object.hasOwn(product, "oldPrice"), false);
});
