import test from "node:test";
import assert from "node:assert/strict";
import Hero from "../models/Hero.js";
import { updateHero, getHero } from "../controllers/heroController.js";
import { validateHeroPayload } from "../utils/heroValidation.js";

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

test("Hero controller rejects unsafe URL schemes and accepts an empty optional image URL", async t => {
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

test("Shop category hero updates validate URLs and preserve independent category paths", async t => {
    const modelDocument = new Hero({ shopHeroImages: { fish: "/uploads/products/fish.webp" } });
    assert.equal(modelDocument.shopHeroImages.get("fish"), "/uploads/products/fish.webp");

    const valid = validateHeroPayload({
        shopHeroImages: {
            fish: "/uploads/products/fish.webp",
            plants: "https://images.example/plants.webp",
            equipment: "",
            food: "/uploads/products/food.webp"
        }
    });
    assert.equal(valid.valid, true);
    assert.equal(valid.updates["shopHeroImages.fish"], "/uploads/products/fish.webp");
    assert.equal(valid.updates["shopHeroImages.equipment"], "");
    assert.equal(Object.keys(valid.updates).length, 4);

    for (const payload of [
        { shopHeroImages: { fish: "javascript:alert(1)" } },
        { shopHeroImages: { invertebrates: "/not-supported.webp" } },
        { shopHeroImages: [] }
    ]) {
        assert.equal(validateHeroPayload(payload).valid, false);
    }

    const stub = t.mock.method(Hero, "findByIdAndUpdate", async (_id, update) => ({ ...update.$set }));
    const res = response();
    await updateHero({ body: { shopHeroImages: { plants: "" } } }, res);
    assert.equal(res.statusCode, 200);
    assert.deepEqual(stub.mock.calls[0].arguments[1].$set, { "shopHeroImages.plants": "" });
});

test("Shop category hero GET returns sanitized overrides and preserves the default Shop image", async t => {
    const storedHero = {
            shopImageUrl: "/uploads/products/shop-page-hero.webp",
            shopHeroImages: {
                fish: "/uploads/products/shop-hero-fish.webp",
                plants: "javascript:alert(1)",
                equipment: "https://cdn.example/equipment.webp",
                food: ""
            },
            toObject() {
                return { shopImageUrl: this.shopImageUrl, shopHeroImages: this.shopHeroImages };
            }
    };
    t.mock.method(Hero, "findById", async () => storedHero);
    const res = response();
    await getHero({}, res);
    assert.equal(res.statusCode, 200);
    assert.equal(res.body.hero.shopImageUrl, "/uploads/products/shop-page-hero.webp");
    assert.deepEqual(res.body.hero.shopHeroImages, {
        fish: "/uploads/products/shop-hero-fish.webp",
        plants: "",
        equipment: "https://cdn.example/equipment.webp",
        food: ""
    });
});
