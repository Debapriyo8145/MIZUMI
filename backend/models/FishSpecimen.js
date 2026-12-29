import mongoose from "mongoose";

const fishSpecimenSchema = new mongoose.Schema(
    {
        specimenId: {
            type: String,
            required: [true, "Specimen ID is required."],
            unique: true,
            trim: true,
            uppercase: true,
            maxlength: 32,
            match: /^[A-Z0-9-]+$/
        },
        species: {
            type: String,
            required: [true, "Species is required."],
            trim: true,
            maxlength: 120
        },
        variety: {
            type: String,
            trim: true,
            default: "",
            maxlength: 120
        },
        title: {
            type: String,
            required: [true, "Specimen title is required."],
            trim: true,
            maxlength: 160
        },
        imageSections: {
            hero: { type: String, trim: true, default: "" },
            gallery2: { type: String, trim: true, default: "" },
            gallery3: { type: String, trim: true, default: "" },
            gallery4: { type: String, trim: true, default: "" },
            storySpecies: { type: String, trim: true, default: "" },
            storyProfile: { type: String, trim: true, default: "" },
            storyCare: { type: String, trim: true, default: "" },
            extra: { type: String, trim: true, default: "" },
            gallery5: { type: String, trim: true, default: "" }
        },
        grade: {
            type: String,
            trim: true,
            default: "",
            maxlength: 80
        },
        sex: {
            type: String,
            enum: ["male", "female", "unknown", "not_applicable"],
            default: "unknown"
        },
        size: {
            value: { type: Number, min: 0, default: null },
            unit: { type: String, enum: ["cm", "inch"], default: "cm" },
            notes: { type: String, trim: true, default: "", maxlength: 200 }
        },
        price: {
            type: Number,
            required: [true, "Selling price is required."],
            min: 0
        },
        shipping: {
            shippingType: {
                type: String,
                enum: ["live_aquatic", "manual_quote"],
                default: "live_aquatic"
            },
            packageWeightKg: { type: Number, min: 0, default: null },
            requiresAirOnly: { type: Boolean, default: false }
        },
        acquisitionCost: {
            type: Number,
            min: 0,
            default: 0,
            select: false
        },
        description: {
            type: String,
            trim: true,
            default: "",
            maxlength: 3000
        },
        images: {
            type: [{ type: String, trim: true }],
            default: [],
            validate: {
                validator: value => value.length <= 9,
                message: "A specimen can have up to 9 images."
            }
        },
        videoUrl: {
            type: String,
            trim: true,
            default: "",
            maxlength: 1000
        },
        status: {
            type: String,
            enum: ["available", "reserved", "sold", "quarantined", "removed"],
            default: "available",
            index: true
        },
        isPublished: {
            type: Boolean,
            default: false,
            index: true
        },
        careNotes: {
            type: String,
            trim: true,
            default: "",
            maxlength: 2000
        },
        internalNotes: {
            type: String,
            trim: true,
            default: "",
            maxlength: 2000,
            select: false
        },
        soldAt: {
            type: Date,
            default: null
        }
    },
    { timestamps: true }
);

fishSpecimenSchema.index({ isPublished: 1, status: 1, createdAt: -1 });

const FishSpecimen = mongoose.model("FishSpecimen", fishSpecimenSchema);

export default FishSpecimen;
