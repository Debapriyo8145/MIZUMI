import mongoose from "mongoose";

const customerHelpfulEndorsementSchema = new mongoose.Schema({
    endorserCustomer: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Customer",
        required: true,
        index: true
    },
    recipientCustomer: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Customer",
        required: true,
        index: true
    }
}, { timestamps: true, versionKey: false });

customerHelpfulEndorsementSchema.index(
    { endorserCustomer: 1, recipientCustomer: 1 },
    { unique: true }
);
customerHelpfulEndorsementSchema.index({ recipientCustomer: 1, createdAt: -1 });

export default mongoose.models.CustomerHelpfulEndorsement ||
    mongoose.model("CustomerHelpfulEndorsement", customerHelpfulEndorsementSchema);
