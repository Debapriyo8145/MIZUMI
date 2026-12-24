const COOKIE_NAME = "mizumi_customer_token";
const COOKIE_PATHS = ["/api/v1", "/api/v1/customer-auth", "/"];

const getCookiePolicy = () => {
    const configuredSameSite = String(
        process.env.CUSTOMER_COOKIE_SAME_SITE || "lax"
    ).trim().toLowerCase();

    if (!["strict", "lax", "none"].includes(configuredSameSite)) {
        throw new Error("CUSTOMER_COOKIE_SAME_SITE must be strict, lax or none.");
    }

    const policy = {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production" || configuredSameSite === "none",
        sameSite: configuredSameSite
    };

    const domain = process.env.CUSTOMER_COOKIE_DOMAIN?.trim();
    if (domain) policy.domain = domain;

    return policy;
};

export const setCustomerAuthCookie = (res, token) => {
    res.cookie(COOKIE_NAME, token, {
        ...getCookiePolicy(),
        maxAge: 7 * 24 * 60 * 60 * 1000,
        path: "/api/v1"
    });
};

export const clearCustomerAuthCookie = res => {
    const policy = getCookiePolicy();
    const domain = policy.domain;
    const basePolicy = { ...policy };
    delete basePolicy.domain;

    for (const path of COOKIE_PATHS) {
        // Clear host-only cookies from previous versions.
        res.clearCookie(COOKIE_NAME, { ...basePolicy, path });

        // Also clear cookies issued with an explicitly configured domain.
        if (domain) {
            res.clearCookie(COOKIE_NAME, { ...policy, path });
        }
    }
};
