/* MIZUMI Aquatics — customer wishlist */
(() => {
  const API = ((window.MIZUMI_API_BASE_URL || document.querySelector('meta[name="mizumi-api-base-url"]')?.content?.trim() || (["localhost", "127.0.0.1", "::1"].includes(window.location.hostname) ? `${window.location.protocol}//${window.location.hostname}:5000/api/v1` : `${window.location.origin}/api/v1`)).replace(/\/+$/, ""));
  const WISHLIST_KEY = "mizumi_wishlist";
  const CART_KEY = "mizumi_cart";
  const money = value => new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(Number(value) || 0);
  const escapeHTML = value => String(value ?? "").replace(/[&<>"']/g, c => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#039;" }[c]));

  function readList(key) {
    try {
      const value = JSON.parse(localStorage.getItem(key) || "[]");
      return Array.isArray(value) ? value : [];
    } catch { return []; }
  }

  function updateWishlistCount() {
    const count = readList(WISHLIST_KEY).length;
    document.querySelectorAll(".wishlist-nav-count").forEach(el => {
      el.textContent = count;
      el.classList.toggle("d-none", count === 0);
    });
    const label = document.getElementById("wishlistItemCount");
    if (label) label.textContent = `(${count} ${count === 1 ? "item" : "items"})`;
  }

  function updateCartCount() {
    const cart = readList(CART_KEY);
    const count = cart.reduce((sum, item) => sum + Number(item.quantity || 0), 0);
    document.querySelectorAll("#cartNavCount, .cart-nav-count").forEach(el => el.textContent = count);
  }

  function feedback(message) {
    const el = document.getElementById("wishlistFeedback");
    if (!el) return;
    el.textContent = message;
    el.classList.add("is-visible");
    clearTimeout(feedback.timer);
    feedback.timer = setTimeout(() => el.classList.remove("is-visible"), 2600);
  }

  function renderEmpty() {
    document.getElementById("wishlistGrid").innerHTML = "";
    document.getElementById("wishlistEmpty").hidden = false;
    document.getElementById("wishlistGrid").setAttribute("aria-busy", "false");
  }

  function card(product) {
    const id = String(product._id || product.id);
    const productUrl = `product_view.html?id=${encodeURIComponent(id)}`;
    const inStock = Number(product.stock) > 0;
    const sellingPrice = Math.max(0, Number(product.price) || 0);
    const mrp = Math.max(0, Number(product.oldPrice) || 0);
    const hasPrice = sellingPrice > 0;
    const hasDiscount = hasPrice && mrp > sellingPrice;
    const image = product.image
      ? `<a class="shop-product-detail-link" href="${productUrl}" aria-label="View ${escapeHTML(product.name)} details"><img src="${escapeHTML(product.image)}" alt="${escapeHTML(product.name)}" loading="lazy"></a>`
      : `<a class="shop-product-image-placeholder shop-product-detail-link" href="${productUrl}" aria-label="View ${escapeHTML(product.name)} details"><i class="fa-solid fa-fish"></i></a>`;
    const savedTag = product.tag || (inStock ? "Available" : "Sold out");

    return `
      <article class="shop-product-card wishlist-card" data-product-id="${escapeHTML(id)}">
        <div class="shop-product-media">
          ${image}
          <span class="shop-product-badge ${inStock ? "" : "sold"}">${escapeHTML(savedTag)}</span>
          <button type="button" class="shop-wishlist wishlist-remove" data-wishlist-remove="${escapeHTML(id)}" aria-label="Remove ${escapeHTML(product.name)} from wishlist"><i class="fa-solid fa-heart"></i></button>
        </div>
        <div class="shop-product-info wishlist-card-body">
          <span class="shop-product-type wishlist-product-type">${escapeHTML(product.subcategory || product.category || "MIZUMI collection")}</span>
          <h3><a class="shop-product-title-link" href="${productUrl}">${escapeHTML(product.name)}</a></h3>
          <p class="shop-product-description">${escapeHTML(product.description || "")}</p>
          <div class="shop-product-meta">
            <span><i class="fa-solid fa-ruler-combined"></i> ${escapeHTML(product.size || "—")}</span>
            <span><i class="fa-solid fa-seedling"></i> ${escapeHTML(product.care || "—")}</span>
          </div>
          <div class="shop-product-bottom wishlist-card-bottom">
            <div class="shop-product-price">
              <div class="product-price-line">
                <strong class="product-current-price wishlist-price-value">${hasPrice ? money(sellingPrice) : "Price on request"}</strong>
                ${hasDiscount ? `
                  <span class="product-old-price">${money(mrp)}</span>
                  <span class="product-discount-badge">-${Math.round(((mrp - sellingPrice) / mrp) * 100)}%</span>
                ` : ""}
              </div>
              <small class="${inStock ? "is-available" : "is-unavailable"}">${inStock ? "Available to enquire" : "Currently unavailable"}</small>
            </div>
            <a class="shop-view-details wishlist-details" href="${productUrl}">Details <i class="fa-solid fa-arrow-right"></i></a>
            <button type="button" class="shop-add-btn wishlist-add" data-wishlist-add="${escapeHTML(id)}" ${inStock ? "" : "disabled"}>${inStock ? '<i class="fa-solid fa-bag-shopping"></i> Add' : "Sold out"}</button>
          </div>
        </div>
      </article>`;
  }

  async function loadWishlist() {
    const grid = document.getElementById("wishlistGrid");
    const ids = readList(WISHLIST_KEY).map(String);
    updateWishlistCount();
    if (!ids.length) { renderEmpty(); return; }

    document.getElementById("wishlistEmpty").hidden = true;
    grid.setAttribute("aria-busy", "true");
    grid.innerHTML = '<p class="wishlist-status">Loading your saved products…</p>';

    const results = await Promise.all(ids.map(async id => {
      try {
        const response = await fetch(`${API}/products/${encodeURIComponent(id)}`);
        const data = await response.json();
        if (!response.ok || !data.success || !data.product) return null;
        return data.product;
      } catch (error) {
        console.error("Wishlist product load failed:", id, error);
        return null;
      }
    }));

    const products = results.filter(Boolean);
    const validIds = products.map(product => String(product._id || product.id));
    if (validIds.length !== ids.length) {
      localStorage.setItem(WISHLIST_KEY, JSON.stringify(validIds));
      updateWishlistCount();
    }
    if (!products.length) { renderEmpty(); return; }

    grid.innerHTML = products.map(card).join("");
    grid.setAttribute("aria-busy", "false");
  }

  function addToCart(id) {
    const productCard = document.querySelector(`.wishlist-card[data-product-id="${CSS.escape(id)}"]`);
    if (!productCard) return;
    const saved = readList(CART_KEY);
    const existing = saved.find(item => String(item.productId) === id);
    if (existing) existing.quantity = Number(existing.quantity || 0) + 1;
    else {
      const product = productCard;
      const title = product.querySelector("h3")?.textContent || "";
      const priceText = product.querySelector(".wishlist-price-value")?.textContent || "";
      const price = Number(priceText.replace(/[^\d.]/g, "")) || 0;
      const image = product.querySelector("img")?.src || "";
      saved.push({ productId: id, name: title, price, image, quantity: 1 });
    }
    localStorage.setItem(CART_KEY, JSON.stringify(saved));
    updateCartCount();
    feedback("Added to your shopping bag.");
  }

  document.addEventListener("click", event => {
    const remove = event.target.closest("[data-wishlist-remove]");
    if (remove) {
      const id = remove.dataset.wishlistRemove;
      localStorage.setItem(WISHLIST_KEY, JSON.stringify(readList(WISHLIST_KEY).filter(item => String(item) !== id)));
      loadWishlist();
      window.mizumiCustomerCollection?.sync({ merge: false });
      feedback("Removed from your wishlist.");
      return;
    }
    const add = event.target.closest("[data-wishlist-add]");
    if (add) addToCart(add.dataset.wishlistAdd);
  });

  document.addEventListener("DOMContentLoaded", () => {
    const toggle = document.getElementById("wishlistMobileToggle");
    const links = document.getElementById("wishlistNavLinks");
    toggle?.addEventListener("click", () => {
      const open = links.classList.toggle("show");
      toggle.setAttribute("aria-expanded", String(open));
      toggle.innerHTML = open ? '<i class="fa-solid fa-xmark"></i>' : '<i class="fa-solid fa-bars"></i>';
    });
    document.getElementById("wishlistYear").textContent = new Date().getFullYear();
    updateCartCount();
    loadWishlist();
  });

  window.addEventListener("mizumi:customer-collection-synced", () => loadWishlist());

  window.addEventListener("storage", event => {
    if (event.key === WISHLIST_KEY) { updateWishlistCount(); loadWishlist(); }
    if (event.key === CART_KEY) updateCartCount();
  });
})();
