import test from "node:test";
import assert from "node:assert/strict";
import { isSafeContentUrl, sanitizeContentUrl } from "../utils/safeContentUrl.js";

test("accepts HTTPS and existing relative storefront URLs", () => {
    for (const value of ["https://example.com/contact", "HTTPS://example.com/path?q=1", "shop.html?category=fish", "/uploads/products/hero.webp", "#services"]) {
        assert.equal(isSafeContentUrl(value), true, value);
    }
});

test("rejects active, non-HTTPS and protocol-relative schemes", () => {
    for (const value of ["javascript:alert(1)", "data:text/html,<script>alert(1)</script>", "vbscript:msgbox(1)", "file:///etc/passwd", "http://example.com", "//evil.example/path"]) {
        assert.equal(isSafeContentUrl(value), false, value);
    }
});

test("rejects control characters, whitespace, backslashes and non-string inputs", () => {
    for (const value of [" javascript:alert(1)", "https://example.com/a b", "https://example.com/\\evil", "https://example.com/\npath", null, undefined, { href: "https://example.com" }, 42]) {
        assert.equal(isSafeContentUrl(value), false);
    }
});

test("enforces URL length boundaries", () => {
    assert.equal(isSafeContentUrl("a".repeat(1000)), true);
    assert.equal(isSafeContentUrl("a".repeat(1001)), false);
    assert.equal(isSafeContentUrl("a".repeat(300), { maxLength: 300 }), true);
    assert.equal(isSafeContentUrl("a".repeat(301), { maxLength: 300 }), false);
});

test("supports explicitly empty optional image URLs only", () => {
    assert.equal(isSafeContentUrl("", { allowEmpty: true }), true);
    assert.equal(isSafeContentUrl(""), false);
    assert.equal(sanitizeContentUrl("", { fallback: "", allowEmpty: true }), "");
});

test("replaces unsafe legacy URLs with a safe fallback", () => {
    assert.equal(sanitizeContentUrl("javascript:alert(1)"), "#");
    assert.equal(sanitizeContentUrl("https://example.com"), "https://example.com");
    assert.equal(sanitizeContentUrl("//evil.example", { fallback: "shop.html" }), "shop.html");
});
