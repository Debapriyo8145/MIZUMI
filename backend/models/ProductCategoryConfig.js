import mongoose from "mongoose";

const categoryFieldSchema = new mongoose.Schema({
    key: {
        type: String,
        required: true,
        trim: true,
        match: /^[a-z][A-Za-z0-9_]{0,39}$/
    },
    label: { type: String, required: true, trim: true, maxlength: 80 },
    type: {
        type: String,
        enum: ["text", "textarea", "number", "select", "checkbox", "date"],
        default: "text"
    },
    visible: { type: Boolean, default: true },
    required: { type: Boolean, default: false },
    placeholder: { type: String, default: "", trim: true, maxlength: 120 },
    helpText: { type: String, default: "", trim: true, maxlength: 240 },
    unit: { type: String, default: "", trim: true, maxlength: 24 },
    options: { type: [String], default: [] },
    minValue: { type: Number, default: null },
    maxValue: { type: Number, default: null },
    sortOrder: { type: Number, default: 0 }
}, { _id: false });

const categorySchema = new mongoose.Schema({
    slug: {
        type: String,
        required: true,
        trim: true,
        lowercase: true,
        match: /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
        maxlength: 60
    },
    parentSlug: { type: String, default: null, trim: true, lowercase: true, maxlength: 60, match: /^[a-z0-9]+(?:-[a-z0-9]+)*$/ },
    name: { type: String, required: true, trim: true, maxlength: 60 },
    description: { type: String, default: "", trim: true, maxlength: 240 },
    skuCode: {
        type: String,
        required: true,
        trim: true,
        uppercase: true,
        match: /^[A-Z0-9]{2,5}$/
    },
    icon: { type: String, default: "▦", trim: true, maxlength: 8 },
    isActive: { type: Boolean, default: true },
    sortOrder: { type: Number, default: 0 },
    fields: { type: [categoryFieldSchema], default: [] }
}, { _id: false });

const productCategoryConfigSchema = new mongoose.Schema({
    _id: { type: String, default: "product-category-config" },
    hierarchyVersion: { type: Number, default: 1 },
    categories: { type: [categorySchema], default: [] }
}, { timestamps: true, versionKey: false });

export default mongoose.models.ProductCategoryConfig ||
    mongoose.model("ProductCategoryConfig", productCategoryConfigSchema);
