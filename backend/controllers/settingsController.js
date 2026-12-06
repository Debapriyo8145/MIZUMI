import StoreSettings from "../models/StoreSettings.js";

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
        const body = req.body || {};
        const textFields = ["storeName","tagline","email","phone","whatsapp","addressLine","city","district","state","postalCode","country"];
        const updates = {};
        for (const field of textFields) {
            if (body[field] !== undefined) {
                if (typeof body[field] !== "string" || body[field].trim().length > (field === "tagline" ? 180 : 254)) {
                    return res.status(400).json({ success: false, message: `Invalid ${field} value.` });
                }
                updates[field] = body[field].trim();
            }
        }
        if (body.email !== undefined && body.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(body.email.trim())) {
            return res.status(400).json({ success: false, message: "Enter a valid store email address." });
        }
        if (body.socialLinks !== undefined) {
            if (!body.socialLinks || typeof body.socialLinks !== "object" || Array.isArray(body.socialLinks)) {
                return res.status(400).json({ success: false, message: "Invalid social links." });
            }
            for (const key of ["instagram","facebook","youtube","whatsapp"]) {
                const value = body.socialLinks[key] ?? "";
                if (typeof value !== "string" || value.length > 500 || !validUrl(value.trim())) {
                    return res.status(400).json({ success: false, message: `Enter a valid HTTPS URL for ${key}.` });
                }
                updates[`socialLinks.${key}`] = value.trim();
            }
        }
        if (body.businessHours !== undefined) {
            if (!body.businessHours || typeof body.businessHours !== "object" || Array.isArray(body.businessHours)) {
                return res.status(400).json({ success: false, message: "Invalid business hours." });
            }
            for (const day of ["monday","tuesday","wednesday","thursday","friday","saturday","sunday"]) {
                const value = body.businessHours[day];
                if (typeof value !== "string" || value.trim().length > 80) {
                    return res.status(400).json({ success: false, message: `Invalid hours for ${day}.` });
                }
                updates[`businessHours.${day}`] = value.trim();
            }
        }
        if (body.minimumPurchaseAmount !== undefined) {
            const amount = body.minimumPurchaseAmount;
            if (typeof amount !== "number" || !Number.isFinite(amount) || amount < 0 || Math.round(amount * 100) !== amount * 100) {
                return res.status(400).json({ success: false, message: "Minimum purchase amount must be a valid amount greater than or equal to ₹0, with up to two decimal places." });
            }
            updates.minimumPurchaseAmount = amount;
        }
        if (body.checkout !== undefined) {
            if (typeof body.checkout.cashOnDeliveryEnabled !== "boolean") {
                return res.status(400).json({ success: false, message: "Cash on Delivery setting must be true or false." });
            }
            updates["checkout.cashOnDeliveryEnabled"] = body.checkout.cashOnDeliveryEnabled;
        }
        if (!Object.keys(updates).length) {
            return res.status(400).json({ success: false, message: "No valid settings were provided." });
        }
        const settings = await StoreSettings.findByIdAndUpdate(
            SETTINGS_ID,
            { $set: updates, $setOnInsert: { _id: SETTINGS_ID } },
            { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true }
        );
        return res.json({ success: true, message: "Store settings saved successfully.", settings });
    } catch (error) {
        console.error("Update store settings error:", error);
        return res.status(500).json({ success: false, message: "Unable to save store settings." });
    }
};
