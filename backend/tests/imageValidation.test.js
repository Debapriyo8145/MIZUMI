import test from "node:test";
import assert from "node:assert/strict";
import sharp from "sharp";
import {
    validateImageBuffer,
    ImageValidationError,
    ALLOWED_IMAGE_FORMATS,
    MAX_IMAGE_PIXELS
} from "../utils/imageValidation.js";

test("accepts valid JPEG, PNG and WEBP image buffers", async () => {
    for (const format of ALLOWED_IMAGE_FORMATS) {
        const image = await sharp({
            create: {
                width: 24,
                height: 18,
                channels: 3,
                background: { r: 30, g: 80, b: 60 }
            }
        }).toFormat(format).toBuffer();

        const metadata = await validateImageBuffer(image);
        assert.equal(metadata.format, format);
        assert.equal(metadata.width, 24);
        assert.equal(metadata.height, 18);
    }
});

test("rejects empty and non-image buffers", async () => {
    await assert.rejects(() => validateImageBuffer(Buffer.alloc(0)), /empty or invalid/i);
    await assert.rejects(() => validateImageBuffer(Buffer.from("not an image")), /not a valid supported image/i);
});

test("rejects image formats outside the supported allowlist", async () => {
    const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"><rect width="10" height="10"/></svg>');
    await assert.rejects(() => validateImageBuffer(svg), /Only valid JPG, PNG and WEBP/i);
});

test("defines a finite decoded-pixel limit", () => {
    assert.equal(MAX_IMAGE_PIXELS, 40_000_000);
});


test("uses a typed validation error for invalid image content", async () => {
    await assert.rejects(
        () => validateImageBuffer(Buffer.from("not an image")),
        error => error instanceof ImageValidationError
    );
});
