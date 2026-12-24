/* =========================================================
   MIZUMI AQUATICS — SERVICES PAGE INTERACTIONS
   Project enquiries are stored in the MIZUMI contact inbox.
   ========================================================= */

(() => {
  "use strict";

  const API_URL = ((window.MIZUMI_API_BASE_URL || document.querySelector('meta[name="mizumi-api-base-url"]')?.content?.trim() || (["localhost", "127.0.0.1", "::1"].includes(window.location.hostname) ? `${window.location.protocol}//${window.location.hostname}:5000/api/v1` : `${window.location.origin}/api/v1`)).replace(/\/+$/, ""));

  const menuButton = document.getElementById("servicesMobileToggle");
  const navLinks = document.getElementById("servicesNavLinks");
  const year = document.getElementById("servicesCurrentYear");
  const form = document.getElementById("serviceEnquiryForm");
  const serviceSelect = document.getElementById("serviceType");
  const status = document.getElementById("serviceFormStatus");

  if (year) year.textContent = new Date().getFullYear();

  if (menuButton && navLinks) {
    menuButton.addEventListener("click", () => {
      const isOpen = navLinks.classList.toggle("show");
      menuButton.setAttribute("aria-expanded", String(isOpen));
      menuButton.setAttribute("aria-label", isOpen ? "Close navigation" : "Open navigation");
      const icon = menuButton.querySelector("i");
      if (icon) icon.className = isOpen ? "fa-solid fa-xmark" : "fa-solid fa-bars";
    });

    navLinks.querySelectorAll("a").forEach((link) => {
      link.addEventListener("click", () => {
        navLinks.classList.remove("show");
        menuButton.setAttribute("aria-expanded", "false");
        menuButton.setAttribute("aria-label", "Open navigation");
        const icon = menuButton.querySelector("i");
        if (icon) icon.className = "fa-solid fa-bars";
      });
    });
  }

  document.querySelectorAll("[data-service]").forEach((link) => {
    link.addEventListener("click", () => {
      if (serviceSelect) serviceSelect.value = link.dataset.service;
    });
  });

  if (!form) return;

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (status) status.textContent = "";
    form.classList.add("was-validated");

    if (!form.checkValidity()) {
      if (status) status.textContent = "Please complete the required fields.";
      form.querySelector(":invalid")?.focus();
      return;
    }

    const formData = new FormData(form);
    const service = String(formData.get("service") || "").trim();
    const projectSetting = String(formData.get("location") || "").trim();
    const budget = String(formData.get("budget") || "").trim();
    const details = String(formData.get("details") || "").trim();
    const messageParts = [
      `Service requested: ${service}`,
      projectSetting ? `Project setting: ${projectSetting}` : "",
      budget ? `Estimated budget: ${budget}` : "",
      details ? `Project details: ${details}` : "Please contact me to discuss this project."
    ].filter(Boolean);

    const payload = {
      name: String(formData.get("name") || "").trim(),
      email: String(formData.get("email") || "").trim(),
      phone: String(formData.get("phone") || "").trim(),
      topic: `Service enquiry — ${service}`.slice(0, 100),
      message: messageParts.join("\n").slice(0, 2000)
    };

    const submitButton = form.querySelector('button[type="submit"]');
    const originalMarkup = submitButton.innerHTML;
    submitButton.disabled = true;
    submitButton.textContent = "Sending...";

    try {
      const response = await fetch(`${API_URL}/contact`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify(payload)
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok || result.success !== true) throw new Error(result.message || `Submission failed: ${response.status}`);
      form.reset();
      form.classList.remove("was-validated");
      if (status) status.textContent = result.message || "Thank you. Your project enquiry has been submitted.";
    } catch (error) {
      console.error("MIZUMI service enquiry error:", error);
      if (status) status.textContent = error.message || "We couldn't submit your enquiry. Please try again or contact us directly.";
    } finally {
      submitButton.disabled = false;
      submitButton.innerHTML = originalMarkup;
    }
  });
})();
