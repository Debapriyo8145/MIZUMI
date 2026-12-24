(() => {
  "use strict";
  const API_URL = ((window.MIZUMI_API_BASE_URL || document.querySelector('meta[name="mizumi-api-base-url"]')?.content?.trim() || (["localhost", "127.0.0.1", "::1"].includes(window.location.hostname) ? `${window.location.protocol}//${window.location.hostname}:5000/api/v1` : `${window.location.origin}/api/v1`)).replace(/\/+$/, ""));
  const safeText = (selector, value) => {
    if (value === undefined || value === null || value === "") return;
    document.querySelectorAll(selector).forEach(node => { node.textContent = value; });
  };
  const setLink = (selector, href) => {
    document.querySelectorAll(selector).forEach(node => {
      if (href) { node.href = href; node.hidden = false; }
      else { node.hidden = true; }
    });
  };
  const formatAddress = s => [s.addressLine, s.city, s.district, s.state, s.postalCode, s.country].filter(Boolean).join(", ");
  const phoneHref = value => "tel:" + String(value || "").replace(/[^+\\d]/g, "");
  const hoursText = hours => {
    const labels = [["monday","Mon"],["tuesday","Tue"],["wednesday","Wed"],["thursday","Thu"],["friday","Fri"],["saturday","Sat"],["sunday","Sun"]];
    const entries = labels.map(([key,label]) => hours?.[key] ? `${label}: ${hours[key]}` : "").filter(Boolean);
    const values = labels.map(([key]) => hours?.[key] || "").filter(Boolean);
    return values.length && values.every(value => value === values[0])
      ? `Mon – Sun: ${values[0]}`
      : entries.join(" · ");
  };
  async function applySettings() {
    try {
      const response = await fetch(`${API_URL}/settings/public`, { headers: { Accept: "application/json" } });
      if (!response.ok) return;
      const data = await response.json();
      if (!data.success || !data.settings) return;
      const s = data.settings;
      const address = formatAddress(s);
      const whatsappUrl = s.socialLinks?.whatsapp || (s.whatsapp ? "https://wa.me/" + String(s.whatsapp).replace(/\\D/g, "") : "");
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
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", applySettings, { once: true });
  else applySettings();
})();
