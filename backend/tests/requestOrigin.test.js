import test from "node:test";
import assert from "node:assert/strict";
import {
    isAllowedBrowserOrigin,
    requiresBrowserOriginCheck
} from "../utils/requestOrigin.js";

const keys = ["NODE_ENV", "FRONTEND_URL", "FRONTEND_URLS"];

function snapshot() {
    return Object.fromEntries(keys.map(key => [key, process.env[key]]));
}

function restore(previous) {
    for (const key of keys) {
        if (previous[key] === undefined) delete process.env[key];
        else process.env[key] = previous[key];
    }
}

test("browser origin allowlist accepts configured frontend origins and rejects other sites", () => {
    const previous = snapshot();
    try {
        process.env.NODE_ENV = "production";
        process.env.FRONTEND_URL = "https://mizumi.example";
        process.env.FRONTEND_URLS = "https://www.mizumi.example, https://shop.mizumi.example";

        assert.equal(isAllowedBrowserOrigin("https://mizumi.example"), true);
        assert.equal(isAllowedBrowserOrigin("https://www.mizumi.example"), true);
        assert.equal(isAllowedBrowserOrigin("https://shop.mizumi.example"), true);
        assert.equal(isAllowedBrowserOrigin("https://attacker.example"), false);
        assert.equal(isAllowedBrowserOrigin("null"), false);
        assert.equal(isAllowedBrowserOrigin(undefined), true);
    } finally {
        restore(previous);
    }
});

test("local frontend origins are allowed only outside production", () => {
    const previous = snapshot();
    try {
        process.env.NODE_ENV = "development";
        process.env.FRONTEND_URL = "";
        process.env.FRONTEND_URLS = "";
        assert.equal(isAllowedBrowserOrigin("http://localhost:5500"), true);

        process.env.NODE_ENV = "production";
        assert.equal(isAllowedBrowserOrigin("http://localhost:5500"), false);
    } finally {
        restore(previous);
    }
});

test("only unsafe HTTP methods require a browser origin check", () => {
    assert.equal(requiresBrowserOriginCheck("GET"), false);
    assert.equal(requiresBrowserOriginCheck("HEAD"), false);
    assert.equal(requiresBrowserOriginCheck("POST"), true);
    assert.equal(requiresBrowserOriginCheck("PATCH"), true);
    assert.equal(requiresBrowserOriginCheck("DELETE"), true);
});
