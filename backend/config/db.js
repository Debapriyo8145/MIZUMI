import mongoose from "mongoose";

const connectDB = async (uri = process.env.MONGODB_URI) => {
    try {
        if (!uri) {
            throw new Error("MongoDB URI is missing.");
        }

        await mongoose.connect(uri);

        console.log("✅ MongoDB connected successfully!");
        console.log(`📦 Database: ${mongoose.connection.name}`);

    } catch (error) {
        console.error("❌ MongoDB connection failed:", error.message);
        process.exit(1);
    }
};

export default connectDB;