(() => {
  "use strict";

  const STORAGE_KEY = "mizumiAdminTheme";
  if (!window.MIZUMI_MOTION_LOADING && !window.MIZUMI_MOTION_SYSTEM_READY) {
    window.MIZUMI_MOTION_LOADING = true;
    const motionScript = document.createElement("script");
    motionScript.src = "../js/motion-system.js?v=20261231-01";
    motionScript.defer = true;
    document.head.appendChild(motionScript);
  }
  const root = document.documentElement;

  function isDark() {
    return root.classList.contains("admin-dark-theme");
  }

  function applyTheme(dark, { switching = false } = {}) {
    if (switching) root.setAttribute("data-theme-switching", "");
    root.classList.toggle("admin-dark-theme", dark);
    const button = document.getElementById("adminThemeToggle");
    if (!button) return;

    button.setAttribute("aria-pressed", String(dark));
    button.innerHTML = dark
      ? '<span aria-hidden="true">☀</span><span>Switch to light mode</span>'
      : '<span aria-hidden="true">☾</span><span>Switch to dark mode</span>';

    if (switching) {
      void root.offsetHeight;
      requestAnimationFrame(() => requestAnimationFrame(() => root.removeAttribute("data-theme-switching")));
    }
  }

  // Restore the saved preference on every admin page.
  try {
    applyTheme(localStorage.getItem(STORAGE_KEY) === "dark");
  } catch (error) {
    applyTheme(false);
  }

  document.addEventListener("DOMContentLoaded", () => {
    const button = document.getElementById("adminThemeToggle");
    if (!button) return;

    button.addEventListener("click", () => {
      const nextDark = !isDark();
      applyTheme(nextDark, { switching: true });
      try {
        localStorage.setItem(STORAGE_KEY, nextDark ? "dark" : "light");
      } catch (error) {
        // Theme still works for the current page if storage is unavailable.
      }
    });
  });
})();