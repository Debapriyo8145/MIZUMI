
/* =========================================================
   MIZUMI AQUATICS — DYNAMIC PRODUCT DETAILS
   Category-aware specifications and product gallery
========================================================= */

"use strict";

const PRODUCT_CONFIG = {
    apiBaseUrl: ((window.MIZUMI_API_BASE_URL || document.querySelector('meta[name="mizumi-api-base-url"]')?.content?.trim() || (["localhost", "127.0.0.1", "::1"].includes(window.location.hostname) ? `${window.location.protocol}//${window.location.hostname}:5000/api/v1` : `${window.location.origin}/api/v1`)).replace(/\/+$/, "")),
    currency: "INR",
    locale: "en-IN",
    cartKey: "mizumi_cart"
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

const PRODUCT_FIELDS = {
    fish: {
        title: "Fish care & specifications",
        eyebrow: "CARE GUIDE",
        fields: [
            ["scientificName", "Scientific name"],
            ["origin", "Origin"],
            ["size", "Size"],
            ["temperament", "Temperament"],
            ["diet", "Diet"],
            ["waterTemperature", "Water temperature"],
            ["phRange", "pH range"],
            ["minimumTankSize", "Minimum tank size"],
            ["careLevel", "Care level"]
        ]
    },
    plants: {
        title: "Plant specifications",
        eyebrow: "PLANT CARE GUIDE",
        fields: [
            ["scientificName", "Scientific name"],
            ["origin", "Origin"],
            ["growthRate", "Growth rate"],
            ["lightRequirement", "Light requirement"],
            ["co2Requirement", "CO₂ requirement"],
            ["placement", "Placement"],
            ["temperature", "Temperature"],
            ["phRange", "pH range"]
        ]
    },
    food: {
        title: "Food specifications",
        eyebrow: "FEEDING INFORMATION",
        fields: [
            ["brand", "Brand"],
            ["foodType", "Food type"],
            ["suitableSpecies", "Suitable species"],
            ["pelletSize", "Pellet size"],
            ["feedingInstructions", "Feeding instructions"],
            ["netWeight", "Net weight"],
            ["expiryInformation", "Expiry information"]
        ]
    },
    equipment: {
        title: "Equipment specifications",
        eyebrow: "PRODUCT DETAILS",
        fields: [
            ["brand", "Brand"],
            ["modelName", "Model name"],
            ["equipmentType", "Equipment type"],
            ["powerConsumption", "Power consumption"],
            ["voltage", "Voltage"],
            ["dimensions", "Dimensions"],
            ["compatibility", "Compatibility"]
        ]
    },
    hardscape: {
        title: "Hardscape specifications",
        eyebrow: "MATERIAL DETAILS",
        fields: [
            ["material", "Material"],
            ["typeName", "Type name"],
            ["weight", "Weight"],
            ["colour", "Colour"],
            ["suitableAquariumType", "Suitable aquarium type"]
        ]
    }
};

const $ = id => document.getElementById(id);

let currentProduct = null;
let productQuantity = 1;
let productImages = [];
let activeImageIndex = 0;

const escapeHTML = value =>
    String(value ?? "").replace(/[&<>"']/g, char => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#039;"
    })[char]);

const money = value => new Intl.NumberFormat(
    PRODUCT_CONFIG.locale,
    {
        style: "currency",
        currency: PRODUCT_CONFIG.currency,
        maximumFractionDigits: 2
    }
).format(Number(value) || 0);

function isFish(product) {
    const fishCategories = new Set([
        "fish", "live fish", "ornamental fish", "ornamental-fish", "other-fish",
        "betta", "bettas", "goldfish", "arowana", "discus", "cichlid", "cichlids",
        "tetra", "tetras", "angel", "angelfish", "barb", "barbs", "monster fish"
    ]);
    return [product.category, product.subcategory]
        .some(value => fishCategories.has(String(value || "").trim().toLowerCase()));
}

function getCategoryName(category) {
    const names = {
        fish: "Freshwater Fish",
        cichlid: "Cichlids",
        goldfish: "Goldfish",
        plants: "Aquatic Plants",
        food: "Fish Food",
        equipment: "Aquarium Equipment",
        hardscape: "Aquarium Hardscape"
    };

    return names[category] || "MIZUMI Collection";
}

function getSpecificationTemplate(product) {
    const normalizedProduct = typeof product === "string"
        ? { category: product }
        : (product || {});
    const category = String(normalizedProduct.category || "").toLowerCase();

    return PRODUCT_FIELDS[
        isFish(normalizedProduct) ? "fish" : category
    ] || null;
}

/* ---------------- PRODUCT LOADING ---------------- */

async function loadProduct() {
    const params = new URLSearchParams(location.search);
    const productId = params.get("id");

    if (!productId) {
        throw new Error("No product ID was provided.");
    }

    const response = await fetch(
        `${PRODUCT_CONFIG.apiBaseUrl}/products/${encodeURIComponent(productId)}`,
        { headers: { Accept: "application/json" } }
    );

    const result = await response.json().catch(() => ({}));

    if (!response.ok || !result.success || !result.product) {
        throw new Error(result.message || "Product could not be found.");
    }

    currentProduct = result.product;

    renderProduct(currentProduct);
    window.mizumiMerchandising?.trackProductView(currentProduct);
    window.mizumiAnalytics?.trackProductView(currentProduct);
    renderWishlistState();
    loadRelatedProducts(currentProduct);
}

/* ---------------- PRODUCT RENDERING ---------------- */

function renderProduct(product) {
    const category = String(product.category || "").toLowerCase();
    const available = Number(product.stock) > 0;

    $("productContent").dataset.productId = String(product._id || "");
    $("productContent").hidden = false;
    $("productLoading").hidden = true;
    $("productError").hidden = true;

    $("productName").textContent = product.name || "";
    $("breadcrumbProduct").textContent = product.name || "Product";
    $("productCategory").textContent = getCategoryName(category);
    $("productSku").textContent = product.sku
        ? `SKU: ${product.sku}`
        : "";

    $("productDescription").textContent =
        product.description || "Review the available care details and specifications below to see whether this selection suits your setup.";

    $("productLongDescription").textContent =
        product.description || "Specifications and care details are shown where available. Contact MIZUMI if you need help checking suitability for your setup.";

    const sellingPrice = Math.max(0, Number(product.price) || 0);
    const mrp = Math.max(0, Number(product.oldPrice) || 0);
    const hasDiscount = mrp > sellingPrice && mrp > 0;
    const discountPercent = hasDiscount
        ? Math.round(((mrp - sellingPrice) / mrp) * 100)
        : 0;

    $("productPrice").textContent = money(sellingPrice);
    $("productDiscount").hidden = !hasDiscount;
    $("productDiscount").textContent = hasDiscount ? `-${discountPercent}%` : "";
    $("productMrpLine").hidden = !hasDiscount;
    $("productMrp").textContent = hasDiscount ? money(mrp) : "";

    $("productAvailability").textContent = available
        ? "In stock and available to add to your cart"
        : "Currently unavailable";

    $("productStockPill").textContent = available
        ? "In stock"
        : "Out of stock";

    $("productStockPill").classList.toggle("is-unavailable", !available);

    // Show a low-stock warning only when 5 or fewer units remain.
    const stockCount = Math.max(0, Number(product.stock) || 0);
    const lowStockNotice = $("productLowStock");

    lowStockNotice.hidden = stockCount > 5 || stockCount <= 0;
    lowStockNotice.textContent = stockCount > 0 && stockCount <= 5
        ? `Only ${stockCount} available`
        : "";
    lowStockNotice.classList.toggle("is-critical", stockCount <= 2);
    lowStockNotice.classList.toggle("is-warning", stockCount >= 3 && stockCount <= 5);

    // Product tag
    const tag = $("productTag");

    tag.textContent = product.tag || "";
    tag.hidden = !product.tag;

    // Fish-only note
    $("liveFishNote").hidden = !isFish(product);

    // Generic quick facts
    renderQuickFacts(product);

    // Category-specific specifications
    renderSpecifications(product);

    // Images and gallery
    renderGallery(product);

    // Quantity and cart
    productQuantity = 1;
    updateQuantity();

    $("productAddToCart").disabled = !available;
    $("productAddToCart").innerHTML = available
        ? '<i class="fa-solid fa-bag-shopping"></i> Add to cart'
        : "Currently unavailable";

    document.title = `${product.name} | MIZUMI Aquatics`;
}

/* ---------------- QUICK FACTS ---------------- */

function renderQuickFacts(product) {
    const facts = [];

    if (product.subcategory) {
        facts.push(["Category", product.subcategory]);
    }

    if (Number(product.stock) > 0) {
        facts.push(["Availability", "In stock"]);
    }

    $("productQuickFacts").innerHTML = facts.map(
        ([label, value]) => `
            <div class="product-quick-fact">
                <span>${escapeHTML(label)}</span>
                <strong>${escapeHTML(value)}</strong>
            </div>
        `
    ).join("");
}

/* ---------------- CATEGORY SPECIFICATIONS ---------------- */

function renderSpecifications(product) {
    const category = String(product.category || "").toLowerCase();
    const template = getSpecificationTemplate(product);

    const panel = document.querySelector(".product-specifications-panel");
    const heading = panel?.querySelector("h3");
    const list = $("productSpecifications");
    const empty = $("productSpecificationEmpty");

    if (!template) {
        if (heading) heading.textContent = "Product specifications";
        list.innerHTML = "";
        empty.hidden = false;
        return;
    }

    if (heading) heading.textContent = template.title;

    const specifications = product.specifications || {};

    const populatedFields = template.fields.filter(
        ([key]) => specifications[key] !== undefined &&
                   specifications[key] !== null &&
                   String(specifications[key]).trim() !== ""
    );

    list.innerHTML = populatedFields.map(([key, label]) => `
        <div class="product-specification-row">
            <dt>${escapeHTML(label)}</dt>
            <dd>${escapeHTML(specifications[key])}</dd>
        </div>
    `).join("");

    empty.hidden = populatedFields.length > 0;
}

/* ---------------- PRODUCT GALLERY ---------------- */

function renderGallery(product) {
    productImages = [
        product.image,
        ...(Array.isArray(product.gallery) ? product.gallery : [])
    ].filter(Boolean);

    activeImageIndex = 0;

    const mainImage = $("productMainImage");
    const placeholder = $("productImagePlaceholder");
    const thumbnails = $("productThumbnails");

    thumbnails.innerHTML = "";

    if (!productImages.length) {
        mainImage.hidden = true;
        $("productImageZoom").hidden = true;
        placeholder.hidden = false;
        return;
    }

    mainImage.hidden = false;
    placeholder.hidden = true;
    $("productImageZoom").hidden = false;

    productImages.forEach((image, index) => {
        const button = document.createElement("button");

        button.type = "button";
        button.className = "product-thumbnail";
        button.classList.toggle("active", index === 0);
        button.setAttribute("aria-label", `View photograph ${index + 1}`);

        const img = document.createElement("img");
        img.src = image;
        img.alt = `${product.name} photograph ${index + 1}`;
        img.loading = "lazy";
        img.decoding = "async";

        button.appendChild(img);

        button.addEventListener("click", () => {
            setActiveImage(index);
        });

        thumbnails.appendChild(button);
    });

    setActiveImage(0);
}

function setActiveImage(index) {
    if (!productImages[index]) return;

    activeImageIndex = index;

    $("productMainImage").src = productImages[index];
    $("productMainImage").alt = currentProduct.name;

    document.querySelectorAll(".product-thumbnail").forEach(
        (thumbnail, i) => thumbnail.classList.toggle("active", i === index)
    );
}

/* ---------------- QUANTITY ---------------- */

function updateQuantity() {
    $("productQuantity").textContent = productQuantity;

    const unitPrice = Number(currentProduct?.price) || 0;
    const subtotal = $("productSubtotal");
    if (subtotal) subtotal.textContent = money(unitPrice * productQuantity);

    const stock = Math.max(0, Number(currentProduct?.stock) || 0);
    const minus = $("quantityMinus");
    const plus = $("quantityPlus");

    if (minus) minus.disabled = productQuantity <= 1;
    if (plus) plus.disabled = !currentProduct || productQuantity >= stock;
}

$("quantityMinus").addEventListener("click", () => {
    productQuantity = Math.max(1, productQuantity - 1);
    updateQuantity();
});

$("quantityPlus").addEventListener("click", () => {
    if (!currentProduct) return;

    const stock = Number(currentProduct.stock) || 0;

    if (productQuantity < stock) {
        productQuantity++;
        updateQuantity();
    }
});

/* ---------------- CART ---------------- */

function readCart() {
    try {
        const cart = JSON.parse(
            localStorage.getItem(PRODUCT_CONFIG.cartKey) || "[]"
        );

        return Array.isArray(cart) ? cart : [];
    } catch {
        return [];
    }
}

function saveCart(cart) {
    localStorage.setItem(
        PRODUCT_CONFIG.cartKey,
        JSON.stringify(cart)
    );
}

function renderCartCount() {
    const cart = readCart();

    $("productCartCount").textContent = cart.reduce(
        (sum, item) => sum + Number(item.quantity || 0),
        0
    );
}

/* ---------------- WISHLIST ---------------- */

const WISHLIST_KEY = "mizumi_wishlist";

function readWishlist() {
    try {
        const saved = JSON.parse(localStorage.getItem(WISHLIST_KEY) || "[]");
        return Array.isArray(saved) ? saved.map(String) : [];
    } catch {
        return [];
    }
}

function saveWishlist(items) {
    localStorage.setItem(WISHLIST_KEY, JSON.stringify(items));
}

function renderWishlistState() {
    const wishlist = readWishlist();
    const productId = String(currentProduct?._id || "");
    const isSaved = Boolean(productId && wishlist.includes(productId));
    const button = $("productWishlistButton");

    if (button) {
        button.classList.toggle("is-saved", isSaved);
        button.setAttribute("aria-pressed", String(isSaved));
        button.setAttribute(
            "aria-label",
            isSaved ? "Remove this product from your wishlist" : "Add this product to your wishlist"
        );
        button.innerHTML = isSaved
            ? '<i class="fa-solid fa-heart"></i><span>Saved</span>'
            : '<i class="fa-regular fa-heart"></i><span>Wishlist</span>';
    }

    document.querySelectorAll(".wishlist-nav-count").forEach(badge => {
        badge.textContent = wishlist.length;
        badge.classList.toggle("d-none", wishlist.length === 0);
    });
}

function toggleProductWishlist() {
    if (!currentProduct?._id) return;

    const productId = String(currentProduct._id);
    const wishlist = readWishlist();
    const alreadySaved = wishlist.includes(productId);
    const updated = alreadySaved
        ? wishlist.filter(id => id !== productId)
        : [...wishlist, productId];

    saveWishlist(updated);
    window.mizumiCustomerCollection?.sync({ merge: false });
    if (!alreadySaved) window.mizumiAnalytics?.trackAddToWishlist(currentProduct);
    renderWishlistState();
    showToast(alreadySaved ? "Removed from your wishlist." : "Saved to your wishlist.");
}

$("productWishlistButton").addEventListener("click", toggleProductWishlist);

window.addEventListener("storage", event => {
    if (event.key === WISHLIST_KEY) renderWishlistState();
});

window.addEventListener("mizumi:customer-collection-synced", () => renderWishlistState());

function addProductToCart() {
    if (!currentProduct || Number(currentProduct.stock) <= 0) return;

    const cart = readCart();

    const existing = cart.find(
        item => item.productId === currentProduct._id
    );

    const existingQuantity = existing
        ? Number(existing.quantity)
        : 0;

    if (existingQuantity + productQuantity > Number(currentProduct.stock)) {
        showToast("Requested quantity exceeds available stock.");
        return;
    }

    if (existing) {
        existing.quantity += productQuantity;
    } else {
        cart.push({
            productId: currentProduct._id,
            sku: currentProduct.sku,
            name: currentProduct.name,
            price: Number(currentProduct.price),
            image: currentProduct.image || "",
            quantity: productQuantity,
            category: currentProduct.category
        });
    }

    saveCart(cart);
    window.mizumiAnalytics?.trackAddToCart(currentProduct, productQuantity);
    renderCartCount();
    showToast(`${currentProduct.name} added to your bag.`);
}

function showToast(message) {
    $("productToastMessage").textContent = message;
    $("productToast").classList.add("show");

    clearTimeout(showToast.timer);

    showToast.timer = setTimeout(() => {
        $("productToast").classList.remove("show");
    }, 2600);
}

$("productAddToCart").addEventListener("click", addProductToCart);

/* ---------------- LIGHTBOX ---------------- */

function openLightbox() {
    if (!productImages.length) return;

    $("lightboxImage").src = productImages[activeImageIndex];
    $("lightboxImage").alt = currentProduct.name;
    $("productLightbox").hidden = false;
}

function closeLightbox() {
    $("productLightbox").hidden = true;
}

$("productImageZoom").addEventListener("click", openLightbox);
$("lightboxClose").addEventListener("click", closeLightbox);

$("productLightbox").addEventListener("click", event => {
    if (event.target === $("productLightbox")) closeLightbox();
});

document.addEventListener("keydown", event => {
    if (event.key === "Escape") closeLightbox();
});

/* ---------------- RELATED PRODUCTS ---------------- */

async function loadRelatedProducts(product) {
    const relatedLimit = 4;
    const currentProductId = String(product?._id || "");

    // Plant products belong to several leaf categories (background,
    // carpet, floating, stem, etc.). Fetch the parent plant branch first.
    const category = String(product?.category || "").trim().toLowerCase();
    const relatedCategory = [
        "plants", "carpet-plants", "midground-plants",
        "background-plants", "floating-plants", "rhizome-plants",
        "aquatic-mosses", "stem-plants", "tissue-culture"
    ].includes(category) ? "plants" : category;

    async function fetchCatalogue(categoryFilter = "") {
        const query = new URLSearchParams({
            limit: "50",
            sort: "automatic"
        });
        if (categoryFilter) query.set("category", categoryFilter);

        const response = await fetch(
            `${PRODUCT_CONFIG.apiBaseUrl}/products?${query.toString()}`,
            mizumiPersonalizationRequestOptions()
        );
        const result = await response.json().catch(() => ({}));

        if (!response.ok || result.success !== true) {
            throw new Error(result.message || "Related products request failed.");
        }

        return Array.isArray(result.products) ? result.products : [];
    }

    try {
        let related = [];

        // Prefer products from the same category.
        if (relatedCategory) {
            try {
                const sameCategory = await fetchCatalogue(relatedCategory);
                related = sameCategory.filter(item =>
                    item && String(item._id) !== currentProductId
                );
            } catch (error) {
                // A category-specific failure should not hide all recommendations.
                console.warn("Same-category recommendations unavailable:", error);
            }
        }

        // If the current category has too few products, fill the remaining
        // places from the active catalogue so this section stays useful.
        if (related.length < relatedLimit) {
            try {
                const allProducts = await fetchCatalogue();
                const knownIds = new Set(related.map(item => String(item._id)));
                const additional = allProducts.filter(item => {
                    if (!item) return false;
                    const id = String(item._id || "");
                    return id && id !== currentProductId && !knownIds.has(id);
                });

                related.push(...additional.slice(0, relatedLimit - related.length));
            } catch (error) {
                // Keep valid same-category recommendations when the fallback fails.
                console.warn("Catalogue recommendations unavailable:", error);
            }
        }

        related = related.slice(0, relatedLimit);

        if (!related.length) {
            $("relatedProducts").replaceChildren();
            $("relatedSection").hidden = true;
            return;
        }

        // Keep the existing related-product card markup and styling unchanged.
        $("relatedProducts").innerHTML = related.map(item => `
            <article class="related-product-card">
                <a href="product_view.html?id=${encodeURIComponent(item._id)}">
                    <img
                        src="${escapeHTML(item.image || "")}"
                        alt="${escapeHTML(item.name)}"
                        loading="lazy"
                    >
                    <span>${escapeHTML(item.subcategory || getCategoryName(item.category))}</span>
                    <h3>${escapeHTML(item.name)}</h3>
                    <strong>${money(item.price)}</strong>
                </a>
            </article>
        `).join("");

        $("relatedSection").hidden = false;

    } catch (error) {
        console.warn("Related products could not be loaded:", error);
        $("relatedProducts").replaceChildren();
        $("relatedSection").hidden = true;
    }
}

/* ---------------- PRODUCT DETAIL TABS ---------------- */

function setupProductTabs() {
    const tabs = Array.from(document.querySelectorAll("[data-product-tab]"));
    if (!tabs.length) return;

    function activateTab(tab, moveFocus = false) {
        const targetName = tab.dataset.productTab;

        tabs.forEach(item => {
            const active = item === tab;
            item.classList.toggle("is-active", active);
            item.setAttribute("aria-selected", String(active));
            item.tabIndex = active ? 0 : -1;

            const panelId = item.getAttribute("aria-controls");
            const panel = panelId ? document.getElementById(panelId) : null;
            if (panel) panel.hidden = !active;
        });

        if (moveFocus) tab.focus();
    }

    tabs.forEach((tab, index) => {
        tab.addEventListener("click", () => activateTab(tab));

        tab.addEventListener("keydown", event => {
            let nextIndex = index;
            if (event.key === "ArrowRight") nextIndex = (index + 1) % tabs.length;
            else if (event.key === "ArrowLeft") nextIndex = (index - 1 + tabs.length) % tabs.length;
            else if (event.key === "Home") nextIndex = 0;
            else if (event.key === "End") nextIndex = tabs.length - 1;
            else return;

            event.preventDefault();
            activateTab(tabs[nextIndex], true);
        });
    });

    activateTab(tabs.find(tab => tab.getAttribute("aria-selected") === "true") || tabs[0]);
}

/* ---------------- MOBILE NAVIGATION ---------------- */

$("productMobileToggle").addEventListener("click", () => {
    const links = $("productNavLinks");
    const open = links.classList.toggle("show");

    $("productMobileToggle").setAttribute(
        "aria-expanded",
        String(open)
    );
});

/* ---------------- INITIALIZATION ---------------- */

document.addEventListener("DOMContentLoaded", async () => {
    const currentYear = $("productCurrentYear");
    if (currentYear) currentYear.textContent = new Date().getFullYear();

    setupProductTabs();
    renderCartCount();

    try {
        await loadProduct();
    } catch (error) {
        console.error("Product page error:", error);

        $("productLoading").hidden = true;
        $("productError").hidden = false;
        $("productErrorMessage").textContent = error.message;
    }
});
