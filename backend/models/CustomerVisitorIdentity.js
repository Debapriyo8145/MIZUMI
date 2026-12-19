import mongoose from "mongoose";

const customerVisitorIdentitySchema = new mongoose.Schema({
    visitorId: {
        type: String,
        required: true,
        trim: true,
        lowercase: true,
        maxlength: 36,
        unique: true
    },
    customerId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Customer",
        required: true,
        index: true
    },
    linkedAt: { type: Date, default: Date.now }
}, { timestamps: true, versionKey: false });

const CustomerVisitorIdentity = mongoose.models.CustomerVisitorIdentity ||
    mongoose.model("CustomerVisitorIdentity", customerVisitorIdentitySchema);

export default CustomerVisitorIdentity;
