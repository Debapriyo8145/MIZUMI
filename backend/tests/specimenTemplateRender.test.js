import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import vm from "node:vm";

const rendererSource = await readFile(new URL("../../js/specimen-templates/template-01.js", import.meta.url), "utf8");
const registrySource = await readFile(new URL("../../js/specimen-templates/registry.js", import.meta.url), "utf8");

test("the five-template registry has one MIZUMI Specimen Atelier at template-01", () => {
    const window = {};
    vm.runInNewContext(registrySource, { window, Map, Object, TypeError });
    const registry = window.MIZUMI_SPECIMEN_TEMPLATES;
    const templates = registry.list();
    assert.deepEqual(Array.from(templates, template => template.id), [
        "template-01", "template-02", "template-03", "template-04", "template-05"
    ]);
    assert.equal(templates.filter(template => template.id === "template-01").length, 1);
    assert.equal(registry.get("template-01").name, "The Specimen Atelier");
    assert.deepEqual(Array.from(templates.slice(1), template => template.available), [false, false, false, false]);
});

function getRenderer() {
    let render;
    const window = {
        MIZUMI_SPECIMEN_TEMPLATES: {
            register(key, callback) {
                assert.equal(key, "template-01");
                render = callback;
            }
        }
    };
    vm.runInNewContext(rendererSource, { window, Intl, String, Array, encodeURIComponent });
    return render;
}

test("Template 01 renders the specimen gallery, details and enquiry using actual specimen data", () => {
    const html = getRenderer()({
        specimenId: "MZ-01", title: "Golden Arowana", species: "Arowana", variety: "Crossback",
        price: 10000, status: "available", grade: "AAA", sex: "female",
        size: { value: 10.5, unit: "inch" },
        description: "Gold scale specimen.", careNotes: "Keep in a covered aquarium.",
        images: ["https://example.test/fish.webp"]
    }, { imageUrl: value => value });

    assert.match(html, /spl-detail-page/);
    assert.match(html, /Golden Arowana/);
    assert.match(html, /Gold scale specimen\./);
    assert.match(html, /Grade/);
    assert.match(html, /AAA/);
    assert.match(html, /10\.5 inch/);
    assert.match(html, /Specimen ID/);
    assert.match(html, /MZ-01/);
    assert.match(html, /contact\.html\?specimen=MZ-01/);
    assert.match(html, /data-specimen-lightbox=/);
    assert.match(html, /spl-profile-card/);
    assert.match(html, /Shipping &amp; handling/);
    assert.doesNotMatch(html, /Customer Reviews|Review\s*\(/i);
});

test("related specimens reuse the Premium Specimens product-card classes and route", () => {
    const relatedSpecimens = Array.from({ length: 4 }, (_, index) => ({
        specimenId: `MZ-${index + 2}`,
        title: `Fish ${index + 2}`,
        species: "Arowana",
        price: 1500 + index,
        images: [`https://example.test/${index + 2}.webp`]
    }));
    const html = getRenderer()({ specimenId: "MZ-01", title: "Arowana", images: [] }, {
        imageUrl: value => value, relatedSpecimens
    });

    assert.match(html, /spl-related-grid ps-grid/);
    assert.equal((html.match(/class="ps-card"/g) || []).length, 4);
    assert.match(html, /premium-specimen-details\.html\?id=MZ-5/);
});

test("missing photos render a truthful placeholder and no fabricated gallery images", () => {
    const html = getRenderer()({ specimenId: "MZ-01", title: "Arowana", images: [] });
    assert.match(html, /spl-gallery-placeholder/);
    assert.doesNotMatch(html, /<img|data-specimen-lightbox=/);
    assert.doesNotMatch(html, /spl-related-grid/);
});

test("reserved and sold specimens receive matching status and enquiry labels", () => {
    const render = getRenderer();
    const specimen = { specimenId: "MZ-02", title: "Koi", species: "Koi", images: [], price: 1500 };
    const reserved = render({ ...specimen, status: "reserved" });
    assert.match(reserved, /spl-status-reserved/);
    assert.match(reserved, /ENQUIRE ABOUT RESERVED SPECIMEN/);

    const sold = render({ ...specimen, status: "sold" });
    assert.match(sold, /spl-status-sold/);
    assert.match(sold, /ASK ABOUT THIS SPECIMEN/);
});
