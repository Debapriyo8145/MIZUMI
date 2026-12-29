import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Script } from "node:vm";

const read = relativePath => readFileSync(new URL(relativePath, import.meta.url), "utf8");

test("Shipping Settings and Add Product admin scripts are valid JavaScript", () => {
    const shippingSettings = read("../../admin/js/shipping-settings.js");
    const productDetails = read("../../admin/js/catalog-details.js");
    assert.doesNotThrow(() => new Script(shippingSettings));
    assert.doesNotThrow(() => new Script(productDetails));
});

test("Shipping Settings page exposes the store-wide configuration controls", () => {
    const html = read("../../admin/shipping-settings.html");
    const requiredIds = [
        "shippingOriginHub",
        "shippingLocalPincodes",
        "shippingLocalDistricts",
        "shippingRegionalStates",
        "shippingRegionalPrefixes",
        "trainRatePerKg",
        "trainMinChargeableKg",
        "trainPackagingFee",
        "trainTerminalHandlingFee",
        "trainLastMileD2dFee",
        "trainFuelSurchargePercent",
        "airRatePerKg",
        "airMinChargeableKg",
        "airPackagingFee",
        "airTerminalHandlingFee",
        "airLastMileD2dFee",
        "airFuelSurchargePercent",
        "surfaceRatePerKg",
        "extremeWeatherEnabled",
        "extremeWeatherSurcharge",
        "remotePincodeSurcharge",
        "shippingRemotePincodes",
        "shippingPackagingProfilesEditor",
        "saveShippingConfigButton"
    ];
    for (const id of requiredIds) assert.match(html, new RegExp('id="' + id + '"'));
    assert.match(html, /js\/shipping-settings\.js\?v=/);
    assert.match(html, /css\/shipping-settings\.css\?v=/);
});

test("Add Product keeps per-product shipping controls but no store-wide rate editor", () => {
    const html = read("../../admin/catalog-details.html");
    const js = read("../../admin/js/catalog-details.js");
    assert.match(html, /id="requiresAirOnly"/);
    assert.match(html, /id="packageWeightKg"/);
    assert.doesNotMatch(html, /id="shippingConfigCard"/);
    assert.doesNotMatch(html, /id="shippingOriginHub"/);
    assert.doesNotMatch(html, /id="trainRatePerKg"/);
    assert.match(js, /apiRequest\("\/shipping"\)/);
    assert.match(js, /state\.packagingProfiles = Array\.isArray\(shippingData\.settings\?\.packagingProfiles\)/);
    assert.doesNotMatch(js, /saveShippingConfiguration|SHIPPING_RATE_DEFAULTS/);
});
