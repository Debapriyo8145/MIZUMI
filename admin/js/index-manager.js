"use strict";

const API = window.MIZUMI_API_BASE_URL;
const TOKEN = "mizumiAdminToken";
const EMAIL = "mizumiAdminEmail";
const token = sessionStorage.getItem(TOKEN);
const $ = id => document.getElementById(id);

if (!token) window.location.replace("login.html");
if (sessionStorage.getItem(EMAIL)) $("adminEmail").textContent = sessionStorage.getItem(EMAIL);

let sections = [];
let hero = {};

const esc = value => String(value ?? "").replace(/[&<>"']/g, char => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
})[char]);

async function request(path, options = {}) {
    const headers = {
        Accept: "application/json",
        Authorization: "Bearer " + token,
        ...(options.headers || {})
    };
    const response = await fetch(API + path, { ...options, headers });
    const data = await response.json().catch(() => ({}));

    if (response.status === 401 || response.status === 403) {
        sessionStorage.removeItem(TOKEN);
        sessionStorage.removeItem(EMAIL);
        window.location.replace("login.html");
        throw Error("Admin session expired.");
    }
    if (!response.ok || data.success === false) {
        const details = Array.isArray(data.errors) ? data.errors.join(" ") : "";
        throw Error(data.message ? data.message + (details ? " " + details : "") : "Request failed.");
    }
    return data;
}

function message(text, error = false) {
    const node = $("indexManagerMessage");
    node.textContent = text;
    node.className = "index-message" + (error ? " error" : "");
    node.hidden = false;
}

function field(label, key, value, multiline = false) {
    return `<label>${esc(label)}${multiline
        ? `<textarea rows="3" data-field="${esc(key)}">${esc(value)}</textarea>`
        : `<input data-field="${esc(key)}" value="${esc(value)}">`}</label>`;
}

function previewMarkup(key, target) {
    return `
        <div class="index-live-preview">
            <div class="index-preview-heading">
                <strong>LIVE PREVIEW</strong>
                <span>Reflects your current edits</span>
            </div>
            <iframe loading="lazy" title="Homepage section preview"
                data-preview-key="${esc(key)}" data-preview-target="${esc(target)}"
                src="../index.html#${encodeURIComponent(target)}"></iframe>
            <div class="index-preview-disabled" hidden>Section is disabled on the live homepage</div>
        </div>`;
}

function previewSafeUrl(value) {
    const url = String(value || "").trim();
    if (!url || /^(javascript|data|vbscript):/i.test(url) || url.startsWith("//")) return "#";
    if (/^[a-z][a-z0-9+.-]*:/i.test(url)) {
        try { return new URL(url).protocol === "https:" ? url : "#"; } catch { return "#"; }
    }
    return url;
}

function syncSocialPreview(root, data) {
    const doc = root.ownerDocument;
    const instagramBlock = doc.getElementById("homeInstagramBlock");
    const youtubeBlock = doc.getElementById("homeYoutubeBlock");
    if (!instagramBlock || !youtubeBlock) return;

    const igItems = Array.isArray(data.instagramItems) ? data.instagramItems : [];
    const ytItems = Array.isArray(data.youtubeItems) ? data.youtubeItems : [];
    const showInstagram = data.isActive !== false && data.instagramActive !== false && igItems.length > 0;
    const showYoutube = data.isActive !== false && data.youtubeActive !== false && ytItems.length > 0;

    instagramBlock.hidden = !showInstagram;
    youtubeBlock.hidden = !showYoutube;
    root.hidden = !showInstagram && !showYoutube;

    const set = (selector, value) => {
        const node = root.querySelector(selector);
        if (node && value !== undefined) node.textContent = value;
    };
    set("#homeInstagramEyebrow", data.instagramEyebrow || "FROM OUR INSTAGRAM");
    set("#homeInstagramHeading", data.instagramHeading || "Straight from our tanks, every day");
    set("#homeInstagramDescription", data.instagramDescription || "");
    set("#homeYoutubeEyebrow", data.youtubeEyebrow || "ON OUR YOUTUBE");
    set("#homeYoutubeHeading", data.youtubeHeading || "Watch the fish, before they swim home");
    set("#homeYoutubeDescription", data.youtubeDescription || "");

    const setButton = (selector, text, url) => {
        const button = root.querySelector(selector);
        if (!button) return;
        button.hidden = !url || previewSafeUrl(url) === "#";
        if (!button.hidden) button.href = previewSafeUrl(url);
        const label = button.querySelector("span");
        if (label) label.textContent = text || "Visit channel";
    };
    setButton("#homeInstagramButton", data.instagramButtonText, data.instagramButtonUrl);
    setButton("#homeYoutubeButton", data.youtubeButtonText, data.youtubeButtonUrl);

    const renderItems = (items, type) => items.slice(0, 12).map(item => {
        const href = previewSafeUrl(item.url);
        const image = previewSafeUrl(item.imageUrl);
        if (!item.title || href === "#" || image === "#") return "";
        if (type === "instagram") {
            return `<a class="home-instagram-card" href="${esc(href)}" target="_blank" rel="noopener noreferrer">
                <img src="${esc(image)}" alt="${esc(item.imageAlt || item.title)}">
                <span class="home-instagram-card-overlay"><i class="fa-brands fa-instagram"></i><strong>${esc(item.title)}</strong><small>${esc(item.description || "")}</small></span>
            </a>`;
        }
        return `<a class="home-youtube-card" href="${esc(href)}" target="_blank" rel="noopener noreferrer">
            <span class="home-youtube-thumb"><img src="${esc(image)}" alt="${esc(item.imageAlt || item.title)}"><span class="home-youtube-play"><i class="fa-brands fa-youtube"></i></span></span>
            <span class="home-youtube-card-copy"><strong>${esc(item.title)}</strong><small>${esc(item.description || "")}</small></span>
        </a>`;
    }).join("");

    const instagramCards = doc.getElementById("homeInstagramCards");
    const youtubeCards = doc.getElementById("homeYoutubeCards");
    if (instagramCards) instagramCards.innerHTML = renderItems(igItems, "instagram");
    if (youtubeCards) youtubeCards.innerHTML = renderItems(ytItems, "youtube");

    const disabled = root.parentElement.querySelector(".index-preview-disabled");
    if (disabled) disabled.hidden = data.isActive !== false;
}

function syncPreview(key) {
    const frame = document.querySelector('[data-preview-key="' + key + '"]');
    if (!frame) return;
    let doc;
    try { doc = frame.contentDocument; } catch { return; }
    if (!doc) return;

    const ids = {
        hero: "homepageHero", benefits: "homeBenefits", categories: "categories",
        featureBanner: "homeFeatureBanner", fish: "fish", essentials: "essentials",
        plants: "aquatic-plants", hardscape: "hardscape", orderProcess: "order-process",
        storeLocation: "storeLocation", services: "services", cta: "homeCta",
        socialMedia: "homeSocialShowcase"
    };
    const root = doc.getElementById(ids[key]);
    const data = key === "hero" ? hero : sections.find(section => section.key === key);
    if (!root || !data) return;

    if (key === "socialMedia") {
        syncSocialPreview(root, data);
        return;
    }

    root.hidden = false;
    root.style.display = "";
    root.style.opacity = data.isActive === false ? "0.35" : "1";
    const put = (selector, value) => {
        const node = root.querySelector(selector);
        if (node && value !== undefined) node.textContent = value;
    };

    if (key === "hero") {
        put("#heroEyebrow", data.eyebrow);
        put("#heroHeading", data.heading);
        put("#heroDescription", data.description);
        put("#heroNote", data.heroNote);
        [["#heroPrimaryButton", "primaryButtonText", "primaryButtonUrl"],
         ["#heroSecondaryButton", "secondaryButtonText", "secondaryButtonUrl"]].forEach(([selector, textKey, urlKey]) => {
            const anchor = root.querySelector(selector);
            if (anchor) {
                if (data[textKey] !== undefined) anchor.textContent = data[textKey];
                if (data[urlKey] !== undefined) anchor.href = previewSafeUrl(data[urlKey]);
            }
        });
        if (data.imageUrl) root.style.backgroundImage = "url(" + JSON.stringify(data.imageUrl) + ")";
    } else {
        const heading = ["fish", "essentials", "plants", "hardscape"].includes(key)
            ? ".section-topline h2" : key === "orderProcess" ? ".order-process-heading h2"
                : key === "services" ? ".section-heading h2" : "h2";
        const eyebrow = ["fish", "essentials", "plants", "hardscape"].includes(key)
            ? ".section-topline .eyebrow" : key === "orderProcess" ? ".order-process-heading .eyebrow"
                : key === "services" ? ".section-heading .eyebrow" : ".eyebrow";
        const description = ["fish", "essentials", "plants", "hardscape"].includes(key)
            ? ".section-topline p" : key === "orderProcess" ? ".order-process-heading p"
                : key === "services" ? ".section-heading p" : "p";
        put(heading, data.heading);
        put(eyebrow, data.eyebrow);
        put(description, data.description);

        if (Array.isArray(data.items)) {
            const selector = {
                benefits: ".benefit", categories: ".category-card",
                orderProcess: ".order-process-step", services: ".service-card"
            }[key];
            if (selector) root.querySelectorAll(selector).forEach((card, index) => {
                const item = data.items[index];
                if (!item) return;
                const title = card.querySelector("strong,h3");
                const detail = card.querySelector(key === "categories" ? "span" : "small,p");
                const image = card.querySelector("img");
                const anchor = card.matches("a") ? card : card.querySelector("a");
                if (title && item.title !== undefined) title.textContent = item.title;
                if (detail && item.description !== undefined) detail.textContent = item.description;
                if (image && item.imageUrl) image.src = item.imageUrl;
                if (image && item.imageAlt) image.alt = item.imageAlt;
                if (anchor) {
                    if (item.url) anchor.href = previewSafeUrl(item.url);
                    if (item.buttonUrl) anchor.href = previewSafeUrl(item.buttonUrl);
                    if (item.buttonText) anchor.textContent = item.buttonText;
                }
            });
        }

        const anchor = root.querySelector("a");
        if (anchor) {
            if (data.buttonText !== undefined) anchor.textContent = data.buttonText;
            if (data.buttonUrl !== undefined) anchor.href = previewSafeUrl(data.buttonUrl);
        }
    }

    const badge = frame.parentElement.querySelector(".index-preview-disabled");
    if (badge) badge.hidden = data.isActive !== false;
}

function preparePreview(frame) {
    try {
        const doc = frame.contentDocument;
        if (!doc) return;
        const target = doc.getElementById(frame.dataset.previewTarget);
        if (!target) return;
        Array.from(doc.body.children).forEach(node => {
            if (node.tagName !== "MAIN") node.style.display = "none";
        });
        const main = doc.querySelector("body > main");
        if (!main) return;
        Array.from(main.children).forEach(node => {
            if (node !== target) node.style.display = "none";
        });
        doc.body.style.margin = "0";
        doc.body.style.padding = "0";
        main.style.margin = "0";
        main.style.padding = "0";
        target.hidden = false;
        target.style.display = "";
        target.style.margin = "0";
        frame.style.height = Math.min(Math.max(target.scrollHeight + 12, 220), 760) + "px";
        syncPreview(frame.dataset.previewKey);
    } catch (error) {
        console.warn("Preview setup failed", error);
    }
}

function getYoutubeThumbnail(value) {
    try {
        const url = new URL(String(value || "").trim());
        let id = "";
        if (url.hostname === "youtu.be") id = url.pathname.split("/").filter(Boolean)[0] || "";
        else if (/(^|\.)youtube\.com$/i.test(url.hostname)) {
            id = url.searchParams.get("v") || "";
            if (!id) {
                const parts = url.pathname.split("/").filter(Boolean);
                if (["shorts", "embed", "live"].includes(parts[0])) id = parts[1] || "";
            }
        }
        return /^[A-Za-z0-9_-]{11}$/.test(id)
            ? `https://img.youtube.com/vi/${id}/hqdefault.jpg`
            : "";
    } catch {
        return "";
    }
}

function updateMediaThumbPreview(collection, index) {
    const section = sections.find(item => item.key === "socialMedia");
    const imageUrl = section?.[collection]?.[index]?.imageUrl || "";
    const card = document.querySelector(`[data-media-item][data-collection="${collection}"][data-index="${index}"]`);
    const image = card?.querySelector("[data-media-thumb]");
    const empty = card?.querySelector("[data-media-thumb-empty]");
    if (!image || !empty) return;
    if (imageUrl) {
        image.src = previewSafeUrl(imageUrl);
        image.hidden = previewSafeUrl(imageUrl) === "#";
        empty.hidden = !image.hidden;
    } else {
        image.removeAttribute("src");
        image.hidden = true;
        empty.hidden = false;
    }
}

function renderMediaCollection(section, collection, label, description) {
    const items = Array.isArray(section[collection]) ? section[collection] : [];
    const isInstagram = collection === "instagramItems";
    const feedLabel = isInstagram ? "INSTAGRAM POST / REEL" : "YOUTUBE VIDEO";
    const itemFields = items.map((item, index) => `
        <article class="index-media-item" data-media-item data-collection="${collection}" data-index="${index}">
            <div class="index-media-item-heading">
                <strong>${feedLabel} ${String(index + 1).padStart(2, "0")}</strong>
                <button type="button" class="index-media-remove" data-remove-media="${collection}" data-index="${index}" aria-label="Remove ${feedLabel.toLowerCase()} ${index + 1}">Remove</button>
            </div>
            <div class="index-media-item-grid">
                <label>Card title<input data-media-field="title" data-collection="${collection}" data-index="${index}" value="${esc(item.title)}" placeholder="e.g. New Goldfish arrival"></label>
                <label>Thumbnail image URL<input data-media-field="imageUrl" data-collection="${collection}" data-index="${index}" value="${esc(item.imageUrl)}" placeholder="https://…"></label>
                <label class="index-media-upload-field">Or upload thumbnail<input type="file" accept="image/jpeg,image/png,image/webp" data-media-upload data-collection="${collection}" data-index="${index}"><small data-media-upload-status>JPG, PNG or WebP · max 5 MB</small></label>
                <label>Destination URL<input data-media-field="url" data-collection="${collection}" data-index="${index}" value="${esc(item.url)}" placeholder="${isInstagram ? "Instagram post or reel URL" : "YouTube video URL"}"></label>
                <label>Image alt text<input data-media-field="imageAlt" data-collection="${collection}" data-index="${index}" value="${esc(item.imageAlt)}" placeholder="Describe the image"></label>
                <label class="wide">Short caption (optional)<textarea rows="2" data-media-field="description" data-collection="${collection}" data-index="${index}" placeholder="A short caption shown below or over the thumbnail">${esc(item.description)}</textarea></label>
            </div>
            <div class="index-media-thumb-preview">
                <img data-media-thumb alt="Thumbnail preview" src="${esc(item.imageUrl)}" ${item.imageUrl ? "" : "hidden"}>
                <span data-media-thumb-empty ${item.imageUrl ? "hidden" : ""}>Thumbnail preview appears here</span>
            </div>
            <div class="index-media-item-hint">${isInstagram
                ? "Displays as a vertical reel/post card. Clicking opens the Instagram post in a new tab."
                : "Displays as a landscape video thumbnail with a play icon. Clicking opens the YouTube video in a new tab."}</div>
        </article>
    `).join("");

    return `
        <section class="index-media-collection">
            <header>
                <div><h3>${label}</h3><p>${description}</p></div>
                <span>${items.length}/12</span>
            </header>
            ${itemFields || '<p class="index-media-empty">No cards added yet. Add your first media item below.</p>'}
            <button type="button" class="index-media-add" data-add-media="${collection}" ${items.length >= 12 ? "disabled" : ""}>
                <i class="fa-solid fa-plus" aria-hidden="true"></i> Add ${isInstagram ? "Instagram post / reel" : "YouTube video"}
            </button>
        </section>`;
}

function renderSocialMediaSection(section, index) {
    let output = `
        <section class="index-edit-card index-social-media-card" data-key="socialMedia">
            <header>
                <div><small>SECTION ${String(index + 1).padStart(2, "0")}</small><h2>INSTAGRAM &amp; YOUTUBE SHOWCASE</h2></div>
                <label class="index-toggle"><input type="checkbox" data-social-field="isActive" ${section.isActive !== false ? "checked" : ""}> Show section</label>
            </header>
            <div class="index-fields">
                <label class="index-toggle"><input type="checkbox" data-social-field="instagramActive" ${section.instagramActive !== false ? "checked" : ""}> Show Instagram feed</label>
                <label class="index-toggle"><input type="checkbox" data-social-field="youtubeActive" ${section.youtubeActive !== false ? "checked" : ""}> Show YouTube feed</label>
                <label>Instagram eyebrow<input data-social-field="instagramEyebrow" value="${esc(section.instagramEyebrow)}"></label>
                <label>Instagram heading<input data-social-field="instagramHeading" value="${esc(section.instagramHeading)}"></label>
                <label class="wide">Instagram description<textarea rows="2" data-social-field="instagramDescription">${esc(section.instagramDescription)}</textarea></label>
                <label>Instagram button text<input data-social-field="instagramButtonText" value="${esc(section.instagramButtonText)}"></label>
                <label>Instagram profile URL<input data-social-field="instagramButtonUrl" value="${esc(section.instagramButtonUrl)}" placeholder="https://www.instagram.com/…"></label>
                <label>YouTube eyebrow<input data-social-field="youtubeEyebrow" value="${esc(section.youtubeEyebrow)}"></label>
                <label>YouTube heading<input data-social-field="youtubeHeading" value="${esc(section.youtubeHeading)}"></label>
                <label class="wide">YouTube description<textarea rows="2" data-social-field="youtubeDescription">${esc(section.youtubeDescription)}</textarea></label>
                <label>YouTube button text<input data-social-field="youtubeButtonText" value="${esc(section.youtubeButtonText)}"></label>
                <label>YouTube channel URL<input data-social-field="youtubeButtonUrl" value="${esc(section.youtubeButtonUrl)}" placeholder="https://www.youtube.com/@…"></label>
            </div>
            ${renderMediaCollection(section, "instagramItems", "Instagram posts & reels", "Add the thumbnail and destination link for each post or reel.")}
            ${renderMediaCollection(section, "youtubeItems", "YouTube videos", "Add the video thumbnail and the direct YouTube watch URL for each video.")}
            ${previewMarkup("socialMedia", "homeSocialShowcase")}
        </section>`;
    return output;
}

function render() {
    let output = `
        <section class="index-edit-card" data-hero>
            <header><div><small>SECTION 01</small><h2>HOMEPAGE HERO</h2></div>
            <label class="index-toggle"><input type="checkbox" data-hero-field="isActive" ${hero.isActive !== false ? "checked" : ""}> Show section</label></header>
            <div class="index-fields">`;

    for (const [label, key, multiline] of [
        ["Eyebrow", "eyebrow", false], ["Heading", "heading", true],
        ["Description", "description", true], ["Primary button text", "primaryButtonText", false],
        ["Primary button URL", "primaryButtonUrl", false], ["Secondary button text", "secondaryButtonText", false],
        ["Secondary button URL", "secondaryButtonUrl", false], ["Hero note", "heroNote", false],
        ["Background image URL", "imageUrl", false], ["Image position X (0–100)", "imagePositionX", false],
        ["Image position Y (0–100)", "imagePositionY", false], ["Overlay opacity (0–100)", "overlayOpacity", false]
    ]) {
        output += field(label, key, hero[key], multiline).replaceAll("data-field=", "data-hero-field=");
    }

    output += `
            </div>
            <div class="index-hero-upload">
                <label for="indexHeroImage">Upload replacement hero image (JPG, PNG or WebP · max 8 MB)</label>
                <input type="file" id="indexHeroImage" accept="image/jpeg,image/png,image/webp">
                <span id="indexHeroUploadStatus" role="status"></span>
            </div>
            <p class="index-hint">Hero image position and overlay settings can be edited above.</p>
            ${previewMarkup("hero", "homepageHero")}
        </section>`;

    sections.forEach((section, index) => {
        if (section.key === "socialMedia") {
            output += renderSocialMediaSection(section, index);
            return;
        }

        output += `
            <section class="index-edit-card" data-key="${esc(section.key)}">
                <header><div><small>SECTION ${String(index + 2).padStart(2, "0")}</small><h2>${esc(section.label || section.key)}</h2></div>
                <label class="index-toggle"><input type="checkbox" data-field="isActive" ${section.isActive !== false ? "checked" : ""}> Show section</label></header>
                <div class="index-fields">`;

        for (const [label, key, multiline] of [
            ["Eyebrow", "eyebrow", false], ["Heading", "heading", true],
            ["Description", "description", true], ["Button text", "buttonText", false],
            ["Button URL", "buttonUrl", false]
        ]) {
            if (section[key] !== undefined) output += field(label, key, section[key], multiline);
        }

        output += "</div>";

        if (Array.isArray(section.items)) {
            output += '<div class="index-items"><h3>Section content items</h3>';
            section.items.forEach((item, itemIndex) => {
                output += `<article class="index-item"><h4>Item ${itemIndex + 1}</h4><div class="index-fields">`;
                for (const [label, key, multiline] of [
                    ["Title", "title", false], ["Description", "description", true],
                    ["Image URL", "imageUrl", false], ["Image alt text", "imageAlt", false],
                    ["Link URL", "url", false], ["Button text", "buttonText", false],
                    ["Button URL", "buttonUrl", false]
                ]) {
                    if (item[key] !== undefined) output += field(label, key, item[key], multiline);
                }
                output += "</div></article>";
            });
            output += "</div>";
        }

        const previewIds = {
            benefits: "homeBenefits", categories: "categories", featureBanner: "homeFeatureBanner",
            fish: "fish", essentials: "essentials", plants: "aquatic-plants", hardscape: "hardscape",
            orderProcess: "order-process", storeLocation: "storeLocation", services: "services", cta: "homeCta"
        };
        output += previewMarkup(section.key, previewIds[section.key] || section.key) + "</section>";
    });

    $("indexSectionEditor").innerHTML = output;

    document.querySelectorAll("[data-preview-key]").forEach(frame =>
        frame.addEventListener("load", () => preparePreview(frame))
    );

    document.querySelectorAll("[data-hero-field]").forEach(input =>
        input.addEventListener("input", () => {
            hero[input.dataset.heroField] = input.type === "checkbox" ? input.checked : input.value;
            syncPreview("hero");
        })
    );
    const heroToggle = document.querySelector('[data-hero-field="isActive"]');
    heroToggle?.addEventListener("change", () => {
        hero.isActive = heroToggle.checked;
        syncPreview("hero");
    });

    const heroFile = $("indexHeroImage");
    heroFile?.addEventListener("change", uploadHeroImage);

    document.querySelectorAll(".index-edit-card[data-key]:not(.index-social-media-card)").forEach(card => {
        const section = sections.find(item => item.key === card.dataset.key);
        if (!section) return;
        card.querySelectorAll(":scope > .index-fields [data-field]").forEach(input =>
            input.addEventListener("input", () => {
                section[input.dataset.field] = input.value;
                syncPreview(section.key);
            })
        );
        card.querySelectorAll(".index-item").forEach((item, itemIndex) =>
            item.querySelectorAll("[data-field]").forEach(input =>
                input.addEventListener("input", () => {
                    section.items[itemIndex][input.dataset.field] = input.value;
                    syncPreview(section.key);
                })
            )
        );
        card.querySelector('[data-field="isActive"]')?.addEventListener("change", event => {
            section.isActive = event.target.checked;
            syncPreview(section.key);
        });
    });

    const socialCard = document.querySelector(".index-social-media-card");
    if (socialCard) {
        const section = sections.find(item => item.key === "socialMedia");
        socialCard.querySelectorAll("[data-social-field]").forEach(input => {
            const update = () => {
                section[input.dataset.socialField] = input.type === "checkbox" ? input.checked : input.value;
                syncPreview("socialMedia");
            };
            input.addEventListener("input", update);
            input.addEventListener("change", update);
        });

        socialCard.querySelectorAll("[data-media-field]").forEach(input => {
            const update = () => {
                const collection = input.dataset.collection;
                const itemIndex = Number(input.dataset.index);
                if (section[collection]?.[itemIndex]) {
                    section[collection][itemIndex][input.dataset.mediaField] = input.value;

                    if (collection === "youtubeItems" && input.dataset.mediaField === "url" &&
                        !section[collection][itemIndex].imageUrl) {
                        const thumbnail = getYoutubeThumbnail(input.value);
                        if (thumbnail) {
                            section[collection][itemIndex].imageUrl = thumbnail;
                            const thumbnailInput = socialCard.querySelector(
                                `[data-media-field="imageUrl"][data-collection="${collection}"][data-index="${itemIndex}"]`
                            );
                            if (thumbnailInput) thumbnailInput.value = thumbnail;
                        }
                    }

                    if (input.dataset.mediaField === "imageUrl" || input.dataset.mediaField === "url") {
                        updateMediaThumbPreview(collection, itemIndex);
                    }
                    syncPreview("socialMedia");
                }
            };
            input.addEventListener("input", update);
            input.addEventListener("change", update);
        });

        socialCard.querySelectorAll("[data-media-upload]").forEach(input => {
            input.addEventListener("change", async () => {
                const file = input.files?.[0];
                if (!file) return;
                const collection = input.dataset.collection;
                const itemIndex = Number(input.dataset.index);
                const status = input.parentElement.querySelector("[data-media-upload-status]");

                if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
                    status.textContent = "Choose a JPG, PNG or WebP image.";
                    return;
                }
                if (file.size > 5 * 1024 * 1024) {
                    status.textContent = "Image must be 5 MB or smaller.";
                    return;
                }

                status.textContent = "Uploading thumbnail…";
                input.disabled = true;
                try {
                    const body = new FormData();
                    body.append("image", file);
                    const result = await request("/homepage-content/media-image", {
                        method: "POST",
                        body
                    });
                    section[collection][itemIndex].imageUrl = result.imageUrl;
                    const imageField = socialCard.querySelector(
                        `[data-media-field="imageUrl"][data-collection="${collection}"][data-index="${itemIndex}"]`
                    );
                    if (imageField) imageField.value = result.imageUrl;
                    status.textContent = "Thumbnail uploaded. Save homepage changes to publish.";
                    updateMediaThumbPreview(collection, itemIndex);
                    syncPreview("socialMedia");
                } catch (error) {
                    status.textContent = error.message || "Thumbnail upload failed.";
                } finally {
                    input.disabled = false;
                    input.value = "";
                }
            });
        });

        socialCard.querySelectorAll("[data-add-media]").forEach(button => {
            button.addEventListener("click", () => {
                const collection = button.dataset.addMedia;
                if (!Array.isArray(section[collection])) section[collection] = [];
                if (section[collection].length >= 12) return;
                section[collection].push({ title: "", description: "", imageUrl: "", imageAlt: "", url: "", tag: "" });
                render();
                syncPreview("socialMedia");
            });
        });

        socialCard.querySelectorAll("[data-remove-media]").forEach(button => {
            button.addEventListener("click", () => {
                const collection = button.dataset.removeMedia;
                const itemIndex = Number(button.dataset.index);
                section[collection].splice(itemIndex, 1);
                render();
                syncPreview("socialMedia");
            });
        });
    }
}

async function uploadHeroImage(event) {
    const file = event.target.files?.[0];
    if (!file) return;
    const status = $("indexHeroUploadStatus");
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > 8 * 1024 * 1024) {
        status.textContent = "Choose a JPG, PNG or WebP image under 8 MB.";
        event.target.value = "";
        return;
    }
    status.textContent = "Uploading image…";
    try {
        const body = new FormData();
        body.append("image", file);
        const result = await request("/hero/image", { method: "POST", body });
        hero = result.hero || hero;
        hero.imageUrl = result.imageUrl || hero.imageUrl;
        status.textContent = "Hero image uploaded. Save homepage changes to publish the other edits.";
        render();
        message("Hero image uploaded successfully.");
    } catch (error) {
        status.textContent = error.message;
        message(error.message, true);
    }
}

async function load() {
    try {
        const [content, heroResult] = await Promise.all([
            request("/homepage-content"),
            request("/hero")
        ]);
        sections = content.sections || [];
        hero = heroResult.hero || {};
        render();
    } catch (error) {
        $("indexSectionEditor").textContent = error.message;
        message(error.message, true);
    }
}

async function save() {
    const button = $("saveIndexContent");
    button.disabled = true;
    button.textContent = "Saving…";
    try {
        const heroData = { ...hero };
        ["_id", "createdAt", "updatedAt", "__v"].forEach(key => delete heroData[key]);
        await request("/hero", {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(heroData)
        });

        const result = await request("/homepage-content", {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ sections })
        });
        sections = result.sections || sections;
        message("Homepage content saved successfully.");
        render();
    } catch (error) {
        message(error.message, true);
    } finally {
        button.disabled = false;
        button.textContent = "Save homepage changes";
    }
}

$("saveIndexContent").addEventListener("click", save);
$("logoutButton").addEventListener("click", () => {
    sessionStorage.removeItem(TOKEN);
    sessionStorage.removeItem(EMAIL);
    window.location.replace("login.html");
});
$("mobileMenuButton").addEventListener("click", () => $("adminSidebar").classList.toggle("open"));
document.querySelectorAll(".sidebar-group-toggle").forEach(button =>
    button.addEventListener("click", () => {
        const group = button.closest(".sidebar-group");
        const open = group.classList.toggle("is-open");
        button.setAttribute("aria-expanded", String(open));
    })
);

load();
