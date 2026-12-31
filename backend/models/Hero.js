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
            default: "FRESHWATER AQUATICS, THOUGHTFULLY CHOSEN"
        },

        heading: {
            type: String,
            trim: true,
            maxlength: 180,
            default: "Create an Aquarium You'll Love Caring For."
        },

        description: {
            type: String,
            trim: true,
            maxlength: 500,
            default: "Explore freshwater fish, aquatic plants and aquarium essentials, with clear product details to help you choose what suits your setup."
        },

        primaryButtonText: {
            type: String,
            trim: true,
            maxlength: 60,
            default: "Find Your Aquarium Essentials"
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
            default: "Explore Our Services"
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
            default: "INSPIRED BY NATURE. THOUGHTFULLY CHOSEN FOR YOUR AQUARIUM."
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
        shopHeading: { type: String, trim: true, maxlength: 180, default: "Find the right pieces for your aquarium." },
        shopDescription: { type: String, trim: true, maxlength: 500, default: "Browse freshwater fish, aquatic plants and aquarium essentials. Check current stock and product details before choosing." },
        shopNote: { type: String, trim: true, maxlength: 180, default: "Explore with care. Build with confidence." },
        shopCollectionEyebrow: { type: String, trim: true, maxlength: 100, default: "BROWSE BY COLLECTION" },
        shopCollectionHeading: { type: String, trim: true, maxlength: 120, default: "Choose what your aquarium needs" },
        shopCollectionHint: { type: String, trim: true, maxlength: 180, default: "Browse by category to find the right fit" },
        shopProductsEyebrow: { type: String, trim: true, maxlength: 100, default: "CURRENTLY AVAILABLE" },
        shopProductsHeading: { type: String, trim: true, maxlength: 120, default: "Explore the collection" },
        shopProductsDescription: { type: String, trim: true, maxlength: 300, default: "Compare current products, stock and care details before adding to your setup." },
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
