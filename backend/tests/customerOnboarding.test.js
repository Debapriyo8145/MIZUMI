import test from "node:test";
import assert from "node:assert/strict";
import { buildCustomerOnboarding } from "../utils/customerOnboarding.js";

const customer = overrides => ({
    name: "Aquarium Keeper",
    phone: "9876543210",
    emailVerified: true,
    addresses: [],
    aquariumProfile: { favoriteCategories: [], aquariumStyles: [] },
    aquariumShowcase: [],
    savedProductIds: [],
    ...overrides
});

test("new verified customer starts with zero profile completion and clear next steps", () => {
    const result = buildCustomerOnboarding(customer());
    assert.equal(result.profileCompletion.percentage, 0);
    assert.equal(result.profileCompletion.completed, 0);
    assert.equal(result.milestones.firstPurchaseComplete, false);
    assert.equal(result.checklist.find(step => step.id === "first_purchase").completed, false);
});

test("contact details, saved interests and a delivery address complete profile progress", () => {
    const result = buildCustomerOnboarding(customer({
        addresses: [{ addressLine1: "Main Road" }],
        aquariumProfile: { favoriteCategories: ["fish"], aquariumStyles: [] }
    }));
    assert.equal(result.profileCompletion.percentage, 100);
    assert.equal(result.profileCompletion.completed, 3);
    assert.ok(result.profileCompletion.steps.every(step => step.completed));
});

test("unverified or invalid customer details do not complete contact step", () => {
    const result = buildCustomerOnboarding(customer({
        emailVerified: false,
        phone: "123",
        addresses: [{ addressLine1: "Main Road" }],
        aquariumProfile: { favoriteCategories: ["fish"], aquariumStyles: [] }
    }));
    assert.equal(result.profileCompletion.percentage, 67);
    assert.equal(result.profileCompletion.steps.find(step => step.id === "contact").completed, false);
});

test("first purchase milestone depends on verified recognition purchase status", () => {
    const result = buildCustomerOnboarding(customer(), {
        progress: { hasQualifyingPurchase: true }
    });
    assert.equal(result.milestones.firstPurchaseComplete, true);
    assert.equal(result.checklist.find(step => step.id === "first_purchase").completed, true);
});

test("optional collection and aquarium tasks do not inflate profile completion", () => {
    const result = buildCustomerOnboarding(customer({
        savedProductIds: ["product"],
        aquariumShowcase: [{ title: "Planted tank" }]
    }));
    assert.equal(result.profileCompletion.percentage, 33);
    assert.equal(result.milestones.firstFavouriteSaved, true);
    assert.equal(result.milestones.aquariumShowcaseStarted, true);
});
