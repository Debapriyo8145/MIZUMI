/* MIZUMI AQUATICS — CART PAGE
   Reads and writes the exact mizumi_cart format used by shop.js.
   Frontend demonstration only: connect checkout to a trusted backend before accepting orders/payments.
*/
(() => {
  'use strict';
  const STORAGE_KEY = 'mizumi_cart';
  const CURRENCY = 'INR';
  const LOCALE = 'en-IN';
  const money = value => new Intl.NumberFormat(LOCALE, { style: 'currency', currency: CURRENCY, maximumFractionDigits: 0 }).format(Number(value) || 0);
  const escapeHTML = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#039;' }[char]));

  const els = {
    navCount: document.getElementById('cartNavCount'),
    countLabel: document.getElementById('cartItemCountLabel'),
    list: document.getElementById('cartItemsList'),
    subtotal: document.getElementById('cartSubtotal'),
    total: document.getElementById('cartEstimatedTotal'),
    checkout: document.getElementById('cartCheckoutBtn'),
    clear: document.getElementById('cartClearBtn'),
    layout: document.getElementById('cartLayout'),
    empty: document.getElementById('cartEmptyState'),
    liveNote: document.getElementById('cartLiveNote'),
    feedback: document.getElementById('cartFeedback'),
    minimum: document.getElementById('cartMinimumPurchase'),
    minimumTitle: document.getElementById('cartMinimumPurchaseTitle'),
    minimumMessage: document.getElementById('cartMinimumPurchaseMessage'),
    minimumRemaining: document.getElementById('cartMinimumPurchaseRemaining'),
    minimumProgress: document.getElementById('cartMinimumProgress'),
    minimumProgressFill: document.getElementById('cartMinimumProgressFill')
  };

  let cart = readCart();
  let feedbackTimer;
  const API_BASE_URL = ((window.MIZUMI_API_BASE_URL || document.querySelector('meta[name="mizumi-api-base-url"]')?.content?.trim() || (["localhost", "127.0.0.1", "::1"].includes(window.location.hostname) ? `${window.location.protocol}//${window.location.hostname}:5000/api/v1` : `${window.location.origin}/api/v1`)).replace(/\/+$/, ""));
  const stockByProduct = new Map();
  let minimumPurchaseAmount = null;
  let minimumPurchaseLoaded = false;
  let minimumPurchaseFailed = false;
  const moneyPrecise = value => new Intl.NumberFormat(LOCALE, { style: 'currency', currency: CURRENCY, minimumFractionDigits: 0, maximumFractionDigits: 2 }).format(Number(value) || 0);

  function readCart() {
    try {
      const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
      if (!Array.isArray(parsed)) return [];
      return parsed.map(item => ({
        productId: String(item.productId || item.id || ''),
        sku: String(item.sku || ''),
        name: String(item.name || 'Aquarium product'),
        price: Math.max(0, Number(item.price) || 0),
        image: String(item.image || ''),
        quantity: Math.max(1, Math.floor(Number(item.quantity) || 1)),
        category: String(item.category || 'aquarium essentials')
      })).filter(item => item.productId);
    } catch (error) {
      console.warn('MIZUMI cart data could not be read:', error);
      return [];
    }
  }

  function saveCart() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(cart));
    window.dispatchEvent(new CustomEvent('mizumi:cart-updated', { detail: { cart } }));
  }

  function showFeedback(message) {
    els.feedback.textContent = message;
    els.feedback.classList.add('is-visible');
    clearTimeout(feedbackTimer);
    feedbackTimer = setTimeout(() => els.feedback.classList.remove('is-visible'), 2400);
  }

  function itemCount() { return cart.reduce((sum, item) => sum + item.quantity, 0); }
  function subtotal() { return cart.reduce((sum, item) => sum + item.price * item.quantity, 0); }

  function updateMinimumPurchaseUI(amount) {
    if (!minimumPurchaseLoaded) {
      if (els.minimum) {
        els.minimum.hidden = false;
        els.minimum.classList.remove('is-satisfied');
        els.minimumTitle.textContent = minimumPurchaseFailed
          ? 'Checkout temporarily unavailable'
          : 'Checking minimum purchase requirement';
        els.minimumMessage.textContent = minimumPurchaseFailed
          ? 'We could not verify the store minimum order amount. Please refresh the page before continuing.'
          : 'Please wait while we verify the store minimum order amount.';
        els.minimumRemaining.textContent = minimumPurchaseFailed
          ? 'Your bag is safe. Checkout stays disabled until this setting can be verified.'
          : 'This usually takes a moment.';
        els.minimumProgressFill.style.width = '0%';
        els.minimumProgress.setAttribute('aria-valuenow', '0');
      }
      return false;
    }

    if (!Number.isFinite(minimumPurchaseAmount) || minimumPurchaseAmount <= 0) {
      if (els.minimum) els.minimum.hidden = true;
      return true;
    }

    if (!els.minimum || !els.checkout) return false;
    els.minimum.hidden = false;
    const remaining = Math.max(0, minimumPurchaseAmount - amount);
    const satisfied = remaining <= 0;
    const progress = Math.min(100, Math.max(0, amount / minimumPurchaseAmount * 100));
    els.minimum.classList.toggle('is-satisfied', satisfied);
    els.minimumTitle.textContent = satisfied ? 'Minimum purchase reached' : 'Minimum purchase requirement';
    els.minimumMessage.textContent = satisfied
      ? `Your product subtotal meets the ${moneyPrecise(minimumPurchaseAmount)} minimum.`
      : `Add ${moneyPrecise(remaining)} in products to reach the ${moneyPrecise(minimumPurchaseAmount)} store minimum.`;
    els.minimumRemaining.textContent = satisfied
      ? 'You can review the delivery estimate at checkout.'
      : 'Only the product subtotal counts toward the minimum; delivery and applicable taxes are shown separately.';
    els.minimumProgressFill.style.width = `${progress}%`;
    els.minimumProgress.setAttribute('aria-valuenow', String(Math.round(progress)));
    return satisfied;
  }

  function render() {
    const count = itemCount();
    const amount = subtotal();
    els.navCount.textContent = count;
    els.countLabel.textContent = `(${count} ${count === 1 ? 'item' : 'items'})`;
    if (els.subtotal) els.subtotal.textContent = money(amount);
    // Shipping and taxes are intentionally not estimated until business rules are configured.
    els.total.textContent = money(amount);
    const minimumSatisfied = updateMinimumPurchaseUI(amount);
    els.checkout.disabled = cart.length === 0 || !minimumPurchaseLoaded || !minimumSatisfied;
    if (!minimumPurchaseLoaded) {
      els.checkout.innerHTML = minimumPurchaseFailed
        ? 'Checkout unavailable <i class="fa-solid fa-lock"></i>'
        : 'Checking requirement <i class="fa-solid fa-spinner fa-spin"></i>';
    } else if (cart.length && Number.isFinite(minimumPurchaseAmount) && minimumPurchaseAmount > 0 && !minimumSatisfied) {
      els.checkout.innerHTML = 'Add more to continue <i class="fa-solid fa-arrow-right"></i>';
    } else {
      els.checkout.innerHTML = 'Continue to checkout <i class="fa-solid fa-arrow-right"></i>';
    }
    els.clear.disabled = cart.length === 0;
    els.clear.style.opacity = cart.length ? '1' : '.45';

    const isEmpty = cart.length === 0;
    els.layout.hidden = isEmpty;
    els.empty.hidden = !isEmpty;
    els.liveNote.hidden = isEmpty;

    if (isEmpty) {
      els.list.innerHTML = '';
      return;
    }

    els.list.innerHTML = cart.map(item => {
      const lineTotal = item.price * item.quantity;
      const image = item.image || 'https://images.unsplash.com/photo-1524704654690-b56c05c78a00?auto=format&fit=crop&w=400&q=80';
      return `
        <article class="cart-item-row" data-cart-product="${escapeHTML(item.productId)}">
          <div class="cart-product-cell">
            <div class="cart-product-image"><img src="${escapeHTML(image)}" alt="${escapeHTML(item.name)}" loading="lazy"></div>
            <div class="cart-product-copy">
              <span class="cart-product-category">${escapeHTML(item.category)}</span>
              <h3>${escapeHTML(item.name)}</h3>
              <span class="cart-product-sku">${item.sku ? `SKU: ${escapeHTML(item.sku)}` : 'MIZUMI selection'}</span>
              <button class="cart-product-remove" type="button" data-cart-remove="${escapeHTML(item.productId)}">Remove</button>
            </div>
          </div>
          <div class="cart-item-price">${money(item.price)}</div>
          <div class="cart-quantity-control" aria-label="Quantity for ${escapeHTML(item.name)}">
            <button type="button" data-cart-quantity="${escapeHTML(item.productId)}" data-cart-delta="-1" aria-label="Decrease quantity">−</button>
            <span>${item.quantity}</span>
            <button type="button" data-cart-quantity="${escapeHTML(item.productId)}" data-cart-delta="1" aria-label="Increase quantity" ${stockByProduct.has(item.productId) && item.quantity >= stockByProduct.get(item.productId) ? "disabled" : ""}>+</button>
          </div>
          <div class="cart-item-total">${money(lineTotal)}</div>
        </article>`;
    }).join('');
  }

  function resolveProductImage(image) {
    if (!image) return "";
    try {
      return new URL(String(image), new URL(API_BASE_URL).origin).href;
    } catch {
      return String(image);
    }
  }

  function refreshCartItemFromProduct(item, product) {
    let changed = false;
    const next = {
      name: product.name || item.name,
      sku: product.sku || item.sku,
      price: Number.isFinite(Number(product.price)) && Number(product.price) >= 0
        ? Number(product.price)
        : item.price,
      image: product.image ? resolveProductImage(product.image) : item.image,
      category: product.subcategory || product.category || item.category
    };

    Object.entries(next).forEach(([key, value]) => {
      const normalized = key === "price" ? Number(value) : String(value || "");
      if (item[key] !== normalized) {
        item[key] = normalized;
        changed = true;
      }
    });
    return changed;
  }

  async function updateQuantity(productId, delta) {
    const item = cart.find(entry => entry.productId === productId);
    if (!item) return;
    if (delta > 0) {
      try {
        const response = await fetch(`${API_BASE_URL}/products/${encodeURIComponent(productId)}`, { headers: { Accept: 'application/json' } });
        const data = await response.json().catch(() => ({}));
        if (!response.ok || !data.success || !data.product) { showFeedback('Could not verify stock. Please try again.'); return; }
        const detailsChanged = refreshCartItemFromProduct(item, data.product);
        const stock = Math.max(0, Number(data.product.stock) || 0);
        stockByProduct.set(productId, stock);
        if (item.quantity >= stock) {
          if (detailsChanged) saveCart();
          render();
          showFeedback(stock === 0 ? `${item.name} is out of stock.` : `Only ${stock} unit(s) of ${item.name} are available.`);
          return;
        }
      } catch (error) { console.warn('Stock check failed:', error); showFeedback('Unable to verify stock. Please try again.'); return; }
    }
    item.quantity += delta;
    if (item.quantity <= 0) cart = cart.filter(entry => entry.productId !== productId);
    saveCart(); render();
  }

  async function validateCartStockOnLoad() {
    const results = await Promise.all(cart.map(async item => {
      try {
        const response = await fetch(`${API_BASE_URL}/products/${encodeURIComponent(item.productId)}`, { headers: { Accept: 'application/json' } });
        const data = await response.json().catch(() => ({}));
        if (!response.ok || !data.success || !data.product) return null;
        return { item, product: data.product, stock: Math.max(0, Number(data.product.stock) || 0) };
      } catch (error) { console.warn('Unable to validate cart stock:', error); return null; }
    }));
    let changed = false;
    let stockAdjusted = false;
    results.filter(Boolean).forEach(({ item, product, stock }) => {
      stockByProduct.set(item.productId, stock);
      if (refreshCartItemFromProduct(item, product)) changed = true;
      if (item.quantity > stock) {
        item.quantity = stock;
        changed = true;
        stockAdjusted = true;
      }
    });
    const previousLength = cart.length;
    cart = cart.filter(item => item.quantity > 0);
    if (changed || cart.length !== previousLength) {
      saveCart();
      showFeedback(stockAdjusted || cart.length !== previousLength
        ? 'Your bag was updated to match current stock and product details.'
        : 'Product prices and details were refreshed from the current catalogue.');
    }
    render();
  }

  document.addEventListener('click', event => {
    const quantityButton = event.target.closest('[data-cart-quantity]');
    if (quantityButton) {
      updateQuantity(quantityButton.dataset.cartQuantity, Number(quantityButton.dataset.cartDelta));
      return;
    }
    const removeButton = event.target.closest('[data-cart-remove]');
    if (removeButton) {
      const item = cart.find(entry => entry.productId === removeButton.dataset.cartRemove);
      cart = cart.filter(entry => entry.productId !== removeButton.dataset.cartRemove);
      saveCart();
      render();
      showFeedback(item ? `${item.name} removed from your bag.` : 'Item removed.');
    }
  });

  els.clear.addEventListener('click', () => {
    if (!cart.length) return;
    cart = [];
    saveCart();
    render();
    showFeedback('Your shopping bag has been cleared.');
  });

  els.checkout.addEventListener('click', () => {
  if (!cart.length) return;

  window.location.href = 'checkout.html';
  });

  const mobileToggle = document.getElementById('cartMobileToggle');
  const navLinks = document.getElementById('cartNavLinks');
  if (mobileToggle && navLinks) {
    mobileToggle.addEventListener('click', () => {
      const isOpen = navLinks.classList.toggle('is-open');
      mobileToggle.setAttribute('aria-expanded', String(isOpen));
      mobileToggle.innerHTML = isOpen ? '<i class="fa-solid fa-xmark"></i>' : '<i class="fa-solid fa-bars"></i>';
    });
  }

  document.addEventListener('mizumi:minimum-purchase-loaded', event => {
    minimumPurchaseAmount = Number(event.detail?.amount);
    minimumPurchaseLoaded = true;
    minimumPurchaseFailed = false;
    render();
  });
  document.addEventListener('mizumi:minimum-purchase-error', () => {
    minimumPurchaseAmount = null;
    minimumPurchaseLoaded = false;
    minimumPurchaseFailed = true;
    render();
  });

  // Keep this page in sync if another tab updates the shared bag.
  window.addEventListener('storage', event => {
    if (event.key === STORAGE_KEY) { cart = readCart(); render(); }
  });
  window.addEventListener('mizumi:cart-updated', () => { cart = readCart(); render(); });
  const currentYear = document.getElementById('cartCurrentYear');
  if (currentYear) currentYear.textContent = new Date().getFullYear();
  render();
  validateCartStockOnLoad();
})();
