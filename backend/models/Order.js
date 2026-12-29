
import mongoose from "mongoose";

/* -------------------- ORDER ITEM -------------------- */

const orderItemSchema = new mongoose.Schema({
    product: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Product",
        required: true
    },

    sku: {
        type: String,
        required: true,
        trim: true
    },

    name: {
        type: String,
        required: true,
        trim: true
    },

    image: {
        type: String,
        default: ""
    },

    price: {
        type: Number,
        required: true,
        min: 0
    },

    quantity: {
        type: Number,
        required: true,
        min: 1
    },

    subtotal: {
        type: Number,
        required: true,
        min: 0
    },

    // Captured from Product.pricing when the order is created.
    // Historical orders keep these values even if product costs change later.
    costSnapshot: {
        productCostPerUnit: { type: Number, default: null, min: 0 },
        packagingCostPerUnit: { type: Number, default: null, min: 0 },
        otherCostPerUnit: { type: Number, default: null, min: 0 },
        totalUnitCost: { type: Number, default: null, min: 0 },
        totalLineCost: { type: Number, default: null, min: 0 },
        capturedAt: { type: Date, default: null }
    },

    shippingType: {
        type: String,
        enum: ["standard", "fragile", "oversized", "live_aquatic", "manual_quote", "service"],
        default: "standard"
    },
    packageWeightKg: { type: Number, default: null, min: 0 },
    packageLengthCm: { type: Number, default: null, min: 0 },
    packageWidthCm: { type: Number, default: null, min: 0 },
    packageHeightCm: { type: Number, default: null, min: 0 },
    packagingProfileId: { type: String, default: "" },
    requiresAirOnly: { type: Boolean, default: false }
}, { _id: false });


/* -------------------- CUSTOMER DETAILS -------------------- */

const customerSchema = new mongoose.Schema({
    name: {
        type: String,
        required: true,
        trim: true
    },

    email: {
        type: String,
        trim: true,
        lowercase: true,
        default: ""
    },

    phone: {
        type: String,
        required: true,
        trim: true
    }
}, { _id: false });


/* -------------------- SHIPPING ADDRESS -------------------- */

const addressSchema = new mongoose.Schema({
    addressLine1: {
        type: String,
        required: true,
        trim: true
    },

    addressLine2: {
        type: String,
        trim: true,
        default: ""
    },

    city: {
        type: String,
        required: true,
        trim: true
    },

    state: {
        type: String,
        required: true,
        trim: true
    },

    postalCode: {
        type: String,
        required: true,
        trim: true
    },

    country: {
        type: String,
        default: "India",
        trim: true
    }
}, { _id: false });


const shippingPackageSchema = new mongoose.Schema({
    packageId: { type: String, required: true },
    profileId: { type: String, default: "" },
    profileName: { type: String, default: "" },
    carrierServiceId: { type: String, default: "" },
    carrierName: { type: String, default: "" },
    serviceName: { type: String, default: "" },
    packageType: { type: String, enum: ["standard", "live_aquatic"], default: "standard" },
    zoneCode: { type: String, default: "CONFIGURED" },
    deliveryMethod: { type: String, enum: ["local", "train", "air", "surface", "legacy", ""], default: "" },
    deliveryLabel: { type: String, default: "" },
    productNames: { type: [String], default: [] },
    lengthCm: { type: Number, default: 0, min: 0 },
    widthCm: { type: Number, default: 0, min: 0 },
    heightCm: { type: Number, default: 0, min: 0 },
    actualWeightKg: { type: Number, required: true, min: 0 },
    volumetricWeightKg: { type: Number, required: true, min: 0 },
    rawChargeableWeightKg: { type: Number, required: true, min: 0 },
    billableWeightKg: { type: Number, required: true, min: 0 },
    courierCharge: { type: Number, required: true, min: 0 },
    packagingMaterialCost: { type: Number, default: 0, min: 0 },
    terminalHandlingFee: { type: Number, default: 0, min: 0 },
    lastMileD2dFee: { type: Number, default: 0, min: 0 },
    remotePincodeSurcharge: { type: Number, default: 0, min: 0 },
    fuelSurcharge: { type: Number, default: 0, min: 0 },
    shippingFee: { type: Number, default: 0, min: 0 }
}, { _id: false });

/* -------------------- ORDER SCHEMA -------------------- */

const orderSchema = new mongoose.Schema({

    orderNumber: {
        type: String,
        unique: true,
        index: true
    },

    // Links an order to a registered customer account.
    // null means the order was placed as a guest.
    customerAccount: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Customer",
        default: null,
        index: true
    },

    customer: {
        type: customerSchema,
        required: true
    },

    shippingAddress: {
        type: addressSchema,
        required: true
    },

    items: {
        type: [orderItemSchema],
        required: true,
        validate: {
            validator: items => items.length > 0,
            message: "An order must contain at least one product."
        }
    },

    subtotal: {
        type: Number,
        required: true,
        min: 0
    },

    shippingFee: {
        type: Number,
        default: 0,
        min: 0
    },

    shippingStatus: {
        type: String,
        enum: ["pending", "quoted", "confirmed", "dispatched"],
        default: "pending"
    },

    shippingPackages: {
        type: [shippingPackageSchema],
        default: []
    },

    shippingLabel: {
        carrierName: { type: String, trim: true, default: "", maxlength: 80 },
        trackingNumber: { type: String, trim: true, uppercase: true, default: "", maxlength: 80 },
        generatedAt: { type: Date, default: null }
    },

    shippingDeliveryMethod: {
        type: String,
        enum: ["none", "local", "train", "air", "surface", "split", ""],
        default: ""
    },
    shippingDeliveryLabel: { type: String, default: "", maxlength: 160 },
    shippingBreakdown: {
        courierCost: { type: Number, default: 0, min: 0 },
        packagingMaterialCost: { type: Number, default: 0, min: 0 },
        terminalHandlingFee: { type: Number, default: 0, min: 0 },
        lastMileD2dFee: { type: Number, default: 0, min: 0 },
        remotePincodeSurcharge: { type: Number, default: 0, min: 0 },
        fuelSurcharge: { type: Number, default: 0, min: 0 },
        specialHandlingFee: { type: Number, default: 0, min: 0 },
        manualQuoteAmount: { type: Number, default: 0, min: 0 },
        manualQuoteNote: { type: String, default: "", maxlength: 300 },
        quotedAt: { type: Date, default: null }
    },

    discount: {
        type: Number,
        default: 0,
        min: 0
    },

    total: {
        type: Number,
        required: true,
        min: 0
    },

    paymentMethod: {
        type: String,
        enum: ["phonepe", "razorpay"],
        default: "razorpay"
    },

    paymentStatus: {
        type: String,
        enum: ["pending", "paid", "failed", "refunded"],
        default: "pending"
    },

    autoCancelledAt: { type: Date, default: null },
    autoCancellationReason: { type: String, trim: true, default: "" },
    refundStatus: {
        type: String,
        enum: ["not_required", "queued", "processing", "refunded", "failed", "requires_review"],
        default: "not_required",
        index: true
    },
    refundAmount: { type: Number, default: 0, min: 0 },
    cancellationEmailStatus: {
        type: String,
        enum: ["not_required", "pending", "sending", "sent", "failed"],
        default: "not_required"
    },
    cancellationEmailSentAt: { type: Date, default: null },
    cancellationEmailLastAttemptAt: { type: Date, default: null },

    orderStatus: {
        type: String,
        enum: [
            "pending",
            "confirmed",
            "processing",
            "shipped",
            "delivered",
            "cancelled"
        ],
        default: "pending"
    },

    policyAcceptance: {
        accepted: {
            type: Boolean,
            required: true,
            default: false
        },
        version: {
            type: String,
            required: true
        },
        acceptedAt: {
            type: Date,
            required: true
        }
    },

    customerNote: {
        type: String,
        trim: true,
        default: ""
    },

    statusHistory: [{
        status: {
            type: String,
            enum: [
                "pending",
                "confirmed",
                "processing",
                "shipped",
                "delivered",
                "cancelled"
            ]
        },

        note: {
            type: String,
            default: ""
        },

        changedAt: {
            type: Date,
            default: Date.now
        }
    }]

}, {
    timestamps: true
});


/* -------------------- GENERATE ORDER NUMBER -------------------- */

orderSchema.pre("validate", function () {

    if (!this.orderNumber) {
        const randomCode = Math.floor(
            1000 + Math.random() * 9000
        );

        this.orderNumber = `MIZ-${Date.now()}-${randomCode}`;
    }

});


/* -------------------- DATABASE INDEXES -------------------- */

orderSchema.index({ orderStatus: 1, createdAt: -1 });
// Supports product-level conversion aggregation over verified paid orders.
orderSchema.index({ paymentStatus: 1, "items.product": 1, createdAt: -1 });
orderSchema.index({ "customer.phone": 1 });
orderSchema.index({ "customer.email": 1 });
orderSchema.index({ customerAccount: 1, createdAt: -1 });


/* -------------------- EXPORT MODEL -------------------- */

const Order = mongoose.model("Order", orderSchema);

export default Order;
