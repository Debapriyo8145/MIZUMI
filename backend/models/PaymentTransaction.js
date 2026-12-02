import mongoose from "mongoose";

const refundSchema = new mongoose.Schema({
    refundId: { type: String, trim: true, default: "" },
    merchantRefundId: { type: String, trim: true, required: true },
    amount: { type: Number, required: true, min: 0.01 },
    status: {
        type: String,
        enum: ["created", "pending", "success", "failed"],
        default: "created"
    },
    reason: { type: String, trim: true, maxlength: 300, default: "" },
    initiatedAt: { type: Date, default: Date.now },
    completedAt: { type: Date, default: null },
    gatewayResponse: { type: mongoose.Schema.Types.Mixed, default: null }
}, { _id: false });

const paymentTransactionSchema = new mongoose.Schema({
    order: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Order",
        default: null,
        index: true
    },
    orderNumber: { type: String, trim: true, default: "", index: true },
    gateway: {
        type: String,
        enum: ["phonepe"],
        default: "phonepe",
        required: true
    },
    environment: {
        type: String,
        enum: ["sandbox", "production"],
        required: true
    },
    merchantOrderId: {
        type: String,
        required: true,
        unique: true,
        trim: true
    },
    providerOrderId: { type: String, trim: true, default: "", index: true },
    providerTransactionId: { type: String, trim: true, default: "", index: true },
    amount: { type: Number, required: true, min: 0.01 },
    amountPaise: { type: Number, required: true, min: 1 },
    currency: { type: String, enum: ["INR"], default: "INR" },
    status: {
        type: String,
        enum: ["created", "pending", "success", "failed", "cancelled", "partially_refunded", "refunded"],
        default: "created",
        index: true
    },
    paymentInstrument: { type: mongoose.Schema.Types.Mixed, default: null },
    redirectUrl: { type: String, default: "" },
    gatewayFee: { type: Number, default: 0, min: 0 },
    gatewayFeeGst: { type: Number, default: 0, min: 0 },
    settlementAmount: { type: Number, default: 0, min: 0 },
    settledAt: { type: Date, default: null },
    refundedAmount: { type: Number, default: 0, min: 0 },
    refunds: { type: [refundSchema], default: [] },
    lastVerifiedAt: { type: Date, default: null },
    failureCode: { type: String, trim: true, default: "" },
    failureMessage: { type: String, trim: true, maxlength: 500, default: "" },
    webhookReceivedAt: { type: Date, default: null },
    webhookEventId: { type: String, trim: true, default: "" },
    metadata: { type: mongoose.Schema.Types.Mixed, default: () => ({}) }
}, { timestamps: true });

paymentTransactionSchema.index({ status: 1, createdAt: -1 });
paymentTransactionSchema.index({ providerTransactionId: 1 }, {
    unique: true,
    partialFilterExpression: { providerTransactionId: { $type: "string", $gt: "" } }
});

const PaymentTransaction = mongoose.model("PaymentTransaction", paymentTransactionSchema);
export default PaymentTransaction;
