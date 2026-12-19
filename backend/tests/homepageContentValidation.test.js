import test from "node:test";
import assert from "node:assert/strict";
import { validateHomepageSections } from "../utils/homepageContentValidation.js";

const defaults = [
  { key: "hero", isActive: true, heading: "Welcome", buttonUrl: "shop.html", items: [{ title: "Fish", imageUrl: "backend/img/fish.jpg", url: "#fish" }] },
  { key: "cta", isActive: true, heading: "Contact", buttonUrl: "https://example.com/contact" }
];
const valid = () => structuredClone(defaults);

test("accepts valid homepage sections and relative or HTTPS links", () => {
  const result = validateHomepageSections(valid(), defaults);
  assert.equal(result.valid, true);
  assert.equal(result.sections.length, 2);
});

test("rejects malformed, missing, duplicate and unknown sections", () => {
  for (const sections of [null, {}, [], [{ key: "hero" }, { key: "hero" }], [{ key: "hero" }, { key: "other" }]]) {
    assert.equal(validateHomepageSections(sections, defaults).valid, false);
  }
});

test("rejects non-boolean visibility and non-string content", () => {
  const sections = valid();
  sections[0].isActive = "false";
  assert.equal(validateHomepageSections(sections, defaults).valid, false);
  const next = valid();
  next[0].heading = { text: "bad" };
  assert.equal(validateHomepageSections(next, defaults).valid, false);
});

test("rejects unsafe URL schemes and protocol-relative URLs", () => {
  for (const url of ["javascript:alert(1)", "data:text/html,x", "vbscript:msgbox(1)", "//evil.example/image.png", "http://example.com"]) {
    const sections = valid();
    sections[0].buttonUrl = url;
    assert.equal(validateHomepageSections(sections, defaults).valid, false, url);
  }
});

test("rejects incorrect item structure and unexpected nested fields", () => {
  const sections = valid();
  sections[0].items[0] = { title: "Fish", unexpected: "value" };
  assert.equal(validateHomepageSections(sections, defaults).valid, false);
  const next = valid();
  next[0].items = [];
  assert.equal(validateHomepageSections(next, defaults).valid, false);
});

test("rejects oversized text and URL values", () => {
  const sections = valid();
  sections[0].heading = "x".repeat(301);
  assert.equal(validateHomepageSections(sections, defaults).valid, false);
  const next = valid();
  next[0].buttonUrl = "a".repeat(1001);
  assert.equal(validateHomepageSections(next, defaults).valid, false);
});
