import mongoose from "mongoose";

const heroSchema = new mongoose.Schema(
    {
        _id: {
            type: String,
            default: "homepage-hero"
        },

        eyebrow: {
            type: String,
            trim: true,
            maxlength: 100,
            default: "A WORLD BENEATH THE SURFACE"
        },

        heading: {
            type: String,
            trim: true,
            maxlength: 180,
            default: "Bring Nature Into Your Living Space."
        },

        description: {
            type: String,
            trim: true,
            maxlength: 500,
            default: "Discover extraordinary freshwater fish, thoughtfully selected aquarium essentials and everything you need to create your own underwater world."
        },

        primaryButtonText: {
            type: String,
            trim: true,
            maxlength: 60,
            default: "Explore Our Collection"
        },

        primaryButtonUrl: {
            type: String,
            trim: true,
            maxlength: 300,
            default: "shop.html"
        },

        secondaryButtonText: {
            type: String,
            trim: true,
            maxlength: 60,
            default: "Our Services"
        },

        secondaryButtonUrl: {
            type: String,
            trim: true,
            maxlength: 300,
            default: "#services"
        },

        heroNote: {
            type: String,
            trim: true,
            maxlength: 150,
            default: "INSPIRED BY NATURE. CREATED FOR AQUATIC LIFE."
        },

        imageUrl: {
            type: String,
            default: ""
        },

        shopImageUrl: { type: String, default: "" },
        // Category-specific Shop intro images. Empty values inherit shopImageUrl.
        shopHeroImages: {
            type: Map,
            of: { type: String, trim: true, maxlength: 1000 },
            default: () => new Map()
        },
        shopCategoryImages: {
            all: { type: String, default: "" },
            fish: { type: String, default: "" },
            invertebrates: { type: String, default: "" },
            plants: { type: String, default: "" },
            equipment: { type: String, default: "" },
            food: { type: String, default: "" }
        },

        shopEyebrow: { type: String, trim: true, maxlength: 100, default: "THE MIZUMI COLLECTION" },
        shopHeading: { type: String, trim: true, maxlength: 180, default: "Find your underwater world." },
        shopDescription: { type: String, trim: true, maxlength: 500, default: "Thoughtfully selected freshwater life and essentials for aquariums that feel closer to nature." },
        shopNote: { type: String, trim: true, maxlength: 180, default: "Explore. Create. Keep aquatic life thriving." },
        shopCollectionEyebrow: { type: String, trim: true, maxlength: 100, default: "BROWSE BY COLLECTION" },
        shopCollectionHeading: { type: String, trim: true, maxlength: 120, default: "Explore the store" },
        shopCollectionHint: { type: String, trim: true, maxlength: 180, default: "Choose a collection to get started" },
        shopProductsEyebrow: { type: String, trim: true, maxlength: 100, default: "CURATED FOR AQUARISTS" },
        shopProductsHeading: { type: String, trim: true, maxlength: 120, default: "Shop all products" },
        shopProductsDescription: { type: String, trim: true, maxlength: 300, default: "Find the right additions for your aquatic environment." },
        shopCareEyebrow: { type: String, trim: true, maxlength: 100, default: "A LITTLE GUIDANCE GOES A LONG WAY" },
        shopCareHeading: { type: String, trim: true, maxlength: 180, default: "Healthy aquariums begin with thoughtful choices." },
        shopCareDescription: { type: String, trim: true, maxlength: 400, default: "Not sure which fish, plants or equipment are right for your setup? Talk to us before you buy." },
        shopCareButtonText: { type: String, trim: true, maxlength: 60, default: "Get expert guidance" },
        shopCareButtonUrl: { type: String, trim: true, maxlength: 300, default: "index.html#contact" },



        imagePositionX: {
            type: Number,
            min: 0,
            max: 100,
            default: 50
        },

        imagePositionY: {
            type: Number,
            min: 0,
            max: 100,
            default: 48
        },

        overlayOpacity: {
            type: Number,
            min: 0,
            max: 100,
            default: 65
        },

        isActive: {
            type: Boolean,
            default: true
        }
    },
    {
        timestamps: true,
        versionKey: false
    }
);

const Hero = mongoose.model("Hero", heroSchema);

export default Hero;
