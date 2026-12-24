import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import bcrypt from "bcryptjs";

import Customer from "../models/Customer.js";
import {
    requestCustomerPasswordReset,
    resetCustomerPassword,
    changeCustomerPassword,
    loginCustomer
} from "../controllers/customerAuthController.js";

const hashToken = token => crypto.createHash("sha256").update(token).digest("hex");

function responseRecorder() {
    return {
        statusCode: 200,
        body: null,
        clearedCookies: [],
        cookies: [],
        cookie(name, value, options) { this.cookies.push({ name, value, options }); return this; },
        status(code) { this.statusCode = code; return this; },
        json(body) { this.body = body; return this; },
        clearCookie(name, options) { this.clearedCookies.push({ name, options }); return this; }
    };
}

test("password reset request does not reveal whether an account exists", async () => {
    const originalFindOne = Customer.findOne;
    const previousSameSite = process.env.CUSTOMER_COOKIE_SAME_SITE;

    try {
        Customer.findOne = () => ({ select: async () => null });

        const response = responseRecorder();
        await requestCustomerPasswordReset(
            { body: { email: "not-registered@example.test" } },
            response
        );

        assert.equal(response.statusCode, 200);
        assert.equal(response.body.success, true);
        assert.match(response.body.message, /If an active account exists/);
    } finally {
        Customer.findOne = originalFindOne;
        if (previousSameSite === undefined) delete process.env.CUSTOMER_COOKIE_SAME_SITE;
        else process.env.CUSTOMER_COOKIE_SAME_SITE = previousSameSite;
    }
});

test("password reset consumes the token and revokes existing customer sessions", async () => {
    const originalFindOneAndUpdate = Customer.findOneAndUpdate;
    const previousSameSite = process.env.CUSTOMER_COOKIE_SAME_SITE;
    const token = crypto.randomBytes(32).toString("hex");
    const customer = {
        _id: "64b000000000000000000033",
        passwordResetTokenHash: hashToken(token),
        passwordResetExpiresAt: new Date(Date.now() + 60_000),
        authVersion: 2,
        emailVerified: true,
        accountStatus: "active",
        save: async () => {}
    };

    try {
        process.env.CUSTOMER_COOKIE_SAME_SITE = "lax";
        Customer.findOneAndUpdate = async (filter, update) => {
            assert.equal(filter.passwordResetTokenHash, hashToken(token));
            assert.ok(filter.passwordResetExpiresAt.$gt instanceof Date);
            assert.equal(update.$inc.authVersion, 1);
            customer.password = update.$set.password;
            customer.passwordResetTokenHash = undefined;
            customer.passwordResetExpiresAt = undefined;
            customer.authVersion += update.$inc.authVersion;
            return customer;
        };

        const response = responseRecorder();
        await resetCustomerPassword(
            { body: { token, password: "A-strong-password-2026" } },
            response
        );

        assert.equal(response.statusCode, 200);
        assert.equal(response.body.success, true);
        assert.match(customer.password, /^\$2[aby]\$/);
        assert.equal(customer.passwordResetTokenHash, undefined);
        assert.equal(customer.passwordResetExpiresAt, undefined);
        assert.equal(customer.authVersion, 3);
        assert.equal(response.clearedCookies.length, 3);
    } finally {
        Customer.findOneAndUpdate = originalFindOneAndUpdate;
        if (previousSameSite === undefined) delete process.env.CUSTOMER_COOKIE_SAME_SITE;
        else process.env.CUSTOMER_COOKIE_SAME_SITE = previousSameSite;
    }
});

test("invalid password reset tokens are rejected before database lookup", async () => {
    const originalFindOneAndUpdate = Customer.findOneAndUpdate;
    let databaseLookups = 0;

    try {
        Customer.findOneAndUpdate = () => {
            databaseLookups += 1;
            return null;
        };

        const response = responseRecorder();
        await resetCustomerPassword(
            { body: { token: "invalid", password: "A-strong-password-2026" } },
            response
        );

        assert.equal(response.statusCode, 400);
        assert.equal(response.body.success, false);
        assert.equal(databaseLookups, 0);
    } finally {
        Customer.findOneAndUpdate = originalFindOneAndUpdate;
    }
});


test("customer password change verifies current password and revokes existing sessions", async () => {
    const originalFindById = Customer.findById;
    const previousSameSite = process.env.CUSTOMER_COOKIE_SAME_SITE;
    const oldHash = await bcrypt.hash("Current-password-2026", 4);
    const customer = {
        _id: "64b000000000000000000044",
        password: oldHash,
        authVersion: 5,
        emailVerified: true,
        accountStatus: "active",
        save: async () => {}
    };

    try {
        process.env.CUSTOMER_COOKIE_SAME_SITE = "lax";
        Customer.findById = () => ({ select: async () => customer });

        const response = responseRecorder();
        await changeCustomerPassword({
            customer: { _id: customer._id },
            body: {
                currentPassword: "Current-password-2026",
                newPassword: "New-strong-password-2026"
            }
        }, response);

        assert.equal(response.statusCode, 200);
        assert.equal(response.body.success, true);
        assert.equal(customer.authVersion, 6);
        assert.equal(await bcrypt.compare("New-strong-password-2026", customer.password), true);
        assert.equal(await bcrypt.compare("Current-password-2026", customer.password), false);
        assert.equal(response.clearedCookies.length, 3);
    } finally {
        Customer.findById = originalFindById;
        if (previousSameSite === undefined) delete process.env.CUSTOMER_COOKIE_SAME_SITE;
        else process.env.CUSTOMER_COOKIE_SAME_SITE = previousSameSite;
    }
});

test("customer password change rejects an incorrect current password", async () => {
    const originalFindById = Customer.findById;
    const oldHash = await bcrypt.hash("Current-password-2026", 4);
    const customer = {
        _id: "64b000000000000000000055",
        password: oldHash,
        authVersion: 1,
        emailVerified: true,
        accountStatus: "active",
        save: async () => {}
    };

    try {
        Customer.findById = () => ({ select: async () => customer });
        const response = responseRecorder();

        await changeCustomerPassword({
            customer: { _id: customer._id },
            body: {
                currentPassword: "Wrong-current-password",
                newPassword: "New-strong-password-2026"
            }
        }, response);

        assert.equal(response.statusCode, 401);
        assert.equal(response.body.success, false);
        assert.equal(customer.authVersion, 1);
        assert.equal(await bcrypt.compare("Current-password-2026", customer.password), true);
        assert.equal(response.clearedCookies.length, 0);
    } finally {
        Customer.findById = originalFindById;
    }
});


test("customer login returns the same credential error for unknown emails and wrong passwords", async () => {
    const originalFindOne = Customer.findOne;

    try {
        const messages = [];
        Customer.findOne = () => ({ select: async () => null });
        const missingResponse = responseRecorder();
        await loginCustomer({ body: { email: "missing@example.test", password: "Any-password-2026" } }, missingResponse);
        messages.push(missingResponse.body.message);
        assert.equal(missingResponse.statusCode, 401);

        const passwordHash = await bcrypt.hash("Correct-password-2026", 4);
        const customer = {
            _id: "64b000000000000000000066",
            email: "known@example.test",
            password: passwordHash,
            accountStatus: "active",
            emailVerified: true,
            authVersion: 0,
            name: "Known Customer",
            phone: "9999999999",
            addresses: []
        };
        Customer.findOne = () => ({ select: async () => customer });

        const wrongResponse = responseRecorder();
        await loginCustomer({ body: { email: "known@example.test", password: "Wrong-password-2026" } }, wrongResponse);
        messages.push(wrongResponse.body.message);
        assert.equal(wrongResponse.statusCode, 401);

        assert.equal(messages[0], messages[1]);
        assert.equal(messages[0], "Invalid email or password.");
    } finally {
        Customer.findOne = originalFindOne;
    }
});

test("verified customer login issues an HTTP-only session cookie", async () => {
    const originalFindOne = Customer.findOne;
    const previousSecret = process.env.CUSTOMER_JWT_SECRET;
    const previousSameSite = process.env.CUSTOMER_COOKIE_SAME_SITE;
    const passwordHash = await bcrypt.hash("Correct-password-2026", 4);
    const customer = {
        _id: "64b000000000000000000077",
        email: "known@example.test",
        password: passwordHash,
        accountStatus: "active",
        emailVerified: true,
        authVersion: 7,
        name: "Known Customer",
        phone: "9999999999",
        addresses: []
    };

    try {
        process.env.CUSTOMER_JWT_SECRET = "customer-login-regression-secret";
        process.env.CUSTOMER_COOKIE_SAME_SITE = "lax";
        Customer.findOne = () => ({ select: async () => customer });

        const response = responseRecorder();
        await loginCustomer({ body: { email: "KNOWN@example.test", password: "Correct-password-2026" } }, response);

        assert.equal(response.statusCode, 200);
        assert.equal(response.body.success, true);
        assert.equal(response.cookies.length, 1);
        assert.equal(response.cookies[0].name, "mizumi_customer_token");
        assert.equal(response.cookies[0].options.httpOnly, true);
        assert.equal(response.cookies[0].options.path, "/api/v1");
        assert.equal(response.cookies[0].options.maxAge, 7 * 24 * 60 * 60 * 1000);
        assert.equal(response.clearedCookies.length, 6);
    } finally {
        Customer.findOne = originalFindOne;
        if (previousSecret === undefined) delete process.env.CUSTOMER_JWT_SECRET;
        else process.env.CUSTOMER_JWT_SECRET = previousSecret;
        if (previousSameSite === undefined) delete process.env.CUSTOMER_COOKIE_SAME_SITE;
        else process.env.CUSTOMER_COOKIE_SAME_SITE = previousSameSite;
    }
});
