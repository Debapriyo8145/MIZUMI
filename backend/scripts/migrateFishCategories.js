import dotenv from "dotenv";
import mongoose from "mongoose";
import Product from "../models/Product.js";

dotenv.config();

const TARGET = {
    id: "6afb178cd4aa3f279ca90d2e",
    name: "Red Cap Ranchu Goldfish",
    sku: "RCRG-GLD-161126-001",
    expectedCategory: "fish",
    expectedSubcategory: "Live Fish",
    category: "goldfish",
    subcategory: ""
};

const applyChanges = process.argv.includes("--apply");

async function migrateGoldfishProduct() {
    if (!process.env.MONGODB_URI) {
        throw new Error("MONGODB_URI is missing. Check backend/.env.");
    }

    await mongoose.connect(process.env.MONGODB_URI);
    console.log("MongoDB connected.");

    const product = await Product.findById(TARGET.id)
        .select("_id name sku category subcategory")
        .lean();

    if (!product) {
        throw new Error("Target product was not found. No changes made.");
    }

    if (product.name !== TARGET.name || product.sku !== TARGET.sku) {
        throw new Error("Product identity check failed. No changes made.");
    }

    if (product.category === TARGET.category &&
        (product.subcategory || "") === TARGET.subcategory) {
        console.log("Product is already migrated. No changes needed.");
        return;
    }

    if (product.category !== TARGET.expectedCategory ||
        (product.subcategory || "") !== TARGET.expectedSubcategory) {
        throw new Error(
            "Current category values differ from the expected legacy values. " +
            "No changes made. Current values: " +
            JSON.stringify({
                category: product.category,
                subcategory: product.subcategory || ""
            })
        );
    }

    console.log("Verified target product:", {
        name: product.name,
        sku: product.sku,
        currentCategory: product.category,
        currentSubcategory: product.subcategory || "",
        newCategory: TARGET.category,
        newSubcategory: TARGET.subcategory
    });

    if (!applyChanges) {
        console.log("DRY RUN ONLY. No database changes were made.");
        console.log("Run: npm run migrate:fish-categories -- --apply");
        return;
    }

    const result = await Product.updateOne(
        {
            _id: TARGET.id,
            name: TARGET.name,
            sku: TARGET.sku,
            category: TARGET.expectedCategory,
            subcategory: TARGET.expectedSubcategory
        },
        {
            $set: {
                category: TARGET.category,
                subcategory: TARGET.subcategory
            }
        },
        { runValidators: true }
    );

    if (result.modifiedCount !== 1) {
        throw new Error("Migration did not update exactly one product.");
    }

    const verified = await Product.findById(TARGET.id)
        .select("_id name sku category subcategory")
        .lean();

    if (!verified ||
        verified.category !== TARGET.category ||
        (verified.subcategory || "") !== TARGET.subcategory) {
        throw new Error("Post-migration verification failed. Inspect the product record.");
    }

    console.log("Migration completed and verified.");
    console.log({
        name: verified.name,
        sku: verified.sku,
        category: verified.category,
        subcategory: verified.subcategory || ""
    });
}

try {
    await migrateGoldfishProduct();
} catch (error) {
    console.error("Goldfish category migration failed:", error.message);
    process.exitCode = 1;
} finally {
    if (mongoose.connection.readyState) {
        await mongoose.disconnect();
    }
}
