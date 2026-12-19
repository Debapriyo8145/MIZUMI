import Product from "../models/Product.js";
import ShippingSettings from "../models/ShippingSettings.js";

const roundMoney = value => Math.round((value + Number.EPSILON) * 100) / 100;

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
    // If no PIN mapping is configured at all, use the service's first rate.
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

        const settings = await ShippingSettings.findById("shipping-settings").lean();
        if (!settings?.carrierServices?.some(service => service.enabled !== false)) {
            return res.status(503).json({ success: false, message: "Shipping rates are not configured yet. Please contact MIZUMI Aquatics." });
        }

        const profiles = settings.packagingProfiles || [];
        const groups = new Map();
        let subtotal = 0;

        for (const product of products) {
            const quantity = quantities.get(String(product._id));
            if (!Number.isFinite(Number(product.price)) || Number(product.price) < 0) {
                return res.status(422).json({ success: false, message: `Invalid price for "${product.name}".` });
            }
            subtotal += Number(product.price) * quantity;
            const category = String(product.category || "").toLowerCase();
            const aquaticCategories = ["fish", "cichlid", "goldfish", "shrimp", "snail", "invertebrates", "other-invertebrates", "plants", "oscars"];
            const configuredType = product.shipping?.shippingType || "standard";
            const type = aquaticCategories.includes(category) && configuredType === "standard"
                ? "live_aquatic" : configuredType;

            if (type === "service") continue;
            if (type === "manual_quote") {
                return res.status(422).json({ success: false, message: "An item in your cart requires a manual shipping quotation. Please contact MIZUMI before checkout." });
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

            const key = `${type}:${profileId || product._id}`;
            const group = groups.get(key) || {
                packageType: type === "live_aquatic" ? "live_aquatic" : "standard",
                shippingType: type,
                profile,
                actualWeightKg: 0,
                lengthCm: length,
                widthCm: width,
                heightCm: height,
                materialCost: Number(profile?.materialCost || 0)
            };
            group.actualWeightKg += weight * quantity;
            group.lengthCm = Math.max(group.lengthCm, length);
            group.widthCm = Math.max(group.widthCm, width);
            group.heightCm = Math.max(group.heightCm, height);
            groups.set(key, group);
        }

        if (!groups.size) {
            return res.json({ success: true, subtotal: roundMoney(subtotal), shippingFee: 0, total: roundMoney(subtotal), packages: [], note: "No parcel shipping is required for these items." });
        }

        const packages = [];
        let courierTotal = 0;
        let packagingTotal = 0;

        for (const group of groups.values()) {
            const candidates = [];
            for (const service of settings.carrierServices || []) {
                if (service.enabled === false) continue;
                if (group.packageType === "live_aquatic" && service.acceptsLiveAquatic !== true) continue;
                if (group.packageType === "standard" && service.acceptsStandardShipments === false) continue;

                const rate = findRateForPin(service, pin);
                if (!rate) continue;

                const volumetric = (group.lengthCm * group.widthCm * group.heightCm) / Number(service.volumetricDivisor || 5000);
                const rawChargeable = Math.max(group.actualWeightKg + Number(group.profile?.tareWeightKg || 0), volumetric);
                const billable = roundBillableWeight(rawChargeable, service);
                const courierCharge = roundMoney(Number(rate.baseRate || 0) +
                    Math.max(0, billable - Number(rate.baseWeightKg || 0)) * Number(rate.additionalRatePerKg || 0));

                candidates.push({ service, rate, volumetric, rawChargeable, billable, courierCharge });
            }

            candidates.sort((a, b) => a.courierCharge - b.courierCharge);
            const selected = candidates[0];
            if (!selected) {
                return res.status(422).json({
                    success: false,
                    message: `No configured courier service covers PIN ${pin} for ${group.packageType === "live_aquatic" ? "live aquatic" : "standard"} shipments.`
                });
            }

            const materialCost = roundMoney(group.materialCost);
            courierTotal += selected.courierCharge;
            packagingTotal += materialCost;
            packages.push({
                packageType: group.packageType,
                carrierName: selected.service.carrierName,
                serviceName: selected.service.serviceName,
                zoneCode: selected.rate.zoneCode,
                actualWeightKg: roundMoney(group.actualWeightKg + Number(group.profile?.tareWeightKg || 0)),
                volumetricWeightKg: roundMoney(selected.volumetric),
                billableWeightKg: roundMoney(selected.billable),
                courierCharge: selected.courierCharge,
                packagingMaterialCost: materialCost
            });
        }

        const hasLiveAquatic = packages.some(item => item.packageType === "live_aquatic");
        const specialHandlingFee = hasLiveAquatic
            ? roundMoney(Number(settings.liveAquatic?.specialHandlingFee || 0)) : 0;
        const courierCost = roundMoney(courierTotal);
        const packagingMaterialCost = roundMoney(packagingTotal);
        const shippingFee = roundMoney(courierCost + packagingMaterialCost + specialHandlingFee);

        return res.json({
            success: true,
            subtotal: roundMoney(subtotal),
            shippingFee,
            total: roundMoney(subtotal + shippingFee),
            breakdown: { courierCost, packagingMaterialCost, specialHandlingFee },
            packages,
            estimateOnly: true,
            note: "Estimated from saved product and packaging data. MIZUMI will absorb any difference from the final packed shipment cost."
        });
    } catch (error) {
        console.error("Checkout shipping estimate error:", error);
        return res.status(500).json({ success: false, message: "Unable to estimate shipping right now." });
    }
};
