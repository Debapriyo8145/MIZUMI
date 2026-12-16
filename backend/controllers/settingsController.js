import StoreSettings from "../models/StoreSettings.js";
import { validateSettingsPayload } from "../utils/settingsValidation.js";

const SETTINGS_ID = "store-settings";
const DEFAULTS = {
    _id: SETTINGS_ID,
    storeName: "MIZUMI Aquatics",
    tagline: "Where aquatic life comes alive.",
    email: "debapriyo2001@gmail.com",
    phone: "+91 81453 79438",
    whatsapp: "+91 81453 79438",
    addressLine: "5H78+M59, Panthapara",
    city: "Ranaghat",
    district: "Nadia",
    state: "West Bengal",
    postalCode: "741201",
    country: "India",
    businessHours: Object.fromEntries(["monday","tuesday","wednesday","thursday","friday","saturday","sunday"].map(day => [day, "10:00 AM – 8:00 PM"])),
    socialLinks: {
        instagram: "https://www.instagram.com/mizumiaquatics_/",
        facebook: "https://www.facebook.com/profile.php?id=61596954680273",
        youtube: "",
        whatsapp: "https://wa.me/918145379438"
    },
    minimumPurchaseAmount: 0,
    checkout: { cashOnDeliveryEnabled: true }
};

const getOrCreateSettings = async () => {
    let settings = await StoreSettings.findById(SETTINGS_ID).lean();
    if (!settings) {
        await StoreSettings.create(DEFAULTS);
        settings = await StoreSettings.findById(SETTINGS_ID).lean();
    }
    return settings;
};

export const getPublicSettings = async (req, res) => {
    try {
        const settings = await getOrCreateSettings();
        return res.json({
            success: true,
            settings: {
                storeName: settings.storeName,
                tagline: settings.tagline,
                email: settings.email,
                phone: settings.phone,
                whatsapp: settings.whatsapp,
                addressLine: settings.addressLine,
                city: settings.city,
                district: settings.district,
                state: settings.state,
                postalCode: settings.postalCode,
                country: settings.country,
                businessHours: settings.businessHours,
                socialLinks: settings.socialLinks,
                minimumPurchaseAmount: settings.minimumPurchaseAmount ?? 0,
                checkout: { cashOnDeliveryEnabled: settings.checkout?.cashOnDeliveryEnabled !== false }
            }
        });
    } catch (error) {
        console.error("Get public settings error:", error);
        return res.status(500).json({ success: false, message: "Unable to load store settings." });
    }
};

export const getAdminSettings = async (req, res) => {
    try {
        const settings = await getOrCreateSettings();
        return res.json({ success: true, settings });
    } catch (error) {
        console.error("Get admin settings error:", error);
        return res.status(500).json({ success: false, message: "Unable to load store settings." });
    }
};

const validUrl = value => !value || /^https:\/\//i.test(value);

export const updateSettings = async (req, res) => {
    try {
        const validation = validateSettingsPayload(req.body);
        if (!validation.valid) {
            return res.status(400).json({ success:false, message:validation.message });
        }
        const settings = await StoreSettings.findByIdAndUpdate(
            SETTINGS_ID,
            { $set:validation.updates, $setOnInsert:{ _id:SETTINGS_ID } },
            { new:true, upsert:true, runValidators:true, setDefaultsOnInsert:true }
        );
        return res.json({ success:true, message:"Store settings saved successfully.", settings });
    } catch (error) {
        console.error("Update store settings error:", error);
        return res.status(500).json({ success:false, message:"Unable to save store settings." });
    }
};
