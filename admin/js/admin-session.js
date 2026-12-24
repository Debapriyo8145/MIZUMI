(() => {
    "use strict";

    const TOKEN_KEY = "mizumiAdminToken";
    const EMAIL_KEY = "mizumiAdminEmail";

    document.addEventListener("click", async event => {
        const logoutButton = event.target.closest?.("#logoutButton");
        if (!logoutButton) return;

        event.preventDefault();
        event.stopImmediatePropagation();
        logoutButton.disabled = true;

        const token = sessionStorage.getItem(TOKEN_KEY);

        try {
            if (token && window.MIZUMI_API_BASE_URL) {
                const controller = new AbortController();
                const timeout = window.setTimeout(() => controller.abort(), 4000);

                try {
                    await fetch(window.MIZUMI_API_BASE_URL + "/auth/logout", {
                        method: "POST",
                        headers: {
                            Authorization: "Bearer " + token,
                            Accept: "application/json"
                        },
                        signal: controller.signal
                    });
                } finally {
                    window.clearTimeout(timeout);
                }
            }
        } catch {
            // Local sign-out must still complete if the API is unreachable.
        } finally {
            sessionStorage.removeItem(TOKEN_KEY);
            sessionStorage.removeItem(EMAIL_KEY);
            window.location.replace("login.html");
        }
    }, true);
})();
