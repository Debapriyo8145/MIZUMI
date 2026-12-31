import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = path => readFileSync(new URL(path, import.meta.url), "utf8");
const motionCss = read("../../css/motion-system.css");
const runtime = read("../../js/motion-system.js");
const adminTheme = read("../../admin/js/admin-theme.js");

test("shared motion system uses interruptible transforms, custom easing and 8px entrances", () => {
    assert.match(motionCss, /cubic-bezier\(0\.2, 0\.7, 0\.2, 1\)/);
    assert.match(motionCss, /translateY\(8px\)/);
    assert.match(motionCss, /transition-property:\s*opacity, transform/);
    assert.match(motionCss, /data-motion-size="large"/);
    assert.doesNotMatch(motionCss, /transition\s*:\s*all\b/i);
});

test("tooltip and spinner timing is limited to tooltips and loading indicators", () => {
    assert.match(motionCss, /transition-delay:\s*450ms/);
    assert.match(motionCss, /animation-delay:\s*0ms, 200ms/);
    assert.match(motionCss, /\.fa-spinner\.fa-spin/);
    assert.match(runtime, /data-tooltip/);
    assert.match(runtime, /removeAttribute\("title"\)/);
    assert.match(runtime, /aria-label/);
    assert.match(runtime, /aria-description/);
});

test("touch hover effects and reduced-motion settings are supported", () => {
    assert.match(motionCss, /@media\s*\(hover:\s*none\)/);
    assert.match(motionCss, /@media\s*\(prefers-reduced-motion:\s*reduce\)/);
    assert.match(motionCss, /mizumi-motion-fade/);
    assert.match(motionCss, /data-motion-source="keyboard-shortcut"/);
    assert.match(runtime, /data-motion-source/);
});

test("theme changes suppress transitions only during the switch", () => {
    assert.match(adminTheme, /data-theme-switching/);
    assert.match(adminTheme, /switching:\s*true/);
    assert.match(motionCss, /html\[data-theme-switching\]/);
});

test("motion runtime remains valid standalone JavaScript", () => {
    assert.doesNotThrow(() => new Function(runtime));
});

test("storefront and admin motion bootstraps are syntactically valid", () => {
    assert.doesNotThrow(() => new Function(read("../../admin/js/admin-theme.js")));
    assert.doesNotThrow(() => new Function(read("../../js/store-settings.js")));
});

test("storefront toast entrances stay within 8px and dot indicators animate transforms", () => {
    const storefront = read("../../css/style.css");
    const shopPage = read("../../css/shop-page.css");
    const productPage = read("../../css/product-view.css");
    assert.match(storefront, /transform:\s*translateY\(8px\)/);
    assert.match(shopPage, /transform:translateY\(8px\)/);
    assert.match(productPage, /transform:translateY\(8px\)/);
    assert.doesNotMatch(storefront, /transition:\s*width\b/);
});
