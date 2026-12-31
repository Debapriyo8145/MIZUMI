import fs from "fs/promises";
import path from "path";
import sharp from "sharp";
import { ImageValidationError, validateImageBuffer } from "../utils/imageValidation.js";

import Hero from "../models/Hero.js";
import { sanitizeContentUrl } from "../utils/safeContentUrl.js";
import { validateHeroPayload } from "../utils/heroValidation.js";
import { uploadDirectory } from "../config/uploads.js";

const HERO_ID = "homepage-hero";
const HERO_IMAGE_NAME = "homepage-hero.webp";

const defaultHero = {
    _id: HERO_ID,
    eyebrow: "FRESHWATER AQUATICS, THOUGHTFULLY CHOSEN",
    heading: "Create an Aquarium You'll Love Caring For.",
    description:
        "Explore freshwater fish, aquatic plants and aquarium essentials, with clear product details to help you choose what suits your setup.",
    primaryButtonText: "Find Your Aquarium Essentials",
    primaryButtonUrl: "shop.html",
    secondaryButtonText: "Explore Our Services",
    secondaryButtonUrl: "#services",
    heroNote: "INSPIRED BY NATURE. THOUGHTFULLY CHOSEN FOR YOUR AQUARIUM.",
    imageUrl: "",
    imagePositionX: 50,
    imagePositionY: 48,
    overlayOpacity: 65,
    isActive: true
};


async function getOrCreateHero() {
    let hero = await Hero.findById(HERO_ID);

    if (!hero) {
        hero = await Hero.create(defaultHero);
    }

    return hero;
}

// GET /api/v1/hero
export async function getHero(req, res) {
    try {
        const storedHero = await getOrCreateHero();
        const storedShopHeroImages = storedHero.shopHeroImages instanceof Map
            ? Object.fromEntries(storedHero.shopHeroImages)
            : (storedHero.shopHeroImages || {});
        const hero = {
            ...storedHero.toObject(),
            primaryButtonUrl: sanitizeContentUrl(storedHero.primaryButtonUrl, { fallback: "shop.html", maxLength: 300 }),
            secondaryButtonUrl: sanitizeContentUrl(storedHero.secondaryButtonUrl, { fallback: "#services", maxLength: 300 }),
            imageUrl: sanitizeContentUrl(storedHero.imageUrl, { fallback: "", allowEmpty: true, maxLength: 1000 }),
            shopImageUrl: sanitizeContentUrl(storedHero.shopImageUrl, { fallback: "", allowEmpty: true, maxLength: 1000 }),
            shopHeroImages: Object.fromEntries(["fish", "plants", "equipment", "food"].map(category => [
                category,
                sanitizeContentUrl(storedShopHeroImages[category], { fallback: "", allowEmpty: true, maxLength: 1000 })
            ])),
            shopCategoryImages: Object.fromEntries(["all","fish","invertebrates","plants","equipment","food"].map(key => [key, sanitizeContentUrl(storedHero.shopCategoryImages?.[key], { fallback: "", allowEmpty: true, maxLength: 1000 })])),
            shopCareButtonUrl: sanitizeContentUrl(storedHero.shopCareButtonUrl, { fallback: "index.html#contact", maxLength: 300 })
        };

        return res.status(200).json({
            success: true,
            hero
        });

    } catch (error) {
        console.error("Get hero error:", error);

        return res.status(500).json({
            success: false,
            message: "Could not load homepage hero."
        });
    }
}

// PUT /api/v1/hero
export async function updateHero(req, res) {
    try {
        const validation = validateHeroPayload(req.body);
        if (!validation.valid) {
            return res.status(400).json({
                success: false,
                message: "Invalid homepage hero content.",
                errors: validation.errors
            });
        }

        const hero = await Hero.findByIdAndUpdate(
            HERO_ID,
            { $set: validation.updates },
            {
                new: true,
                runValidators: true,
                upsert: true,
                setDefaultsOnInsert: true
            }
        );

        return res.status(200).json({
            success: true,
            message: "Homepage hero updated successfully.",
            hero
        });

    } catch (error) {
        if (error.name === "ValidationError" || error.name === "CastError") {
            return res.status(400).json({
                success: false,
                message: "Invalid homepage hero content."
            });
        }

        console.error("Update hero error:", error);
        return res.status(500).json({
            success: false,
            message: "Could not update homepage hero."
        });
    }
}

// POST /api/v1/hero/image
export async function uploadHeroImage(req, res) {
    try {
        if (!req.file) {
            return res.status(400).json({
                success: false,
                message: "Please select an image."
            });
        }

        await validateImageBuffer(req.file.buffer);

        const imagePath = path.join(
            uploadDirectory,
            HERO_IMAGE_NAME
        );

        await fs.mkdir(uploadDirectory, { recursive: true });

        await sharp(req.file.buffer, { limitInputPixels: 40000000, failOn: "error" })
            .rotate()
            .resize({
                width: 2400,
                withoutEnlargement: true
            })
            .webp({
                quality: 85,
                effort: 5
            })
            .toFile(imagePath);

        const imageUrl =
            `/uploads/products/${HERO_IMAGE_NAME}?v=${Date.now()}`;

        const hero = await Hero.findByIdAndUpdate(
            HERO_ID,
            {
                $set: { imageUrl }
            },
            {
                new: true,
                upsert: true,
                setDefaultsOnInsert: true
            }
        );

        return res.status(200).json({
            success: true,
            message: "Hero image uploaded successfully.",
            imageUrl,
            hero
        });

    } catch (error) {
        if (error instanceof ImageValidationError) {
            return res.status(400).json({ success: false, message: error.message });
        }

        console.error("Hero image upload error:", error);
        return res.status(500).json({
            success: false,
            message: "Could not upload hero image."
        });
    }
}

// POST /api/v1/hero/shop-image — admin upload for the Shop page intro.
export async function uploadShopHeroImage(req, res) {
    try {
        if (!req.file) {
            return res.status(400).json({ success: false, message: "Please select an image." });
        }

        await validateImageBuffer(req.file.buffer);
        await fs.mkdir(uploadDirectory, { recursive: true });

        const imagePath = path.join(uploadDirectory, "shop-page-hero.webp");
        await sharp(req.file.buffer, { limitInputPixels: 40000000, failOn: "error" })
            .rotate()
            .resize({ width: 1800, withoutEnlargement: true })
            .webp({ quality: 84, effort: 5 })
            .toFile(imagePath);

        const imageUrl = `/uploads/products/shop-page-hero.webp?v=${Date.now()}`;
        const hero = await Hero.findByIdAndUpdate(
            HERO_ID,
            { $set: { shopImageUrl: imageUrl } },
            { new: true, upsert: true, setDefaultsOnInsert: true }
        );

        return res.status(200).json({
            success: true,
            message: "Shop page image uploaded successfully.",
            imageUrl,
            hero
        });
    } catch (error) {
        if (error instanceof ImageValidationError) {
            return res.status(400).json({ success: false, message: error.message });
        }
        console.error("Shop hero image upload error:", error);
        return res.status(500).json({ success: false, message: "Could not upload the Shop page image." });
    }
}


// POST /api/v1/hero/shop-category-image/:category — admin upload for collection cards.
export async function uploadShopCategoryImage(req, res) {
    const allowed = new Set(["all", "fish", "invertebrates", "plants", "equipment", "food"]);
    const category = String(req.params.category || "").toLowerCase();
    if (!allowed.has(category)) return res.status(400).json({ success: false, message: "Invalid Shop collection." });
    try {
        if (!req.file) return res.status(400).json({ success: false, message: "Please select an image." });
        await validateImageBuffer(req.file.buffer);
        await fs.mkdir(uploadDirectory, { recursive: true });
        const filename = `shop-category-${category}.webp`;
        const imagePath = path.join(uploadDirectory, filename);
        await sharp(req.file.buffer, { limitInputPixels: 40000000, failOn: "error" })
            .rotate().resize({ width: 1200, height: 800, fit: "cover", position: "centre", withoutEnlargement: true })
            .webp({ quality: 86, effort: 5 }).toFile(imagePath);
        const imageUrl = `/uploads/products/${filename}?v=${Date.now()}`;
        const hero = await Hero.findByIdAndUpdate(
            HERO_ID,
            { $set: { [`shopCategoryImages.${category}`]: imageUrl } },
            { new: true, upsert: true, setDefaultsOnInsert: true }
        );
        return res.status(200).json({ success: true, message: "Shop collection image uploaded.", category, imageUrl, hero });
    } catch (error) {
        if (error instanceof ImageValidationError) return res.status(400).json({ success: false, message: error.message });
        console.error("Shop category image upload error:", error);
        return res.status(500).json({ success: false, message: "Could not upload this collection image." });
    }
}

// POST /api/v1/hero/shop-hero-image/:category — admin upload for one Shop intro hero.
export async function uploadShopCategoryHeroImage(req, res) {
    const allowed = new Set(["fish", "plants", "equipment", "food"]);
    const category = String(req.params.category || "").toLowerCase();
    if (!allowed.has(category)) return res.status(400).json({ success: false, message: "Invalid Shop hero category." });
    try {
        if (!req.file) return res.status(400).json({ success: false, message: "Please select an image." });
        await validateImageBuffer(req.file.buffer);
        await fs.mkdir(uploadDirectory, { recursive: true });
        const filename = `shop-hero-${category}.webp`;
        await sharp(req.file.buffer, { limitInputPixels: 40000000, failOn: "error" })
            .rotate()
            .resize({ width: 2400, withoutEnlargement: true })
            .webp({ quality: 84, effort: 5 })
            .toFile(path.join(uploadDirectory, filename));

        const imageUrl = `/uploads/products/${filename}?v=${Date.now()}`;
        const hero = await Hero.findByIdAndUpdate(
            HERO_ID,
            { $set: { [`shopHeroImages.${category}`]: imageUrl } },
            { new: true, upsert: true, setDefaultsOnInsert: true }
        );
        return res.status(200).json({ success: true, message: "Shop category hero uploaded.", category, imageUrl, hero });
    } catch (error) {
        if (error instanceof ImageValidationError) return res.status(400).json({ success: false, message: error.message });
        console.error("Shop category hero upload error:", error);
        return res.status(500).json({ success: false, message: "Could not upload this Shop category hero." });
    }
}
