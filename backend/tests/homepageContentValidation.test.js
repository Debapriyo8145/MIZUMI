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

test("encodes spaces in legacy relative image paths before saving", () => {
  const sections = valid();
  sections[0].items[0].imageUrl = "backend/img/Custom Aquarium Tank.jpg";
  const result = validateHomepageSections(sections, defaults);
  assert.equal(result.valid, true);
  assert.equal(result.sections[0].items[0].imageUrl, "backend/img/Custom%20Aquarium%20Tank.jpg");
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

const socialDefaults = [{
  key: "socialMedia",
  label: "Instagram & YouTube Showcase",
  isActive: true,
  instagramActive: true,
  instagramEyebrow: "FROM OUR INSTAGRAM",
  instagramHeading: "Straight from our tanks, every day",
  instagramDescription: "New arrivals and species close-ups.",
  instagramButtonText: "Follow Instagram",
  instagramButtonUrl: "https://www.instagram.com/example/",
  instagramItems: [],
  youtubeActive: true,
  youtubeEyebrow: "ON OUR YOUTUBE",
  youtubeHeading: "Watch the fish",
  youtubeDescription: "Species stories and care guides.",
  youtubeButtonText: "Subscribe",
  youtubeButtonUrl: "",
  youtubeItems: []
}];

test("accepts independently managed Instagram and YouTube media cards", () => {
  const sections = structuredClone(socialDefaults);
  sections[0].instagramItems.push({
    title: "New Goldfish arrivals",
    description: "A look at this week's arrivals.",
    imageUrl: "https://images.example/goldfish.webp",
    imageAlt: "Red and white fancy goldfish",
    url: "https://www.instagram.com/p/example/"
  });
  sections[0].youtubeItems.push({
    title: "How to acclimatise new fish",
    description: "A practical care guide.",
    imageUrl: "https://images.example/acclimation.webp",
    imageAlt: "Aquarium fish acclimatisation",
    url: "https://www.youtube.com/watch?v=example"
  });

  const result = validateHomepageSections(sections, socialDefaults);
  assert.equal(result.valid, true);
  assert.equal(result.sections[0].instagramItems.length, 1);
  assert.equal(result.sections[0].youtubeItems.length, 1);
});

test("rejects social media cards without a title, thumbnail or destination", () => {
  const sections = structuredClone(socialDefaults);
  sections[0].instagramItems = [{
    title: "Incomplete post",
    imageUrl: "https://images.example/post.webp",
    imageAlt: "Post"
  }];
  const result = validateHomepageSections(sections, socialDefaults);
  assert.equal(result.valid, false);
  assert.ok(result.errors.some(error => error.includes("destination URL")));
});

test("rejects unsafe media destinations and non-HTTPS thumbnail URLs", () => {
  for (const [field, value] of [
    ["url", "javascript:alert(1)"],
    ["imageUrl", "http://images.example/post.webp"]
  ]) {
    const sections = structuredClone(socialDefaults);
    sections[0].youtubeItems = [{
      title: "Unsafe item",
      imageUrl: "https://images.example/good.webp",
      imageAlt: "Video thumbnail",
      url: "https://youtube.com/watch?v=example",
      [field]: value
    }];
    assert.equal(validateHomepageSections(sections, socialDefaults).valid, false);
  }
});

test("limits each social media feed to twelve cards", () => {
  const sections = structuredClone(socialDefaults);
  sections[0].instagramItems = Array.from({ length: 13 }, (_, index) => ({
    title: `Post ${index + 1}`,
    imageUrl: "https://images.example/post.webp",
    imageAlt: "Post",
    url: "https://www.instagram.com/p/example/"
  }));
  const result = validateHomepageSections(sections, socialDefaults);
  assert.equal(result.valid, false);
  assert.ok(result.errors.some(error => error.includes("at most 12 items")));
});

test("supports turning Instagram and YouTube feeds off independently", () => {
  const sections = structuredClone(socialDefaults);
  sections[0].instagramActive = false;
  const result = validateHomepageSections(sections, socialDefaults);
  assert.equal(result.valid, true);
  assert.equal(result.sections[0].instagramActive, false);
  assert.equal(result.sections[0].youtubeActive, true);
});
