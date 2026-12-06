(() => {
  "use strict";
  const API_URL = "http://localhost:5000/api/v1";
  const token = sessionStorage.getItem("mizumiAdminToken");
  const form = document.getElementById("storeSettingsForm");
  const status = document.getElementById("settingsStatus");
  const saveButton = document.getElementById("saveSettingsButton");
  if (!token) { window.location.href = "login.html"; return; }
  const fields = ["storeName","tagline","email","phone","whatsapp","addressLine","city","district","state","postalCode","country"];
  const days = ["monday","tuesday","wednesday","thursday","friday","saturday","sunday"];
  const showStatus = (message, type) => { status.textContent = message; status.className = "settings-status is-visible " + type; };
  const value = id => document.getElementById(id).value.trim();
  async function request(path, options = {}) {
    const response = await fetch(API_URL + path, { ...options, headers: { Authorization: "Bearer " + token, Accept: "application/json", ...(options.body ? { "Content-Type": "application/json" } : {}), ...options.headers } });
    const data = await response.json().catch(() => ({}));
    if (response.status === 401) { sessionStorage.removeItem("mizumiAdminToken"); window.location.href = "login.html"; throw new Error("Your admin session expired. Please sign in again."); }
    if (!response.ok || !data.success) throw new Error(data.message || "Request failed.");
    return data;
  }
  function fill(s) {
    fields.forEach(key => { document.getElementById(key).value = s[key] || ""; });
    days.forEach(day => { document.getElementById("hours-" + day).value = s.businessHours?.[day] || ""; });
    ["instagram","facebook","youtube","whatsapp"].forEach(key => { document.getElementById("social-" + key).value = s.socialLinks?.[key] || ""; });
    document.getElementById("minimumPurchaseAmount").value = String(s.minimumPurchaseAmount ?? 0);
    document.getElementById("cashOnDeliveryEnabled").checked = s.checkout?.cashOnDeliveryEnabled !== false;
  }
  async function load() {
    try { const data = await request("/settings"); fill(data.settings); }
    catch (error) { showStatus(error.message, "error"); }
  }
  form.addEventListener("submit", async event => {
    event.preventDefault();
    saveButton.disabled = true; saveButton.textContent = "Saving settings...";
    status.className = "settings-status";
    const payload = Object.fromEntries(fields.map(key => [key, value(key)]));
    payload.businessHours = Object.fromEntries(days.map(day => [day, value("hours-" + day)]));
    payload.socialLinks = Object.fromEntries(["instagram","facebook","youtube","whatsapp"].map(key => [key, value("social-" + key)]));
    const minimumPurchaseAmount = document.getElementById("minimumPurchaseAmount").value;
    if (minimumPurchaseAmount === "" || !Number.isFinite(Number(minimumPurchaseAmount)) || Number(minimumPurchaseAmount) < 0 || Math.round(Number(minimumPurchaseAmount) * 100) !== Number(minimumPurchaseAmount) * 100) {
      showStatus("Enter a valid minimum purchase amount of ₹0 or more, with up to two decimal places.", "error");
      saveButton.disabled = false; saveButton.textContent = "Save all settings";
      return;
    }
    payload.minimumPurchaseAmount = Number(minimumPurchaseAmount);
    payload.checkout = { cashOnDeliveryEnabled: document.getElementById("cashOnDeliveryEnabled").checked };
    try { const data = await request("/settings", { method: "PUT", body: JSON.stringify(payload) }); fill(data.settings); showStatus(data.message || "Settings saved.", "success"); }
    catch (error) { showStatus(error.message, "error"); }
    finally { saveButton.disabled = false; saveButton.textContent = "Save all settings"; }
  });
  document.getElementById("logoutButton")?.addEventListener("click", () => { sessionStorage.removeItem("mizumiAdminToken"); sessionStorage.removeItem("mizumiAdminEmail"); window.location.href = "login.html"; });
  const email = sessionStorage.getItem("mizumiAdminEmail"); if (email) document.getElementById("adminEmail").textContent = email;
  const sidebar = document.getElementById("adminSidebar");
  const backdrop = document.getElementById("sidebarBackdrop");
  const menuButton = document.getElementById("mobileMenuButton");
  const closeSidebar = () => {
    sidebar?.classList.remove("open");
    backdrop?.classList.remove("show");
    menuButton?.setAttribute("aria-expanded", "false");
  };
  menuButton?.addEventListener("click", () => {
    const open = sidebar?.classList.toggle("open");
    backdrop?.classList.toggle("show", Boolean(open));
    menuButton.setAttribute("aria-expanded", String(Boolean(open)));
  });
  backdrop?.addEventListener("click", closeSidebar);
  document.querySelectorAll(".sidebar-group-toggle").forEach(button => {
    button.addEventListener("click", () => {
      const group = button.closest(".sidebar-group");
      const open = group.classList.toggle("is-open");
      button.setAttribute("aria-expanded", String(open));
    });
  });
  load();
})();
