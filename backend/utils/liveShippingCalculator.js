const normalize = value => String(value || "").trim().toLowerCase();

export function matchesPin(pin, exactCodes = [], prefixes = []) {
    return exactCodes.some(value => String(value).trim() === pin) ||
        prefixes.some(value => {
            const prefix = String(value).trim();
            return prefix && pin.startsWith(prefix);
        });
}

export function selectLivePackagingProfile(profiles, grossFishWeightKg, itemCount) {
    const candidates = (profiles || [])
        .filter(profile => profile.enabled !== false && profile.profileType === "live_aquatic")
        .sort((a, b) => (Number(a.lengthCm) * Number(a.widthCm) * Number(a.heightCm)) -
            (Number(b.lengthCm) * Number(b.widthCm) * Number(b.heightCm)));
    return candidates.find(profile => {
        const maxGrossWeight = Number(profile.maxGrossWeightKg || 0);
        const maxItems = Number(profile.maxItems || 0);
        const totalGrossWeight = Number(grossFishWeightKg) + Number(profile.tareWeightKg || 0);
        return maxGrossWeight > 0 && maxItems > 0 &&
            totalGrossWeight <= maxGrossWeight && Number(itemCount) <= maxItems;
    }) || null;
}

export function resolveLiveShippingMethod({ pin, stateName, districtName, routing = {}, requiresAirOnly = false }) {
    if (requiresAirOnly) return "air";
    if (matchesPin(pin, routing.localPostalCodes, routing.localPostalCodePrefixes)) return "local";
    const localDistricts = (routing.localDistricts || []).map(normalize);
    if (districtName && localDistricts.includes(normalize(districtName))) return "local";
    if (matchesPin(pin, [], routing.regionalPostalCodePrefixes)) return "train";
    const regionalStates = (routing.regionalStates || []).map(normalize);
    if (stateName && regionalStates.includes(normalize(stateName))) return "train";
    return "air";
}

export function resolveAvailableLiveShippingMethod({ preferredMethod, rates = {}, requiresAirOnly = false }) {
    if (rates[preferredMethod]?.enabled !== false) return preferredMethod;
    if (requiresAirOnly) return null;
    const fallbacks = preferredMethod === "local"
        ? ["train", "air"]
        : preferredMethod === "train"
            ? ["air"]
            : [];
    return fallbacks.find(method => rates[method]?.enabled !== false) || null;
}

export function calculateSurfaceShipping({ actualWeightKg, dimensions, rate, packagingMaterialCost = 0 }) {
    const actual = Number(actualWeightKg);
    const length = Number(dimensions?.lengthCm);
    const width = Number(dimensions?.widthCm);
    const height = Number(dimensions?.heightCm);
    if (!(actual > 0) || !(length > 0) || !(width > 0) || !(height > 0)) {
        throw new Error("Dry parcel weight and dimensions must be greater than zero.");
    }
    const divisor = Math.max(1, Number(rate.volumetricDivisor) || 5000);
    const volumetric = (length * width * height) / divisor;
    const minimum = Math.max(0, Number(rate.minChargeableKg) || 0);
    const slab = Math.max(0.001, Number(rate.billingSlabKg) || 1);
    const billableWeightKg = Math.ceil((Math.max(actual, volumetric, minimum) - 1e-10) / slab) * slab;
    const baseFreight = Math.max(0, Number(rate.flatFee) || 0) +
        billableWeightKg * Math.max(0, Number(rate.ratePerKg) || 0);
    const packagingFee = Math.max(0, Number(rate.packagingFee) || 0) + Math.max(0, Number(packagingMaterialCost) || 0);
    const lastMileD2dFee = Math.max(0, Number(rate.lastMileD2dFee) || 0);
    const subtotal = baseFreight + packagingFee + lastMileD2dFee;
    const fuelSurcharge = subtotal * Math.min(100, Math.max(0, Number(rate.fuelSurchargePercent) || 0)) / 100;
    return {
        actualWeightKg: roundMoney(actual),
        volumetricWeightKg: roundMoney(volumetric),
        billableWeightKg: roundMoney(billableWeightKg),
        carrierLabel: String(rate.carrierLabel || "Surface courier"),
        baseFreight: roundMoney(baseFreight),
        packagingFee: roundMoney(packagingFee),
        lastMileD2dFee: roundMoney(lastMileD2dFee),
        fuelSurcharge: roundMoney(fuelSurcharge),
        shippingFee: roundMoney(subtotal + fuelSurcharge)
    };
}

const roundMoney = value => Math.round((Number(value) + Number.EPSILON) * 100) / 100;

export function calculateLiveShipping({ method, actualWeightKg, dimensions, rate, packagingMaterialCost = 0, weatherSurcharge = 0, remoteSurcharge = 0 }) {
    if (!["local", "train", "air"].includes(method)) throw new Error("Unsupported live shipping method.");
    const actual = Number(actualWeightKg);
    const length = Number(dimensions?.lengthCm);
    const width = Number(dimensions?.widthCm);
    const height = Number(dimensions?.heightCm);
    if (!(actual > 0) || !(length > 0) || !(width > 0) || !(height > 0)) {
        throw new Error("Live shipment weight and packaging dimensions must be greater than zero.");
    }

    const divisor = Math.max(1, Number(rate.volumetricDivisor) || (method === "air" ? 5000 : 6000));
    const volumetric = (length * width * height) / divisor;
    const minimum = Math.max(0, Number(rate.minChargeableKg) || 0);
    const slab = Math.max(0.001, Number(rate.billingSlabKg) || (method === "train" ? 10 : 1));
    const chargeableRaw = Math.max(actual, volumetric, minimum);
    const billableWeightKg = method === "local"
        ? roundMoney(chargeableRaw)
        : Math.ceil((chargeableRaw - 1e-10) / slab) * slab;
    const baseFreight = method === "local"
        ? Math.max(0, Number(rate.flatFee) || 0)
        : billableWeightKg * Math.max(0, Number(rate.ratePerKg) || 0);
    const packagingFee = Math.max(0, Number(rate.packagingFee) || 0) + Math.max(0, Number(packagingMaterialCost) || 0) + Math.max(0, Number(weatherSurcharge) || 0);
    const terminalHandlingFee = Math.max(0, Number(rate.terminalHandlingFee) || 0);
    const lastMileD2dFee = Math.max(0, Number(rate.lastMileD2dFee) || 0);
    const remotePincodeSurcharge = Math.max(0, Number(remoteSurcharge) || 0);
    const subtotal = baseFreight + packagingFee + terminalHandlingFee + lastMileD2dFee + remotePincodeSurcharge;
    const fuelSurcharge = subtotal * Math.min(100, Math.max(0, Number(rate.fuelSurchargePercent) || 0)) / 100;
    const shippingFee = roundMoney(subtotal + fuelSurcharge);

    return {
        method,
        actualWeightKg: roundMoney(actual),
        volumetricWeightKg: roundMoney(volumetric),
        chargeableWeightKg: roundMoney(Math.max(actual, volumetric)),
        billableWeightKg: roundMoney(billableWeightKg),
        volumetricDivisor: divisor,
        baseFreight: roundMoney(baseFreight),
        packagingFee: roundMoney(packagingFee),
        terminalHandlingFee: roundMoney(terminalHandlingFee),
        lastMileD2dFee: roundMoney(lastMileD2dFee),
        remotePincodeSurcharge: roundMoney(remotePincodeSurcharge),
        fuelSurcharge: roundMoney(fuelSurcharge),
        fuelSurchargePercent: Math.min(100, Math.max(0, Number(rate.fuelSurchargePercent) || 0)),
        subtotal: roundMoney(subtotal),
        shippingFee
    };
}
