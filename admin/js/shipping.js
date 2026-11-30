(() => {
    "use strict";
    const API_URL = "http://localhost:5000/api/v1";
    const TOKEN_KEY = "mizumiAdminToken";
    const EMAIL_KEY = "mizumiAdminEmail";
    const token = sessionStorage.getItem(TOKEN_KEY);
    if (!token) { window.location.replace("login.html"); return; }

    const $ = id => document.getElementById(id);
    const form = $("shippingSettingsForm");
    const profilesList = $("packagingProfilesList");
    const servicesList = $("carrierServicesList");
    const saveButton = $("saveShippingButton");
    const saveTop = $("saveShippingTop");
    const saveMessage = $("shippingSaveMessage");

    const escapeHTML = value => String(value ?? "").replace(/[&<>"']/g, char => ({
        "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;"
    }[char]));
    const numberValue = (value, label, allowZero = true) => {
        const number = Number(value);
        if (value === "" || !Number.isFinite(number) || number < (allowZero ? 0 : Number.EPSILON)) throw new Error(`Enter a valid ${label}.`);
        return number;
    };
    const makeId = prefix => `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2,9)}`;

    function setPolicyDays(group, selected = []) {
        document.querySelectorAll(`[data-day-group="${group}"] input[type="checkbox"]`).forEach(input => {
            input.checked = selected.includes(input.value);
        });
    }

    function getPolicyDays(group) {
        return Array.from(document.querySelectorAll(`[data-day-group="${group}"] input[type="checkbox"]:checked`))
            .map(input => input.value);
    }

    function loadPolicyBlock(prefix, group, policy = {}, isLive = false) {
        const ids = {
            enabled: prefix + "PolicyEnabled",
            processingDaysMin: prefix + "ProcessingMin",
            processingDaysMax: prefix + "ProcessingMax",
            transitDaysMin: prefix + "TransitMin",
            transitDaysMax: prefix + "TransitMax",
            coverageNote: prefix + "Coverage",
            policyText: prefix + "Policy"
        };
        $(ids.enabled).checked = policy.enabled === true;
        $(ids.processingDaysMin).value = policy.processingDaysMin ?? 0;
        $(ids.processingDaysMax).value = policy.processingDaysMax ?? 0;
        $(ids.transitDaysMin).value = policy.transitDaysMin ?? 0;
        $(ids.transitDaysMax).value = policy.transitDaysMax ?? 0;
        $(ids.coverageNote).value = policy.coverageNote || "";
        $(ids.policyText).value = policy.policyText || "";
        setPolicyDays(group, policy.dispatchDays || []);
        if (isLive) {
            $("liveWeatherHold").checked = policy.weatherHoldEnabled !== false;
            $("liveWeatherNotice").value = policy.weatherDelayNotice || "";
            $("liveArrivalPolicy").value = policy.liveArrivalPolicy || "";
        }
    }

    function collectPolicyBlock(prefix, group, isLive = false) {
        const policy = {
            enabled: $(prefix + "PolicyEnabled").checked,
            processingDaysMin: numberValue($(prefix + "ProcessingMin").value || 0, "minimum processing days"),
            processingDaysMax: numberValue($(prefix + "ProcessingMax").value || 0, "maximum processing days"),
            transitDaysMin: numberValue($(prefix + "TransitMin").value || 0, "minimum transit days"),
            transitDaysMax: numberValue($(prefix + "TransitMax").value || 0, "maximum transit days"),
            dispatchDays: getPolicyDays(group),
            coverageNote: $(prefix + "Coverage").value.trim(),
            policyText: $(prefix + "Policy").value.trim()
        };
        if (isLive) {
            policy.weatherHoldEnabled = $("liveWeatherHold").checked;
            policy.weatherDelayNotice = $("liveWeatherNotice").value.trim();
            policy.liveArrivalPolicy = $("liveArrivalPolicy").value.trim();
        }
        return policy;
    }

    async function apiRequest(path, options = {}) {
        const response = await fetch(`${API_URL}${path}`, {
            ...options,
            headers: { ...(options.body ? { "Content-Type": "application/json" } : {}), Authorization: `Bearer ${token}`, Accept: "application/json", ...options.headers }
        });
        const data = await response.json().catch(() => ({}));
        if (response.status === 401 || response.status === 403) {
            sessionStorage.removeItem(TOKEN_KEY); sessionStorage.removeItem(EMAIL_KEY); window.location.replace("login.html");
            throw new Error("Your admin session has expired.");
        }
        if (!response.ok || data.success === false) throw new Error(data.message || `Request failed (${response.status}).`);
        return data;
    }

    function profileCard(profile = {}) {
        const card = document.createElement("article");
        card.className = "shipping-item-card"; card.dataset.profileCard = "";
        card.innerHTML = `
            <div class="shipping-item-header"><strong>${escapeHTML(profile.name || "New package profile")}</strong><button type="button" class="shipping-remove-button" data-remove-profile>Remove</button></div>
            <input type="hidden" data-profile-id value="${escapeHTML(profile.profileId || makeId("box"))}">
            <div class="shipping-fields-grid">
                <div><label>Profile name</label><input data-profile-name maxlength="80" required value="${escapeHTML(profile.name || "")}" placeholder="e.g. Medium thermocol box"></div>
                <div><label>Packaging type</label><select data-profile-type>
                    <option value="standard" ${profile.profileType === "standard" ? "selected" : ""}>Standard</option>
                    <option value="fragile" ${profile.profileType === "fragile" ? "selected" : ""}>Fragile</option>
                    <option value="live_aquatic" ${profile.profileType === "live_aquatic" ? "selected" : ""}>Live aquatic / thermocol</option>
                    <option value="oversized" ${profile.profileType === "oversized" ? "selected" : ""}>Oversized</option>
                </select></div>
                <div><label>External length (cm)</label><input data-profile-length type="number" min="0.1" step="0.1" required value="${profile.lengthCm ?? ""}"></div>
                <div><label>External width (cm)</label><input data-profile-width type="number" min="0.1" step="0.1" required value="${profile.widthCm ?? ""}"></div>
                <div><label>External height (cm)</label><input data-profile-height type="number" min="0.1" step="0.1" required value="${profile.heightCm ?? ""}"></div>
                <div><label>Empty box / tare weight (kg)</label><input data-profile-tare type="number" min="0" step="0.001" value="${profile.tareWeightKg ?? 0}"></div>
                <div><label>Packaging material cost (₹)</label><input data-profile-cost type="number" min="0" step="0.01" value="${profile.materialCost ?? 0}"></div>
                <div><label>Maximum gross weight (kg, optional)</label><input data-profile-max type="number" min="0" step="0.001" value="${profile.maxGrossWeightKg ?? 0}"></div>
            </div>
            <label class="shipping-boolean"><input data-profile-enabled type="checkbox" ${profile.enabled === false ? "" : "checked"}> Available for use</label>`;
        return card;
    }

    function zoneRow(rate = {}) {
        const row = document.createElement("div");
        row.className = "shipping-zone-row"; row.dataset.zoneRate = "";
        row.innerHTML = `
            <div><label>Zone code</label><input data-zone-code maxlength="24" value="${escapeHTML(rate.zoneCode || "")}" placeholder="e.g. ZONE_A"></div>
            <div><label>Zone name</label><input data-zone-name maxlength="80" value="${escapeHTML(rate.zoneName || "")}" placeholder="e.g. Local"></div>
            <div><label>Base weight (kg)</label><input data-zone-base-weight type="number" min="0" step="0.001" value="${rate.baseWeightKg ?? 0}"></div>
            <div><label>Base rate (₹)</label><input data-zone-base-rate type="number" min="0" step="0.01" value="${rate.baseRate ?? 0}"></div>
            <div><label>Additional ₹ / kg</label><input data-zone-additional type="number" min="0" step="0.01" value="${rate.additionalRatePerKg ?? 0}"></div>
            <div><label>Exact PIN codes (comma-separated)</label><input data-zone-pins value="${escapeHTML((rate.postalCodes || []).join(", "))}" placeholder="741201, 741202"></div>
            <div><label>PIN prefixes (comma-separated)</label><input data-zone-prefixes value="${escapeHTML((rate.postalCodePrefixes || []).join(", "))}" placeholder="700, 741"></div>
            <button type="button" class="shipping-zone-remove" data-remove-zone aria-label="Remove rate zone">×</button>`;
        return row;
    }

    function serviceCard(service = {}) {
        const card = document.createElement("article");
        card.className = "shipping-item-card"; card.dataset.serviceCard = "";
        card.innerHTML = `
            <div class="shipping-item-header"><strong>${escapeHTML(service.carrierName ? `${service.carrierName} — ${service.serviceName || "Service"}` : "New courier service")}</strong><button type="button" class="shipping-remove-button" data-remove-service>Remove</button></div>
            <input type="hidden" data-service-id value="${escapeHTML(service.serviceId || makeId("carrier"))}">
            <div class="shipping-fields-grid">
                <div><label>Courier company</label><input data-carrier-name maxlength="80" required value="${escapeHTML(service.carrierName || "")}" placeholder="e.g. Delhivery"></div>
                <div><label>Service name</label><input data-service-name maxlength="80" required value="${escapeHTML(service.serviceName || "")}" placeholder="e.g. Surface"></div>
                <div><label>Volumetric divisor</label><input data-divisor type="number" min="1" step="1" required value="${service.volumetricDivisor ?? 5000}"></div>
                <div><label>Minimum billable weight (kg)</label><input data-min-weight type="number" min="0" step="0.001" value="${service.minimumChargeableWeightKg ?? 0}"></div>
                <div><label>Billing increment (kg)</label><input data-increment type="number" min="0.001" step="0.001" required value="${service.billingIncrementKg ?? 0.5}"></div>
                <div><label>Rounding rule</label><select data-rounding>
                    <option value="ceil" ${(service.roundingMode || "ceil") === "ceil" ? "selected" : ""}>Round up</option>
                    <option value="nearest" ${service.roundingMode === "nearest" ? "selected" : ""}>Nearest increment</option>
                    <option value="exact" ${service.roundingMode === "exact" ? "selected" : ""}>No increment rounding</option>
                </select></div>
            </div>
            <div class="shipping-fields-grid two">
                <label class="shipping-boolean"><input data-accept-standard type="checkbox" ${service.acceptsStandardShipments === false ? "" : "checked"}> Accepts standard parcels</label>
                <label class="shipping-boolean"><input data-accept-live type="checkbox" ${service.acceptsLiveAquatic === true ? "checked" : ""}> Written approval to carry live aquatic stock</label>
            </div>
            <label class="shipping-boolean"><input data-service-enabled type="checkbox" ${service.enabled === false ? "" : "checked"}> Service is enabled</label>
            <div class="shipping-zones"><div class="shipping-zones-heading"><strong>Rate card by destination zone</strong><button type="button" class="shipping-small-button" data-add-zone>＋ Add zone rate</button></div><div data-zone-list></div><p><small>Base rate covers the base weight; additional rate applies to each extra kg above it.</small></p></div>`;
        const list = card.querySelector("[data-zone-list]");
        (Array.isArray(service.zoneRates) ? service.zoneRates : []).forEach(rate => list.appendChild(zoneRow(rate)));
        return card;
    }

    function renderProfiles(profiles = []) {
        profilesList.replaceChildren(); profiles.forEach(profile => profilesList.appendChild(profileCard(profile)));
        $("emptyProfiles").hidden = profiles.length > 0;
    }
    function renderServices(services = []) {
        servicesList.replaceChildren(); services.forEach(service => servicesList.appendChild(serviceCard(service)));
        $("emptyServices").hidden = services.length > 0;
    }

    function collectProfiles() {
        return Array.from(profilesList.querySelectorAll("[data-profile-card]")).map(card => ({
            profileId: card.querySelector("[data-profile-id]").value,
            name: card.querySelector("[data-profile-name]").value.trim(),
            profileType: card.querySelector("[data-profile-type]").value,
            lengthCm: numberValue(card.querySelector("[data-profile-length]").value, "package length", false),
            widthCm: numberValue(card.querySelector("[data-profile-width]").value, "package width", false),
            heightCm: numberValue(card.querySelector("[data-profile-height]").value, "package height", false),
            tareWeightKg: numberValue(card.querySelector("[data-profile-tare]").value || 0, "tare weight"),
            materialCost: numberValue(card.querySelector("[data-profile-cost]").value || 0, "material cost"),
            maxGrossWeightKg: numberValue(card.querySelector("[data-profile-max]").value || 0, "maximum gross weight"),
            enabled: card.querySelector("[data-profile-enabled]").checked
        }));
    }

    function collectServices() {
        return Array.from(servicesList.querySelectorAll("[data-service-card]")).map(card => ({
            serviceId: card.querySelector("[data-service-id]").value,
            carrierName: card.querySelector("[data-carrier-name]").value.trim(),
            serviceName: card.querySelector("[data-service-name]").value.trim(),
            volumetricDivisor: numberValue(card.querySelector("[data-divisor]").value, "volumetric divisor", false),
            minimumChargeableWeightKg: numberValue(card.querySelector("[data-min-weight]").value || 0, "minimum chargeable weight"),
            billingIncrementKg: numberValue(card.querySelector("[data-increment]").value, "billing increment", false),
            roundingMode: card.querySelector("[data-rounding]").value,
            acceptsStandardShipments: card.querySelector("[data-accept-standard]").checked,
            acceptsLiveAquatic: card.querySelector("[data-accept-live]").checked,
            enabled: card.querySelector("[data-service-enabled]").checked,
            zoneRates: Array.from(card.querySelectorAll("[data-zone-rate]")).map(row => ({
                zoneCode: row.querySelector("[data-zone-code]").value.trim().toUpperCase(),
                zoneName: row.querySelector("[data-zone-name]").value.trim(),
                baseWeightKg: numberValue(row.querySelector("[data-zone-base-weight]").value || 0, "base weight"),
                baseRate: numberValue(row.querySelector("[data-zone-base-rate]").value || 0, "base rate"),
                additionalRatePerKg: numberValue(row.querySelector("[data-zone-additional]").value || 0, "additional per-kg rate"),
                postalCodes: row.querySelector("[data-zone-pins]").value.split(",").map(value => value.trim()).filter(Boolean),
                postalCodePrefixes: row.querySelector("[data-zone-prefixes]").value.split(",").map(value => value.trim()).filter(Boolean)
            }))
        }));
    }

    function setSaveState(saving) {
        saveButton.disabled = saving; saveTop.disabled = saving;
        saveButton.textContent = saving ? "Saving…" : "Save shipping settings";
        saveTop.textContent = saving ? "Saving…" : "Save shipping settings";
    }
    async function loadSettings() {
        const data = await apiRequest("/shipping");
        $("liveHandlingFee").value = data.settings?.liveAquatic?.specialHandlingFee ?? 0;
        $("adminPackingConfirmationRequired").checked = data.settings?.liveAquatic?.adminPackingConfirmationRequired !== false;
        const deliveryPolicies = data.settings?.deliveryPolicies || {};
        loadPolicyBlock("std", "standard", deliveryPolicies.standard || {});
        loadPolicyBlock("live", "liveAquatic", deliveryPolicies.liveAquatic || {}, true);
        renderProfiles(data.settings?.packagingProfiles || []);
        renderServices(data.settings?.carrierServices || []);
    }
    async function saveSettings(event) {
        event.preventDefault(); saveMessage.textContent = ""; saveMessage.className = "";
        let payload;
        try {
            payload = {
                liveAquatic: { specialHandlingFee: numberValue($("liveHandlingFee").value || 0, "live aquatic handling fee"), adminPackingConfirmationRequired: $("adminPackingConfirmationRequired").checked },
                deliveryPolicies: {
                    standard: collectPolicyBlock("std", "standard"),
                    liveAquatic: collectPolicyBlock("live", "liveAquatic", true)
                },
                packagingProfiles: collectProfiles(), carrierServices: collectServices()
            };
            if (payload.carrierServices.some(item => !item.carrierName || !item.serviceName)) throw new Error("Enter both the courier company and service name for every courier card.");
            if (payload.packagingProfiles.some(item => !item.name)) throw new Error("Enter a name for every packaging profile.");
        } catch (error) { saveMessage.textContent = error.message; saveMessage.className = "error"; return; }
        setSaveState(true);
        try {
            const result = await apiRequest("/shipping", { method: "PUT", body: JSON.stringify(payload) });
            saveMessage.textContent = result.message || "Shipping settings saved."; saveMessage.className = "success";
            renderProfiles(result.settings?.packagingProfiles || payload.packagingProfiles);
            renderServices(result.settings?.carrierServices || payload.carrierServices);
        } catch (error) { saveMessage.textContent = error.message || "Unable to save shipping settings."; saveMessage.className = "error"; }
        finally { setSaveState(false); }
    }

    profilesList.addEventListener("click", event => {
        if (event.target.closest("[data-remove-profile]")) {
            event.target.closest("[data-profile-card]").remove();
            $("emptyProfiles").hidden = profilesList.children.length > 0;
        }
    });
    servicesList.addEventListener("click", event => {
        const card = event.target.closest("[data-service-card]"); if (!card) return;
        if (event.target.closest("[data-remove-service]")) {
            card.remove(); $("emptyServices").hidden = servicesList.children.length > 0; return;
        }
        if (event.target.closest("[data-add-zone]")) card.querySelector("[data-zone-list]").appendChild(zoneRow());
        if (event.target.closest("[data-remove-zone]")) event.target.closest("[data-zone-rate]").remove();
    });
    $("addPackagingProfile").addEventListener("click", () => {
        profilesList.appendChild(profileCard({ profileId: makeId("box"), profileType: "live_aquatic" }));
        $("emptyProfiles").hidden = true;
    });
    $("addCarrierService").addEventListener("click", () => {
        servicesList.appendChild(serviceCard({ serviceId: makeId("carrier") }));
        $("emptyServices").hidden = true;
    });
    form.addEventListener("submit", saveSettings);

    const email = sessionStorage.getItem(EMAIL_KEY); if (email) $("adminEmail").textContent = email;
    $("logoutButton").addEventListener("click", () => { sessionStorage.removeItem(TOKEN_KEY); sessionStorage.removeItem(EMAIL_KEY); window.location.replace("login.html"); });
    const sidebar = $("adminSidebar"), backdrop = $("sidebarBackdrop"), menu = $("mobileMenuButton");
    const closeSidebar = () => { sidebar.classList.remove("open"); backdrop.classList.remove("show"); menu.setAttribute("aria-expanded", "false"); };
    menu.addEventListener("click", () => {
        const open = !sidebar.classList.contains("open");
        sidebar.classList.toggle("open", open); backdrop.classList.toggle("show", open); menu.setAttribute("aria-expanded", String(open));
    });
    backdrop.addEventListener("click", closeSidebar);
    loadSettings().catch(error => { saveMessage.textContent = error.message || "Unable to load shipping settings."; saveMessage.className = "error"; });
})();
