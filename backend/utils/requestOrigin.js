const allowedOrigins = () => {
    const configured = [
        process.env.FRONTEND_URL,
        ...(process.env.FRONTEND_URLS || "").split(",")
    ].map(value => value?.trim()).filter(Boolean);

    const origins = new Set();

    for (const value of configured) {
        try {
            origins.add(new URL(value).origin);
        } catch {
            // Invalid frontend origins are not trusted.
        }
    }

    if (process.env.NODE_ENV !== "production") {
        origins.add("http://localhost:5500");
        origins.add("http://127.0.0.1:5500");
    }

    return origins;
};

export const isAllowedBrowserOrigin = origin => {
    if (!origin) return true;

    try {
        const parsed = new URL(origin);
        return parsed.origin === origin && allowedOrigins().has(parsed.origin);
    } catch {
        return false;
    }
};

export const requiresBrowserOriginCheck = method =>
    ["POST", "PUT", "PATCH", "DELETE"].includes(String(method || "").toUpperCase());
