(() => {
    "use strict";

    const configuredUrl =
        window.MIZUMI_API_BASE_URL ||
        document.querySelector('meta[name="mizumi-api-base-url"]')?.content?.trim();

    const isLocalDevelopment = ["localhost", "127.0.0.1", "::1"].includes(
        window.location.hostname
    );

    const defaultUrl = isLocalDevelopment
        ? window.location.protocol + "//" + window.location.hostname + ":5000/api/v1"
        : window.location.origin + "/api/v1";

    const apiBaseUrl = String(configuredUrl || defaultUrl).trim().replace(/\\/+$/, "");

    if (!/^https?:\\/\\//i.test(apiBaseUrl)) {
        throw new Error("MIZUMI API URL must be an absolute HTTP or HTTPS URL.");
    }

    window.MIZUMI_API_BASE_URL = apiBaseUrl;
})();
