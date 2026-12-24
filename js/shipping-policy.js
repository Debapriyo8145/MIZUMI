(() => {
    "use strict";
    const API_URL = ((window.MIZUMI_API_BASE_URL || document.querySelector('meta[name="mizumi-api-base-url"]')?.content?.trim() || (["localhost", "127.0.0.1", "::1"].includes(window.location.hostname) ? `${window.location.protocol}//${window.location.hostname}:5000/api/v1` : `${window.location.origin}/api/v1`)).replace(/\/+$/, ""));
    const $ = id => document.getElementById(id);
    const setText = (id, value) => { const el = $(id); if (el) el.textContent = value || ""; };
    const dayText = days => Array.isArray(days) && days.length ? "Dispatch days: " + days.join(", ") : "";

    function rangeText(policy) {
        const processing = Number(policy.processingDaysMin) || Number(policy.processingDaysMax)
            ? `Processing: ${policy.processingDaysMin || 0}–${policy.processingDaysMax || policy.processingDaysMin} business days`
            : "";
        const transit = Number(policy.transitDaysMin) || Number(policy.transitDaysMax)
            ? `Estimated transit: ${policy.transitDaysMin || 0}–${policy.transitDaysMax || policy.transitDaysMin} days`
            : "";
        return [processing, transit].filter(Boolean).join(" · ") || "Contact us for a current delivery estimate.";
    }

    async function loadPolicies() {
        const status = $("shippingPolicyLoadStatus");
        try {
            const response = await fetch(`${API_URL}/shipping/public`, { headers: { Accept: "application/json" } });
            const data = await response.json().catch(() => ({}));
            if (!response.ok || data.success !== true) throw new Error(data.message || "Delivery information is currently unavailable.");
            const policies = data.deliveryPolicies || {};
            const standard = policies.standard || {};
            const live = policies.liveAquatic || {};
            let visible = false;

            if (standard.enabled) {
                $("standardDeliveryPolicy").hidden = false;
                setText("standardDeliveryTime", rangeText(standard));
                setText("standardDispatchDays", dayText(standard.dispatchDays));
                setText("standardCoverage", standard.coverageNote);
                setText("standardPolicyText", standard.policyText);
                visible = true;
            }
            if (live.enabled) {
                $("liveAquaticDeliveryPolicy").hidden = false;
                setText("liveDeliveryTime", rangeText(live));
                setText("liveDispatchDays", dayText(live.dispatchDays));
                setText("liveCoverage", live.coverageNote);
                setText("livePolicyText", live.policyText);
                setText("liveArrivalPolicy", live.liveArrivalPolicy);
                const weather = $("liveWeatherNotice");
                if (live.weatherHoldEnabled && live.weatherDelayNotice) {
                    weather.hidden = false;
                    weather.textContent = live.weatherDelayNotice;
                }
                visible = true;
            }
            $("shippingPolicyFallback").hidden = visible;
            if (status) status.hidden = true;
        } catch (error) {
            if (status) status.textContent = error.message || "Delivery information is currently unavailable.";
            $("shippingPolicyFallback").hidden = false;
        }
    }
    loadPolicies();
})();
