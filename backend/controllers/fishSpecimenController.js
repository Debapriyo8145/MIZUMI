import mongoose from "mongoose";
import sharp from "sharp";
import path from "node:path";
import { randomUUID } from "node:crypto";
import fs from "node:fs/promises";
import { ImageValidationError, validateImageBuffer } from "../utils/imageValidation.js";
import { uploadDirectory, publicApiUrl } from "../config/uploads.js";
import FishSpecimen from "../models/FishSpecimen.js";
import { rankSpecimensAutomatically } from "../services/merchandising/automaticRankingService.js";
import { generateSpecimenId } from "../utils/specimenIdGenerator.js";

const STATUSES = new Set(["available", "reserved", "sold", "quarantined", "removed"]);
const SEXES = new Set(["male", "female", "unknown", "not_applicable"]);
const IMAGE_SECTION_KEYS = [
    "hero", "gallery2", "gallery3", "gallery4",
    "storySpecies", "storyProfile", "storyCare", "extra", "gallery5"
];

function cleanText(value, max = 3000) {
    return typeof value === "string" ? value.trim().slice(0, max) : "";
}

function normalizeImageUrl(value) {
    const url = cleanText(value, 1000);
    if (!url) return "";
    let parsed;
    try { parsed = new URL(url); } catch { throw new Error("Each specimen image must be a valid URL."); }
    if (!["https:", "http:"].includes(parsed.protocol)) throw new Error("Invalid specimen image URL.");
    return url;
}

function normalizeImages(value) {
    if (!Array.isArray(value)) return [];
    return value.slice(0, 9).map(normalizeImageUrl).filter(Boolean);
}

function normalizeVideoUrl(value) {
    const raw = cleanText(value, 1000);
    if (!raw) return "";
    let parsed;
    try { parsed = new URL(raw); } catch { throw new Error("Enter a valid YouTube video URL or direct HTTPS video file URL."); }
    if (parsed.protocol !== "https:" || parsed.username || parsed.password) {
        throw new Error("Video links must use HTTPS.");
    }
    const host = parsed.hostname.toLowerCase();
    const youtubeHosts = new Set(["youtube.com", "www.youtube.com", "m.youtube.com", "youtu.be", "youtube-nocookie.com", "www.youtube-nocookie.com"]);
    const isYoutube = youtubeHosts.has(host);
    const isVideoFile = /\.(mp4|webm|mov)$/i.test(parsed.pathname);
    if (!isYoutube && !isVideoFile) throw new Error("Use a YouTube video/Short link or a direct HTTPS MP4, WebM, or MOV file.");
    return parsed.href;
}

function normalizeImageSections(value, legacyImages = []) {
    const legacy = normalizeImages(legacyImages);
    const source = value && typeof value === "object" && !Array.isArray(value) ? value : {};
    const supplied = IMAGE_SECTION_KEYS.some(key => Object.prototype.hasOwnProperty.call(source, key));
    const sections = {};

    IMAGE_SECTION_KEYS.forEach((key, index) => {
        sections[key] = supplied
            ? normalizeImageUrl(source[key])
            : (legacy[index] || "");
    });

    return sections;
}

function flattenImageSections(sections) {
    return IMAGE_SECTION_KEYS.map(key => sections[key]).filter(Boolean);
}

function getCurrentImageSections(specimen) {
    const raw = specimen.imageSections?.toObject?.() || specimen.imageSections || {};
    const hasAssignedImages = IMAGE_SECTION_KEYS.some(key => Boolean(raw[key]));
    if (hasAssignedImages) {
        return Object.fromEntries(IMAGE_SECTION_KEYS.map(key => [key, cleanText(raw[key], 1000)]));
    }
    return normalizeImageSections(null, specimen.images || []);
}

export function normalizeSpecimenShipping(value) {
    if (!value || typeof value !== "object" || Array.isArray(value)) {
        throw new Error("Shipping settings are required for premium specimens.");
    }

    const shippingType = cleanText(value.shippingType, 30) || "live_aquatic";
    if (!["live_aquatic", "manual_quote"].includes(shippingType)) {
        throw new Error("Premium specimens can use live aquatic delivery or a manual shipping quotation.");
    }

    const rawWeight = value.packageWeightKg;
    const packageWeightKg = rawWeight === "" || rawWeight === undefined || rawWeight === null
        ? null
        : Number(rawWeight);
    if (packageWeightKg !== null &&
        (!Number.isFinite(packageWeightKg) || packageWeightKg <= 0 || packageWeightKg > 100000)) {
        throw new Error("Enter a valid gross fish + water + transport-bag weight.");
    }
    if (shippingType === "live_aquatic" && !(packageWeightKg > 0)) {
        throw new Error("Live aquatic specimens require gross fish + water + transport-bag weight per specimen.");
    }

    return {
        shippingType,
        packageWeightKg: shippingType === "live_aquatic" ? packageWeightKg : null,
        requiresAirOnly: shippingType === "live_aquatic" && value.requiresAirOnly === true
    };
}

function normalizePayload(body, { creating = false } = {}) {
    const species = cleanText(body.species, 120);
    const title = cleanText(body.title, 160);
    const price = Number(body.price);
    if (!species) throw new Error("Species is required.");
    if (!title) throw new Error("Specimen title is required.");
    if (!Number.isFinite(price) || price < 0 || price > 10000000) throw new Error("Enter a valid selling price.");

    const sizeValue = body.size?.value === "" || body.size?.value == null ? null : Number(body.size.value);
    if (sizeValue !== null && (!Number.isFinite(sizeValue) || sizeValue < 0 || sizeValue > 10000)) {
        throw new Error("Enter a valid specimen size.");
    }

    const payload = {
        species,
        title,
        variety: cleanText(body.variety, 120),
        grade: cleanText(body.grade, 80),
        sex: SEXES.has(body.sex) ? body.sex : "unknown",
        size: {
            value: sizeValue,
            unit: body.size?.unit === "inch" ? "inch" : "cm",
            notes: cleanText(body.size?.notes, 200)
        },
        price,
        description: cleanText(body.description, 3000),
        imageSections: normalizeImageSections(body.imageSections, body.images),
        images: [],
        videoUrl: normalizeVideoUrl(body.videoUrl),
        careNotes: cleanText(body.careNotes, 2000),
        isPublished: body.isPublished === true
    };

    if (creating && body.shipping === undefined) {
        throw new Error("Shipping details are required for premium specimens.");
    }
    if (body.shipping !== undefined) payload.shipping = normalizeSpecimenShipping(body.shipping);

    payload.images = flattenImageSections(payload.imageSections);
    if (payload.images.length > 9) throw new Error("A specimen can have up to 9 assigned photographs.");

    if (body.acquisitionCost !== undefined) {
        const cost = Number(body.acquisitionCost);
        if (!Number.isFinite(cost) || cost < 0 || cost > 10000000) throw new Error("Enter a valid acquisition cost.");
        payload.acquisitionCost = cost;
    }
    if (body.internalNotes !== undefined) payload.internalNotes = cleanText(body.internalNotes, 2000);

    if (creating) {
        payload.specimenId = cleanText(body.specimenId, 32).toUpperCase();
        if (payload.specimenId && !/^[A-Z0-9-]+$/.test(payload.specimenId)) {
            throw new Error("Specimen ID may contain only letters, numbers and hyphens.");
        }
    }
    return payload;
}

function publicFields(query) {
    return query.select("specimenId species variety title grade sex size price description images imageSections videoUrl status isPublished careNotes createdAt updatedAt");
}

export async function getPublicSpecimens(req, res) {
    try {
        // Availability is a hard eligibility rule for individual fish.
        const filter = { isPublished: true, status: "available" };
        if (req.query.species) {
            const escaped = String(req.query.species).replace(/[.*+?^$()|[\]\\{}]/g, "\\$&");
            filter.species = new RegExp(escaped, "i");
        }

        const sort = String(req.query.sort || "automatic");
        if (!["automatic", "featured", "newest", "price-low", "price-high"].includes(sort)) {
            return res.status(400).json({ success: false, message: "Invalid specimen sorting option." });
        }

        res.set("Cache-Control", "private, no-store");
        res.vary("Cookie");
        res.vary("X-MIZUMI-Visitor-Id");

        let query = publicFields(FishSpecimen.find(filter));
        let specimens;
        let ranking = { mode: "manual", personalized: false, strategyVersion: 1 };

        if (sort === "automatic" || sort === "featured") {
            try {
                const candidates = await query.lean();
                const result = await rankSpecimensAutomatically(candidates, {
                    customerId: req.customer?._id || null,
                    visitorId: req.get("X-MIZUMI-Visitor-Id")
                });
                specimens = result.specimens;
                ranking = {
                    mode: "automatic",
                    personalized: result.personalized,
                    strategyVersion: result.strategyVersion
                };
            } catch (rankingError) {
                console.error("Automatic specimen ranking unavailable; using newest-first fallback:", rankingError);
                specimens = await publicFields(FishSpecimen.find(filter))
                    .sort({ createdAt: -1, _id: 1 })
                    .lean();
                ranking = { mode: "automatic-fallback", personalized: false, strategyVersion: 1 };
            }
        } else {
            const sortOptions = {
                newest: { createdAt: -1, _id: 1 },
                "price-low": { price: 1, _id: 1 },
                "price-high": { price: -1, _id: 1 }
            };
            specimens = await query.sort(sortOptions[sort]).lean();
        }

        return res.json({ success: true, count: specimens.length, ranking, specimens });
    } catch (error) {
        console.error("Get public specimens:", error);
        return res.status(500).json({ success: false, message: "Unable to load premium specimens." });
    }
}

export async function getPublicSpecimenById(req, res) {
    try {
        const specimen = await publicFields(FishSpecimen.findOne({
            specimenId: String(req.params.specimenId).toUpperCase(),
            isPublished: true,
            status: { $in: ["available", "reserved", "sold"] }
        })).lean();
        if (!specimen) return res.status(404).json({ success: false, message: "This specimen is unavailable." });
        return res.json({ success: true, specimen });
    } catch (error) {
        console.error("Get public specimen:", error);
        return res.status(500).json({ success: false, message: "Unable to load this specimen." });
    }
}

export async function getAdminSpecimens(req, res) {
    try {
        const specimens = await FishSpecimen.find({})
            .select("+acquisitionCost +internalNotes")
            .sort({ updatedAt: -1 })
            .lean();
        return res.json({ success: true, count: specimens.length, specimens });
    } catch (error) {
        console.error("Get admin specimens:", error);
        return res.status(500).json({ success: false, message: "Unable to load specimen inventory." });
    }
}

export async function createSpecimen(req, res) {
    try {
        const payload = normalizePayload(req.body, { creating: true });
        if (!payload.specimenId) payload.specimenId = await generateSpecimenId();
        const specimen = await FishSpecimen.create(payload);
        const result = await FishSpecimen.findById(specimen._id).select("+acquisitionCost +internalNotes").lean();
        return res.status(201).json({ success: true, specimen: result });
    } catch (error) {
        if (error.code === 11000) return res.status(409).json({ success: false, message: "That specimen ID is already in use." });
        return res.status(400).json({ success: false, message: error.message || "Unable to create specimen." });
    }
}

export async function updateSpecimen(req, res) {
    try {
        if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ success: false, message: "Invalid specimen record." });
        const payload = normalizePayload(req.body);
        const current = await FishSpecimen.findById(req.params.id);
        if (!current) return res.status(404).json({ success: false, message: "Specimen not found." });
        if (current.status === "sold") {
            return res.status(409).json({ success: false, message: "Sold specimen records are locked to preserve sales history." });
        }
        if (req.body.specimenId !== undefined) {
            const id = cleanText(req.body.specimenId, 32).toUpperCase();
            if (!/^[A-Z0-9-]+$/.test(id)) throw new Error("Invalid specimen ID.");
            current.specimenId = id;
        }
        Object.assign(current, payload);
        await current.save();
        const result = await FishSpecimen.findById(current._id).select("+acquisitionCost +internalNotes").lean();
        return res.json({ success: true, specimen: result });
    } catch (error) {
        if (error.code === 11000) return res.status(409).json({ success: false, message: "That specimen ID is already in use." });
        return res.status(400).json({ success: false, message: error.message || "Unable to update specimen." });
    }
}

export async function updateSpecimenStatus(req, res) {
    try {
        const status = cleanText(req.body.status, 30);
        if (!STATUSES.has(status)) return res.status(400).json({ success: false, message: "Invalid specimen status." });
        const specimen = await FishSpecimen.findById(req.params.id);
        if (!specimen) return res.status(404).json({ success: false, message: "Specimen not found." });
        if (specimen.status === "sold" && status !== "sold") {
            return res.status(409).json({ success: false, message: "Sold specimens cannot be made available again through this endpoint." });
        }
        specimen.status = status;
        if (status === "sold") specimen.soldAt = new Date();
        await specimen.save();
        return res.json({ success: true, specimen: await FishSpecimen.findById(specimen._id).select("+acquisitionCost +internalNotes").lean() });
    } catch (error) {
        return res.status(400).json({ success: false, message: error.message || "Unable to update status." });
    }
}

export async function uploadSpecimenImages(req, res) {
    const savedFiles = [];
    try {
        if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ success: false, message: "Invalid specimen record." });
        if (!req.files?.length) return res.status(400).json({ success: false, message: "Select at least one image." });
        const specimen = await FishSpecimen.findById(req.params.id);
        if (!specimen) return res.status(404).json({ success: false, message: "Specimen not found." });
        if (specimen.status === "sold") return res.status(409).json({ success: false, message: "Sold specimen images are locked." });

        const requestedSection = cleanText(req.body?.section, 40);
        if (requestedSection && !IMAGE_SECTION_KEYS.includes(requestedSection)) {
            return res.status(400).json({ success: false, message: "Choose a valid specimen image placement." });
        }
        if (requestedSection && req.files.length !== 1) {
            return res.status(400).json({ success: false, message: "Upload one image per page placement." });
        }

        const sections = getCurrentImageSections(specimen);
        const currentCount = flattenImageSections(sections).length;
        if (!requestedSection && currentCount + req.files.length > 9) {
            return res.status(400).json({ success: false, message: "A specimen can have up to 9 assigned photographs." });
        }

        for (const file of req.files) {
            await validateImageBuffer(file.buffer);
            const filename = `${randomUUID()}.webp`;
            const filepath = path.join(uploadDirectory, filename);
            await sharp(file.buffer, { limitInputPixels: 40000000 })
                .rotate()
                .resize({ width: 1200, height: 1200, fit: "inside", withoutEnlargement: true })
                .webp({ quality: 82, effort: 5 })
                .toFile(filepath);
            const stats = await fs.stat(filepath);
            if (stats.size > 5 * 1024 * 1024) {
                await fs.unlink(filepath).catch(() => {});
                throw new Error("An optimized image exceeds the 5 MB limit.");
            }
            savedFiles.push({ filename, url: `${publicApiUrl}/uploads/products/${filename}` });
        }

        if (requestedSection) {
            sections[requestedSection] = savedFiles[0].url;
        } else {
            const availableSlots = IMAGE_SECTION_KEYS.filter(key => !sections[key]);
            if (savedFiles.length > availableSlots.length) {
                throw new Error("There are not enough empty image placements for these uploads.");
            }
            savedFiles.forEach((file, index) => { sections[availableSlots[index]] = file.url; });
        }

        specimen.imageSections = sections;
        specimen.images = flattenImageSections(sections);
        await specimen.save();

        return res.status(201).json({
            success: true,
            images: specimen.images,
            imageSections: sections
        });
    } catch (error) {
        for (const file of savedFiles) await fs.unlink(path.join(uploadDirectory, file.filename)).catch(() => {});
        if (error instanceof ImageValidationError) return res.status(400).json({ success: false, message: error.message });
        if (error.code === 11000) return res.status(409).json({ success: false, message: "Specimen conflict." });
        console.error("Upload specimen images:", error);
        return res.status(400).json({ success: false, message: error.message || "Unable to upload specimen images." });
    }
}
