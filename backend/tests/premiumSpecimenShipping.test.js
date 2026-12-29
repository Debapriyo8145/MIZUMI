import test from "node:test";
import assert from "node:assert/strict";
import FishSpecimen from "../models/FishSpecimen.js";
import { normalizeSpecimenShipping } from "../controllers/fishSpecimenController.js";

test("premium specimen model stores per-specimen live shipping data", () => {
    assert.ok(FishSpecimen.schema.path("shipping.shippingType"));
    assert.ok(FishSpecimen.schema.path("shipping.packageWeightKg"));
    assert.ok(FishSpecimen.schema.path("shipping.requiresAirOnly"));

    const specimen = new FishSpecimen({
        specimenId: "MZ-SHIPPING-01",
        species: "Flowerhorn",
        title: "Red Dragon",
        price: 12500,
        shipping: {
            shippingType: "live_aquatic",
            packageWeightKg: 1.25,
            requiresAirOnly: true
        }
    });

    assert.equal(specimen.shipping.shippingType, "live_aquatic");
    assert.equal(specimen.shipping.packageWeightKg, 1.25);
    assert.equal(specimen.shipping.requiresAirOnly, true);
});

test("live specimen shipping requires positive gross fish, water and bag weight", () => {
    assert.deepEqual(normalizeSpecimenShipping({
        shippingType: "live_aquatic",
        packageWeightKg: "0.85",
        requiresAirOnly: true
    }), {
        shippingType: "live_aquatic",
        packageWeightKg: 0.85,
        requiresAirOnly: true
    });

    for (const packageWeightKg of ["", null, 0, -0.5, "not-a-number"]) {
        assert.throws(() => normalizeSpecimenShipping({
            shippingType: "live_aquatic",
            packageWeightKg
        }), /gross fish \+ water \+ transport-bag weight/i);
    }
});

test("manual specimen quotations do not retain live-fish weight or air-only settings", () => {
    assert.deepEqual(normalizeSpecimenShipping({
        shippingType: "manual_quote",
        packageWeightKg: 0.85,
        requiresAirOnly: true
    }), {
        shippingType: "manual_quote",
        packageWeightKg: null,
        requiresAirOnly: false
    });
});

test("premium specimens reject standard parcel shipping types", () => {
    assert.throws(() => normalizeSpecimenShipping({
        shippingType: "standard",
        packageWeightKg: 0.85
    }), /live aquatic delivery or a manual shipping quotation/i);
});
