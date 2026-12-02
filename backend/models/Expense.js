import mongoose from "mongoose";

const expenseSchema = new mongoose.Schema({
    expenseNumber: {
        type: String,
        unique: true,
        index: true
    },
    category: {
        type: String,
        required: true,
        trim: true,
        lowercase: true,
        maxlength: 60
    },
    description: {
        type: String,
        required: true,
        trim: true,
        maxlength: 300
    },
    amount: {
        type: Number,
        required: true,
        min: 0.01
    },
    paidAmount: {
        type: Number,
        default: 0,
        min: 0
    },
    currency: {
        type: String,
        default: "INR",
        enum: ["INR"]
    },
    incurredDate: {
        type: Date,
        required: true,
        index: true
    },
    paidDate: {
        type: Date,
        default: null,
        index: true
    },
    paymentStatus: {
        type: String,
        enum: ["paid", "unpaid", "partially_paid"],
        default: "paid",
        index: true
    },
    paymentMethod: {
        type: String,
        enum: ["cash", "upi", "bank_transfer", "card", "other", ""],
        default: ""
    },
    vendor: {
        type: String,
        trim: true,
        maxlength: 120,
        default: ""
    },
    reference: {
        type: String,
        trim: true,
        maxlength: 120,
        default: ""
    },
    notes: {
        type: String,
        trim: true,
        maxlength: 1000,
        default: ""
    },
    source: {
        type: String,
        enum: ["manual", "csv_import"],
        default: "manual",
        index: true
    },
    importBatchId: {
        type: String,
        default: "",
        index: true
    },
    dedupeKey: {
        type: String,
        default: undefined
    },
    createdBy: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Admin",
        default: null
    }
}, { timestamps: true });

expenseSchema.pre("validate", function () {
    if (!this.expenseNumber) {
        this.expenseNumber = `EXP-${Date.now()}-${Math.floor(1000 + Math.random() * 9000)}`;
    }
});

expenseSchema.index({ dedupeKey: 1 }, {
    unique: true,
    partialFilterExpression: { dedupeKey: { $type: "string" } }
});
expenseSchema.index({ incurredDate: -1, category: 1 });
expenseSchema.index({ paymentStatus: 1, paidDate: -1 });

const Expense = mongoose.model("Expense", expenseSchema);
export default Expense;
