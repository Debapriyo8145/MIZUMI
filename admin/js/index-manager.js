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
const DRAFT_KEY = "mizumiIndexManagerDraft";
const uploadingMediaItems = new WeakSet();
const resolvingMediaItems = new WeakMap();
const mediaResolveTimers = new WeakMap();

function persistDraft() {
    try {
        sessionStorage.setItem(DRAFT_KEY, JSON.stringify({ sections, hero }));
    } catch (error) {
        console.warn("Could not preserve Index Manager draft:", error);
    }
}

function restoreDraft() {
    try {
        const raw = sessionStorage.getItem(DRAFT_KEY);
        if (!raw) return false;
        const draft = JSON.parse(raw);
        if (!draft || !Array.isArray(draft.sections) || !draft.hero || typeof draft.hero !== "object") return false;
        sections = draft.sections;
        hero = draft.hero;
        return true;
    } catch (error) {
        console.warn("Could not restore Index Manager draft:", error);
        return false;
    }
}

const esc = value => String(value ?? "").replace(/[&<>"']/g, char => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
})[char]);

async function request(path, options = {}) {
    const {
        redirectOnAuthError = true,
        ...fetchOptions
    } = options;

    const headers = {
        Accept: "application/json",
        Authorization: "Bearer " + token,
        ...(fetchOptions.headers || {})
    };
    const response = await fetch(API + path, { ...fetchOptions, headers });
    const data = await response.json().catch(() => ({}));

    if (response.status === 401 || response.status === 403) {
        const message = data.message || "Your admin session is no longer authorized. Sign in again to upload this image.";
        if (redirectOnAuthError) {
            sessionStorage.removeItem(TOKEN);
            sessionStorage.removeItem(EMAIL);
            window.location.replace("login.html");
        }
        const error = new Error(message);
        error.status = response.status;
        throw error;
    }

    if (!response.ok || data.success === false) {
        const details = Array.isArray(data.errors) ? data.errors.join(" ") : "";
        throw new Error(data.message ? data.message + (details ? " " + details : "") : "Request failed.");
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

function previewSafeUrl(value) {
    const url = String(value || "").trim();
    if (!url || /^(javascript|data|vbscript):/i.test(url) || url.startsWith("//")) return "#";
    if (/^[a-z][a-z0-9+.-]*:/i.test(url)) {
        try { return new URL(url).protocol === "https:" ? url : "#"; } catch { return "#"; }
    }
    return url;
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
                <div class="index-media-upload-field">
                <span class="index-media-upload-label">Or upload thumbnail image</span>
                    <input type="file" accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp" data-media-upload data-collection="${collection}" data-index="${index}">
                    <small data-media-upload-status role="status">JPG, PNG or WebP · max 5 MB</small>
                </div>
                <div class="index-media-link-resolver">
                    <label>Post or video link<input data-media-field="url" data-collection="${collection}" data-index="${index}" value="${esc(item.url)}" placeholder="${isInstagram ? "Paste an Instagram post or Reel link" : "Paste a YouTube video or Short link"}"></label>
                    <button type="button" data-resolve-media="${collection}" data-index="${index}">Fetch details</button>
                    <small data-media-resolve-status role="status">Paste a link to fill the title, caption and thumbnail.</small>
                </div>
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
            ${renderMediaCollection(section, "instagramItems", "Instagram posts & reels", "Paste a public post or Reel link to fill available title, caption and thumbnail details.")}
            ${renderMediaCollection(section, "youtubeItems", "YouTube videos & Shorts", "Paste a video or Short link to fill its title and thumbnail. Public captions are added when available.")}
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

        output += "</section>";
    });

    $("indexSectionEditor").innerHTML = output;

    document.querySelectorAll("[data-hero-field]").forEach(input =>
        input.addEventListener("input", () => {
            hero[input.dataset.heroField] = input.type === "checkbox" ? input.checked : input.value;
        })
    );
    const heroToggle = document.querySelector('[data-hero-field="isActive"]');
    heroToggle?.addEventListener("change", () => {
        hero.isActive = heroToggle.checked;
    });

    const heroFile = $("indexHeroImage");
    heroFile?.addEventListener("change", uploadHeroImage);

    document.querySelectorAll(".index-edit-card[data-key]:not(.index-social-media-card)").forEach(card => {
        const section = sections.find(item => item.key === card.dataset.key);
        if (!section) return;
        card.querySelectorAll(":scope > .index-fields [data-field]").forEach(input =>
            input.addEventListener("input", () => {
                section[input.dataset.field] = input.value;
            })
        );
        card.querySelectorAll(".index-item").forEach((item, itemIndex) =>
            item.querySelectorAll("[data-field]").forEach(input =>
                input.addEventListener("input", () => {
                    section.items[itemIndex][input.dataset.field] = input.value;
                })
            )
        );
        card.querySelector('[data-field="isActive"]')?.addEventListener("change", event => {
            section.isActive = event.target.checked;
        });
    });

    const socialCard = document.querySelector(".index-social-media-card");
    if (socialCard) {
        const section = sections.find(item => item.key === "socialMedia");
        socialCard.querySelectorAll("[data-social-field]").forEach(input => {
            const update = () => {
                section[input.dataset.socialField] = input.type === "checkbox" ? input.checked : input.value;
            };
            input.addEventListener("input", update);
            input.addEventListener("change", update);
        });

        socialCard.querySelectorAll("[data-media-field]").forEach(input => {
            const update = () => {
                const collection = input.dataset.collection;
                const itemIndex = Number(input.dataset.index);
                const item = section[collection]?.[itemIndex];
                if (item) {
                    item[input.dataset.mediaField] = input.value;

                    if (input.dataset.mediaField === "imageUrl" || input.dataset.mediaField === "url") {
                        updateMediaThumbPreview(collection, itemIndex);
                    }
                    if (input.dataset.mediaField === "url") {
                        clearTimeout(mediaResolveTimers.get(item));
                        if (/^https:\/\/(?:www\.|m\.)?(?:instagram\.com|youtube\.com)\//i.test(input.value.trim()) || /^https:\/\/youtu\.be\//i.test(input.value.trim())) {
                            mediaResolveTimers.set(item, setTimeout(() => resolveMediaLink(collection, item), 700));
                        }
                    }
                }
            };
            input.addEventListener("input", update);
            input.addEventListener("change", update);
        });

        async function resolveMediaLink(collection, item) {
            const itemIndex = section[collection]?.indexOf(item) ?? -1;
            if (itemIndex < 0 || !item.url.trim()) return;
            resolvingMediaItems.get(item)?.abort();
            const controller = new AbortController();
            resolvingMediaItems.set(item, controller);
            const card = socialCard.querySelector(`[data-media-item][data-collection="${collection}"][data-index="${itemIndex}"]`);
            const status = card?.querySelector("[data-media-resolve-status]");
            const button = card?.querySelector("[data-resolve-media]");
            const sourceUrl = item.url.trim();
            if (status) { status.textContent = "Reading public post details…"; status.classList.remove("is-error"); }
            if (button) { button.disabled = true; button.textContent = "Reading…"; }
            try {
                const result = await request("/homepage-content/media-metadata", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ platform: collection === "instagramItems" ? "instagram" : "youtube", url: sourceUrl }),
                    signal: controller.signal,
                    redirectOnAuthError: false
                });
                if (item.url.trim() !== sourceUrl || !section[collection].includes(item)) return;
                item.url = result.url || sourceUrl;
                item.title = result.title || item.title;
                item.description = result.description || "";
                item.imageUrl = result.imageUrl || "";
                item.imageAlt = result.imageAlt || item.title || item.imageAlt;
                for (const [fieldName, value] of Object.entries(item)) {
                    const field = socialCard.querySelector(`[data-media-field="${fieldName}"][data-collection="${collection}"][data-index="${itemIndex}"]`);
                    if (field) field.value = value || "";
                }
                updateMediaThumbPreview(collection, itemIndex);
                persistDraft();
                if (status) { status.textContent = "Details filled from the link. Save homepage changes to publish."; status.classList.remove("is-error"); }
            } catch (error) {
                if (error.name !== "AbortError" && status) {
                    status.textContent = error.message || "Could not read public post details.";
                    status.classList.add("is-error");
                }
            } finally {
                if (resolvingMediaItems.get(item) === controller) resolvingMediaItems.delete(item);
                const currentIndex = section[collection]?.indexOf(item) ?? -1;
                const currentCard = currentIndex < 0 ? null : socialCard.querySelector(`[data-media-item][data-collection="${collection}"][data-index="${currentIndex}"]`);
                const currentButton = currentCard?.querySelector("[data-resolve-media]");
                if (currentButton) { currentButton.disabled = false; currentButton.textContent = "Fetch details"; }
            }
        }

        socialCard.querySelectorAll("[data-resolve-media]").forEach(button => {
            button.addEventListener("click", () => {
                const collection = button.dataset.resolveMedia;
                const item = section[collection]?.[Number(button.dataset.index)];
                if (item) resolveMediaLink(collection, item);
            });
        });

        socialCard.querySelectorAll("[data-media-upload]").forEach(input => {
            input.addEventListener("change", async () => {
                const file = input.files?.[0];
                if (!file) return;
                const collection = input.dataset.collection;
                const itemIndex = Number(input.dataset.index);
                const item = section[collection]?.[itemIndex];
                if (!item) return;
                const status = input.parentElement.querySelector("[data-media-upload-status]");

                if (uploadingMediaItems.has(item)) {
                    status.textContent = "A thumbnail upload is already in progress for this card.";
                    status.classList.add("is-error");
                    return;
                }

                const fileExtension = file.name.split(".").pop()?.toLowerCase();
                const supportedExtensions = ["jpg", "jpeg", "png", "webp"];
                const supportedTypes = [
                    "image/jpeg", "image/jpg", "image/pjpeg", "image/png", "image/webp"
                ];
                const hasSupportedImageType = supportedTypes.includes(file.type);
                const hasDevicePickerType = (!file.type || file.type === "application/octet-stream") &&
                    supportedExtensions.includes(fileExtension);
                if (!hasSupportedImageType && !hasDevicePickerType) {
                    status.textContent = "Choose a JPG, PNG or WebP image.";
                    status.classList.add("is-error");
                    return;
                }
                if (file.size > 5 * 1024 * 1024) {
                    status.textContent = "Image must be 5 MB or smaller.";
                    status.classList.add("is-error");
                    return;
                }

                status.textContent = "Uploading thumbnail…";
                status.classList.remove("is-error");
                uploadingMediaItems.add(item);
                input.disabled = true;
                try {
                    const body = new FormData();
                    body.append("image", file);
                    const result = await request("/homepage-content/media-image", {
                        method: "POST",
                        body,
                        // Keep the editor open on 401/403 so unsaved section
                        // changes are not discarded by an automatic redirect.
                        redirectOnAuthError: false
                    });
                    const currentIndex = section[collection].indexOf(item);
                    if (currentIndex < 0) return;
                    item.imageUrl = result.imageUrl;
                    persistDraft();
                    const currentCard = document.querySelector(
                        `[data-media-item][data-collection="${collection}"][data-index="${currentIndex}"]`
                    );
                    const imageField = currentCard?.querySelector('[data-media-field="imageUrl"]');
                    if (imageField) imageField.value = result.imageUrl;
                    const currentStatus = currentCard?.querySelector("[data-media-upload-status]");
                    if (currentStatus) {
                        currentStatus.textContent = "Thumbnail uploaded. Save homepage changes to publish.";
                        currentStatus.classList.remove("is-error");
                    }
                    updateMediaThumbPreview(collection, currentIndex);
                } catch (error) {
                    const currentIndex = section[collection].indexOf(item);
                    const currentCard = currentIndex < 0 ? null : document.querySelector(
                        `[data-media-item][data-collection="${collection}"][data-index="${currentIndex}"]`
                    );
                    const currentStatus = currentCard?.querySelector("[data-media-upload-status]");
                    const targetStatus = currentStatus || (status.isConnected ? status : null);
                    if (targetStatus) targetStatus.textContent = error.status === 401 || error.status === 403
                        ? (error.message + " Your current edits have been kept on this page. Copy them before refreshing or signing in again.")
                        : (error.message || "Thumbnail upload failed.");
                    targetStatus?.classList.add("is-error");
                } finally {
                    uploadingMediaItems.delete(item);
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
                persistDraft();
                render();
            });
        });

        socialCard.querySelectorAll("[data-remove-media]").forEach(button => {
            button.addEventListener("click", () => {
                const collection = button.dataset.removeMedia;
                const itemIndex = Number(button.dataset.index);
                section[collection].splice(itemIndex, 1);
                persistDraft();
                render();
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
        const recoveredDraft = restoreDraft();
        render();
        if (recoveredDraft) {
            message("Recovered your unsaved Index Manager changes after the page refreshed. Save homepage changes to publish them.");
        }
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
        const result = await request("/homepage-content", {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ sections })
        });
        sections = result.sections || sections;
        sessionStorage.removeItem(DRAFT_KEY);
        render();
        try {
            const heroData = { ...hero };
            ["_id", "createdAt", "updatedAt", "__v"].forEach(key => delete heroData[key]);
            await request("/hero", {
                method: "PUT",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(heroData)
            });
            message("Homepage content saved successfully.");
        } catch (error) {
            message("Homepage sections were saved, but the hero update failed: " + error.message, true);
        }
    } catch (error) {
        message(error.message, true);
    } finally {
        button.disabled = false;
        button.textContent = "Save homepage changes";
    }
}

$("indexSectionEditor").addEventListener("input", persistDraft);
$("indexSectionEditor").addEventListener("change", persistDraft);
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
