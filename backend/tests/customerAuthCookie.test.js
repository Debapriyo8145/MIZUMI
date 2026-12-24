import test from "node:test";
import assert from "node:assert/strict";
import {
    setCustomerAuthCookie,
    clearCustomerAuthCookie
} from "../utils/customerAuthCookie.js";

const envKeys = [
    "NODE_ENV",
    "CUSTOMER_COOKIE_SAME_SITE",
    "CUSTOMER_COOKIE_DOMAIN"
];

function saveEnvironment() {
    return Object.fromEntries(envKeys.map(key => [key, process.env[key]]));
}

function restoreEnvironment(previous) {
    for (const key of envKeys) {
        if (previous[key] === undefined) delete process.env[key];
        else process.env[key] = previous[key];
    }
}

test("customer cookie policy supports secure cross-site deployments and clears legacy paths", () => {
    const previous = saveEnvironment();
    try {
        process.env.NODE_ENV = "production";
        process.env.CUSTOMER_COOKIE_SAME_SITE = "none";
        process.env.CUSTOMER_COOKIE_DOMAIN = ".mizumi.example";

        const cookies = [];
        const cleared = [];
        const response = {
            cookie: (...args) => cookies.push(args),
            clearCookie: (...args) => cleared.push(args)
        };

        setCustomerAuthCookie(response, "signed-token");
        assert.equal(cookies.length, 1);
        assert.equal(cookies[0][0], "mizumi_customer_token");
        assert.equal(cookies[0][1], "signed-token");
        assert.equal(cookies[0][2].httpOnly, true);
        assert.equal(cookies[0][2].secure, true);
        assert.equal(cookies[0][2].sameSite, "none");
        assert.equal(cookies[0][2].domain, ".mizumi.example");
        assert.equal(cookies[0][2].path, "/api/v1");

        clearCustomerAuthCookie(response);
        assert.equal(cleared.length, 6);
        assert.deepEqual(
            [...new Set(cleared.map(([, options]) => options.path))].sort(),
            ["/", "/api/v1", "/api/v1/customer-auth"]
        );
        assert.ok(cleared.some(([, options]) => options.domain === ".mizumi.example"));
        assert.ok(cleared.some(([, options]) => options.domain === undefined));
    } finally {
        restoreEnvironment(previous);
    }
});

test("invalid SameSite configuration is rejected instead of silently issuing a broken cookie", () => {
    const previous = saveEnvironment();
    try {
        process.env.CUSTOMER_COOKIE_SAME_SITE = "invalid";
        const response = { cookie() {}, clearCookie() {} };
        assert.throws(() => setCustomerAuthCookie(response, "token"), /CUSTOMER_COOKIE_SAME_SITE/);
    } finally {
        restoreEnvironment(previous);
    }
});
