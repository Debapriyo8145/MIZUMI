import Product from "../models/Product.js";
import ShippingSettings from "../models/ShippingSettings.js";
import { calculateLiveShipping, calculateSurfaceShipping, matchesPin, resolveLiveShippingMethod } from "../utils/liveShippingCalculator.js";

const roundMoney = value => Math.round((Number(value) + Number.EPSILON) * 100) / 100;
const pinLookupCache = new Map();

const DEFAULT_TRANSPORT_RATES = {
    local: { enabled: true, flatFee: 150, ratePerKg: 0, minChargeableKg: 0, billingSlabKg: 1, packagingFee: 150, terminalHandlingFee: 0, lastMileD2dFee: 0, fuelSurchargePercent: 0, volumetricDivisor: 5000 },
    train: { enabled: true, ratePerKg: 6, minChargeableKg: 10, billingSlabKg: 10, packagingFee: 200, terminalHandlingFee: 150, lastMileD2dFee: 150, fuelSurchargePercent: 5, volumetricDivisor: 6000 },
    air: { enabled: true, ratePerKg: 140, minChargeableKg: 5, billingSlabKg: 1, packagingFee: 300, terminalHandlingFee: 400, lastMileD2dFee: 350, fuelSurchargePercent: 18, volumetricDivisor: 5000 },
    surface: { carrierLabel: "Surface courier", enabled: false, flatFee: 0, ratePerKg: 0, minChargeableKg: 1, billingSlabKg: 1, packagingFee: 0, lastMileD2dFee: 0, fuelSurchargePercent: 0, volumetricDivisor: 5000 }
};

const DEFAULT_ROUTING = {
    localPostalCodes: [],
    localDistricts: ["Nadia", "Kolkata", "Hooghly"],
    localPostalCodePrefixes: [],
    regionalStates: ["West Bengal", "Odisha", "Bihar", "Jharkhand", "Assam"],
    regionalPostalCodePrefixes: [],
    remotePostalCodes: [],
    remotePostalCodePrefixes: [],
    remotePincodeSurcharge: 0
};

function findRateForPin(service, pin) {
    const rates = service.zoneRates || [];
    const exact = rates.find(rate => (rate.postalCodes || []).includes(pin));
    if (exact) return exact;
    const prefixes = rates
        .flatMap(rate => (rate.postalCodePrefixes || [])
            .filter(prefix => pin.startsWith(prefix))
            .map(prefix => ({ rate, prefix })))
        .sort((a, b) => b.prefix.length - a.prefix.length);
    if (prefixes.length) return prefixes[0].rate;
    const hasMappings = rates.some(rate =>
        (rate.postalCodes || []).length || (rate.postalCodePrefixes || []).length
    );
    return hasMappings ? null : rates[0] || null;
}

function roundBillableWeight(weight, service) {
    const adjusted = Math.max(weight, Number(service.minimumChargeableWeightKg || 0));
    const increment = Number(service.billingIncrementKg || 0);
    if (!increment || service.roundingMode === "exact") return adjusted;
    const units = adjusted / increment;
    return (service.roundingMode === "nearest" ? Math.round(units) : Math.ceil(units - 1e-10)) * increment;
}

async function lookupIndianPin(pin) {
    const cached = pinLookupCache.get(pin);
    if (cached && cached.expiresAt > Date.now()) return cached.value;
    try {
        const response = await fetch("https://api.postalpincode.in/pincode/" + encodeURIComponent(pin), {
            headers: { Accept: "application/json" },
            signal: AbortSignal.timeout(4500)
        });
        if (!response.ok) throw new Error("PIN lookup failed.");
        const payload = await response.json();
        const record = Array.isArray(payload) ? payload[0] : null;
        const office = Array.isArray(record?.PostOffice) ? record.PostOffice[0] : null;
        const value = record?.Status === "Success" && office
            ? { state: String(office.State || "").trim(), district: String(office.District || "").trim(), city: String(office.Name || office.Block || "").trim() }
            : null;
        pinLookupCache.set(pin, { value, expiresAt: Date.now() + (value ? 6 * 60 * 60 * 1000 : 2 * 60 * 1000) });
        return value;
    } catch {
        return null;
    }
}

function chooseLivePackagingProfile(profiles, grossFishWeightKg, itemCount) {
    const candidates = (profiles || [])
        .filter(profile => profile.enabled !== false && profile.profileType === "live_aquatic")
        .sort((a, b) => (Number(a.lengthCm) * Number(a.widthCm) * Number(a.heightCm)) -
            (Number(b.lengthCm) * Number(b.widthCm) * Number(b.heightCm)));
    return candidates.find(profile => {
        const maxGrossWeight = Number(profile.maxGrossWeightKg || 0);
        const maxItems = Number(profile.maxItems || 0);
        const totalGrossWeight = grossFishWeightKg + Number(profile.tareWeightKg || 0);
        return maxGrossWeight > 0 && maxItems > 0 &&
            totalGrossWeight <= maxGrossWeight && itemCount <= maxItems;
    }) || null;
}

function defaultRouteLabel(method) {
    return ({
        local: "Local doorstep delivery",
        train: "Train-assisted doorstep delivery",
        air: "Air Cargo D2D"
    })[method] || "Live aquatic delivery";
}

export const estimateCheckoutShipping = async (req, res) => {
    try {
        const pin = String(req.body?.postalCode || "").replace(/\D/g, "");
        const requestedItems = req.body?.items;
        if (!/^[1-9]\d{5}$/.test(pin)) {
            return res.status(400).json({ success: false, message: "Enter a valid six-digit Indian PIN code." });
        }
        if (!Array.isArray(requestedItems) || !requestedItems.length || requestedItems.length > 30) {
            return res.status(400).json({ success: false, message: "Your cart is empty or contains too many products." });
        }

        const quantities = new Map();
        for (const item of requestedItems) {
            const id = String(item?.productId || "");
            const quantity = Number(item?.quantity);
            if (!/^[a-f\d]{24}$/i.test(id) || !Number.isSafeInteger(quantity) || quantity < 1 || quantity > 100) {
                return res.status(400).json({ success: false, message: "The cart contains an invalid product or quantity." });
            }
            quantities.set(id, (quantities.get(id) || 0) + quantity);
        }

        const products = await Product.find({
            _id: { $in: [...quantities.keys()] },
            isActive: true
        }).select("name category price shipping").lean();

        if (products.length !== quantities.size) {
            return res.status(409).json({ success: false, message: "One or more products in your cart are no longer available." });
        }

        const settings = await ShippingSettings.findById("shipping-settings").lean() || {};
        const rates = {
            local: { ...DEFAULT_TRANSPORT_RATES.local, ...(settings.transportRates?.local || {}) },
            train: { ...DEFAULT_TRANSPORT_RATES.train, ...(settings.transportRates?.train || {}) },
            air: { ...DEFAULT_TRANSPORT_RATES.air, ...(settings.transportRates?.air || {}) },
            surface: { ...DEFAULT_TRANSPORT_RATES.surface, ...(settings.transportRates?.surface || {}) }
        };
        const routing = { ...DEFAULT_ROUTING, ...(settings.shippingRouting || {}) };
        const profiles = settings.packagingProfiles || [];
        const aquaticItems = [];
        const standardGroups = new Map();
        let subtotal = 0;

        for (const product of products) {
            const quantity = quantities.get(String(product._id));
            if (!Number.isFinite(Number(product.price)) || Number(product.price) < 0) {
                return res.status(422).json({ success: false, message: `Invalid price for "${product.name}".` });
            }
            subtotal += Number(product.price) * quantity;

            const category = String(product.category || "").toLowerCase();
            const configuredType = product.shipping?.shippingType || "standard";
            const aquaticCategories = ["fish", "cichlid", "goldfish", "shrimp", "snail", "invertebrates", "other-invertebrates", "plants", "oscars", "corals"];
            const type = aquaticCategories.includes(category) && configuredType === "standard" ? "live_aquatic" : configuredType;

            if (type === "service") continue;
            if (type === "manual_quote") {
                return res.status(422).json({ success: false, message: "An item in your cart requires a manual shipping quotation. Please contact MIZUMI before checkout." });
            }

            if (type === "live_aquatic") {
                const perUnitGrossWeight = Number(product.shipping?.packageWeightKg);
                if (!(perUnitGrossWeight > 0)) {
                    return res.status(422).json({
                        success: false,
                        message: `Shipping estimate is unavailable for "${product.name}". Enter its packed fish + water + transport-bag gross weight in Add Product.`
                    });
                }
                aquaticItems.push({
                    productId: String(product._id),
                    name: product.name,
                    quantity,
                    perUnitGrossWeight,
                    requiresAirOnly: product.shipping?.requiresAirOnly === true
                });
                continue;
            }

            const profileId = product.shipping?.packagingProfileId || "";
            const profile = profiles.find(item => item.profileId === profileId && item.enabled !== false);
            const weight = Number(product.shipping?.packageWeightKg);
            const length = Number(profile?.lengthCm ?? product.shipping?.packageLengthCm);
            const width = Number(profile?.widthCm ?? product.shipping?.packageWidthCm);
            const height = Number(profile?.heightCm ?? product.shipping?.packageHeightCm);
            if (!(weight > 0) || !(length > 0) || !(width > 0) || !(height > 0)) {
                return res.status(422).json({
                    success: false,
                    message: `Shipping estimate is unavailable for "${product.name}". Add its package weight and dimensions in the product shipping settings.`
                });
            }
            const key = `standard:${profileId || product._id}`;
            const group = standardGroups.get(key) || {
                packageType: "standard",
                profile,
                actualWeightKg: 0,
                lengthCm: length,
                widthCm: width,
                heightCm: height,
                productNames: []
            };
            group.actualWeightKg += weight * quantity;
            group.lengthCm = Math.max(group.lengthCm, length);
            group.widthCm = Math.max(group.widthCm, width);
            group.heightCm = Math.max(group.heightCm, height);
            group.productNames.push(product.name);
            standardGroups.set(key, group);
        }

        const packages = [];
        let shippingFee = 0;
        let liveMethod = null;

        if (aquaticItems.length) {
            const hasLocalPinMatch = matchesPin(pin, routing.localPostalCodes, routing.localPostalCodePrefixes);
            const hasRegionalPinMatch = matchesPin(pin, [], routing.regionalPostalCodePrefixes);
            const routingHasExplicitMatch = hasLocalPinMatch || hasRegionalPinMatch;
            const requiresAirOnly = aquaticItems.some(item => item.requiresAirOnly);
            const needsPinLookup = !requiresAirOnly && (!routingHasExplicitMatch || (!hasLocalPinMatch && (routing.localDistricts || []).length > 0));
            const pinDetails = needsPinLookup ? await lookupIndianPin(pin) : null;
            if (!requiresAirOnly && !routingHasExplicitMatch && !pinDetails?.state) {
                return res.status(422).json({
                    success: false,
                    message: "We could not verify this PIN code for live-fish delivery. Check the PIN or contact MIZUMI for a manual serviceability check."
                });
            }

            liveMethod = resolveLiveShippingMethod({
                pin,
                stateName: pinDetails?.state || "",
                districtName: pinDetails?.district || "",
                routing,
                requiresAirOnly
            });
            if (rates[liveMethod]?.enabled === false) {
                if (liveMethod === "local" && rates.train.enabled !== false) liveMethod = "train";
                else if (rates.train.enabled === false && rates.air.enabled !== false) liveMethod = "air";
                else if (rates.air.enabled === false) {
                    return res.status(422).json({ success: false, message: "No configured live-fish delivery method is available for this PIN code." });
                }
            }

            const fishWeight = aquaticItems.reduce((sum, item) => sum + item.perUnitGrossWeight * item.quantity, 0);
            const fishItemCount = aquaticItems.reduce((sum, item) => sum + item.quantity, 0);
            const profile = chooseLivePackagingProfile(profiles, fishWeight, fishItemCount);
            if (!profile) {
                return res.status(422).json({
                    success: false,
                    message: "No enabled live-aquatic packaging box can safely hold this cart. Configure suitable Small, Medium or Large live-fish packaging profiles."
                });
            }

            const weatherSurcharge = settings.weatherPackaging?.extremeWeatherEnabled === true
                ? Number(settings.weatherPackaging.extremeWeatherSurcharge || 0) : 0;
            const remoteSurcharge = matchesPin(pin, routing.remotePostalCodes, routing.remotePostalCodePrefixes)
                ? Number(routing.remotePincodeSurcharge || 0) : 0;
            let quote;
            try {
                quote = calculateLiveShipping({
                    method: liveMethod,
                    actualWeightKg: fishWeight + Number(profile.tareWeightKg || 0),
                    dimensions: profile,
                    rate: rates[liveMethod],
                    packagingMaterialCost: Number(profile.materialCost || 0),
                    weatherSurcharge,
                    remoteSurcharge
                });
            } catch (error) {
                return res.status(422).json({ success: false, message: error.message });
            }

            shippingFee += quote.shippingFee;
            packages.push({
                packageType: "live_aquatic",
                deliveryMethod: liveMethod,
                deliveryLabel: defaultRouteLabel(liveMethod),
                productNames: aquaticItems.map(item => item.name),
                itemCount: fishItemCount,
                profileId: profile.profileId,
                packagingProfile: profile.name,
                lengthCm: Number(profile.lengthCm),
                widthCm: Number(profile.widthCm),
                heightCm: Number(profile.heightCm),
                packagingDimensionsCm: { length: profile.lengthCm, width: profile.widthCm, height: profile.heightCm },
                tareWeightKg: roundMoney(profile.tareWeightKg || 0),
                ...quote
            });
        }

        for (const group of standardGroups.values()) {
            if (rates.surface.enabled === true) {
                const actualWeightKg = group.actualWeightKg + Number(group.profile?.tareWeightKg || 0);
                let surfaceQuote;
                try {
                    surfaceQuote = calculateSurfaceShipping({
                        actualWeightKg,
                        dimensions: { lengthCm: group.lengthCm, widthCm: group.widthCm, heightCm: group.heightCm },
                        rate: rates.surface,
                        packagingMaterialCost: group.profile?.materialCost || 0
                    });
                } catch (error) {
                    return res.status(422).json({ success: false, message: error.message });
                }
                shippingFee += surfaceQuote.shippingFee;
                packages.push({
                    packageType: "standard",
                    deliveryMethod: "surface",
                    deliveryLabel: rates.surface.carrierLabel || "Standard surface courier",
                    productNames: group.productNames,
                    profileId: group.profile?.profileId || "",
                    packagingProfile: group.profile?.name || "",
                    lengthCm: group.lengthCm,
                    widthCm: group.widthCm,
                    heightCm: group.heightCm,
                    packagingDimensionsCm: { length: group.lengthCm, width: group.widthCm, height: group.heightCm },
                    ...surfaceQuote
                });
                continue;
            }

            const candidates = [];
            for (const service of settings.carrierServices || []) {
                if (service.enabled === false || service.acceptsStandardShipments === false) continue;
                const rate = findRateForPin(service, pin);
                if (!rate) continue;
                const volumetric = (group.lengthCm * group.widthCm * group.heightCm) / Number(service.volumetricDivisor || 5000);
                const actualWeightKg = group.actualWeightKg + Number(group.profile?.tareWeightKg || 0);
                const billable = roundBillableWeight(Math.max(actualWeightKg, volumetric), service);
                const courierCharge = roundMoney(Number(rate.baseRate || 0) +
                    Math.max(0, billable - Number(rate.baseWeightKg || 0)) * Number(rate.additionalRatePerKg || 0));
                candidates.push({ service, rate, volumetric, actualWeightKg, billable, courierCharge });
            }
            candidates.sort((a, b) => a.courierCharge - b.courierCharge);
            const selected = candidates[0];
            if (!selected) {
                return res.status(422).json({
                    success: false,
                    message: `No configured surface courier covers PIN ${pin} for your dry equipment shipment.`
                });
            }
            const packagingMaterialCost = roundMoney(group.profile?.materialCost || 0);
            const standardShipping = roundMoney(selected.courierCharge + packagingMaterialCost);
            shippingFee += standardShipping;
            packages.push({
                packageType: "standard",
                deliveryMethod: "surface",
                deliveryLabel: "Standard surface courier",
                carrierName: selected.service.carrierName,
                serviceName: selected.service.serviceName,
                serviceId: selected.service.serviceId,
                zoneCode: selected.rate.zoneCode,
                profileId: group.profile?.profileId || "",
                packagingProfile: group.profile?.name || "",
                lengthCm: group.lengthCm,
                widthCm: group.widthCm,
                heightCm: group.heightCm,
                packagingDimensionsCm: { length: group.lengthCm, width: group.widthCm, height: group.heightCm },
                productNames: group.productNames,
                actualWeightKg: roundMoney(selected.actualWeightKg),
                volumetricWeightKg: roundMoney(selected.volumetric),
                billableWeightKg: roundMoney(selected.billable),
                courierCharge: selected.courierCharge,
                packagingMaterialCost,
                shippingFee: standardShipping
            });
        }

        if (!packages.length) {
            return res.json({
                success: true,
                subtotal: roundMoney(subtotal),
                shippingFee: 0,
                total: roundMoney(subtotal),
                packages: [],
                deliveryMethod: "none",
                deliveryLabel: "No parcel delivery required",
                estimateOnly: true
            });
        }

        shippingFee = roundMoney(shippingFee);
        const deliveryMethods = [...new Set(packages.map(item => item.deliveryMethod))];
        const deliveryLabel = deliveryMethods.length === 1
            ? (packages[0].deliveryLabel || defaultRouteLabel(deliveryMethods[0]))
            : "Split delivery · Live fish + dry goods";
        const deliveryWindow = liveMethod === "local"
            ? "Same day / next day, subject to local courier availability"
            : liveMethod === "train"
                ? "Train-assisted delivery; transit estimate confirmed after dispatch planning"
                : liveMethod === "air"
                    ? "Air Cargo D2D; flight and last-mile availability confirmed before dispatch"
                    : "Courier transit estimate supplied by the selected carrier";

        return res.json({
            success: true,
            subtotal: roundMoney(subtotal),
            shippingFee,
            total: roundMoney(subtotal + shippingFee),
            deliveryMethod: deliveryMethods.length === 1 ? deliveryMethods[0] : "split",
            deliveryLabel,
            deliveryWindow,
            destination: { postalCode: pin, state: aquaticItems.length ? (await lookupIndianPin(pin))?.state || "" : "" },
            packages,
            estimateOnly: true,
            note: "Shipping is estimated from configured rates and saved package data. Final route and packed dimensions are checked before dispatch; MIZUMI handles normal estimation differences."
        });
    } catch (error) {
        console.error("Checkout shipping estimate error:", error);
        return res.status(500).json({ success: false, message: "Unable to estimate shipping right now." });
    }
};


export async function calculateCheckoutShippingQuote({ postalCode, items }) {
    let statusCode = 200;
    let payload = null;
    const response = {
        status(code) {
            statusCode = code;
            return this;
        },
        json(body) {
            payload = body;
            return body;
        }
    };
    await estimateCheckoutShipping({ body: { postalCode, items } }, response);
    if (statusCode < 200 || statusCode >= 300 || payload?.success !== true) {
        const error = new Error(payload?.message || "Unable to calculate shipping.");
        error.statusCode = statusCode;
        error.shippingQuote = payload;
        throw error;
    }
    return payload;
}
