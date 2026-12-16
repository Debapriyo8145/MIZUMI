import test from "node:test";
import assert from "node:assert/strict";
import app from "../app.js";

test("unknown API endpoints return a JSON HTTP 404 response", async () => {
    const server = app.listen(0, "127.0.0.1");

    await new Promise((resolve, reject) => {
        server.once("listening", resolve);
        server.once("error", reject);
    });

    try {
        const address = server.address();
        const response = await fetch(
            `http://127.0.0.1:${address.port}/api/v1/route-that-does-not-exist`
        );

        assert.equal(response.status, 404);
        assert.match(response.headers.get("content-type") || "", /^application\/json\b/);
        assert.deepEqual(await response.json(), {
            success: false,
            message: "API endpoint not found."
        });
    } finally {
        server.closeAllConnections?.();
        await new Promise((resolve, reject) => {
            server.close(error => error ? reject(error) : resolve());
        });
    }
});
