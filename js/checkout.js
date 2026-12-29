(() => {
  "use strict";

  /* =========================================
     CONFIGURATION
  ========================================= */

  const API_URL = ((window.MIZUMI_API_BASE_URL || document.querySelector('meta[name="mizumi-api-base-url"]')?.content?.trim() || (["localhost", "127.0.0.1", "::1"].includes(window.location.hostname) ? `${window.location.protocol}//${window.location.hostname}:5000/api/v1` : `${window.location.origin}/api/v1`)).replace(/\/+$/, ""));
  const CART_KEY = "mizumi_cart";
  const POLICY_VERSION = "2026-11-18";

  /* =========================================
     ELEMENTS
  ========================================= */

  const elements = {
    layout: document.getElementById("checkoutLayout"),
    empty: document.getElementById("checkoutEmpty"),
    alert: document.getElementById("checkoutAlert"),

    items: document.getElementById("checkoutItems"),
    itemCount: document.getElementById("summaryItemCount"),
    subtotal: document.getElementById("checkoutSubtotal"),
    total: document.getElementById("checkoutTotal"),
    shipping: document.getElementById("checkoutShipping"),
    shippingMethod: document.getElementById("checkoutShippingMethod"),

    placeOrder: document.getElementById("placeOrderBtn"),
    placeOrderText: document.getElementById("placeOrderText"),
    placeOrderIcon: document.getElementById("placeOrderIcon"),
    policyAcceptance: document.getElementById("policyAcceptance"),

    confirmation: document.getElementById("orderConfirmation"),
    confirmationNumber: document.getElementById("confirmationOrderNumber"),
    confirmationTotal: document.getElementById("confirmationTotal"),
    confirmationMessage: document.getElementById("confirmationMessage"),

    mobileToggle: document.getElementById("checkoutMobileToggle"),
    navLinks: document.getElementById("checkoutNavLinks"),

    currentYear: document.getElementById("checkoutCurrentYear"),
    // Keep all your existing elements here

    savedAddressSection: document.getElementById("savedAddressSection"),
    savedAddressSelect: document.getElementById("savedAddressSelect"),

    addressSaveModal: document.getElementById("addressSaveModal"),
    newAddressLabel: document.getElementById("newAddressLabel"),
    addressSaveError: document.getElementById("addressSaveError"),
    saveAddressYes: document.getElementById("saveAddressYes"),
    saveAddressNo: document.getElementById("saveAddressNo")

  };

  /* =========================================
     STATE
  ========================================= */

  let cart = [];
  let submitting = false;

  let isCustomerLoggedIn = false;
  let savedAddresses = [];
  let addressPromptHandled = false;
  let savingAddress = false;
  let shippingQuote = null;
  let shippingQuoteRequest = 0;

  /* =========================================
     HELPERS
  ========================================= */

  function formatPrice(value) {
    return new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency: "INR",
      minimumFractionDigits: 2
    }).format(Number(value) || 0);
  }

  function readCart() {
    try {
      const storedCart = JSON.parse(
        localStorage.getItem(CART_KEY) || "[]"
      );

      if (!Array.isArray(storedCart)) {
        return [];
      }

      return storedCart.filter(item =>
        item &&
        typeof item === "object" &&
        item.productId &&
        Number.isInteger(Number(item.quantity)) &&
        Number(item.quantity) > 0
      );

    } catch (error) {
      console.error("Unable to read shopping cart:", error);
      return [];
    }
  }

  function showAlert(message) {
    elements.alert.textContent = message;
    elements.alert.hidden = false;

    elements.alert.scrollIntoView({
      behavior: "smooth",
      block: "center"
    });
  }

  function hideAlert() {
    elements.alert.textContent = "";
    elements.alert.hidden = true;
  }

  /* =========================================
     SAVED CUSTOMER ADDRESSES
  ========================================= */

  async function loadSavedAddresses() {
    try {
      const response = await fetch(`${API_URL}/customer-addresses`, {
        method: "GET",
        credentials: "include",
        headers: { Accept: "application/json" }
      });

      // A guest is allowed to checkout without saved addresses.
      if (response.status === 401 || response.status === 403) {
        isCustomerLoggedIn = false;
        return;
      }

      const result = await response.json();

      if (!response.ok || result.success !== true) {
        throw new Error(result.message || "Unable to load saved addresses.");
      }

      isCustomerLoggedIn = true;
      savedAddresses = Array.isArray(result.addresses)
        ? result.addresses
        : [];

      renderSavedAddresses();

    } catch (error) {
      console.error("Saved address loading error:", error);
    }
  }

  function renderSavedAddresses() {
    const section = elements.savedAddressSection;
    const select = elements.savedAddressSelect;

    select.replaceChildren();

    const blankOption = document.createElement("option");
    blankOption.value = "";
    blankOption.textContent = "Enter a different address";
    select.appendChild(blankOption);

    if (!savedAddresses.length) {
      section.hidden = true;
      return;
    }

    section.hidden = false;

    // Put the primary address first.
    const orderedAddresses = [...savedAddresses].sort(
      (a, b) => Number(Boolean(b.isDefault)) - Number(Boolean(a.isDefault))
    );

    orderedAddresses.forEach(address => {
      const option = document.createElement("option");
      option.value = address._id;

      const label = address.label || "Address";
      const primary = address.isDefault ? " (Primary)" : "";

      option.textContent =
        `${label}${primary} — ${address.addressLine1}, ${address.city}`;

      select.appendChild(option);
    });

    const primaryAddress =
      orderedAddresses.find(address => address.isDefault) ||
      orderedAddresses[0];

    select.value = primaryAddress._id;
    fillAddressFields(primaryAddress);
  }

  function fillAddressFields(address) {
    document.getElementById("addressLine1").value =
      address.addressLine1 || "";

    document.getElementById("addressLine2").value =
      address.addressLine2 || "";

    document.getElementById("city").value = address.city || "";
    document.getElementById("state").value = address.state || "";
    document.getElementById("postalCode").value =
      address.postalCode || "";

    document.getElementById("country").value =
      address.country || "India";
  }

  function getCurrentAddressPayload() {
    return {
      label: elements.newAddressLabel.value,
      addressLine1: getField("addressLine1"),
      addressLine2: getField("addressLine2"),
      city: getField("city"),
      state: getField("state"),
      postalCode: getField("postalCode"),
      country: getField("country") || "India",
      isDefault: true
    };
  }

  function showAddressSaveModal() {
    elements.addressSaveError.hidden = true;
    elements.addressSaveError.textContent = "";
    elements.addressSaveModal.hidden = false;
  }

  function hideAddressSaveModal() {
    elements.addressSaveModal.hidden = true;
  }

  async function saveAddressAndContinue() {
    if (savingAddress || submitting) return;

    savingAddress = true;
    elements.saveAddressYes.disabled = true;
    elements.saveAddressNo.disabled = true;
    elements.saveAddressYes.textContent = "Saving...";

    try {
      const response = await fetch(`${API_URL}/customer-addresses`, {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json"
        },
        body: JSON.stringify(getCurrentAddressPayload())
      });

      const result = await response.json();

      if (!response.ok || result.success !== true) {
        throw new Error(result.message || "Unable to save this address.");
      }

      savedAddresses = Array.isArray(result.addresses)
        ? result.addresses
        : [];

      addressPromptHandled = true;
      renderSavedAddresses();
      hideAddressSaveModal();

      await placeOrder();

    } catch (error) {
      console.error("Save address error:", error);
      elements.addressSaveError.textContent =
        error.message || "Unable to save this address. You can still continue without saving.";
      elements.addressSaveError.hidden = false;

    } finally {
      savingAddress = false;
      elements.saveAddressYes.disabled = false;
      elements.saveAddressNo.disabled = false;
      elements.saveAddressYes.textContent = "Yes, save address";
    }
  }

  function continueWithoutSavingAddress() {
    if (savingAddress || submitting) return;

    addressPromptHandled = true;
    hideAddressSaveModal();
    placeOrder();
  }

  function setLoading(isLoading) {
    submitting = isLoading;
    elements.placeOrder.disabled = isLoading;

    elements.placeOrderText.textContent = isLoading
      ? "Opening Secure Checkout..."
      : "Pay Securely with Razorpay";

    elements.placeOrderIcon.className = isLoading
      ? "fa-solid fa-spinner fa-spin"
      : "fa-solid fa-arrow-right";
  }

  function getCartSubtotal() {
    return cart.reduce((total, item) => {
      return total +
        (Number(item.price) || 0) * Number(item.quantity);
    }, 0);
  }

  function getTotalQuantity() {
    return cart.reduce((total, item) => {
      return total + Number(item.quantity);
    }, 0);
  }

  /* =========================================
     RENDER CART SUMMARY
  ========================================= */

  function renderCart() {
    elements.items.replaceChildren();

    if (!cart.length) {
      elements.layout.hidden = true;
      elements.empty.hidden = false;
      return;
    }

    elements.layout.hidden = false;
    elements.empty.hidden = true;

    cart.forEach(item => {
      const itemElement = document.createElement("div");
      itemElement.className = "checkout-item";

      const imageWrapper = document.createElement("div");
      imageWrapper.className = "checkout-item-image";

      if (item.image) {
        const image = document.createElement("img");
        image.src = item.image;
        image.alt = item.name || "Aquarium product";
        image.loading = "lazy";

        image.onerror = () => {
          imageWrapper.replaceChildren();

          const placeholder = document.createElement("div");
          placeholder.className = "checkout-item-placeholder";

          const icon = document.createElement("i");
          icon.className = "fa-solid fa-fish";

          placeholder.appendChild(icon);
          imageWrapper.appendChild(placeholder);
        };

        imageWrapper.appendChild(image);
      } else {
        const placeholder = document.createElement("div");
        placeholder.className = "checkout-item-placeholder";

        const icon = document.createElement("i");
        icon.className = "fa-solid fa-fish";

        placeholder.appendChild(icon);
        imageWrapper.appendChild(placeholder);
      }

      const info = document.createElement("div");
      info.className = "checkout-item-info";

      const name = document.createElement("h3");
      name.textContent = item.name || "Aquarium Product";

      const quantity = document.createElement("p");
      quantity.textContent = `Quantity: ${item.quantity}`;

      info.append(name, quantity);

      const price = document.createElement("div");
      price.className = "checkout-item-price";
      price.textContent = formatPrice(
        (Number(item.price) || 0) * Number(item.quantity)
      );

      itemElement.append(imageWrapper, info, price);
      elements.items.appendChild(itemElement);
    });

    const subtotal = getCartSubtotal();

    elements.itemCount.textContent =
      `${getTotalQuantity()} item${getTotalQuantity() === 1 ? "" : "s"}`;

    elements.subtotal.textContent = formatPrice(subtotal);
    elements.total.textContent = formatPrice(shippingQuote?.total ?? subtotal);
    if (!shippingQuote && elements.shipping) elements.shipping.textContent = "Enter PIN code";
  }

  /* =========================================
     FORM VALIDATION
  ========================================= */

  function getField(id) {
    return document.getElementById(id).value.trim();
  }

  function validateCheckout() {
    const requiredFields = [
      "customerName",
      "customerPhone",
      "addressLine1",
      "city",
      "state",
      "postalCode"
    ];

    for (const id of requiredFields) {
      const field = document.getElementById(id);

      if (!field.value.trim()) {
        field.focus();
        showAlert("Please complete all required fields.");
        return false;
      }
    }

    const phone = getField("customerPhone").replace(/[\s+-]/g, "");

    if (!/^\d{10,15}$/.test(phone)) {
      document.getElementById("customerPhone").focus();
      showAlert("Please enter a valid phone number.");
      return false;
    }

    const email = getField("customerEmail");

    if (email) {
      const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

      if (!emailPattern.test(email)) {
        document.getElementById("customerEmail").focus();
        showAlert("Please enter a valid email address.");
        return false;
      }
    }

    const postalCode = getField("postalCode");

    if (!/^[a-zA-Z0-9\s-]{3,12}$/.test(postalCode)) {
      document.getElementById("postalCode").focus();
      showAlert("Please enter a valid PIN code.");
      return false;
    }
    const policyBox = elements.policyAcceptance;

    if (!policyBox.checked) {
      policyBox.focus();
    
      const policyContainer = policyBox.closest(".checkout-policy");
      policyContainer.classList.add("is-invalid");
    
      showAlert(
        "Please accept the Terms & Conditions, Privacy Policy, and Return & Refund Policy before placing your order."
      );
    
      return false;
    }

    policyBox.closest(".checkout-policy").classList.remove("is-invalid");
    return true;
  }

  /* =========================================
     BUILD ORDER REQUEST
  ========================================= */

  function buildOrderPayload() {
    return {
      customer: {
        name: getField("customerName"),
        phone: getField("customerPhone"),
        email: getField("customerEmail")
      },

      shippingAddress: {
        addressLine1: getField("addressLine1"),
        addressLine2: getField("addressLine2"),
        city: getField("city"),
        state: getField("state"),
        postalCode: getField("postalCode"),
        country: getField("country") || "India"
      },

      items: cart.map(item => ({
        productId: item.productId,
        quantity: Number(item.quantity)
      })),

      shippingQuoteTotal: shippingQuote?.total,

      paymentMethod: "razorpay",

      customerNote: getField("customerNote"),
      policyAcceptance: {
        accepted: elements.policyAcceptance.checked,
        version: POLICY_VERSION
      }
    };
  }

  /* =========================================
     PLACE ORDER
  ========================================= */


  async function placeOrder() {
    if (submitting || !validateCheckout()) return;
    if (!shippingQuote) {
      await loadShippingQuote();
      if (!shippingQuote) {
        showAlert("Check delivery availability for your PIN before placing the order.");
        return;
      }
    }
    if (typeof window.Razorpay !== "function") {
      showAlert("Secure checkout could not load. Please refresh the page and try again.");
      return;
    }
    hideAlert();
    setLoading(true);
    try {
      const response = await fetch(`${API_URL}/orders`, {
        method: "POST", credentials: "include",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify(buildOrderPayload())
      });
      const result = await response.json();
      if (response.status === 409 && result.code === "SHIPPING_QUOTE_CHANGED" && result.shippingQuote) {
        shippingQuote = result.shippingQuote;
        elements.subtotal.textContent = formatPrice(shippingQuote.subtotal);
        elements.shipping.textContent = formatPrice(shippingQuote.shippingFee);
        elements.total.textContent = formatPrice(shippingQuote.total);
        if (elements.shippingMethod) elements.shippingMethod.textContent =
          [shippingQuote.deliveryLabel, shippingQuote.deliveryWindow].filter(Boolean).join(" — ");
        throw new Error("Shipping was recalculated. Review the updated delivery charge and place the order again.");
      }
      if (!response.ok || result.success !== true || !result.payment?.providerOrderId) {
        throw new Error(result.message || "Unable to start secure payment.");
      }
      const order = result.order, payment = result.payment;
      const checkout = new window.Razorpay({
        key: payment.keyId, amount: payment.amount, currency: payment.currency,
        name: "MIZUMI Aquatics", description: `Order ${order.orderNumber}`,
        image: new URL("backend/img/logo/mizumi_mark_white.png", window.location.href).href,
        order_id: payment.providerOrderId,
        prefill: {
          name: order.customer?.name || getField("customerName"),
          email: order.customer?.email || getField("customerEmail"),
          contact: order.customer?.phone || getField("customerPhone")
        },
        notes: { mizumi_order_number: order.orderNumber },
        theme: { color: "#173d35" },
        handler: async function (checkoutResponse) {
          try {
            const verifyResponse = await fetch(`${API_URL}/payments/razorpay/verify`, {
              method: "POST", credentials: "include",
              headers: { "Content-Type": "application/json", Accept: "application/json" },
              body: JSON.stringify({
                razorpay_order_id: checkoutResponse.razorpay_order_id,
                razorpay_payment_id: checkoutResponse.razorpay_payment_id,
                razorpay_signature: checkoutResponse.razorpay_signature
              })
            });
            const verification = await verifyResponse.json();
            if (!verifyResponse.ok || verification.success !== true || verification.paymentStatus !== "paid") {
              throw new Error(verification.message || "Payment is not verified yet. Do not pay again; contact MIZUMI support with your order number.");
            }
            localStorage.removeItem(CART_KEY);
            cart = [];
            showConfirmation(verification.order || order);
          } catch (verificationError) {
            console.error("Razorpay verification error:", verificationError);
            showAlert(verificationError.message || "Payment verification is pending. Do not pay again; contact MIZUMI support.");
          } finally { setLoading(false); }
        },
        modal: {
          ondismiss: function () {
            setLoading(false);
            showAlert("Payment was not completed. Your order remains pending; you can retry or contact MIZUMI support.");
          },
          confirm_close: true
        }
      });
      checkout.on("payment.failed", function (event) {
        console.error("Razorpay payment failed:", event?.error);
        setLoading(false);
        showAlert("Payment could not be completed. Please try again using Razorpay.");
      });
      checkout.open();
    } catch (error) {
      console.error("Checkout error:", error);
      showAlert(error.message || "Unable to start checkout. Please try again.");
      setLoading(false);
    }
  }

  /* SERVER-SIDE SHIPPING ESTIMATE */
  async function loadShippingQuote() {
    const pin = getField("postalCode").replace(/\D/g, "");
    const requestId = ++shippingQuoteRequest;
    shippingQuote = null;
    if (elements.shipping) elements.shipping.textContent = "Calculating...";
    elements.total.textContent = formatPrice(getCartSubtotal());

    if (!/^[1-9]\d{5}$/.test(pin) || !cart.length) {
      if (elements.shipping) elements.shipping.textContent = "Enter 6-digit PIN";
      if (elements.shippingMethod) elements.shippingMethod.textContent = "Enter your PIN to see the available delivery method.";
      return;
    }

    try {
      const response = await fetch(`${API_URL}/shipping/estimate`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({
          postalCode: pin,
          items: cart.map(item => ({ productId: item.productId, quantity: Number(item.quantity) }))
        })
      });
      const result = await response.json();
      if (requestId !== shippingQuoteRequest) return;
      if (!response.ok || result.success !== true) throw new Error(result.message || "Unable to estimate shipping.");
      shippingQuote = result;
      elements.subtotal.textContent = formatPrice(result.subtotal);
      elements.shipping.textContent = formatPrice(result.shippingFee);
      elements.total.textContent = formatPrice(result.total);
      if (elements.shippingMethod) {
        const packageRoutes = (result.packages || []).map(item => {
          const group = item.packageType === "live_aquatic" ? "Live fish" : "Dry equipment";
          return group + ": " + (item.deliveryLabel || item.serviceName || "Delivery");
        });
        const routeText = packageRoutes.length > 1 ? " · " + packageRoutes.join(" · ") : "";
        elements.shippingMethod.textContent = [result.deliveryLabel, result.deliveryWindow].filter(Boolean).join(" — ") + routeText;
      }
    } catch (error) {
      if (requestId !== shippingQuoteRequest) return;
      shippingQuote = null;
      if (elements.shipping) elements.shipping.textContent = "Unavailable";
      if (elements.shippingMethod) elements.shippingMethod.textContent = error.message || "Live-fish delivery could not be confirmed for this PIN.";
      elements.total.textContent = formatPrice(getCartSubtotal());
      showAlert(error.message || "Shipping estimate unavailable. Check the PIN and try again.");
    }
  }

  function showConfirmation(order) {
    elements.layout.hidden = true;
    elements.empty.hidden = true;
    elements.alert.hidden = true;
    elements.confirmation.hidden = false;

    elements.confirmationNumber.textContent = order.orderNumber;

    elements.confirmationTotal.textContent =
      formatPrice(order.total);

    const packageDeliveryLabels = [...new Set((order.shippingPackages || [])
      .map(item => item.deliveryLabel || item.serviceName || item.carrierName)
      .filter(Boolean))];
    const deliverySummary = packageDeliveryLabels.length
      ? " Planned delivery: " + packageDeliveryLabels.join(" · ") + "."
      : order.shippingDeliveryLabel ? " Planned delivery: " + order.shippingDeliveryLabel + "." : "";

    elements.confirmationMessage.textContent =
      "Your payment has been verified by MIZUMI. Your prepaid order is received and will be reviewed for processing." +
      deliverySummary + " Thank you for shopping with MIZUMI Aquatics.";

    document.querySelector(".checkout-hero").hidden = true;

    window.scrollTo({
      top: 0,
      behavior: "smooth"
    });
  }

  /* =========================================
     MOBILE NAVIGATION
  ========================================= */

  function setupMobileNavigation() {
    if (!elements.mobileToggle || !elements.navLinks) return;

    elements.mobileToggle.addEventListener("click", () => {
      const isOpen = elements.navLinks.classList.toggle("is-open");

      elements.mobileToggle.setAttribute(
        "aria-expanded",
        String(isOpen)
      );

      elements.mobileToggle.innerHTML = isOpen
        ? '<i class="fa-solid fa-xmark"></i>'
        : '<i class="fa-solid fa-bars"></i>';
    });

    elements.navLinks.querySelectorAll("a").forEach(link => {
      link.addEventListener("click", () => {
        elements.navLinks.classList.remove("is-open");

        elements.mobileToggle.setAttribute(
          "aria-expanded",
          "false"
        );

        elements.mobileToggle.innerHTML =
          '<i class="fa-solid fa-bars"></i>';
      });
    });
  }

  /* =========================================
     INITIALIZATION
  ========================================= */

  function initialize() {
    cart = readCart();

    window.mizumiAnalytics?.trackBeginCheckout(cart);

    renderCart();
    setupMobileNavigation();
    elements.policyAcceptance.addEventListener("change", () => {
    if (elements.policyAcceptance.checked) {
      elements.policyAcceptance
        .closest(".checkout-policy")
        .classList.remove("is-invalid");
    }
    });

    if (elements.currentYear) {
      elements.currentYear.textContent =
        new Date().getFullYear();
    }

    elements.savedAddressSelect.addEventListener("change", () => {
      const selectedAddress = savedAddresses.find(
        address => address._id === elements.savedAddressSelect.value
      );

      if (selectedAddress) {
        fillAddressFields(selectedAddress);
      }
    });

    elements.saveAddressYes.addEventListener(
      "click",
      saveAddressAndContinue
    );

    elements.saveAddressNo.addEventListener(
      "click",
      continueWithoutSavingAddress
    );

    elements.placeOrder.addEventListener("click", placeOrder);
    const postalCodeField = document.getElementById("postalCode");
    postalCodeField.addEventListener("change", loadShippingQuote);
    postalCodeField.addEventListener("blur", loadShippingQuote);
  }

  initialize();
  loadSavedAddresses();
  const initialPinField = document.getElementById("postalCode");
  if (initialPinField.value.trim()) loadShippingQuote();
})();