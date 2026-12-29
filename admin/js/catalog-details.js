// =====================================================
// MIZUMI AQUATICS — SINGLE-PAGE PRODUCT DETAILS + PRICING
// =====================================================

const API_URL = window.MIZUMI_API_BASE_URL;
const TOKEN_KEY = "mizumiAdminToken";
const EMAIL_KEY = "mizumiAdminEmail";
const MAX_IMAGE_SIZE = 5 * 1024 * 1024;
const MAX_GALLERY_IMAGES = 8;
const ALLOWED_IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

const token = sessionStorage.getItem(TOKEN_KEY);
if (!token) window.location.replace("login.html");

const $ = id => document.getElementById(id);
const params = new URLSearchParams(window.location.search);
const requestedCategorySlug = params.get("category") || "";
const requestedProductId = params.get("id") || "";

const elements = {
    adminEmail: $("adminEmail"),
    sidebar: $("adminSidebar"),
    menuButton: $("mobileMenuButton"),
    sidebarBackdrop: $("sidebarBackdrop"),
    logout: $("logoutButton"),
    form: $("productForm"),
    alert: $("formAlert"),
    toast: $("productToast"),
    pageTitle: $("pageTitle"),
    productId: $("productId"),
    category: $("productCategory"),
    categoryPath: $("selectedCategoryPath"),
    name: $("productName"),
    sku: $("productSku"),
    stock: $("productStock"),
    tag: $("productTag"),
    description: $("productDescription"),
    specsTitle: $("specificationTitle"),
    specs: $("specificationFields"),
    noSpecs: $("noSpecificationFields"),
    shippingType: $("shippingType"),
    packagingProfile: $("packagingProfile"),
    packagingProfileWrap: $("packagingProfileWrap"),
    packageMeasurements: $("packageMeasurements"),
    packageWeightKg: $("packageWeightKg"),
    packageLengthCm: $("packageLengthCm"),
    packageWidthCm: $("packageWidthCm"),
    packageHeightCm: $("packageHeightCm"),
    shippingHint: $("shippingHint"),
    requiresAirOnly: $("requiresAirOnly"),
    packageWeightLabel: $("packageWeightLabel"),
    shippingConfigSave: $("saveShippingConfigButton"),
    shippingConfigStatus: $("shippingConfigStatus"),
    shippingProfilesEditor: $("shippingPackagingProfilesEditor"),
    addShippingProfile: $("addShippingProfileButton"),
    mainImageInput: $("mainImageInput"),
    mainImagePreview: $("mainImagePreview"),
    removeMainImage: $("removeMainImage"),
    galleryInput: $("galleryImagesInput"),
    existingGallery: $("existingGallery"),
    newGallery: $("newGalleryPreview"),
    galleryCount: $("galleryCount"),
    productCost: $("productCost"),
    packagingCost: $("packagingCost"),
    gstPercent: $("gstPercent"),
    websitePrice: $("websitePrice"),
    oldPrice: $("oldPrice"),
    websiteShippingCharge: $("websiteShippingCharge"),
    websiteHandlingFee: $("websiteHandlingFee"),
    websiteHandlingWrap: $("websiteHandlingWrap"),
    websitePaymentFeePercent: $("websitePaymentFeePercent"),
    websitePaymentFixedFee: $("websitePaymentFixedFee"),
    websiteActualShippingCost: $("websiteActualShippingCost"),
    websiteOtherCosts: $("websiteOtherCosts"),
    websiteResults: $("websitePricingResults"),
    marketplacePrice: $("marketplacePrice"),
    marketplaceShippingCharge: $("marketplaceShippingCharge"),
    marketplaceHandlingFee: $("marketplaceHandlingFee"),
    marketplaceHandlingWrap: $("marketplaceHandlingWrap"),
    marketplaceCommissionPercent: $("marketplaceCommissionPercent"),
    marketplaceFixedFee: $("marketplaceFixedFee"),
    marketplaceShippingDeduction: $("marketplaceShippingDeduction"),
    marketplaceCollectionFeePercent: $("marketplaceCollectionFeePercent"),
    marketplaceOtherDeductions: $("marketplaceOtherDeductions"),
    marketplaceTaxWithheld: $("marketplaceTaxWithheld"),
    marketplaceResults: $("marketplacePricingResults"),
    save: $("saveProductButton"),
    saveStatus: $("saveStatus")
};

const state = {
    categories: [],
    category: null,
    product: null,
    packagingProfiles: [],
    liveHandlingDefault: 0,
    mainImageFile: null,
    existingImage: "",
    removeExistingImage: false,
    existingGallery: [],
    removedGalleryIndices: new Set(),
    newGalleryFiles: [],
    saving: false,
    savedProductId: "",
    originalSpecifications: {},
    shippingLiveProfiles: [],
    shippingOtherProfiles: []
};

const adminEmail = sessionStorage.getItem(EMAIL_KEY);
if (adminEmail) elements.adminEmail.textContent = adminEmail;

function escapeHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, character => ({
        "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    })[character]);
}

function showAlert(message) {
    elements.alert.textContent = message;
    elements.alert.hidden = false;
    elements.alert.scrollIntoView({ block: "nearest", behavior: "smooth" });
}
function hideAlert() { elements.alert.hidden = true; elements.alert.textContent = ""; }

function showToast(message, type) {
    elements.toast.textContent = message;
    elements.toast.className = "product-details-toast show" + (type === "error" ? " error" : "");
    clearTimeout(showToast.timer);
    showToast.timer = setTimeout(() => { elements.toast.className = "product-details-toast"; }, 3800);
}

function money(value) {
    return new Intl.NumberFormat("en-IN", {
        style: "currency", currency: "INR", minimumFractionDigits: 2, maximumFractionDigits: 2
    }).format(Number.isFinite(Number(value)) ? Number(value) : 0);
}

function numberValue(id) {
    const raw = $(id).value.trim();
    if (raw === "") return 0;
    const number = Number(raw);
    return Number.isFinite(number) && number >= 0 ? number : 0;
}

function percentValue(id) {
    return Math.min(100, numberValue(id));
}

async function apiRequest(endpoint, options) {
    const requestOptions = options || {};
    const response = await fetch(API_URL + endpoint, {
        ...requestOptions,
        headers: {
            ...(requestOptions.body ? { "Content-Type": "application/json" } : {}),
            Authorization: "Bearer " + token,
            Accept: "application/json",
            ...(requestOptions.headers || {})
        }
    });
    const data = await response.json().catch(() => ({}));
    if (response.status === 401 || response.status === 403) {
        sessionStorage.removeItem(TOKEN_KEY);
        sessionStorage.removeItem(EMAIL_KEY);
        window.location.replace("login.html");
        throw new Error("Your admin session has expired. Please log in again.");
    }
    if (!response.ok || data.success === false) {
        throw new Error(data.message || "Request failed (" + response.status + ").");
    }
    return data;
}

async function uploadRequest(endpoint, formData) {
    const response = await fetch(API_URL + endpoint, {
        method: "POST",
        headers: { Authorization: "Bearer " + token },
        body: formData
    });
    const data = await response.json().catch(() => ({}));
    if (response.status === 401 || response.status === 403) {
        sessionStorage.removeItem(TOKEN_KEY);
        sessionStorage.removeItem(EMAIL_KEY);
        window.location.replace("login.html");
        throw new Error("Your admin session has expired. Please log in again.");
    }
    if (!response.ok || data.success !== true) {
        throw new Error(data.message || "Image upload failed (" + response.status + ").");
    }
    return data;
}

function categoryBySlug(slug) {
    return state.categories.find(category => category.slug === slug) || null;
}
function categoryPath(category) {
    if (!category) return "";
    return Array.isArray(category.path) ? category.path.join(" / ") : category.name;
}
function isLiveCategory(category) {
    if (!category) return false;
    const pathSlugs = Array.isArray(category.pathSlugs) ? category.pathSlugs : [category.slug];
    return pathSlugs.includes("fish") || pathSlugs.includes("invertebrates") ||
        pathSlugs.includes("plants") || category.slug === "oscars";
}
function defaultShippingType(category) {
    return isLiveCategory(category) ? "live_aquatic" : "standard";
}

function renderSpecifications(category, values) {
    elements.specs.innerHTML = "";
    const fields = Array.isArray(category.fields) ? category.fields.filter(field => field.visible !== false) : [];
    elements.specsTitle.textContent = (category.name || "Category") + " specifications";
    elements.noSpecs.hidden = fields.length > 0;

    fields.forEach(field => {
        const wrapper = document.createElement("div");
        wrapper.className = "product-dynamic-field";
        wrapper.dataset.specField = field.key;

        if (field.type === "checkbox") {
            const label = document.createElement("label");
            label.className = "product-checkbox-line";
            const input = document.createElement("input");
            input.type = "checkbox";
            input.dataset.specKey = field.key;
            input.dataset.specType = "checkbox";
            input.dataset.required = field.required ? "true" : "false";
            input.checked = values[field.key] === true;
            const text = document.createElement("span");
            text.textContent = field.placeholder || field.label;
            label.append(input, text);
            wrapper.append(label);
        } else {
            const label = document.createElement("label");
            label.textContent = field.label + (field.required ? " *" : "");
            const id = "spec_" + field.key;
            label.htmlFor = id;
            let input;
            if (field.type === "textarea") {
                input = document.createElement("textarea");
                input.rows = 3;
            } else if (field.type === "select") {
                input = document.createElement("select");
                const blank = document.createElement("option");
                blank.value = "";
                blank.textContent = "Choose an option";
                input.append(blank);
                (field.options || []).forEach(optionValue => {
                    const option = document.createElement("option");
                    option.value = optionValue;
                    option.textContent = optionValue;
                    input.append(option);
                });
            } else {
                input = document.createElement("input");
                input.type = field.type === "number" ? "number" : field.type === "date" ? "date" : "text";
                if (field.type === "number") {
                    input.step = "any";
                    if (field.minValue !== null && field.minValue !== undefined) input.min = field.minValue;
                    if (field.maxValue !== null && field.maxValue !== undefined) input.max = field.maxValue;
                } else {
                    input.maxLength = 2000;
                }
            }
            input.id = id;
            input.dataset.specKey = field.key;
            input.dataset.specType = field.type;
            input.dataset.required = field.required ? "true" : "false";
            input.value = values[field.key] === undefined || values[field.key] === null ? "" : String(values[field.key]);
            if (field.placeholder) input.placeholder = field.placeholder;

            if (field.unit) {
                const unitWrap = document.createElement("div");
                unitWrap.className = "product-unit-wrap";
                unitWrap.style.display = "grid";
                unitWrap.style.gridTemplateColumns = "minmax(0,1fr) auto";
                unitWrap.style.alignItems = "center";
                unitWrap.style.gap = "8px";
                const unit = document.createElement("span");
                unit.textContent = field.unit;
                unit.style.color = "var(--muted)";
                unit.style.fontSize = "11px";
                unitWrap.append(input, unit);
                wrapper.append(label, unitWrap);
            } else {
                wrapper.append(label, input);
            }
        }

        if (field.helpText) {
            const help = document.createElement("small");
            help.className = "product-dynamic-help";
            help.textContent = field.helpText;
            wrapper.append(help);
        }
        elements.specs.append(wrapper);
    });
}

function readSpecifications() {
    const result = { ...state.originalSpecifications };
    elements.specs.querySelectorAll("[data-spec-key]").forEach(input => {
        const key = input.dataset.specKey;
        result[key] = input.dataset.specType === "checkbox" ? input.checked : input.value.trim();
    });
    return result;
}

function validateSpecifications() {
    const inputs = Array.from(elements.specs.querySelectorAll("[data-spec-key]"));
    for (const input of inputs) {
        const required = input.dataset.required === "true";
        const type = input.dataset.specType;
        const field = input.closest(".product-dynamic-field");
        const label = field?.querySelector("label")?.textContent.replace("*", "").trim() || "This field";
        if (type === "checkbox") {
            if (required && !input.checked) throw new Error(label + " must be checked.");
            continue;
        }
        const raw = input.value.trim();
        if (!raw) {
            if (required) { input.focus(); throw new Error(label + " is required."); }
            continue;
        }
        if (type === "number") {
            const number = Number(raw);
            if (!Number.isFinite(number)) { input.focus(); throw new Error(label + " must be a valid number."); }
            if (input.min !== "" && number < Number(input.min)) { input.focus(); throw new Error(label + " must be at least " + input.min + "."); }
            if (input.max !== "" && number > Number(input.max)) { input.focus(); throw new Error(label + " must be no more than " + input.max + "."); }
        }
        if (type === "date" && Number.isNaN(Date.parse(raw))) { input.focus(); throw new Error(label + " must be a valid date."); }
    }
}

function renderPackagingProfiles(selectedId) {
    const type = elements.shippingType.value;
    const allowed = type === "live_aquatic" ? ["live_aquatic"]
        : type === "fragile" ? ["standard", "fragile"]
        : type === "oversized" ? ["standard", "oversized"]
        : ["standard"];
    const profiles = state.packagingProfiles.filter(profile =>
        profile.enabled !== false && allowed.includes(profile.profileType)
    );
    elements.packagingProfile.innerHTML = '<option value="">No default profile</option>' + profiles.map(profile =>
        '<option value="' + escapeHTML(profile.profileId) + '">' +
        escapeHTML(profile.name) + " — " + Number(profile.lengthCm) + " × " +
        Number(profile.widthCm) + " × " + Number(profile.heightCm) + " cm</option>"
    ).join("");
    elements.packagingProfile.value = selectedId || "";
}

const SHIPPING_RATE_DEFAULTS = {
    local: { enabled: true, flatFee: 150, packagingFee: 150, ratePerKg: 0, minChargeableKg: 0, billingSlabKg: 1, terminalHandlingFee: 0, lastMileD2dFee: 0, fuelSurchargePercent: 0, volumetricDivisor: 5000 },
    train: { enabled: true, ratePerKg: 6, minChargeableKg: 10, billingSlabKg: 10, packagingFee: 200, terminalHandlingFee: 150, lastMileD2dFee: 150, fuelSurchargePercent: 5, volumetricDivisor: 6000 },
    air: { enabled: true, ratePerKg: 140, minChargeableKg: 5, billingSlabKg: 1, packagingFee: 300, terminalHandlingFee: 400, lastMileD2dFee: 350, fuelSurchargePercent: 18, volumetricDivisor: 5000 },
    surface: { carrierLabel: "Standard surface courier", enabled: false, flatFee: 0, ratePerKg: 0, minChargeableKg: 1, billingSlabKg: 1, packagingFee: 0, terminalHandlingFee: 0, lastMileD2dFee: 0, fuelSurchargePercent: 0, volumetricDivisor: 5000 }
};

function defaultLivePackagingProfiles() {
    return [
        { profileId: "live-small", name: "Small thermocol box", profileType: "live_aquatic", lengthCm: 30, widthCm: 20, heightCm: 20, tareWeightKg: 0, materialCost: 0, maxGrossWeightKg: 0, maxItems: 1, enabled: true },
        { profileId: "live-medium", name: "Medium thermocol box", profileType: "live_aquatic", lengthCm: 45, widthCm: 30, heightCm: 30, tareWeightKg: 0, materialCost: 0, maxGrossWeightKg: 0, maxItems: 5, enabled: true }
    ];
}

function fillShippingRateFields(settings) {
    const rates = settings.transportRates || {};
    const routing = settings.shippingRouting || {};
    const weather = settings.weatherPackaging || {};
    const setValue = (id, value) => { const field = $(id); if (field) field.value = value ?? ""; };
    const setChecked = (id, value) => { const field = $(id); if (field) field.checked = value !== false; };
    setValue("shippingOriginHub", routing.originHub || "Ranaghat, Nadia, West Bengal");

    for (const mode of ["local", "train", "air", "surface"]) {
        const rate = { ...SHIPPING_RATE_DEFAULTS[mode], ...(rates[mode] || {}) };
        setChecked(mode + "Enabled", rate.enabled);
        if ($(mode + "CarrierLabel")) setValue(mode + "CarrierLabel", rate.carrierLabel || "Standard surface courier");
        for (const [key, idSuffix] of Object.entries({
            flatFee: "FlatFee", ratePerKg: "RatePerKg", minChargeableKg: "MinChargeableKg",
            billingSlabKg: "BillingSlabKg", packagingFee: "PackagingFee",
            terminalHandlingFee: "TerminalHandlingFee", lastMileD2dFee: "LastMileD2dFee",
            fuelSurchargePercent: "FuelSurchargePercent", volumetricDivisor: "VolumetricDivisor"
        })) {
            const id = mode + idSuffix;
            if ($(id)) setValue(id, rate[key]);
        }
    }

    const listText = value => Array.isArray(value) ? value.join("\n") : "";
    setValue("shippingLocalPincodes", listText(routing.localPostalCodes));
    setValue("shippingLocalDistricts", listText(routing.localDistricts || ["Nadia", "Kolkata", "Hooghly"]));
    setValue("shippingLocalPrefixes", listText(routing.localPostalCodePrefixes));
    setValue("shippingRegionalStates", listText(routing.regionalStates || ["West Bengal", "Odisha", "Bihar", "Jharkhand", "Assam"]));
    setValue("shippingRegionalPrefixes", listText(routing.regionalPostalCodePrefixes));
    setValue("shippingRemotePincodes", listText(routing.remotePostalCodes));
    setValue("shippingRemotePrefixes", listText(routing.remotePostalCodePrefixes));
    setValue("remotePincodeSurcharge", routing.remotePincodeSurcharge ?? 0);
    setChecked("extremeWeatherEnabled", weather.extremeWeatherEnabled === true);
    setValue("extremeWeatherSurcharge", weather.extremeWeatherSurcharge ?? 60);
}

function renderShippingPackagingProfiles() {
    if (!elements.shippingProfilesEditor) return;
    elements.shippingProfilesEditor.innerHTML = state.shippingLiveProfiles.map((profile, index) => {
        const field = (key, label, value, type = "number", step = "0.01") =>
            '<label class="product-form-field"><span>' + label + '</span><input type="' + type +
            '" data-profile-field="' + key + '" value="' + escapeHTML(value ?? "") +
            '"' + (type === "number" ? ' min="0" step="' + step + '"' : ' maxlength="80"') + '></label>';
        return '<article class="shipping-profile-editor-row" data-profile-index="' + index + '">' +
            '<div class="shipping-profile-editor-head"><strong>' + escapeHTML(profile.name || ("Live box " + (index + 1))) +
            '</strong><button type="button" class="shipping-profile-remove" data-remove-shipping-profile="' + index + '">Remove</button></div>' +
            '<div class="shipping-profile-field-grid">' +
            field("name", "Box name", profile.name, "text") +
            field("lengthCm", "Length (cm)", profile.lengthCm) +
            field("widthCm", "Width (cm)", profile.widthCm) +
            field("heightCm", "Height (cm)", profile.heightCm) +
            field("tareWeightKg", "Empty box tare (kg)", profile.tareWeightKg) +
            field("maxGrossWeightKg", "Maximum gross weight (kg) · Required", profile.maxGrossWeightKg) +
            field("maxItems", "Maximum live items · Required", profile.maxItems, "number", "1") +
            field("materialCost", "Box material cost (₹)", profile.materialCost) +
            '</div><label class="shipping-profile-enabled"><input type="checkbox" data-profile-field="enabled" ' +
            (profile.enabled !== false ? "checked" : "") + '> Enable this carton for automatic selection</label></article>';
    }).join("") || '<p class="product-muted-note">No live-fish packaging boxes configured.</p>';
}

function populateShippingConfiguration(settings) {
    fillShippingRateFields(settings);
    const profiles = Array.isArray(settings.packagingProfiles) ? settings.packagingProfiles : [];
    state.shippingOtherProfiles = profiles.filter(profile => profile.profileType !== "live_aquatic");
    state.shippingLiveProfiles = profiles.filter(profile => profile.profileType === "live_aquatic").map(profile => ({ ...profile }));
    if (!state.shippingLiveProfiles.length) state.shippingLiveProfiles = defaultLivePackagingProfiles();
    state.packagingProfiles = profiles;
    renderShippingPackagingProfiles();
    renderPackagingProfiles(elements.packagingProfile.value);
}

function readConfigList(id) {
    return $(id).value.split(/[\r\n,;]+/).map(value => value.trim()).filter(Boolean);
}

function readTransportRate(mode) {
    const defaults = SHIPPING_RATE_DEFAULTS[mode] || {};
    const read = (suffix, key) => $(mode + suffix) ? numberValue(mode + suffix) : Number(defaults[key] || 0);
    return {
        carrierLabel: $(mode + "CarrierLabel") ? $(mode + "CarrierLabel").value.trim() : (defaults.carrierLabel || ""),
        enabled: $(mode + "Enabled") ? $(mode + "Enabled").checked : defaults.enabled === true,
        flatFee: read("FlatFee", "flatFee"),
        ratePerKg: read("RatePerKg", "ratePerKg"),
        minChargeableKg: read("MinChargeableKg", "minChargeableKg"),
        billingSlabKg: read("BillingSlabKg", "billingSlabKg"),
        packagingFee: read("PackagingFee", "packagingFee"),
        terminalHandlingFee: read("TerminalHandlingFee", "terminalHandlingFee"),
        lastMileD2dFee: read("LastMileD2dFee", "lastMileD2dFee"),
        fuelSurchargePercent: read("FuelSurchargePercent", "fuelSurchargePercent"),
        volumetricDivisor: read("VolumetricDivisor", "volumetricDivisor")
    };
}

function readShippingPackagingProfiles() {
    const rows = Array.from(elements.shippingProfilesEditor.querySelectorAll("[data-profile-index]"));
    if (!rows.length) throw new Error("Add at least one live-fish packaging box.");
    return rows.map((row, index) => {
        const get = key => row.querySelector('[data-profile-field="' + key + '"]');
        const name = get("name").value.trim();
        const lengthCm = Number(get("lengthCm").value);
        const widthCm = Number(get("widthCm").value);
        const heightCm = Number(get("heightCm").value);
        const maxGrossWeightKg = Number(get("maxGrossWeightKg").value);
        const maxItems = Number(get("maxItems").value);
        const tareWeightKg = Number(get("tareWeightKg").value || 0);
        const materialCost = Number(get("materialCost").value || 0);
        if (!name || ![lengthCm, widthCm, heightCm, maxGrossWeightKg, maxItems].every(value => Number.isFinite(value) && value > 0) ||
            !Number.isInteger(maxItems)) {
            throw new Error("Packaging box " + (index + 1) + " needs a name, positive dimensions, maximum gross weight and whole-number item capacity.");
        }
        if (![tareWeightKg, materialCost].every(value => Number.isFinite(value) && value >= 0)) {
            throw new Error("Packaging tare weight and material cost cannot be negative.");
        }
        return {
            profileId: state.shippingLiveProfiles[index]?.profileId || ("live-box-" + Date.now() + "-" + index),
            name,
            profileType: "live_aquatic",
            lengthCm, widthCm, heightCm, tareWeightKg, materialCost, maxGrossWeightKg, maxItems,
            enabled: get("enabled").checked
        };
    });
}

async function saveShippingConfiguration() {
    if (!elements.shippingConfigSave || elements.shippingConfigSave.disabled) return;
    elements.shippingConfigSave.disabled = true;
    elements.shippingConfigSave.textContent = "Saving shipping rates...";
    elements.shippingConfigStatus.textContent = "Validating shipping rates and packaging profiles...";
    try {
        const shippingLiveProfiles = readShippingPackagingProfiles();
        const transportRates = {
            local: readTransportRate("local"),
            train: readTransportRate("train"),
            air: readTransportRate("air"),
            surface: readTransportRate("surface")
        };
        for (const [mode, rate] of Object.entries(transportRates)) {
            const numeric = [rate.flatFee, rate.ratePerKg, rate.minChargeableKg, rate.billingSlabKg,
                rate.packagingFee, rate.terminalHandlingFee, rate.lastMileD2dFee, rate.fuelSurchargePercent, rate.volumetricDivisor];
            if (numeric.some(value => !Number.isFinite(value) || value < 0) ||
                (mode !== "local" && rate.enabled && rate.billingSlabKg <= 0) ||
                (mode !== "local" && rate.enabled && rate.volumetricDivisor <= 0) ||
                rate.fuelSurchargePercent > 100 ||
                (mode === "local" && rate.enabled && rate.flatFee <= 0) ||
                ((mode === "train" || mode === "air") && rate.enabled && rate.ratePerKg <= 0) ||
                (mode === "surface" && rate.enabled && rate.flatFee + rate.ratePerKg <= 0)) {
                throw new Error("Check the " + mode + " shipping rates. Enabled delivery methods need a valid freight rate, non-negative fees and a valid billing setup.");
            }
        }
        const payload = {
            transportRates,
            shippingRouting: {
                originHub: $("shippingOriginHub").value.trim(),
                localPostalCodes: readConfigList("shippingLocalPincodes"),
                localDistricts: readConfigList("shippingLocalDistricts"),
                localPostalCodePrefixes: readConfigList("shippingLocalPrefixes"),
                regionalStates: readConfigList("shippingRegionalStates"),
                regionalPostalCodePrefixes: readConfigList("shippingRegionalPrefixes"),
                remotePostalCodes: readConfigList("shippingRemotePincodes"),
                remotePostalCodePrefixes: readConfigList("shippingRemotePrefixes"),
                remotePincodeSurcharge: numberValue("remotePincodeSurcharge")
            },
            weatherPackaging: {
                extremeWeatherEnabled: $("extremeWeatherEnabled").checked,
                extremeWeatherSurcharge: numberValue("extremeWeatherSurcharge")
            },
            packagingProfiles: [...state.shippingOtherProfiles, ...shippingLiveProfiles]
        };
        if (!payload.shippingRouting.originHub) throw new Error("Enter the shipping origin hub.");
        const result = await apiRequest("/shipping", { method: "PUT", body: JSON.stringify(payload) });
        state.shippingLiveProfiles = shippingLiveProfiles;
        state.packagingProfiles = result.settings?.packagingProfiles || payload.packagingProfiles;
        renderPackagingProfiles(elements.packagingProfile.value);
        elements.shippingConfigStatus.textContent = result.message || "Shipping configuration saved successfully.";
        elements.shippingConfigStatus.className = "shipping-config-status success";
    } catch (error) {
        elements.shippingConfigStatus.textContent = error.message || "Unable to save shipping configuration.";
        elements.shippingConfigStatus.className = "shipping-config-status error";
    } finally {
        elements.shippingConfigSave.disabled = false;
        elements.shippingConfigSave.textContent = "Save shipping configuration";
    }
}

function updateShippingUI() {
    const liveCategory = defaultShippingType(state.category) === "live_aquatic";
    Array.from(elements.shippingType.options).forEach(option => {
        if (["standard", "fragile", "oversized"].includes(option.value)) {
            option.hidden = liveCategory;
            option.disabled = liveCategory;
        }
    });
    if (liveCategory && ["standard", "fragile", "oversized"].includes(elements.shippingType.value)) {
        elements.shippingType.value = "live_aquatic";
    }
    const type = elements.shippingType.value;
    const isLive = type === "live_aquatic";
    const noProfile = type === "manual_quote" || type === "service";
    elements.packageWeightLabel.textContent = isLive
        ? "Gross fish + water + transport bag weight (kg / unit)"
        : "Packed parcel gross weight (kg)";
    elements.requiresAirOnly.disabled = !isLive;
    if (!isLive) elements.requiresAirOnly.checked = false;
    const needsParcelMeasurements = !isLive && !noProfile;
    elements.packageWeightKg.required = isLive || needsParcelMeasurements;
    elements.packageMeasurements.hidden = !needsParcelMeasurements;
    [elements.packageLengthCm, elements.packageWidthCm, elements.packageHeightCm].forEach(field => {
        field.required = needsParcelMeasurements;
    });
    elements.packagingProfileWrap.hidden = noProfile;
    elements.websiteHandlingWrap.hidden = !isLive;
    elements.marketplaceHandlingWrap.hidden = !isLive;

    if (!isLive) {
        elements.websiteHandlingFee.value = "0";
        elements.marketplaceHandlingFee.value = "0";
    } else if (!state.product) {
        if (numberValue("websiteHandlingFee") === 0) elements.websiteHandlingFee.value = String(state.liveHandlingDefault);
        if (numberValue("marketplaceHandlingFee") === 0) elements.marketplaceHandlingFee.value = String(state.liveHandlingDefault);
    }

    if (isLive) {
        elements.shippingHint.textContent = "Enter the gross weight per fish unit including fish, water and transport bag. Checkout combines cart quantities, adds the selected box tare, and calculates volumetric weight.";
    } else if (type === "manual_quote") {
        elements.shippingHint.textContent = "Final delivery cost and parcel details will be confirmed manually for each order.";
    } else if (type === "service") {
        elements.shippingHint.textContent = "This listing is a service and does not require parcel measurements.";
    } else {
        elements.shippingHint.textContent = "Required for standard parcel estimates. Enter the sealed parcel gross weight and all three outer dimensions in centimetres.";
    }
    renderPricing();
}

function readPricing() {
    const websiteBase = numberValue("websitePrice");
    const marketplaceRaw = $("marketplacePrice").value.trim();
    return {
        productCost: numberValue("productCost"),
        packagingCost: numberValue("packagingCost"),
        gstPercent: percentValue("gstPercent"),
        website: {
            sellingPriceBeforeGst: websiteBase,
            shippingCharge: numberValue("websiteShippingCharge"),
            handlingFee: elements.shippingType.value === "live_aquatic" ? numberValue("websiteHandlingFee") : 0,
            paymentFeePercent: percentValue("websitePaymentFeePercent"),
            paymentFixedFee: numberValue("websitePaymentFixedFee"),
            actualShippingCost: numberValue("websiteActualShippingCost"),
            otherCosts: numberValue("websiteOtherCosts")
        },
        marketplace: {
            sellingPriceBeforeGst: marketplaceRaw === "" ? websiteBase : Number(marketplaceRaw),
            shippingCharge: numberValue("marketplaceShippingCharge"),
            handlingFee: elements.shippingType.value === "live_aquatic" ? numberValue("marketplaceHandlingFee") : 0,
            commissionPercent: percentValue("marketplaceCommissionPercent"),
            fixedFee: numberValue("marketplaceFixedFee"),
            shippingDeduction: numberValue("marketplaceShippingDeduction"),
            collectionFeePercent: percentValue("marketplaceCollectionFeePercent"),
            otherDeductions: numberValue("marketplaceOtherDeductions"),
            taxWithheld: numberValue("marketplaceTaxWithheld")
        }
    };
}

function resultRow(label, value, kind) {
    return '<div class="pricing-result-row ' + (kind || "") + '"><span>' + escapeHTML(label) +
        '</span><strong>' + escapeHTML(value) + '</strong></div>';
}

function renderLiveProfitSummary() {
    const basePrice = numberValue("websitePrice");
    const gstRate = percentValue("gstPercent");
    const productCost = numberValue("productCost");
    const packagingCost = numberValue("packagingCost");
    const mrp = numberValue("oldPrice");
    const finalPrice = basePrice * (1 + gstRate / 100);
    const netProfit = basePrice - productCost - packagingCost;
    const margin = basePrice > 0 ? netProfit / basePrice * 100 : 0;
    const discount = mrp > 0 && finalPrice < mrp ? (mrp - finalPrice) / mrp * 100 : 0;

    const setText = (id, value) => {
        const node = document.getElementById(id);
        if (node) node.textContent = value;
    };
    setText("finalSellingPrice", money(finalPrice));
    setText("discountPercent", mrp > 0 && finalPrice < mrp ? discount.toFixed(1) + "%" : "—");
    setText("sidebarCustomerPrice", money(finalPrice));
    setText("sidebarNetProfit", money(netProfit));
    setText("sidebarProfitMargin", margin.toFixed(2) + "%");

    const profitNode = document.getElementById("sidebarNetProfit");
    if (profitNode) profitNode.classList.toggle("is-negative", netProfit < 0);
}

function renderPricing() {
    if (!elements.websiteResults) return;
    renderLiveProfitSummary();
    const pricing = readPricing();
    const gstPercent = pricing.gstPercent;
    const productCost = pricing.productCost;
    const packagingCost = pricing.packagingCost;

    const website = pricing.website;
    const websiteGST = website.sellingPriceBeforeGst * gstPercent / 100;
    const websiteItemTotal = website.sellingPriceBeforeGst + websiteGST;
    const websiteCustomerTotal = websiteItemTotal + website.shippingCharge + website.handlingFee;
    const websitePaymentFee = websiteCustomerTotal * website.paymentFeePercent / 100 + website.paymentFixedFee;
    const websiteSettlement = websiteCustomerTotal - websitePaymentFee;
    const websiteProfitRevenue = website.sellingPriceBeforeGst + website.shippingCharge + website.handlingFee;
    const websiteProfit = websiteProfitRevenue - productCost - packagingCost -
        website.actualShippingCost - website.otherCosts - websitePaymentFee;
    const websiteMargin = websiteProfitRevenue > 0 ? websiteProfit / websiteProfitRevenue * 100 : 0;

    elements.websiteResults.innerHTML =
        resultRow("Product price before GST", money(website.sellingPriceBeforeGst)) +
        resultRow("GST (" + gstPercent.toFixed(2) + "%)", money(websiteGST)) +
        resultRow("Product price shown on website", money(websiteItemTotal), "total") +
        resultRow("Shipping charged to customer", money(website.shippingCharge)) +
        (elements.shippingType.value === "live_aquatic" ? resultRow("Live handling fee", money(website.handlingFee)) : "") +
        resultRow("Estimated customer payment", money(websiteCustomerTotal), "total") +
        resultRow("Payment gateway deduction", "− " + money(websitePaymentFee)) +
        resultRow("Estimated bank settlement (includes GST)", money(websiteSettlement), "total") +
        resultRow("Profit before income tax", money(websiteProfit), "profit" + (websiteProfit < 0 ? " negative" : "")) +
        resultRow("Profit margin", websiteMargin.toFixed(2) + "%", "profit" + (websiteProfit < 0 ? " negative" : ""));

    const marketplace = pricing.marketplace;
    const marketplaceGST = marketplace.sellingPriceBeforeGst * gstPercent / 100;
    const marketplaceItemTotal = marketplace.sellingPriceBeforeGst + marketplaceGST;
    const marketplaceCustomerTotal = marketplaceItemTotal + marketplace.shippingCharge + marketplace.handlingFee;
    const commission = marketplace.sellingPriceBeforeGst * marketplace.commissionPercent / 100;
    const collectionFee = marketplaceCustomerTotal * marketplace.collectionFeePercent / 100;
    const marketplaceDeductions = commission + marketplace.fixedFee + marketplace.shippingDeduction +
        collectionFee + marketplace.otherDeductions;
    const marketplaceSettlement = marketplaceCustomerTotal - marketplaceDeductions - marketplace.taxWithheld;
    const marketplaceProfitRevenue = marketplace.sellingPriceBeforeGst + marketplace.shippingCharge + marketplace.handlingFee;
    // Tax withheld is shown as a payout deduction, not an expense, because it is a recoverable tax credit.
    const marketplaceProfit = marketplaceProfitRevenue - productCost - packagingCost -
        commission - marketplace.fixedFee - marketplace.shippingDeduction - collectionFee - marketplace.otherDeductions;
    const marketplaceMargin = marketplaceProfitRevenue > 0 ? marketplaceProfit / marketplaceProfitRevenue * 100 : 0;

    elements.marketplaceResults.innerHTML =
        resultRow("Product price before GST", money(marketplace.sellingPriceBeforeGst)) +
        resultRow("GST (" + gstPercent.toFixed(2) + "%)", money(marketplaceGST)) +
        resultRow("Product price shown on marketplace", money(marketplaceItemTotal), "total") +
        resultRow("Shipping charged to customer", money(marketplace.shippingCharge)) +
        (elements.shippingType.value === "live_aquatic" ? resultRow("Live handling fee", money(marketplace.handlingFee)) : "") +
        resultRow("Estimated customer payment", money(marketplaceCustomerTotal), "total") +
        resultRow("Commission", "− " + money(commission)) +
        resultRow("Fixed / closing fee", "− " + money(marketplace.fixedFee)) +
        resultRow("Shipping deduction", "− " + money(marketplace.shippingDeduction)) +
        resultRow("Collection / payment fee", "− " + money(collectionFee)) +
        resultRow("Other fee deductions", "− " + money(marketplace.otherDeductions)) +
        resultRow("TCS / TDS / tax withheld", "− " + money(marketplace.taxWithheld)) +
        resultRow("Estimated bank settlement", money(marketplaceSettlement), "total") +
        resultRow("Profit before income tax", money(marketplaceProfit), "profit" + (marketplaceProfit < 0 ? " negative" : "")) +
        resultRow("Profit margin", marketplaceMargin.toFixed(2) + "%", "profit" + (marketplaceProfit < 0 ? " negative" : ""));
}

function validateImages() {
    if (state.mainImageFile) {
        if (!ALLOWED_IMAGE_TYPES.has(state.mainImageFile.type)) throw new Error("Main image must be JPG, PNG or WEBP.");
        if (state.mainImageFile.size > MAX_IMAGE_SIZE) throw new Error("Main image must be 5 MB or smaller.");
    }
    if (state.existingGallery.length + state.newGalleryFiles.length > MAX_GALLERY_IMAGES) {
        throw new Error("A product can have up to 8 gallery images in total.");
    }
    state.newGalleryFiles.forEach((file, index) => {
        if (!ALLOWED_IMAGE_TYPES.has(file.type)) throw new Error("Gallery image " + (index + 1) + " must be JPG, PNG or WEBP.");
        if (file.size > MAX_IMAGE_SIZE) throw new Error("Each gallery image must be 5 MB or smaller.");
    });
}

function validateProductForm() {
    if (!state.category) throw new Error("Product category is unavailable. Go back and select a final category.");
    if (!requestedProductId && state.category.isLeaf !== true) throw new Error("Select a final-level category before creating a product.");
    if (!elements.name.value.trim()) { elements.name.focus(); throw new Error("Product name / variety is required."); }
    if (!elements.description.value.trim()) { elements.description.focus(); throw new Error("Product description is required."); }
    if (!elements.stock.value.trim() || !Number.isInteger(Number(elements.stock.value)) || Number(elements.stock.value) < 0) {
        elements.stock.focus(); throw new Error("Stock must be a non-negative whole number.");
    }
    if (elements.websitePrice.value.trim() === "" || !Number.isFinite(Number(elements.websitePrice.value)) || Number(elements.websitePrice.value) < 0) {
        elements.websitePrice.focus(); throw new Error("Enter a valid website selling price before GST.");
    }
    if (elements.oldPrice.value.trim() !== "") {
        const oldPrice = Number(elements.oldPrice.value);
        const currentPrice = Number(elements.websitePrice.value) * (1 + Number($("gstPercent").value || 0) / 100);
        if (!Number.isFinite(oldPrice) || oldPrice <= currentPrice) {
            elements.oldPrice.focus();
            throw new Error("MRP must be greater than the current customer-facing selling price (including GST).");
        }
    }
    if ($("gstPercent").value.trim() === "") {
        elements.gstPercent.focus();
        throw new Error("Enter the GST percentage for this product (enter 0 if GST does not apply).");
    }
    if ($("productCost").value.trim() === "") {
        elements.productCost.focus();
        throw new Error("Enter the product purchase / production cost (enter 0 if there is no purchase cost).");
    }
    if ($("gstPercent").value.trim() !== "" &&
        (!Number.isFinite(Number($("gstPercent").value)) || Number($("gstPercent").value) < 0 || Number($("gstPercent").value) > 100)) {
        elements.gstPercent.focus();
        throw new Error("GST percentage must be between 0 and 100.");
    }
    const pctIds = ["websitePaymentFeePercent", "marketplaceCommissionPercent", "marketplaceCollectionFeePercent"];
    pctIds.forEach(id => {
        if ($(id).value.trim() !== "" && (!Number.isFinite(Number($(id).value)) || Number($(id).value) < 0 || Number($(id).value) > 100)) {
            $(id).focus(); throw new Error("Fee percentages must be between 0 and 100.");
        }
    });
    const positiveIds = [
        "productCost","packagingCost","gstPercent","websitePrice","oldPrice","websiteShippingCharge","websiteHandlingFee",
        "websitePaymentFixedFee","websiteActualShippingCost","websiteOtherCosts","marketplacePrice",
        "marketplaceShippingCharge","marketplaceHandlingFee","marketplaceFixedFee","marketplaceShippingDeduction",
        "marketplaceOtherDeductions","marketplaceTaxWithheld"
    ];
    positiveIds.forEach(id => {
        const value = $(id).value.trim();
        if (value !== "" && (!Number.isFinite(Number(value)) || Number(value) < 0)) {
            $(id).focus(); throw new Error("Pricing values cannot be negative or invalid.");
        }
    });
    validateSpecifications();
    validateImages();

    const type = elements.shippingType.value;
    if (type === "live_aquatic" && (!elements.packageWeightKg.value.trim() ||
        !Number.isFinite(Number(elements.packageWeightKg.value)) || Number(elements.packageWeightKg.value) <= 0)) {
        elements.packageWeightKg.focus();
        throw new Error("Enter the gross fish + water + transport-bag weight per unit for live aquatic products.");
    }
    if (!["live_aquatic","manual_quote","service"].includes(type)) {
        const measurements = [elements.packageWeightKg, elements.packageLengthCm, elements.packageWidthCm, elements.packageHeightCm];
        const values = measurements.map(input => input.value.trim());
        if (values.some(value => !value)) {
            (measurements.find(input => !input.value.trim()) || elements.packageWeightKg).focus();
            throw new Error("Enter packed parcel gross weight and all three parcel dimensions for standard shipping.");
        }
        if (values.some(value => !Number.isFinite(Number(value)) || Number(value) <= 0)) {
            throw new Error("Packed weight and dimensions must all be greater than zero.");
        }
    }
}

function renderMainImage() {
    const previewUrl = state.mainImageFile ? URL.createObjectURL(state.mainImageFile) : state.existingImage;
    if (!previewUrl || state.removeExistingImage) {
        elements.mainImagePreview.hidden = true;
        elements.mainImagePreview.innerHTML = "";
        elements.removeMainImage.hidden = true;
        return;
    }
    elements.mainImagePreview.innerHTML = '<img src="' + escapeHTML(previewUrl) + '" alt="Main product image preview"><div><strong>' +
        escapeHTML(state.mainImageFile ? state.mainImageFile.name : "Current main image") + '</strong><small>' +
        (state.mainImageFile ? (state.mainImageFile.size / 1024 / 1024).toFixed(2) + " MB" : "Saved image") +
        '</small></div>';
    elements.mainImagePreview.hidden = false;
    elements.removeMainImage.hidden = false;
    if (state.mainImageFile) {
        const image = elements.mainImagePreview.querySelector("img");
        image.addEventListener("load", () => URL.revokeObjectURL(previewUrl), { once: true });
        image.addEventListener("error", () => URL.revokeObjectURL(previewUrl), { once: true });
    }
}

function renderGallery() {
    elements.galleryCount.textContent = (state.existingGallery.length + state.newGalleryFiles.length) + " / 8 images";
    elements.existingGallery.innerHTML = state.existingGallery.map((item, index) =>
        '<div class="product-gallery-thumb"><img src="' + escapeHTML(item.url) + '" alt="Saved gallery image ' + (index + 1) + '"><button type="button" data-remove-existing-gallery="' + index + '">Remove</button></div>'
    ).join("");
    elements.newGallery.innerHTML = state.newGalleryFiles.map((file, index) => {
        const url = URL.createObjectURL(file);
        return '<div class="product-gallery-thumb"><img src="' + escapeHTML(url) + '" alt="New gallery image ' + (index + 1) + '"><button type="button" data-remove-new-gallery="' + index + '">Remove</button></div>';
    }).join("");
    elements.newGallery.querySelectorAll("img").forEach(img => {
        const url = img.src;
        img.addEventListener("load", () => URL.revokeObjectURL(url), { once: true });
        img.addEventListener("error", () => URL.revokeObjectURL(url), { once: true });
    });
}

function getShippingPayload() {
    const type = elements.shippingType.value;
    const standardParcel = !["live_aquatic","manual_quote","service"].includes(type);
    return {
        shippingType: type,
        packageWeightKg: !["manual_quote", "service"].includes(type) && elements.packageWeightKg.value.trim() ? Number(elements.packageWeightKg.value) : null,
        packageLengthCm: standardParcel && elements.packageLengthCm.value.trim() ? Number(elements.packageLengthCm.value) : null,
        packageWidthCm: standardParcel && elements.packageWidthCm.value.trim() ? Number(elements.packageWidthCm.value) : null,
        packageHeightCm: standardParcel && elements.packageHeightCm.value.trim() ? Number(elements.packageHeightCm.value) : null,
        packagingProfileId: elements.packagingProfile.value || "",
        requiresAirOnly: type === "live_aquatic" && elements.requiresAirOnly.checked
    };
}

function getProductPayload() {
    const pricing = readPricing();
    const websiteItemPrice = pricing.website.sellingPriceBeforeGst * (1 + pricing.gstPercent / 100);
    return {
        name: elements.name.value.trim(),
        category: state.category.slug,
        // Category is the final-level category slug; do not store category names
        // or product varieties in the legacy free-text subcategory field.
        subcategory: "",
        price: Math.round((websiteItemPrice + Number.EPSILON) * 100) / 100,
        oldPrice: elements.oldPrice.value.trim() === "" ? null : Number(elements.oldPrice.value),
        stock: Number(elements.stock.value),
        tag: elements.tag.value.trim(),
        description: elements.description.value.trim(),
        image: state.removeExistingImage ? "" : state.existingImage,
        specifications: readSpecifications(),
        shipping: getShippingPayload(),
        pricing
    };
}

async function saveProduct(event) {
    event.preventDefault();
    if (state.saving) return;
    hideAlert();

    try { validateProductForm(); }
    catch (error) { showAlert(error.message); return; }

    state.saving = true;
    elements.save.disabled = true;
    elements.save.textContent = "Saving...";
    elements.saveStatus.textContent = "Saving product details and photographs...";

    const productId = state.savedProductId || elements.productId.value;
    const isEditing = Boolean(productId);
    const method = isEditing ? "PUT" : "POST";
    const endpoint = isEditing ? "/products/" + encodeURIComponent(productId) : "/products";
    const payload = getProductPayload();
    const uploadErrors = [];

    try {
        const result = await apiRequest(endpoint, { method, body: JSON.stringify(payload) });
        const savedId = result.product?._id || productId;
        if (!savedId) throw new Error("The product was saved, but no product ID was returned.");

        state.savedProductId = savedId;
        elements.productId.value = savedId;
        if (!isEditing) {
            const nextUrl = "catalog-details.html?id=" + encodeURIComponent(savedId);
            window.history.replaceState({}, "", nextUrl);
        }

        if (state.mainImageFile) {
            try {
                const formData = new FormData();
                formData.append("image", state.mainImageFile);
                const upload = await uploadRequest("/products/" + encodeURIComponent(savedId) + "/image", formData);
                state.existingImage = upload.image || state.existingImage;
                state.mainImageFile = null;
                elements.mainImageInput.value = "";
                state.removeExistingImage = false;
                renderMainImage();
            } catch (error) { uploadErrors.push("Main image: " + error.message); }
        } else if (state.removeExistingImage) {
            state.existingImage = "";
            state.removeExistingImage = false;
            renderMainImage();
        }

        const removeIndices = Array.from(state.removedGalleryIndices).sort((a,b)=>b-a);
        for (const originalIndex of removeIndices) {
            try {
                await apiRequest("/products/" + encodeURIComponent(savedId) + "/gallery/" + originalIndex, { method:"DELETE" });
            } catch (error) { uploadErrors.push("Removing a saved gallery photo: " + error.message); }
        }
        state.removedGalleryIndices.clear();

        // Re-read the saved gallery so failed deletions remain visible and later retries use current indexes.
        if (removeIndices.length) {
            try {
                const latestProduct = await apiRequest("/products/" + encodeURIComponent(savedId));
                state.existingGallery = (latestProduct.product?.gallery || []).map((url,index)=>({url,originalIndex:index}));
                renderGallery();
            } catch (error) {
                uploadErrors.push("Refreshing saved gallery: " + error.message);
            }
        }

        if (state.newGalleryFiles.length) {
            try {
                const formData = new FormData();
                state.newGalleryFiles.forEach(file => formData.append("images", file));
                const upload = await uploadRequest("/products/" + encodeURIComponent(savedId) + "/gallery", formData);
                state.existingGallery = (upload.gallery || []).map((url,index)=>({url,originalIndex:index}));
                state.newGalleryFiles = [];
                elements.galleryInput.value = "";
                renderGallery();
            } catch (error) { uploadErrors.push("Gallery images: " + error.message); }
        }

        if (uploadErrors.length) {
            elements.save.textContent = "Save changes";
            elements.saveStatus.textContent = "Product details are saved. Fix the photo issue and save again if needed.";
            showAlert("Product details were saved, but some image operations need attention: " + uploadErrors.join(" · "));
            showToast("Product saved with image warnings.", "error");
            return;
        }

        showToast(isEditing ? "Product updated successfully." : "Product created successfully.");
        elements.saveStatus.textContent = "Saved successfully.";
        window.location.href = "/admin/products.html";
    } catch (error) {
        showAlert(error.message);
        elements.saveStatus.textContent = "The product was not saved.";
    } finally {
        state.saving = false;
        elements.save.disabled = false;
        if (elements.save.textContent === "Saving...") elements.save.textContent = state.savedProductId ? "Save changes" : "Save product";
    }
}

function populateForm(product) {
    state.product = product || null;
    state.savedProductId = product?._id || "";
    elements.productId.value = product?._id || "";
    elements.pageTitle.innerHTML = product ? "Edit product<span>.</span>" : "Product details<span>.</span>";
    elements.save.textContent = product ? "Save changes" : "Save product";
    elements.name.value = product?.name || "";
    elements.sku.value = product?.sku || "";
    elements.stock.value = product?.stock ?? 0;
    elements.tag.value = product?.tag || "";
    elements.description.value = product?.description || "";
    state.originalSpecifications = product?.specifications && typeof product.specifications === "object"
        ? { ...product.specifications } : {};
    renderSpecifications(state.category, state.originalSpecifications);

    const shipping = product?.shipping || {};
    elements.shippingType.value = shipping.shippingType || defaultShippingType(state.category);
    elements.requiresAirOnly.checked = shipping.requiresAirOnly === true;
    elements.packageWeightKg.value = shipping.packageWeightKg ?? "";
    elements.packageLengthCm.value = shipping.packageLengthCm ?? "";
    elements.packageWidthCm.value = shipping.packageWidthCm ?? "";
    elements.packageHeightCm.value = shipping.packageHeightCm ?? "";
    renderPackagingProfiles(shipping.packagingProfileId || "");
    state.existingImage = product?.image || "";
    state.removeExistingImage = false;
    elements.removeMainImage.hidden = !state.existingImage;
    elements.mainImageInput.value = "";
    state.mainImageFile = null;
    renderMainImage();

    state.existingGallery = (product?.gallery || []).map((url,index)=>({url,originalIndex:index}));
    state.removedGalleryIndices.clear();
    state.newGalleryFiles = [];
    elements.galleryInput.value = "";
    renderGallery();

    const pricing = product?.pricing || {};
    const website = pricing.website || {};
    const marketplace = pricing.marketplace || {};
    const oldDisplayedPrice = Number(product?.price) || 0;
    const gst = Number(pricing.gstPercent) || 0;
    const fallbackBeforeTax = gst > 0 ? oldDisplayedPrice / (1 + gst / 100) : oldDisplayedPrice;

    elements.productCost.value = product ? (pricing.productCost ?? "") : "";
    elements.packagingCost.value = pricing.packagingCost ?? 0;
    elements.gstPercent.value = product ? (pricing.gstPercent ?? "") : "";
    elements.oldPrice.value = product?.oldPrice ?? "";
    elements.websitePrice.value = Number(website.sellingPriceBeforeGst) > 0 || oldDisplayedPrice === 0
        ? website.sellingPriceBeforeGst
        : fallbackBeforeTax;
    elements.websiteShippingCharge.value = website.shippingCharge ?? 0;
    elements.websiteHandlingFee.value = website.handlingFee ?? state.liveHandlingDefault;
    elements.websitePaymentFeePercent.value = website.paymentFeePercent ?? 0;
    elements.websitePaymentFixedFee.value = website.paymentFixedFee ?? 0;
    elements.websiteActualShippingCost.value = website.actualShippingCost ?? 0;
    elements.websiteOtherCosts.value = website.otherCosts ?? 0;

    elements.marketplacePrice.value = Number(marketplace.sellingPriceBeforeGst) > 0
        ? marketplace.sellingPriceBeforeGst
        : elements.websitePrice.value;
    elements.marketplaceShippingCharge.value = marketplace.shippingCharge ?? 0;
    elements.marketplaceHandlingFee.value = marketplace.handlingFee ?? state.liveHandlingDefault;
    elements.marketplaceCommissionPercent.value = marketplace.commissionPercent ?? 0;
    elements.marketplaceFixedFee.value = marketplace.fixedFee ?? 0;
    elements.marketplaceShippingDeduction.value = marketplace.shippingDeduction ?? 0;
    elements.marketplaceCollectionFeePercent.value = marketplace.collectionFeePercent ?? 0;
    elements.marketplaceOtherDeductions.value = marketplace.otherDeductions ?? 0;
    elements.marketplaceTaxWithheld.value = marketplace.taxWithheld ?? 0;

    updateShippingUI();
    renderPricing();
}

async function loadData() {
    try {
        const [categoryData, shippingData] = await Promise.all([
            apiRequest("/categories"),
            apiRequest("/shipping").catch(() => ({ settings: {} }))
        ]);
        state.categories = Array.isArray(categoryData.categories) ? categoryData.categories : [];
        state.packagingProfiles = Array.isArray(shippingData.settings?.packagingProfiles) ? shippingData.settings.packagingProfiles : [];
        state.liveHandlingDefault = Number(shippingData.settings?.liveAquatic?.specialHandlingFee) || 0;
        populateShippingConfiguration(shippingData.settings || {});

        let product = null;
        let categorySlug = requestedCategorySlug;
        if (requestedProductId) {
            const productData = await apiRequest("/products/" + encodeURIComponent(requestedProductId));
            product = productData.product;
            categorySlug = categorySlug || product?.category || "";
        }
        const category = categoryBySlug(categorySlug);
        if (!category) throw new Error("The selected product category could not be found. Return to category selection and try again.");
        if ((!product || category.slug !== product.category) && (category.isLeaf !== true || category.isAvailable === false)) {
            throw new Error("Only active final-level categories can receive new products. Please choose a final category.");
        }
        if (category.isAvailable === false && product) {
            showAlert("This product's category is inactive or has an inactive parent. You can still review it, but activate the category before creating new listings.");
        }
        state.category = category;
        elements.category.value = category.slug;
        elements.categoryPath.textContent = categoryPath(category);
    const changeCategoryLink = document.querySelector(".product-details-back");
    if (changeCategoryLink) {
        changeCategoryLink.href = requestedProductId
            ? "catalog-upload.html?edit=" + encodeURIComponent(requestedProductId)
            : "catalog-upload.html";
        changeCategoryLink.textContent = requestedProductId ? "← Change category" : "← Choose category";
    }
        populateForm(product);
    } catch (error) {
        showAlert(error.message);
        elements.save.disabled = true;
    }
}

function renderGalleryFromClick(event) {
    const removeExisting = event.target.closest("[data-remove-existing-gallery]");
    if (removeExisting) {
        const index = Number(removeExisting.dataset.removeExistingGallery);
        const [item] = state.existingGallery.splice(index, 1);
        if (item && Number.isInteger(item.originalIndex)) state.removedGalleryIndices.add(item.originalIndex);
        renderGallery();
        return;
    }
    const removeNew = event.target.closest("[data-remove-new-gallery]");
    if (removeNew) {
        state.newGalleryFiles.splice(Number(removeNew.dataset.removeNewGallery), 1);
        renderGallery();
    }
}

function addGalleryFiles(fileList) {
    const files = Array.from(fileList || []);
    if (!files.length) return;
    if (state.existingGallery.length + state.newGalleryFiles.length + files.length > MAX_GALLERY_IMAGES) {
        showAlert("A product can have up to 8 additional gallery images in total.");
        elements.galleryInput.value = "";
        return;
    }
    for (const file of files) {
        if (!ALLOWED_IMAGE_TYPES.has(file.type)) { showAlert("Gallery images must be JPG, PNG or WEBP."); elements.galleryInput.value = ""; return; }
        if (file.size > MAX_IMAGE_SIZE) { showAlert("Each gallery image must be 5 MB or smaller."); elements.galleryInput.value = ""; return; }
    }
    state.newGalleryFiles.push(...files);
    elements.galleryInput.value = "";
    hideAlert();
    renderGallery();
}

function setMainImage(file) {
    if (!file) return;
    if (!ALLOWED_IMAGE_TYPES.has(file.type)) { showAlert("Main image must be JPG, PNG or WEBP."); elements.mainImageInput.value = ""; return; }
    if (file.size > MAX_IMAGE_SIZE) { showAlert("Main image must be 5 MB or smaller."); elements.mainImageInput.value = ""; return; }
    state.mainImageFile = file;
    state.removeExistingImage = false;
    hideAlert();
    renderMainImage();
}

function openSidebar() {
    elements.sidebar.classList.add("open");
    elements.sidebarBackdrop.classList.add("show");
    elements.menuButton.setAttribute("aria-expanded", "true");
}
function closeSidebar() {
    elements.sidebar.classList.remove("open");
    elements.sidebarBackdrop.classList.remove("show");
    elements.menuButton.setAttribute("aria-expanded", "false");
}

elements.form.addEventListener("submit", saveProduct);
elements.mainImageInput.addEventListener("change", () => setMainImage(elements.mainImageInput.files[0]));
elements.removeMainImage.addEventListener("click", () => {
    if (state.mainImageFile) state.mainImageFile = null;
    else state.removeExistingImage = true;
    elements.mainImageInput.value = "";
    elements.removeMainImage.hidden = true;
    renderMainImage();
});
elements.galleryInput.addEventListener("change", () => addGalleryFiles(elements.galleryInput.files));
elements.existingGallery.addEventListener("click", renderGalleryFromClick);
elements.newGallery.addEventListener("click", renderGalleryFromClick);

elements.shippingType.addEventListener("change", () => {
    renderPackagingProfiles(elements.packagingProfile.value);
    updateShippingUI();
});
elements.packagingProfile.addEventListener("change", updateShippingUI);

elements.shippingConfigSave?.addEventListener("click", saveShippingConfiguration);
elements.addShippingProfile?.addEventListener("click", () => {
    const id = "live-box-" + Date.now();
    state.shippingLiveProfiles.push({
        profileId: id, name: "New live-fish box", profileType: "live_aquatic",
        lengthCm: 30, widthCm: 20, heightCm: 20, tareWeightKg: 0, materialCost: 0,
        maxGrossWeightKg: "", maxItems: "", enabled: true
    });
    renderShippingPackagingProfiles();
});
elements.shippingProfilesEditor?.addEventListener("click", event => {
    const button = event.target.closest("[data-remove-shipping-profile]");
    if (!button) return;
    state.shippingLiveProfiles.splice(Number(button.dataset.removeShippingProfile), 1);
    renderShippingPackagingProfiles();
});
elements.shippingProfilesEditor?.addEventListener("input", event => {
    const row = event.target.closest("[data-profile-index]");
    const field = event.target.dataset.profileField;
    if (!row || field !== "name") return;
    const header = row.querySelector(".shipping-profile-editor-head strong");
    if (header) header.textContent = event.target.value.trim() || "Unnamed live-fish box";
});

const pricingInputIds = [
    "productCost","packagingCost","gstPercent","websitePrice","websiteShippingCharge","websiteHandlingFee",
    "websitePaymentFeePercent","websitePaymentFixedFee","websiteActualShippingCost","websiteOtherCosts",
    "marketplacePrice","marketplaceShippingCharge","marketplaceHandlingFee","marketplaceCommissionPercent",
    "marketplaceFixedFee","marketplaceShippingDeduction","marketplaceCollectionFeePercent",
    "marketplaceOtherDeductions","marketplaceTaxWithheld"
];
pricingInputIds.forEach(id => {
    $(id).addEventListener("input", renderPricing);
    $(id).addEventListener("change", renderPricing);
});

elements.menuButton.addEventListener("click", () => {
    if (elements.sidebar.classList.contains("open")) closeSidebar();
    else openSidebar();
});
elements.sidebarBackdrop.addEventListener("click", closeSidebar);
elements.logout.addEventListener("click", () => {
    sessionStorage.removeItem(TOKEN_KEY);
    sessionStorage.removeItem(EMAIL_KEY);
    window.location.replace("login.html");
});

if (!requestedProductId && !requestedCategorySlug) {
    window.location.replace("catalog-upload.html");
} else {
    loadData();
}
