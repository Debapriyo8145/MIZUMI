import mongoose from "mongoose";
const reviewPhotoSchema = new mongoose.Schema({ imageUrl: { type: String, required: true, trim: true } }, { timestamps: true, versionKey: false });
reviewPhotoSchema.index({ createdAt: 1 });
export default mongoose.model("ReviewPhoto", reviewPhotoSchema);
