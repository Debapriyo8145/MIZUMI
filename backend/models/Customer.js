
import mongoose from "mongoose";

/* -------------------- CUSTOMER ADDRESS -------------------- */

const addressSchema = new mongoose.Schema(
    {
        label: {
            type: String,
            enum: ["Home", "Work", "Other"],
            default: "Home",
            trim: true
        },

        addressLine1: {
            type: String,
            required: true,
            trim: true,
            maxlength: 150
        },

        addressLine2: {
            type: String,
            trim: true,
            default: "",
            maxlength: 150
        },

        city: {
            type: String,
            required: true,
            trim: true,
            maxlength: 80
        },

        state: {
            type: String,
            required: true,
            trim: true,
            maxlength: 80
        },

        postalCode: {
            type: String,
            required: true,
            trim: true,
            maxlength: 12
        },

        country: {
            type: String,
            default: "India",
            trim: true
        },

        isDefault: {
            type: Boolean,
            default: false
        }
    },
    { timestamps: true }
);


/* -------------------- CUSTOMER AQUARIUM IDENTITY -------------------- */

const aquariumProfileSchema = new mongoose.Schema({
    displayName: { type: String, trim: true, maxlength: 60, default: "" },
    bio: { type: String, trim: true, maxlength: 250, default: "" },
    experienceLevel: {
        type: String,
        enum: ["", "beginner", "intermediate", "experienced", "advanced"],
        default: ""
    },
    favoriteCategories: {
        type: [String],
        enum: ["fish", "plants", "invertebrates", "equipment", "food"],
        default: []
    },
    aquariumStyles: {
        type: [String],
        enum: ["planted", "community", "goldfish", "nano", "aquascape", "shrimp", "biotope", "other"],
        default: []
    },
    publicProfileEnabled: { type: Boolean, default: false }
}, { _id: false });

const aquariumShowcaseSchema = new mongoose.Schema({
    title: { type: String, required: true, trim: true, minlength: 2, maxlength: 70 },
    setupType: {
        type: String,
        required: true,
        enum: ["planted", "community", "goldfish", "nano", "aquascape", "shrimp", "biotope", "other"]
    },
    description: { type: String, trim: true, maxlength: 280, default: "" },
    imageUrl: { type: String, trim: true, maxlength: 800, default: "" },
    verificationStatus: {
        type: String,
        enum: ["pending", "approved", "rejected"],
        default: "pending",
        index: true
    },
    verifiedAt: { type: Date, default: null },
    verifiedBy: { type: mongoose.Schema.Types.ObjectId, ref: "Admin", default: null },
    moderationNote: { type: String, trim: true, maxlength: 300, default: "" }
}, { timestamps: true });

const recognitionBadgeSchema = new mongoose.Schema({
    key: {
        type: String,
        enum: [
            "early_supporter",
            "first_purchase",
            "aquarium_enthusiast",
            "verified_aquarium_contributor",
            "helpful_community_member"
        ],
        required: true
    },
    awardedAt: { type: Date, required: true, default: Date.now }
}, { _id: false });

/* -------------------- CUSTOMER SCHEMA -------------------- */

const customerSchema = new mongoose.Schema(
    {
        name: {
            type: String,
            required: [true, "Customer name is required"],
            trim: true,
            maxlength: 100
        },

        email: {
            type: String,
            required: [true, "Email address is required"],
            unique: true,
            lowercase: true,
            trim: true,
            maxlength: 254
        },

        phone: {
            type: String,
            required: [true, "Mobile number is required"],
            trim: true,
            maxlength: 20
        },

        password: {
            type: String,
            required: [true, "Password is required"],
            minlength: 8,
            select: false
        },

        addresses: {
            type: [addressSchema],
            default: [],
            validate: {
                validator: addresses => addresses.length <= 2,
                message: "A maximum of two delivery addresses is allowed."
            }
        },

        aquariumProfile: {
            type: aquariumProfileSchema,
            default: () => ({})
        },

        aquariumShowcase: {
            type: [aquariumShowcaseSchema],
            default: [],
            validate: {
                validator: items => items.length <= 6,
                message: "You can add up to six aquarium showcase items."
            }
        },

        savedProductIds: {
            type: [{
                type: mongoose.Schema.Types.ObjectId,
                ref: "Product"
            }],
            default: [],
            validate: {
                validator: ids => ids.length <= 100 && new Set(ids.map(id => String(id))).size === ids.length,
                message: "A saved collection can contain up to 100 unique products."
            }
        },

        recognitionBadges: {
            type: [recognitionBadgeSchema],
            default: []
        },

        // Set once when the customer first qualifies for the limited early-supporter cohort.
        earlySupporterEvaluatedAt: {
            type: Date,
            default: null,
            select: false
        },
        earlySupporterSequence: {
            type: Number,
            min: 1,
            default: null,
            select: false
        },

        publicShareToken: {
            type: String,
            select: false
        },

        accountStatus: {
            type: String,
            enum: ["active", "suspended"],
            default: "active"
        },

        authVersion: {
            type: Number,
            default: 0,
            select: false
        },

        emailVerified: {
            type: Boolean,
            default: false
        },

        emailVerificationTokenHash: {
            type: String,
            select: false
        },

        emailVerificationExpiresAt: {
            type: Date,
            select: false
        },

        passwordResetTokenHash: {
            type: String,
            select: false
        },

        passwordResetExpiresAt: {
            type: Date,
            select: false
        },

        passwordResetLastSentAt: {
            type: Date,
            select: false
        },

        emailVerificationLastSentAt: {
            type: Date,
            select: false
        },

        emailDeliveryStatus: {
            type: String,
            enum: ["not_sent", "sending", "accepted", "failed"],
            default: "not_sent",
            select: false
        },

        emailDeliveryMessageId: {
            type: String,
            select: false
        },

        emailDeliveryAcceptedAt: {
            type: Date,
            select: false
        },

        emailDeliveryError: {
            type: String,
            maxlength: 300,
            select: false
        }
    },
    {
        timestamps: true,
        toJSON: {
            transform: (doc, ret) => {
                delete ret.password;
                delete ret.publicShareToken;
                delete ret.__v;
                return ret;
            }
        },
        toObject: {
            transform: (doc, ret) => {
                delete ret.password;
                delete ret.publicShareToken;
                delete ret.__v;
                return ret;
            }
        }
    }
);


/* -------------------- DATABASE INDEXES -------------------- */

customerSchema.index({ createdAt: -1 });
customerSchema.index({ name: 1 });
customerSchema.index({ publicShareToken: 1 }, { unique: true, sparse: true });


/* -------------------- EXPORT MODEL -------------------- */

const Customer = mongoose.model("Customer", customerSchema);

export default Customer;
