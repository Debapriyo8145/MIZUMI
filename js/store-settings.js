(() => {
  if (window.MIZUMI_MOTION_LOADING || window.MIZUMI_MOTION_SYSTEM_READY) return;
  window.MIZUMI_MOTION_LOADING = true;
  const motionScript = document.createElement("script");
  motionScript.src = "/js/motion-system.js?v=20261231-01";
  motionScript.defer = true;
  document.head.appendChild(motionScript);
})();
(() => {
  "use strict";
  const API_URL = ((window.MIZUMI_API_BASE_URL || document.querySelector('meta[name="mizumi-api-base-url"]')?.content?.trim() || (["localhost", "127.0.0.1", "::1"].includes(window.location.hostname) ? `${window.location.protocol}//${window.location.hostname}:5000/api/v1` : `${window.location.origin}/api/v1`)).replace(/\/+$/, ""));
  const safeText = (selector, value) => {
    if (value === undefined || value === null || value === "") return;
    document.querySelectorAll(selector).forEach(node => { node.textContent = value; });
  };
  const setLink = (selector, href) => {
    if (href === undefined || href === null || href === "") return;
    const safeHref = String(href).trim();
    const valid = /^https?:\/\//i.test(safeHref);
    document.querySelectorAll(selector).forEach(node => {
      if (valid) {
        node.href = safeHref;
        node.hidden = false;
        node.removeAttribute("aria-hidden");
      } else {
        node.hidden = true;
        node.setAttribute("aria-hidden", "true");
      }
    });
  };
  const formatAddress = s => [s.addressLine, s.city, s.district, s.state, s.postalCode, s.country].filter(Boolean).join(", ");
  const phoneHref = value => {
    const raw = String(value || "").trim();
    const digits = raw.replace(/\D/g, "");
    return digits ? "tel:" + (raw.startsWith("+") ? "+" : "") + digits : "";
  };
  const hoursText = hours => {
    const labels = [["monday","Mon"],["tuesday","Tue"],["wednesday","Wed"],["thursday","Thu"],["friday","Fri"],["saturday","Sat"],["sunday","Sun"]];
    const entries = labels.map(([key,label]) => hours?.[key] ? `${label}: ${hours[key]}` : "").filter(Boolean);
    const values = labels.map(([key]) => hours?.[key] || "").filter(Boolean);
    return values.length && values.every(value => value === values[0])
      ? `Mon – Sun: ${values[0]}`
      : entries.join(" · ");
  };
  function hidePlaceholderSocialLinks() {
    document.querySelectorAll(".social-links a").forEach(link => {
      const href = (link.getAttribute("href") || "").trim();
      if (!href || href === "#" || /^(javascript|data):/i.test(href)) {
        link.hidden = true;
        link.setAttribute("aria-hidden", "true");
      }
    });
  }

  function setupNewsletterForms() {
    document.querySelectorAll("form.newsletter-input, form[data-newsletter-form]").forEach(form => {
      if (form.dataset.newsletterBound === "true") return;
      const email = form.querySelector('input[type="email"]');
      if (!email) return;
      form.dataset.newsletterBound = "true";

      let feedback = form.nextElementSibling;
      if (!feedback || !(feedback.matches("small, p, [role='status']"))) {
        feedback = document.createElement("small");
        feedback.className = "newsletter-feedback";
        feedback.setAttribute("role", "status");
        feedback.setAttribute("aria-live", "polite");
        form.insertAdjacentElement("afterend", feedback);
      } else {
        feedback.setAttribute("role", "status");
        feedback.setAttribute("aria-live", "polite");
      }

      form.addEventListener("submit", async event => {
        event.preventDefault();
        if (!form.checkValidity()) {
          form.reportValidity();
          return;
        }

        const submitButton = form.querySelector('button[type="submit"], input[type="submit"]');
        const originalText = submitButton?.textContent || "";
        if (submitButton) submitButton.disabled = true;
        feedback.textContent = "Submitting…";

        try {
          const response = await fetch(`${API_URL}/newsletter`, {
            method: "POST",
            headers: { "Content-Type": "application/json", Accept: "application/json" },
            body: JSON.stringify({
              email: email.value.trim(),
              source: window.location.pathname
            })
          });
          const result = await response.json().catch(() => ({}));
          if (!response.ok || result.success !== true) {
            throw new Error(result.message || "Unable to subscribe right now.");
          }

          feedback.textContent = result.message || "You're subscribed to MIZUMI updates.";
          form.reset();
        } catch (error) {
          console.error("Newsletter subscription error:", error);
          feedback.textContent = error.message || "Unable to subscribe. Please try again.";
        } finally {
          if (submitButton) {
            submitButton.disabled = false;
            if (submitButton.textContent !== originalText && originalText) {
              submitButton.textContent = originalText;
            }
          }
        }
      });
    });
  }

  async function applySettings() {
    try {
      const response = await fetch(`${API_URL}/settings/public`, { headers: { Accept: "application/json" } });
      if (!response.ok) return;
      const data = await response.json();
      if (!data.success || !data.settings) return;
      const s = data.settings;
      const address = formatAddress(s);
      const whatsappDigits = String(s.whatsapp || "").replace(/\D/g, "");
      const whatsappUrl = s.socialLinks?.whatsapp || (whatsappDigits ? "https://wa.me/" + whatsappDigits : "");
      safeText("[data-store-field='name']", s.storeName);
      safeText("[data-store-field='tagline']", s.tagline);
      const footerTagline = document.querySelector(".footer-about");
      if (footerTagline && s.tagline) footerTagline.textContent = s.tagline;
      safeText("[data-store-field='email']", s.email);
      safeText("[data-store-field='phone']", s.phone);
      safeText("[data-store-field='address']", address);
      safeText("[data-store-field='hours']", hoursText(s.businessHours));
      document.querySelectorAll(".brand-logo").forEach(logo => { logo.alt = s.storeName || "MIZUMI Aquatics"; });
      document.querySelectorAll("[data-store-field='email-link']").forEach(a => { if (s.email) a.href = "mailto:" + s.email; });
      document.querySelectorAll("[data-store-field='phone-link']").forEach(a => { if (s.phone) a.href = phoneHref(s.phone); });
      setLink("[data-store-field='whatsapp-link']", whatsappUrl);
      setLink(".social-links a[aria-label='Instagram']", s.socialLinks?.instagram);
      setLink(".social-links a[aria-label='Facebook']", s.socialLinks?.facebook);
      setLink(".social-links a[aria-label='YouTube']", s.socialLinks?.youtube);
      setLink(".social-links a[aria-label='WhatsApp']", whatsappUrl);
      document.querySelectorAll("[data-store-field='directions-link']").forEach(a => {
        a.href = "https://www.google.com/maps/dir/?api=1&destination=" + encodeURIComponent(address);
      });
      document.querySelectorAll("[data-store-field='map']").forEach(frame => {
        frame.src = "https://maps.google.com/maps?q=" + encodeURIComponent(address) + "&z=16&output=embed";
      });
      window.mizumiStoreSettings = s;
      document.dispatchEvent(new CustomEvent("mizumi:settings-loaded", { detail: s }));
    } catch (error) {
      console.warn("Store settings could not be loaded; using page defaults.", error);
    }
  }
  hidePlaceholderSocialLinks();
  setupNewsletterForms();
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", applySettings, { once: true });
  else applySettings();
})();
