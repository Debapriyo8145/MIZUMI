// =====================================================
// MIZUMI AQUATICS — FOUR-STEP CATALOG UPLOAD
// Uses saved category rules and the existing product APIs.
// =====================================================

const API_URL = "http://localhost:5000/api/v1";
const TOKEN_KEY = "mizumiAdminToken";
const EMAIL_KEY = "mizumiAdminEmail";
const MAX_IMAGE_SIZE = 5 * 1024 * 1024;
const MAX_GALLERY_IMAGES = 8;
const ALLOWED_IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

const token = sessionStorage.getItem(TOKEN_KEY);
if (!token) window.location.replace("login.html");

const $ = id => document.getElementById(id);

const elements = {
    adminEmail: $("adminEmail"),
    sidebar: $("adminSidebar"),
    menuButton: $("mobileMenuButton"),
    sidebarBackdrop: $("sidebarBackdrop"),
    logout: $("logoutButton"),

    wizardAlert: $("wizardAlert"),
    steps: Array.from(document.querySelectorAll(".catalog-wizard-step")),
    stepIndicators: Array.from(document.querySelectorAll("[data-step-indicator]")),
    checklistItems: Array.from(document.querySelectorAll("[data-check]")),
    stepCount: $("wizardStepCount"),
    back: $("wizardBack"),
    next: $("wizardNext"),
    publish: $("publishProduct"),
    toast: $("catalogToast"),

    categoryCards: $("categoryCards"),
    categoryNote: $("categorySelectionNote"),

    name: $("uploadName"),
    subcategory: $("uploadSubcategory"),
    price: $("uploadPrice"),
    stock: $("uploadStock"),
    tag: $("uploadTag"),
    description: $("uploadDescription"),

    specTitle: $("categorySpecTitle"),
    specFields: $("categorySpecFields"),
    specCount: $("categoryFieldCount"),
    noSpecFields: $("noCategoryFields"),

    shippingType: $("uploadShippingType"),
    packagingProfileWrap: $("uploadPackagingProfileWrap"),
    packagingProfile: $("uploadPackagingProfile"),
    shippingHint: $("uploadShippingHint"),

    mainImage: $("uploadMainImage"),
    mainPreview: $("mainImagePreview"),
    galleryImages: $("uploadGalleryImages"),
    galleryPreview: $("galleryImagePreview"),
    galleryCount: $("galleryCount"),

    review: $("reviewProduct")
};

const state = {
    categories: [],
    selectedCategorySlug: "",
    selectedCategory: null,
    packagingProfiles: [],
    step: 1,
    mainImageFile: null,
    mainImageUrl: "",
    galleryFiles: [],
    published: false,
    publishedProductId: "",
    publishing: false
};

const adminEmail = sessionStorage.getItem(EMAIL_KEY);
if (adminEmail) elements.adminEmail.textContent = adminEmail;

function escapeHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, character => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"
    })[character]);
}

function showAlert(message, type = "error") {
    elements.wizardAlert.textContent = message;
    elements.wizardAlert.className = `catalog-wizard-alert ${type}`;
    elements.wizardAlert.hidden = false;
}

function hideAlert() {
    elements.wizardAlert.textContent = "";
    elements.wizardAlert.hidden = true;
    elements.wizardAlert.className = "catalog-wizard-alert";
}

function showToast(message, type = "success") {
    elements.toast.textContent = message;
    elements.toast.className = `catalog-upload-toast show ${type}`;
    clearTimeout(showToast.timer);
    showToast.timer = setTimeout(() => {
        elements.toast.className = "catalog-upload-toast";
    }, 4000);
}

function handleUnauthorized() {
    sessionStorage.removeItem(TOKEN_KEY);
    sessionStorage.removeItem(EMAIL_KEY);
    window.location.replace("login.html");
}

async function apiRequest(endpoint, options = {}) {
    const response = await fetch(`${API_URL}${endpoint}`, {
        ...options,
        headers: {
            ...(options.body ? { "Content-Type": "application/json" } : {}),
            Authorization: `Bearer ${token}`,
            ...options.headers
        }
    });
    const data = await response.json().catch(() => ({}));

    if (response.status === 401 || response.status === 403) {
        handleUnauthorized();
        throw new Error("Your admin session has expired. Please log in again.");
    }
    if (!response.ok || data.success === false) {
        throw new Error(data.message || `Request failed (${response.status}).`);
    }
    return data;
}

async function uploadRequest(endpoint, formData) {
    const response = await fetch(`${API_URL}${endpoint}`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
        body: formData
    });
    const data = await response.json().catch(() => ({}));

    if (response.status === 401 || response.status === 403) {
        handleUnauthorized();
        throw new Error("Your admin session has expired. Please log in again.");
    }
    if (!response.ok || data.success !== true) {
        throw new Error(data.message || `Image upload failed (${response.status}).`);
    }
    return data;
}

function currentCategory() {
    return state.categories.find(category => category.slug === state.selectedCategorySlug) || null;
}

function renderCategories() {
    if (!state.categories.length) {
        elements.categoryCards.innerHTML = '<div class="catalog-loading">No active categories are available. Open Category &amp; Fields to create or activate one.</div>';
        return;
    }

    elements.categoryCards.innerHTML = state.categories
        .filter(category => category.isActive !== false)
        .map(category => {
            const selected = category.slug === state.selectedCategorySlug;
            const description = category.description || "Add product details for this category.";
            return `
                <button type="button"
                    class="catalog-category-card ${selected ? "selected" : ""}"
                    data-category-slug="${escapeHTML(category.slug)}"
                    aria-pressed="${selected ? "true" : "false"}">
                    <span class="catalog-category-icon">${escapeHTML(category.icon || "▦")}</span>
                    <span class="catalog-category-copy">
                        <strong>${escapeHTML(category.name)}</strong>
                        <small>${escapeHTML(description)}</small>
                    </span>
                    <span class="catalog-category-check" aria-hidden="true">${selected ? "✓" : ""}</span>
                </button>
            `;
        }).join("");
}

function selectCategory(slug) {
    const category = state.categories.find(item =>
        item.slug === slug && item.isActive !== false
    );
    if (!category) return;

    state.selectedCategorySlug = category.slug;
    state.selectedCategory = category;
    renderCategories();
    renderCategorySpecifications(category);

    elements.categoryNote.textContent = `${category.name} selected. ${(category.fields || []).filter(field => field.visible !== false).length} configured field(s) will be available in the next step.`;
    elements.categoryNote.hidden = false;

    const defaultType = defaultShippingType(category.slug);
    elements.shippingType.value = defaultType;
    updateShippingHint();
    renderPackagingProfiles();
    updateChecklist();
    hideAlert();
}

function defaultShippingType(category) {
    return ["fish", "cichlid", "goldfish", "shrimp", "snail", "invertebrates", "plants"]
        .includes(String(category || "").toLowerCase())
        ? "live_aquatic"
        : "standard";
}

function renderCategorySpecifications(category) {
    const fields = Array.isArray(category.fields)
        ? category.fields.filter(field => field.visible !== false)
        : [];

    elements.specTitle.textContent = `${category.name} specifications`;
    elements.specCount.textContent = `${fields.length} field${fields.length === 1 ? "" : "s"}`;
    elements.specFields.innerHTML = "";

    if (!fields.length) {
        elements.noSpecFields.hidden = false;
        return;
    }

    elements.noSpecFields.hidden = true;

    fields.forEach(field => {
        const wrapper = document.createElement("div");
        wrapper.className = "catalog-dynamic-field";
        wrapper.dataset.specField = field.key;

        const label = document.createElement("label");
        label.htmlFor = `catalogSpec_${field.key}`;
        label.innerHTML = `${escapeHTML(field.label)} ${field.required ? '<span class="required-mark">*</span>' : ""}`;
        wrapper.append(label);

        let input;
        if (field.type === "textarea") {
            input = document.createElement("textarea");
            input.rows = 3;
        } else if (field.type === "select") {
            input = document.createElement("select");
            const placeholder = document.createElement("option");
            placeholder.value = "";
            placeholder.textContent = "Choose an option";
            input.append(placeholder);
            (field.options || []).forEach(optionValue => {
                const option = document.createElement("option");
                option.value = optionValue;
                option.textContent = optionValue;
                input.append(option);
            });
        } else if (field.type === "checkbox") {
            input = document.createElement("input");
            input.type = "checkbox";
            const checkWrap = document.createElement("label");
            checkWrap.className = "catalog-checkbox-field";
            checkWrap.htmlFor = `catalogSpec_${field.key}`;
            checkWrap.append(input);
            const copy = document.createElement("span");
            copy.textContent = field.placeholder || field.label;
            checkWrap.append(copy);
            label.remove();
            wrapper.append(checkWrap);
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

        input.id = `catalogSpec_${field.key}`;
        input.dataset.specKey = field.key;
        input.dataset.specType = field.type;
        input.dataset.required = field.required === true ? "true" : "false";
        if (field.placeholder && field.type !== "checkbox") input.placeholder = field.placeholder;
        if (field.required) input.required = true;

        if (field.type === "checkbox") {
            const checkWrap = wrapper.querySelector(".catalog-checkbox-field");
            checkWrap.append(input);
            // Keep checkbox input first and a readable label beside it.
            const copy = checkWrap.querySelector("span");
            checkWrap.insertBefore(input, copy);
        } else if (field.unit) {
            const unitWrap = document.createElement("div");
            unitWrap.className = "catalog-unit-wrap";
            unitWrap.append(input);
            const unit = document.createElement("span");
            unit.className = "catalog-unit";
            unit.textContent = field.unit;
            unitWrap.append(unit);
            wrapper.append(unitWrap);
        } else {
            wrapper.append(input);
        }

        if (field.helpText) {
            const help = document.createElement("small");
            help.className = "catalog-dynamic-help";
            help.textContent = field.helpText;
            wrapper.append(help);
        }

        elements.specFields.append(wrapper);
    });
}

function readSpecifications() {
    const result = {};
    elements.specFields.querySelectorAll("[data-spec-key]").forEach(input => {
        const key = input.dataset.specKey;
        result[key] = input.dataset.specType === "checkbox"
            ? input.checked
            : input.value.trim();
    });
    return result;
}

function validateSpecifications() {
    const inputs = Array.from(elements.specFields.querySelectorAll("[data-spec-key]"));
    for (const input of inputs) {
        const label = input.closest(".catalog-dynamic-field")?.querySelector("label")?.textContent
            .replace("*", "").trim() || "This field";
        const type = input.dataset.specType;
        const isRequired = input.dataset.required === "true";

        if (type === "checkbox") {
            if (isRequired && !input.checked) {
                input.focus();
                throw new Error(`${label} must be checked.`);
            }
            continue;
        }

        const raw = input.value.trim();
        if (!raw) {
            if (isRequired) {
                input.focus();
                throw new Error(`${label} is required.`);
            }
            continue;
        }

        if (type === "number") {
            const number = Number(raw);
            if (!Number.isFinite(number)) {
                input.focus();
                throw new Error(`${label} must be a valid number.`);
            }
            if (input.min !== "" && number < Number(input.min)) {
                input.focus();
                throw new Error(`${label} must be at least ${input.min}.`);
            }
            if (input.max !== "" && number > Number(input.max)) {
                input.focus();
                throw new Error(`${label} must be no more than ${input.max}.`);
            }
        }

        if (type === "date" && Number.isNaN(Date.parse(raw))) {
            input.focus();
            throw new Error(`${label} must be a valid date.`);
        }
    }
}

function validateDetails() {
    const name = elements.name.value.trim();
    const description = elements.description.value.trim();
    const priceRaw = elements.price.value.trim();
    const stockRaw = elements.stock.value.trim();

    if (!state.selectedCategory) throw new Error("Choose a product category first.");
    if (!name) {
        elements.name.focus();
        throw new Error("Product name is required.");
    }
    if (!priceRaw || !Number.isFinite(Number(priceRaw)) || Number(priceRaw) < 0) {
        elements.price.focus();
        throw new Error("Enter a valid non-negative selling price.");
    }
    if (stockRaw === "" || !Number.isInteger(Number(stockRaw)) || Number(stockRaw) < 0) {
        elements.stock.focus();
        throw new Error("Stock must be a non-negative whole number.");
    }
    if (!description) {
        elements.description.focus();
        throw new Error("Product description is required.");
    }
    validateSpecifications();
}

function validateImage(file, label) {
    if (!file) return;
    if (!ALLOWED_IMAGE_TYPES.has(file.type)) {
        throw new Error(`${label} must be JPG, PNG or WEBP.`);
    }
    if (file.size > MAX_IMAGE_SIZE) {
        throw new Error(`${label} must be 5 MB or smaller.`);
    }
}

function validateImages() {
    if (state.mainImageFile) validateImage(state.mainImageFile, "Main product photo");
    if (state.galleryFiles.length > MAX_GALLERY_IMAGES) {
        throw new Error("You can upload up to 8 additional gallery images.");
    }
    state.galleryFiles.forEach((file, index) => validateImage(file, `Gallery image ${index + 1}`));
}

function updateShippingHint() {
    const type = elements.shippingType.value;
    const noProfile = ["manual_quote", "service"].includes(type);
    elements.packagingProfileWrap.hidden = noProfile;

    if (noProfile) {
        elements.packagingProfile.value = "";
    }

    if (type === "live_aquatic") {
        elements.shippingHint.textContent = "Live aquatic stock: do not enter per-product parcel weight or dimensions. After an order is packed, weigh all sealed water-filled fish bags together with the outer parcel and measure the outside of the parcel.";
    } else if (type === "manual_quote") {
        elements.shippingHint.textContent = "This item needs a manual shipping quotation. Final parcel details can be entered while preparing the order.";
    } else if (type === "service") {
        elements.shippingHint.textContent = "Services do not require parcel measurements.";
    } else {
        elements.shippingHint.textContent = "A saved packaging profile can provide default parcel dimensions. Confirm the complete packed gross weight and external measurements while preparing each order.";
    }
}

function allowedProfileTypes(type) {
    if (type === "live_aquatic") return ["live_aquatic"];
    if (type === "fragile") return ["standard", "fragile"];
    if (type === "oversized") return ["standard", "oversized"];
    return ["standard"];
}

function renderPackagingProfiles() {
    const type = elements.shippingType.value;
    const compatible = state.packagingProfiles.filter(profile =>
        profile.enabled !== false && allowedProfileTypes(type).includes(profile.profileType)
    );

    elements.packagingProfile.innerHTML = [
        '<option value="">No default profile</option>',
        ...compatible.map(profile =>
            `<option value="${escapeHTML(profile.profileId)}">${escapeHTML(profile.name)} — ${Number(profile.lengthCm)} × ${Number(profile.widthCm)} × ${Number(profile.heightCm)} cm</option>`
        )
    ].join("");
}

async function loadPackagingProfiles() {
    try {
        const data = await apiRequest("/shipping");
        state.packagingProfiles = Array.isArray(data.settings?.packagingProfiles)
            ? data.settings.packagingProfiles
            : [];
    } catch (error) {
        console.warn("Could not load packaging profiles:", error.message);
        state.packagingProfiles = [];
    }
    renderPackagingProfiles();
}

function updateChecklist() {
    const complete = {
        category: Boolean(state.selectedCategory),
        details: Boolean(
            elements.name.value.trim() &&
            elements.price.value.trim() &&
            elements.description.value.trim()
        ),
        images: Boolean(state.mainImageFile || state.galleryFiles.length),
        review: state.step === 4
    };

    elements.checklistItems.forEach(item => {
        const key = item.dataset.check;
        item.classList.toggle("complete", complete[key] === true);
    });
}

function showStep(step) {
    state.step = step;
    elements.steps.forEach(section => {
        const active = Number(section.dataset.step) === step;
        section.hidden = !active;
        section.classList.toggle("active", active);
    });

    elements.stepIndicators.forEach(item => {
        const index = Number(item.dataset.stepIndicator);
        item.classList.toggle("active", index === step);
        item.classList.toggle("completed", index < step);
    });

    elements.stepCount.textContent = `Step ${step} of 4`;
    elements.back.disabled = step === 1 || state.publishing;
    elements.next.hidden = step === 4;
    elements.publish.hidden = step !== 4;
    elements.publish.disabled = state.publishing;
    elements.publish.textContent = state.published
        ? "View product catalogue"
        : state.publishing ? "Publishing..." : "Publish product";

    updateChecklist();
    hideAlert();

    if (step === 4) renderReview();
    window.scrollTo({ top: 0, behavior: "smooth" });
}

function goNext() {
    try {
        if (state.step === 1) {
            if (!state.selectedCategory) throw new Error("Choose a product category to continue.");
        } else if (state.step === 2) {
            validateDetails();
        } else if (state.step === 3) {
            validateImages();
        }

        if (state.step < 4) showStep(state.step + 1);
    } catch (error) {
        showAlert(error.message);
    }
}

function goBack() {
    if (state.step > 1 && !state.publishing && !state.published) {
        showStep(state.step - 1);
    }
}

function formatPrice(value) {
    return new Intl.NumberFormat("en-IN", {
        style: "currency",
        currency: "INR",
        maximumFractionDigits: 2
    }).format(Number(value) || 0);
}

function reviewItem(label, value) {
    return `
        <div class="catalog-review-item">
            <small>${escapeHTML(label)}</small>
            <strong>${escapeHTML(value === "" || value === null || value === undefined ? "—" : String(value))}</strong>
        </div>
    `;
}

function renderReview() {
    const category = currentCategory();
    if (!category) return;

    const specs = readSpecifications();
    const fields = (category.fields || []).filter(field => field.visible !== false);
    const specMarkup = fields.map(field => {
        const value = specs[field.key];
        if (value === undefined || value === "") return "";
        const display = field.type === "checkbox"
            ? (value ? "Yes" : "No")
            : `${value}${field.unit ? " " + field.unit : ""}`;
        return reviewItem(field.label, display);
    }).join("");

    const profile = state.packagingProfiles.find(item =>
        item.profileId === elements.packagingProfile.value
    );

    const mainImageMarkup = state.mainImageUrl
        ? `<img src="${state.mainImageUrl}" alt="Main product photo">`
        : "";
    const galleryMarkup = state.galleryFiles.map((file, index) =>
        `<img data-review-gallery-index="${index}" alt="Additional product photo">`
    ).join("");

    elements.review.innerHTML = `
        <section class="catalog-review-section">
            <h3>Product information</h3>
            <div class="catalog-review-grid">
                ${reviewItem("Category", category.name)}
                ${reviewItem("Product name", elements.name.value.trim())}
                ${reviewItem("Subcategory", elements.subcategory.value.trim())}
                ${reviewItem("Selling price", formatPrice(elements.price.value))}
                ${reviewItem("Available stock", elements.stock.value)}
                ${reviewItem("Product tag", elements.tag.value.trim())}
            </div>
            <div style="margin-top:13px">
                <small style="display:block;color:var(--muted);font-size:9px;text-transform:uppercase;letter-spacing:.5px;margin-bottom:5px">Description</small>
                <p class="catalog-review-description">${escapeHTML(elements.description.value.trim())}</p>
            </div>
        </section>
        <section class="catalog-review-section">
            <h3>Category specifications</h3>
            <div class="catalog-review-grid">
                ${specMarkup || '<p class="catalog-dynamic-help">No additional specifications entered.</p>'}
            </div>
        </section>
        <section class="catalog-review-section">
            <h3>Shipping &amp; packaging</h3>
            <div class="catalog-review-grid">
                ${reviewItem("Shipping type", elements.shippingType.options[elements.shippingType.selectedIndex]?.text || elements.shippingType.value)}
                ${reviewItem("Default packaging profile", profile ? profile.name : "Not selected")}
            </div>
        </section>
        <section class="catalog-review-section">
            <h3>Product photographs</h3>
            <div class="catalog-review-images">
                ${mainImageMarkup}
                ${galleryMarkup}
                ${!mainImageMarkup && !galleryMarkup ? '<p class="catalog-dynamic-help">No product photos selected.</p>' : ""}
            </div>
            <p class="catalog-dynamic-help" style="margin-top:10px">${state.mainImageFile ? "1 main photo" : "No main photo"} · ${state.galleryFiles.length} additional photo(s)</p>
        </section>
    `;

    elements.review.querySelectorAll("[data-review-gallery-index]").forEach(img => {
        const index = Number(img.dataset.reviewGalleryIndex);
        const file = state.galleryFiles[index];
        if (!file) return;
        const url = URL.createObjectURL(file);
        img.src = url;
        const release = () => URL.revokeObjectURL(url);
        img.addEventListener("load", release, { once: true });
        img.addEventListener("error", release, { once: true });
    });
}

function revokeMainImageUrl() {
    if (state.mainImageUrl) URL.revokeObjectURL(state.mainImageUrl);
    state.mainImageUrl = "";
}

function renderMainImagePreview() {
    if (!state.mainImageFile) {
        elements.mainPreview.hidden = true;
        elements.mainPreview.innerHTML = "";
        return;
    }

    revokeMainImageUrl();
    state.mainImageUrl = URL.createObjectURL(state.mainImageFile);
    elements.mainPreview.innerHTML = `
        <img src="${state.mainImageUrl}" alt="Main product preview">
        <div class="catalog-image-preview-copy">
            <strong>${escapeHTML(state.mainImageFile.name)}</strong>
            <small>${(state.mainImageFile.size / 1024 / 1024).toFixed(2)} MB · Main product photo</small>
        </div>
        <button type="button" class="catalog-image-remove" id="removeMainImage">Remove</button>
    `;
    elements.mainPreview.hidden = false;

    $("removeMainImage").addEventListener("click", () => {
        state.mainImageFile = null;
        revokeMainImageUrl();
        elements.mainImage.value = "";
        renderMainImagePreview();
        updateChecklist();
    });
}

function renderGalleryPreview() {
    elements.galleryCount.textContent = `${state.galleryFiles.length} / ${MAX_GALLERY_IMAGES}`;
    elements.galleryPreview.innerHTML = state.galleryFiles.map((file, index) => {
        const url = URL.createObjectURL(file);
        return `
            <div class="catalog-gallery-item" data-gallery-index="${index}">
                <img src="${url}" alt="Gallery image ${index + 1}">
                <small title="${escapeHTML(file.name)}">${escapeHTML(file.name)}</small>
                <button type="button" data-remove-gallery="${index}">Remove</button>
            </div>
        `;
    }).join("");

    elements.galleryPreview.querySelectorAll("img").forEach((img, index) => {
        const url = img.src;
        img.addEventListener("load", () => URL.revokeObjectURL(url), { once: true });
        img.addEventListener("error", () => URL.revokeObjectURL(url), { once: true });
    });
}

function updateFileInputFromState() {
    const transfer = new DataTransfer();
    state.galleryFiles.forEach(file => transfer.items.add(file));
    elements.galleryImages.files = transfer.files;
}

function addGalleryFiles(fileList) {
    const incoming = Array.from(fileList || []);
    if (!incoming.length) return;

    if (state.galleryFiles.length + incoming.length > MAX_GALLERY_IMAGES) {
        showAlert(`You can select only ${MAX_GALLERY_IMAGES - state.galleryFiles.length} more gallery image(s). The limit is 8.`);
        elements.galleryImages.value = "";
        return;
    }

    try {
        incoming.forEach((file, index) => validateImage(file, `Gallery image ${index + 1}`));
        state.galleryFiles.push(...incoming);
        hideAlert();
        renderGalleryPreview();
        updateChecklist();
        renderReviewIfOpen();
    } catch (error) {
        showAlert(error.message);
    }

    elements.galleryImages.value = "";
}

function renderReviewIfOpen() {
    if (state.step === 4) renderReview();
}

async function publishProduct() {
    if (state.published) {
        window.location.href = "products.html";
        return;
    }
    if (state.publishing) return;

    try {
        validateDetails();
        validateImages();
    } catch (error) {
        showAlert(error.message);
        return;
    }

    const category = currentCategory();
    if (!category) {
        showAlert("Choose a category before publishing.");
        return;
    }

    const specifications = readSpecifications();
    const shippingType = elements.shippingType.value;
    const productPayload = {
        name: elements.name.value.trim(),
        category: category.slug,
        subcategory: elements.subcategory.value.trim(),
        price: Number(elements.price.value),
        stock: Number(elements.stock.value),
        tag: elements.tag.value.trim(),
        description: elements.description.value.trim(),
        specifications,
        shipping: {
            shippingType,
            packageWeightKg: null,
            packageLengthCm: null,
            packageWidthCm: null,
            packageHeightCm: null,
            packagingProfileId: elements.packagingProfile.value || ""
        }
    };

    state.publishing = true;
    elements.publish.disabled = true;
    elements.publish.textContent = "Publishing...";
    elements.back.disabled = true;
    elements.next.disabled = true;
    hideAlert();

    try {
        const data = await apiRequest("/products", {
            method: "POST",
            body: JSON.stringify(productPayload)
        });

        const productId = data.product?._id;
        if (!productId) {
            throw new Error("The product was submitted, but the server did not return its product ID. Check the catalogue before trying again.");
        }

        // Mark it as created before photo uploads to prevent duplicate product creation.
        state.published = true;
        state.publishedProductId = productId;

        const photoErrors = [];

        if (state.mainImageFile) {
            try {
                const formData = new FormData();
                formData.append("image", state.mainImageFile);
                await uploadRequest(`/products/${encodeURIComponent(productId)}/image`, formData);
            } catch (error) {
                photoErrors.push(`Main photo: ${error.message}`);
            }
        }

        if (state.galleryFiles.length) {
            try {
                const formData = new FormData();
                state.galleryFiles.forEach(file => formData.append("images", file));
                await uploadRequest(`/products/${encodeURIComponent(productId)}/gallery`, formData);
            } catch (error) {
                photoErrors.push(`Gallery photos: ${error.message}`);
            }
        }

        elements.publish.textContent = "View product catalogue";
        elements.publish.disabled = false;
        elements.back.disabled = true;
        elements.next.disabled = true;

        if (photoErrors.length) {
            showAlert(`Product was created, but some photos could not be uploaded. ${photoErrors.join(" ")} Open the product catalogue and edit this product to retry the photo upload.`, "warning");
            showToast("Product created. Some photo uploads need attention.", "warning");
        } else {
            showAlert("Product published successfully. It has been added to your catalogue.", "success");
            showToast("Product published successfully.");
        }
    } catch (error) {
        if (!state.published) {
            showAlert(error.message);
            showToast(error.message, "error");
            state.publishing = false;
            elements.publish.disabled = false;
            elements.publish.textContent = "Publish product";
            elements.back.disabled = false;
            elements.next.disabled = false;
            return;
        }
    } finally {
        state.publishing = false;
        if (!state.published) {
            elements.publish.disabled = false;
            elements.back.disabled = false;
            elements.next.disabled = false;
        }
    }
}

async function loadCategories() {
    elements.categoryCards.innerHTML = '<div class="catalog-loading">Loading available categories...</div>';
    try {
        const data = await apiRequest("/categories");
        state.categories = Array.isArray(data.categories)
            ? data.categories.filter(category => category.isActive !== false)
            : [];
        state.categories.sort((a, b) =>
            (Number(a.sortOrder) || 0) - (Number(b.sortOrder) || 0) ||
            String(a.name).localeCompare(String(b.name))
        );

        renderCategories();
        if (state.categories.length === 1) selectCategory(state.categories[0].slug);
    } catch (error) {
        elements.categoryCards.innerHTML = `<div class="catalog-loading">${escapeHTML(error.message)}. Refresh the page or check your admin login.</div>`;
        showAlert(error.message);
    }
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

elements.categoryCards.addEventListener("click", event => {
    const button = event.target.closest("[data-category-slug]");
    if (button) selectCategory(button.dataset.categorySlug);
});

elements.shippingType.addEventListener("change", () => {
    updateShippingHint();
    renderPackagingProfiles();
});

elements.mainImage.addEventListener("change", () => {
    const file = elements.mainImage.files?.[0] || null;
    try {
        validateImage(file, "Main product photo");
        state.mainImageFile = file;
        hideAlert();
        renderMainImagePreview();
        updateChecklist();
        renderReviewIfOpen();
    } catch (error) {
        elements.mainImage.value = "";
        state.mainImageFile = null;
        renderMainImagePreview();
        showAlert(error.message);
    }
});

elements.galleryImages.addEventListener("change", () => {
    addGalleryFiles(elements.galleryImages.files);
});

elements.galleryPreview.addEventListener("click", event => {
    const button = event.target.closest("[data-remove-gallery]");
    if (!button) return;
    const index = Number(button.dataset.removeGallery);
    if (!Number.isInteger(index) || index < 0 || index >= state.galleryFiles.length) return;
    state.galleryFiles.splice(index, 1);
    updateFileInputFromState();
    renderGalleryPreview();
    updateChecklist();
    renderReviewIfOpen();
});

[elements.name, elements.price, elements.description, elements.stock, elements.tag, elements.subcategory].forEach(input => {
    input.addEventListener("input", () => {
        updateChecklist();
        renderReviewIfOpen();
    });
});

elements.specFields.addEventListener("input", renderReviewIfOpen);
elements.specFields.addEventListener("change", renderReviewIfOpen);

elements.next.addEventListener("click", goNext);
elements.back.addEventListener("click", goBack);
elements.publish.addEventListener("click", publishProduct);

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

document.addEventListener("keydown", event => {
    if (event.key === "Escape") closeSidebar();
});

async function initializeCatalogUpload() {
    updateShippingHint();
    await Promise.all([loadCategories(), loadPackagingProfiles()]);
    updateChecklist();
}

initializeCatalogUpload();
