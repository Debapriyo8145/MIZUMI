import fs from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";
import sharp from "sharp";
import { ImageValidationError, validateImageBuffer } from "../utils/imageValidation.js";
import ReviewPhoto from "../models/ReviewPhoto.js";
import { uploadDirectory } from "../config/uploads.js";
const reviewDirectory = path.join(uploadDirectory, "reviews");

export async function getReviewPhotos(req, res) {
    try {
        const reviews = await ReviewPhoto.find().sort({ createdAt: 1 }).lean();
        return res.status(200).json({ success: true, reviews });
    } catch (error) {
        console.error("Get review photos error:", error);
        return res.status(500).json({ success: false, message: "Could not load review photos." });
    }
}

export async function uploadReviewPhoto(req, res) {
    let destination;
    try {
        if (!req.file) return res.status(400).json({ success: false, message: "Please choose an image." });
        await validateImageBuffer(req.file.buffer);
        await fs.mkdir(reviewDirectory, { recursive: true });
        const filename = randomUUID() + ".webp";
        destination = path.join(reviewDirectory, filename);
        await sharp(req.file.buffer, { limitInputPixels: 40000000, failOn: "error" }).rotate().resize({ width: 1800, height: 1800, fit: "inside", withoutEnlargement: true }).webp({ quality: 85, effort: 5 }).toFile(destination);
        const review = await ReviewPhoto.create({ imageUrl: "/uploads/products/reviews/" + filename });
        return res.status(201).json({ success: true, message: "Review photo uploaded.", review });
    } catch (error) {
        if (destination) await fs.unlink(destination).catch(() => {});
        if (error instanceof ImageValidationError) {
            return res.status(400).json({ success: false, message: error.message });
        }
        console.error("Upload review photo error:", error);
        return res.status(500).json({ success: false, message: "Could not upload this image." });
    }
}

export async function deleteReviewPhoto(req, res) {
    try {
        const review = await ReviewPhoto.findById(req.params.id);
        if (!review) return res.status(404).json({ success: false, message: "Review photo not found." });
        const filename = path.basename(new URL(review.imageUrl, "http://localhost").pathname);
        await ReviewPhoto.findByIdAndDelete(review._id);
        await fs.unlink(path.join(reviewDirectory, filename)).catch(error => { if (error.code !== "ENOENT") throw error; });
        return res.status(200).json({ success: true, message: "Review photo deleted." });
    } catch (error) {
        console.error("Delete review photo error:", error);
        return res.status(500).json({ success: false, message: "Could not delete this image." });
    }
}
