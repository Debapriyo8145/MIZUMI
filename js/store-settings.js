(() => {
  "use strict";
  const API_URL = "http://localhost:5000/api/v1";
  const safeText = (selector, value) => {
    if (!value) return;
    document.querySelectorAll(selector).forEach(node => { node.textContent = value; });
  };
  const setLink = (selector, href) => {
    if (!href) return;
    document.querySelectorAll(selector).forEach(node => node.setAttribute("href", href));
  };
  const formatAddress = s => [s.addressLine, s.city, s.district, s.state, s.postalCode, s.country].filter(Boolean).join(", ");
  const phoneHref = value => "tel:" + String(value || "").replace(/[^+\d]/g, "");
  const hoursText = hours => {
    const labels = [["monday","Mon"],["tuesday","Tue"],["wednesday","Wed"],["thursday","Thu"],["friday","Fri"],["saturday","Sat"],["sunday","Sun"]];
    return labels.map(([key,label]) => hours?.[key] ? `${label}: ${hours[key]}` : "").filter(Boolean).join(" · ");
  };
  async function applySettings() {
    try {
      const response = await fetch(`${API_URL}/settings/public`, { headers: { Accept: "application/json" } });
      if (!response.ok) return;
      const data = await response.json();
      if (!data.success || !data.settings) return;
      const s = data.settings;
      safeText("[data-store-field='name']", s.storeName);
      safeText("[data-store-field='tagline']", s.tagline);
      safeText("[data-store-field='email']", s.email);
      safeText("[data-store-field='phone']", s.phone);
      safeText("[data-store-field='address']", formatAddress(s));
      safeText("[data-store-field='hours']", hoursText(s.businessHours));
      document.querySelectorAll("[data-store-field='email-link']").forEach(a => { if (s.email) a.href = "mailto:" + s.email; });
      document.querySelectorAll("[data-store-field='phone-link']").forEach(a => { if (s.phone) a.href = phoneHref(s.phone); });
      document.querySelectorAll("[data-store-field='whatsapp-link']").forEach(a => { if (s.socialLinks?.whatsapp) a.href = s.socialLinks.whatsapp; });
      setLink(".social-links a[aria-label='Instagram']", s.socialLinks?.instagram);
      setLink(".social-links a[aria-label='Facebook']", s.socialLinks?.facebook);
      setLink(".social-links a[aria-label='YouTube']", s.socialLinks?.youtube);
      setLink(".social-links a[aria-label='WhatsApp']", s.socialLinks?.whatsapp);
      document.querySelectorAll("[data-store-field='directions-link']").forEach(a => {
        a.href = "https://www.google.com/maps/dir/?api=1&destination=" + encodeURIComponent(formatAddress(s));
      });
      document.querySelectorAll("[data-store-field='map']").forEach(frame => {
        frame.src = "https://maps.google.com/maps?q=" + encodeURIComponent(formatAddress(s)) + "&z=16&output=embed";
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
