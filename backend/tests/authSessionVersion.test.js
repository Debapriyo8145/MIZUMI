import test from "node:test";
import assert from "node:assert/strict";
import express from "express";
import cookieParser from "cookie-parser";
import jwt from "jsonwebtoken";

import Customer from "../models/Customer.js";
import Admin from "../models/Admin.js";
import { protectCustomer } from "../middleware/customerAuthMiddleware.js";
import { protectAdmin } from "../middleware/authMiddleware.js";

const customerSecret = "customer-auth-session-regression-secret";
const adminSecret = "admin-auth-session-regression-secret";
const customerId = "64b000000000000000000011";
const adminId = "64b000000000000000000022";

async function withAuthServer(run, customer, admin) {
    const originalCustomerFindById = Customer.findById;
    const originalAdminFindById = Admin.findById;
    const previousCustomerSecret = process.env.CUSTOMER_JWT_SECRET;
    const previousAdminSecret = process.env.JWT_SECRET;

    Customer.findById = () => ({
        select: async () => customer
    });
    Admin.findById = () => ({
        select: async () => admin
    });

    process.env.CUSTOMER_JWT_SECRET = customerSecret;
    process.env.JWT_SECRET = adminSecret;

    const app = express();
    app.use(cookieParser());
    app.get("/customer", protectCustomer, (req, res) => {
        res.json({ success: true, id: req.customer._id });
    });
    app.get("/admin", protectAdmin, (req, res) => {
        res.json({ success: true, id: req.admin._id });
    });

    const server = app.listen(0, "127.0.0.1");
    await new Promise(resolve => server.once("listening", resolve));

    try {
        await run("http://127.0.0.1:" + server.address().port);
    } finally {
        Customer.findById = originalCustomerFindById;
        Admin.findById = originalAdminFindById;
        if (previousCustomerSecret === undefined) delete process.env.CUSTOMER_JWT_SECRET;
        else process.env.CUSTOMER_JWT_SECRET = previousCustomerSecret;
        if (previousAdminSecret === undefined) delete process.env.JWT_SECRET;
        else process.env.JWT_SECRET = previousAdminSecret;
        server.closeAllConnections?.();
        await new Promise(resolve => server.close(resolve));
    }
}

const signCustomer = authVersion => jwt.sign(
    { customerId, role: "customer", ...(authVersion === undefined ? {} : { authVersion }) },
    customerSecret,
    { expiresIn: "5m" }
);

const signAdmin = authVersion => jwt.sign(
    { adminId, role: "admin", ...(authVersion === undefined ? {} : { authVersion }) },
    adminSecret,
    { expiresIn: "5m" }
);

test("customer and admin middleware accept current sessions and reject revoked versions", async () => {
    const customer = {
        _id: customerId,
        name: "Test Customer",
        email: "customer@example.test",
        phone: "9999999999",
        addresses: [],
        accountStatus: "active",
        emailVerified: true,
        authVersion: 3
    };
    const admin = {
        _id: adminId,
        email: "admin@example.test",
        role: "admin",
        authVersion: 4
    };

    await withAuthServer(async base => {
        const currentCustomer = await fetch(base + "/customer", {
            headers: { Cookie: "mizumi_customer_token=" + signCustomer(3) }
        });
        assert.equal(currentCustomer.status, 200);

        const revokedCustomer = await fetch(base + "/customer", {
            headers: { Cookie: "mizumi_customer_token=" + signCustomer(2) }
        });
        assert.equal(revokedCustomer.status, 401);

        // Existing tokens issued before authVersion was introduced remain valid at version zero.
        const legacyCustomer = await fetch(base + "/customer", {
            headers: { Cookie: "mizumi_customer_token=" + signCustomer(undefined) }
        });
        assert.equal(legacyCustomer.status, 401); // current customer version is 3

        const currentAdmin = await fetch(base + "/admin", {
            headers: { Authorization: "Bearer " + signAdmin(4) }
        });
        assert.equal(currentAdmin.status, 200);

        const revokedAdmin = await fetch(base + "/admin", {
            headers: { Authorization: "Bearer " + signAdmin(3) }
        });
        assert.equal(revokedAdmin.status, 401);
    }, customer, admin);
});

test("legacy customer and admin tokens without authVersion remain valid for version-zero accounts", async () => {
    const customer = {
        _id: customerId,
        name: "Test Customer",
        email: "customer@example.test",
        phone: "9999999999",
        addresses: [],
        accountStatus: "active",
        emailVerified: true,
        authVersion: 0
    };
    const admin = {
        _id: adminId,
        email: "admin@example.test",
        role: "admin",
        authVersion: 0
    };

    await withAuthServer(async base => {
        const customerResponse = await fetch(base + "/customer", {
            headers: { Cookie: "mizumi_customer_token=" + signCustomer(undefined) }
        });
        assert.equal(customerResponse.status, 200);

        const adminResponse = await fetch(base + "/admin", {
            headers: { Authorization: "Bearer " + signAdmin(undefined) }
        });
        assert.equal(adminResponse.status, 200);
    }, customer, admin);
});
