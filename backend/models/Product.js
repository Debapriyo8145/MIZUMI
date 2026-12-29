
import mongoose from "mongoose";

const productSchema = new mongoose.Schema(
    {
        sku: {
            type: String,
            required: [true, "Product SKU is required"],
            unique: true,
            trim: true,
            uppercase: true
        },

        name: {
            type: String,
            required: [true, "Product name is required"],
            trim: true,
            maxlength: 120
        },

        category: {
            type: String,
            required: [true, "Product category is required"],
            maxlength: 60,
            match: /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
            lowercase: true,
            trim: true
        },

        subcategory: {
            type: String,
            trim: true,
            default: "",
            maxlength: 80
        },

        price: {
            type: Number,
            required: [true, "Product price is required"],
            min: 0
        },

        oldPrice: {
            type: Number,
            default: null,
            min: 0
        },

        // price remains the customer-facing website item price, inclusive of product GST.
        pricing: {
            productCost: { type: Number, min: 0, default: 0 },
            packagingCost: { type: Number, min: 0, default: 0 },
            gstPercent: { type: Number, min: 0, max: 100, default: 0 },
            website: {
                sellingPriceBeforeGst: { type: Number, min: 0, default: 0 },
                shippingCharge: { type: Number, min: 0, default: 0 },
                handlingFee: { type: Number, min: 0, default: 0 },
                paymentFeePercent: { type: Number, min: 0, max: 100, default: 0 },
                paymentFixedFee: { type: Number, min: 0, default: 0 },
                actualShippingCost: { type: Number, min: 0, default: 0 },
                otherCosts: { type: Number, min: 0, default: 0 }
            },
            marketplace: {
                sellingPriceBeforeGst: { type: Number, min: 0, default: 0 },
                shippingCharge: { type: Number, min: 0, default: 0 },
                handlingFee: { type: Number, min: 0, default: 0 },
                commissionPercent: { type: Number, min: 0, max: 100, default: 0 },
                fixedFee: { type: Number, min: 0, default: 0 },
                shippingDeduction: { type: Number, min: 0, default: 0 },
                collectionFeePercent: { type: Number, min: 0, max: 100, default: 0 },
                otherDeductions: { type: Number, min: 0, default: 0 },
                taxWithheld: { type: Number, min: 0, default: 0 }
            }
        },

        stock: {
            type: Number,
            default: 0,
            min: 0
        },

        tag: {
            type: String,
            trim: true,
            default: "",
            maxlength: 40
        },

        description: {
            type: String,
            trim: true,
            default: "",
            maxlength: 2000
        },

        image: {
            type: String,
            default: ""
        },

        gallery: {
            type: [{ type: String, trim: true }],
            default: [],
            validate: {
                validator: value => value.length <= 8,
                message: "A product can have up to 8 gallery images."
            }
        },

        // Shipping defaults for physical products. Live aquatic stock is measured per order.
        shipping: {
            shippingType: {
                type: String,
                enum: ["standard", "fragile", "oversized", "live_aquatic", "manual_quote", "service"],
                default: "standard"
            },
            packageWeightKg: { type: Number, default: null, min: 0 },
            packageLengthCm: { type: Number, default: null, min: 0 },
            packageWidthCm: { type: Number, default: null, min: 0 },
            packageHeightCm: { type: Number, default: null, min: 0 },
            packagingProfileId: { type: String, trim: true, default: "" },
            requiresAirOnly: { type: Boolean, default: false }
        },

        // Flexible category-specific specifications.
        specifications: {
            type: mongoose.Schema.Types.Mixed,
            default: () => ({})
        },

        size: {
            type: String,
            default: ""
        },

        care: {
            type: String,
            default: "Beginner"
        },

        isActive: {
            type: Boolean,
            default: true
        }
    },
    { timestamps: true }
);

const Product = mongoose.model("Product", productSchema);

export default Product;
