
import "dotenv/config";
import path from "node:path";
import fs from "node:fs";

const configuredDirectory =
    process.env.UPLOAD_DIRECTORY || "./uploads/products";

export const uploadDirectory = path.isAbsolute(configuredDirectory)
    ? configuredDirectory
    : path.resolve(process.cwd(), configuredDirectory);

const configuredPublicApiUrl = process.env.PUBLIC_API_BASE_URL?.trim();
const fallbackPublicApiUrl = process.env.NODE_ENV === "production"
    ? process.env.FRONTEND_URL?.trim()
    : "http://localhost:5000";

const publicApiUrlValue = configuredPublicApiUrl || fallbackPublicApiUrl;

if (!publicApiUrlValue) {
    throw new Error(
        "Set PUBLIC_API_BASE_URL in production, or configure FRONTEND_URL when the API is reverse-proxied on the frontend origin."
    );
}

let normalizedPublicApiUrl;
try {
    normalizedPublicApiUrl = new URL(publicApiUrlValue).origin;
} catch {
    throw new Error("PUBLIC_API_BASE_URL must be a valid absolute URL.");
}

export const publicApiUrl = normalizedPublicApiUrl;

export function ensureUploadDirectory() {
    try {
        fs.mkdirSync(uploadDirectory, {
            recursive: true
        });

        console.log("Product image directory:", uploadDirectory);
    } catch (error) {
        console.error(
            "Failed to create product image directory:",
            error.message
        );

        throw error;
    }
}
