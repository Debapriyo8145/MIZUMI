import test from "node:test";
import assert from "node:assert/strict";
import {
    calculateLiveShipping,
    calculateSurfaceShipping,
    matchesPin,
    resolveLiveShippingMethod,
    resolveAvailableLiveShippingMethod,
    selectLivePackagingProfile
} from "../utils/liveShippingCalculator.js";

test("air-only product overrides local and regional routing", () => {
    assert.equal(resolveLiveShippingMethod({
        pin: "700001",
        stateName: "West Bengal",
        districtName: "Kolkata",
        routing: { localDistricts: ["Kolkata"], regionalStates: ["West Bengal"] },
        requiresAirOnly: true
    }), "air");
});

test("local PIN and district mappings take precedence over regional state", () => {
    const routing = {
        localPostalCodes: ["700001"],
        localPostalCodePrefixes: ["741"],
        localDistricts: ["Nadia", "Kolkata"],
        regionalStates: ["West Bengal", "Bihar"]
    };
    assert.equal(resolveLiveShippingMethod({ pin: "700001", stateName: "West Bengal", routing }), "local");
    assert.equal(resolveLiveShippingMethod({ pin: "741101", stateName: "West Bengal", routing }), "local");
    assert.equal(resolveLiveShippingMethod({ pin: "700002", districtName: "Kolkata", stateName: "West Bengal", routing }), "local");
});

test("regional state and prefix map to train; other verified states map to air", () => {
    const routing = {
        regionalStates: ["West Bengal", "Odisha", "Bihar", "Jharkhand", "Assam"],
        regionalPostalCodePrefixes: ["75"]
    };
    assert.equal(resolveLiveShippingMethod({ pin: "751001", stateName: "Odisha", routing }), "train");
    assert.equal(resolveLiveShippingMethod({ pin: "751001", stateName: "Unknown", routing }), "train");
    assert.equal(resolveLiveShippingMethod({ pin: "682001", stateName: "Kerala", routing }), "air");
});

test("PIN matching supports exact codes and prefix matches", () => {
    assert.equal(matchesPin("700001", ["700001"], []), true);
    assert.equal(matchesPin("741101", [], ["741"]), true);
    assert.equal(matchesPin("741101", [], ["700"]), false);
});

test("train rate applies ten-kilogram minimum slab and surcharge formula", () => {
    const quote = calculateLiveShipping({
        method: "train",
        actualWeightKg: 3.5,
        dimensions: { lengthCm: 30, widthCm: 20, heightCm: 20 },
        rate: {
            ratePerKg: 6, minChargeableKg: 10, billingSlabKg: 10,
            packagingFee: 200, terminalHandlingFee: 150, lastMileD2dFee: 150,
            fuelSurchargePercent: 5, volumetricDivisor: 6000
        },
        weatherSurcharge: 60,
        remoteSurcharge: 100
    });
    assert.equal(quote.volumetricWeightKg, 2);
    assert.equal(quote.billableWeightKg, 10);
    assert.equal(quote.baseFreight, 60);
    assert.equal(quote.subtotal, 720);
    assert.equal(quote.fuelSurcharge, 36);
    assert.equal(quote.shippingFee, 756);
});

test("air cargo enforces five-kilogram minimum and express volumetric divisor", () => {
    const quote = calculateLiveShipping({
        method: "air",
        actualWeightKg: 1,
        dimensions: { lengthCm: 30, widthCm: 20, heightCm: 20 },
        rate: {
            ratePerKg: 140, minChargeableKg: 5, billingSlabKg: 1,
            packagingFee: 300, terminalHandlingFee: 400, lastMileD2dFee: 350,
            fuelSurchargePercent: 18, volumetricDivisor: 5000
        }
    });
    assert.equal(quote.volumetricWeightKg, 2.4);
    assert.equal(quote.billableWeightKg, 5);
    assert.equal(quote.baseFreight, 700);
    assert.equal(quote.shippingFee, 2065);
});

test("air cargo charges volumetric weight when it exceeds gross weight", () => {
    const quote = calculateLiveShipping({
        method: "air",
        actualWeightKg: 2,
        dimensions: { lengthCm: 45, widthCm: 30, heightCm: 30 },
        rate: { ratePerKg: 140, minChargeableKg: 5, billingSlabKg: 1, volumetricDivisor: 5000 }
    });
    assert.equal(quote.volumetricWeightKg, 8.1);
    assert.equal(quote.billableWeightKg, 9);
    assert.equal(quote.baseFreight, 1260);
});

test("dry equipment can be priced separately through surface courier", () => {
    const quote = calculateSurfaceShipping({
        actualWeightKg: 5,
        dimensions: { lengthCm: 50, widthCm: 40, heightCm: 40 },
        rate: {
            flatFee: 50, ratePerKg: 20, minChargeableKg: 1,
            billingSlabKg: 1, packagingFee: 20, lastMileD2dFee: 30,
            fuelSurchargePercent: 10, volumetricDivisor: 5000,
            carrierLabel: "Surface courier"
        },
        packagingMaterialCost: 10
    });
    assert.equal(quote.volumetricWeightKg, 16);
    assert.equal(quote.billableWeightKg, 16);
    assert.equal(quote.baseFreight, 370);
    assert.equal(quote.shippingFee, 473);
});

test("live carton selection considers both fish count and gross weight", () => {
    const profiles = [
        { profileId: "small", profileType: "live_aquatic", enabled: true, lengthCm: 30, widthCm: 20, heightCm: 20, tareWeightKg: 0.2, maxGrossWeightKg: 3, maxItems: 2 },
        { profileId: "medium", profileType: "live_aquatic", enabled: true, lengthCm: 45, widthCm: 30, heightCm: 30, tareWeightKg: 0.4, maxGrossWeightKg: 8, maxItems: 6 }
    ];
    assert.equal(selectLivePackagingProfile(profiles, 1.5, 2).profileId, "small");
    assert.equal(selectLivePackagingProfile(profiles, 1.5, 4).profileId, "medium");
    assert.equal(selectLivePackagingProfile(profiles, 8, 2), null);
});

test("disabled local routing falls back to train, then air", () => {
    const rates = {
        local: { enabled: false },
        train: { enabled: true },
        air: { enabled: true }
    };
    assert.equal(resolveAvailableLiveShippingMethod({ preferredMethod: "local", rates }), "train");
    rates.train.enabled = false;
    assert.equal(resolveAvailableLiveShippingMethod({ preferredMethod: "local", rates }), "air");
});

test("disabled train routing can fall back to air but Air-only never downgrades", () => {
    const rates = {
        local: { enabled: true },
        train: { enabled: false },
        air: { enabled: true }
    };
    assert.equal(resolveAvailableLiveShippingMethod({ preferredMethod: "train", rates }), "air");
    rates.air.enabled = false;
    assert.equal(resolveAvailableLiveShippingMethod({ preferredMethod: "air", rates, requiresAirOnly: true }), null);
    assert.equal(resolveAvailableLiveShippingMethod({ preferredMethod: "train", rates, requiresAirOnly: true }), null);
});
