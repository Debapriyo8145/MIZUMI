// =====================================================
// MIZUMI AQUATICS — HIERARCHICAL PRODUCT CATEGORY PICKER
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
    search: $("categorySearch"),
    clearSearch: $("clearCategorySearch"),
    breadcrumb: $("categoryBreadcrumb"),
    columns: $("categoryColumns"),
    hint: $("categorySelectionHint"),
    continue: $("continueToDetails")
};
const editProductId = new URLSearchParams(window.location.search).get("edit") || "";
const state = { categories: [], selectedSlug: "", search: "", editProduct: null };

const adminEmail = sessionStorage.getItem(EMAIL_KEY);
if (adminEmail) elements.adminEmail.textContent = adminEmail;

function escapeHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, character => ({
        "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    })[character]);
}

function categoryBySlug(slug) {
    return state.categories.find(category => category.slug === slug) || null;
}

function childrenOf(parentSlug = null) {
    return state.categories
        .filter(category => (category.parentSlug || null) === (parentSlug || null))
        .sort((a, b) => (Number(a.sortOrder) || 0) - (Number(b.sortOrder) || 0) ||
            String(a.name).localeCompare(String(b.name)));
}

function ancestorsOf(slug) {
    const result = [];
    const visited = new Set();
    let current = categoryBySlug(slug);
    while (current && !visited.has(current.slug)) {
        visited.add(current.slug);
        result.unshift(current);
        current = current.parentSlug ? categoryBySlug(current.parentSlug) : null;
    }
    return result;
}

function selectedCategory() {
    return categoryBySlug(state.selectedSlug);
}

function updateSelection() {
    const category = selectedCategory();
    const isUsable = Boolean(category && category.isLeaf === true && category.isAvailable !== false && category.isActive !== false);
    elements.continue.disabled = !isUsable;

    if (!category) {
        elements.hint.textContent = "Select a category. Categories with children open another level; only final-level categories can be used for products.";
    } else if (!isUsable) {
        elements.hint.textContent = `${category.name} contains subcategories. Select a final-level category in the next column.`;
    } else {
        elements.hint.textContent = `${ancestorsOf(category.slug).map(item => item.name).join("  ›  ")} selected. Continue to enter product details.`;
    }

    const path = category ? ancestorsOf(category.slug).map(item => item.name) : [];
    elements.breadcrumb.innerHTML = path.length
        ? `<span>SELECTED PATH</span><strong>${escapeHTML(path.join(" / "))}</strong>`
        : '<span>SELECTED PATH</span><strong>Select a category to begin.</strong>';
}

function renderSearchResults() {
    const matches = state.categories.filter(category =>
        category.isAvailable !== false &&
        `${category.name} ${category.slug} ${ancestorsOf(category.slug).map(item => item.name).join(" ")}`.toLowerCase().includes(state.search)
    );
    elements.columns.innerHTML = `
        <section class="catalog-category-column catalog-category-search-results">
            <div class="catalog-category-column-heading"><strong>Search results</strong><small>${matches.length}</small></div>
            <div class="catalog-category-column-list">
                ${matches.length ? matches.map(category => {
                    const selected = category.slug === state.selectedSlug;
                    const hasChildren = category.isLeaf === false;
                    const path = ancestorsOf(category.slug).map(item => item.name).join(" / ");
                    return `
                        <button type="button" class="catalog-category-option ${selected ? "selected" : ""}" data-category-slug="${escapeHTML(category.slug)}">
                            <span class="catalog-category-option-copy"><strong>${escapeHTML(category.name)}</strong><small>${escapeHTML(path)}</small></span>
                            <span class="catalog-category-option-arrow">${hasChildren ? "›" : category.isLeaf ? "✓" : ""}</span>
                        </button>
                    `;
                }).join("") : '<p class="catalog-category-empty">No matching categories found.</p>'}
            </div>
        </section>`;
    updateSelection();
}

function renderColumns() {
    if (state.search) {
        renderSearchResults();
        return;
    }

    const path = ancestorsOf(state.selectedSlug);
    const selected = selectedCategory();
    const columnCount = Math.max(1, path.length + (selected && selected.isLeaf === false ? 1 : 0));
    const markup = [];

    for (let level = 0; level < columnCount; level++) {
        const parent = level === 0 ? null : path[level - 1];
        const selectedAtLevel = path[level]?.slug || "";
        const children = childrenOf(parent?.slug || null);
        const heading = parent ? parent.name : "Top-level categories";

        markup.push(`
            <section class="catalog-category-column" aria-label="${escapeHTML(heading)}">
                <div class="catalog-category-column-heading"><strong>${escapeHTML(heading)}</strong><small>${children.length}</small></div>
                <div class="catalog-category-column-list">
                    ${children.length ? children.map(category => {
                        const selected = category.slug === selectedAtLevel;
                        const active = category.isActive !== false && category.isAvailable !== false;
                        const hasChildren = category.isLeaf === false;
                        return `
                            <button type="button"
                                class="catalog-category-option ${selected ? "selected" : ""} ${active ? "" : "inactive"}"
                                data-category-slug="${escapeHTML(category.slug)}"
                                ${active ? "" : "disabled"}>
                                <span class="catalog-category-option-copy">
                                    <strong>${escapeHTML(category.name)}</strong>
                                    <small>${hasChildren ? "Choose a subcategory" : "Final category"}</small>
                                </span>
                                <span class="catalog-category-option-arrow">${hasChildren ? "›" : selected ? "✓" : ""}</span>
                            </button>`;
                    }).join("") : '<p class="catalog-category-empty">No categories at this level.</p>'}
                </div>
            </section>`);
    }

    elements.columns.innerHTML = markup.join("");
    updateSelection();

    const selectedColumn = elements.columns.querySelector(".catalog-category-column:last-child");
    if (selectedColumn) selectedColumn.scrollIntoView({ block: "nearest", inline: "end", behavior: "smooth" });
}

function selectCategory(slug) {
    const category = categoryBySlug(slug);
    if (!category || category.isActive === false || category.isAvailable === false) return;
    state.selectedSlug = category.slug;
    elements.search.value = "";
    state.search = "";
    elements.clearSearch.hidden = true;
    renderColumns();
}

async function loadCategories() {
    elements.columns.innerHTML = '<div class="catalog-loading">Loading categories...</div>';
    try {
        const response = await fetch(`${API_URL}/categories`, {
            headers: { Authorization: `Bearer ${token}`, Accept: "application/json" }
        });
        const data = await response.json().catch(() => ({}));
        if (response.status === 401 || response.status === 403) {
            sessionStorage.removeItem(TOKEN_KEY);
            sessionStorage.removeItem(EMAIL_KEY);
            window.location.replace("login.html");
            return;
        }
        if (!response.ok || !data.success) throw new Error(data.message || "Unable to load product categories.");
        state.categories = Array.isArray(data.categories) ? data.categories : [];

        // When changing an existing product category, load its current category
        // and keep the product ID through the category-selection step.
        if (editProductId) {
            const productData = await fetch(`${API_URL}/products/${encodeURIComponent(editProductId)}`, {
                headers: { Authorization: `Bearer ${token}`, Accept: "application/json" }
            });
            const productResult = await productData.json().catch(() => ({}));
            if (!productData.ok || !productResult.success || !productResult.product) {
                throw new Error(productResult.message || "Unable to load the product being edited.");
            }
            state.editProduct = productResult.product;
            state.selectedSlug = state.editProduct.category || "";
        }

        renderColumns();
    } catch (error) {
        elements.columns.innerHTML = `<p class="catalog-category-empty">${escapeHTML(error.message)}</p>`;
    }
}

elements.columns.addEventListener("click", event => {
    const button = event.target.closest("[data-category-slug]");
    if (button && !button.disabled) selectCategory(button.dataset.categorySlug);
});

elements.search.addEventListener("input", () => {
    state.search = elements.search.value.trim().toLowerCase();
    elements.clearSearch.hidden = !state.search;
    renderColumns();
});
elements.clearSearch.addEventListener("click", () => {
    elements.search.value = "";
    state.search = "";
    elements.clearSearch.hidden = true;
    renderColumns();
    elements.search.focus();
});
elements.continue.addEventListener("click", () => {
    const category = selectedCategory();
    if (!category || category.isLeaf !== true || category.isAvailable === false) return;
    const editQuery = editProductId ? `&id=${encodeURIComponent(editProductId)}` : "";
    window.location.href = `catalog-details.html?category=${encodeURIComponent(category.slug)}${editQuery}`;
});

elements.menuButton?.addEventListener("click", () => {
    const open = elements.sidebar.classList.toggle("open");
    elements.sidebarBackdrop.classList.toggle("show", open);
    elements.menuButton.setAttribute("aria-expanded", String(open));
});
elements.sidebarBackdrop?.addEventListener("click", () => {
    elements.sidebar.classList.remove("open");
    elements.sidebarBackdrop.classList.remove("show");
    elements.menuButton.setAttribute("aria-expanded", "false");
});
elements.logout?.addEventListener("click", () => {
    sessionStorage.removeItem(TOKEN_KEY);
    sessionStorage.removeItem(EMAIL_KEY);
    window.location.replace("login.html");
});

loadCategories();
