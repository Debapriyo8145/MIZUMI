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
    if (!els.minimum || !els.checkout || !Number.isFinite(minimumPurchaseAmount) || minimumPurchaseAmount <= 0) {
      if (els.minimum) els.minimum.hidden = true;
      return true;
    }
    els.minimum.hidden = false;
    const remaining = Math.max(0, minimumPurchaseAmount - amount);
    const satisfied = remaining <= 0;
    const progress = Math.min(100, Math.max(0, amount / minimumPurchaseAmount * 100));
    els.minimum.classList.toggle('is-satisfied', satisfied);
    els.minimumTitle.textContent = satisfied ? 'Minimum purchase reached' : 'Minimum purchase requirement';
    els.minimumMessage.textContent = satisfied
      ? `Your product subtotal meets the ${moneyPrecise(minimumPurchaseAmount)} minimum.`
      : `Your product subtotal must reach ${moneyPrecise(minimumPurchaseAmount)} to continue.`;
    els.minimumRemaining.textContent = satisfied
      ? 'Shipping, handling and taxes are calculated separately.'
      : `Add ${moneyPrecise(remaining)} more in products. Shipping, handling and taxes do not count toward the minimum.`;
    els.minimumProgressFill.style.width = `${progress}%`;
    els.minimumProgress.setAttribute('aria-valuenow', String(Math.round(progress)));
    return satisfied;
  }

  function render() {
    const count = itemCount();
    const amount = subtotal();
    els.navCount.textContent = count;
    els.countLabel.textContent = `(${count} ${count === 1 ? 'item' : 'items'})`;
    els.subtotal.textContent = money(amount);
    // Shipping and taxes are intentionally not estimated until business rules are configured.
    els.total.textContent = money(amount);
    const minimumSatisfied = updateMinimumPurchaseUI(amount);
    els.checkout.disabled = cart.length === 0 || (Number.isFinite(minimumPurchaseAmount) && minimumPurchaseAmount > 0 && !minimumSatisfied);
    if (cart.length && Number.isFinite(minimumPurchaseAmount) && minimumPurchaseAmount > 0 && !minimumSatisfied) {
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

  async function updateQuantity(productId, delta) {
    const item = cart.find(entry => entry.productId === productId);
    if (!item) return;
    if (delta > 0) {
      try {
        const response = await fetch(`${API_BASE_URL}/products/${encodeURIComponent(productId)}`, { headers: { Accept: 'application/json' } });
        const data = await response.json().catch(() => ({}));
        if (!response.ok || !data.success || !data.product) { showFeedback('Could not verify stock. Please try again.'); return; }
        const stock = Math.max(0, Number(data.product.stock) || 0);
        stockByProduct.set(productId, stock);
        if (item.quantity >= stock) { render(); showFeedback(stock === 0 ? `${item.name} is out of stock.` : `Only ${stock} unit(s) of ${item.name} are available.`); return; }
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
        return { item, stock: Math.max(0, Number(data.product.stock) || 0) };
      } catch (error) { console.warn('Unable to validate cart stock:', error); return null; }
    }));
    let adjusted = false;
    results.filter(Boolean).forEach(({ item, stock }) => {
      stockByProduct.set(item.productId, stock);
      if (item.quantity > stock) { item.quantity = stock; adjusted = true; }
    });
    const previousLength = cart.length;
    cart = cart.filter(item => item.quantity > 0);
    if (adjusted || cart.length !== previousLength) { saveCart(); showFeedback('Your bag was updated to match current stock availability.'); }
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
    render();
  });
  document.addEventListener('mizumi:minimum-purchase-error', () => {
    minimumPurchaseAmount = null;
    render();
  });

  // Keep this page in sync if another tab updates the shared bag.
  window.addEventListener('storage', event => {
    if (event.key === STORAGE_KEY) { cart = readCart(); render(); }
  });
  window.addEventListener('mizumi:cart-updated', () => { cart = readCart(); render(); });
  document.getElementById('cartCurrentYear').textContent = new Date().getFullYear();
  render();
  validateCartStockOnLoad();
})();
