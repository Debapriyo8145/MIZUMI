import test from "node:test";
import assert from "node:assert/strict";
import { validateSettingsPayload } from "../utils/settingsValidation.js";

test("accepts valid partial settings updates and trims strings", () => {
 const r=validateSettingsPayload({storeName:" MIZUMI ",checkout:{cashOnDeliveryEnabled:false}});
 assert.equal(r.valid,true); assert.equal(r.updates.storeName,"MIZUMI");
 assert.equal(r.updates["checkout.cashOnDeliveryEnabled"],false);
});
test("rejects malformed payloads and checkout values without throwing", () => {
 for(const p of [null,[],"bad",{checkout:null},{checkout:"false"},{checkout:{}}]) assert.equal(validateSettingsPayload(p).valid,false);
});
test("rejects unknown nested keys", () => {
 assert.equal(validateSettingsPayload({checkout:{cashOnDeliveryEnabled:true,admin:true}}).valid,false);
 assert.equal(validateSettingsPayload({socialLinks:{instagram:"https://example.com",extra:"x"}}).valid,false);
 assert.equal(validateSettingsPayload({businessHours:{funday:"Open"}}).valid,false);
});
test("enforces StoreSettings schema text limits", () => {
 for(const [field,n] of [["storeName",101],["tagline",181],["phone",26],["whatsapp",26],["addressLine",181],["city",81],["district",81],["state",81],["postalCode",13],["country",61]])
  assert.equal(validateSettingsPayload({[field]:"x".repeat(n)}).valid,false,field);
});
test("allows blank social links but rejects non-HTTPS URLs", () => {
 assert.equal(validateSettingsPayload({socialLinks:{instagram:""}}).valid,true);
 assert.equal(validateSettingsPayload({socialLinks:{instagram:"javascript:alert(1)"}}).valid,false);
});
test("validates minimum purchase amount type and precision", () => {
 assert.equal(validateSettingsPayload({minimumPurchaseAmount:10.25}).valid,true);
 assert.equal(validateSettingsPayload({minimumPurchaseAmount:"10"}).valid,false);
 assert.equal(validateSettingsPayload({minimumPurchaseAmount:1.234}).valid,false);
});
