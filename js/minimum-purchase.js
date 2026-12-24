(() => {
  "use strict";
  const API_URL = ((window.MIZUMI_API_BASE_URL || document.querySelector('meta[name="mizumi-api-base-url"]')?.content?.trim() || (["localhost", "127.0.0.1", "::1"].includes(window.location.hostname) ? `${window.location.protocol}//${window.location.hostname}:5000/api/v1` : `${window.location.origin}/api/v1`)).replace(/\/+$/, ""));
  const money = value => new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 2 }).format(Number(value) || 0);

  async function loadMinimumPurchaseSetting() {
    try {
      const response = await fetch(API_URL + "/settings/public", {
        method: "GET",
        cache: "no-store",
        headers: { Accept: "application/json" }
      });
      if (!response.ok) throw new Error("Settings request failed: " + response.status);
      const result = await response.json();
      const amount = Number(result?.settings?.minimumPurchaseAmount);
      if (result.success !== true || !Number.isFinite(amount) || amount < 0) {
        throw new Error("Minimum purchase setting is unavailable.");
      }

      const notice = document.getElementById("minimumPurchaseNotice");
      const noticeAmount = document.getElementById("minimumPurchaseNoticeAmount");
      if (notice && noticeAmount) {
        noticeAmount.textContent = money(amount);
        notice.hidden = amount <= 0;
      }

      window.mizumiMinimumPurchaseAmount = amount;
      document.dispatchEvent(new CustomEvent("mizumi:minimum-purchase-loaded", { detail: { amount } }));
    } catch (error) {
      console.warn("Minimum purchase setting could not be loaded:", error);
      window.mizumiMinimumPurchaseAmount = null;
      document.dispatchEvent(new CustomEvent("mizumi:minimum-purchase-error"));
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", loadMinimumPurchaseSetting, { once: true });
  } else {
    loadMinimumPurchaseSetting();
  }
})();