import test from "node:test";
import assert from "node:assert/strict";
import express from "express";
import jwt from "jsonwebtoken";

import productRoutes from "../routes/productRoutes.js";
import heroRoutes from "../routes/heroRoutes.js";
import aboutRoutes from "../routes/aboutRoutes.js";
import settingsRoutes from "../routes/settingsRoutes.js";
import homepageContentRoutes from "../routes/homepageContentRoutes.js";
import reviewRoutes from "../routes/reviewRoutes.js";
import contactRoutes from "../routes/contactRoutes.js";
import announcementRoutes from "../routes/announcementRoutes.js";

const secret = "mizumi-route-auth-regression-secret";
const id = "64b000000000000000000001";
const restrictedRoutes = [
    ["GET", "/api/v1/products/admin"],
    ["POST", "/api/v1/products"],
    ["PUT", `/api/v1/products/${id}`],
    ["DELETE", `/api/v1/products/${id}`],
    ["PATCH", `/api/v1/products/${id}/restore`],
    ["POST", `/api/v1/products/${id}/image`],
    ["POST", `/api/v1/products/${id}/gallery`],
    ["DELETE", `/api/v1/products/${id}/gallery/0`],
    ["PUT", "/api/v1/hero"],
    ["POST", "/api/v1/hero/image"],
    ["PUT", "/api/v1/about"],
    ["POST", "/api/v1/about/images/meet"],
    ["GET", "/api/v1/settings"],
    ["PUT", "/api/v1/settings"],
    ["PUT", "/api/v1/homepage-content"],
    ["POST", "/api/v1/homepage-content/media-image"],
    ["POST", "/api/v1/reviews"],
    ["DELETE", `/api/v1/reviews/${id}`],
    ["GET", "/api/v1/contact"],
    ["GET", `/api/v1/contact/${id}`],
    ["PATCH", `/api/v1/contact/${id}`],
    ["DELETE", `/api/v1/contact/${id}`],
    ["POST", `/api/v1/contact/${id}/reply`],
    ["PUT", "/api/v1/announcement"]
];

async function withServer(run) {
    const app = express();
    app.use(express.json());
    app.use("/api/v1/products", productRoutes);
    app.use("/api/v1/hero", heroRoutes);
    app.use("/api/v1/about", aboutRoutes);
    app.use("/api/v1/settings", settingsRoutes);
    app.use("/api/v1/homepage-content", homepageContentRoutes);
    app.use("/api/v1/reviews", reviewRoutes);
    app.use("/api/v1/contact", contactRoutes);
    app.use("/api/v1/announcement", announcementRoutes);

    const server = app.listen(0, "127.0.0.1");
    await new Promise(resolve => server.once("listening", resolve));
    const address = server.address();
    try {
        await run(`http://127.0.0.1:${address.port}`);
    } finally {
        server.closeAllConnections?.();
        await new Promise(resolve => server.close(resolve));
    }
}
async function request(base, method, path, token) {
    const headers = {};
    if (token) headers.Authorization = `Bearer ${token}`;
    if (method !== "GET") headers["Content-Type"] = "application/json";
    return fetch(base + path, {
        method,
        headers,
        ...(method === "GET" ? {} : { body: "{}" })
    });
}

test("admin product, CMS, settings, review and contact-management routes reject unauthenticated requests", async () => {
    process.env.JWT_SECRET = secret;
    await withServer(async base => {
        for (const [method, path] of restrictedRoutes) {
            const result = await request(base, method, path);
            assert.equal(result.status, 401, `${method} ${path}`);
        }
    });
});

test("admin product, CMS, settings, review and contact-management routes reject non-admin JWTs", async () => {
    process.env.JWT_SECRET = secret;
    const customerToken = jwt.sign({ role: "customer", customerId: id }, secret, { expiresIn: "5m" });
    await withServer(async base => {
        for (const [method, path] of restrictedRoutes) {
            const result = await request(base, method, path, customerToken);
            assert.equal(result.status, 403, `${method} ${path}`);
        }
    });
});
