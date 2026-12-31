/* MIZUMI motion-system runtime: delayed, accessible tooltips and shortcut motion handling. */
(() => {
  "use strict";
  if (window.MIZUMI_MOTION_SYSTEM_READY) return;
  window.MIZUMI_MOTION_SYSTEM_READY = true;
  window.MIZUMI_MOTION_LOADING = false;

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
})();
