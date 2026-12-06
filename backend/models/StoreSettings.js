import mongoose from "mongoose";

const storeSettingsSchema = new mongoose.Schema({
    _id: { type: String, default: "store-settings" },
    storeName: { type: String, trim: true, maxlength: 100, default: "MIZUMI Aquatics" },
    tagline: { type: String, trim: true, maxlength: 180, default: "Where aquatic life comes alive." },
    email: { type: String, trim: true, lowercase: true, maxlength: 254, default: "debapriyo2001@gmail.com" },
    phone: { type: String, trim: true, maxlength: 25, default: "+91 81453 79438" },
    whatsapp: { type: String, trim: true, maxlength: 25, default: "+91 81453 79438" },
    addressLine: { type: String, trim: true, maxlength: 180, default: "5H78+M59, Panthapara" },
    city: { type: String, trim: true, maxlength: 80, default: "Ranaghat" },
    district: { type: String, trim: true, maxlength: 80, default: "Nadia" },
    state: { type: String, trim: true, maxlength: 80, default: "West Bengal" },
    postalCode: { type: String, trim: true, maxlength: 12, default: "741201" },
    country: { type: String, trim: true, maxlength: 60, default: "India" },
    businessHours: {
        monday: { type: String, default: "10:00 AM – 8:00 PM" },
        tuesday: { type: String, default: "10:00 AM – 8:00 PM" },
        wednesday: { type: String, default: "10:00 AM – 8:00 PM" },
        thursday: { type: String, default: "10:00 AM – 8:00 PM" },
        friday: { type: String, default: "10:00 AM – 8:00 PM" },
        saturday: { type: String, default: "10:00 AM – 8:00 PM" },
        sunday: { type: String, default: "10:00 AM – 8:00 PM" }
    },
    socialLinks: {
        instagram: { type: String, trim: true, maxlength: 500, default: "https://www.instagram.com/mizumiaquatics_/" },
        facebook: { type: String, trim: true, maxlength: 500, default: "https://www.facebook.com/profile.php?id=61596954680273" },
        youtube: { type: String, trim: true, maxlength: 500, default: "" },
        whatsapp: { type: String, trim: true, maxlength: 500, default: "https://wa.me/918145379438" }
    },
    minimumPurchaseAmount: { type: Number, min: 0, default: 0 },
    checkout: {
        cashOnDeliveryEnabled: { type: Boolean, default: true }
    }
}, { timestamps: true, versionKey: false });

export default mongoose.models.StoreSettings || mongoose.model("StoreSettings", storeSettingsSchema);
