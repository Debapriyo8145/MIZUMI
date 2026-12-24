
/* =========================================================
   MIZUMI AQUATICS — HOMEPAGE JAVASCRIPT
   Vanilla JavaScript + Express API
   ========================================================= */

"use strict";

/* -------------------- CONFIGURATION -------------------- */

const MIZUMI_CONFIG = {
    apiBaseUrl: ((window.MIZUMI_API_BASE_URL || document.querySelector('meta[name="mizumi-api-base-url"]')?.content?.trim() || (["localhost", "127.0.0.1", "::1"].includes(window.location.hostname) ? `${window.location.protocol}//${window.location.hostname}:5000/api/v1` : `${window.location.origin}/api/v1`)).replace(/\/+$/, "")),
    currency: "INR",
    locale: "en-IN",
    productsPerSection: 8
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

/* -------------------- DOM HELPERS -------------------- */

const $ = (selector, parent = document) =>
    parent.querySelector(selector);

const $$ = (selector, parent = document) =>
    [...parent.querySelectorAll(selector)];

function escapeHTML(value = "") {
    return String(value).replace(/[&<>"']/g, char => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"
    })[char]);
}

function formatPrice(amount) {
    return new Intl.NumberFormat(MIZUMI_CONFIG.locale, {
        style: "currency",
        currency: MIZUMI_CONFIG.currency,
        maximumFractionDigits: 0
    }).format(Number(amount) || 0);
}

function getImageUrl(imagePath) {
    if (!imagePath) return "";

    try {
        return new URL(
            imagePath,
            new URL(MIZUMI_CONFIG.apiBaseUrl).origin
        ).href;
    } catch (error) {
        console.warn("Invalid image URL:", imagePath);
        return "";
    }
}

/* -------------------- ANNOUNCEMENT -------------------- */

async function loadAnnouncement() {
    const bar = $("#announcementBar");
    const primary = $("#announcementPrimary");
    const secondary = $("#announcementSecondary");

    if (!bar || !primary || !secondary) return;

    try {
        const response = await fetch(
            `${MIZUMI_CONFIG.apiBaseUrl}/announcement`,
            {
                headers: { Accept: "application/json" }
            }
        );

        if (!response.ok) {
            throw new Error(`Announcement API: ${response.status}`);
        }

        const result = await response.json();
        const announcement = result.announcement;

        if (!result.success || !announcement) {
            throw new Error("Invalid announcement response.");
        }

        if (!announcement.isActive) {
            bar.hidden = true;
            return;
        }

        primary.textContent = announcement.primaryText || "";

        secondary.textContent = announcement.secondaryText
            ? ` | ${announcement.secondaryText}`
            : "";

        bar.hidden = false;

    } catch (error) {
        console.warn("Could not load announcement:", error);
        // Keep the default announcement visible.
    }
}

/* -------------------- DYNAMIC HOMEPAGE HERO -------------------- */

async function loadHero() {
    const heroSection = $("#homepageHero");

    if (!heroSection) {
        console.warn("Homepage hero element #homepageHero was not found.");
        return;
    }

    try {
        const response = await fetch(
            `${MIZUMI_CONFIG.apiBaseUrl}/hero`,
            {
                headers: { Accept: "application/json" }
            }
        );

        if (!response.ok) {
            throw new Error(`Hero API: ${response.status}`);
        }

        const result = await response.json();
        const hero = result.hero;

        if (!result.success || !hero) {
            throw new Error("Invalid hero response.");
        }

        if (!hero.isActive) {
            heroSection.hidden = true;
            return;
        }

        heroSection.hidden = false;

        // Eyebrow
        const eyebrow = $("#heroEyebrow");
        if (eyebrow) {
            eyebrow.textContent = hero.eyebrow || "";
        }

        // Heading
        const heading = $("#heroHeading");
        if (heading) {
            heading.textContent = hero.heading || "";
            heading.style.whiteSpace = "pre-line";
        }

        // Description
        const description = $("#heroDescription");
        if (description) {
            description.textContent = hero.description || "";
        }

        // Primary button
        const primaryButton = $("#heroPrimaryButton");

        if (primaryButton) {
            primaryButton.href = hero.primaryButtonUrl || "shop.html";

            primaryButton.replaceChildren(
                document.createTextNode(hero.primaryButtonText || "")
            );

            const arrow = document.createElement("i");
            arrow.className = "fa-solid fa-arrow-right";
            arrow.setAttribute("aria-hidden", "true");

            primaryButton.appendChild(arrow);
        }

        // Secondary button
        const secondaryButton = $("#heroSecondaryButton");

        if (secondaryButton) {
            secondaryButton.href = hero.secondaryButtonUrl || "#services";
            secondaryButton.textContent = hero.secondaryButtonText || "";
        }

        // Bottom note
        const note = $("#heroNote");

        if (note) {
            note.textContent = hero.heroNote || "";
        }

        // Background image and overlay
        if (hero.imageUrl) {
            const imageUrl = getImageUrl(hero.imageUrl);

            if (imageUrl) {
                const opacity = Math.min(
                    100,
                    Math.max(0, Number(hero.overlayOpacity ?? 65))
                ) / 100;

                const positionX = Math.min(
                    100,
                    Math.max(0, Number(hero.imagePositionX ?? 50))
                );

                const positionY = Math.min(
                    100,
                    Math.max(0, Number(hero.imagePositionY ?? 48))
                );

                heroSection.style.backgroundImage = `
                    linear-gradient(
                        90deg,
                        rgba(10,31,25,${opacity}),
                        rgba(10,31,25,${opacity * 0.4}) 55%,
                        rgba(10,31,25,0.05)
                    ),
                    url("${imageUrl}")
                `;

                heroSection.style.backgroundPosition =
                    `${positionX}% ${positionY}%`;

                heroSection.style.backgroundSize = "cover";
                heroSection.style.backgroundRepeat = "no-repeat";
            }
        }

    } catch (error) {
        console.error("Could not load homepage hero:", error);
        // The original CSS hero remains as a fallback.
    }
}

/* -------------------- PRODUCT DATA -------------------- */

let allProducts = [];

/* -------------------- SHOPPING CART DATA -------------------- */

function loadStoredCart() {
    try {
        const saved = JSON.parse(
            localStorage.getItem("mizumi_cart") || "[]"
        );

        return Array.isArray(saved) ? saved : [];

    } catch (error) {
        console.error("Could not read saved cart:", error);
        return [];
    }
}

let cart = loadStoredCart();

/* -------------------- SHARED WISHLIST -------------------- */

const WISHLIST_STORAGE_KEY = "mizumi_wishlist";

function loadStoredWishlist() {
    try {
        const saved = JSON.parse(
            localStorage.getItem(WISHLIST_STORAGE_KEY) || "[]"
        );
        return Array.isArray(saved) ? saved.map(String) : [];
    } catch (error) {
        console.warn("Could not read saved wishlist:", error);
        return [];
    }
}

let wishlist = loadStoredWishlist();

function updateWishlistCount() {
    const count = wishlist.length;
    $$(".wishlist-nav-count").forEach(badge => {
        badge.textContent = count;
        badge.classList.toggle("d-none", count === 0);
    });
}

function toggleHomepageWishlist(productId) {
    const id = String(productId);
    const product = allProducts.find(item => item.id === id);
    if (!product) return;

    const alreadySaved = wishlist.includes(id);
    wishlist = alreadySaved
        ? wishlist.filter(item => item !== id)
        : [...wishlist, id];

    localStorage.setItem(WISHLIST_STORAGE_KEY, JSON.stringify(wishlist));
    if (!alreadySaved) window.mizumiAnalytics?.trackAddToWishlist(product);
    updateWishlistCount();
    renderHomepageSections();

    showCartToast(
        alreadySaved
            ? `${product.name} removed from your wishlist`
            : `${product.name} saved to your wishlist`
    );
}

window.addEventListener("storage", event => {
    if (event.key === WISHLIST_STORAGE_KEY) {
        wishlist = loadStoredWishlist();
        updateWishlistCount();
        renderHomepageSections();
    }
});


/* -------------------- PRODUCT NORMALIZATION -------------------- */


function normalizeProduct(product) {
    const rawSubcategory = String(product.subcategory || "")
        .trim()
        .toLowerCase();

    // Keep homepage filter values consistent.
    const subcategoryAliases = {
        "molly": "mollies",
        "tetras": "tetra",
        "cichlids": "cichlid"
    };

    return {
        id: String(product._id || product.id || product.sku || ""),
        sku: product.sku || "",
        name: product.name || "Unnamed product",
        category: String(product.category || "").trim().toLowerCase(),
        subcategory: subcategoryAliases[rawSubcategory] || rawSubcategory,
        description: product.description || "",
        price: Number(product.price) || 0,
        image: product.image || "",
        tag: product.tag || "",
        stock: Number(product.stock) || 0,
        isActive: product.isActive !== false
    };
}


/* -------------------- SECTION MESSAGES -------------------- */

function showSectionMessage(containerId, message) {
    const container = document.getElementById(containerId);

    if (!container) return;

    container.innerHTML = `
        <div class="col-12">
            <p class="text-muted small mb-0">
                ${escapeHTML(message)}
            </p>
        </div>
    `;
}

/* -------------------- LOAD PRODUCTS FROM API -------------------- */

async function loadProducts() {
    showSectionMessage("fishProducts", "Loading fish...");
    showSectionMessage("essentialProducts", "Loading equipment and fish food...");
    showSectionMessage("plantProducts", "Loading aquatic plants...");
    showSectionMessage("hardscapeProducts", "Loading hardscape products...");

    try {
        // The API caps each page at 50 products. Load every page so older
        // products are not silently excluded from homepage category filters.
        const pageSize = 50;
        let page = 1;
        let totalPages = 1;
        const products = [];

        do {
            const response = await fetch(
                MIZUMI_CONFIG.apiBaseUrl + "/products?limit=" + pageSize + "&page=" + page + "&sort=automatic",
                mizumiPersonalizationRequestOptions()
            );

            if (!response.ok) {
                throw new Error("Product API (page " + page + "): " + response.status);
            }

            const result = await response.json();
            const pageProducts = Array.isArray(result)
                ? result
                : result.products || result.data?.products || result.data || [];

            if (!Array.isArray(pageProducts)) {
                throw new Error("Invalid product response.");
            }

            products.push(...pageProducts);
            totalPages = Array.isArray(result)
                ? page
                : Math.max(page, Number(result.totalPages) || 1);
            page++;
        } while (page <= totalPages);

        allProducts = products.map(normalizeProduct);

    } catch (error) {
        console.error("Could not load live products:", error);

        // Do not present demo products as real store inventory.
        allProducts = [];
    }

    renderHomepageSections();
}

/* -------------------- PRODUCT CATEGORIES -------------------- */

function hasCategory(product, values) {
    const category = String(product.category || "").trim().toLowerCase();
    const subcategory = String(product.subcategory || "").trim().toLowerCase();
    return values.includes(category) || values.includes(subcategory);
}

function isFishProduct(product) {
    return hasCategory(product, [
        "fish", "betta", "goldfish", "arowana", "discus",
        "cichlid", "cichlids", "tetra", "angel", "angelfish",
        "barbs", "monster", "other-fish", "ornamental fish"
    ]);
}

function isPlantProduct(product) {
    return hasCategory(product, [
        "plant",
        "plants",
        "aquatic plant",
        "aquatic plants",
        "carpet-plants",
        "midground-plants",
        "background-plants",
        "floating-plants",
        "rhizome-plants",
        "aquatic-mosses",
        "stem-plants",
        "tissue-culture"
    ]);
}

function isHardscapeProduct(product) {
    return hasCategory(product, ["hardscape", "rock", "rocks", "driftwood"]);
}

function isEssentialProduct(product) {
    return hasCategory(product, ["equipment", "fish food", "food", "aquarium equipment", "accessories"]);
}

function renderHomepageSections() {
    const activeProducts = allProducts.filter(product => product.isActive);

    const fish = activeProducts.filter(isFishProduct)
        .slice(0, MIZUMI_CONFIG.productsPerSection);

    const essentials = activeProducts.filter(isEssentialProduct)
        .slice(0, MIZUMI_CONFIG.productsPerSection);

    const plants = activeProducts.filter(isPlantProduct)
        .slice(0, MIZUMI_CONFIG.productsPerSection);

    const hardscape = activeProducts.filter(isHardscapeProduct)
        .slice(0, MIZUMI_CONFIG.productsPerSection);

    renderProducts(fish, "fishProducts");
    renderProducts(essentials, "essentialProducts");
    renderProducts(plants, "plantProducts");
    renderProducts(hardscape, "hardscapeProducts");
}

/* -------------------- PRODUCT CARD -------------------- */

function createProductCard(product) {
    const image = getImageUrl(product.image) ||
        "https://placehold.co/700x700?text=MIZUMI";

    const productUrl = product.id
        ? `product_view.html?id=${encodeURIComponent(product.id)}`
        : "shop.html";

    const isAvailable = product.stock > 0;

    return `
        <div class="col-6 col-md-3">
            <article
                class="product-card"
                data-product-id="${escapeHTML(product.id)}"
                data-sku="${escapeHTML(product.sku)}"
                data-category="${escapeHTML(product.category)}"
            >

                <div class="product-image">
                    <a
                        href="${productUrl}"
                        class="homepage-product-link"
                        aria-label="View ${escapeHTML(product.name)} details"
                    >
                        <img
                            src="${escapeHTML(image)}"
                            alt="${escapeHTML(product.name)}"
                            loading="lazy"
                            decoding="async"
                            data-product-image
                        >
                    </a>

                    <button
                        class="homepage-wishlist-button ${wishlist.includes(product.id) ? "is-saved" : ""}"
                        type="button"
                        data-home-wishlist="${escapeHTML(product.id)}"
                        aria-label="${wishlist.includes(product.id) ? "Remove from" : "Add to"} wishlist"
                        aria-pressed="${wishlist.includes(product.id)}"
                    >
                        <i class="${wishlist.includes(product.id) ? "fa-solid" : "fa-regular"} fa-heart" aria-hidden="true"></i>
                    </button>

                    ${
                        product.tag
                            ? `<span class="product-tag">${escapeHTML(product.tag)}</span>`
                            : ""
                    }
                </div>

                <div class="product-info">

                    <span class="product-category">
                        ${escapeHTML(
                            product.subcategory || product.category
                        )}
                    </span>

                    <h3>
                        <a
                            href="${productUrl}"
                            class="homepage-product-title"
                        >
                            ${escapeHTML(product.name)}
                        </a>
                    </h3>

                    <p>${escapeHTML(product.description)}</p>

                    <div class="product-bottom">
                        <div class="product-price-wrap">
                            <span class="product-price">${formatPrice(product.price)}</span>
                            <small class="product-availability ${isAvailable ? "is-available" : "is-unavailable"}">
                                ${isAvailable ? "Available to enquire" : "Currently unavailable"}
                            </small>
                        </div>

                        <div class="product-card-actions">
                            <a href="${productUrl}" class="homepage-details-link">
                                Details <i class="fa-solid fa-arrow-right" aria-hidden="true"></i>
                            </a>
                            <button class="add-cart" type="button"
                                data-add-to-cart="${escapeHTML(product.id)}"
                                aria-label="Add ${escapeHTML(product.name)} to cart"
                                ${!isAvailable ? "disabled" : ""}>
                                <i class="fa-solid fa-bag-shopping" aria-hidden="true"></i>
                                <span>Add</span>
                            </button>
                        </div>
                    </div>

                </div>

            </article>
        </div>
    `;
}

/* -------------------- RENDER PRODUCTS -------------------- */

function renderProducts(products, containerId) {
    const container = document.getElementById(containerId);

    if (!container) return;

    if (!products.length) {
        container.innerHTML = `
            <div class="col-12">
                <p class="text-muted small">
                    No products available right now.
                </p>
            </div>
        `;
        return;
    }

    container.innerHTML = products
        .map(createProductCard)
        .join("");

    // Product image fallback
    container.querySelectorAll("[data-product-image]").forEach(image => {
        image.addEventListener("error", () => {
            const wrapper = image.closest(".product-image");

            if (!wrapper) return;

            const fallback = document.createElement("div");
            fallback.className = "product-image-fallback";
            fallback.setAttribute("role", "img");
            fallback.setAttribute("aria-label", "Product image unavailable");
            const icon = document.createElement("i");
            icon.className = "fa-solid fa-fish";
            icon.setAttribute("aria-hidden", "true");
            fallback.appendChild(icon);
            image.replaceWith(fallback);
        }, { once: true });
    });
}

/* -------------------- CATEGORY FILTERS -------------------- */


/* -------------------- FRESHWATER COLLECTION FILTERS -------------------- */

function setupCategoryFilters() {
    const filterContainer = $("#fishFilters");

    if (!filterContainer) return;

    const buttons = $$(".filter-btn", filterContainer);

    if (!buttons.length) return;

    let activeFilter = "all";

    function applyFishFilter(category) {
        activeFilter = category;

        buttons.forEach(button => {
            const isActive = button.dataset.filter === category;

            button.classList.toggle("active", isActive);

            button.setAttribute(
                "aria-pressed",
                String(isActive)
            );
        });

        const filteredProducts = allProducts.filter(product => {

            // Only show active fish products.
            if (!product.isActive || !isFishProduct(product)) {
                return false;
            }

            // Show every fish product.
            if (category === "all") {
                return true;
            }

            // Match homepage labels against the actual category slugs.
            const categoryAliases = {
                angelfish: "angel",
                cichlid: "cichlids"
            };
            const selectedCategory = categoryAliases[category] || category;

            return (
                product.subcategory === category ||
                product.subcategory === selectedCategory ||
                product.category === category ||
                product.category === selectedCategory
            );
        });

        renderProducts(
            filteredProducts.slice(
                0,
                MIZUMI_CONFIG.productsPerSection
            ),
            "fishProducts"
        );
    }

    buttons.forEach(button => {
        button.addEventListener("click", () => {
            const category = String(
                button.dataset.filter || "all"
            ).trim().toLowerCase();

            applyFishFilter(category);
        });
    });

    // Default selection.
    applyFishFilter(activeFilter);
}


/* -------------------- CART TOAST -------------------- */

function showCartToast(message) {
    let toast = $("#homepageCartToast");

    if (!toast) {
        toast = document.createElement("div");
        toast.id = "homepageCartToast";
        toast.className = "shop-toast";
        toast.setAttribute("role", "status");
        toast.setAttribute("aria-live", "polite");

        document.body.appendChild(toast);
    }

    toast.innerHTML = `
        <i class="fa-solid fa-check"></i>
        <span>${escapeHTML(message)}</span>
        <a href="cart.html" class="shop-toast-link">View Cart</a>
    `;

    toast.classList.add("show");

    clearTimeout(showCartToast.timer);

    showCartToast.timer = setTimeout(() => {
        toast.classList.remove("show");
    }, 3500);
}

/* -------------------- ADD TO CART -------------------- */

function addToCart(productId) {
    const product = allProducts.find(
        item => item.id === productId
    );

    if (!product) return;

    if (product.stock <= 0) {
        alert("This product is currently unavailable.");
        return;
    }

    const existing = cart.find(
        item => item.productId === productId
    );

    if (existing) {
        if (existing.quantity >= product.stock) {
            alert("You have reached the available stock quantity.");
            return;
        }

        existing.quantity += 1;

    } else {
        cart.push({
            productId: product.id,
            sku: product.sku,
            name: product.name,
            price: product.price,
            image: product.image,
            quantity: 1
        });
    }

    updateCart();
    window.mizumiAnalytics?.trackAddToCart(product, 1);

    showCartToast(
        `${product.name} added to your cart successfully`
    );
}

/* -------------------- CHANGE CART QUANTITY -------------------- */

function changeQuantity(productId, change) {
    const item = cart.find(
        cartItem => cartItem.productId === productId
    );

    if (!item) return;

    const product = allProducts.find(
        productItem => productItem.id === productId
    );

    const nextQuantity = item.quantity + change;

    if (nextQuantity <= 0) {
        cart = cart.filter(
            cartItem => cartItem.productId !== productId
        );

    } else if (product && nextQuantity > product.stock) {
        alert("You have reached the available stock quantity.");
        return;

    } else {
        item.quantity = nextQuantity;
    }

    updateCart();
}

/* -------------------- UPDATE CART -------------------- */

function updateCart() {
    const cartContainer = $("#cartItems");
    const countElement = $("#cartCount");
    const totalElement = $("#cartTotal");

    localStorage.setItem("mizumi_cart", JSON.stringify(cart));

    const quantity = cart.reduce(
        (sum, item) => sum + Number(item.quantity || 0),
        0
    );

    const subtotal = cart.reduce(
        (sum, item) =>
            sum + Number(item.price || 0) * Number(item.quantity || 0),
        0
    );

    if (countElement) {
        countElement.textContent = quantity;
    }

    if (totalElement) {
        totalElement.textContent = formatPrice(subtotal);
    }

    if (!cartContainer) return;

    if (!cart.length) {
        cartContainer.innerHTML =
            '<p class="text-muted small">Your shopping bag is currently empty.</p>';
        return;
    }

    cartContainer.innerHTML = cart.map(item => `
        <div class="cart-item">
            <img
                src="${escapeHTML(
                    getImageUrl(item.image) ||
                    "https://placehold.co/100x100?text=MIZUMI"
                )}"
                alt="${escapeHTML(item.name)}"
            >

            <div class="cart-item-info">
                <h6>${escapeHTML(item.name)}</h6>
                <p>${formatPrice(item.price)}</p>

                <div class="quantity-controls">
                    <button
                        type="button"
                        data-quantity="${escapeHTML(item.productId)}"
                        data-change="-1"
                        aria-label="Decrease quantity"
                    >−</button>

                    <span>${Number(item.quantity) || 0}</span>

                    <button
                        type="button"
                        data-quantity="${escapeHTML(item.productId)}"
                        data-change="1"
                        aria-label="Increase quantity"
                    >+</button>
                </div>
            </div>
        </div>
    `).join("");
}

/* -------------------- CART EVENTS -------------------- */

function setupCartEvents() {
    document.addEventListener("click", event => {

        const wishlistButton = event.target.closest("[data-home-wishlist]");

        if (wishlistButton) {
            toggleHomepageWishlist(wishlistButton.dataset.homeWishlist);
            return;
        }

        const addButton = event.target.closest("[data-add-to-cart]");

        if (addButton) {
            addToCart(addButton.dataset.addToCart);
            return;
        }

        const quantityButton = event.target.closest("[data-quantity]");

        if (quantityButton) {
            changeQuantity(
                quantityButton.dataset.quantity,
                Number(quantityButton.dataset.change)
            );
        }
    });

    const checkoutButton = $("#checkoutBtn");

    if (checkoutButton) {
        checkoutButton.addEventListener("click", () => {

            if (!cart.length) {
                alert("Your shopping bag is empty.");
                return;
            }

            window.location.href = "cart.html";
        });
    }
}

/* -------------------- HOMEPAGE SEARCH -------------------- */

function setupSearch() {
    const toggle = $("#searchToggle");
    const panel = $("#searchPanel");
    const input = $("#siteSearch");

    if (toggle && panel) {
        toggle.addEventListener("click", () => {
            const opening = panel.classList.contains("d-none");
            panel.classList.toggle("d-none");
            toggle.setAttribute("aria-expanded", String(opening));

            if (opening && input) {
                input.focus();
            }
        });
    }

    if (!input) return;

    const form = input.closest("form");
    if (!form) return;

    const suggestions = document.createElement("div");
    suggestions.className = "search-suggestions d-none";
    suggestions.id = "homepageSearchSuggestions";
    suggestions.setAttribute("role", "listbox");
    form.appendChild(suggestions);
    input.setAttribute("aria-controls", suggestions.id);
    input.setAttribute("aria-autocomplete", "list");

    let searchTimer;
    let activeRequest = 0;
    let submissionRequest = 0;

    function extractProducts(data) {
        return Array.isArray(data.products) ? data.products
            : Array.isArray(data.data?.products) ? data.data.products
            : Array.isArray(data.data) ? data.data : [];
    }

    function showSearchMessage(message) {
        suggestions.textContent = "";
        const messageElement = document.createElement("div");
        messageElement.className = "search-suggestion-empty";
        messageElement.textContent = message;
        suggestions.appendChild(messageElement);
        suggestions.classList.remove("d-none");
        input.setAttribute("aria-expanded", "true");
    }

    async function goToSearchResults() {
        const query = input.value.trim();
        if (!query) return;

        clearTimeout(searchTimer);
        activeRequest += 1;
        const requestId = ++submissionRequest;

        form.setAttribute("aria-busy", "true");
        showSearchMessage("Checking available products...");

        try {
            const response = await fetch(
                `${MIZUMI_CONFIG.apiBaseUrl}/products?search=${encodeURIComponent(query)}&limit=1&page=1`,
                mizumiPersonalizationRequestOptions()
            );
            const data = await response.json();

            if (requestId !== submissionRequest || input.value.trim() !== query) return;
            if (!response.ok) {
                throw new Error("Product search request failed.");
            }

            const products = extractProducts(data);

            if (products.length > 0) {
                window.location.href = `shop.html?search=${encodeURIComponent(query)}`;
                return;
            }

            showSuggestions([], query);
        } catch (error) {
            if (requestId !== submissionRequest || input.value.trim() !== query) return;
            showSearchMessage("Search is temporarily unavailable. Please try again.");
        } finally {
            if (requestId === submissionRequest) {
                form.removeAttribute("aria-busy");
            }
        }
    }

    function hideSuggestions() {
        suggestions.classList.add("d-none");
        input.setAttribute("aria-expanded", "false");
    }

    function showSuggestions(products, query) {
        if (!products.length) {
            suggestions.innerHTML = '<div class="search-suggestion-empty">No matching products found.</div>';
        } else {
            suggestions.innerHTML = products.map(product => {
                const id = encodeURIComponent(product._id || product.id || "");
                const name = escapeHTML(product.name || "Unnamed product");
                const category = escapeHTML(product.subcategory || product.category || "Aquarium product");
                const price = formatPrice(product.price);
                return `<a class="search-suggestion-item" role="option" href="product_view.html?id=${id}">
                    <span class="search-suggestion-copy"><strong>${name}</strong><small>${category}</small></span>
                    <span class="search-suggestion-price">${price}</span>
                </a>`;
            }).join("");
            suggestions.insertAdjacentHTML("beforeend",
                `<a class="search-suggestion-all" href="shop.html?search=${encodeURIComponent(query)}">View all results <i class="fa-solid fa-arrow-right"></i></a>`);
        }
        suggestions.classList.remove("d-none");
        input.setAttribute("aria-expanded", "true");
    }

    input.addEventListener("input", () => {
        clearTimeout(searchTimer);
        submissionRequest += 1;
        form.removeAttribute("aria-busy");

        const query = input.value.trim();
        const requestId = ++activeRequest;

        if (query.length < 2) {
            hideSuggestions();
            return;
        }

        searchTimer = setTimeout(async () => {
            if (requestId !== activeRequest || input.value.trim() !== query) return;

            suggestions.textContent = "";
            showSearchMessage("Searching products...");

            try {
                const response = await fetch(
                    `${MIZUMI_CONFIG.apiBaseUrl}/products?search=${encodeURIComponent(query)}&limit=5&page=1`,
                    mizumiPersonalizationRequestOptions()
                );
                const data = await response.json();

                if (!response.ok || requestId !== activeRequest || input.value.trim() !== query) return;
                showSuggestions(extractProducts(data).slice(0, 5), query);
            } catch (error) {
                if (requestId !== activeRequest || input.value.trim() !== query) return;
                showSearchMessage("Search is temporarily unavailable. Please try again.");
            }
        }, 250);
    });

    input.addEventListener("keydown", event => {
        if (event.key === "Enter") {
            event.preventDefault();
            goToSearchResults();
        } else if (event.key === "Escape") {
            hideSuggestions();
            if (panel) {
                panel.classList.add("d-none");
                toggle?.setAttribute("aria-expanded", "false");
            }
        }
    });

    form.addEventListener("submit", event => {
        event.preventDefault();
        goToSearchResults();
    });

    document.addEventListener("click", event => {
        const clickedInsideSearch = panel?.contains(event.target);
        const clickedToggle = toggle?.contains(event.target);

        if (!clickedInsideSearch && !clickedToggle) {
            hideSuggestions();
            panel?.classList.add("d-none");
            toggle?.setAttribute("aria-expanded", "false");
        }
    });
}
/* -------------------- MOBILE NAVIGATION -------------------- */

function setupMobileNavigation() {
    const toggle = $("#mobileToggle");
    const navLinks = $("#navLinks");

    if (!toggle || !navLinks) return;

    toggle.addEventListener("click", () => {

        const open = navLinks.classList.toggle("show");

        toggle.setAttribute(
            "aria-expanded",
            String(open)
        );

        toggle.setAttribute(
            "aria-label",
            open ? "Close navigation" : "Open navigation"
        );

        toggle.innerHTML = open
            ? '<i class="fa-solid fa-xmark" aria-hidden="true"></i>'
            : '<i class="fa-solid fa-bars" aria-hidden="true"></i>';
    });

    $$("a", navLinks).forEach(link => {
        link.addEventListener("click", () => {

            navLinks.classList.remove("show");

            toggle.setAttribute("aria-expanded", "false");
            toggle.setAttribute("aria-label", "Open navigation");

            toggle.innerHTML =
                '<i class="fa-solid fa-bars" aria-hidden="true"></i>';
        });
    });
}

/* -------------------- NEWSLETTER -------------------- */

function setupNewsletter() {
    // Support both the homepage and older newsletter element IDs.
    const form =
        $("#newsletterForm") ||
        $("#shopNewsletterForm");

    const message =
        $("#newsletterMessage") ||
        $("#shopNewsletterMessage");

    if (!form) return;

    form.addEventListener("submit", event => {
        event.preventDefault();

        const email = $('input[type="email"]', form)?.value.trim();

        if (!email) return;

        // Newsletter API has not been implemented yet.
        if (message) {
            message.textContent =
                "Newsletter sign-up is not available yet. Please check back soon.";
        }

        form.reset();
    });
}

/* -------------------- FOOTER YEAR -------------------- */

function updateFooterYear() {
    const year = new Date().getFullYear();

    const elements = [
        $("#currentYear"),
        $("#shopCurrentYear")
    ];

    elements.forEach(element => {
        if (element) {
            element.textContent = year;
        }
    });
}

/* -------------------- HOMEPAGE INITIALIZATION -------------------- */

function initializeHomepage() {
    updateFooterYear();
    updateWishlistCount();

    // Dynamic homepage content
    loadAnnouncement();
    loadHero();
    loadProducts();

    // User interactions
    loadCustomerReviewPhotos();
    setupMobileNavigation();
    setupSearch();
    setupCategoryFilters();
    setupCartEvents();
    setupNewsletter();
    setupOrderProcessCarousel();
    setupHomepageInactivityScroll();

    // Shopping cart
    updateCart();
}

/* -------------------- HOMEPAGE IDLE SCROLL -------------------- */

function setupHomepageInactivityScroll() {
    const freshwaterSection = document.getElementById("fish");
    const freshwaterProducts = document.getElementById("fishProducts");

    // This behaviour belongs only to the homepage.
    if (!freshwaterSection || !freshwaterProducts) return;

    const IDLE_DELAY = 4 * 60 * 1000;
    const TOP_THRESHOLD = 180;
    let inactivityTimer = null;
    let scrollAnimationFrame = null;
    let hasAutoScrolled = false;

    const isFormElement = element => {
        if (!(element instanceof Element)) return false;

        return Boolean(
            element.closest("form") ||
            element.isContentEditable ||
            element.matches(
                "input, textarea, select, [role='textbox'], [contenteditable='true']"
            )
        );
    };

    const isFormActive = () => isFormElement(document.activeElement);

    function clearInactivityTimer() {
        if (inactivityTimer !== null) {
            window.clearTimeout(inactivityTimer);
            inactivityTimer = null;
        }
    }

    function scrollToFreshwaterIfEligible() {
        inactivityTimer = null;

        if (hasAutoScrolled || document.hidden || isFormActive()) return;

        // Do not pull visitors away after they have explored beyond the top area.
        hasAutoScrolled = true;
        if (window.scrollY > TOP_THRESHOLD) return;

        const stickyNavigation = document.querySelector(".main-nav");
        const navigationHeight = stickyNavigation
            ? stickyNavigation.getBoundingClientRect().height
            : 0;
        const sectionTop =
            freshwaterSection.getBoundingClientRect().top +
            window.scrollY -
            navigationHeight -
            12;

        const targetTop = Math.max(0, sectionTop);
        const startTop = window.scrollY;
        const distance = targetTop - startTop;

        const prefersReducedMotion = window.matchMedia(
            "(prefers-reduced-motion: reduce)"
        ).matches;

        if (prefersReducedMotion || Math.abs(distance) < 2) {
            window.scrollTo({ top: targetTop, behavior: "auto" });
            return;
        }

        // Use a deliberately gentle, distance-based animation instead of
        // the browser's fast default smooth-scroll timing.
        const duration = Math.min(
            5200,
            Math.max(3200, Math.abs(distance) / 0.42)
        );
        const startTime = performance.now();

        function easeInOutCubic(progress) {
            return progress < 0.5
                ? 4 * progress * progress * progress
                : 1 - Math.pow(-2 * progress + 2, 3) / 2;
        }

        function animateScroll(now) {
            const progress = Math.min((now - startTime) / duration, 1);
            const easedProgress = easeInOutCubic(progress);
            const nextTop = startTop + distance * easedProgress;

            window.scrollTo({ top: nextTop, behavior: "auto" });

            if (progress < 1) {
                scrollAnimationFrame = window.requestAnimationFrame(animateScroll);
            } else {
                scrollAnimationFrame = null;
            }
        }

        scrollAnimationFrame = window.requestAnimationFrame(animateScroll);
    }

    function scheduleInactivityTimer() {
        clearInactivityTimer();

        if (
            hasAutoScrolled ||
            document.hidden ||
            isFormActive()
        ) return;

        inactivityTimer = window.setTimeout(
            scrollToFreshwaterIfEligible,
            IDLE_DELAY
        );
    }

    function handleActivity() {
        scheduleInactivityTimer();
    }

    function cancelAutoScroll() {
        if (scrollAnimationFrame === null) return;

        window.cancelAnimationFrame(scrollAnimationFrame);
        scrollAnimationFrame = null;
    }

    // Let visitors take control immediately if they interact during the scroll.
    ["wheel", "touchstart", "pointerdown", "keydown"].forEach(eventName => {
        window.addEventListener(eventName, cancelAutoScroll, { passive: true });
    });

    document.addEventListener("focusin", event => {
        if (isFormElement(event.target)) {
            clearInactivityTimer();
            return;
        }

        handleActivity();
    });

    document.addEventListener("focusout", () => {
        // Wait until the next focus target is known (for example, moving
        // between fields in the same form must keep the timer paused).
        window.setTimeout(scheduleInactivityTimer, 0);
    });

    [
        "pointermove",
        "pointerdown",
        "click",
        "keydown",
        "wheel",
        "scroll",
        "touchstart",
        "touchmove",
        "input",
        "change"
    ].forEach(eventName => {
        window.addEventListener(eventName, handleActivity, { passive: true });
    });

    document.addEventListener("visibilitychange", () => {
        if (document.hidden) {
            clearInactivityTimer();
        } else {
            // Background time never counts toward the four-minute idle period.
            scheduleInactivityTimer();
        }
    });

    // Start the four-minute clock after the homepage has initialized.
    scheduleInactivityTimer();
}

/* -------------------- START APPLICATION -------------------- */

if (document.readyState === "loading") {
    document.addEventListener(
        "DOMContentLoaded",
        initializeHomepage,
        { once: true }
    );
} else {
    initializeHomepage();
}



// =========================================
// MIZUMI AQUATICS — PAGE LOADER
// =========================================

(function () {
    const loader = document.getElementById("pageLoader");

    if (!loader) return;

    let loaderRemoved = false;

    function hidePageLoader() {
        if (loaderRemoved) return;

        loaderRemoved = true;

        loader.classList.add("loaded");

        setTimeout(() => {
            loader.remove();
        }, 600);
    }

    // Wait until the complete page has loaded.
    if (document.readyState === "complete") {
        hidePageLoader();
    } else {
        window.addEventListener("load", hidePageLoader, {
            once: true
        });
    }
})();

let customerStoryPhotos = [];
let customerStoryIndex = 0;
let customerStoryTimer = null;
let customerStoryProgressFrame = null;
let customerStoryStartedAt = 0;
const CUSTOMER_STORY_DURATION = 7000;

function ensureCustomerStoryViewer() {
    if (document.getElementById("customerStoryViewer")) return;

    document.body.insertAdjacentHTML("beforeend", `
        <div class="customer-story-viewer" id="customerStoryViewer" aria-hidden="true">
            <div class="customer-story-backdrop" data-story-close></div>
            <section class="customer-story-dialog" role="dialog" aria-modal="true"
                     aria-label="Customer aquarium photos">
                <div class="customer-story-progress" id="customerStoryProgress"></div>
                <button class="customer-story-close" type="button" aria-label="Close stories" data-story-close>&times;</button>
                <button class="customer-story-nav customer-story-prev" type="button" aria-label="Previous photo">&#8249;</button>
                <img class="customer-story-image" id="customerStoryImage" alt="Customer aquarium">
                <button class="customer-story-nav customer-story-next" type="button" aria-label="Next photo">&#8250;</button>
                <div class="customer-story-counter" id="customerStoryCounter"></div>
            </section>
        </div>
    `);

    const viewer = document.getElementById("customerStoryViewer");
    viewer.addEventListener("click", event => {
        if (event.target.closest("[data-story-close]")) closeCustomerStories();
        if (event.target.closest(".customer-story-prev")) showCustomerStory(customerStoryIndex - 1);
        if (event.target.closest(".customer-story-next")) showCustomerStory(customerStoryIndex + 1);
    });

    document.addEventListener("keydown", event => {
        if (!viewer.classList.contains("is-open")) return;
        if (event.key === "Escape") closeCustomerStories();
        if (event.key === "ArrowRight") showCustomerStory(customerStoryIndex + 1);
        if (event.key === "ArrowLeft") showCustomerStory(customerStoryIndex - 1);
    });
}

function stopCustomerStoryTimer() {
    clearTimeout(customerStoryTimer);
    cancelAnimationFrame(customerStoryProgressFrame);
    customerStoryTimer = null;
}

function closeCustomerStories() {
    const viewer = document.getElementById("customerStoryViewer");
    if (!viewer) return;
    stopCustomerStoryTimer();
    viewer.classList.remove("is-open");
    viewer.setAttribute("aria-hidden", "true");
    document.body.classList.remove("customer-story-open");
}

function showCustomerStory(index) {
    if (!customerStoryPhotos.length) return;
    if (index >= customerStoryPhotos.length) {
        closeCustomerStories();
        return;
    }
    customerStoryIndex = Math.max(0, index);
    stopCustomerStoryTimer();

    const image = document.getElementById("customerStoryImage");
    const progress = document.getElementById("customerStoryProgress");
    const counter = document.getElementById("customerStoryCounter");

    image.src = customerStoryPhotos[customerStoryIndex];
    image.alt = "Customer aquarium photo " + (customerStoryIndex + 1);
    counter.textContent = (customerStoryIndex + 1) + " / " + customerStoryPhotos.length;

    progress.innerHTML = customerStoryPhotos.map((_, i) =>
        '<span class="customer-story-progress-track"><span class="customer-story-progress-fill" style="width:' +
        (i < customerStoryIndex ? "100%" : "0%") + '"></span></span>'
    ).join("");

    const activeFill = progress.children[customerStoryIndex].firstElementChild;
    customerStoryStartedAt = performance.now();

    const animateProgress = now => {
        const elapsed = now - customerStoryStartedAt;
        activeFill.style.width = Math.min(100, elapsed / CUSTOMER_STORY_DURATION * 100) + "%";
        if (elapsed < CUSTOMER_STORY_DURATION) {
            customerStoryProgressFrame = requestAnimationFrame(animateProgress);
        }
    };
    customerStoryProgressFrame = requestAnimationFrame(animateProgress);
    customerStoryTimer = setTimeout(() => showCustomerStory(customerStoryIndex + 1), CUSTOMER_STORY_DURATION);
}

function openCustomerStories(index) {
    ensureCustomerStoryViewer();
    const viewer = document.getElementById("customerStoryViewer");
    viewer.classList.add("is-open");
    viewer.setAttribute("aria-hidden", "false");
    document.body.classList.add("customer-story-open");
    showCustomerStory(index);
}

async function loadCustomerReviewPhotos() {
    const section = document.getElementById("customerReviews");
    const gallery = document.getElementById("customerReviewGallery");
    if (!section || !gallery) return;
    try {
        const response = await fetch(MIZUMI_CONFIG.apiBaseUrl + "/reviews", { headers: { Accept: "application/json" } });
        if (!response.ok) throw new Error("Review photos unavailable");
        const result = await response.json();
        const reviews = Array.isArray(result.reviews) ? result.reviews : [];
        if (!reviews.length) return;
        const base = MIZUMI_CONFIG.apiBaseUrl.replace(/\/api\/v1\/?$/, "");
        customerStoryPhotos = reviews.map(review => new URL(review.imageUrl, base).href);

        gallery.innerHTML = customerStoryPhotos.map((src, index) =>
            '<button class="customer-review-photo" type="button" data-customer-story="' + index +
            '" aria-label="View customer aquarium photo ' + (index + 1) + '">' +
            '<img src="' + src + '" alt="Customer aquarium photo ' + (index + 1) +
            '" loading="lazy"></button>'
        ).join("");

        gallery.addEventListener("click", event => {
            const tile = event.target.closest("[data-customer-story]");
            if (tile) openCustomerStories(Number(tile.dataset.customerStory));
        });

        section.hidden = false;
    } catch (error) {
        console.warn("Could not load customer review photos:", error);
    }
}

/* -------------------- ORDER PROCESS IMAGE CAROUSEL -------------------- */

function setupOrderProcessCarousel() {
    const carousel = $("[data-order-carousel]");
    if (!carousel) return;

    const slides = $$("[data-order-slide]", carousel);
    const dots = $$("[data-order-dot]", carousel);
    if (slides.length < 2) return;

    let activeIndex = slides.findIndex(slide => slide.classList.contains("is-active"));
    if (activeIndex < 0) activeIndex = 0;
    let intervalId = null;

    const showSlide = index => {
        activeIndex = (index + slides.length) % slides.length;

        slides.forEach((slide, slideIndex) => {
            const isActive = slideIndex === activeIndex;
            slide.classList.toggle("is-active", isActive);
            slide.setAttribute("aria-hidden", String(!isActive));
        });

        dots.forEach((dot, dotIndex) => {
            const isActive = dotIndex === activeIndex;
            dot.classList.toggle("is-active", isActive);
            dot.setAttribute("aria-pressed", String(isActive));
        });
    };

    const stopAutoplay = () => {
        if (intervalId !== null) {
            window.clearInterval(intervalId);
            intervalId = null;
        }
    };

    const startAutoplay = () => {
        stopAutoplay();
        if (document.hidden || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
        intervalId = window.setInterval(() => showSlide(activeIndex + 1), 3000);
    };

    dots.forEach((dot, index) => {
        dot.addEventListener("click", () => {
            showSlide(index);
            startAutoplay();
        });
    });

    carousel.addEventListener("mouseenter", stopAutoplay);
    carousel.addEventListener("mouseleave", startAutoplay);
    carousel.addEventListener("focusin", stopAutoplay);
    carousel.addEventListener("focusout", event => {
        if (!carousel.contains(event.relatedTarget)) startAutoplay();
    });

    document.addEventListener("visibilitychange", () => {
        if (document.hidden) stopAutoplay();
        else startAutoplay();
    });

    showSlide(activeIndex);
    startAutoplay();
}

