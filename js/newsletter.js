"use strict";

(() => {
    const forms = document.querySelectorAll("#newsletterForm, #shopNewsletterForm");

    forms.forEach(form => {
        if (form.dataset.newsletterReady === "true") return;

        const emailInput = form.querySelector('input[type="email"]');
        const status = form.querySelector("#newsletterMessage, #shopNewsletterMessage")
            || document.querySelector("#newsletterMessage, #shopNewsletterMessage");
        const submitButton = form.querySelector('button[type="submit"]');
        if (!emailInput || !status) return;

        form.dataset.newsletterReady = "true";

        form.addEventListener("submit", async event => {
            event.preventDefault();

            if (!emailInput.checkValidity()) {
                emailInput.reportValidity();
                return;
            }

            const email = emailInput.value.trim();
            if (!email) {
                emailInput.reportValidity();
                return;
            }

            const apiBase = String(window.MIZUMI_API_BASE_URL || "").trim().replace(/\/+$/, "");
            if (!apiBase) {
                status.textContent = "Newsletter sign-up is temporarily unavailable. Your email has not been submitted.";
                status.dataset.state = "error";
                return;
            }

            const previousButtonLabel = submitButton?.getAttribute("aria-label") || "";
            if (submitButton) {
                submitButton.disabled = true;
                submitButton.setAttribute("aria-label", "Submitting subscription");
            }
            form.setAttribute("aria-busy", "true");
            status.textContent = "Submitting your subscription…";
            status.dataset.state = "loading";

            try {
                const response = await fetch(apiBase + "/newsletter", {
                    method: "POST",
                    headers: {
                        Accept: "application/json",
                        "Content-Type": "application/json"
                    },
                    credentials: "include",
                    body: JSON.stringify({
                        email,
                        source: form.dataset.newsletterSource || "website"
                    })
                });

                let payload = null;
                try {
                    payload = await response.json();
                } catch {
                    // Non-JSON responses fall through to the safe error state.
                }

                if (!response.ok || payload?.success !== true) {
                    throw new Error(payload?.message || "We could not save your subscription. Please try again.");
                }

                status.textContent = payload.message || "You are subscribed to MIZUMI updates.";
                status.dataset.state = "success";
                form.reset();
            } catch (error) {
                status.textContent = error instanceof Error
                    ? error.message
                    : "We could not save your subscription. Please try again.";
                status.dataset.state = "error";
            } finally {
                form.removeAttribute("aria-busy");
                if (submitButton) {
                    submitButton.disabled = false;
                    if (previousButtonLabel) {
                        submitButton.setAttribute("aria-label", previousButtonLabel);
                    }
                }
            }
        });
    });
})();
