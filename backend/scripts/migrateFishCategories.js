import dotenv from "dotenv";
import mongoose from "mongoose";
import Product from "../models/Product.js";

dotenv.config();

const LEGACY_CATEGORY_SLUGS = ["goldfish", "cichlid", "oscars"];
const LEGACY_SUBCATEGORY_LABELS = new Set(["goldfish", "cichlid", "cichlids", "oscars"]);

async function migrateLegacyFishCategories() {
    if (!process.env.MONGODB_URI) {
        throw new Error("MONGODB_URI is missing. Check backend/.env.");
    }

    await mongoose.connect(process.env.MONGODB_URI);
    console.log("MongoDB connected.");

    const products = await Product.find({
        category: { $in: LEGACY_CATEGORY_SLUGS }
    }).select("_id subcategory").lean();

    if (!products.length) {
        console.log("No products use the removed fish categories. Nothing to migrate.");
        return;
    }

    const operations = products.map(product => {
        const previousLabel = String(product.subcategory || "").trim().toLowerCase();
        const update = { category: "fish" };

        // Preserve custom subcategory text; replace only the removed category labels.
        if (LEGACY_SUBCATEGORY_LABELS.has(previousLabel)) {
            update.subcategory = "Live Fish";
        }

        return {
            updateOne: {
                filter: { _id: product._id },
                update: { $set: update }
            }
        };
    });

    const result = await Product.bulkWrite(operations);
    console.log(`Migrated ${result.modifiedCount || 0} product(s) to the Live Fish category.`);
}

try {
    await migrateLegacyFishCategories();
} catch (error) {
    console.error("Fish category migration failed:", error.message);
    process.exitCode = 1;
} finally {
    if (mongoose.connection.readyState) {
        await mongoose.disconnect();
    }
}
