import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import vm from "node:vm";

const rendererSource = await readFile(new URL("../../js/premium-specimen-presentation.js", import.meta.url), "utf8");

function getRenderer() {
    const window = {};
    vm.runInNewContext(rendererSource, { window, Intl, String, Array, Map, encodeURIComponent });
    return window.MIZUMI_SPECIMEN_PRESENTATION;
}

test("one fixed specimen presentation exposes named image destinations", () => {
    const presentation = getRenderer();
    assert.deepEqual(Array.from(presentation.imageKeys), [
        "hero", "gallery2", "gallery3", "gallery4",
        "storySpecies", "storyProfile", "storyCare", "extra"
    ]);
});

test("the detail layout uses assigned photos in the expected gallery and editorial locations", () => {
    const presentation = getRenderer();
    const sections = {
        hero: "https://images.example/hero.webp",
        gallery2: "https://images.example/gallery-2.webp",
        gallery3: "https://images.example/gallery-3.webp",
        gallery4: "https://images.example/gallery-4.webp",
        storySpecies: "https://images.example/story-species.webp",
        storyProfile: "https://images.example/story-profile.webp",
        storyCare: "https://images.example/story-care.webp",
        extra: "https://images.example/extra.webp"
    };
    const html = presentation.render({
        specimenId: "MZ-01",
        title: "Golden Arowana",
        species: "Arowana",
        variety: "Crossback",
        price: 10000,
        status: "available",
        grade: "AAA",
        sex: "female",
        size: { value: 10.5, unit: "inch" },
        description: "Gold scale specimen.",
        careNotes: "Keep in a covered aquarium.",
        imageSections: sections
    }, { imageUrl: value => value });

    for (const source of Object.values(sections)) assert.ok(html.includes(source));
    assert.match(html, /spl-gallery-grid spl-gallery-count-4/);
    assert.match(html, /Grade, size &amp; profile/);
    assert.match(html, /Care &amp; handling/);
    assert.match(html, /contact\.html\?specimen=MZ-01/);
    assert.doesNotMatch(html, /Customer Reviews|Review\s*\(/i);
});

test("legacy image arrays continue to render in the established order", () => {
    const presentation = getRenderer();
    const images = Array.from({ length: 8 }, (_, index) => `https://legacy.example/${index}.webp`);
    const html = presentation.render({
        specimenId: "MZ-02",
        title: "Ranchu",
        species: "Goldfish",
        images
    }, { imageUrl: value => value });

    for (const source of images) assert.ok(html.includes(source));
    assert.match(html, /spl-gallery-count-4/);
    assert.match(html, /spl-story-section/);
});

test("related specimens reuse the Premium Specimens product-card class and route", () => {
    const presentation = getRenderer();
    const relatedSpecimens = Array.from({ length: 4 }, (_, index) => ({
        specimenId: `MZ-${index + 2}`,
        title: `Fish ${index + 2}`,
        species: "Arowana",
        price: 1500 + index,
        imageSections: { hero: `https://images.example/${index + 2}.webp` }
    }));
    const html = presentation.render({
        specimenId: "MZ-01",
        title: "Arowana",
        imageSections: {}
    }, { imageUrl: value => value, relatedSpecimens });

    assert.match(html, /spl-related-grid ps-grid/);
    assert.equal((html.match(/class="ps-card"/g) || []).length, 4);
    assert.match(html, /premium-specimen-details\.html\?id=MZ-5/);
});

test("missing assigned photos show a placeholder without fabricated photo tiles", () => {
    const html = getRenderer().render({
        specimenId: "MZ-03",
        title: "Betta",
        imageSections: {}
    });
    assert.match(html, /spl-gallery-placeholder/);
    assert.doesNotMatch(html, /data-specimen-lightbox=/);
    assert.doesNotMatch(html, /Customer Reviews|Review\s*\(/i);
});

test("reserved and sold specimens receive the matching enquiry label", () => {
    const render = getRenderer().render;
    const specimen = { specimenId: "MZ-04", title: "Koi", species: "Koi", price: 1500, imageSections: {} };
    assert.match(render({ ...specimen, status: "reserved" }), /ENQUIRE ABOUT RESERVED SPECIMEN/);
    assert.match(render({ ...specimen, status: "sold" }), /ASK ABOUT THIS SPECIMEN/);
});
