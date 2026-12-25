import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";

import { uploadHomepageMediaThumbnail } from "../controllers/homepageContentController.js";
import { homepageMediaUploadDirectory, publicApiUrl } from "../config/uploads.js";

function responseRecorder() {
    return {
        statusCode: 200,
        body: null,
        status(code) { this.statusCode = code; return this; },
        json(body) { this.body = body; return this; }
    };
}

test("homepage media upload converts a validated image outside the watched project and returns the stable URL", async () => {
    const buffer = await sharp({
        create: { width: 24, height: 24, channels: 3, background: "#23804c" }
    }).jpeg().toBuffer();
    const res = responseRecorder();

    await uploadHomepageMediaThumbnail({ file: { buffer } }, res);

    assert.equal(res.statusCode, 201);
    assert.equal(res.body.success, true);
    const imageUrl = new URL(res.body.imageUrl);
    assert.equal(imageUrl.origin, publicApiUrl);
    assert.match(imageUrl.pathname, /^\/uploads\/products\/homepage-social-[0-9a-f-]+\.webp$/i);

    const uploadedFile = path.join(homepageMediaUploadDirectory, path.basename(imageUrl.pathname));
    try {
        const metadata = await sharp(await fs.readFile(uploadedFile)).metadata();
        assert.equal(metadata.format, "webp");
        assert.ok(metadata.width <= 1400 && metadata.height <= 1400);
    } finally {
        await fs.unlink(uploadedFile).catch(() => {});
    }
});

test("homepage media upload rejects missing or invalid image data without writing a file", async () => {
    const missingResponse = responseRecorder();
    await uploadHomepageMediaThumbnail({}, missingResponse);
    assert.equal(missingResponse.statusCode, 400);
    assert.match(missingResponse.body.message, /choose an image/i);

    const invalidResponse = responseRecorder();
    await uploadHomepageMediaThumbnail({ file: { buffer: Buffer.from("not an image") } }, invalidResponse);
    assert.equal(invalidResponse.statusCode, 400);
    assert.match(invalidResponse.body.message, /valid supported image/i);
});
