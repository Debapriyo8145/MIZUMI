import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import vm from "node:vm";

const rendererSource = await readFile(new URL("../../js/specimen-templates/template-01.js", import.meta.url), "utf8");
const registrySource = await readFile(new URL("../../js/specimen-templates/registry.js", import.meta.url), "utf8");

test("the five-template registry has one Minimalist Atelier at template-01", () => {
    const window = {};
    vm.runInNewContext(registrySource, { window, Map, Object, TypeError });
    const registry = window.MIZUMI_SPECIMEN_TEMPLATES;
    const templates = registry.list();
    assert.deepEqual(Array.from(templates, template => template.id), [
        "template-01", "template-02", "template-03", "template-04", "template-05"
    ]);
    assert.equal(templates.filter(template => template.id === "template-01").length, 1);
    assert.equal(registry.get("template-01").name, "The Minimalist Atelier");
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

test("Template 01 renders Minimalist Atelier storytelling with the actual specimen data", () => {
    const html = getRenderer()({
        specimenId: "MZ-01", title: "Golden Arowana", species: "Arowana", price: 10000,
        status: "available", grade: "AAA", sex: "female", size: { value: 10.5, unit: "inch" },
        description: "Gold scale specimen.", images: ["https://example.test/fish.webp"]
    }, { imageUrl: value => value });

    assert.match(html, /atelier-page/);
    assert.match(html, /Golden Arowana/);
    assert.match(html, /Gold scale specimen\./);
    assert.match(html, /Grade: AAA/);
    assert.match(html, /10\.5 inch/);
    assert.match(html, /Specimen ID: MZ-01/);
    assert.match(html, /contact\.html\?specimen=MZ-01/);
    assert.equal((html.match(/class="atelier-number"/g) || []).length, 3);
    assert.equal((html.match(/data-specimen-lightbox=/g) || []).length, 1);
    assert.doesNotMatch(html, /mz-spotlight|mz-view-section|mz-sticky-bar/);
});

test("four related specimens render as a four-column collection with individual routes", () => {
    const relatedSpecimens = Array.from({ length: 4 }, (_, index) => ({
        specimenId: `MZ-${index + 2}`, title: `Fish ${index + 2}`, species: "Arowana", price: 1500 + index,
        images: [`https://example.test/${index + 2}.webp`]
    }));
    const html = getRenderer()({ specimenId: "MZ-01", title: "Arowana", images: [] }, {
        imageUrl: value => value, relatedSpecimens
    });

    assert.match(html, /atelier-related-grid/);
    assert.equal((html.match(/class="atelier-related-card"/g) || []).length, 4);
    assert.match(html, /premium-specimen\.html\?id=MZ-5/);
});

test("missing photos and related specimens hide without fabricated image tiles", () => {
    const html = getRenderer()({ specimenId: "MZ-01", title: "Arowana", images: [] });
    assert.doesNotMatch(html, /<img|atelier-related-grid|atelier-photo|atelier-hero-media/);
    assert.match(html, /atelier-promo/);
});

test("reserved and sold specimens receive matching status and enquiry labels", () => {
    const render = getRenderer();
    const specimen = { specimenId: "MZ-02", title: "Koi", species: "Koi", images: [], price: 1500 };
    const reserved = render({ ...specimen, status: "reserved" });
    assert.match(reserved, /atelier-status-reserved/);
    assert.match(reserved, /ENQUIRE ABOUT RESERVED SPECIMEN/);

    const sold = render({ ...specimen, status: "sold" });
    assert.match(sold, /atelier-status-sold/);
    assert.match(sold, /ASK ABOUT THIS SOLD SPECIMEN/);
});
