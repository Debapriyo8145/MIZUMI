import test from "node:test";
import assert from "node:assert/strict";
import Hero from "../models/Hero.js";
import { updateHero, getHero } from "../controllers/heroController.js";

const validHero = () => ({
    eyebrow: "A WORLD BENEATH THE SURFACE",
    heading: "Bring Nature Into Your Living Space.",
    description: "Discover freshwater fish and aquarium essentials.",
    primaryButtonText: "Explore Our Collection",
    primaryButtonUrl: "shop.html",
    secondaryButtonText: "Our Services",
    secondaryButtonUrl: "#services",
    heroNote: "CREATED FOR AQUATIC LIFE.",
    imageUrl: "",
    imagePositionX: "50",
    imagePositionY: 48,
    overlayOpacity: 65,
    isActive: true
});
function response() {
    return {
        statusCode: 200,
        body: null,
        status(code) { this.statusCode = code; return this; },
        json(body) { this.body = body; return this; }
    };
}

test("Hero controller accepts existing Hero Manager fields and normalizes numeric strings", async t => {
    const stub = t.mock.method(Hero, "findByIdAndUpdate", async (_id, update) => ({ ...update.$set }));
    const res = response();
    await updateHero({ body: validHero() }, res);
    assert.equal(res.statusCode, 200);
    assert.equal(res.body.success, true);
    assert.equal(res.body.hero.imagePositionX, 50);
    assert.equal(typeof res.body.hero.imagePositionX, "number");
    assert.equal(stub.mock.callCount(), 1);
});

test("Hero controller rejects malformed bodies and unexpected fields", async () => {
    for (const body of [undefined, null, "text/plain", [], {}, { ...validHero(), adminOnly: true }]) {
        const res = response();
        await updateHero({ body }, res);
        assert.equal(res.statusCode, 400);
    }
});

test("Hero controller rejects non-string and oversized text fields", async () => {
    const nonString = validHero();
    nonString.heading = { html: "bad" };
    const oversized = validHero();
    oversized.description = "x".repeat(501);
    for (const body of [nonString, oversized]) {
        const res = response();
        await updateHero({ body }, res);
        assert.equal(res.statusCode, 400);
    }
});

test("Hero controller rejects invalid numeric and boolean values", async () => {
    const invalidNumber = validHero();
    invalidNumber.overlayOpacity = "";
    const outOfRange = validHero();
    outOfRange.imagePositionX = 101;
    const invalidBoolean = validHero();
    invalidBoolean.isActive = "false";
    for (const body of [invalidNumber, outOfRange, invalidBoolean]) {
        const res = response();
        await updateHero({ body }, res);
        assert.equal(res.statusCode, 400);
    }
});

test("Hero controller rejects unsafe URL schemes and accepts an empty optional image URL", async () => {
    const invalid = validHero();
    invalid.primaryButtonUrl = "data:text/html,bad";
    const res = response();
    await updateHero({ body: invalid }, res);
    assert.equal(res.statusCode, 400);

    const valid = validHero();
    valid.imageUrl = "";
    t.mock.method(Hero, "findByIdAndUpdate", async (_id, update) => ({ ...update.$set }));
    const ok = response();
    await updateHero({ body: valid }, ok);
    assert.equal(ok.statusCode, 200);
});

test("Hero public GET sanitizes unsafe legacy URLs", async t => {
    t.mock.method(Hero, "findById", async () => ({
        toObject: () => ({
            primaryButtonUrl: "javascript:alert(1)",
            secondaryButtonUrl: "//evil.example/path",
            imageUrl: "data:text/html,bad"
        })
    }));
    const res = response();
    await getHero({}, res);
    assert.equal(res.statusCode, 200);
    assert.equal(res.body.hero.primaryButtonUrl, "shop.html");
    assert.equal(res.body.hero.secondaryButtonUrl, "#services");
    assert.equal(res.body.hero.imageUrl, "");
});
