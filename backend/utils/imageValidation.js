import sharp from "sharp";

export class ImageValidationError extends Error {
    constructor(message) {
        super(message);
        this.name = "ImageValidationError";
    }
}

export const ALLOWED_IMAGE_FORMATS = Object.freeze(["jpeg", "png", "webp"]);
export const MAX_IMAGE_PIXELS = 40_000_000;

/**
 * Validate the decoded image, not the client-supplied filename or MIME type.
 * Returns Sharp metadata for callers that need image dimensions.
 */
export async function validateImageBuffer(buffer) {
    if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
        throw new ImageValidationError("The uploaded file is empty or invalid.");
    }

    let metadata;
    try {
        metadata = await sharp(buffer, {
            limitInputPixels: MAX_IMAGE_PIXELS,
            failOn: "error"
        }).metadata();
    } catch {
        throw new ImageValidationError("The uploaded file is not a valid supported image.");
    }

    if (!ALLOWED_IMAGE_FORMATS.includes(metadata.format)) {
        throw new ImageValidationError("Only valid JPG, PNG and WEBP images are allowed.");
    }

    if (!metadata.width || !metadata.height ||
        metadata.width * metadata.height > MAX_IMAGE_PIXELS) {
        throw new ImageValidationError("Image dimensions are too large. Please upload a smaller image.");
    }

    return metadata;
}
