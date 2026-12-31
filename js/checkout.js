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
    progressDetails: document.getElementById("checkoutProgressDetails"),
    progressConfirmation: document.getElementById("checkoutProgressConfirmation"),
    progressLineTwo: document.getElementById("checkoutProgressLineTwo"),
    progressHint: document.getElementById("checkoutProgressHint"),
    firstPurchase: document.getElementById("checkoutFirstPurchase"),
    firstPurchaseTitle: document.getElementById("checkoutFirstPurchaseTitle"),
    firstPurchaseText: document.getElementById("checkoutFirstPurchaseText"),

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
  let paymentInProgress = false;
  let paymentVerified = false;
  let isFirstPurchaseJourney = false;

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
     CHECKOUT PROGRESS & FIRST-PURCHASE JOURNEY
  ========================================= */

  function getCheckoutProgressState() {
    const name = getField("customerName");
    const phone = getField("customerPhone").replace(/[\s+-]/g, "");
    const email = getField("customerEmail");
    const addressLine1 = getField("addressLine1");
    const city = getField("city");
    const state = getField("state");
    const postalCode = getField("postalCode").replace(/\D/g, "");

    const contactComplete = name.length >= 2 &&
      /^\d{10,15}$/.test(phone) &&
      (!email || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email));
    const addressFieldsComplete = Boolean(addressLine1 && city && state && /^[1-9]\d{5}$/.test(postalCode));
    const deliveryComplete = addressFieldsComplete && Boolean(shippingQuote);
    const paymentReady = deliveryComplete && elements.policyAcceptance.checked;

    return { contactComplete, addressFieldsComplete, deliveryComplete, paymentReady };
  }

  function updateCheckoutProgress() {
    const state = getCheckoutProgressState();
    const parts = {
      contact: document.querySelector('[data-checkout-part="contact"]'),
      delivery: document.querySelector('[data-checkout-part="delivery"]'),
      payment: document.querySelector('[data-checkout-part="payment"]')
    };
    const setPart = (element, complete, current) => {
      if (!element) return;
      element.classList.toggle("is-complete", complete);
      element.classList.toggle("is-current", !complete && current);
    };

    setPart(parts.contact, state.contactComplete, !state.contactComplete);
    setPart(parts.delivery, state.deliveryComplete, state.contactComplete && !state.deliveryComplete);
    setPart(parts.payment, paymentVerified, paymentInProgress || state.paymentReady);

    if (paymentVerified) {
      elements.progressDetails?.classList.remove("active");
      elements.progressDetails?.classList.add("completed");
      elements.progressDetails?.removeAttribute("aria-current");
      const detailNumber = elements.progressDetails?.querySelector("span");
      if (detailNumber) detailNumber.innerHTML = '<i class="fa-solid fa-check" aria-hidden="true"></i>';
      elements.progressConfirmation?.classList.add("active");
      elements.progressConfirmation?.setAttribute("aria-current", "step");
      elements.progressLineTwo?.classList.add("active");
      if (elements.progressHint) elements.progressHint.textContent = "Payment verified. Your order confirmation is ready.";
      return;
    }

    if (elements.progressDetails) {
      elements.progressDetails.classList.add("active");
      elements.progressDetails.classList.remove("completed");
      elements.progressDetails.setAttribute("aria-current", "step");
      const detailNumber = elements.progressDetails.querySelector("span");
      if (detailNumber) detailNumber.textContent = "02";
    }
    elements.progressConfirmation?.classList.remove("active", "completed");
    elements.progressConfirmation?.removeAttribute("aria-current");
    elements.progressLineTwo?.classList.remove("active");

    if (paymentInProgress) {
      if (elements.progressHint) elements.progressHint.textContent = "Your secure payment window is opening. Complete payment to confirm your order.";
    } else if (!state.contactComplete) {
      if (elements.progressHint) elements.progressHint.textContent = "Step 2 of 3 · Add your name and a valid mobile number.";
    } else if (!state.addressFieldsComplete) {
      if (elements.progressHint) elements.progressHint.textContent = "Contact details saved · Complete your delivery address.";
    } else if (!state.deliveryComplete) {
      if (elements.progressHint) elements.progressHint.textContent = "Delivery details entered · Check delivery availability for your PIN code.";
    } else if (!elements.policyAcceptance.checked) {
      if (elements.progressHint) elements.progressHint.textContent = "Delivery is available · Review and accept the store policies to continue.";
    } else if (elements.progressHint) {
      elements.progressHint.textContent = "Everything is ready. Continue to secure payment.";
    }
  }

  async function loadCheckoutCustomerJourney() {
    try {
      const response = await fetch(`${API_URL}/customer-auth/me`, {
        credentials: "include",
        headers: { Accept: "application/json" }
      });
      if (response.status === 401 || response.status === 403) return;
      const result = await response.json().catch(() => ({}));
      if (!response.ok || result.success !== true || !result.customer) return;

      isCustomerLoggedIn = true;
      const customer = result.customer;
      const nameField = document.getElementById("customerName");
      const phoneField = document.getElementById("customerPhone");
      const emailField = document.getElementById("customerEmail");
      if (nameField && !nameField.value.trim()) nameField.value = customer.name || "";
      if (phoneField && !phoneField.value.trim()) phoneField.value = customer.phone || "";
      if (emailField && !emailField.value.trim()) emailField.value = customer.email || "";

      try {
        const identityResponse = await fetch(`${API_URL}/customer-identity/me`, {
          credentials: "include",
          headers: { Accept: "application/json" }
        });
        const identity = await identityResponse.json().catch(() => ({}));
        const hasFirstPurchase = identityResponse.ok &&
          identity.success === true &&
          identity.onboarding?.milestones?.firstPurchaseComplete === true;

        isFirstPurchaseJourney = !hasFirstPurchase;
        if (elements.firstPurchase && isFirstPurchaseJourney && cart.length > 0) {
          elements.firstPurchaseTitle.textContent = "Your first MIZUMI order is within reach.";
          elements.firstPurchaseText.textContent = "After your payment is verified, this order will appear in My Orders and unlock your First Purchase milestone.";
          elements.firstPurchase.hidden = false;
        }
      } catch (identityError) {
        console.warn("Customer onboarding status could not be loaded at checkout:", identityError);
      }
      updateCheckoutProgress();
    } catch (error) {
      // Guest checkout remains available when no customer session exists.
      console.warn("Customer prefill is unavailable:", error);
    }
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
    updateCheckoutProgress();
    if (getField("postalCode") && cart.length) loadShippingQuote();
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
        updateCheckoutProgress();
        showAlert("Check delivery availability for your PIN before placing the order.");
        return;
      }
    }
    if (typeof window.Razorpay !== "function") {
      showAlert("Secure checkout could not load. Please refresh the page and try again.");
      return;
    }
    hideAlert();
    paymentInProgress = true;
    updateCheckoutProgress();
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
        theme: { color: "#23452F" },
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
            paymentInProgress = false;
            updateCheckoutProgress();
            showAlert(verificationError.message || "Payment verification is pending. Do not pay again; contact MIZUMI support.");
          } finally { setLoading(false); }
        },
        modal: {
          ondismiss: function () {
            paymentInProgress = false;
            updateCheckoutProgress();
            setLoading(false);
            showAlert("Payment was not completed. Your order remains pending; you can retry or contact MIZUMI support.");
          },
          confirm_close: true
        }
      });
      checkout.on("payment.failed", function (event) {
        console.error("Razorpay payment failed:", event?.error);
        paymentInProgress = false;
        updateCheckoutProgress();
        setLoading(false);
        showAlert("Payment could not be completed. Please try again using Razorpay.");
      });
      checkout.open();
    } catch (error) {
      console.error("Checkout error:", error);
      paymentInProgress = false;
      updateCheckoutProgress();
      showAlert(error.message || "Unable to start checkout. Please try again.");
      setLoading(false);
    }
  }

  /* SERVER-SIDE SHIPPING ESTIMATE */
  async function loadShippingQuote() {
    const pin = getField("postalCode").replace(/\D/g, "");
    const requestId = ++shippingQuoteRequest;
    shippingQuote = null;
    updateCheckoutProgress();
    if (elements.shipping) elements.shipping.textContent = "Calculating...";
    elements.total.textContent = formatPrice(getCartSubtotal());

    if (!/^[1-9]\d{5}$/.test(pin) || !cart.length) {
      if (elements.shipping) elements.shipping.textContent = "Enter 6-digit PIN";
      if (elements.shippingMethod) elements.shippingMethod.textContent = "Enter your PIN to see the available delivery method.";
      updateCheckoutProgress();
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
      updateCheckoutProgress();
    } catch (error) {
      if (requestId !== shippingQuoteRequest) return;
      shippingQuote = null;
      if (elements.shipping) elements.shipping.textContent = "Unavailable";
      if (elements.shippingMethod) elements.shippingMethod.textContent = error.message || "Live-fish delivery could not be confirmed for this PIN.";
      elements.total.textContent = formatPrice(getCartSubtotal());
      updateCheckoutProgress();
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

    paymentInProgress = false;
    paymentVerified = true;
    updateCheckoutProgress();
    if (isCustomerLoggedIn && elements.firstPurchase) {
      elements.firstPurchaseTitle.textContent = isFirstPurchaseJourney
        ? "Your first purchase is verified."
        : "Your order is confirmed in your account.";
      elements.firstPurchaseText.textContent = isFirstPurchaseJourney
        ? "Your payment has been verified. Your First Purchase milestone will appear in My Aquarium when your account refreshes."
        : "Your payment has been verified. You can follow this order from My Orders and keep building your aquarium journey.";
      elements.firstPurchase.hidden = false;
    }
    const heroEyebrow = document.querySelector(".checkout-hero .eyebrow");
    const heroTitle = document.querySelector(".checkout-hero h1");
    const heroDescription = document.querySelector(".checkout-hero > .container-custom > p");
    if (heroEyebrow) heroEyebrow.textContent = "ORDER CONFIRMATION";
    if (heroTitle) heroTitle.textContent = "Your order is confirmed.";
    if (heroDescription) heroDescription.textContent = "Your payment has been verified. Here are your order details.";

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
        elements.policyAcceptance.closest(".checkout-policy").classList.remove("is-invalid");
      }
      updateCheckoutProgress();
    });

    ["customerName", "customerPhone", "customerEmail", "addressLine1", "city", "state", "postalCode"].forEach(id => {
      const field = document.getElementById(id);
      field?.addEventListener("input", updateCheckoutProgress);
      field?.addEventListener("change", updateCheckoutProgress);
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
    updateCheckoutProgress();
    const postalCodeField = document.getElementById("postalCode");
    postalCodeField.addEventListener("change", loadShippingQuote);
    postalCodeField.addEventListener("blur", loadShippingQuote);
  }

  initialize();
  loadSavedAddresses();
  loadCheckoutCustomerJourney();
  const initialPinField = document.getElementById("postalCode");
  if (initialPinField.value.trim()) loadShippingQuote();
})();