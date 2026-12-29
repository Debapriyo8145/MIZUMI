
import Product from "../models/Product.js";
import { rankProductsAutomatically } from "../services/merchandising/automaticRankingService.js";
import { PUBLIC_PRODUCT_PROJECTION, toPublicProduct, toPublicProducts } from "../utils/publicProduct.js";
import mongoose from "mongoose";
import { generateProductSku } from "../utils/skuGenerator.js";
import {
    findActiveProductCategory,
    findActiveLeafProductCategory,
    getProductCategoryBranchSlugs,
    isLiveAquaticProductCategory,
    normalizeCategorySpecifications
} from "./productCategoryController.js";

import sharp from "sharp";
import path from "node:path";
import { randomUUID } from "node:crypto";
import fs from "node:fs/promises";
import { ImageValidationError, validateImageBuffer } from "../utils/imageValidation.js";

import {
    uploadDirectory,
    publicApiUrl
} from "../config/uploads.js";

const PRODUCT_SHIPPING_TYPES = new Set(["standard", "fragile", "oversized", "live_aquatic", "manual_quote", "service"]);

async function normalizeProductShipping(value, category = "") {
    const input = value && typeof value === "object" && !Array.isArray(value) ? value : {};
    const defaultType = await isLiveAquaticProductCategory(category) ? "live_aquatic" : "standard";
    const requestedType = String(input.shippingType || defaultType).trim();
    const shippingType = defaultType === "live_aquatic" && requestedType === "standard"
        ? "live_aquatic"
        : requestedType;
    if (!PRODUCT_SHIPPING_TYPES.has(shippingType)) throw new Error("Invalid product shipping type.");

    const fields = ["packageWeightKg", "packageLengthCm", "packageWidthCm", "packageHeightCm"];
    const result = {
        shippingType,
        packageWeightKg: null,
        packageLengthCm: null,
        packageWidthCm: null,
        packageHeightCm: null,
        packagingProfileId: typeof input.packagingProfileId === "string" ? input.packagingProfileId.trim().slice(0, 80) : "",
        requiresAirOnly: input.requiresAirOnly === true
    };
    let supplied = 0;
    for (const field of fields) {
        const raw = input[field];
        if (raw === "" || raw === undefined || raw === null) continue;
        const number = Number(raw);
        if (!Number.isFinite(number) || number < 0 || number > 100000) throw new Error(`Invalid shipping measurement: ${field}.`);
        result[field] = number;
        supplied++;
    }

    const usesProductPackage = !["live_aquatic", "manual_quote", "service"].includes(shippingType);
    if (shippingType === "live_aquatic") {
        // For live stock, packageWeightKg is the per-unit gross fish + water + transport bag weight.
        // Cart dimensions and empty box tare are selected from the shared packaging profiles at checkout.
        if (result.packageWeightKg !== null && !(result.packageWeightKg > 0)) {
            throw new Error("Live aquatic gross weight per unit must be greater than zero.");
        }
        result.packageLengthCm = null;
        result.packageWidthCm = null;
        result.packageHeightCm = null;
    }
    if (usesProductPackage && supplied > 0 && supplied !== fields.length) {
        throw new Error("Enter packed weight and all three packed dimensions, or leave all four blank.");
    }
    if (usesProductPackage && supplied === fields.length && fields.some(field => !(result[field] > 0))) {
        throw new Error("Packed weight and dimensions must all be greater than zero.");
    }
    return result;
}

function moneyValue(value, field, fallback = 0, maximum = 10000000) {
    const raw = value === undefined || value === null ? fallback : value;
    if (raw === "" || !Number.isFinite(Number(raw)) || Number(raw) < 0 || Number(raw) > maximum) {
        throw new Error(`Enter a valid non-negative ${field}.`);
    }
    return Math.round((Number(raw) + Number.EPSILON) * 100) / 100;
}

function percentValue(value, field, fallback = 0) {
    const number = moneyValue(value, field, fallback, 100);
    if (number > 100) throw new Error(`${field} cannot exceed 100%.`);
    return number;
}

function normalizeProductPricing(value, shippingType = "standard") {
    if (!value || typeof value !== "object" || Array.isArray(value)) {
        throw new Error("Enter the product pricing details.");
    }

    const websiteInput = value.website && typeof value.website === "object" ? value.website : {};
    const marketplaceInput = value.marketplace && typeof value.marketplace === "object" ? value.marketplace : {};
    const websiteBaseRaw = websiteInput.sellingPriceBeforeGst;
    if (websiteBaseRaw === "" || websiteBaseRaw === undefined || websiteBaseRaw === null) {
        throw new Error("Website selling price before GST is required.");
    }

    if (value.gstPercent === "" || value.gstPercent === null || value.gstPercent === undefined) {
        throw new Error("GST percentage is required. Enter 0 if GST does not apply.");
    }
    if (value.productCost === "" || value.productCost === null || value.productCost === undefined) {
        throw new Error("Product purchase / production cost is required. Enter 0 if there is no purchase cost.");
    }

    const gstPercent = percentValue(value.gstPercent, "GST percentage");
    const websiteBase = moneyValue(websiteBaseRaw, "website selling price");
    const liveAquatic = shippingType === "live_aquatic";

    const website = {
        sellingPriceBeforeGst: websiteBase,
        shippingCharge: moneyValue(websiteInput.shippingCharge, "website customer shipping charge"),
        handlingFee: liveAquatic ? moneyValue(websiteInput.handlingFee, "website live handling fee") : 0,
        paymentFeePercent: percentValue(websiteInput.paymentFeePercent, "website payment fee percentage"),
        paymentFixedFee: moneyValue(websiteInput.paymentFixedFee, "website fixed payment fee"),
        actualShippingCost: moneyValue(websiteInput.actualShippingCost, "website actual shipping expense"),
        otherCosts: moneyValue(websiteInput.otherCosts, "website other selling costs")
    };

    const marketplaceBaseRaw = marketplaceInput.sellingPriceBeforeGst === "" ||
        marketplaceInput.sellingPriceBeforeGst === undefined ||
        marketplaceInput.sellingPriceBeforeGst === null
            ? websiteBase
            : marketplaceInput.sellingPriceBeforeGst;
    const marketplace = {
        sellingPriceBeforeGst: moneyValue(marketplaceBaseRaw, "marketplace selling price"),
        shippingCharge: moneyValue(marketplaceInput.shippingCharge, "marketplace customer shipping charge"),
        handlingFee: liveAquatic ? moneyValue(marketplaceInput.handlingFee, "marketplace live handling fee") : 0,
        commissionPercent: percentValue(marketplaceInput.commissionPercent, "marketplace commission percentage"),
        fixedFee: moneyValue(marketplaceInput.fixedFee, "marketplace fixed fee"),
        shippingDeduction: moneyValue(marketplaceInput.shippingDeduction, "marketplace shipping deduction"),
        collectionFeePercent: percentValue(marketplaceInput.collectionFeePercent, "marketplace collection fee percentage"),
        otherDeductions: moneyValue(marketplaceInput.otherDeductions, "marketplace other deductions"),
        taxWithheld: moneyValue(marketplaceInput.taxWithheld, "marketplace tax withheld")
    };

    return {
        price: Math.round((websiteBase * (1 + gstPercent / 100) + Number.EPSILON) * 100) / 100,
        pricing: {
            productCost: moneyValue(value.productCost, "product purchase cost"),
            packagingCost: moneyValue(value.packagingCost, "packaging cost"),
            gstPercent,
            website,
            marketplace
        }
    };
}


/* =========================================
   GET ALL ACTIVE PRODUCTS
   GET /api/v1/products
   Public
========================================= */

export const getProducts = async (req, res) => {
    try {
        const {
            search,
            category,
            subcategory,
            minPrice,
            maxPrice,
            availability,
            types,
            sort = "featured",
            page = 1,
            limit = 9
        } = req.query;

        const filter = {
            isActive: true
        };

        // Search
        if (search && search.trim()) {
            const escapedSearch = search
                .trim()
                .replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

            const searchRegex = new RegExp(escapedSearch, "i");

            filter.$or = [
                { name: searchRegex },
                { sku: searchRegex },
                { category: searchRegex },
                { subcategory: searchRegex },
                { description: searchRegex }
            ];
        }

        // A collection card and product-type checkbox are independent filters.
        // When both are selected, products must match both category branches.
        let categorySlugs = null;
        if (category && category !== "all") {
            const branchSlugs = await getProductCategoryBranchSlugs(category);
            categorySlugs = new Set(branchSlugs.length ? branchSlugs : [category.toLowerCase()]);
        }

        // Multiple product types are ORed together, then intersected with a
        // selected collection instead of replacing it.
        if (types) {
            const selectedTypes = types.split(",")
                .map(type => type.trim().toLowerCase())
                .filter(Boolean);
            if (selectedTypes.length) {
                const expandedTypes = await Promise.all(selectedTypes.map(getProductCategoryBranchSlugs));
                const typeSlugs = new Set(expandedTypes.flat());
                categorySlugs = categorySlugs
                    ? new Set([...categorySlugs].filter(slug => typeSlugs.has(slug)))
                    : typeSlugs;
            }
        }
        if (categorySlugs) filter.category = { $in: [...categorySlugs] };

        // Subcategory
        if (subcategory) {
            filter.subcategory = subcategory;
        }

        // Price filtering
        if (minPrice !== undefined || maxPrice !== undefined) {
            const minimum = Number(minPrice);
            const maximum = Number(maxPrice);

            if (
                (minPrice !== undefined &&
                    (!Number.isFinite(minimum) || minimum < 0)) ||
                (maxPrice !== undefined &&
                    (!Number.isFinite(maximum) || maximum < 0)) ||
                (minPrice !== undefined &&
                    maxPrice !== undefined &&
                    minimum > maximum)
            ) {
                return res.status(400).json({
                    success: false,
                    message: "Invalid price range."
                });
            }

            filter.price = {};

            if (minPrice !== undefined) {
                filter.price.$gte = minimum;
            }

            if (maxPrice !== undefined) {
                filter.price.$lte = maximum;
            }
        }

        // Stock availability
        if (availability === "in-stock") {
            filter.stock = { $gt: 0 };
        } else if (availability === "out-of-stock") {
            filter.stock = 0;
        } else if (availability === "low-stock") {
            filter.stock = { $gt: 0, $lte: 5 };
        } else if (availability && availability !== "all") {
            return res.status(400).json({
                success: false,
                message: "Invalid availability filter."
            });
        }

        // "featured" remains a backwards-compatible alias for automatic ranking.
        const sortOptions = {
            automatic: { createdAt: -1, _id: 1 },
            featured: { createdAt: -1, _id: 1 },
            newest: { createdAt: -1, _id: 1 },
            "price-low": { price: 1, _id: 1 },
            "price-high": { price: -1, _id: 1 },
            name: { name: 1, _id: 1 }
        };

        if (!Object.hasOwn(sortOptions, sort)) {
            return res.status(400).json({
                success: false,
                message: "Invalid sorting option."
            });
        }

        const currentPage = Number(page);
        const pageSize = Number(limit);
        if (
            !Number.isInteger(currentPage) ||
            !Number.isInteger(pageSize) ||
            currentPage < 1 ||
            pageSize < 1 ||
            pageSize > 50
        ) {
            return res.status(400).json({
                success: false,
                message: "Invalid pagination parameters."
            });
        }

        const totalProducts = await Product.countDocuments(filter);
        const skip = (currentPage - 1) * pageSize;
        const useAutomaticRanking = sort === "automatic" || sort === "featured";
        let products = [];
        let ranking = { mode: "manual", personalized: false, strategyVersion: 1 };

        if (useAutomaticRanking) {
            // Personalized ordering must never enter a shared CDN/browser cache.
            res.set("Cache-Control", "private, no-store");
            res.vary("Cookie");
            res.vary("X-MIZUMI-Visitor-Id");

            try {
                // Rank the whole filtered catalogue before slicing, or page ordering becomes inconsistent.
                const candidates = await Product.find(filter)
                    .select(PUBLIC_PRODUCT_PROJECTION)
                    .limit(10001)
                    .lean();

                if (totalProducts <= 10000 && candidates.length <= 10000) {
                    const result = await rankProductsAutomatically(candidates, {
                        customerId: req.customer?._id || null,
                        visitorId: req.get("X-MIZUMI-Visitor-Id"),
                        categoryFilter: category && category !== "all" ? category : ""
                    });
                    products = result.products.slice(skip, skip + pageSize);
                    ranking = {
                        mode: "automatic",
                        personalized: result.personalized,
                        strategyVersion: result.strategyVersion
                    };
                } else {
                    console.warn("Automatic ranking candidate limit reached; using newest-first fallback.");
                    products = await Product.find(filter)
                        .select(PUBLIC_PRODUCT_PROJECTION)
                        .sort({ createdAt: -1, _id: 1 })
                        .skip(skip)
                        .limit(pageSize)
                        .lean();
                    ranking = { mode: "automatic-fallback", personalized: false, strategyVersion: 1 };
                }
            } catch (rankingError) {
                // Catalogue browsing must remain available when optional ranking signals fail.
                console.error("Automatic product ranking unavailable; using newest-first fallback:", rankingError);
                products = await Product.find(filter)
                    .select(PUBLIC_PRODUCT_PROJECTION)
                    .sort({ createdAt: -1, _id: 1 })
                    .skip(skip)
                    .limit(pageSize)
                    .lean();
                ranking = { mode: "automatic-fallback", personalized: false, strategyVersion: 1 };
            }
        } else {
            products = await Product.find(filter)
                .select(PUBLIC_PRODUCT_PROJECTION)
                .sort(sortOptions[sort])
                .skip(skip)
                .limit(pageSize)
                .lean();
        }

        return res.status(200).json({
            success: true,
            count: products.length,
            totalProducts,
            currentPage,
            totalPages: Math.ceil(totalProducts / pageSize),
            pageSize,
            ranking,
            products: toPublicProducts(products)
        });

    } catch (error) {
        console.error("Get products error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to fetch products."
        });
    }
};



/* ADMIN PRODUCT CATALOGUE: includes active and archived records. */
export const getAdminProducts = async (req, res) => {
    try {
        const { search, category, status = "all", stock, sort = "newest", page = 1, limit = 50 } = req.query;
        const filter = {};
        if (status === "active") filter.isActive = true;
        else if (status === "archived") filter.isActive = false;
        else if (status !== "all") return res.status(400).json({ success: false, message: "Invalid product status filter." });
        if (category) filter.category = String(category).trim().toLowerCase();
        if (search && String(search).trim()) {
            const escaped = String(search).trim().split("").map(char => "\\^$.*+?()[]{}|".includes(char) ? "\\" + char : char).join("");
            const regex = new RegExp(escaped, "i");
            filter.$or = [{ name: regex }, { sku: regex }, { category: regex }, { description: regex }];
        }
        if (stock === "in-stock") filter.stock = { $gt: 5 };
        else if (stock === "low-stock") filter.stock = { $gt: 0, $lte: 5 };
        else if (stock === "out-of-stock") filter.stock = 0;
        else if (stock && stock !== "all") return res.status(400).json({ success: false, message: "Invalid stock filter." });
        const sortOptions = {
            newest: { createdAt: -1 }, oldest: { createdAt: 1 }, name: { name: 1 },
            "price-low": { price: 1 }, "price-high": { price: -1 }, stock: { stock: 1 }
        };
        if (!sortOptions[sort]) return res.status(400).json({ success: false, message: "Invalid sorting option." });
        const currentPage = Number(page);
        const pageSize = Number(limit);
        if (!Number.isInteger(currentPage) || !Number.isInteger(pageSize) || currentPage < 1 || pageSize < 1 || pageSize > 100) {
            return res.status(400).json({ success: false, message: "Invalid pagination parameters." });
        }
        const totalProducts = await Product.countDocuments(filter);
        const products = await Product.find(filter).sort(sortOptions[sort])
            .skip((currentPage - 1) * pageSize).limit(pageSize).lean();
        return res.status(200).json({
            success: true, count: products.length, totalProducts, currentPage,
            totalPages: Math.ceil(totalProducts / pageSize), pageSize, products
        });
    } catch (error) {
        console.error("Admin product catalogue error:", error);
        return res.status(500).json({ success: false, message: "Failed to fetch admin product catalogue." });
    }
};

/* Restore a soft-archived product to the active store catalogue. */
export const restoreProduct = async (req, res) => {
    try {
        const { id } = req.params;
        if (!mongoose.isValidObjectId(id)) return res.status(400).json({ success: false, message: "Invalid product ID." });
        const product = await Product.findOneAndUpdate(
            { _id: id, isActive: false },
            { $set: { isActive: true } },
            { new: true, runValidators: true }
        );
        if (!product) return res.status(404).json({ success: false, message: "Archived product not found." });
        return res.status(200).json({ success: true, message: "Product restored to the active store catalogue.", product });
    } catch (error) {
        console.error("Restore product error:", error);
        return res.status(500).json({ success: false, message: "Failed to restore product." });
    }
};

/* =========================================
   CREATE PRODUCT
   POST /api/v1/products
   Admin
========================================= */

export const createProduct = async (req, res) => {
    try {
        const {
            name,
            category,
            subcategory,
            price,
            oldPrice,
            stock,
            tag,
            description,
            image,
            size,
            care,
            specifications,
            shipping,
            pricing
        } = req.body;

        
        if (
            !name?.trim() ||
            !category ||
            price === undefined ||
            price === null ||
            price === ""
        ) {
            return res.status(400).json({
                success: false,
                message: "Product name, category and price are required."
            });
        }


        const categorySlug = String(category || "").trim().toLowerCase();
        if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(categorySlug)) {
            return res.status(400).json({ success: false, message: "Select a valid product category." });
        }
        const configuredCategory = await findActiveLeafProductCategory(categorySlug);
        if (!configuredCategory) {
            return res.status(400).json({ success: false, message: "Select an active final-level (leaf) product category." });
        }

        let normalizedSpecifications;
        try {
            normalizedSpecifications = await normalizeCategorySpecifications(
                categorySlug,
                specifications === undefined ? {} : specifications
            );
        } catch (specificationError) {
            return res.status(400).json({ success: false, message: specificationError.message });
        }

        const numericPrice = Number(price);
        const numericStock = stock === undefined ? 0 : Number(stock);

        if (
            !Number.isFinite(numericPrice) ||
            numericPrice < 0 ||
            !Number.isInteger(numericStock) ||
            numericStock < 0
        ) {
            return res.status(400).json({
                success: false,
                message: "Invalid price or stock value."
            });
        }

        let normalizedShipping;
        try {
            normalizedShipping = await normalizeProductShipping(shipping, categorySlug);
        } catch (shippingError) {
            return res.status(400).json({ success: false, message: shippingError.message });
        }

        let normalizedPricing = null;
        let finalPrice = numericPrice;
        if (pricing !== undefined) {
            try {
                normalizedPricing = normalizeProductPricing(pricing, normalizedShipping.shippingType);
                finalPrice = normalizedPricing.price;
            } catch (pricingError) {
                return res.status(400).json({ success: false, message: pricingError.message });
            }
        }

        const numericOldPrice = oldPrice === undefined || oldPrice === null || oldPrice === "" ? null : Number(oldPrice);
        if (numericOldPrice !== null && (!Number.isFinite(numericOldPrice) || numericOldPrice <= finalPrice)) {
            return res.status(400).json({ success: false, message: "MRP must be greater than the current selling price." });
        }

        const sku = await generateProductSku(name, categorySlug);


        const product = await Product.create({
            sku,
            name: name.trim(),
            category: categorySlug,
            subcategory: subcategory?.trim() || "",
            price: finalPrice,
            oldPrice: numericOldPrice,
            ...(normalizedPricing ? { pricing: normalizedPricing.pricing } : {}),
            stock: numericStock,
            tag: tag?.trim() || "",
            description: description?.trim() || "",
            image: image || "",
            size: typeof normalizedSpecifications.size === "string"
                ? normalizedSpecifications.size
                : (size || ""),
            care: typeof normalizedSpecifications.careLevel === "string"
                ? normalizedSpecifications.careLevel
                : (care || "Beginner"),
            specifications: normalizedSpecifications,
            shipping: normalizedShipping
        });


        return res.status(201).json({
            success: true,
            message: "Product created successfully.",
            product
        });

    } catch (error) {
        if (error.code === 11000) {
            return res.status(409).json({
                success: false,
                message: "A duplicate SKU was generated. Please try again."
            });
        }

        if (
            error.name === "ValidationError" ||
            error.name === "CastError"
        ) {
            return res.status(400).json({
                success: false,
                message: error.message
            });
        }

        console.error("Create product error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to create product."
        });
    }
};


/* =========================================
   GET SINGLE PRODUCT
   GET /api/v1/products/:id
   Public
========================================= */

export const getProductById = async (req, res) => {
    try {
        const { id } = req.params;

        if (!mongoose.isValidObjectId(id)) {
            return res.status(400).json({
                success: false,
                message: "Invalid product ID."
            });
        }

        const product = await Product.findOne({
            _id: id,
            isActive: true
        }).select(PUBLIC_PRODUCT_PROJECTION);

        if (!product) {
            return res.status(404).json({
                success: false,
                message: "Product not found."
            });
        }

        return res.status(200).json({
            success: true,
            product: toPublicProduct(product)
        });

    } catch (error) {
        console.error("Get product error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to fetch product."
        });
    }
};


/* =========================================
   UPDATE PRODUCT
   PUT /api/v1/products/:id
   Admin
========================================= */

export const updateProduct = async (req, res) => {
    try {
        const { id } = req.params;

        if (!mongoose.isValidObjectId(id)) {
            return res.status(400).json({
                success: false,
                message: "Invalid product ID."
            });
        }

        const allowedFields = [
            "sku",
            "name",
            "category",
            "subcategory",
            "price",
            "oldPrice",
            "pricing",
            "stock",
            "tag",
            "description",
            "image",
            "specifications",
            "size",
            "care",
            "shipping"
        ];

        const updates = {};

        for (const field of allowedFields) {
            if (req.body[field] !== undefined) {
                updates[field] = req.body[field];
            }
        }

        if (Object.keys(updates).length === 0) {
            return res.status(400).json({
                success: false,
                message: "No valid fields provided for update."
            });
        }

        const existingProduct = await Product.findById(id).select("category shipping pricing price oldPrice").lean();
        if (!existingProduct) return res.status(404).json({ success: false, message: "Product not found." });

        if ("category" in updates) {
            const requestedCategory = String(updates.category || "").trim().toLowerCase();
            if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(requestedCategory)) {
                return res.status(400).json({ success: false, message: "Select a valid product category." });
            }
            if (requestedCategory !== existingProduct.category) {
                const configuredCategory = await findActiveLeafProductCategory(requestedCategory);
                if (!configuredCategory) {
                    return res.status(400).json({ success: false, message: "Choose an active final-level (leaf) product category." });
                }
            }
            updates.category = requestedCategory;
        }

        if ("specifications" in updates) {
            try {
                updates.specifications = await normalizeCategorySpecifications(
                    updates.category || existingProduct.category,
                    updates.specifications
                );
            } catch (specificationError) {
                return res.status(400).json({ success: false, message: specificationError.message });
            }
        }

        if ("shipping" in updates) {
            try {
                const currentCategory = updates.category || (await Product.findById(id).select("category").lean())?.category || "";
                updates.shipping = await normalizeProductShipping(updates.shipping, currentCategory);
            } catch (shippingError) {
                return res.status(400).json({ success: false, message: shippingError.message });
            }
        }

        if ("pricing" in updates) {
            try {
                const effectiveShipping = updates.shipping || existingProduct.shipping || {};
                const normalizedPricing = normalizeProductPricing(
                    updates.pricing,
                    effectiveShipping.shippingType || "standard"
                );
                updates.pricing = normalizedPricing.pricing;
                updates.price = normalizedPricing.price;
            } catch (pricingError) {
                return res.status(400).json({ success: false, message: pricingError.message });
            }
        }

        // Validate price
        if ("price" in updates) {
            const price = Number(updates.price);

            if (
                updates.price === null ||
                updates.price === "" ||
                !Number.isFinite(price) ||
                price < 0
            ) {
                return res.status(400).json({
                    success: false,
                    message: "Price must be a valid non-negative number."
                });
            }

            updates.price = price;
        }

        if ("oldPrice" in updates) {
            if (updates.oldPrice === null || updates.oldPrice === "") {
                updates.oldPrice = null;
            } else {
                const oldPrice = Number(updates.oldPrice);
                const effectivePrice = Number(updates.price ?? existingProduct.price);
                if (!Number.isFinite(oldPrice) || oldPrice <= effectivePrice) {
                    return res.status(400).json({ success: false, message: "MRP must be greater than the current selling price." });
                }
                updates.oldPrice = oldPrice;
            }
        } else if ("price" in updates && existingProduct.oldPrice !== null &&
            existingProduct.oldPrice !== undefined && Number(existingProduct.oldPrice) <= Number(updates.price)) {
            return res.status(400).json({ success: false, message: "The existing MRP is no longer above the new selling price. Update or clear the MRP." });
        }

        // Validate stock
        if ("stock" in updates) {
            const stock = Number(updates.stock);

            if (
                updates.stock === null ||
                updates.stock === "" ||
                !Number.isInteger(stock) ||
                stock < 0
            ) {
                return res.status(400).json({
                    success: false,
                    message: "Stock must be a non-negative whole number."
                });
            }

            updates.stock = stock;
        }

        if ("name" in updates) {
            if (typeof updates.name !== "string" || !updates.name.trim()) {
                return res.status(400).json({
                    success: false,
                    message: "Product name cannot be empty."
                });
            }

            updates.name = updates.name.trim();
        }


        if ("description" in updates) {
            if (typeof updates.description !== "string") {
                return res.status(400).json({
                    success: false,
                    message: "Description must be text."
                });
            }
        
            updates.description = updates.description.trim();
        }
        

        const product = await Product.findOneAndUpdate(
            {
                _id: id,
                isActive: true
            },
            {
                $set: updates
            },
            {
                new: true,
                runValidators: true
            }
        );

        if (!product) {
            return res.status(404).json({
                success: false,
                message: "Product not found."
            });
        }

        return res.status(200).json({
            success: true,
            message: "Product updated successfully.",
            product
        });

    } catch (error) {
        if (error.code === 11000) {
            return res.status(409).json({
                success: false,
                message: "A product with this SKU already exists."
            });
        }

        if (
            error.name === "ValidationError" ||
            error.name === "CastError"
        ) {
            return res.status(400).json({
                success: false,
                message: "Invalid product data."
            });
        }

        console.error("Update product error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to update product."
        });
    }
};


/* =========================================
   SOFT DELETE PRODUCT
   DELETE /api/v1/products/:id
   Admin
========================================= */

export const deleteProduct = async (req, res) => {
    try {
        const { id } = req.params;

        if (!mongoose.isValidObjectId(id)) {
            return res.status(400).json({
                success: false,
                message: "Invalid product ID."
            });
        }

        const product = await Product.findOneAndUpdate(
            {
                _id: id,
                isActive: true
            },
            {
                $set: {
                    isActive: false
                }
            },
            {
                new: true
            }
        );

        if (!product) {
            return res.status(404).json({
                success: false,
                message: "Product not found or already deleted."
            });
        }

        return res.status(200).json({
            success: true,
            message: "Product successfully removed from the store.",
            product
        });

    } catch (error) {
        console.error("Delete product error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to delete product."
        });
    }
};


/* =========================================
   UPLOAD PRODUCT IMAGE
   POST /api/v1/products/:id/image
   Admin only

   Local persistent storage.
   Converts images to WEBP.
   Maximum dimensions: 1200 x 1200.
========================================= */

export const uploadProductImage = async (req, res) => {
    let savedFilePath = null;

    try {
        const { id } = req.params;

        if (!mongoose.isValidObjectId(id)) {
            return res.status(400).json({
                success: false,
                message: "Invalid product ID."
            });
        }

        if (!req.file) {
            return res.status(400).json({
                success: false,
                message: "Please select a product image."
            });
        }

        const product = await Product.findOne({
            _id: id,
            isActive: true
        });

        if (!product) {
            return res.status(404).json({
                success: false,
                message: "Product not found."
            });
        }

        // Verify the actual image content.
        await validateImageBuffer(req.file.buffer);

        // Generate a unique filename.
        const filename = `${randomUUID()}.webp`;

        savedFilePath = path.join(uploadDirectory, filename);

        // Resize and optimize without cropping.
        await sharp(req.file.buffer, {
            limitInputPixels: 40000000
        })
            .rotate()
            .resize({
                width: 1200,
                height: 1200,
                fit: "inside",
                withoutEnlargement: true
            })
            .webp({
                quality: 82,
                effort: 5
            })
            .toFile(savedFilePath);

        // Check final file size.
        const finalStats = await fs.stat(savedFilePath);

        if (finalStats.size > 5 * 1024 * 1024) {
            await fs.unlink(savedFilePath).catch(() => {});
            savedFilePath = null;

            return res.status(400).json({
                success: false,
                message: "Optimized image exceeds the 5 MB limit."
            });
        }

        // Build public image URL.
        const publicImageUrl =
            `${publicApiUrl}/uploads/products/${filename}`;

        const oldImage = product.image;

        // Save image URL to MongoDB.
        product.image = publicImageUrl;
        await product.save();

        // Delete previous local image after successful database save.
        if (oldImage) {
            try {
                const oldUrl = new URL(oldImage);
                const currentBase = new URL(publicApiUrl);

                if (
                    oldUrl.origin === currentBase.origin &&
                    oldUrl.pathname.startsWith("/uploads/products/")
                ) {
                    const oldFilename = path.basename(oldUrl.pathname);

                    if (
                        oldFilename !== filename &&
                        /^[a-f0-9-]+\.webp$/i.test(oldFilename)
                    ) {
                        const oldFilePath = path.resolve(
                            uploadDirectory,
                            oldFilename
                        );

                        const resolvedDirectory = path.resolve(uploadDirectory);

                        if (
                            oldFilePath.startsWith(
                                resolvedDirectory + path.sep
                            )
                        ) {
                            await fs.unlink(oldFilePath).catch(error => {
                                if (error.code !== "ENOENT") {
                                    console.warn(
                                        "Old image cleanup failed:",
                                        error.message
                                    );
                                }
                            });
                        }
                    }
                }
            } catch (cleanupError) {
                console.warn(
                    "Old product image cleanup skipped:",
                    cleanupError.message
                );
            }
        }

        return res.status(200).json({
            success: true,
            message: "Product image uploaded successfully.",
            image: product.image,
            product
        });

    } catch (error) {
        // Remove newly written file if the upload operation failed.
        if (savedFilePath) {
            await fs.unlink(savedFilePath).catch(() => {});
        }

        if (error instanceof ImageValidationError) {
            return res.status(400).json({ success: false, message: error.message });
        }

        console.error("Product image upload error:", error);
        return res.status(500).json({
            success: false,
            message: "Unable to upload product image."
        });
    }
};


/* =========================================
   UPLOAD PRODUCT GALLERY
   POST /api/v1/products/:id/gallery
   Admin only. Field name: images (max 8 total).
========================================= */

const removeLocalProductImage = async imageUrl => {
    if (!imageUrl) return;

    try {
        const parsedUrl = new URL(imageUrl);
        const baseUrl = new URL(publicApiUrl);

        if (
            parsedUrl.origin !== baseUrl.origin ||
            !parsedUrl.pathname.startsWith("/uploads/products/")
        ) return;

        const filename = path.basename(parsedUrl.pathname);
        if (!/^[a-f0-9-]+\.webp$/i.test(filename)) return;

        const targetPath = path.resolve(uploadDirectory, filename);
        const safeDirectory = path.resolve(uploadDirectory);
        if (!targetPath.startsWith(safeDirectory + path.sep)) return;

        await fs.unlink(targetPath).catch(error => {
            if (error.code !== "ENOENT") throw error;
        });
    } catch (error) {
        console.warn("Product gallery image cleanup skipped:", error.message);
    }
};

export const uploadProductGallery = async (req, res) => {
    const createdFiles = [];

    try {
        const { id } = req.params;
        if (!mongoose.isValidObjectId(id)) {
            return res.status(400).json({ success: false, message: "Invalid product ID." });
        }
        if (!req.files?.length) {
            return res.status(400).json({ success: false, message: "Select at least one gallery image." });
        }

        const product = await Product.findOne({ _id: id, isActive: true });
        if (!product) {
            return res.status(404).json({ success: false, message: "Product not found." });
        }

        if (product.gallery.length + req.files.length > 8) {
            return res.status(400).json({
                success: false,
                message: `You can add only ${8 - product.gallery.length} more image(s). Maximum gallery size is 8.`
            });
        }

        for (const file of req.files) {
            await validateImageBuffer(file.buffer);

            const filename = `${randomUUID()}.webp`;
            const destination = path.join(uploadDirectory, filename);

            await sharp(file.buffer, { limitInputPixels: 40000000 })
                .rotate()
                .resize({ width: 1200, height: 1200, fit: "inside", withoutEnlargement: true })
                .webp({ quality: 82, effort: 5 })
                .toFile(destination);

            const stats = await fs.stat(destination);
            if (stats.size > 5 * 1024 * 1024) {
                await fs.unlink(destination).catch(() => {});
                throw new Error("An optimized gallery image exceeds the 5 MB limit.");
            }

            const imageUrl = `${publicApiUrl}/uploads/products/${filename}`;
            createdFiles.push({ path: destination, url: imageUrl });
        }

        product.gallery.push(...createdFiles.map(file => file.url));
        await product.save();

        return res.status(201).json({
            success: true,
            message: `${createdFiles.length} gallery image(s) uploaded successfully.`,
            gallery: product.gallery,
            product
        });
    } catch (error) {
        await Promise.all(createdFiles.map(file => fs.unlink(file.path).catch(() => {})));
        console.error("Product gallery upload error:", error);
        return res.status(400).json({
            success: false,
            message: error.message || "Unable to upload gallery images."
        });
    }
};

/* =========================================
   DELETE PRODUCT GALLERY IMAGE
   DELETE /api/v1/products/:id/gallery/:index
   Admin only. Index is zero-based.
========================================= */

export const deleteProductGalleryImage = async (req, res) => {
    try {
        const { id, index } = req.params;
        if (!mongoose.isValidObjectId(id)) {
            return res.status(400).json({ success: false, message: "Invalid product ID." });
        }
        if (!/^\d+$/.test(index)) {
            return res.status(400).json({ success: false, message: "Invalid gallery image index." });
        }

        const product = await Product.findOne({ _id: id, isActive: true });
        if (!product) {
            return res.status(404).json({ success: false, message: "Product not found." });
        }

        const imageIndex = Number(index);
        if (imageIndex < 0 || imageIndex >= product.gallery.length) {
            return res.status(404).json({ success: false, message: "Gallery image not found." });
        }

        const [removedImage] = product.gallery.splice(imageIndex, 1);
        await product.save();
        await removeLocalProductImage(removedImage);

        return res.status(200).json({
            success: true,
            message: "Gallery image removed successfully.",
            gallery: product.gallery,
            product
        });
    } catch (error) {
        console.error("Delete gallery image error:", error);
        return res.status(500).json({ success: false, message: "Unable to remove gallery image." });
    }
};
