(() => {
  "use strict";

  const STORAGE_KEY = "mizumiAdminTheme";
    const root = document.documentElement;
    const tooltipSelector = 'a[title], button[title], input[title], select[title], textarea[title], [role="button"][title], [tabindex][title]';
  
    function prepareTooltip(element) {
      if (!(element instanceof HTMLElement) || !element.hasAttribute("title")) return;
      const text = element.getAttribute("title")?.trim();
      if (!text) return;
      if (!element.hasAttribute("data-tooltip")) element.setAttribute("data-tooltip", text);
      const hasAccessibleName = Boolean(
        element.getAttribute("aria-label") ||
        element.getAttribute("aria-labelledby") ||
        element.textContent?.trim() ||
        element.labels?.length
      );
      if (!hasAccessibleName && !element.hasAttribute("aria-label")) {
        element.setAttribute("aria-label", text);
      } else if (!element.hasAttribute("aria-description")) {
        element.setAttribute("aria-description", text);
      }
      element.removeAttribute("title");
    }
  
    function prepareTooltips(scope = document) {
      if (scope instanceof Element && scope.matches(tooltipSelector)) prepareTooltip(scope);
      scope.querySelectorAll?.(tooltipSelector).forEach(prepareTooltip);
    }
  
    prepareTooltips();
    const tooltipObserver = new MutationObserver(records => {
      for (const record of records) {
        if (record.type === "childList") {
          record.addedNodes.forEach(node => {
            if (node instanceof Element) prepareTooltips(node);
          });
        } else if (record.type === "attributes") {
          prepareTooltip(record.target);
        }
      }
    });
    tooltipObserver.observe(document.documentElement, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["title"]
    });
  
    let shortcutTimer = 0;
    document.addEventListener("keydown", event => {
      if (event.isComposing || event.repeat) return;
      const hasShortcutModifier = event.ctrlKey || event.metaKey || event.altKey;
      if (!hasShortcutModifier || ["Control", "Shift", "Alt", "Meta"].includes(event.key)) return;
      root.setAttribute("data-motion-source", "keyboard-shortcut");
      window.clearTimeout(shortcutTimer);
      shortcutTimer = window.setTimeout(() => {
        root.removeAttribute("data-motion-source");
      }, 180);
    }, true);
  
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