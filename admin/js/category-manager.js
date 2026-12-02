// =====================================================
// MIZUMI AQUATICS — CATEGORY & FIELD MANAGER
// MongoDB-backed admin configuration
// =====================================================

const API_URL = "http://localhost:5000/api/v1";
const TOKEN_KEY = "mizumiAdminToken";
const EMAIL_KEY = "mizumiAdminEmail";

const token = sessionStorage.getItem(TOKEN_KEY);
if (!token) window.location.replace("login.html");

const $ = id => document.getElementById(id);

const elements = {
    adminEmail: $("adminEmail"),
    sidebar: $("adminSidebar"),
    menuButton: $("mobileMenuButton"),
    sidebarBackdrop: $("sidebarBackdrop"),
    logout: $("logoutButton"),

    categoryCount: $("categoryCount"),
    categoryList: $("categoryList"),
    categoryBreadcrumb: $("categoryBreadcrumb"),
    categorySearch: $("categorySearchInput"),
    clearCategorySearch: $("clearCategorySearch"),
    editorEmpty: $("categoryEditorEmpty"),
    editor: $("categoryEditor"),

    detailsForm: $("categoryDetailsForm"),
    slug: $("categorySlug"),
    slugDisplay: $("categorySlugDisplay"),
    parent: $("categoryParent"),
    name: $("categoryName"),
    skuCode: $("categorySkuCode"),
    icon: $("categoryIcon"),
    description: $("categoryDescription"),
    active: $("categoryActive"),
    detailsStatus: $("categoryDetailsStatus"),
    saveCategoryDetails: $("saveCategoryDetails"),

    fieldsList: $("categoryFieldsList"),
    fieldsEmpty: $("categoryFieldsEmpty"),
    fieldsStatus: $("categoryFieldsStatus"),
    addField: $("addCategoryField"),
    saveFields: $("saveCategoryFields"),

    createModal: $("createCategoryModal"),
    openCreate: $("openCreateCategory"),
    closeCreate: $("closeCreateCategory"),
    cancelCreate: $("cancelCreateCategory"),
    createBackdrop: $("createCategoryBackdrop"),
    createForm: $("createCategoryForm"),
    newName: $("newCategoryName"),
    newParent: $("newCategoryParent"),
    newSkuCode: $("newCategorySkuCode"),
    newIcon: $("newCategoryIcon"),
    newDescription: $("newCategoryDescription"),
    createError: $("createCategoryError"),
    createSubmit: $("createCategorySubmit"),

    toast: $("categoryToast")
};

const state = {
    categories: [],
    selectedSlug: "",
    searchTerm: "",
    savingDetails: false,
    savingFields: false,
    creating: false,
    dirty: false
};

const FIELD_TYPES = [
    ["text", "Short text"],
    ["textarea", "Long text"],
    ["number", "Number"],
    ["select", "Dropdown"],
    ["checkbox", "Checkbox"],
    ["date", "Date"]
];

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

function showToast(message, type = "success") {
    elements.toast.textContent = message;
    elements.toast.className = `category-toast show ${type}`;
    clearTimeout(showToast.timer);
    showToast.timer = setTimeout(() => {
        elements.toast.className = "category-toast";
    }, 3500);
}

function setStatus(element, message, type = "") {
    element.textContent = message;
    element.className = type;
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
        sessionStorage.removeItem(TOKEN_KEY);
        sessionStorage.removeItem(EMAIL_KEY);
        window.location.replace("login.html");
        throw new Error("Your admin session has expired. Please log in again.");
    }

    if (!response.ok || data.success === false) {
        throw new Error(data.message || `Request failed (${response.status}).`);
    }

    return data;
}

function selectedCategory() {
    return state.categories.find(category => category.slug === state.selectedSlug) || null;
}

function categoryChildren(parentSlug = null) {
    return state.categories
        .filter(category => (category.parentSlug || null) === (parentSlug || null))
        .sort((a, b) =>
            (Number(a.sortOrder) || 0) - (Number(b.sortOrder) || 0) ||
            String(a.name).localeCompare(String(b.name))
        );
}

function categoryAncestors(slug) {
    const bySlug = new Map(state.categories.map(category => [category.slug, category]));
    const path = [];
    const visited = new Set();
    let current = bySlug.get(slug);

    while (current && !visited.has(current.slug)) {
        visited.add(current.slug);
        path.unshift(current);
        current = current.parentSlug ? bySlug.get(current.parentSlug) : null;
    }

    return path;
}

function categoryPathLabel(category) {
    return category ? categoryAncestors(category.slug).map(item => item.name).join(" / ") : "";
}

function renderCategoryList() {
    const activeCount = state.categories.filter(category => category.isAvailable !== false && category.isActive !== false).length;
    elements.categoryCount.textContent = `${activeCount} active`;

    if (state.searchTerm) {
        const matches = state.categories.filter(category => {
            const searchable = `${category.name} ${category.slug} ${categoryPathLabel(category)}`.toLowerCase();
            return searchable.includes(state.searchTerm);
        });
        elements.categoryList.innerHTML = `
            <section class="category-tree-column category-tree-search-results" aria-label="Category search results">
                <div class="category-tree-column-heading"><span>Search results</span><small>${matches.length}</small></div>
                <div class="category-tree-column-items">
                    ${matches.length ? matches.map(category => {
                        const selected = category.slug === state.selectedSlug;
                        const inactive = category.isActive === false || category.isAvailable === false;
                        return `
                            <button type="button" class="category-list-item ${selected ? "active" : ""} ${inactive ? "inactive" : ""}" data-category-slug="${escapeHTML(category.slug)}" aria-pressed="${selected ? "true" : "false"}">
                                <span class="category-list-icon">${escapeHTML(category.icon || "▦")}</span>
                                <span class="category-list-copy">
                                    <strong>${escapeHTML(category.name)}</strong>
                                    <small>${escapeHTML(categoryPathLabel(category))} · ${escapeHTML(category.skuCode)}</small>
                                </span>
                            </button>
                        `;
                    }).join("") : '<div class="category-tree-empty">No matching categories found.</div>'}
                </div>
            </section>
        `;
        const selected = selectedCategory();
        elements.categoryBreadcrumb.innerHTML = selected
            ? `<span class="category-tree-breadcrumb-label">SELECTED PATH</span><strong>${escapeHTML(categoryPathLabel(selected))}</strong>`
            : `<span class="category-tree-breadcrumb-label">SEARCH</span><strong>${matches.length} matching categories</strong>`;
        return;
    }

    const path = categoryAncestors(state.selectedSlug);
    const columns = Math.max(1, path.length + (state.selectedSlug ? 1 : 0));
    const columnHTML = [];

    for (let level = 0; level < columns; level++) {
        const parent = level === 0 ? null : path[level - 1];
        const selectedAtLevel = path[level]?.slug || "";
        const children = categoryChildren(parent?.slug || null);
        const heading = parent ? parent.name : "Top level";

        columnHTML.push(`
            <section class="category-tree-column" aria-label="${escapeHTML(heading)} categories">
                <div class="category-tree-column-heading">
                    <span>${escapeHTML(heading)}</span>
                    <small>${children.length}</small>
                </div>
                <div class="category-tree-column-items">
                    ${children.length ? children.map(category => {
                        const selected = category.slug === selectedAtLevel;
                        const childCount = categoryChildren(category.slug).length;
                        const inactive = category.isActive === false || category.isAvailable === false;
                        return `
                            <button type="button"
                                class="category-list-item ${selected ? "active" : ""} ${inactive ? "inactive" : ""}"
                                data-category-slug="${escapeHTML(category.slug)}"
                                aria-pressed="${selected ? "true" : "false"}">
                                <span class="category-list-icon">${escapeHTML(category.icon || "▦")}</span>
                                <span class="category-list-copy">
                                    <strong>${escapeHTML(category.name)}</strong>
                                    <small>${childCount ? `${childCount} subcategor${childCount === 1 ? "y" : "ies"}` : "Product category"} · ${escapeHTML(category.skuCode)}</small>
                                </span>
                                ${childCount ? '<span class="category-tree-next" aria-hidden="true">›</span>' : ""}
                                ${inactive ? '<span class="category-list-state">INACTIVE</span>' : ""}
                            </button>
                        `;
                    }).join("") : '<div class="category-tree-empty">No child categories yet.</div>'}
                </div>
            </section>
        `);
    }

    elements.categoryList.innerHTML = columnHTML.join("");
    const selected = selectedCategory();
    elements.categoryBreadcrumb.innerHTML = selected
        ? `<span class="category-tree-breadcrumb-label">SELECTED PATH</span><strong>${escapeHTML(categoryPathLabel(selected))}</strong>`
        : '<span class="category-tree-breadcrumb-label">CATEGORY PATH</span><strong>Select a category to explore its hierarchy.</strong>';
}

function isCategoryDescendant(candidateSlug, ancestorSlug) {
    let current = state.categories.find(category => category.slug === candidateSlug);
    const visited = new Set();
    while (current?.parentSlug && !visited.has(current.slug)) {
        if (current.parentSlug === ancestorSlug) return true;
        visited.add(current.slug);
        current = state.categories.find(category => category.slug === current.parentSlug);
    }
    return false;
}

function populateParentSelect(select, selectedParentSlug = "", excludedSlug = "") {
    const options = state.categories
        .filter(category => category.slug !== excludedSlug && !isCategoryDescendant(category.slug, excludedSlug))
        .sort((a, b) => String(a.name).localeCompare(String(b.name)));

    select.innerHTML = '<option value="">No parent (top level)</option>' + options.map(category => {
        const path = categoryPathLabel(category);
        return `<option value="${escapeHTML(category.slug)}">${escapeHTML(path)}</option>`;
    }).join("");
    select.value = selectedParentSlug || "";
}

function renderCategoryDetails(category) {
    elements.editor.hidden = false;
    elements.editorEmpty.hidden = true;
    elements.slug.value = category.slug;
    elements.slugDisplay.value = category.slug;
    populateParentSelect(elements.parent, category.parentSlug || "", category.slug);
    elements.name.value = category.name || "";
    elements.skuCode.value = category.skuCode || "";
    elements.icon.value = category.icon || "";
    elements.description.value = category.description || "";
    elements.active.checked = category.isActive !== false;
    $("selectedCategoryTitle").textContent = category.name || "Category settings";
    setStatus(elements.detailsStatus, "");
    setStatus(elements.fieldsStatus, "");
    renderFields(category.fields || []);
    state.dirty = false;
}

function selectCategory(slug) {
    if (state.dirty && state.selectedSlug !== slug) {
        const shouldDiscard = window.confirm("You have unsaved field changes. Discard them and switch categories?");
        if (!shouldDiscard) return;
    }

    state.selectedSlug = slug;
    renderCategoryList();
    const category = selectedCategory();
    if (category) {
        renderCategoryDetails(category);
    } else {
        elements.editor.hidden = true;
        elements.editorEmpty.hidden = false;
    }
}

function fieldTypeOptions(selected) {
    return FIELD_TYPES.map(([value, label]) =>
        `<option value="${value}" ${selected === value ? "selected" : ""}>${label}</option>`
    ).join("");
}

function renderFieldCard(field = {}, index = 0) {
    const type = FIELD_TYPES.some(([value]) => value === field.type) ? field.type : "text";
    const options = Array.isArray(field.options) ? field.options.join("\n") : "";
    const visible = field.visible !== false;
    const required = field.required === true && visible;

    const card = document.createElement("article");
    card.className = `category-field-card ${visible ? "" : "is-hidden"}`;
    card.dataset.fieldCard = "";
    card.innerHTML = `
        <div class="category-field-card-top">
            <div class="category-field-card-title">
                <span class="category-field-index">${String(index + 1).padStart(2, "0")}</span>
                <span data-field-heading>${escapeHTML(field.label || "New field")}</span>
            </div>
            <button type="button" class="category-field-remove" data-remove-field>Remove field</button>
        </div>

        <div class="category-field-grid">
            <label>
                Field label
                <input type="text" data-field-label maxlength="80" required value="${escapeHTML(field.label || "")}" placeholder="e.g. Scientific name">
            </label>
            <label>
                Field key
                <input type="text" data-field-key maxlength="40" value="${escapeHTML(field.key || "")}" placeholder="Auto-generated from label">
            </label>
            <label>
                Input type
                <select data-field-type>${fieldTypeOptions(type)}</select>
            </label>
            <label>
                Unit (optional)
                <input type="text" data-field-unit maxlength="24" value="${escapeHTML(field.unit || "")}" placeholder="e.g. cm, watts, °C">
            </label>
            <label class="field-wide">
                Placeholder
                <input type="text" data-field-placeholder maxlength="120" value="${escapeHTML(field.placeholder || "")}" placeholder="Short hint shown inside the input">
            </label>
            <label class="field-wide">
                Help text
                <input type="text" data-field-help maxlength="240" value="${escapeHTML(field.helpText || "")}" placeholder="Explain what information should be entered">
            </label>
        </div>

        <div class="category-field-options" data-field-options-wrap ${type === "select" ? "" : "hidden"}>
            <label class="category-field-grid">
                <span class="field-wide">
                    Dropdown options (one option per line)
                    <textarea data-field-options rows="3" placeholder="Beginner&#10;Intermediate&#10;Advanced">${escapeHTML(options)}</textarea>
                    <small>Only used when the input type is Dropdown.</small>
                </span>
            </label>
        </div>

        <div class="category-field-grid category-field-limits" data-field-limits ${type === "number" ? "" : "hidden"}>
            <label>
                Minimum value (optional)
                <input type="number" step="any" data-field-min value="${field.minValue ?? ""}" placeholder="No minimum">
            </label>
            <label>
                Maximum value (optional)
                <input type="number" step="any" data-field-max value="${field.maxValue ?? ""}" placeholder="No maximum">
            </label>
        </div>

        <div class="category-field-toggles">
            <label class="category-field-toggle">
                <input type="checkbox" data-field-visible ${visible ? "checked" : ""}>
                Visible in product form
            </label>
            <label class="category-field-toggle">
                <input type="checkbox" data-field-required ${required ? "checked" : ""} ${visible ? "" : "disabled"}>
                Required field
            </label>
        </div>
    `;

    return card;
}

function renderFields(fields) {
    elements.fieldsList.innerHTML = "";
    const safeFields = Array.isArray(fields) ? fields : [];
    safeFields.forEach((field, index) => elements.fieldsList.append(renderFieldCard(field, index)));
    elements.fieldsEmpty.hidden = safeFields.length > 0;
}

function refreshFieldCard(card) {
    const label = card.querySelector("[data-field-label]").value.trim();
    const type = card.querySelector("[data-field-type]").value;
    const visible = card.querySelector("[data-field-visible]").checked;
    const required = card.querySelector("[data-field-required]");
    card.querySelector("[data-field-heading]").textContent = label || "New field";
    card.querySelector("[data-field-options-wrap]").hidden = type !== "select";
    card.querySelector("[data-field-limits]").hidden = type !== "number";
    required.disabled = !visible;
    if (!visible) required.checked = false;
    card.classList.toggle("is-hidden", !visible);
}

function collectFields() {
    const cards = Array.from(elements.fieldsList.querySelectorAll("[data-field-card]"));
    return cards.map((card, index) => {
        const label = card.querySelector("[data-field-label]").value.trim();
        if (!label) throw new Error(`Enter a label for field ${index + 1}.`);

        const visible = card.querySelector("[data-field-visible]").checked;
        const required = visible && card.querySelector("[data-field-required]").checked;
        const type = card.querySelector("[data-field-type]").value;
        const optionsText = card.querySelector("[data-field-options]").value;
        const options = optionsText.split("\n").map(value => value.trim()).filter(Boolean);
        if (type === "select" && !options.length) {
            throw new Error(`Add at least one dropdown option for "${label}".`);
        }

        const minRaw = card.querySelector("[data-field-min]").value.trim();
        const maxRaw = card.querySelector("[data-field-max]").value.trim();
        const minValue = type === "number" && minRaw !== "" ? Number(minRaw) : null;
        const maxValue = type === "number" && maxRaw !== "" ? Number(maxRaw) : null;
        if ((minValue !== null && !Number.isFinite(minValue)) ||
            (maxValue !== null && !Number.isFinite(maxValue)) ||
            (minValue !== null && maxValue !== null && minValue > maxValue)) {
            throw new Error(`Check the number limits for "${label}".`);
        }

        return {
            key: card.querySelector("[data-field-key]").value.trim(),
            label,
            type,
            visible,
            required,
            unit: card.querySelector("[data-field-unit]").value.trim(),
            placeholder: card.querySelector("[data-field-placeholder]").value.trim(),
            helpText: card.querySelector("[data-field-help]").value.trim(),
            options: type === "select" ? options : [],
            minValue,
            maxValue
        };
    });
}

function updateCategoryInState(updatedCategory) {
    const index = state.categories.findIndex(category => category.slug === updatedCategory.slug);
    if (index >= 0) state.categories[index] = updatedCategory;
    renderCategoryList();
    renderCategoryDetails(updatedCategory);
}

async function saveCategoryDetails(event) {
    event.preventDefault();
    if (state.savingDetails) return;
    const category = selectedCategory();
    if (!category) return;

    const name = elements.name.value.trim();
    const skuCode = elements.skuCode.value.trim().toUpperCase();
    if (!name) return setStatus(elements.detailsStatus, "Category name is required.", "error");
    if (!/^[A-Z0-9]{2,5}$/.test(skuCode)) {
        return setStatus(elements.detailsStatus, "SKU code must be 2–5 letters or numbers.", "error");
    }

    state.savingDetails = true;
    elements.saveCategoryDetails.disabled = true;
    elements.saveCategoryDetails.textContent = "Saving...";
    setStatus(elements.detailsStatus, "");

    try {
        const data = await apiRequest(`/categories/${encodeURIComponent(category.slug)}`, {
            method: "PUT",
            body: JSON.stringify({
                name,
                parentSlug: elements.parent.value || null,
                skuCode,
                icon: elements.icon.value.trim(),
                description: elements.description.value.trim(),
                isActive: elements.active.checked,
                fields: collectFields()
            })
        });
        updateCategoryInState(data.category);
        showToast("Category details saved.");
    } catch (error) {
        setStatus(elements.detailsStatus, error.message, "error");
        showToast(error.message, "error");
    } finally {
        state.savingDetails = false;
        elements.saveCategoryDetails.disabled = false;
        elements.saveCategoryDetails.textContent = "Save category details";
    }
}

async function saveCategoryFields() {
    if (state.savingFields) return;
    const category = selectedCategory();
    if (!category) return;

    let fields;
    try {
        fields = collectFields();
    } catch (error) {
        setStatus(elements.fieldsStatus, error.message, "error");
        return;
    }

    state.savingFields = true;
    elements.saveFields.disabled = true;
    elements.saveFields.textContent = "Saving fields...";
    setStatus(elements.fieldsStatus, "");

    try {
        const data = await apiRequest(`/categories/${encodeURIComponent(category.slug)}`, {
            method: "PUT",
            body: JSON.stringify({ fields })
        });
        updateCategoryInState(data.category);
        state.dirty = false;
        showToast("Field settings saved.");
    } catch (error) {
        setStatus(elements.fieldsStatus, error.message, "error");
        showToast(error.message, "error");
    } finally {
        state.savingFields = false;
        elements.saveFields.disabled = false;
        elements.saveFields.textContent = "Save field settings";
    }
}

function openCreateModal() {
    elements.createForm.reset();
    const selected = selectedCategory();
    const defaultParent = selected && selected.isActive !== false && selected.isAvailable !== false ? selected.slug : "";
    populateParentSelect(elements.newParent, defaultParent);
    elements.createError.hidden = true;
    elements.createModal.classList.add("show");
    elements.createModal.setAttribute("aria-hidden", "false");
    document.body.style.overflow = "hidden";
    elements.newName.focus();
}

function closeCreateModal() {
    elements.createModal.classList.remove("show");
    elements.createModal.setAttribute("aria-hidden", "true");
    document.body.style.overflow = "";
}

async function createCategory(event) {
    event.preventDefault();
    if (state.creating) return;

    const name = elements.newName.value.trim();
    const skuCode = elements.newSkuCode.value.trim().toUpperCase();
    if (!name) {
        elements.createError.textContent = "Enter a category name.";
        elements.createError.hidden = false;
        return;
    }
    if (!/^[A-Z0-9]{2,5}$/.test(skuCode)) {
        elements.createError.textContent = "SKU code must be 2–5 letters or numbers.";
        elements.createError.hidden = false;
        return;
    }

    state.creating = true;
    elements.createSubmit.disabled = true;
    elements.createSubmit.textContent = "Creating...";
    elements.createError.hidden = true;

    try {
        const data = await apiRequest("/categories", {
            method: "POST",
            body: JSON.stringify({
                name,
                parentSlug: elements.newParent.value || null,
                skuCode,
                icon: elements.newIcon.value.trim(),
                description: elements.newDescription.value.trim()
            })
        });
        closeCreateModal();
        await loadCategories(data.category.slug);
        showToast("Category created. Add its product fields next.");
    } catch (error) {
        elements.createError.textContent = error.message;
        elements.createError.hidden = false;
    } finally {
        state.creating = false;
        elements.createSubmit.disabled = false;
        elements.createSubmit.textContent = "Create category";
    }
}

async function loadCategories(selectSlug = "") {
    elements.categoryList.innerHTML = '<div class="category-list-loading">Loading categories...</div>';
    try {
        const data = await apiRequest("/categories");
        state.categories = Array.isArray(data.categories) ? data.categories : [];
        state.categories.sort((a, b) =>
            (Number(a.sortOrder) || 0) - (Number(b.sortOrder) || 0) ||
            String(a.name).localeCompare(String(b.name))
        );
        const nextSlug = selectSlug || state.selectedSlug ||
            state.categories.find(category => category.isActive !== false)?.slug ||
            state.categories[0]?.slug || "";
        state.selectedSlug = "";
        renderCategoryList();
        if (nextSlug) selectCategory(nextSlug);
        else {
            elements.editor.hidden = true;
            elements.editorEmpty.hidden = false;
        }
    } catch (error) {
        elements.categoryList.innerHTML = `<div class="category-list-empty">${escapeHTML(error.message)}</div>`;
        showToast(error.message, "error");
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

elements.categorySearch.addEventListener("input", () => {
    state.searchTerm = elements.categorySearch.value.trim().toLowerCase();
    elements.clearCategorySearch.hidden = !state.searchTerm;
    renderCategoryList();
});

elements.clearCategorySearch.addEventListener("click", () => {
    elements.categorySearch.value = "";
    state.searchTerm = "";
    elements.clearCategorySearch.hidden = true;
    renderCategoryList();
    elements.categorySearch.focus();
});

elements.categoryList.addEventListener("click", event => {
    const button = event.target.closest("[data-category-slug]");
    if (!button) return;
    if (state.searchTerm) {
        state.searchTerm = "";
        elements.categorySearch.value = "";
        elements.clearCategorySearch.hidden = true;
    }
    selectCategory(button.dataset.categorySlug);
});

elements.fieldsList.addEventListener("click", event => {
    const removeButton = event.target.closest("[data-remove-field]");
    if (!removeButton) return;
    const card = removeButton.closest("[data-field-card]");
    card.remove();
    Array.from(elements.fieldsList.querySelectorAll("[data-field-card]")).forEach((item, index) => {
        item.querySelector(".category-field-index").textContent = String(index + 1).padStart(2, "0");
    });
    elements.fieldsEmpty.hidden = elements.fieldsList.children.length > 0;
    state.dirty = true;
});

elements.fieldsList.addEventListener("input", event => {
    const card = event.target.closest("[data-field-card]");
    if (!card) return;
    if (event.target.matches("[data-field-label]")) refreshFieldCard(card);
    state.dirty = true;
});

elements.fieldsList.addEventListener("change", event => {
    const card = event.target.closest("[data-field-card]");
    if (!card) return;
    if (event.target.matches("[data-field-type], [data-field-visible]")) refreshFieldCard(card);
    state.dirty = true;
});

elements.addField.addEventListener("click", () => {
    const count = elements.fieldsList.querySelectorAll("[data-field-card]").length;
    if (count >= 50) return showToast("A category can have up to 50 fields.", "error");
    const card = renderFieldCard({
        key: "",
        label: "",
        type: "text",
        visible: true,
        required: false,
        options: []
    }, count);
    elements.fieldsList.append(card);
    elements.fieldsEmpty.hidden = true;
    state.dirty = true;
    card.querySelector("[data-field-label]").focus();
});

elements.detailsForm.addEventListener("submit", saveCategoryDetails);
elements.saveFields.addEventListener("click", saveCategoryFields);
elements.openCreate.addEventListener("click", openCreateModal);
elements.closeCreate.addEventListener("click", closeCreateModal);
elements.cancelCreate.addEventListener("click", closeCreateModal);
elements.createBackdrop.addEventListener("click", closeCreateModal);
elements.createForm.addEventListener("submit", createCategory);

elements.fieldsList.addEventListener("change", () => {
    state.dirty = true;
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

document.addEventListener("keydown", event => {
    if (event.key === "Escape") {
        if (elements.createModal.classList.contains("show")) closeCreateModal();
        closeSidebar();
    }
});

initializeCategoryManager();

async function initializeCategoryManager() {
    await loadCategories();
}
