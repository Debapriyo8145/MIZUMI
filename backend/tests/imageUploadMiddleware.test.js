import test from "node:test";
import assert from "node:assert/strict";
import { handleImageUpload } from "../middleware/handleImageUpload.js";

function mockResponse() {
    return {
        statusCode: 200,
        body: null,
        status(code) { this.statusCode = code; return this; },
        json(body) { this.body = body; return this; }
    };
}

test("passes successful Multer uploads to the next handler", () => {
    let nextCalled = false;
    const middleware = handleImageUpload((req, res, callback) => callback(null));
    middleware({}, mockResponse(), () => { nextCalled = true; });
    assert.equal(nextCalled, true);
});

test("returns HTTP 400 for Multer file-size errors", () => {
    const middleware = handleImageUpload((req, res, callback) => {
        const error = new Error("File too large");
        error.code = "LIMIT_FILE_SIZE";
        callback(error);
    });
    const res = mockResponse();
    middleware({}, res, () => assert.fail("next should not be called"));
    assert.equal(res.statusCode, 400);
    assert.match(res.body.message, /file-size limit/i);
});

test("returns HTTP 400 for unsupported upload MIME types", () => {
    const middleware = handleImageUpload((req, res, callback) => {
        callback(new Error("Only JPG, PNG and WebP images are allowed."));
    });
    const res = mockResponse();
    middleware({}, res, () => assert.fail("next should not be called"));
    assert.equal(res.statusCode, 400);
    assert.match(res.body.message, /Only JPG, PNG and WebP/i);
});
