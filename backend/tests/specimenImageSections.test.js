import test from "node:test";
import assert from "node:assert/strict";
import FishSpecimen from "../models/FishSpecimen.js";
import { createSpecimen, getPublicSpecimenById } from "../controllers/fishSpecimenController.js";

function response() {
    return {
        statusCode: 200,
        body: null,
        status(code) { this.statusCode = code; return this; },
        json(body) { this.body = body; return this; }
    };
}

function createPayload(extra = {}) {
    return {
        specimenId: "MZ-IMAGE-01",
        species: "Goldfish",
        title: "Signature specimen",
        price: 4500,
        shipping: {
            shippingType: "live_aquatic",
            packageWeightKg: 0.45,
            requiresAirOnly: false
        },
        ...extra
    };
}

test("the specimen model stores eight named storefront image placements and no template selector", () => {
    const specimen = new FishSpecimen(createPayload({
        imageSections: {
            hero: "https://images.example/hero.webp",
            gallery2: "https://images.example/side.webp",
            storySpecies: "https://images.example/story.webp"
        }
    }));

    assert.equal(FishSpecimen.schema.path("presentationTemplate"), undefined);
    assert.ok(FishSpecimen.schema.path("imageSections.hero"));
    assert.ok(FishSpecimen.schema.path("imageSections.gallery2"));
    assert.ok(FishSpecimen.schema.path("imageSections.storySpecies"));
    assert.equal(specimen.imageSections.hero, "https://images.example/hero.webp");
    assert.equal(specimen.imageSections.storySpecies, "https://images.example/story.webp");
});

test("specimen creation persists named image placements and a flattened legacy image list", async t => {
    let savedPayload;
    const id = "64b000000000000000000001";
    t.mock.method(FishSpecimen, "create", async payload => {
        savedPayload = payload;
        return { _id: id };
    });
    t.mock.method(FishSpecimen, "findById", () => ({
        select() { return this; },
        lean: async () => ({ ...savedPayload, _id: id })
    }));

    const res = response();
    await createSpecimen({
        body: createPayload({
            imageSections: {
                hero: "https://images.example/hero.webp",
                gallery2: "",
                storySpecies: "https://images.example/species.webp",
                storyProfile: "",
                storyCare: "",
                gallery3: "",
                gallery4: "",
                extra: ""
            }
        })
    }, res);

    assert.equal(res.statusCode, 201);
    assert.equal(savedPayload.imageSections.hero, "https://images.example/hero.webp");
    assert.equal(savedPayload.imageSections.storySpecies, "https://images.example/species.webp");
    assert.deepEqual(savedPayload.images, [
        "https://images.example/hero.webp",
        "https://images.example/species.webp"
    ]);
});

test("legacy image arrays are assigned to the original gallery and story positions", async t => {
    let savedPayload;
    const id = "64b000000000000000000002";
    t.mock.method(FishSpecimen, "create", async payload => {
        savedPayload = payload;
        return { _id: id };
    });
    t.mock.method(FishSpecimen, "findById", () => ({
        select() { return this; },
        lean: async () => ({ ...savedPayload, _id: id })
    }));

    const legacyImages = Array.from({ length: 4 }, (_, index) => `https://images.example/${index}.webp`);
    const res = response();
    await createSpecimen({ body: createPayload({ images: legacyImages }) }, res);

    assert.equal(res.statusCode, 201);
    assert.equal(savedPayload.imageSections.hero, legacyImages[0]);
    assert.equal(savedPayload.imageSections.gallery4, legacyImages[3]);
    assert.deepEqual(savedPayload.images, legacyImages);
});

test("public specimen detail returns named image placements without a template field", async t => {
    let projection = "";
    let filter;
    const specimen = {
        specimenId: "MZ-IMAGE-01",
        title: "Signature specimen",
        imageSections: { hero: "https://images.example/hero.webp" }
    };
    t.mock.method(FishSpecimen, "findOne", value => {
        filter = value;
        return ({
            select(value) { projection = value; return this; },
            lean: async () => specimen
        });
    });

    const res = response();
    await getPublicSpecimenById({ params: { specimenId: "mz-image-01" } }, res);

    assert.equal(res.statusCode, 200);
    assert.match(projection, /imageSections/);
    assert.doesNotMatch(projection, /presentationTemplate/);
    assert.deepEqual(filter.status, { $in: ["available", "reserved", "sold"] });
    assert.equal(res.body.specimen.imageSections.hero, "https://images.example/hero.webp");
});
