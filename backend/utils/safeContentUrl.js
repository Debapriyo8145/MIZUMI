const DEFAULT_MAX_LENGTH = 1000;

/**
 * Allow HTTPS external links and same-site relative paths only.
 * Reject active schemes, protocol-relative URLs, whitespace and backslashes.
 */
export function isSafeContentUrl(value, options = {}) {
    const { allowEmpty = false, maxLength = DEFAULT_MAX_LENGTH } = options;
    if (typeof value !== "string") return false;

    const url = value.trim();
    if (!url) return allowEmpty;
    if (url.length > maxLength || /[\u0000-\u0020\u007f\\]/.test(url) || url.startsWith("//")) {
        return false;
    }

    if (/^[a-z][a-z\d+.-]*:/i.test(url)) {
        try {
            const parsed = new URL(url);
            return parsed.protocol === "https:" && Boolean(parsed.hostname);
        } catch {
            return false;
        }
    }

    return true;
}

/** Return a safe URL for rendering legacy stored content. */
export function sanitizeContentUrl(value, options = {}) {
    const { fallback = "#", allowEmpty = false, maxLength = DEFAULT_MAX_LENGTH } = options;
    if (typeof value === "string" && !value.trim() && allowEmpty) return "";
    return isSafeContentUrl(value, { allowEmpty, maxLength }) ? value.trim() : fallback;
}
