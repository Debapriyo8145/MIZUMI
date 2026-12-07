(() => {
  "use strict";

  const STORAGE_KEY = "mizumiAdminTheme";
  const root = document.documentElement;

  function isDark() {
    return root.classList.contains("admin-dark-theme");
  }

  function applyTheme(dark) {
    root.classList.toggle("admin-dark-theme", dark);
    const button = document.getElementById("adminThemeToggle");
    if (!button) return;

    button.setAttribute("aria-pressed", String(dark));
    button.innerHTML = dark
      ? '<span aria-hidden="true">☀</span><span>Switch to light mode</span>'
      : '<span aria-hidden="true">☾</span><span>Switch to dark mode</span>';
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
      applyTheme(nextDark);
      try {
        localStorage.setItem(STORAGE_KEY, nextDark ? "dark" : "light");
      } catch (error) {
        // Theme still works for the current page if storage is unavailable.
      }
    });
  });
})();