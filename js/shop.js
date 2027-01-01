
/* =========================================================
   MIZUMI AQUATICS — SHOP PAGE LOGIC
   Backend-integrated version
   Node.js + Express + MongoDB
   ========================================================= */

const MIZUMI_SHOP_CONFIG = {
    currency: "INR",
    locale: "en-IN",
    productsPerPage: 9,
    apiBaseUrl: ((window.MIZUMI_API_BASE_URL || document.querySelector('meta[name="mizumi-api-base-url"]')?.content?.trim() || (["localhost", "127.0.0.1", "::1"].includes(window.location.hostname) ? `${window.location.protocol}//${window.location.hostname}:5000/api/v1` : `${window.location.origin}/api/v1`)).replace(/\/+$/, "")),
    cartStorageKey: "mizumi_cart",
    wishlistStorageKey: "mizumi_wishlist"
};

function mizumiPersonalizationRequestOptions() {
    const headers = { Accept: "application/json" };
    try {
        if (localStorage.getItem("mizumi_merchandising_consent") === "granted") {
            const visitorId = localStorage.getItem("mizumi_merchandising_visitor") || "";
            if (/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(visitorId)) {
                headers["X-MIZUMI-Visitor-Id"] = visitorId;
            }
        }
    } catch (_) {
        // Product browsing must remain available when storage is disabled.
    }
    return { credentials: "include", headers };
}

// Products are loaded from the Node.js API.
let shopProducts = [];
let shopRequestSequence = 0;

function readShopStorage(key) {
    try {
        const stored = JSON.parse(localStorage.getItem(key) || "[]");
        return Array.isArray(stored) ? stored : [];
    } catch (error) {
        console.warn(`Could not read ${key} from local storage:`, error);
        return [];
    }
}

const shopState = {
    category: "all",
    query: "",
    minPrice: 0,
    maxPrice: 5000,
    inStock: false,
    outStock: false,
    types: [],
    sort: "automatic",
    page: 1,
    totalProducts: 0,
    totalPages: 1,
    wishlist: readShopStorage(MIZUMI_SHOP_CONFIG.wishlistStorageKey),
    cart: readShopStorage(MIZUMI_SHOP_CONFIG.cartStorageKey)
};

let shopHeroContent = null;

function applyShopIntroHero(category) {
    const intro = document.getElementById("shopIntro");
    if (!intro || !shopHeroContent) return;
    const categoryImage = shopHeroContent.shopHeroImages?.[category];
    const value = categoryImage || shopHeroContent.shopImageUrl || "";
    const apiBase = MIZUMI_SHOP_CONFIG.apiBaseUrl;
    const imageUrl = typeof value === "string" && value.trim()
        ? (/^https?:\/\//i.test(value) ? value : new URL(value, new URL(apiBase).origin).href)
        : "";
    intro.style.setProperty(
        "--shop-intro-background",
        imageUrl ? `url("${imageUrl.replace(/"/g, "%22")}")` : "none"
    );
}


// =========================================================
// UTILITY FUNCTIONS
// =========================================================

const shopMoney = value =>
    new Intl.NumberFormat(MIZUMI_SHOP_CONFIG.locale, {
        style: "currency",
        currency: MIZUMI_SHOP_CONFIG.currency,
        maximumFractionDigits: 0
    }).format(value);


const shopEscape = value =>
    String(value ?? "").replace(/[&<>"']/g, char => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#039;"
    }[char]));


async function shopApiRequest(endpoint, options = {}) {
    const defaults = mizumiPersonalizationRequestOptions();
    const response = await fetch(
        `${MIZUMI_SHOP_CONFIG.apiBaseUrl}${endpoint}`,
        {
            ...defaults,
            ...options,
            credentials: options.credentials || "include",
            headers: { ...defaults.headers, ...(options.headers || {}) }
        }
    );

    const data = await response.json().catch(() => ({}));

    if (!response.ok || !data.success) {
        throw new Error(
            data.message || `Request failed (${response.status})`
        );
    }

    return data;
}


// =========================================================
// FETCH PRODUCTS FROM BACKEND
// =========================================================

async function fetchShopProducts() {
    const requestId = ++shopRequestSequence;

    const params = new URLSearchParams({
        page: String(shopState.page),
        limit: String(MIZUMI_SHOP_CONFIG.productsPerPage),
        sort: shopState.sort
    });

    if (shopState.query) params.set("search", shopState.query);
    if (shopState.category !== "all") {
        params.set("category", shopState.category);
    }
    if (shopState.types.length) {
        params.set("types", shopState.types.join(","));
    }
    if (shopState.minPrice > 0) {
        params.set("minPrice", String(shopState.minPrice));
    }
    if (shopState.maxPrice < 5000) {
        params.set("maxPrice", String(shopState.maxPrice));
    }

    if (shopState.inStock && !shopState.outStock) {
        params.set("availability", "in-stock");
    } else if (shopState.outStock && !shopState.inStock) {
        params.set("availability", "out-of-stock");
    }

    const data = await shopApiRequest(`/products?${params.toString()}`);

    if (requestId !== shopRequestSequence) return false;

    // Support the controller's response and common wrapped API responses.
    const products = Array.isArray(data.products)
        ? data.products
        : Array.isArray(data.data?.products)
            ? data.data.products
            : Array.isArray(data.data)
                ? data.data
                : [];

    shopProducts = products.map(product => ({
        ...product,
        id: String(product._id || product.id || ""),
        stockQuantity: Number(product.stock) || 0,
        stock: Number(product.stock) > 0,
        created: new Date(product.createdAt || 0).getTime()
    }));

    shopState.totalProducts = Number(
        data.totalProducts ?? data.data?.totalProducts ?? products.length
    );

    shopState.totalPages = Math.max(
        1,
        Number(data.totalPages ?? data.data?.totalPages ?? 1)
    );

    console.log("MIZUMI shop response:", {
        returned: products.length,
        total: shopState.totalProducts,
        category: shopState.category,
        filters: params.toString()
    });

    return true;
}


// =========================================================
// PRODUCT CARD RENDERING
// =========================================================

function renderShopProduct(product) {

    const saved = shopState.wishlist.includes(product.id);

    const badgeClass = product.stock ? "" : "sold";
    const stockQuantity = Math.max(0, Math.floor(Number(product.stockQuantity) || 0));
    const availabilityText = !product.stock
        ? "Currently unavailable"
        : stockQuantity > 0 && stockQuantity <= 5
            ? "Only " + stockQuantity + " available"
            : "In stock";
    const sellingPrice = Math.max(0, Number(product.price) || 0);
    const mrp = Math.max(0, Number(product.oldPrice) || 0);
    const hasPrice = sellingPrice > 0;
    const hasDiscount = hasPrice && mrp > sellingPrice;

    const productUrl = `product_view.html?id=${encodeURIComponent(product.id)}`;

    const imageHTML = product.image
        ? `
            <a class="shop-product-detail-link" href="${productUrl}" aria-label="View ${shopEscape(product.name)} details">
                <img
                    src="${shopEscape(product.image)}"
                    alt="${shopEscape(product.name)}"
                    loading="lazy"
                >
            </a>
        `
        : `
            <a class="shop-product-image-placeholder shop-product-detail-link" href="${productUrl}" aria-label="View ${shopEscape(product.name)} details">
                <i class="fa-solid fa-fish"></i>
            </a>
        `;

    return `
        <article class="shop-product-card" data-product-id="${shopEscape(product.id)}">

            <div class="shop-product-media">

                ${imageHTML}

                <span class="shop-product-badge ${badgeClass}">
                    ${shopEscape(product.tag)}
                </span>

                <button
                    class="shop-wishlist ${saved ? "is-saved" : ""}"
                    type="button"
                    data-shop-wishlist="${shopEscape(product.id)}"
                    aria-label="${saved ? "Remove from" : "Add to"} wishlist"
                >
                    <i class="${saved ? "fa-solid" : "fa-regular"} fa-heart"></i>
                </button>

            </div>

            <div class="shop-product-info">

                <span class="shop-product-type">
                    ${shopEscape(product.subcategory)}
                </span>

                <h3><a class="shop-product-title-link" href="${productUrl}">${shopEscape(product.name)}</a></h3>

                <p class="shop-product-description">
                    ${shopEscape(product.description)}
                </p>

                <div class="shop-product-meta">

                    <span>
                        <i class="fa-solid fa-ruler-combined"></i>
                        ${shopEscape(product.size)}
                    </span>

                    <span>
                        <i class="fa-solid fa-seedling"></i>
                        ${shopEscape(product.care)}
                    </span>

                </div>

                <div class="shop-product-bottom">

                    <div class="shop-product-price">
                        <div class="product-price-line">
                            <strong class="product-current-price">${hasPrice ? shopEscape(shopMoney(sellingPrice)) : "Price on request"}</strong>
                            ${hasDiscount ? `
                                <span class="product-old-price">${shopEscape(shopMoney(mrp))}</span>
                                <span class="product-discount-badge">-${Math.round(((mrp - sellingPrice) / mrp) * 100)}%</span>
                            ` : ""}
                        </div>
                        <small>${shopEscape(availabilityText)}</small>
                    </div>

                    <a class="shop-view-details" href="${productUrl}">Details <i class="fa-solid fa-arrow-right"></i></a>

                    <button
                        class="shop-add-btn"
                        type="button"
                        data-shop-add="${shopEscape(product.id)}"
                        ${product.stock ? "" : "disabled"}
                    >
                        ${
                            product.stock
                                ? '<i class="fa-solid fa-bag-shopping me-1"></i> Add to cart'
                                : "Sold out"
                        }
                    </button>

                </div>

            </div>

        </article>
    `;
}


// =========================================================
// PAGINATION
// =========================================================

function renderShopPagination(totalPages) {

    const target = document.getElementById("shopPagination");

    if (totalPages <= 1) {
        target.innerHTML = "";
        return;
    }

    let html = `
        <button
            type="button"
            data-shop-page="${shopState.page - 1}"
            ${shopState.page === 1 ? "disabled" : ""}
            aria-label="Previous page"
        >
            <i class="fa-solid fa-chevron-left"></i>
        </button>
    `;

    for (let page = 1; page <= totalPages; page++) {

        if (totalPages > 6 && page > 3 && page < totalPages - 1) {

            if (page === 4) {
                html += '<span class="px-1 small">…</span>';
            }

            continue;
        }

        html += `
            <button
                type="button"
                data-shop-page="${page}"
                class="${page === shopState.page ? "active" : ""}"
                aria-label="Page ${page}"
            >
                ${page}
            </button>
        `;
    }

    html += `
        <button
            type="button"
            data-shop-page="${shopState.page + 1}"
            ${shopState.page === totalPages ? "disabled" : ""}
            aria-label="Next page"
        >
            <i class="fa-solid fa-chevron-right"></i>
        </button>
    `;

    target.innerHTML = html;
}


// =========================================================
// ACTIVE FILTERS
// =========================================================

function renderShopActiveFilters() {

    const chips = [];

    if (shopState.category !== "all") {
        chips.push({
            label: shopState.category,
            action: "category"
        });
    }

    if (shopState.query) {
        chips.push({
            label: `Search: ${shopState.query}`,
            action: "query"
        });
    }

    if (shopState.inStock) {
        chips.push({
            label: "In stock",
            action: "inStock"
        });
    }

    if (shopState.outStock) {
        chips.push({
            label: "Out of stock",
            action: "outStock"
        });
    }

    shopState.types.forEach(type => {
        chips.push({
            label: type,
            action: `type:${type}`
        });
    });

    if (shopState.minPrice > 0 || shopState.maxPrice < 5000) {
        chips.push({
            label: `${shopMoney(shopState.minPrice)} – ${shopMoney(shopState.maxPrice)}`,
            action: "price"
        });
    }

    document.getElementById("shopActiveFilters").innerHTML =
        chips.map(chip => `
            <button
                class="shop-filter-chip"
                type="button"
                data-shop-remove-filter="${shopEscape(chip.action)}"
            >
                ${shopEscape(chip.label)}
                <i class="fa-solid fa-xmark"></i>
            </button>
        `).join("");
}


// =========================================================
// MAIN SHOP RENDER FUNCTION
// =========================================================

async function renderShop() {

    const grid = document.getElementById("shopProductGrid");
    const emptyState = document.getElementById("shopEmptyState");
    const resultCount = document.getElementById("shopResultCount");

    grid.setAttribute("aria-busy", "true");

    grid.innerHTML = `
        <p class="text-muted small">Loading products…</p>
    `;

    try {

        const applied = await fetchShopProducts();

        if (!applied) return;

        shopState.page = Math.min(
            shopState.page,
            shopState.totalPages
        );

        resultCount.textContent = shopState.totalProducts;

        grid.innerHTML = shopProducts
            .map(renderShopProduct)
            .join("");

        emptyState.classList.toggle(
            "d-none",
            shopProducts.length !== 0
        );

        grid.classList.toggle(
            "d-none",
            shopProducts.length === 0
        );

        renderShopPagination(shopState.totalPages);
        renderShopActiveFilters();

        document.querySelectorAll(".shop-category-card").forEach(card => {

            card.classList.toggle(
                "is-active",
                card.dataset.category === shopState.category
            );

        });

    } catch (error) {

        console.error("MIZUMI product loading error:", error);

        resultCount.textContent = "0";

        grid.classList.remove("d-none");
        emptyState.classList.add("d-none");

        grid.innerHTML = `
            <div class="shop-api-error" role="alert">

                <strong>We couldn't load the catalogue.</strong>

                <p>${shopEscape(error.message)}</p>

                <button
                    type="button"
                    class="shop-filter-chip"
                    id="shopRetryProducts"
                >
                    Try again
                </button>

            </div>
        `;

        renderShopPagination(1);
        renderShopActiveFilters();

    } finally {

        grid.setAttribute("aria-busy", "false");

    }
}


// =========================================================
// TOAST NOTIFICATION
// =========================================================

function showShopToast(message) {
    const toast = document.getElementById("shopToast");
    if (!toast) return;

    toast.innerHTML = `
        <i class="fa-solid fa-check"></i>
        <span>${shopEscape(message)}</span>
        <a href="cart.html" class="shop-toast-link">View Cart</a>
    `;

    toast.classList.add("show");

    clearTimeout(showShopToast.timer);

    showShopToast.timer = setTimeout(() => {
        toast.classList.remove("show");
    }, 3500);
}


// =========================================================
// CART MANAGEMENT
// =========================================================

function persistShopCart() {

    localStorage.setItem(
        MIZUMI_SHOP_CONFIG.cartStorageKey,
        JSON.stringify(shopState.cart)
    );

}


function addShopToCart(productId) {

    const product = shopProducts.find(
        item => item.id === productId
    );

    if (!product || !product.stock) return;

    const existing = shopState.cart.find(
        item => item.productId === productId
    );

    const currentQuantity = Number(existing?.quantity || 0);
    if (currentQuantity >= Number(product.stockQuantity || 0)) {
        showShopToast(`Only ${Number(product.stockQuantity || 0)} unit(s) of ${product.name} are available.`);
        return;
    }

    if (existing) {

        existing.quantity += 1;

    } else {

        shopState.cart.push({
            productId: product.id,
            sku: product.sku,
            name: product.name,
            price: product.price,
            image: product.image,
            quantity: 1,
            category: product.category
        });

    }

    persistShopCart();

    window.mizumiAnalytics?.trackAddToCart(product, 1);

    renderShopCart();

    showShopToast(`${product.name} added to your bag`);
}


function updateShopWishlistCount() {
    const count = shopState.wishlist.length;
    document.querySelectorAll(".wishlist-nav-count").forEach(badge => {
        badge.textContent = count;
        badge.classList.toggle("d-none", count === 0);
    });
}

window.addEventListener("mizumi:customer-collection-synced", event => {
    const ids = Array.isArray(event.detail?.productIds)
        ? event.detail.productIds.map(String)
        : readShopStorage(MIZUMI_SHOP_CONFIG.wishlistStorageKey).map(String);
    shopState.wishlist = ids;
    updateShopWishlistCount();

    document.querySelectorAll("[data-shop-wishlist]").forEach(button => {
        const isSaved = ids.includes(String(button.dataset.shopWishlist));
        button.classList.toggle("is-saved", isSaved);
        button.setAttribute("aria-pressed", String(isSaved));
        button.setAttribute("aria-label", isSaved ? "Remove from wishlist" : "Add to wishlist");
        button.innerHTML = isSaved
            ? '<i class="fa-solid fa-heart" aria-hidden="true"></i>'
            : '<i class="fa-regular fa-heart" aria-hidden="true"></i>';
    });
});


function renderShopCart() {
    try {
        const savedCart = JSON.parse(
            localStorage.getItem(MIZUMI_SHOP_CONFIG.cartStorageKey) || "[]"
        );

        shopState.cart = Array.isArray(savedCart) ? savedCart : [];
    } catch (error) {
        console.error("Cart storage error:", error);
        shopState.cart = [];
    }

    const count = shopState.cart.reduce(
        (sum, item) => sum + Number(item.quantity || 0),
        0
    );

    const badge = document.getElementById("cartCount");

    if (badge) {
        badge.textContent = count;
        badge.classList.toggle("d-none", count === 0);
    }
}


// =========================================================
// RESET FILTERS
// =========================================================

function resetShopFilters() {

    shopState.category = "all";
    shopState.query = "";
    shopState.minPrice = 0;
    shopState.maxPrice = 5000;
    shopState.inStock = false;
    shopState.outStock = false;
    shopState.types = [];
    shopState.page = 1;

    document.getElementById("shopSearchInput").value = "";

    document.getElementById("minPrice").value = 0;

    document.getElementById("maxPrice").value = 5000;

    document.getElementById("priceRange").value = 5000;

    document.getElementById("filterInStock").checked = false;

    document.getElementById("filterOutStock").checked = false;

    document.querySelectorAll('input[name="productType"]').forEach(input => {
        input.checked = false;
    });

    renderShop();
}


// =========================================================
// INITIALIZE SHOP PAGE
// =========================================================


async function loadShopPageContent() {
    const apiBase = MIZUMI_SHOP_CONFIG.apiBaseUrl;
    const setText = (id, value) => {
        const node = document.getElementById(id);
        if (node && typeof value === "string") node.textContent = value;
    };
    const resolveImageUrl = value => {
        if (typeof value !== "string" || !value.trim()) return "";
        if (/^https?:\/\//i.test(value)) return value;
        return new URL(value, new URL(apiBase).origin).href;
    };

    try {
        const response = await fetch(`${apiBase}/hero`, {
            headers: { Accept: "application/json" },
            cache: "no-store"
        });
        if (!response.ok) throw new Error(`Shop content request failed (${response.status})`);
        const data = await response.json();
        if (!data?.success || !data.hero) return;

        const hero = data.hero;
        shopHeroContent = hero;
        [
            ["shopIntroEyebrow", "shopEyebrow"],
            ["shopIntroDescription", "shopDescription"],
            ["shopIntroNote", "shopNote"],
            ["shopCollectionEyebrow", "shopCollectionEyebrow"],
            ["shopCollectionHeading", "shopCollectionHeading"],
            ["shopCollectionHint", "shopCollectionHint"],
            ["shopProductsEyebrow", "shopProductsEyebrow"],
            ["shopProductsHeading", "shopProductsHeading"],
            ["shopProductsDescription", "shopProductsDescription"],
            ["shopCareEyebrow", "shopCareEyebrow"],
            ["shopCareHeading", "shopCareHeading"],
            ["shopCareDescription", "shopCareDescription"]
        ].forEach(([id, key]) => setText(id, hero[key]));

        const heading = document.getElementById("shopIntroHeading");
        if (heading && typeof hero.shopHeading === "string" && hero.shopHeading.trim()) {
            const nextText = hero.shopHeading.trim();
            const emphasisText = heading.querySelector("em")?.textContent.trim();
            const matchIndex = emphasisText
                ? nextText.toLocaleLowerCase().indexOf(emphasisText.toLocaleLowerCase())
                : -1;

            if (matchIndex >= 0) {
                const emphasis = document.createElement("em");
                emphasis.textContent = nextText.slice(matchIndex, matchIndex + emphasisText.length);
                heading.replaceChildren(
                    document.createTextNode(nextText.slice(0, matchIndex)),
                    emphasis,
                    document.createTextNode(nextText.slice(matchIndex + emphasisText.length))
                );
            } else {
                heading.textContent = nextText;
            }
        }

        const careButton = document.getElementById("shopCareButton");
        if (careButton && hero.shopCareButtonText) {
            const icon = careButton.querySelector("i");
            careButton.textContent = hero.shopCareButtonText + " ";
            if (icon) careButton.appendChild(icon);
        }
        if (careButton && hero.shopCareButtonUrl) careButton.href = hero.shopCareButtonUrl;

        const categoryImages = hero.shopCategoryImages || {};
        Object.entries(categoryImages).forEach(([category, imagePath]) => {
            const card = document.querySelector(`#shopCategoryStrip [data-category="${category}"]`);
            const imageFrame = card?.querySelector(".shop-category-image");
            const image = imageFrame?.querySelector("img");
            const source = resolveImageUrl(imagePath);
            if (!image || !source) return;
            image.src = source;
            image.hidden = false;
            image.addEventListener("error", () => {
                console.error(`Shop category image failed to load for "${category}":`, source);
                image.removeAttribute("src");
            }, { once: true });
        });

        applyShopIntroHero(shopState.category);
    } catch (error) {
        console.error("Could not load dynamic Shop page content:", error);
    }
}

function initShopPage() {
    loadShopPageContent();
    updateShopWishlistCount();
    renderShopCart();

    window.addEventListener("storage", event => {
        if (event.key === MIZUMI_SHOP_CONFIG.cartStorageKey) {
            shopState.cart = readShopStorage(MIZUMI_SHOP_CONFIG.cartStorageKey);
            renderShopCart();
        }
        if (event.key === MIZUMI_SHOP_CONFIG.wishlistStorageKey) {
            shopState.wishlist = readShopStorage(MIZUMI_SHOP_CONFIG.wishlistStorageKey);
            updateShopWishlistCount();
            renderShop();
        }
    });

    const currentYear = document.getElementById("shopCurrentYear");
    if (currentYear) currentYear.textContent = new Date().getFullYear();
    // -----------------------------------------------------
    // MOBILE NAVIGATION
    // -----------------------------------------------------

    const mobileToggle = document.getElementById("shopMobileToggle");

    const navLinks = document.getElementById("shopNavLinks");

    mobileToggle.addEventListener("click", () => {

        const open = navLinks.classList.toggle("show");

        mobileToggle.setAttribute("aria-expanded", String(open));

        mobileToggle.innerHTML = open
            ? '<i class="fa-solid fa-xmark"></i>'
            : '<i class="fa-solid fa-bars"></i>';

    });


    // -----------------------------------------------------
    // SEARCH
    // -----------------------------------------------------

    const searchPanel = document.getElementById("shopSearchPanel");
    const searchInput = document.getElementById("shopSearchInput");
    const searchToggle = document.getElementById("shopSearchToggle");
    const searchClear = document.getElementById("shopSearchClear");

    const suggestions = document.createElement("div");
    suggestions.className = "search-suggestions shop-search-suggestions d-none";
    suggestions.id = "shopSearchSuggestions";
    suggestions.setAttribute("role", "listbox");
    searchPanel.appendChild(suggestions);
    searchInput.setAttribute("aria-controls", suggestions.id);
    searchInput.setAttribute("aria-autocomplete", "list");

    searchToggle.addEventListener("click", () => {
        const opening = searchPanel.classList.contains("d-none");
        searchPanel.classList.toggle("d-none", !opening);
        searchToggle.setAttribute("aria-expanded", String(opening));

        if (opening) {
            searchInput.focus();
        } else {
            suggestions.classList.add("d-none");
            searchInput.setAttribute("aria-expanded", "false");
        }
    });

    let searchTimer;
    let suggestionRequestId = 0;

    function hideShopSuggestions() {
        suggestions.classList.add("d-none");
        searchInput.setAttribute("aria-expanded", "false");
    }

    function renderShopSuggestions(products, query) {
        if (!products.length) {
            suggestions.innerHTML = '<div class="search-suggestion-empty">No matching products found.</div>';
        } else {
            suggestions.innerHTML = products.slice(0, 5).map(product => {
                const id = encodeURIComponent(product._id || product.id || "");
                const name = shopEscape(product.name || "Unnamed product");
                const category = shopEscape(product.subcategory || product.category || "Aquarium product");
                const price = shopMoney(product.price);
                return `<a class="search-suggestion-item" role="option" href="product_view.html?id=${id}">
                    <span class="search-suggestion-copy"><strong>${name}</strong><small>${category}</small></span>
                    <span class="search-suggestion-price">${price}</span>
                </a>`;
            }).join("") + `<a class="search-suggestion-all" href="shop.html?search=${encodeURIComponent(query)}">View all results <i class="fa-solid fa-arrow-right"></i></a>`;
        }
        suggestions.classList.remove("d-none");
        searchInput.setAttribute("aria-expanded", "true");
    }

    searchInput.addEventListener("input", () => {
        clearTimeout(searchTimer);
        const query = searchInput.value.trim();

        shopState.query = query;
        shopState.page = 1;
        if (query.length < 2) {
            hideShopSuggestions();
            renderShop();
            return;
        }

        searchTimer = setTimeout(async () => {
            const requestId = ++suggestionRequestId;
            suggestions.innerHTML = '<div class="search-suggestion-empty">Searching products...</div>';
            suggestions.classList.remove("d-none");
            searchInput.setAttribute("aria-expanded", "true");

            try {
                const response = await fetch(`${MIZUMI_SHOP_CONFIG.apiBaseUrl}/products?search=${encodeURIComponent(query)}&limit=5&page=1`, mizumiPersonalizationRequestOptions());
                const data = await response.json();
                if (!response.ok || requestId !== suggestionRequestId) return;
                const products = Array.isArray(data.products) ? data.products
                    : Array.isArray(data.data?.products) ? data.data.products
                    : Array.isArray(data.data) ? data.data : [];
                renderShopSuggestions(products, query);
            } catch (error) {
                if (requestId !== suggestionRequestId) return;
                suggestions.innerHTML = '<div class="search-suggestion-empty">Could not load suggestions. Your product results are still shown below.</div>';
                suggestions.classList.remove("d-none");
            }
        }, 250);

        renderShop();
    });

    searchInput.addEventListener("keydown", event => {
        if (event.key === "Enter") {
            event.preventDefault();
            shopState.query = searchInput.value.trim();
            shopState.page = 1;
            hideShopSuggestions();
            renderShop();
        } else if (event.key === "Escape") {
            hideShopSuggestions();
            searchPanel.classList.add("d-none");
            searchToggle.setAttribute("aria-expanded", "false");
        }
    });

    searchClear.addEventListener("click", () => {
        searchInput.value = "";
        shopState.query = "";
        shopState.page = 1;
        hideShopSuggestions();
        renderShop();
        searchInput.focus();
    });

    document.addEventListener("click", event => {
        const clickedInsideSearch = searchPanel.contains(event.target);
        const clickedToggle = searchToggle.contains(event.target);

        if (!clickedInsideSearch && !clickedToggle) {
            hideShopSuggestions();
            searchPanel.classList.add("d-none");
            searchToggle.setAttribute("aria-expanded", "false");
        }
    });


    // -----------------------------------------------------
    // CATEGORY CARDS
    // -----------------------------------------------------

    document.getElementById("shopCategoryStrip").addEventListener("click", event => {

        const card = event.target.closest("[data-category]");

        if (!card) return;

        shopState.category = card.dataset.category;

        const url = new URL(window.location.href);
        if (shopState.category === "all") url.searchParams.delete("category");
        else url.searchParams.set("category", shopState.category);
        window.history.pushState({ category: shopState.category }, "", url);
        applyShopIntroHero(shopState.category);

        shopState.page = 1;

        renderShop();

        document.querySelector(".shop-main-section").scrollIntoView({
            behavior: "smooth",
            block: "start"
        });

    });


    // -----------------------------------------------------
    // SIDEBAR FILTERS
    // -----------------------------------------------------

    document.getElementById("filterInStock").addEventListener("change", event => {

        shopState.inStock = event.target.checked;

        shopState.page = 1;

        renderShop();

    });


    document.getElementById("filterOutStock").addEventListener("change", event => {

        shopState.outStock = event.target.checked;

        shopState.page = 1;

        renderShop();

    });


    document.querySelectorAll('input[name="productType"]').forEach(input => {

        input.addEventListener("change", () => {

            shopState.types = [
                ...document.querySelectorAll('input[name="productType"]:checked')
            ].map(item => item.value);

            shopState.page = 1;

            renderShop();

        });

    });


    // -----------------------------------------------------
    // PRICE FILTERS
    // -----------------------------------------------------

    const minInput = document.getElementById("minPrice");

    const maxInput = document.getElementById("maxPrice");

    const priceRange = document.getElementById("priceRange");


    function applyPrice() {

        shopState.minPrice = Math.max(
            0,
            Number(minInput.value) || 0
        );

        shopState.maxPrice = Math.max(
            shopState.minPrice,
            Number(maxInput.value) || 5000
        );

        priceRange.value = Math.min(
            5000,
            shopState.maxPrice
        );

        shopState.page = 1;

        renderShop();

    }


    minInput.addEventListener("change", applyPrice);

    maxInput.addEventListener("change", applyPrice);


    priceRange.addEventListener("input", () => {

        maxInput.value = priceRange.value;

        applyPrice();

    });


    // -----------------------------------------------------
    // SORTING
    // -----------------------------------------------------

    document.getElementById("shopSort").addEventListener("change", event => {

        shopState.sort = event.target.value;

        shopState.page = 1;

        renderShop();

    });


    // -----------------------------------------------------
    // PRODUCT ACTIONS AND PAGINATION
    // -----------------------------------------------------

    document.addEventListener("click", event => {


        // Pagination

        const pageButton = event.target.closest("[data-shop-page]");

        if (pageButton && !pageButton.disabled) {

            shopState.page = Number(pageButton.dataset.shopPage);

            renderShop();

            document.querySelector(".shop-results-toolbar").scrollIntoView({
                behavior: "smooth",
                block: "start"
            });

        }


        // Retry product loading

        if (event.target.closest("#shopRetryProducts")) {

            renderShop();

        }


        // Add to cart

        const addButton = event.target.closest("[data-shop-add]");

        if (addButton) {

            addShopToCart(addButton.dataset.shopAdd);

        }


        // Wishlist

        const wishButton = event.target.closest("[data-shop-wishlist]");

        if (wishButton) {

            const id = wishButton.dataset.shopWishlist;

            shopState.wishlist = shopState.wishlist.includes(id)

                ? shopState.wishlist.filter(item => item !== id)

                : [...shopState.wishlist, id];


            localStorage.setItem(
                MIZUMI_SHOP_CONFIG.wishlistStorageKey,
                JSON.stringify(shopState.wishlist)
            );
            window.mizumiCustomerCollection?.sync({ merge: false });

            if (shopState.wishlist.includes(id)) {
                const wishProduct = shopProducts.find(item => item.id === id);
                if (wishProduct) window.mizumiAnalytics?.trackAddToWishlist(wishProduct);
            }

            updateShopWishlistCount();
            renderShop();

            showShopToast(
                shopState.wishlist.includes(id)
                    ? "Saved to wishlist"
                    : "Removed from wishlist"
            );

        }


        // Cart quantity

        const qtyButton = event.target.closest("[data-shop-qty]");

        if (qtyButton) {

            const item = shopState.cart.find(
                product => product.productId === qtyButton.dataset.shopQty
            );

            if (item) {

                item.quantity += Number(qtyButton.dataset.shopChange);

                if (item.quantity <= 0) {

                    shopState.cart = shopState.cart.filter(
                        product => product.productId !== item.productId
                    );

                }

                persistShopCart();

                renderShopCart();

            }

        }


        // Remove from cart

        const removeButton = event.target.closest("[data-shop-remove]");

        if (removeButton) {

            shopState.cart = shopState.cart.filter(
                product => product.productId !== removeButton.dataset.shopRemove
            );

            persistShopCart();

            renderShopCart();

        }


        // Remove active filter

        const chip = event.target.closest("[data-shop-remove-filter]");

        if (chip) {

            const action = chip.dataset.shopRemoveFilter;

            if (action === "category") {
                shopState.category = "all";
            }

            if (action === "query") {

                shopState.query = "";

                searchInput.value = "";

            }

            if (action === "inStock") {

                shopState.inStock = false;

                document.getElementById("filterInStock").checked = false;

            }

            if (action === "outStock") {

                shopState.outStock = false;

                document.getElementById("filterOutStock").checked = false;

            }

            if (action === "price") {

                shopState.minPrice = 0;

                shopState.maxPrice = 5000;

                minInput.value = 0;

                maxInput.value = 5000;

                priceRange.value = 5000;

            }

            if (action.startsWith("type:")) {

                const type = action.split(":")[1];

                shopState.types = shopState.types.filter(
                    item => item !== type
                );

                const input = document.querySelector(
                    `input[name="productType"][value="${type}"]`
                );

                if (input) {
                    input.checked = false;
                }

            }

            shopState.page = 1;

            renderShop();

        }

    });


    // -----------------------------------------------------
    // CLEAR FILTERS
    // -----------------------------------------------------

    document.getElementById("shopClearFilters").addEventListener("click", resetShopFilters);

    document.getElementById("shopEmptyReset").addEventListener("click", resetShopFilters);


    // -----------------------------------------------------
    // MOBILE FILTER PANEL
    // -----------------------------------------------------

    const filterToggle = document.getElementById("shopFilterToggle");
    const filterSidebar = document.getElementById("shopSidebar");
    const filterClose = document.getElementById("shopFilterClose");
    const filterBackdrop = document.getElementById("shopFilterBackdrop");
    const filterMobileQuery = window.matchMedia("(max-width: 767px)");
    let filterDrawerOpen = false;
    let filterBackdropCloseTimer;

    function setFilterDrawer(open, { returnFocus = true } = {}) {
        if (!filterMobileQuery.matches) return;
        filterDrawerOpen = Boolean(open);
        filterSidebar.classList.toggle("is-open", filterDrawerOpen);
        document.body.classList.toggle("shop-filter-drawer-open", filterDrawerOpen);
        filterSidebar.toggleAttribute("inert", !filterDrawerOpen);
        filterSidebar.setAttribute("aria-hidden", String(!filterDrawerOpen));
        filterToggle.setAttribute("aria-expanded", String(filterDrawerOpen));
        filterToggle.innerHTML = filterDrawerOpen
            ? '<i class="fa-solid fa-xmark" aria-hidden="true"></i> Hide filters'
            : '<i class="fa-solid fa-sliders" aria-hidden="true"></i> Show filters';

        clearTimeout(filterBackdropCloseTimer);
        if (filterDrawerOpen) {
            filterSidebar.setAttribute("role", "dialog");
            filterSidebar.setAttribute("aria-modal", "true");
            filterBackdrop.hidden = false;
            requestAnimationFrame(() => {
                if (filterDrawerOpen) filterBackdrop.classList.add("is-visible");
            });
            filterClose.focus();
        } else {
            filterSidebar.removeAttribute("role");
            filterSidebar.removeAttribute("aria-modal");
            filterBackdrop.classList.remove("is-visible");
            filterBackdropCloseTimer = setTimeout(() => {
                if (!filterDrawerOpen) filterBackdrop.hidden = true;
            }, 260);
            if (returnFocus) filterToggle.focus();
        }
    }

    function syncFilterDrawerForViewport() {
        filterDrawerOpen = false;
        filterSidebar.classList.remove("is-open");
        filterSidebar.removeAttribute("role");
        filterSidebar.removeAttribute("aria-modal");
        document.body.classList.remove("shop-filter-drawer-open");
        filterBackdrop.classList.remove("is-visible");
        filterBackdrop.hidden = true;
        filterToggle.setAttribute("aria-expanded", "false");
        filterToggle.innerHTML = '<i class="fa-solid fa-sliders" aria-hidden="true"></i> Show filters';
        if (filterMobileQuery.matches) {
            filterSidebar.setAttribute("aria-hidden", "true");
            filterSidebar.setAttribute("inert", "");
        } else {
            filterSidebar.removeAttribute("aria-hidden");
            filterSidebar.removeAttribute("inert");
        }
    }

    filterToggle.addEventListener("click", () => setFilterDrawer(!filterDrawerOpen));
    filterClose.addEventListener("click", () => setFilterDrawer(false));
    filterBackdrop.addEventListener("click", () => setFilterDrawer(false));
    filterMobileQuery.addEventListener("change", syncFilterDrawerForViewport);
    document.addEventListener("keydown", event => {
        if (!filterDrawerOpen) return;
        if (event.key === "Escape") {
            event.preventDefault();
            setFilterDrawer(false);
            return;
        }
        if (event.key !== "Tab") return;
        const focusable = [...filterSidebar.querySelectorAll(
            'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
        )].filter(item => item.getClientRects().length);
        if (!focusable.length) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (event.shiftKey && document.activeElement === first) {
            event.preventDefault();
            last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
            event.preventDefault();
            first.focus();
        }
    });
    syncFilterDrawerForViewport();


    // -----------------------------------------------------
    // CHECKOUT PLACEHOLDER
    // -----------------------------------------------------

    const checkoutButton = document.getElementById("shopCheckoutBtn");

    // The shop page currently has no checkout button in its markup.
    // Keep this optional so a missing optional control cannot stop
    // the initial product catalogue from loading.
    if (checkoutButton) {
        checkoutButton.addEventListener("click", () => {

            if (!shopState.cart.length) {
                showShopToast("Your shopping bag is empty");
                return;
            }

            const payload = {
                items: shopState.cart.map(item => ({
                    productId: item.productId,
                    sku: item.sku,
                    quantity: item.quantity
                })),
                currency: MIZUMI_SHOP_CONFIG.currency
            };

            console.log("MIZUMI checkout payload (demo):", payload);

            alert(
                "This is a frontend demo. Connect your backend order API and payment gateway to enable checkout. Live fish orders should be availability-checked before payment."
            );
        });
    }


    // -----------------------------------------------------
    // URL CATEGORY SUPPORT
    // -----------------------------------------------------
    // Read search and category from URL
    const params = new URLSearchParams(window.location.search);
      
    const requestedCategory = params.get("category");
    const requestedSearch = params.get("search");
      
    const validCategories = [
      "all", "fish", "shrimp", "snail", "invertebrates",
      "plants", "equipment", "food", "hardscape"
    ];
    
    if (validCategories.includes(requestedCategory)) {
      shopState.category = requestedCategory;
    }

    window.addEventListener("popstate", () => {
      const currentCategory = new URLSearchParams(window.location.search).get("category");
      shopState.category = validCategories.includes(currentCategory) ? currentCategory : "all";
      shopState.page = 1;
      applyShopIntroHero(shopState.category);
      renderShop();
    });
    
    if (requestedSearch) {
      shopState.query = requestedSearch.trim();
      document.getElementById("shopSearchInput").value = shopState.query;
    }


    // -----------------------------------------------------
    // INITIALIZE
    // -----------------------------------------------------

    renderShop();

    renderShopCart();

}


// =========================================================
// START SHOP PAGE
// =========================================================

document.addEventListener("DOMContentLoaded", initShopPage);
