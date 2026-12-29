import { randomUUID } from "node:crypto";
import ShippingSettings from "../models/ShippingSettings.js";

const SETTINGS_ID = "shipping-settings";

const getOrCreateShippingSettings = async () => {
    let settings = await ShippingSettings.findById(SETTINGS_ID).lean();
    if (!settings) {
        try {
            await ShippingSettings.create({ _id: SETTINGS_ID });
        } catch (error) {
            // Another storefront/admin request may have created the singleton first.
            if (error.code !== 11000) throw error;
        }
        settings = await ShippingSettings.findById(SETTINGS_ID).lean();
    }
    return settings;
};

const asNumber = (value, field, minimum = 0) => {
    const number = Number(value);
    if (value === "" || value === null || value === undefined || !Number.isFinite(number) || number < minimum || number > 1000000) {
        throw new Error(`Invalid ${field}.`);
    }
    return number;
};

const asText = (value, field, max = 80) => {
    if (typeof value !== "string" || !value.trim() || value.trim().length > max) {
        throw new Error(`Enter a valid ${field}.`);
    }
    return value.trim();
};

const VALID_DISPATCH_DAYS = new Set(["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]);

const normalizeDeliveryBlock = (input, isLive = false) => {
    if (!input || typeof input !== "object" || Array.isArray(input)) throw new Error("Invalid delivery policy block.");
    const days = Array.isArray(input.dispatchDays) ? [...new Set(input.dispatchDays)] : [];
    if (days.some(day => !VALID_DISPATCH_DAYS.has(day))) throw new Error("Delivery dispatch days contain an invalid weekday.");
    const block = {
        enabled: input.enabled === true,
        processingDaysMin: asNumber(input.processingDaysMin ?? 0, "minimum processing days"),
        processingDaysMax: asNumber(input.processingDaysMax ?? 0, "maximum processing days"),
        transitDaysMin: asNumber(input.transitDaysMin ?? 0, "minimum transit days"),
        transitDaysMax: asNumber(input.transitDaysMax ?? 0, "maximum transit days"),
        dispatchDays: days,
        coverageNote: typeof input.coverageNote === "string" ? input.coverageNote.trim().slice(0, 500) : "",
        policyText: typeof input.policyText === "string" ? input.policyText.trim().slice(0, 2000) : ""
    };
    if ((block.processingDaysMax && block.processingDaysMin > block.processingDaysMax) ||
        (block.transitDaysMax && block.transitDaysMin > block.transitDaysMax)) {
        throw new Error("Minimum delivery days cannot exceed maximum delivery days.");
    }
    if (isLive) {
        block.weatherHoldEnabled = input.weatherHoldEnabled !== false;
        block.weatherDelayNotice = typeof input.weatherDelayNotice === "string" ? input.weatherDelayNotice.trim().slice(0, 1000) : "";
        block.liveArrivalPolicy = typeof input.liveArrivalPolicy === "string" ? input.liveArrivalPolicy.trim().slice(0, 1500) : "";
    }
    return block;
};

const normalizeDeliveryPolicies = input => {
    if (!input || typeof input !== "object" || Array.isArray(input)) throw new Error("Invalid delivery policies.");
    return {
        standard: normalizeDeliveryBlock(input.standard || {}),
        liveAquatic: normalizeDeliveryBlock(input.liveAquatic || {}, true)
    };
};

const normalizeProfiles = input => {
    if (!Array.isArray(input) || input.length > 100) throw new Error("Packaging profiles must be a list of up to 100 entries.");
    const normalizedProfiles = input.map((profile, index) => {
        const profileType = String(profile.profileType || "standard");
        if (!["standard", "fragile", "live_aquatic", "oversized"].includes(profileType)) {
            throw new Error(`Invalid type for packaging profile ${index + 1}.`);
        }
        const maxItems = asNumber(profile.maxItems ?? 1, "maximum package item count", 1);
        if (!Number.isInteger(maxItems)) throw new Error(`Maximum item capacity for packaging profile ${index + 1} must be a whole number.`);
        return {
            profileId: typeof profile.profileId === "string" && profile.profileId.trim() ? profile.profileId.trim().slice(0, 80) : randomUUID(),
            name: asText(profile.name, "packaging profile name"),
            profileType,
            lengthCm: asNumber(profile.lengthCm, "package length", 0.1),
            widthCm: asNumber(profile.widthCm, "package width", 0.1),
            heightCm: asNumber(profile.heightCm, "package height", 0.1),
            tareWeightKg: asNumber(profile.tareWeightKg ?? 0, "tare weight"),
            materialCost: asNumber(profile.materialCost ?? 0, "packaging material cost"),
            maxGrossWeightKg: asNumber(profile.maxGrossWeightKg ?? 0, "maximum gross weight"),
            maxItems,
            enabled: profile.enabled !== false
        };
    });
    const profileIds = new Set();
    for (const profile of normalizedProfiles) {
        if (profileIds.has(profile.profileId)) throw new Error(`Duplicate packaging profile ID: ${profile.profileId}.`);
        profileIds.add(profile.profileId);
    }
    return normalizedProfiles;
};

const parseList = (value, field, pattern, maxItems = 500) => {
    const items = Array.isArray(value)
        ? value
        : String(value || "").split(/[\r\n,;]+/);
    const normalized = [...new Set(items.map(item => String(item).trim()).filter(Boolean))];
    if (normalized.length > maxItems || normalized.some(item => !pattern.test(item))) {
        throw new Error(`Invalid ${field}. Use valid comma- or line-separated values.`);
    }
    return normalized;
};

const normalizeTransportRate = (input, mode) => {
    if (!input || typeof input !== "object" || Array.isArray(input)) throw new Error(`Invalid ${mode} shipping rates.`);
    const percent = asNumber(input.fuelSurchargePercent ?? 0, `${mode} fuel surcharge`);
    if (percent > 100) throw new Error(`${mode} fuel surcharge cannot exceed 100%.`);
    const divisor = asNumber(input.volumetricDivisor ?? (mode === "air" ? 5000 : 6000), `${mode} volumetric divisor`, 1);
    const slab = asNumber(input.billingSlabKg ?? 1, `${mode} billing slab`, 0.001);
    return {
        carrierLabel: typeof input.carrierLabel === "string" ? input.carrierLabel.trim().slice(0, 80) : "",
        enabled: input.enabled !== false,
        flatFee: asNumber(input.flatFee ?? 0, `${mode} flat fee`),
        ratePerKg: asNumber(input.ratePerKg ?? 0, `${mode} rate per kg`),
        minChargeableKg: asNumber(input.minChargeableKg ?? 0, `${mode} minimum chargeable weight`),
        billingSlabKg: slab,
        packagingFee: asNumber(input.packagingFee ?? 0, `${mode} packaging fee`),
        terminalHandlingFee: asNumber(input.terminalHandlingFee ?? 0, `${mode} terminal handling fee`),
        lastMileD2dFee: asNumber(input.lastMileD2dFee ?? 0, `${mode} last-mile fee`),
        fuelSurchargePercent: percent,
        volumetricDivisor: divisor
    };
};

const normalizeTransportRates = input => {
    if (!input || typeof input !== "object" || Array.isArray(input)) throw new Error("Invalid transport rates.");
    const rates = {
        local: normalizeTransportRate(input.local || {}, "local"),
        train: normalizeTransportRate(input.train || {}, "train"),
        air: normalizeTransportRate(input.air || {}, "air"),
        surface: normalizeTransportRate(input.surface || {}, "surface")
    };
    if (rates.local.enabled && rates.local.flatFee <= 0) throw new Error("Local delivery needs a flat fee greater than zero.");
    for (const mode of ["train", "air"]) {
        if (rates[mode].enabled && rates[mode].ratePerKg <= 0) {
            throw new Error(`${mode === "train" ? "Train" : "Air"} delivery needs a per-kg rate greater than zero.`);
        }
    }
    if (rates.surface.enabled && rates.surface.flatFee + rates.surface.ratePerKg <= 0) {
        throw new Error("Surface courier needs a flat fee or per-kg rate greater than zero.");
    }
    return rates;
};

const normalizeShippingRouting = input => {
    if (!input || typeof input !== "object" || Array.isArray(input)) throw new Error("Invalid shipping routing settings.");
    return {
        originHub: typeof input.originHub === "string" ? input.originHub.trim().slice(0, 120) : "Ranaghat, Nadia, West Bengal",
        localPostalCodes: parseList(input.localPostalCodes, "local PIN codes", /^[1-9]\d{5}$/),
        localDistricts: parseList(input.localDistricts, "local districts", /^[A-Za-z .-]{2,60}$/),
        localPostalCodePrefixes: parseList(input.localPostalCodePrefixes, "local PIN prefixes", /^[1-9]\d{1,5}$/),
        regionalStates: parseList(input.regionalStates, "regional states", /^[A-Za-z .'-]{2,60}$/),
        regionalPostalCodePrefixes: parseList(input.regionalPostalCodePrefixes, "regional PIN prefixes", /^[1-9]\d{1,5}$/),
        remotePostalCodes: parseList(input.remotePostalCodes, "remote PIN codes", /^[1-9]\d{5}$/),
        remotePostalCodePrefixes: parseList(input.remotePostalCodePrefixes, "remote PIN prefixes", /^[1-9]\d{1,5}$/),
        remotePincodeSurcharge: asNumber(input.remotePincodeSurcharge ?? 0, "remote PIN surcharge")
    };
};

const normalizeWeatherPackaging = input => {
    if (!input || typeof input !== "object" || Array.isArray(input)) throw new Error("Invalid weather packaging settings.");
    return {
        extremeWeatherEnabled: input.extremeWeatherEnabled === true,
        extremeWeatherSurcharge: asNumber(input.extremeWeatherSurcharge ?? 60, "extreme weather packaging surcharge")
    };
};

const normalizeServices = input => {
    if (!Array.isArray(input) || input.length > 100) throw new Error("Courier services must be a list of up to 100 entries.");
    const normalizedServices = input.map((service, index) => {
        const roundingMode = String(service.roundingMode || "ceil");
        if (!["ceil", "nearest", "exact"].includes(roundingMode)) throw new Error(`Invalid rounding mode for courier service ${index + 1}.`);
        const zoneRates = Array.isArray(service.zoneRates) ? service.zoneRates : [];
        if (zoneRates.length > 100) throw new Error("A courier service can have up to 100 zone rates.");
        const normalizedRates = zoneRates.map(rate => ({
            zoneCode: asText(rate.zoneCode, `zone code in service ${index + 1}`, 24).toUpperCase(),
            zoneName: asText(rate.zoneName, `zone name in service ${index + 1}`),
            baseWeightKg: asNumber(rate.baseWeightKg ?? 0, "base weight"),
            baseRate: asNumber(rate.baseRate ?? 0, "base rate"),
            additionalRatePerKg: asNumber(rate.additionalRatePerKg ?? 0, "additional per-kg rate"),
            postalCodes: [...new Set((Array.isArray(rate.postalCodes) ? rate.postalCodes : []).map(value => String(value).trim()))],
            postalCodePrefixes: [...new Set((Array.isArray(rate.postalCodePrefixes) ? rate.postalCodePrefixes : []).map(value => String(value).trim()))]
        }));
        for (const rate of normalizedRates) {
            if (rate.postalCodes.some(pin => !/^[1-9]\d{5}$/.test(pin))) {
                throw new Error("Destination PIN codes must be valid six-digit Indian PIN codes.");
            }
            if (rate.postalCodePrefixes.some(prefix => !/^[1-9]\d{1,5}$/.test(prefix))) {
                throw new Error("PIN prefixes must contain 2–6 digits and start from 1–9.");
            }
        }
        const mappedPinOwners = new Map();
        for (const rate of normalizedRates) {
            for (const pin of rate.postalCodes) {
                const key = "PIN:" + pin;
                if (mappedPinOwners.has(key)) throw new Error(`PIN code ${pin} is mapped to more than one zone.`);
                mappedPinOwners.set(key, rate.zoneCode);
            }
            for (const prefix of rate.postalCodePrefixes) {
                const key = "PREFIX:" + prefix;
                if (mappedPinOwners.has(key)) throw new Error(`PIN prefix ${prefix} is mapped to more than one zone.`);
                mappedPinOwners.set(key, rate.zoneCode);
            }
        }
        const codes = new Set();
        for (const rate of normalizedRates) {
            if (codes.has(rate.zoneCode)) throw new Error(`Duplicate zone code ${rate.zoneCode} in service ${index + 1}.`);
            codes.add(rate.zoneCode);
        }
        return {
            serviceId: typeof service.serviceId === "string" && service.serviceId.trim() ? service.serviceId.trim().slice(0, 80) : randomUUID(),
            carrierName: asText(service.carrierName, "courier company"),
            serviceName: asText(service.serviceName, "courier service name"),
            volumetricDivisor: asNumber(service.volumetricDivisor ?? 5000, "volumetric divisor", 1),
            minimumChargeableWeightKg: asNumber(service.minimumChargeableWeightKg ?? 0, "minimum chargeable weight"),
            billingIncrementKg: asNumber(service.billingIncrementKg ?? 0.5, "billing increment", 0.001),
            roundingMode,
            acceptsStandardShipments: service.acceptsStandardShipments !== false,
            acceptsLiveAquatic: service.acceptsLiveAquatic === true,
            enabled: service.enabled !== false,
            zoneRates: normalizedRates
        };
    });
    const serviceIds = new Set();
    for (const service of normalizedServices) {
        if (serviceIds.has(service.serviceId)) throw new Error(`Duplicate courier service ID: ${service.serviceId}.`);
        serviceIds.add(service.serviceId);
    }
    return normalizedServices;
};

export const getPublicShippingPolicies = async (req, res) => {
    try {
        const settings = await getOrCreateShippingSettings();
        return res.json({ success: true, deliveryPolicies: settings.deliveryPolicies || null });
    } catch (error) {
        console.error("Get public delivery policies error:", error);
        return res.status(500).json({ success: false, message: "Unable to load delivery policies." });
    }
};

export const getShippingSettings = async (req, res) => {
    try {
        const settings = await getOrCreateShippingSettings();
        return res.json({ success: true, settings });
    } catch (error) {
        console.error("Get shipping settings error:", error);
        return res.status(500).json({ success: false, message: "Unable to load shipping settings." });
    }
};

export const updateShippingSettings = async (req, res) => {
    try {
        const body = req.body || {};
        const updates = {};
        if (body.liveAquatic !== undefined) {
            if (!body.liveAquatic || typeof body.liveAquatic !== "object" || Array.isArray(body.liveAquatic)) {
                return res.status(400).json({ success: false, message: "Invalid live aquatic shipping settings." });
            }
            updates.liveAquatic = {
                specialHandlingFee: asNumber(body.liveAquatic.specialHandlingFee ?? 0, "live aquatic special handling fee")
            };
        }
        if (body.packagingProfiles !== undefined) updates.packagingProfiles = normalizeProfiles(body.packagingProfiles);
        if (body.carrierServices !== undefined) updates.carrierServices = normalizeServices(body.carrierServices);
        if (body.deliveryPolicies !== undefined) updates.deliveryPolicies = normalizeDeliveryPolicies(body.deliveryPolicies);
        if (body.transportRates !== undefined) updates.transportRates = normalizeTransportRates(body.transportRates);
        if (body.shippingRouting !== undefined) updates.shippingRouting = normalizeShippingRouting(body.shippingRouting);
        if (body.weatherPackaging !== undefined) updates.weatherPackaging = normalizeWeatherPackaging(body.weatherPackaging);
        if (!Object.keys(updates).length) return res.status(400).json({ success: false, message: "No shipping settings were provided." });

        const settings = await ShippingSettings.findByIdAndUpdate(
            SETTINGS_ID,
            { $set: updates, $setOnInsert: { _id: SETTINGS_ID } },
            { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true }
        ).lean();
        return res.json({ success: true, message: "Shipping settings saved successfully.", settings });
    } catch (error) {
        return res.status(400).json({ success: false, message: error.message || "Unable to save shipping settings." });
    }
};
