const YOUTUBE_HOSTS = new Set(["youtube.com", "www.youtube.com", "m.youtube.com", "youtu.be"]);
const INSTAGRAM_HOSTS = new Set(["instagram.com", "www.instagram.com"]);

function decodeHtml(value) {
    return String(value || "")
        .replace(/&amp;/gi, "&")
        .replace(/&quot;/gi, '"')
        .replace(/&#39;|&#x27;/gi, "'")
        .replace(/&lt;/gi, "<")
        .replace(/&gt;/gi, ">")
        .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number(code)))
        .replace(/&#x([\da-f]+);/gi, (_, code) => String.fromCodePoint(parseInt(code, 16)))
        .trim();
}

function readMeta(html) {
    const values = {};
    for (const tag of String(html || "").match(/<meta\b[^>]*>/gi) || []) {
        const attrs = {};
        for (const match of tag.matchAll(/([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/g)) {
            attrs[match[1].toLowerCase()] = match[2] ?? match[3] ?? match[4] ?? "";
        }
        const key = (attrs.property || attrs.name || "").toLowerCase();
        if (key && attrs.content && values[key] === undefined) values[key] = decodeHtml(attrs.content);
    }
    return values;
}

function parseInstagramUrl(input) {
    let url;
    try { url = new URL(String(input || "").trim()); } catch { throw new Error("Paste a valid Instagram post or Reel link."); }
    if (url.protocol !== "https:" || !INSTAGRAM_HOSTS.has(url.hostname.toLowerCase())) {
        throw new Error("Paste a public Instagram post or Reel link.");
    }
    const match = url.pathname.match(/^\/(?:p|reel|tv)\/([A-Za-z0-9_-]+)\/?$/i);
    if (!match) throw new Error("Use a link to one Instagram post or Reel.");
    return `https://www.instagram.com/${url.pathname.split("/").filter(Boolean)[0]}/${match[1]}/`;
}

function parseYoutubeUrl(input) {
    let url;
    try { url = new URL(String(input || "").trim()); } catch { throw new Error("Paste a valid YouTube video, Short or live video link."); }
    if (url.protocol !== "https:" || !YOUTUBE_HOSTS.has(url.hostname.toLowerCase())) {
        throw new Error("Paste a YouTube video or Short link.");
    }
    let id = "";
    if (url.hostname.toLowerCase() === "youtu.be") id = url.pathname.split("/").filter(Boolean)[0] || "";
    else {
        id = url.searchParams.get("v") || "";
        if (!id) {
            const parts = url.pathname.split("/").filter(Boolean);
            if (["shorts", "embed", "live"].includes(parts[0])) id = parts[1] || "";
        }
    }
    if (!/^[A-Za-z0-9_-]{11}$/.test(id)) throw new Error("That YouTube link does not contain a valid video ID.");
    return { id, url: `https://www.youtube.com/watch?v=${id}` };
}

async function getText(url, timeoutMs = 8000) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
        const response = await fetch(url, {
            headers: { Accept: "text/html,application/json;q=0.9", "User-Agent": "MIZUMI-Aquatics-MediaPreview/1.0" },
            redirect: "error",
            signal: controller.signal
        });
        if (!response.ok) throw new Error(`The platform preview request failed (${response.status}).`);
        const declaredLength = Number(response.headers.get("content-length") || 0);
        if (declaredLength > 2_000_000) throw new Error("The platform preview was too large to read.");
        const body = await response.text();
        if (body.length > 2_000_000) throw new Error("The platform preview was too large to read.");
        return { contentType: response.headers.get("content-type") || "", body };
    } finally {
        clearTimeout(timer);
    }
}

async function readPageMetadata(url) {
    const response = await getText(url);
    if (!response.contentType.includes("text/html")) return {};
    const meta = readMeta(response.body);
    return {
        title: meta["og:title"] || meta["twitter:title"] || "",
        description: meta["og:description"] || meta.description || meta["twitter:description"] || "",
        imageUrl: meta["og:image"] || meta["twitter:image"] || ""
    };
}

export async function resolveSocialMediaMetadata({ platform, url }) {
    if (platform === "youtube") {
        const video = parseYoutubeUrl(url);
        let oembed = {};
        try {
            const response = await getText(`https://www.youtube.com/oembed?url=${encodeURIComponent(video.url)}&format=json`);
            if (response.contentType.includes("application/json")) oembed = JSON.parse(response.body);
        } catch (error) {
            throw new Error(error.name === "AbortError" ? "YouTube preview timed out. Try again." : error.message || "Could not read this YouTube video.");
        }
        let page = {};
        try { page = await readPageMetadata(video.url); } catch { /* The no-key oEmbed result still supplies title and thumbnail. */ }
        const title = String(oembed.title || page.title || "").trim();
        const imageUrl = String(oembed.thumbnail_url || page.imageUrl || "").trim();
        if (!title || !imageUrl) throw new Error("YouTube did not return a public title and thumbnail for this video.");
        return {
            success: true,
            platform,
            url: video.url,
            title: title.slice(0, 180),
            description: String(page.description || "").slice(0, 300),
            imageUrl,
            imageAlt: title.slice(0, 180)
        };
    }

    if (platform === "instagram") {
        const permalink = parseInstagramUrl(url);
        let metadata;
        try { metadata = await readPageMetadata(permalink); }
        catch (error) {
            throw new Error(error.name === "AbortError"
                ? "Instagram preview timed out. The post may block public previews."
                : "Instagram did not allow a public preview for this post. Check that it is public and try again.");
        }
        const title = String(metadata.title || "").trim();
        const description = String(metadata.description || "").trim();
        const imageUrl = String(metadata.imageUrl || "").trim();
        if (!title && !description && !imageUrl) {
            throw new Error("Instagram did not expose a public thumbnail or caption for this post. It may be private or temporarily unavailable.");
        }
        return {
            success: true,
            platform,
            url: permalink,
            title: (title || description || "Instagram post").slice(0, 180),
            description: description.slice(0, 300),
            imageUrl,
            imageAlt: (title || "Instagram post").slice(0, 180)
        };
    }

    throw new Error("Choose Instagram or YouTube media.");
}

export const socialMediaUrlParsers = { parseInstagramUrl, parseYoutubeUrl, readMeta };
