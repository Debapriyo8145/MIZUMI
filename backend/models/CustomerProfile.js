import mongoose from "mongoose";

const interestSchema = new mongoose.Schema({
    key: { type: String, required: true, trim: true, maxlength: 120 },
    score: { type: Number, min: 0, default: 0 },
    sharePercent: { type: Number, min: 0, max: 100, default: 0 },
    interactions: { type: Number, min: 0, default: 0 },
    lastSeenAt: { type: Date, default: null }
}, { _id: false });

const tierAffinitySchema = new mongoose.Schema({
    score: { type: Number, min: 0, max: 100, default: 0 },
    sharePercent: { type: Number, min: 0, max: 100, default: 0 },
    interactions: { type: Number, min: 0, default: 0 }
}, { _id: false });

const customerProfileSchema = new mongoose.Schema({
    customerId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Customer",
        required: true,
        unique: true,
        index: true
    },
    // Only browser IDs explicitly linked while this customer is authenticated.
    // A single visitor ID may belong to one customer profile only.
    visitorIds: {
        type: [{ type: String, trim: true, maxlength: 36 }],
        default: [],
        validate: {
            validator: value => value.length <= 100,
            message: "A customer profile can link up to 100 browser identities."
        }
    },
    categoryInterests: { type: [interestSchema], default: [] },
    subcategoryInterests: { type: [interestSchema], default: [] },
    speciesInterests: { type: [interestSchema], default: [] },
    searchTerms: { type: [interestSchema], default: [] },
    priceTierAffinity: {
        budget: { type: tierAffinitySchema, default: () => ({}) },
        standard: { type: tierAffinitySchema, default: () => ({}) },
        premium: { type: tierAffinitySchema, default: () => ({}) }
    },
    // Independent behavioural affinities; customers are never locked to one tier.
    tierAffinity: {
        tier1: { type: tierAffinitySchema, default: () => ({}) },
        tier2: { type: tierAffinitySchema, default: () => ({}) },
        tier3: { type: tierAffinitySchema, default: () => ({}) }
    },
    intelligence: {
        eventsAnalyzed: { type: Number, min: 0, default: 0 },
        lookbackDays: { type: Number, min: 1, default: 180 },
        recencyHalfLifeDays: { type: Number, min: 1, default: 30 },
        firstActivityAt: { type: Date, default: null },
        lastActivityAt: { type: Date, default: null },
        lastCalculatedAt: { type: Date, default: null },
        purchaseSignalsAvailable: { type: Boolean, default: false }
    }
}, { timestamps: true, versionKey: false });

customerProfileSchema.index({ visitorIds: 1 });
customerProfileSchema.index({ updatedAt: -1 });

const CustomerProfile = mongoose.models.CustomerProfile ||
    mongoose.model("CustomerProfile", customerProfileSchema);

export default CustomerProfile;
