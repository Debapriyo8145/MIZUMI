import crypto from "crypto";
import mongoose from "mongoose";
import Customer from "../models/Customer.js";
import Product from "../models/Product.js";
import CustomerHelpfulEndorsement from "../models/CustomerHelpfulEndorsement.js";
import {
    syncCustomerRecognition,
    getCustomerRecognitionPresentation,
    countVerifiedCustomerEndorsements
} from "../services/customerRecognitionService.js";
import { serializeCustomerBadges } from "../utils/customerRecognitionRules.js";
import { buildCustomerOnboarding } from "../utils/customerOnboarding.js";
import {
    validateAquariumProfilePayload,
    validateAquariumShowcasePayload
} from "../utils/customerIdentityValidation.js";

const getActiveCustomer = customerId => Customer.findOne({
    _id: customerId,
    accountStatus: "active",
    emailVerified: true
}).select("+publicShareToken");

const serializeIdentity = (customer, recognition) => ({
    aquariumProfile: customer.aquariumProfile?.toObject?.() || {},
    aquariumShowcase: customer.aquariumShowcase || [],
    savedProductIds: (customer.savedProductIds || []).map(id => String(id)),
    recognition: getCustomerRecognitionPresentation(recognition),
    onboarding: buildCustomerOnboarding(customer, recognition),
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
        const recognition = await syncCustomerRecognition(customer._id);
        return res.status(200).json({ success: true, ...serializeIdentity(customer, recognition) });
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
        const recognition = await syncCustomerRecognition(customer._id);
        return res.status(200).json({
            success: true,
            message: "Your aquarium profile has been updated.",
            ...serializeIdentity(customer, recognition)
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
        const recognition = await syncCustomerRecognition(customer._id);
        return res.status(201).json({
            success: true,
            message: "Aquarium setup added to your showcase. It will count toward verified recognition after review.",
            aquariumShowcase: customer.aquariumShowcase,
            recognition: recognition || getCustomerRecognitionPresentation(null),
            onboarding: buildCustomerOnboarding(customer, recognition)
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
        const recognition = await syncCustomerRecognition(customer._id);
        return res.status(200).json({
            success: true,
            message: "Aquarium setup removed from your showcase.",
            aquariumShowcase: customer.aquariumShowcase,
            recognition: recognition || getCustomerRecognitionPresentation(null),
            onboarding: buildCustomerOnboarding(customer, recognition)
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
            removedUnavailableCount: normalizedIds.length - customer.savedProductIds.length,
            onboarding: buildCustomerOnboarding(customer)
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
            accountStatus: "active",
            emailVerified: true
        }).select("_id aquariumProfile aquariumShowcase recognitionBadges").lean();

        if (!customer) {
            return res.status(404).json({ success: false, message: "This shared aquarium profile is unavailable." });
        }

        const profile = customer.aquariumProfile || {};
        const hasVerifiedShowcase = (customer.aquariumShowcase || []).some(item =>
            item.verificationStatus === "approved" && Boolean(item.verifiedAt)
        );
        const helpfulEndorsements = await countVerifiedCustomerEndorsements(customer._id);
        const viewerHasEndorsed = req.customer
            ? Boolean(await CustomerHelpfulEndorsement.exists({
                endorserCustomer: req.customer._id,
                recipientCustomer: customer._id
            }))
            : false;
        return res.status(200).json({
            success: true,
            profile: {
                displayName: profile.displayName || "Aquarium enthusiast",
                bio: profile.bio || "",
                experienceLevel: profile.experienceLevel || "",
                favoriteCategories: profile.favoriteCategories || [],
                aquariumStyles: profile.aquariumStyles || [],
                badges: serializeCustomerBadges(customer.recognitionBadges || []),
                helpfulEndorsements,
                hasVerifiedShowcase,
                viewerSignedIn: Boolean(req.customer),
                viewerIsOwner: Boolean(req.customer && String(req.customer._id) === String(customer._id)),
                viewerCanEndorse: Boolean(hasVerifiedShowcase && req.customer && String(req.customer._id) !== String(customer._id)),
                viewerHasEndorsed,
                showcase: (customer.aquariumShowcase || [])
                    .filter(item => item.verificationStatus === "approved" && item.verifiedAt)
                    .map(item => ({
                        title: item.title,
                        setupType: item.setupType,
                        description: item.description || "",
                        imageUrl: item.imageUrl || "",
                        verifiedAt: item.verifiedAt
                    }))
            }
        });
    } catch (error) {
        console.error("Get shared aquarium profile error:", error);
        return res.status(500).json({ success: false, message: "Unable to load this aquarium profile." });
    }
};


/* -------------------- VERIFIED COMMUNITY RECOGNITION -------------------- */

export const endorsePublicAquariumProfile = async (req, res) => {
    try {
        const token = String(req.params.token || "");
        if (!/^[a-f0-9]{48}$/i.test(token)) {
            return res.status(404).json({ success: false, message: "This aquarium profile is unavailable." });
        }

        const recipient = await Customer.findOne({
            publicShareToken: token,
            "aquariumProfile.publicProfileEnabled": true,
            accountStatus: "active",
            emailVerified: true,
            aquariumShowcase: {
                $elemMatch: { verificationStatus: "approved", verifiedAt: { $ne: null } }
            }
        }).select("_id");

        if (!recipient) {
            return res.status(404).json({ success: false, message: "This aquarium profile is unavailable." });
        }
        if (String(recipient._id) === String(req.customer._id)) {
            return res.status(400).json({ success: false, message: "You cannot endorse your own aquarium profile." });
        }

        let created = false;
        try {
            await CustomerHelpfulEndorsement.create({
                endorserCustomer: req.customer._id,
                recipientCustomer: recipient._id
            });
            created = true;
        } catch (error) {
            if (error.code !== 11000) throw error;
        }

        const recognition = await syncCustomerRecognition(recipient._id);
        const helpfulEndorsements = await countVerifiedCustomerEndorsements(recipient._id);
        return res.status(200).json({
            success: true,
            endorsed: true,
            alreadyEndorsed: !created,
            helpfulEndorsements,
            badges: recognition?.badges || []
        });
    } catch (error) {
        console.error("Endorse aquarium profile error:", error);
        return res.status(500).json({ success: false, message: "Unable to record this helpful endorsement." });
    }
};

export const removeAquariumProfileEndorsement = async (req, res) => {
    try {
        const token = String(req.params.token || "");
        if (!/^[a-f0-9]{48}$/i.test(token)) {
            return res.status(404).json({ success: false, message: "This aquarium profile is unavailable." });
        }
        const recipient = await Customer.findOne({
            publicShareToken: token,
            "aquariumProfile.publicProfileEnabled": true,
            accountStatus: "active",
            emailVerified: true
        }).select("_id");
        if (!recipient) {
            return res.status(404).json({ success: false, message: "This aquarium profile is unavailable." });
        }

        await CustomerHelpfulEndorsement.deleteOne({
            endorserCustomer: req.customer._id,
            recipientCustomer: recipient._id
        });
        const recognition = await syncCustomerRecognition(recipient._id);
        const helpfulEndorsements = await CustomerHelpfulEndorsement.countDocuments({
            recipientCustomer: recipient._id
        });
        return res.status(200).json({
            success: true,
            endorsed: false,
            helpfulEndorsements,
            badges: recognition?.badges || []
        });
    } catch (error) {
        console.error("Remove aquarium profile endorsement error:", error);
        return res.status(500).json({ success: false, message: "Unable to remove this helpful endorsement." });
    }
};

export const getAquariumShowcaseModerationQueue = async (req, res) => {
    try {
        const status = String(req.query.status || "pending");
        if (!["pending", "approved", "rejected"].includes(status)) {
            return res.status(400).json({ success: false, message: "Invalid showcase review status." });
        }

        const showcaseMatch = status === "pending"
            ? { $elemMatch: { $or: [{ verificationStatus: "pending" }, { verificationStatus: { $exists: false } }] } }
            : { $elemMatch: { verificationStatus: status } };
        const customers = await Customer.find({
            aquariumShowcase: showcaseMatch
        }).select("name email aquariumShowcase").sort({ updatedAt: -1 }).limit(100).lean();

        const items = customers.flatMap(customer =>
            (customer.aquariumShowcase || [])
                .filter(item => status === "pending"
                    ? (!item.verificationStatus || item.verificationStatus === "pending")
                    : item.verificationStatus === status)
                .map(item => ({
                    customerId: String(customer._id),
                    customerName: customer.name,
                    customerEmail: customer.email,
                    showcaseId: String(item._id),
                    title: item.title,
                    setupType: item.setupType,
                    description: item.description || "",
                    imageUrl: item.imageUrl || "",
                    submittedAt: item.createdAt,
                    verificationStatus: item.verificationStatus || "pending",
                    moderationNote: item.moderationNote || ""
                }))
        );

        return res.status(200).json({ success: true, status, items });
    } catch (error) {
        console.error("Aquarium showcase moderation queue error:", error);
        return res.status(500).json({ success: false, message: "Unable to load aquarium contributions for review." });
    }
};

export const reviewAquariumShowcaseItem = async (req, res) => {
    try {
        const { customerId, showcaseId } = req.params;
        if (!mongoose.isValidObjectId(customerId) || !mongoose.isValidObjectId(showcaseId)) {
            return res.status(400).json({ success: false, message: "Invalid customer or aquarium setup." });
        }

        const decision = String(req.body?.decision || "");
        const note = typeof req.body?.note === "string" ? req.body.note.trim() : "";
        if (!["approved", "rejected"].includes(decision) || note.length > 300 ||
            (decision === "rejected" && note.length < 5)) {
            return res.status(400).json({
                success: false,
                message: decision === "rejected"
                    ? "Add a short review note before rejecting this setup."
                    : "Choose approve or reject and keep the note within 300 characters."
            });
        }

        const customer = await Customer.findById(customerId);
        if (!customer) return res.status(404).json({ success: false, message: "Customer not found." });
        const item = customer.aquariumShowcase.id(showcaseId);
        if (!item) return res.status(404).json({ success: false, message: "Aquarium setup not found." });
        if (item.verificationStatus && item.verificationStatus !== "pending") {
            return res.status(409).json({ success: false, message: "This aquarium setup has already been reviewed." });
        }
        if (decision === "approved" && !item.imageUrl) {
            return res.status(409).json({
                success: false,
                message: "A setup photo is required before this contribution can be approved for recognition."
            });
        }

        item.verificationStatus = decision;
        item.verifiedAt = decision === "approved" ? new Date() : null;
        item.verifiedBy = decision === "approved" ? req.admin._id : null;
        item.moderationNote = note;
        await customer.save();

        const recognition = await syncCustomerRecognition(customer._id);
        return res.status(200).json({
            success: true,
            message: decision === "approved" ? "Aquarium setup approved." : "Aquarium setup rejected.",
            item: {
                _id: String(item._id),
                verificationStatus: item.verificationStatus,
                verifiedAt: item.verifiedAt,
                moderationNote: item.moderationNote
            },
            recognition: recognition || getCustomerRecognitionPresentation(null)
        });
    } catch (error) {
        console.error("Review aquarium showcase item error:", error);
        return res.status(500).json({ success: false, message: "Unable to review this aquarium setup." });
    }
};
