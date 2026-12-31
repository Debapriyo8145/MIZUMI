/* MIZUMI — authenticated saved-collection synchronization.
   Guests keep using the local wishlist. An authenticated customer gets a
   merged first sync, followed by exact updates after deliberate add/remove actions. */
(() => {
  "use strict";
  const API = ((window.MIZUMI_API_BASE_URL || document.querySelector('meta[name="mizumi-api-base-url"]')?.content?.trim() || (["localhost","127.0.0.1","::1"].includes(window.location.hostname) ? `${window.location.protocol}//${window.location.hostname}:5000/api/v1` : `${window.location.origin}/api/v1`)).replace(/\/+$/, ""));
  const KEY = "mizumi_wishlist";
  let syncing = false;
  let queued = false;
  let queuedMerge = true;

  function readLocal() {
    try {
      const items = JSON.parse(localStorage.getItem(KEY) || "[]");
      return Array.isArray(items) ? [...new Set(items.map(value => String(value || "").trim()).filter(Boolean))] : [];
    } catch { return []; }
  }

  function writeLocal(ids) {
    localStorage.setItem(KEY, JSON.stringify(ids));
    window.dispatchEvent(new CustomEvent("mizumi:customer-collection-synced", { detail: { productIds: ids } }));
  }

  async function request(path, options = {}) {
    const response = await fetch(API + path, {
      ...options,
      credentials: "include",
      headers: { Accept: "application/json", "Content-Type": "application/json", ...(options.headers || {}) }
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      const error = new Error(data.message || "Collection sync failed.");
      error.status = response.status;
      throw error;
    }
    return data;
  }

  async function sync(options = {}) {
    const merge = options.merge !== false;
    if (syncing) {
      queued = true;
      queuedMerge = queuedMerge && merge;
      return false;
    }
    syncing = true;
    try {
      let productIds = readLocal();
      if (merge) {
        const identity = await request("/customer-identity/me");
        const accountIds = Array.isArray(identity.savedProductIds) ? identity.savedProductIds.map(String) : [];
        // Read after the network response so wishlist edits made during the request are included.
        productIds = [...new Set([...accountIds, ...readLocal()])];
      }
      if (productIds.length > 100) {
        console.warn("MIZUMI saved collection contains more than 100 products; sync was skipped.");
        return false;
      }
      const result = await request("/customer-identity/collection", {
        method: "PUT",
        body: JSON.stringify({ productIds })
      });
      writeLocal(Array.isArray(result.savedProductIds) ? result.savedProductIds.map(String) : []);
      return true;
    } catch (error) {
      if (error.status !== 401 && error.status !== 404) {
        console.warn("MIZUMI saved collection could not be synchronized:", error.message);
      }
      return false;
    } finally {
      syncing = false;
      if (queued) {
        const nextMerge = queuedMerge;
        queued = false;
        queuedMerge = true;
        void sync({ merge: nextMerge });
      }
    }
  }

  window.mizumiCustomerCollection = { sync };
  void sync({ merge: true });
})();
