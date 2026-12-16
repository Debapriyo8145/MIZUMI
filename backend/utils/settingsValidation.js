const TEXT_LIMITS = { storeName:100, tagline:180, email:254, phone:25, whatsapp:25, addressLine:180, city:80, district:80, state:80, postalCode:12, country:60 };
const DAYS = ["monday","tuesday","wednesday","thursday","friday","saturday","sunday"];
const SOCIAL_KEYS = ["instagram","facebook","youtube","whatsapp"];
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const isRecord = value => Boolean(value) && typeof value === "object" && !Array.isArray(value);

export const validateSettingsPayload = body => {
    if (!isRecord(body)) return { valid:false, message:"Invalid settings payload." };
    const updates = {};
    for (const [field, maxLength] of Object.entries(TEXT_LIMITS)) {
        if (body[field] === undefined) continue;
        if (typeof body[field] !== "string" || body[field].trim().length > maxLength)
            return { valid:false, message:`Invalid ${field} value.` };
        updates[field] = body[field].trim();
    }
    if (body.email !== undefined && body.email && !EMAIL_REGEX.test(body.email.trim()))
        return { valid:false, message:"Enter a valid store email address." };

    if (body.socialLinks !== undefined) {
        if (!isRecord(body.socialLinks) || Object.keys(body.socialLinks).some(k => !SOCIAL_KEYS.includes(k)))
            return { valid:false, message:"Invalid social links." };
        for (const key of SOCIAL_KEYS) {
            if (body.socialLinks[key] === undefined) continue;
            const value = body.socialLinks[key];
            if (typeof value !== "string" || value.length > 500 || (value.trim() && !/^https:\/\//i.test(value.trim())))
                return { valid:false, message:`Enter a valid HTTPS URL for ${key}.` };
            updates[`socialLinks.${key}`] = value.trim();
        }
    }

    if (body.businessHours !== undefined) {
        if (!isRecord(body.businessHours) || Object.keys(body.businessHours).some(k => !DAYS.includes(k)))
            return { valid:false, message:"Invalid business hours." };
        for (const day of DAYS) {
            if (body.businessHours[day] === undefined) continue;
            const value = body.businessHours[day];
            if (typeof value !== "string" || value.trim().length > 80)
                return { valid:false, message:`Invalid hours for ${day}.` };
            updates[`businessHours.${day}`] = value.trim();
        }
    }

    if (body.minimumPurchaseAmount !== undefined) {
        const amount = body.minimumPurchaseAmount;
        if (typeof amount !== "number" || !Number.isFinite(amount) || amount < 0 || Math.round(amount * 100) !== amount * 100)
            return { valid:false, message:"Minimum purchase amount must be a valid amount greater than or equal to ₹0, with up to two decimal places." };
        updates.minimumPurchaseAmount = amount;
    }

    if (body.checkout !== undefined) {
        if (!isRecord(body.checkout) || Object.keys(body.checkout).some(k => k !== "cashOnDeliveryEnabled") || typeof body.checkout.cashOnDeliveryEnabled !== "boolean")
            return { valid:false, message:"Cash on Delivery setting must be true or false." };
        updates["checkout.cashOnDeliveryEnabled"] = body.checkout.cashOnDeliveryEnabled;
    }

    if (!Object.keys(updates).length) return { valid:false, message:"No valid settings were provided." };
    return { valid:true, updates };
};
