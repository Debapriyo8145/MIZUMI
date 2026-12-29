import mongoose from "mongoose";

const zoneRateSchema = new mongoose.Schema({
    zoneCode: { type: String, trim: true, uppercase: true, required: true, maxlength: 24 },
    zoneName: { type: String, trim: true, required: true, maxlength: 80 },
    baseWeightKg: { type: Number, min: 0, default: 0 },
    baseRate: { type: Number, min: 0, default: 0 },
    additionalRatePerKg: { type: Number, min: 0, default: 0 },
    postalCodes: { type: [String], default: [] },
    postalCodePrefixes: { type: [String], default: [] }
}, { _id: false });

const packagingProfileSchema = new mongoose.Schema({
    profileId: { type: String, trim: true, required: true },
    name: { type: String, trim: true, required: true, maxlength: 80 },
    profileType: { type: String, enum: ["standard", "fragile", "live_aquatic", "oversized"], default: "standard" },
    lengthCm: { type: Number, min: 0, required: true },
    widthCm: { type: Number, min: 0, required: true },
    heightCm: { type: Number, min: 0, required: true },
    tareWeightKg: { type: Number, min: 0, default: 0 },
    materialCost: { type: Number, min: 0, default: 0 },
    maxGrossWeightKg: { type: Number, min: 0, default: 0 },
    maxItems: { type: Number, min: 1, default: 1 },
    enabled: { type: Boolean, default: true }
}, { _id: false });

const carrierServiceSchema = new mongoose.Schema({
    serviceId: { type: String, trim: true, required: true },
    carrierName: { type: String, trim: true, required: true, maxlength: 80 },
    serviceName: { type: String, trim: true, required: true, maxlength: 80 },
    volumetricDivisor: { type: Number, min: 1, default: 5000 },
    minimumChargeableWeightKg: { type: Number, min: 0, default: 0 },
    billingIncrementKg: { type: Number, min: 0.001, default: 0.5 },
    roundingMode: { type: String, enum: ["ceil", "nearest", "exact"], default: "ceil" },
    acceptsStandardShipments: { type: Boolean, default: true },
    acceptsLiveAquatic: { type: Boolean, default: false },
    enabled: { type: Boolean, default: true },
    zoneRates: { type: [zoneRateSchema], default: [] }
}, { _id: false });

const deliveryPolicyFields = {
    enabled: { type: Boolean, default: false },
    processingDaysMin: { type: Number, min: 0, max: 90, default: 0 },
    processingDaysMax: { type: Number, min: 0, max: 90, default: 0 },
    transitDaysMin: { type: Number, min: 0, max: 90, default: 0 },
    transitDaysMax: { type: Number, min: 0, max: 90, default: 0 },
    dispatchDays: { type: [String], default: [] },
    coverageNote: { type: String, default: "", maxlength: 500 },
    policyText: { type: String, default: "", maxlength: 2000 }
};

const deliveryPolicyBlockSchema = new mongoose.Schema(deliveryPolicyFields, { _id: false });
const liveDeliveryPolicySchema = new mongoose.Schema({
    ...deliveryPolicyFields,
    weatherHoldEnabled: { type: Boolean, default: true },
    weatherDelayNotice: { type: String, default: "", maxlength: 1000 },
    liveArrivalPolicy: { type: String, default: "", maxlength: 1500 }
}, { _id: false });

const deliveryPoliciesSchema = new mongoose.Schema({
    standard: { type: deliveryPolicyBlockSchema, default: () => ({}) },
    liveAquatic: { type: liveDeliveryPolicySchema, default: () => ({}) }
}, { _id: false });

const transportRateSchema = new mongoose.Schema({
    carrierLabel: { type: String, trim: true, default: "", maxlength: 80 },
    enabled: { type: Boolean, default: true },
    flatFee: { type: Number, min: 0, default: 150 },
    ratePerKg: { type: Number, min: 0, default: 0 },
    minChargeableKg: { type: Number, min: 0, default: 0 },
    billingSlabKg: { type: Number, min: 0.001, default: 1 },
    packagingFee: { type: Number, min: 0, default: 0 },
    terminalHandlingFee: { type: Number, min: 0, default: 0 },
    lastMileD2dFee: { type: Number, min: 0, default: 0 },
    fuelSurchargePercent: { type: Number, min: 0, max: 100, default: 0 },
    volumetricDivisor: { type: Number, min: 1, default: 5000 }
}, { _id: false });

const shippingRoutingSchema = new mongoose.Schema({
    originHub: { type: String, trim: true, default: "Ranaghat, Nadia, West Bengal", maxlength: 120 },
    localPostalCodes: { type: [String], default: [] },
    localDistricts: { type: [String], default: ["Nadia", "Kolkata", "Hooghly"] },
    localPostalCodePrefixes: { type: [String], default: [] },
    regionalStates: { type: [String], default: ["West Bengal", "Odisha", "Bihar", "Jharkhand", "Assam"] },
    regionalPostalCodePrefixes: { type: [String], default: [] },
    remotePostalCodes: { type: [String], default: [] },
    remotePostalCodePrefixes: { type: [String], default: [] },
    remotePincodeSurcharge: { type: Number, min: 0, default: 0 }
}, { _id: false });

const weatherPackagingSchema = new mongoose.Schema({
    extremeWeatherEnabled: { type: Boolean, default: false },
    extremeWeatherSurcharge: { type: Number, min: 0, default: 60 }
}, { _id: false });

const shippingSettingsSchema = new mongoose.Schema({
    _id: { type: String, default: "shipping-settings" },
    liveAquatic: {
        specialHandlingFee: { type: Number, min: 0, default: 0 }
    },
    transportRates: {
        local: { type: transportRateSchema, default: () => ({ enabled: true, flatFee: 150, packagingFee: 150 }) },
        train: { type: transportRateSchema, default: () => ({ enabled: true, ratePerKg: 6, minChargeableKg: 10, billingSlabKg: 10, packagingFee: 200, terminalHandlingFee: 150, lastMileD2dFee: 150, fuelSurchargePercent: 5, volumetricDivisor: 6000 }) },
        air: { type: transportRateSchema, default: () => ({ enabled: true, ratePerKg: 140, minChargeableKg: 5, billingSlabKg: 1, packagingFee: 300, terminalHandlingFee: 400, lastMileD2dFee: 350, fuelSurchargePercent: 18, volumetricDivisor: 5000 }) },
        surface: { type: transportRateSchema, default: () => ({ carrierLabel: "Surface courier", enabled: false, ratePerKg: 0, minChargeableKg: 1, billingSlabKg: 1, packagingFee: 0, volumetricDivisor: 5000 }) }
    },
    shippingRouting: { type: shippingRoutingSchema, default: () => ({}) },
    weatherPackaging: { type: weatherPackagingSchema, default: () => ({}) },
    deliveryPolicies: { type: deliveryPoliciesSchema, default: () => ({}) },
    packagingProfiles: { type: [packagingProfileSchema], default: [] },
    carrierServices: { type: [carrierServiceSchema], default: [] }
}, { timestamps: true, versionKey: false });

export default mongoose.models.ShippingSettings ||
    mongoose.model("ShippingSettings", shippingSettingsSchema);
