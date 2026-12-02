
// =====================================================
// MIZUMI AQUATICS — PRODUCT MANAGEMENT
// Express API + MongoDB
// =====================================================

const API_URL = "http://localhost:5000/api/v1";
const TOKEN_KEY = "mizumiAdminToken";
const EMAIL_KEY = "mizumiAdminEmail";
const PAGE_SIZE = 9;

const token = sessionStorage.getItem(TOKEN_KEY);

if (!token) {
    window.location.replace("login.html");
}


// =====================================================
// DOM ELEMENTS
// =====================================================

const elements = {
    adminEmail: document.getElementById("adminEmail"),

    total: document.getElementById("summaryTotal"),
    inStock: document.getElementById("summaryInStock"),
    outOfStock: document.getElementById("summaryOutOfStock"),

    search: document.getElementById("productSearch"),
    category: document.getElementById("categoryFilter"),
    availability: document.getElementById("availabilityFilter"),
    sort: document.getElementById("sortFilter"),

    resultCount: document.getElementById("productResultCount"),
    tableBody: document.getElementById("productTableBody"),
    emptyState: document.getElementById("emptyState"),

    paginationInfo: document.getElementById("paginationInfo"),
    previousPage: document.getElementById("previousPage"),
    nextPage: document.getElementById("nextPage"),
    currentPage: document.getElementById("currentPage"),

    addButton: document.getElementById("addProductButton"),
    emptyAddButton: document.getElementById("emptyAddButton"),

    modal: document.getElementById("productModal"),
    modalTitle: document.getElementById("productModalTitle"),
    modalBackdrop: document.getElementById("modalBackdrop"),
    closeModal: document.getElementById("closeProductModal"),
    cancelForm: document.getElementById("cancelProductForm"),

    form: document.getElementById("productForm"),
    productId: document.getElementById("productId"),
    name: document.getElementById("productName"),
    sku: document.getElementById("productSKU"),
    categoryInput: document.getElementById("productCategory"),
    subcategory: document.getElementById("productSubcategory"),
    price: document.getElementById("productPrice"),
    stock: document.getElementById("productStock"),
    size: document.getElementById("productSize"),
    care: document.getElementById("productCare"),
    tag: document.getElementById("productTag"),
    image: document.getElementById("productImage"),
    description: document.getElementById("productDescription"),

    formMessage: document.getElementById("formMessage"),
    saveButton: document.getElementById("saveProductButton"),

    deleteModal: document.getElementById("deleteModal"),
    deleteBackdrop: document.getElementById("deleteBackdrop"),
    cancelDelete: document.getElementById("cancelDelete"),
    confirmDelete: document.getElementById("confirmDelete"),

    toast: document.getElementById("adminToast"),

    logout: document.getElementById("logoutButton"),
    sidebar: document.getElementById("adminSidebar"),
    menuButton: document.getElementById("mobileMenuButton"),
    sidebarBackdrop: document.getElementById("sidebarBackdrop"),


    imageFile: document.getElementById("productImageFile"),
    imagePreview: document.getElementById("productImagePreview"),
    previewImg: document.getElementById("productPreviewImg"),
    removeImage: document.getElementById("removeProductImage"),
    galleryFiles: document.getElementById("productGalleryFiles"),
    galleryExisting: document.getElementById("productGalleryExisting"),
    gallerySelected: document.getElementById("productGallerySelected"),  
    specificationsContainer: document.getElementById("productSpecificationsContainer"),
    specificationsTitle: document.getElementById("specificationsTitle"),
    shippingType: document.getElementById("productShippingType"),
    packageFields: document.getElementById("productPackageFields"),
    packageWeightKg: document.getElementById("productPackageWeightKg"),
    packageLengthCm: document.getElementById("productPackageLengthCm"),
    packageWidthCm: document.getElementById("productPackageWidthCm"),
    packageHeightCm: document.getElementById("productPackageHeightCm"),
    packagingProfileId: document.getElementById("productPackagingProfileId"),
    packagingProfileField: document.getElementById("productPackagingProfileField"),
    shippingHint: document.getElementById("productShippingHint")

    };

let productCategoryConfigs = [];
let productPackagingProfiles = [];
let pendingPackagingProfileId = "";

const SPECIFICATION_TEMPLATES = {
    fish: {
        title: "Fish specifications",
        fields: [
            ["scientificName", "Scientific name", 120],
            ["origin", "Origin", 120],
            ["size", "Size", 80],
            ["temperament", "Temperament", 120],
            ["diet", "Diet", 120],
            ["waterTemperature", "Water temperature", 80],
            ["phRange", "pH range", 80],
            ["minimumTankSize", "Minimum tank size", 80],
            ["careLevel", "Care level", 80]
        ]
    },

    plants: {
        title: "Plant specifications",
        fields: [
            ["scientificName", "Scientific name", 120],
            ["origin", "Origin", 120],
            ["growthRate", "Growth rate", 80],
            ["lightRequirement", "Light requirement", 100],
            ["co2Requirement", "CO₂ requirement", 100],
            ["placement", "Placement", 100],
            ["temperature", "Temperature", 80],
            ["phRange", "pH range", 80]
        ]
    },

    food: {
        title: "Food specifications",
        fields: [
            ["brand", "Brand", 120],
            ["foodType", "Food type", 100],
            ["suitableSpecies", "Suitable species", 200],
            ["pelletSize", "Pellet size", 80],
            ["feedingInstructions", "Feeding instructions", 250],
            ["netWeight", "Net weight", 80],
            ["expiryInformation", "Expiry information", 100]
        ]
    },

    equipment: {
        title: "Equipment specifications",
        fields: [
            ["brand", "Brand", 120],
            ["modelName", "Model name", 120],
            ["equipmentType", "Equipment type", 100],
            ["powerConsumption", "Power consumption", 80],
            ["voltage", "Voltage", 80],
            ["dimensions", "Dimensions", 100],
            ["compatibility", "Compatibility", 200]
        ]
    },

    hardscape: {
        title: "Hardscape specifications",
        fields: [
            ["material", "Material", 100],
            ["typeName", "Type name", 100],
            ["weight", "Weight", 80],
            ["colour", "Colour", 80],
            ["suitableAquariumType", "Suitable aquarium type", 150]
        ]
    }
};

function getSpecificationTemplate(category) {
    if (["fish", "cichlid", "goldfish"].includes(category)) {
        return SPECIFICATION_TEMPLATES.fish;
    }

    return SPECIFICATION_TEMPLATES[category] || null;
}

let baseSpecificationValues = {};

function renderSpecificationFields(category, values = {}) {
    baseSpecificationValues = values && typeof values === "object" && !Array.isArray(values)
        ? { ...values }
        : {};

    const categoryConfig = productCategoryConfigs.find(item => item.slug === String(category || "").toLowerCase());
    const configuredFields = Array.isArray(categoryConfig?.fields)
        ? categoryConfig.fields.filter(field => field.visible !== false)
        : null;

    elements.specificationsContainer.innerHTML = "";

    if (categoryConfig) {
        elements.specificationsTitle.textContent = `${categoryConfig.name} specifications`;

        if (!configuredFields.length) {
            elements.specificationsContainer.innerHTML = '<p class="specifications-placeholder">No additional fields are configured for this category.</p>';
            return;
        }

        elements.specificationsContainer.innerHTML = configuredFields.map(field => {
            const key = escapeHTML(field.key);
            const label = escapeHTML(field.label);
            const value = baseSpecificationValues[field.key] ?? "";
            const required = field.required === true;
            const requiredAttr = required ? "required data-spec-required=\"true\"" : 'data-spec-required="false"';
            const help = field.helpText
                ? `<small class="specification-field-help">${escapeHTML(field.helpText)}</small>`
                : "";
            const unit = field.unit
                ? `<small class="specification-field-unit">${escapeHTML(field.unit)}</small>`
                : "";

            if (field.type === "checkbox") {
                return `
                    <div class="form-field">
                        <label class="specification-checkbox-label">
                            <input type="checkbox" id="spec_${key}" data-spec-key="${key}" data-spec-type="checkbox" ${requiredAttr} ${value === true ? "checked" : ""}>
                            <span>${label}${required ? " *" : ""}</span>
                        </label>
                        ${help}
                    </div>
                `;
            }

            if (field.type === "textarea") {
                return `
                    <div class="form-field">
                        <label for="spec_${key}">${label}${required ? " *" : ""}</label>
                        <textarea id="spec_${key}" data-spec-key="${key}" data-spec-type="textarea" ${requiredAttr} maxlength="2000" placeholder="${escapeHTML(field.placeholder || "")}">${escapeHTML(value)}</textarea>
                        ${help}
                    </div>
                `;
            }

            if (field.type === "select") {
                const options = Array.isArray(field.options) ? field.options : [];
                return `
                    <div class="form-field">
                        <label for="spec_${key}">${label}${required ? " *" : ""}</label>
                        <select id="spec_${key}" data-spec-key="${key}" data-spec-type="select" ${requiredAttr}>
                            <option value="">Choose an option</option>
                            ${options.map(option => `<option value="${escapeHTML(option)}" ${String(value) === String(option) ? "selected" : ""}>${escapeHTML(option)}</option>`).join("")}
                        </select>
                        ${help}
                    </div>
                `;
            }

            const type = ["number", "date"].includes(field.type) ? field.type : "text";
            const min = type === "number" && field.minValue !== null && field.minValue !== undefined
                ? `min="${Number(field.minValue)}"` : "";
            const max = type === "number" && field.maxValue !== null && field.maxValue !== undefined
                ? `max="${Number(field.maxValue)}"` : "";
            const step = type === "number" ? 'step="any"' : "";
            const displayValue = value === null || value === undefined ? "" : value;

            return `
                <div class="form-field">
                    <label for="spec_${key}">${label}${required ? " *" : ""}</label>
                    <input type="${type}" id="spec_${key}" data-spec-key="${key}" data-spec-type="${type}" ${requiredAttr} ${min} ${max} ${step} maxlength="${type === "text" ? 2000 : 40}" value="${escapeHTML(displayValue)}" placeholder="${escapeHTML(field.placeholder || "")}">
                    ${unit}
                    ${help}
                </div>
            `;
        }).join("");

        return;
    }

    // Compatibility fallback for older installations whose category settings
    // have not yet been initialized in MongoDB.
    const template = getSpecificationTemplate(category);
    if (!template) {
        elements.specificationsTitle.textContent = "Product specifications";
        elements.specificationsContainer.innerHTML = '<p class="specifications-placeholder">Select a category to see its specifications.</p>';
        return;
    }

    elements.specificationsTitle.textContent = template.title;
    elements.specificationsContainer.innerHTML = template.fields.map(
        ([key, label, maxLength]) => `
            <div class="form-field">
                <label for="spec_${key}">${label}</label>
                <input type="text" id="spec_${key}" data-spec-key="${key}" data-spec-type="text" maxlength="${maxLength}" value="${escapeHTML(baseSpecificationValues[key] ?? "")}">
            </div>
        `
    ).join("");
}

function getSpecificationValues() {
    const result = { ...baseSpecificationValues };
    const fields = elements.specificationsContainer.querySelectorAll("[data-spec-key]");

    Array.from(fields).forEach(input => {
        result[input.dataset.specKey] = input.dataset.specType === "checkbox"
            ? input.checked
            : input.value.trim();
    });

    return result;
}

function validateCategorySpecificationFields() {
    const fields = elements.specificationsContainer.querySelectorAll("[data-spec-key]");

    for (const input of fields) {
        const key = input.dataset.specKey;
        const metadata = productCategoryConfigs
            .find(item => item.slug === elements.categoryInput.value)
            ?.fields?.find(field => field.key === key);
        if (!metadata || metadata.visible === false) continue;

        const label = metadata.label || key;
        const required = metadata.required === true;
        const type = input.dataset.specType;

        if (type === "checkbox") {
            if (required && !input.checked) {
                throw new Error(`${label} must be checked.`);
            }
            continue;
        }

        const value = input.value.trim();
        if (!value) {
            if (required) throw new Error(`${label} is required.`);
            continue;
        }

        if (type === "number") {
            const number = Number(value);
            if (!Number.isFinite(number)) throw new Error(`${label} must be a valid number.`);
            if (metadata.minValue !== null && metadata.minValue !== undefined && number < metadata.minValue) {
                throw new Error(`${label} must be at least ${metadata.minValue}.`);
            }
            if (metadata.maxValue !== null && metadata.maxValue !== undefined && number > metadata.maxValue) {
                throw new Error(`${label} must be no more than ${metadata.maxValue}.`);
            }
        }

        if (type === "select" && !(metadata.options || []).includes(value)) {
            throw new Error(`Choose a valid option for ${label}.`);
        }
    }
}


// =====================================================
// STATE
// =====================================================

const state = {
    page: 1,
    totalPages: 1,
    totalProducts: 0,
    products: [],
    search: "",
    category: "",
    availability: "",
    sort: "newest",
    deleteProductId: null,
    isSaving: false,
    isDeleting: false,
    currentGallery: []
};


// =====================================================
// ADMIN INFORMATION
// =====================================================

const adminEmail = sessionStorage.getItem(EMAIL_KEY);

if (adminEmail) {
    elements.adminEmail.textContent = adminEmail;
}


// =====================================================
// HELPERS
// =====================================================

function escapeHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, character => {
        const entities = {
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#39;"
        };

        return entities[character];
    });
}


function formatPrice(value) {
    return new Intl.NumberFormat("en-IN", {
        style: "currency",
        currency: "INR",
        maximumFractionDigits: 2
    }).format(Number(value) || 0);
}


function generateSkuPreview(name, category) {
    if (!name || !category) return "";

    const words = name
        .toUpperCase()
        .replace(/[^A-Z0-9\s]/g, " ")
        .trim()
        .split(/\s+/)
        .filter(Boolean);

    if (!words.length) return "";

    let nameCode;

    if (words.length === 1) {
        nameCode = words[0].slice(0, 4);
    } else if (words.length === 2) {
        nameCode = words.map(word => word.slice(0, 2)).join("");
    } else {
        nameCode = words.map(word => word[0]).join("");
    }

    const categoryCodes = {
        fish: "FSH",
        goldfish: "GLD",
        cichlid: "CIC",
        plants: "PLT",
        equipment: "EQP",
        food: "FOD",
        hardscape: "HDS"
    };

    const categoryCode = categoryCodes[category.toLowerCase()] ||
        productCategoryConfigs.find(item => item.slug === category.toLowerCase())?.skuCode;

    if (!categoryCode) return "";

    const now = new Date();
    const dateCode = [
        String(now.getDate()).padStart(2, "0"),
        String(now.getMonth() + 1).padStart(2, "0"),
        String(now.getFullYear()).slice(-2)
    ].join("");

    return `${nameCode}-${categoryCode}-${dateCode}-###`;
}



function showToast(message, type = "success") {
    elements.toast.textContent = message;
    elements.toast.className = `admin-toast show ${type}`;

    clearTimeout(showToast.timer);

    showToast.timer = setTimeout(() => {
        elements.toast.className = "admin-toast";
    }, 3500);
}


function showFormMessage(message) {
    elements.formMessage.textContent = message;
    elements.formMessage.hidden = false;
}


function hideFormMessage() {
    elements.formMessage.textContent = "";
    elements.formMessage.hidden = true;
}

function showProductImagePreview(source) {
    if (!source) {
        elements.imagePreview.hidden = true;
        elements.previewImg.removeAttribute("src");
        return;
    }

    elements.previewImg.src = source;
    elements.imagePreview.hidden = false;
}

function uploadSelectedProductImage(productId) {
    const file = elements.imageFile.files[0];

    if (!file) {
        return Promise.resolve(null);
    }

    const formData = new FormData();
    formData.append("image", file);

    return fetch(
        `${API_URL}/products/${encodeURIComponent(productId)}/image`,
        {
            method: "POST",
            headers: {
                Authorization: `Bearer ${token}`
            },
            body: formData
        }
    ).then(async response => {
        let data = {};

        try {
            data = await response.json();
        } catch {
            throw new Error("The server returned an invalid image upload response.");
        }

        if (response.status === 401 || response.status === 403) {
            sessionStorage.removeItem(TOKEN_KEY);
            sessionStorage.removeItem(EMAIL_KEY);
            window.location.replace("login.html");
            throw new Error("Your admin session has expired.");
        }

        if (!response.ok || data.success !== true) {
            throw new Error(data.message || "Image upload failed.");
        }

        return data;
    });
}


async function uploadSelectedGalleryImages(productId) {
    const files = Array.from(elements.galleryFiles.files || []);
    if (!files.length) return null;

    const formData = new FormData();
    files.forEach(file => formData.append("images", file));

    const response = await fetch(`${API_URL}/products/${encodeURIComponent(productId)}/gallery`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
        body: formData
    });
    const data = await response.json().catch(() => ({}));
    if (response.status === 401 || response.status === 403) {
        sessionStorage.removeItem(TOKEN_KEY);
        sessionStorage.removeItem(EMAIL_KEY);
        window.location.replace("login.html");
        throw new Error("Your admin session has expired.");
    }
    if (!response.ok || data.success !== true) throw new Error(data.message || "Gallery upload failed.");
    return data;
}

function renderAdminGallery(images = []) {
    state.currentGallery = Array.isArray(images) ? images : [];
    elements.galleryExisting.innerHTML = "";
    state.currentGallery.forEach((url, index) => {
        const wrap = document.createElement("div");
        wrap.className = "product-gallery-thumb";
        const img = document.createElement("img");
        img.src = url;
        img.alt = `Product gallery image ${index + 1}`;
        const button = document.createElement("button");
        button.type = "button";
        button.textContent = "Remove image";
        button.addEventListener("click", () => removeGalleryImage(index));
        wrap.append(img, button);
        elements.galleryExisting.append(wrap);
    });
}

async function removeGalleryImage(index) {
    const productId = elements.productId.value;
    if (!productId || !window.confirm("Remove this gallery image?")) return;
    try {
        const data = await apiRequest(`/products/${encodeURIComponent(productId)}/gallery/${index}`, { method: "DELETE" });
        renderAdminGallery(data.gallery || []);
        showToast("Gallery image removed.");
    } catch (error) {
        showToast(error.message || "Unable to remove image.", "error");
    }
}


function setSpecificationFields(category, specifications = {}) {
    renderSpecificationFields(category, specifications);
}

function renderProductPackagingProfiles(selectedId = pendingPackagingProfileId) {
    if (!elements.packagingProfileId) return;
    const type = elements.shippingType.value;
    const allowedTypes = type === "live_aquatic"
        ? ["live_aquatic"]
        : type === "fragile"
            ? ["standard", "fragile"]
            : type === "oversized"
                ? ["standard", "oversized"]
                : ["standard"];
    const compatible = productPackagingProfiles.filter(profile =>
        profile.enabled !== false && allowedTypes.includes(profile.profileType)
    );
    elements.packagingProfileId.innerHTML = [
        '<option value="">No default profile</option>',
        ...compatible.map(profile =>
            `<option value="${escapeHTML(profile.profileId)}">${escapeHTML(profile.name)} — ${Number(profile.lengthCm)} × ${Number(profile.widthCm)} × ${Number(profile.heightCm)} cm</option>`
        )
    ].join("");
    elements.packagingProfileId.value = compatible.some(profile => profile.profileId === selectedId) ? selectedId : "";
    pendingPackagingProfileId = elements.packagingProfileId.value;
}

async function loadProductPackagingProfiles() {
    try {
        const data = await apiRequest("/shipping");
        productPackagingProfiles = Array.isArray(data.settings?.packagingProfiles)
            ? data.settings.packagingProfiles
            : [];
        renderProductPackagingProfiles(pendingPackagingProfileId);
    } catch (error) {
        console.warn("Shipping packaging profiles could not be loaded:", error.message);
        productPackagingProfiles = [];
        renderProductPackagingProfiles("");
    }
}

function defaultShippingType(category) {
    return ["fish", "cichlid", "goldfish", "shrimp", "snail", "invertebrates", "plants"].includes(String(category || "").toLowerCase())
        ? "live_aquatic" : "standard";
}

function updateProductShippingFields() {
    const type = elements.shippingType.value;
    const isLive = type === "live_aquatic";
    const isNoParcel = ["manual_quote", "service"].includes(type);
    elements.packageFields.hidden = isLive || isNoParcel;
    if (elements.packagingProfileField) elements.packagingProfileField.hidden = isNoParcel;
    if (isNoParcel) {
        pendingPackagingProfileId = "";
        if (elements.packagingProfileId) elements.packagingProfileId.value = "";
    }
    if (isLive) {
        elements.shippingHint.textContent = "Live aquatic stock: do not enter product-level parcel dimensions. After packing an order, weigh the complete sealed bags and outer thermocol carton and measure the outer carton.";
    } else if (isNoParcel) {
        elements.shippingHint.textContent = type === "service"
            ? "Services do not require parcel measurements."
            : "This item requires a manual shipping quotation. Parcel details can be entered when the order is prepared.";
    } else {
        elements.shippingHint.textContent = "Enter the gross weight and external length, width and height of the complete packed parcel, including protective packaging.";
    }
}

function setProductShipping(shipping = {}, category = "") {
    const fallbackType = defaultShippingType(category);
    elements.shippingType.value = fallbackType === "live_aquatic" && (!shipping.shippingType || shipping.shippingType === "standard")
        ? "live_aquatic"
        : shipping.shippingType || fallbackType;
    elements.packageWeightKg.value = shipping.packageWeightKg ?? "";
    elements.packageLengthCm.value = shipping.packageLengthCm ?? "";
    elements.packageWidthCm.value = shipping.packageWidthCm ?? "";
    elements.packageHeightCm.value = shipping.packageHeightCm ?? "";
    pendingPackagingProfileId = shipping.packagingProfileId || "";
    updateProductShippingFields();
    renderProductPackagingProfiles(pendingPackagingProfileId);
}


function renderSelectedGalleryPreviews(files) {
    elements.gallerySelected.innerHTML = "";
    files.forEach((file, index) => {
        const wrap = document.createElement("div");
        wrap.className = "product-gallery-thumb selected";
        const img = document.createElement("img");
        img.src = URL.createObjectURL(file);
        img.alt = `Selected gallery image ${index + 1}`;
        const caption = document.createElement("small");
        caption.textContent = file.name;
        wrap.append(img, caption);
        elements.gallerySelected.append(wrap);
    });
}

function setSaveLoading(loading) {
    state.isSaving = loading;
    elements.saveButton.disabled = loading;

    elements.saveButton.textContent = loading
        ? "Saving..."
        : "Save product";
}


function setDeleteLoading(loading) {
    state.isDeleting = loading;
    elements.confirmDelete.disabled = loading;

    elements.confirmDelete.textContent = loading
        ? "Deleting..."
        : "Delete product";
}


// =====================================================
// API REQUEST HANDLER
// =====================================================

async function apiRequest(endpoint, options = {}) {
    const response = await fetch(`${API_URL}${endpoint}`, {
        ...options,
        headers: {
            ...(options.body ? {
                "Content-Type": "application/json"
            } : {}),
            "Authorization": `Bearer ${token}`,
            ...options.headers
        }
    });

    let data;

    try {
        data = await response.json();
    } catch {
        data = {};
    }

    if (response.status === 401 || response.status === 403) {
        sessionStorage.removeItem(TOKEN_KEY);
        sessionStorage.removeItem(EMAIL_KEY);

        window.location.replace("login.html");

        throw new Error("Your admin session has expired. Please log in again.");
    }

    if (!response.ok || data.success === false) {
        throw new Error(
            data.message || `Request failed (${response.status}).`
        );
    }

    return data;
}


// =====================================================
// CATEGORY OPTIONS
// =====================================================

function categoryLabel(category) {
    const configured = productCategoryConfigs.find(item => item.slug === String(category || "").toLowerCase());
    if (configured) return configured.name;

    const fallback = {
        fish: "Fish",
        cichlid: "Cichlids",
        goldfish: "Goldfish",
        shrimp: "Shrimp",
        snail: "Snails",
        invertebrates: "Other invertebrates",
        plants: "Aquatic plants",
        equipment: "Equipment",
        food: "Fish food",
        hardscape: "Hardscape"
    };
    const key = String(category || "").toLowerCase();
    return fallback[key] || key.replace(/[_-]+/g, " ").replace(/\\b\\w/g, letter => letter.toUpperCase()) || "Uncategorised";
}

async function loadProductCategoryOptions() {
    try {
        const data = await apiRequest("/categories");
        productCategoryConfigs = Array.isArray(data.categories) ? data.categories : [];
        productCategoryConfigs.sort((a, b) =>
            (Number(a.sortOrder) || 0) - (Number(b.sortOrder) || 0) ||
            String(a.name).localeCompare(String(b.name))
        );

        const activeCategories = productCategoryConfigs.filter(item => item.isActive !== false);
        const selectedFilter = elements.category.value;
        elements.category.innerHTML = [
            '<option value="">All categories</option>',
            ...activeCategories.map(item =>
                `<option value="${escapeHTML(item.slug)}">${escapeHTML(item.name)}</option>`
            )
        ].join("");
        elements.category.value = activeCategories.some(item => item.slug === selectedFilter) ? selectedFilter : "";

        const selectedEditorCategory = elements.categoryInput.value;
        elements.categoryInput.innerHTML = [
            '<option value="">Select category</option>',
            ...productCategoryConfigs.map(item =>
                `<option value="${escapeHTML(item.slug)}" ${item.isActive === false ? "disabled" : ""}>${escapeHTML(item.name)}${item.isActive === false ? " (Inactive)" : ""}</option>`
            )
        ].join("");
        if (productCategoryConfigs.some(item => item.slug === selectedEditorCategory)) {
            elements.categoryInput.value = selectedEditorCategory;
        }
    } catch (error) {
        console.warn("Configured product categories could not be loaded:", error.message);
    }
}


// =====================================================
// PRODUCT STATISTICS
// =====================================================

async function loadStatistics() {
    const [all, available, unavailable] = await Promise.all([
        apiRequest("/products?limit=1"),
        apiRequest("/products?availability=in-stock&limit=1"),
        apiRequest("/products?availability=out-of-stock&limit=1")
    ]);

    elements.total.textContent = all.totalProducts ?? 0;
    elements.inStock.textContent = available.totalProducts ?? 0;
    elements.outOfStock.textContent = unavailable.totalProducts ?? 0;
}


// =====================================================
// PRODUCT TABLE
// =====================================================

function getProductCategoryLabel(category) {
    return categoryLabel(category);
}

function getProductCategoryIcon(category) {
    const configured = productCategoryConfigs.find(item => item.slug === String(category || "").toLowerCase());
    if (configured?.icon) return configured.icon;

    const icons = {
        fish: "🐠", cichlid: "🐟", goldfish: "🐠", shrimp: "🦐",
        snail: "🐚", invertebrates: "🪸", plants: "🌿",
        equipment: "🫧", food: "🥣", hardscape: "🪨"
    };
    return icons[String(category || "").toLowerCase()] || "▦";
}

function renderProducts(products) {
    if (!products.length) {
        elements.tableBody.innerHTML = "";
        elements.emptyState.hidden = false;
        return;
    }

    elements.emptyState.hidden = true;

    elements.tableBody.innerHTML = products.map(product => {
        const stock = Number(product.stock) || 0;
        const available = stock > 0;
        const category = String(product.category || "").toLowerCase();
        const categoryLabel = getProductCategoryLabel(category);
        const listingIsActive = product.isActive !== false;
        const imageMarkup = product.image
            ? `<img src="${escapeHTML(product.image)}" alt="" loading="lazy">`
            : "";

        return `
            <tr>
                <td>
                    <div class="catalogue-product-cell">
                        <div class="catalogue-product-thumb">
                            <span class="catalogue-product-thumb-fallback" aria-hidden="true">${getProductCategoryIcon(category)}</span>
                            ${imageMarkup}
                        </div>
                        <div class="catalogue-product-copy">
                            <strong class="catalogue-product-name">${escapeHTML(product.name)}</strong>
                            <span class="catalogue-product-sku">SKU: ${escapeHTML(product.sku || "Not assigned")}</span>
                            ${product.subcategory ? `<span class="catalogue-product-subcategory">${escapeHTML(product.subcategory)}</span>` : ""}
                        </div>
                    </div>
                </td>

                <td>
                    <span class="catalogue-category-pill">${escapeHTML(categoryLabel)}</span>
                </td>

                <td>
                    <span class="catalogue-price">${formatPrice(product.price)}</span>
                </td>

                <td>
                    <span class="catalogue-inventory-value">${stock}</span>
                    <small class="catalogue-inventory-unit">${stock === 1 ? "unit" : "units"}</small>
                </td>

                <td>
                    <span class="catalogue-status ${available ? "in-stock" : "out"}">
                        <span aria-hidden="true"></span>
                        ${available ? "In stock" : "Out of stock"}
                    </span>
                </td>

                <td>
                    <span class="catalogue-listing-status ${listingIsActive ? "active" : "hidden"}">
                        <span aria-hidden="true"></span>
                        ${listingIsActive ? "Active" : "Hidden"}
                    </span>
                </td>

                <td>
                    <div class="catalogue-actions">
                        <button
                            type="button"
                            class="catalogue-action edit-product"
                            data-id="${escapeHTML(product._id)}"
                            aria-label="Edit ${escapeHTML(product.name)}"
                            title="Edit product"
                        >✎</button>

                        <button
                            type="button"
                            class="catalogue-action delete delete-product"
                            data-id="${escapeHTML(product._id)}"
                            aria-label="Delete ${escapeHTML(product.name)}"
                            title="Delete product"
                        >×</button>
                    </div>
                </td>
            </tr>
        `;
    }).join("");
}


// =====================================================
// LOAD PRODUCT LIST
// =====================================================

async function loadProducts() {
    elements.tableBody.innerHTML = `
        <tr>
            <td colspan="7" class="catalogue-loading">
                Loading your catalogue...
            </td>
        </tr>
    `;

    elements.emptyState.hidden = true;

    const params = new URLSearchParams({
        page: String(state.page),
        limit: String(PAGE_SIZE),
        sort: state.sort
    });

    if (state.search) {
        params.set("search", state.search);
    }

    if (state.category) {
        params.set("category", state.category);
    }

    if (state.availability) {
        params.set("availability", state.availability);
    }

    try {
        const data = await apiRequest(`/products?${params.toString()}`);

        state.products = data.products || [];
        state.totalProducts = data.totalProducts || 0;
        state.totalPages = data.totalPages || 1;
        state.page = data.currentPage || 1;

        renderProducts(state.products);
        updatePagination();

        elements.resultCount.textContent =
            `${state.totalProducts} product${state.totalProducts === 1 ? "" : "s"}`;

    } catch (error) {
        console.error("Product loading error:", error);

        elements.tableBody.innerHTML = `
            <tr>
                <td colspan="7" class="catalogue-loading">
                    Unable to load products. Please try again.
                </td>
            </tr>
        `;

        elements.resultCount.textContent = "Unable to load products";
        showToast(error.message, "error");
    }
}


// =====================================================
// PAGINATION
// =====================================================

function updatePagination() {
    const start = state.totalProducts === 0
        ? 0
        : ((state.page - 1) * PAGE_SIZE) + 1;

    const end = Math.min(
        state.page * PAGE_SIZE,
        state.totalProducts
    );

    elements.paginationInfo.textContent =
        `Showing ${start}–${end} of ${state.totalProducts} products`;

    elements.currentPage.textContent = state.page;

    elements.previousPage.disabled = state.page <= 1;
    elements.nextPage.disabled = state.page >= state.totalPages;
}


// =====================================================
// PRODUCT FORM
// =====================================================


function openProductModal(product = null) {
    baseSpecificationValues = {};
    elements.form.reset();
    hideFormMessage();
    elements.imageFile.value = "";
    elements.galleryFiles.value = "";
    elements.gallerySelected.innerHTML = "";
    renderAdminGallery([]);
    showProductImagePreview(null);
    elements.productId.value = "";

    if (product) {
        elements.modalTitle.textContent = "Edit product";

        elements.productId.value = product._id;
        elements.name.value = product.name || "";
        elements.sku.value = product.sku || "";
        elements.categoryInput.value = product.category || "";
        elements.subcategory.value = product.subcategory || "";
        elements.price.value = product.price ?? "";
        elements.stock.value = product.stock ?? 0;
        elements.size.value = product.size || "";
        elements.care.value = product.care || "Beginner";
        elements.tag.value = product.tag || "";
        elements.image.value = product.image || "";
        showProductImagePreview(product.image || null);
        elements.description.value = product.description || "";
        renderAdminGallery(product.gallery || []);
        setSpecificationFields(
            product.category,
            product.specifications || {}
        );
        setProductShipping(product.shipping || {}, product.category);
        elements.sku.readOnly = true;
        elements.sku.placeholder = "Existing SKU";
        elements.sku.title = "SKU cannot be changed.";
    } else {
        elements.modalTitle.textContent = "Add a product";

        elements.stock.value = 0;
        elements.care.value = "Beginner";
        setProductShipping({}, elements.categoryInput.value);

        elements.sku.value = "";
        elements.sku.readOnly = true;
        elements.sku.placeholder = "Generated automatically when saved";
        elements.sku.title = "SKU will be generated automatically.";
        
        updateSkuPreview();
    }

    elements.modal.classList.add("show");
    elements.modal.setAttribute("aria-hidden", "false");
    document.body.style.overflow = "hidden";

    elements.name.focus();
}



function updateSkuPreview() {
    if (elements.productId.value) return;

    const preview = generateSkuPreview(
        elements.name.value.trim(),
        elements.categoryInput.value
    );

    elements.sku.value = "";
    elements.sku.placeholder = preview
        ? `${preview} (sequence assigned on save)`
        : "Generated automatically when saved";
}


function closeProductModal() {
    elements.modal.classList.remove("show");
    elements.modal.setAttribute("aria-hidden", "true");
    document.body.style.overflow = "";
    elements.form.reset();
    hideFormMessage();
}


// =====================================================
// COLLECT AND VALIDATE FORM DATA
// =====================================================



function getProductFormData() {
    const name = elements.name.value.trim();
    const category = elements.categoryInput.value;
    const priceValue = elements.price.value.trim();
    const stockValue = elements.stock.value.trim();

    if (!name) {
        throw new Error("Product name is required.");
    }

    if (!category) {
        throw new Error("Please select a product category.");
    }

    if (priceValue === "") {
        throw new Error("Product price is required.");
    }

    const price = Number(priceValue);
    const stock = stockValue === "" ? 0 : Number(stockValue);

    if (!Number.isFinite(price) || price < 0) {
        throw new Error("Enter a valid non-negative price.");
    }

    if (!Number.isInteger(stock) || stock < 0) {
        throw new Error("Stock must be a non-negative whole number.");
    }

    const image = elements.image.value.trim();

    if (image) {
        let parsedImage;

        try {
            parsedImage = new URL(image);
        } catch {
            throw new Error("Please enter a valid image URL.");
        }

        if (!["http:", "https:"].includes(parsedImage.protocol)) {
            throw new Error("Image URL must use HTTP or HTTPS.");
        }
    }

    validateCategorySpecificationFields();

    const shippingType = elements.shippingType.value;
    const packageValues = [
        elements.packageWeightKg.value.trim(),
        elements.packageLengthCm.value.trim(),
        elements.packageWidthCm.value.trim(),
        elements.packageHeightCm.value.trim()
    ];
    const hasPackageValues = packageValues.some(value => value !== "");
    const usesProductPackage = !["live_aquatic", "manual_quote", "service"].includes(shippingType);
    if (usesProductPackage && hasPackageValues && packageValues.some(value => value === "")) {
        throw new Error("Enter packed weight, length, width and height, or leave all four blank.");
    }
    if (usesProductPackage && hasPackageValues && packageValues.some(value => !Number.isFinite(Number(value)) || Number(value) <= 0)) {
        throw new Error("Packed weight and dimensions must all be greater than zero.");
    }
    const shipping = {
        shippingType,
        packageWeightKg: usesProductPackage && hasPackageValues ? Number(packageValues[0]) : null,
        packageLengthCm: usesProductPackage && hasPackageValues ? Number(packageValues[1]) : null,
        packageWidthCm: usesProductPackage && hasPackageValues ? Number(packageValues[2]) : null,
        packageHeightCm: usesProductPackage && hasPackageValues ? Number(packageValues[3]) : null,
        packagingProfileId: elements.packagingProfileId?.value || ""
    };

    return {
        name,
        category,
        shipping,
        subcategory: elements.subcategory.value.trim(),
        price,
        stock,
        size: elements.size.value.trim(),
        care: elements.care.value,
        tag: elements.tag.value.trim(),
        image,
        description: elements.description.value.trim(),
        specifications: getSpecificationValues()
    };
}




// =====================================================
// CREATE / UPDATE PRODUCT
// =====================================================


async function saveProduct(event) {
    event.preventDefault();

    if (state.isSaving) return;

    hideFormMessage();

    let productData;

    try {
        productData = getProductFormData();
    } catch (error) {
        showFormMessage(error.message);
        return;
    }

    const productId = elements.productId.value;
    const isEditing = Boolean(productId);

    const endpoint = isEditing
        ? `/products/${encodeURIComponent(productId)}`
        : "/products";

    const method = isEditing ? "PUT" : "POST";

    setSaveLoading(true);

    try {
        const savedData = await apiRequest(endpoint, {
            method,
            body: JSON.stringify(productData)
        });

        const savedProductId =
            savedData.product?._id || productId;

        if (!savedProductId) {
            throw new Error(
                "Product was saved, but its ID was not returned."
            );
        }

        let imageUploadFailed = false;

        if (elements.imageFile.files.length > 0) {
            try {
                await uploadSelectedProductImage(savedProductId);
            } catch (imageError) {
                imageUploadFailed = true;
                console.error("Image upload error:", imageError);
            }
        }

        let galleryUploadFailed = false;
        if (elements.galleryFiles.files.length > 0) {
            try {
                await uploadSelectedGalleryImages(savedProductId);
            } catch (galleryError) {
                galleryUploadFailed = true;
                console.error("Gallery upload error:", galleryError);
            }
        }

        closeProductModal();

        if (imageUploadFailed || galleryUploadFailed) {
            showToast(
                "Product saved, but one or more photo uploads failed. Edit the product to try again.",
                "error"
            );
        } else {
            showToast(
                isEditing
                    ? "Product updated successfully."
                    : "Product added successfully."
            );
        }

        // Load category metadata before rendering product rows and filters.
        await Promise.all([
            loadProductCategoryOptions(),
            loadProductPackagingProfiles()
        ]);

        await Promise.all([
            loadProducts(),
            loadStatistics()
        ]);

    } catch (error) {
        console.error("Save product error:", error);
        showFormMessage(error.message);

    } finally {
        setSaveLoading(false);
    }
}



// =====================================================
// EDIT PRODUCT
// =====================================================

function editProduct(productId) {
    const product = state.products.find(
        item => String(item._id) === String(productId)
    );

    if (!product) {
        showToast("Product information not found. Refresh the page.", "error");
        return;
    }

    openProductModal(product);
}


// =====================================================
// DELETE PRODUCT
// =====================================================

function openDeleteModal(productId) {
    state.deleteProductId = productId;

    elements.deleteModal.classList.add("show");
    elements.deleteModal.setAttribute("aria-hidden", "false");
    document.body.style.overflow = "hidden";
}


function closeDeleteModal() {
    state.deleteProductId = null;

    elements.deleteModal.classList.remove("show");
    elements.deleteModal.setAttribute("aria-hidden", "true");
    document.body.style.overflow = "";
}


async function deleteProduct() {
    if (!state.deleteProductId || state.isDeleting) return;

    setDeleteLoading(true);

    try {
        await apiRequest(
            `/products/${encodeURIComponent(state.deleteProductId)}`,
            { method: "DELETE" }
        );

        closeDeleteModal();

        // Move back one page if the last item on the page was removed
        if (state.products.length === 1 && state.page > 1) {
            state.page--;
        }

        showToast("Product removed from the active catalogue.");

        await Promise.all([
            loadProducts(),
            loadStatistics(),
            loadProductPackagingProfiles()
        ]);

    } catch (error) {
        console.error("Delete product error:", error);
        showToast(error.message, "error");

    } finally {
        setDeleteLoading(false);
    }
}


// =====================================================
// SEARCH AND FILTERS
// =====================================================

let searchTimer;

elements.search.addEventListener("input", () => {
    clearTimeout(searchTimer);

    searchTimer = setTimeout(() => {
        state.search = elements.search.value.trim();
        state.page = 1;
        loadProducts();
    }, 350);
});


elements.category.addEventListener("change", () => {
    state.category = elements.category.value;
    state.page = 1;
    loadProducts();
});


elements.availability.addEventListener("change", () => {
    state.availability = elements.availability.value;
    state.page = 1;
    loadProducts();
});


elements.sort.addEventListener("change", () => {
    state.sort = elements.sort.value;
    state.page = 1;
    loadProducts();
});


// =====================================================
// PAGE NAVIGATION
// =====================================================

elements.previousPage.addEventListener("click", () => {
    if (state.page <= 1) return;

    state.page--;
    loadProducts();
});


elements.nextPage.addEventListener("click", () => {
    if (state.page >= state.totalPages) return;

    state.page++;
    loadProducts();
});


// =====================================================
// TABLE ACTIONS
// =====================================================

elements.tableBody.addEventListener("error", event => {
    if (event.target.matches(".catalogue-product-thumb img")) event.target.remove();
}, true);

elements.tableBody.addEventListener("click", event => {
    const editButton = event.target.closest(".edit-product");
    const deleteButton = event.target.closest(".delete-product");

    if (editButton) {
        editProduct(editButton.dataset.id);
    }

    if (deleteButton) {
        openDeleteModal(deleteButton.dataset.id);
    }
});


// =====================================================
// MODAL EVENTS
// =====================================================

elements.addButton.addEventListener("click", () => {
    window.location.href = "catalog-upload.html";
});


elements.emptyAddButton.addEventListener("click", () => {
    window.location.href = "catalog-upload.html";
});


elements.closeModal.addEventListener("click", closeProductModal);
elements.cancelForm.addEventListener("click", closeProductModal);
elements.modalBackdrop.addEventListener("click", closeProductModal);
elements.name.addEventListener("input", updateSkuPreview);
elements.categoryInput.addEventListener("change", () => {
    renderSpecificationFields(elements.categoryInput.value);
    if (!elements.productId.value) {
        elements.shippingType.value = defaultShippingType(elements.categoryInput.value);
        updateProductShippingFields();
        renderProductPackagingProfiles(pendingPackagingProfileId);
    }
    updateSkuPreview();
});
elements.shippingType.addEventListener("change", () => {
    updateProductShippingFields();
    renderProductPackagingProfiles(pendingPackagingProfileId);
});
elements.packagingProfileId?.addEventListener("change", () => {
    pendingPackagingProfileId = elements.packagingProfileId.value;
});
elements.imageFile.addEventListener("change", () => {
    const file = elements.imageFile.files[0];

    if (!file) {
        showProductImagePreview(elements.image.value);
        return;
    }

    const allowedTypes = [
        "image/jpeg",
        "image/png",
        "image/webp"
    ];

    if (!allowedTypes.includes(file.type)) {
        elements.imageFile.value = "";
        showFormMessage("Choose a JPG, PNG or WEBP image.");
        return;
    }

    if (file.size > 5 * 1024 * 1024) {
        elements.imageFile.value = "";
        showFormMessage("Image must be 5 MB or smaller.");
        return;
    }

    hideFormMessage();

    const previewUrl = URL.createObjectURL(file);
    showProductImagePreview(previewUrl);
});

elements.removeImage.addEventListener("click", () => {
    elements.imageFile.value = "";
    elements.image.value = "";
    showProductImagePreview(null);
});

elements.galleryFiles.addEventListener("change", () => {
    const files = Array.from(elements.galleryFiles.files || []);
    const allowedTypes = ["image/jpeg", "image/png", "image/webp"];
    if (state.currentGallery.length + files.length > 8) {
        elements.galleryFiles.value = "";
        elements.gallerySelected.innerHTML = "";
        showFormMessage(`You can add only ${8 - state.currentGallery.length} more gallery image(s). Maximum is 8.`);
        return;
    }
    const invalid = files.find(file => !allowedTypes.includes(file.type) || file.size > 5 * 1024 * 1024);
    if (invalid) {
        elements.galleryFiles.value = "";
        elements.gallerySelected.innerHTML = "";
        showFormMessage(!allowedTypes.includes(invalid.type) ? "Gallery images must be JPG, PNG or WEBP." : "Each gallery image must be 5 MB or smaller.");
        return;
    }
    hideFormMessage();
    renderSelectedGalleryPreviews(files);
});

elements.form.addEventListener("submit", saveProduct);


elements.cancelDelete.addEventListener("click", closeDeleteModal);
elements.deleteBackdrop.addEventListener("click", closeDeleteModal);
elements.confirmDelete.addEventListener("click", deleteProduct);


// Close open modal with Escape
document.addEventListener("keydown", event => {
    if (event.key !== "Escape") return;

    if (elements.modal.classList.contains("show")) {
        closeProductModal();
    }

    if (elements.deleteModal.classList.contains("show")) {
        closeDeleteModal();
    }

    closeSidebar();
});


// =====================================================
// MOBILE SIDEBAR
// =====================================================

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


elements.menuButton.addEventListener("click", () => {
    const isOpen = elements.sidebar.classList.contains("open");

    if (isOpen) {
        closeSidebar();
    } else {
        openSidebar();
    }
});


elements.sidebarBackdrop.addEventListener("click", closeSidebar);


// =====================================================
// LOGOUT
// =====================================================

elements.logout.addEventListener("click", () => {
    sessionStorage.removeItem(TOKEN_KEY);
    sessionStorage.removeItem(EMAIL_KEY);

    window.location.replace("login.html");
});


// =====================================================
// INITIALIZE
// =====================================================

async function initializeProductsPage() {
    try {
        await Promise.all([
            loadProducts(),
            loadStatistics(),
            loadProductPackagingProfiles()
        ]);
    } catch (error) {
        console.error("Product page initialization error:", error);
    }
}

initializeProductsPage();


