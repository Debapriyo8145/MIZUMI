import test from "node:test";
import assert from "node:assert/strict";
import {
    validateAquariumProfilePayload,
    validateAquariumShowcasePayload
} from "../utils/customerIdentityValidation.js";

test("accepts a private aquarium identity with bounded preferences", () => {
    const result = validateAquariumProfilePayload({
        displayName: "River Keeper",
        bio: "I enjoy planted community tanks.",
        experienceLevel: "intermediate",
        favoriteCategories: ["fish", "plants"],
        aquariumStyles: ["planted", "community"],
        publicProfileEnabled: false
    });
    assert.equal(result.valid, true);
    assert.deepEqual(result.profile.favoriteCategories, ["fish", "plants"]);
});

test("requires a display name before enabling public sharing", () => {
    const result = validateAquariumProfilePayload({
        displayName: "",
        bio: "",
        experienceLevel: "",
        favoriteCategories: [],
        aquariumStyles: [],
        publicProfileEnabled: true
    });
    assert.equal(result.valid, false);
    assert.ok(result.errors.some(error => error.includes("display name")));
});

test("rejects unknown interests and overlong profile text", () => {
    const result = validateAquariumProfilePayload({
        displayName: "Keeper",
        bio: "x".repeat(251),
        experienceLevel: "expert",
        favoriteCategories: ["fish", "not-a-category"],
        aquariumStyles: [],
        publicProfileEnabled: false
    });
    assert.equal(result.valid, false);
    assert.ok(result.errors.length >= 3);
});

test("accepts showcase items with HTTPS image URLs", () => {
    const result = validateAquariumShowcasePayload({
        title: "My planted tank",
        setupType: "planted",
        description: "A low-tech planted community setup.",
        imageUrl: "https://images.example.com/tank.webp"
    });
    assert.equal(result.valid, true);
    assert.equal(result.item.setupType, "planted");
});

test("rejects non-HTTPS showcase images and invalid setup types", () => {
    const result = validateAquariumShowcasePayload({
        title: "Tank",
        setupType: "unknown",
        description: "",
        imageUrl: "javascript:alert(1)"
    });
    assert.equal(result.valid, false);
    assert.ok(result.errors.some(error => error.includes("HTTPS")));
    assert.ok(result.errors.some(error => error.includes("setup type")));
});


test("customers cannot self-certify an aquarium showcase contribution", () => {
    const result = validateAquariumShowcasePayload({
        title: "My planted tank",
        setupType: "planted",
        description: "A planted tank I maintain.",
        imageUrl: "https://images.example.com/tank.webp",
        verificationStatus: "approved",
        verifiedAt: "2027-01-01T00:00:00.000Z",
        verifiedBy: "507f1f77bcf86cd799439011"
    });

    assert.equal(result.valid, true);
    assert.deepEqual(result.item, {
        title: "My planted tank",
        setupType: "planted",
        description: "A planted tank I maintain.",
        imageUrl: "https://images.example.com/tank.webp"
    });
    assert.equal("verificationStatus" in result.item, false);
    assert.equal("verifiedAt" in result.item, false);
    assert.equal("verifiedBy" in result.item, false);
});
