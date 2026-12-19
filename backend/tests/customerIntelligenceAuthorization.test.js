import test from "node:test";
import assert from "node:assert/strict";
import express from "express";
import cookieParser from "cookie-parser";
import eventRoutes from "../routes/eventRoutes.js";

async function withServer(run) {
    const app = express();
    app.use(express.json());
    app.use(cookieParser());
    app.use("/api/v1/events", eventRoutes);

    const server = app.listen(0, "127.0.0.1");
    await new Promise(resolve => server.once("listening", resolve));
    const address = server.address();
    try {
        await run("http://127.0.0.1:" + address.port);
    } finally {
        server.closeAllConnections?.();
        await new Promise(resolve => server.close(resolve));
    }
}

test("customer intelligence profile endpoints reject unauthenticated requests", async () => {
    await withServer(async base => {
        const read = await fetch(base + "/api/v1/events/profile");
        assert.equal(read.status, 401);

        const link = await fetch(base + "/api/v1/events/profile/link", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ visitorId: "123e4567-e89b-42d3-a456-426614174001" })
        });
        assert.equal(link.status, 401);
    });
});
