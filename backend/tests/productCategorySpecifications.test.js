import test from "node:test";
import assert from "node:assert/strict";
import { normalizeCategorySpecifications } from "../controllers/productCategoryController.js";

test("category normalizer accepts configured visible product specification fields", async () => {
    const result = await normalizeCategorySpecifications("betta", {
        scientificName: "Betta splendens",
        origin: "Thailand",
        waterTemperature: "24–28°C"
    });
    assert.deepEqual(result, {
        scientificName: "Betta splendens",
        origin: "Thailand",
        waterTemperature: "24–28°C"
    });
});

test("category normalizer drops legacy and unexpected Mixed-schema fields", async () => {
    const result = await normalizeCategorySpecifications("betta", {
        scientificName: "Betta splendens",
        internalPurchaseCost: 200,
        marketplaceCommission: 12
    });
    assert.deepEqual(result, { scientificName: "Betta splendens" });
});
