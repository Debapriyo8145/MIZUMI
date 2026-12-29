(() => {
"use strict";

const API_URL = window.MIZUMI_API_BASE_URL;
const TOKEN_KEY = "mizumiAdminToken";
const EMAIL_KEY = "mizumiAdminEmail";
const token = sessionStorage.getItem(TOKEN_KEY);
const $ = id => document.getElementById(id);
const numberValue = id => {
    const value = Number($(id)?.value);
    return Number.isFinite(value) ? value : 0;
};
const escapeHTML = value => String(value ?? "").replace(/[&<>"']/g, character => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
})[character]);

if (!token) {
    window.location.replace("login.html");
    return;
}

const elements = {
    adminEmail: $("adminEmail"),
    sidebar: $("adminSidebar"),
    menuButton: $("mobileMenuButton"),
    backdrop: $("sidebarBackdrop"),
    logout: $("logoutButton"),
    shippingConfigSave: $("saveShippingConfigButton"),
    shippingConfigStatus: $("shippingConfigStatus"),
    shippingProfilesEditor: $("shippingPackagingProfilesEditor"),
    addShippingProfile: $("addShippingProfileButton")
};

const state = {
    shippingLiveProfiles: [],
    shippingOtherProfiles: [],
    packagingProfiles: []
};

const email = sessionStorage.getItem(EMAIL_KEY);
if (email && elements.adminEmail) elements.adminEmail.textContent = email;

async function apiRequest(endpoint, options = {}) {
    const response = await fetch(API_URL + endpoint, {
        ...options,
        headers: {
            ...(options.body ? { "Content-Type": "application/json" } : {}),
            Authorization: "Bearer " + token,
            Accept: "application/json",
            ...(options.headers || {})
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
            field("maxItems", "Maximum live items · Required", profile.maxItems ?? 1, "number", "1") +
            field("materialCost", "Box material cost (₹)", profile.materialCost) +
            '</div><label class="shipping-profile-enabled"><input type="checkbox" data-profile-field="enabled" ' +
            (profile.enabled !== false ? "checked" : "") + '> Enable this carton for automatic selection</label></article>';
    }).join("") || '<p class="product-muted-note">No live-fish packaging boxes configured.</p>';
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

async function loadShippingConfiguration() {
    elements.shippingConfigSave.disabled = true;
    elements.shippingConfigStatus.textContent = "Loading saved shipping configuration...";
    try {
        const data = await apiRequest("/shipping");
        const settings = data.settings || {};
        fillShippingRateFields(settings);

        const profiles = Array.isArray(settings.packagingProfiles) ? settings.packagingProfiles : [];
        state.shippingOtherProfiles = profiles
            .filter(profile => profile.profileType !== "live_aquatic")
            .map(profile => ({ ...profile }));
        state.shippingLiveProfiles = profiles
            .filter(profile => profile.profileType === "live_aquatic")
            .map(profile => ({ ...profile, maxItems: profile.maxItems ?? 1 }));
        if (!state.shippingLiveProfiles.length) {
            state.shippingLiveProfiles = defaultLivePackagingProfiles();
        }
        state.packagingProfiles = profiles;
        renderShippingPackagingProfiles();
        elements.shippingConfigStatus.textContent = "Saved shipping configuration loaded. Changes are not saved until you click Save shipping configuration.";
        elements.shippingConfigStatus.className = "shipping-config-status";
    } catch (error) {
        elements.shippingConfigStatus.textContent = error.message || "Unable to load shipping configuration.";
        elements.shippingConfigStatus.className = "shipping-config-status error";
    } finally {
        elements.shippingConfigSave.disabled = false;
    }
}

function openSidebar() {
    elements.sidebar?.classList.add("open");
    elements.backdrop?.classList.add("show");
    elements.menuButton?.setAttribute("aria-expanded", "true");
}
function closeSidebar() {
    elements.sidebar?.classList.remove("open");
    elements.backdrop?.classList.remove("show");
    elements.menuButton?.setAttribute("aria-expanded", "false");
}

elements.shippingConfigSave.addEventListener("click", saveShippingConfiguration);
elements.addShippingProfile.addEventListener("click", () => {
    const id = "live-box-" + Date.now();
    state.shippingLiveProfiles.push({
        profileId: id,
        name: "New live-fish box",
        profileType: "live_aquatic",
        lengthCm: 30,
        widthCm: 20,
        heightCm: 20,
        tareWeightKg: 0,
        materialCost: 0,
        maxGrossWeightKg: "",
        maxItems: 1,
        enabled: true
    });
    renderShippingPackagingProfiles();
});

elements.shippingProfilesEditor.addEventListener("click", event => {
    const button = event.target.closest("[data-remove-shipping-profile]");
    if (!button) return;
    state.shippingLiveProfiles.splice(Number(button.dataset.removeShippingProfile), 1);
    renderShippingPackagingProfiles();
});

elements.shippingProfilesEditor.addEventListener("input", event => {
    const row = event.target.closest("[data-profile-index]");
    const field = event.target.dataset.profileField;
    if (!row || field !== "name") return;
    const header = row.querySelector(".shipping-profile-editor-head strong");
    if (header) header.textContent = event.target.value.trim() || "Unnamed live-fish box";
});

elements.menuButton?.addEventListener("click", () => {
    if (elements.sidebar?.classList.contains("open")) closeSidebar();
    else openSidebar();
});
elements.backdrop?.addEventListener("click", closeSidebar);
elements.logout?.addEventListener("click", () => {
    sessionStorage.removeItem(TOKEN_KEY);
    sessionStorage.removeItem(EMAIL_KEY);
    window.location.replace("login.html");
});

loadShippingConfiguration();
})();
