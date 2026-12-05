import mongoose from "mongoose";

const homepageContentSchema = new mongoose.Schema({
    _id: { type: String, default: "homepage-content" },
    sections: { type: [mongoose.Schema.Types.Mixed], default: [] }
}, { timestamps: true, versionKey: false });

export default mongoose.model("HomepageContent", homepageContentSchema);
