import mongoose from "mongoose";

const customerEventSchema = new mongoose.Schema({
    eventId: { type: String, required: true, unique: true, trim: true, maxlength: 36 },
    eventType: {
        type: String, required: true, index: true,
        enum: ["product_impression", "product_click", "product_view", "product_search", "wishlist_add", "cart_add",
            "specimen_impression", "specimen_click", "specimen_view", "specimen_search"]
    },
    visitorId: { type: String, required: true, trim: true, maxlength: 36 },
    sessionId: { type: String, required: true, trim: true, maxlength: 36 },
    customerId: { type: mongoose.Schema.Types.ObjectId, ref: "Customer", default: null },
    product: { type: mongoose.Schema.Types.ObjectId, ref: "Product", default: null },
    specimen: { type: mongoose.Schema.Types.ObjectId, ref: "FishSpecimen", default: null },
    category: { type: String, trim: true, maxlength: 120, default: "" },
    subcategory: { type: String, trim: true, maxlength: 120, default: "" },
    species: { type: String, trim: true, maxlength: 120, default: "" },
    itemPrice: { type: Number, min: 0, default: null },
    itemCareLevel: { type: String, trim: true, maxlength: 80, default: "" },
    itemGrade: { type: String, trim: true, maxlength: 80, default: "" },
    itemVariety: { type: String, trim: true, maxlength: 120, default: "" },
    itemTitle: { type: String, trim: true, maxlength: 160, default: "" },
    searchQuery: { type: String, trim: true, maxlength: 120, default: "" },
    sourcePage: { type: String, trim: true, maxlength: 160, default: "/" }
}, { timestamps: true, versionKey: false, strict: "throw" });

customerEventSchema.index({ visitorId: 1, createdAt: -1 });
customerEventSchema.index({ customerId: 1, createdAt: -1 });
customerEventSchema.index({ product: 1, eventType: 1, createdAt: -1 });
customerEventSchema.index({ specimen: 1, eventType: 1, createdAt: -1 });
// Raw events expire after 180 days; ranking aggregates will have separate retention.
customerEventSchema.index({ createdAt: 1 }, { expireAfterSeconds: 180 * 24 * 60 * 60 });

const CustomerEvent = mongoose.models.CustomerEvent || mongoose.model("CustomerEvent", customerEventSchema);
export default CustomerEvent;
