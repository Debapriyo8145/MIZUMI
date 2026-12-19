import mongoose from "mongoose";

const aboutSectionSchema = new mongoose.Schema({
    key: { type: String, required: true },
    eyebrow: { type: String, default: "" },
    heading: { type: String, default: "" },
    description: { type: String, default: "" },
    imageUrl: { type: String, default: "" },
    images: { type: [String], default: [] },
    imageAlt: { type: String, default: "" },
    caption: { type: String, default: "" },
    buttonText: { type: String, default: "" },
    buttonUrl: { type: String, default: "" },
    isActive: { type: Boolean, default: true },
    items: [{
        title: { type: String, default: "" },
        description: { type: String, default: "" },
        buttonText: { type: String, default: "" },
        buttonUrl: { type: String, default: "" }
    }]
}, { _id: false });

const aboutPageSchema = new mongoose.Schema({
    _id: { type: String, default: "about-page" },
    sections: { type: [aboutSectionSchema], default: [] }
}, { timestamps: true, versionKey: false });

export default mongoose.model("AboutPage", aboutPageSchema);
