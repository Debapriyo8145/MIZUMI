import mongoose from "mongoose";

const customerRecognitionCounterSchema = new mongoose.Schema({
    key: { type: String, enum: ["early_supporter"], required: true, unique: true },
    value: { type: Number, min: 0, default: 0 }
}, { timestamps: true, versionKey: false });

export default mongoose.models.CustomerRecognitionCounter ||
    mongoose.model("CustomerRecognitionCounter", customerRecognitionCounterSchema);
