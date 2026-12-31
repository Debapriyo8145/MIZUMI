import crypto from "crypto";
import mongoose from "mongoose";
import Customer from "../models/Customer.js";
import Product from "../models/Product.js";
import {
    validateAquariumProfilePayload,
    validateAquariumShowcasePayload
} from "../utils/customerIdentityValidation.js";

const getActiveCustomer = customerId => Customer.findOne({
    _id: customerId,
    accountStatus: "active",
    emailVerified: true
}).select("+publicShareToken");

const serializeIdentity = customer => ({
    aquariumProfile: customer.aquariumProfile?.toObject?.() || {},
    aquariumShowcase: customer.aquariumShowcase || [],
    savedProductIds: (customer.savedProductIds || []).map(id => String(id)),
    shareToken: customer.aquariumProfile?.publicProfileEnabled
        ? customer.publicShareToken || null
        : null
});

export const getMyAquariumIdentity = async (req, res) => {
    try {
        const customer = await getActiveCustomer(req.customer._id);
        if (!customer) {
            return res.status(404).json({ success: false, message: "Customer account not found." });
        }
        return res.status(200).json({ success: true, ...serializeIdentity(customer) });
    } catch (error) {
        console.error("Get aquarium identity error:", error);
        return res.status(500).json({ success: false, message: "Unable to load your aquarium profile." });
    }
};

export const updateMyAquariumIdentity = async (req, res) => {
    try {
        const customer = await getActiveCustomer(req.customer._id);
        if (!customer) {
            return res.status(404).json({ success: false, message: "Customer account not found." });
        }

        const validation = validateAquariumProfilePayload(req.body, customer.aquariumProfile?.toObject?.() || {});
        if (!validation.valid) {
            return res.status(400).json({
                success: false,
                message: "Please review your aquarium profile details.",
                errors: validation.errors
            });
        }

        customer.aquariumProfile = validation.profile;
        if (validation.profile.publicProfileEnabled) {
            if (!customer.publicShareToken) {
                customer.publicShareToken = crypto.randomBytes(24).toString("hex");
            }
        } else {
            customer.publicShareToken = undefined;
        }

        await customer.save();
        return res.status(200).json({
            success: true,
            message: "Your aquarium profile has been updated.",
            ...serializeIdentity(customer)
        });
    } catch (error) {
        console.error("Update aquarium identity error:", error);
        return res.status(500).json({ success: false, message: "Unable to save your aquarium profile." });
    }
};

export const addAquariumShowcaseItem = async (req, res) => {
    try {
        const customer = await getActiveCustomer(req.customer._id);
        if (!customer) {
            return res.status(404).json({ success: false, message: "Customer account not found." });
        }
        if ((customer.aquariumShowcase || []).length >= 6) {
            return res.status(400).json({ success: false, message: "You can add up to six aquarium setups." });
        }

        const validation = validateAquariumShowcasePayload(req.body);
        if (!validation.valid) {
            return res.status(400).json({
                success: false,
                message: "Please review your aquarium showcase details.",
                errors: validation.errors
            });
        }

        customer.aquariumShowcase.push(validation.item);
        await customer.save();
        return res.status(201).json({
            success: true,
            message: "Aquarium setup added to your showcase.",
            aquariumShowcase: customer.aquariumShowcase
        });
    } catch (error) {
        console.error("Add aquarium showcase item error:", error);
        return res.status(500).json({ success: false, message: "Unable to add this aquarium setup." });
    }
};

export const deleteAquariumShowcaseItem = async (req, res) => {
    try {
        const { showcaseId } = req.params;
        if (!/^[a-f0-9]{24}$/i.test(String(showcaseId || ""))) {
            return res.status(400).json({ success: false, message: "Invalid showcase item." });
        }

        const customer = await getActiveCustomer(req.customer._id);
        if (!customer) {
            return res.status(404).json({ success: false, message: "Customer account not found." });
        }
        const item = customer.aquariumShowcase.id(showcaseId);
        if (!item) {
            return res.status(404).json({ success: false, message: "Aquarium setup not found." });
        }

        item.deleteOne();
        await customer.save();
        return res.status(200).json({
            success: true,
            message: "Aquarium setup removed from your showcase.",
            aquariumShowcase: customer.aquariumShowcase
        });
    } catch (error) {
        console.error("Delete aquarium showcase item error:", error);
        return res.status(500).json({ success: false, message: "Unable to remove this aquarium setup." });
    }
};

export const updateMySavedCollection = async (req, res) => {
    try {
        const productIds = req.body?.productIds;
        if (!Array.isArray(productIds) || productIds.length > 100) {
            return res.status(400).json({
                success: false,
                message: "Your saved collection must contain no more than 100 products."
            });
        }

        const normalizedIds = [...new Set(productIds.map(id => String(id || "").trim()))];
        if (normalizedIds.some(id => !/^[a-f0-9]{24}$/i.test(id))) {
            return res.status(400).json({ success: false, message: "One or more saved product IDs are invalid." });
        }

        const customer = await getActiveCustomer(req.customer._id);
        if (!customer) {
            return res.status(404).json({ success: false, message: "Customer account not found." });
        }

        const products = normalizedIds.length
            ? await Product.find({ _id: { $in: normalizedIds } }).select("_id").lean()
            : [];
        const validIds = new Set(products.map(product => String(product._id)));
        customer.savedProductIds = normalizedIds.filter(id => validIds.has(id));
        await customer.save();

        return res.status(200).json({
            success: true,
            savedProductIds: customer.savedProductIds.map(id => String(id)),
            removedUnavailableCount: normalizedIds.length - customer.savedProductIds.length
        });
    } catch (error) {
        console.error("Update saved aquarium collection error:", error);
        return res.status(500).json({ success: false, message: "Unable to sync your saved collection." });
    }
};

export const getPublicAquariumProfile = async (req, res) => {
    try {
        const token = String(req.params.token || "");
        if (!/^[a-f0-9]{48}$/i.test(token)) {
            return res.status(404).json({ success: false, message: "This shared aquarium profile is unavailable." });
        }

        const customer = await Customer.findOne({
            publicShareToken: token,
            "aquariumProfile.publicProfileEnabled": true,
            accountStatus: "active"
        }).select("aquariumProfile aquariumShowcase").lean();

        if (!customer) {
            return res.status(404).json({ success: false, message: "This shared aquarium profile is unavailable." });
        }

        const profile = customer.aquariumProfile || {};
        return res.status(200).json({
            success: true,
            profile: {
                displayName: profile.displayName || "Aquarium enthusiast",
                bio: profile.bio || "",
                experienceLevel: profile.experienceLevel || "",
                favoriteCategories: profile.favoriteCategories || [],
                aquariumStyles: profile.aquariumStyles || [],
                showcase: (customer.aquariumShowcase || []).map(item => ({
                    title: item.title,
                    setupType: item.setupType,
                    description: item.description || "",
                    imageUrl: item.imageUrl || ""
                }))
            }
        });
    } catch (error) {
        console.error("Get shared aquarium profile error:", error);
        return res.status(500).json({ success: false, message: "Unable to load this aquarium profile." });
    }
};
