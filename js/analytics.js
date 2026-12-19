/* MIZUMI AQUATICS — GA4 ecommerce event helper
   Events are pushed to GTM's dataLayer. Configure matching GA4 Event
   tags in GTM to forward these events to the GA4 property.
*/
(function () {
  "use strict";

  window.dataLayer = window.dataLayer || [];

  function push(eventName, params = {}) {
    if (!eventName || typeof eventName !== "string") return;

    // Clear previous ecommerce payload before sending the next event.
    window.dataLayer.push({ ecommerce: null });
    window.dataLayer.push({
      event: eventName,
      ...params
    });
  }

  function toItem(product, quantity = 1) {
    if (!product) return null;

    const itemId = product.sku || product.id || product._id ||
      product.productId || product.product || "";

    const itemName = product.name || product.item_name || "";
    const price = Number(product.price);

    if (!itemId && !itemName) return null;

    return {
      item_id: String(itemId || itemName),
      item_name: String(itemName || itemId),
      item_category: product.category || product.subcategory || undefined,
      price: Number.isFinite(price) ? price : 0,
      quantity: Math.max(1, Number(quantity) || 1)
    };
  }

  function trackProductView(product) {
    const item = toItem(product);
    if (!item) return;
    push("view_item", {
      currency: "INR",
      value: item.price,
      ecommerce: { currency: "INR", value: item.price, items: [item] }
    });
  }

  function trackAddToCart(product, quantity = 1) {
    const item = toItem(product, quantity);
    if (!item) return;
    push("add_to_cart", {
      currency: "INR",
      value: item.price * item.quantity,
      ecommerce: {
        currency: "INR",
        value: item.price * item.quantity,
        items: [item]
      }
    });
  }

  function trackAddToWishlist(product) {
    const item = toItem(product);
    if (!item) return;
    push("add_to_wishlist", {
      currency: "INR",
      value: item.price,
      ecommerce: { currency: "INR", value: item.price, items: [item] }
    });
  }

  function trackBeginCheckout(cart) {
    if (!Array.isArray(cart) || !cart.length) return;

    const items = cart.map(item => toItem(item, item.quantity)).filter(Boolean);
    if (!items.length) return;

    const value = items.reduce((sum, item) => sum + item.price * item.quantity, 0);
    const signature = items.map(item => item.item_id + ":" + item.quantity).join("|");
    const key = "mizumi_begin_checkout_" + signature;

    try {
      if (sessionStorage.getItem(key)) return;
      sessionStorage.setItem(key, "1");
    } catch (_) {}

    push("begin_checkout", {
      currency: "INR",
      value,
      ecommerce: { currency: "INR", value, items }
    });
  }

  function trackPurchase(order) {
    if (!order || !order.orderNumber || !Array.isArray(order.items)) return;

    const transactionId = String(order.orderNumber);
    const key = "mizumi_purchase_" + transactionId;

    try {
      if (localStorage.getItem(key)) return;
      localStorage.setItem(key, "1");
    } catch (_) {}

    const items = order.items.map(item => toItem({
      id: item.product,
      sku: item.sku,
      name: item.name,
      price: item.price
    }, item.quantity)).filter(Boolean);

    if (!items.length) return;

    const value = Number(order.total) || 0;
    push("purchase", {
      currency: "INR",
      transaction_id: transactionId,
      value,
      shipping: Number(order.shippingFee) || 0,
      ecommerce: {
        currency: "INR",
        transaction_id: transactionId,
        value,
        shipping: Number(order.shippingFee) || 0,
        items
      }
    });
  }

  function trackContactClick(method, linkUrl) {
    push("contact_click", {
      contact_method: String(method || "unknown"),
      link_url: String(linkUrl || "")
    });
  }

  window.mizumiAnalytics = {
    trackProductView,
    trackAddToCart,
    trackAddToWishlist,
    trackBeginCheckout,
    trackPurchase,
    trackContactClick
  };
})();
