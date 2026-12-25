"use strict";

const API = window.MIZUMI_API_BASE_URL + "/specimens";
const token = sessionStorage.getItem("mizumiAdminToken");
if (!token) location.replace("login.html");

const $ = id => document.getElementById(id);
const IMAGE_KEYS = [
    "hero", "gallery2", "gallery3", "gallery4",
    "storySpecies", "storyProfile", "storyCare", "extra"
];
let records = [];
let selectedFiles = new Map();
let objectUrls = new Map();
let lastFocusedElement = null;

const headers = () => ({
    Authorization: "Bearer " + token,
    "Content-Type": "application/json"
});

const money = value => new Intl.NumberFormat("en-IN", {
    style: "currency", currency: "INR", maximumFractionDigits: 0
}).format(Number(value) || 0);

const esc = value => String(value ?? "").replace(/[&<>"']/g, character => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
})[character]);

function imageUrl(value) {
    if (!value) return "";
    try {
        if (/^(blob:|data:)/i.test(value)) return value;
        const origin = new URL(window.MIZUMI_API_BASE_URL).origin;
        return new URL(value, origin).href;
    } catch {
        return "";
    }
}

function message(text, error = false) {
    $("specimenMessage").textContent = text;
    $("specimenMessage").className = "specimen-message" + (error ? " error" : "");
}

async function request(url, options = {}) {
    const response = await fetch(url, {
        credentials: "include",
        ...options,
        headers: { ...headers(), ...(options.headers || {}) }
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok || data.success === false) {
        throw new Error(data.message || "Request failed");
    }
    return data;
}

async function uploadImageToSlot(specimenId, section, file) {
    const form = new FormData();
    form.append("section", section);
    form.append("images", file, file.name);
    const response = await fetch(`${API}/${encodeURIComponent(specimenId)}/images`, {
        method: "POST",
        credentials: "include",
        headers: { Authorization: "Bearer " + token },
        body: form
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok || data.success === false) {
        throw new Error(data.message || "Image upload failed.");
    }
    return data;
}

async function load() {
    try {
        const data = await request(API + "/admin");
        records = Array.isArray(data.specimens) ? data.specimens : [];
        render();
    } catch (error) {
        message(error.message || "Unable to load specimen inventory.", true);
    }
}

function render() {
    $("statTotal").textContent = records.length;
    $("statAvailable").textContent = records.filter(item => item.status === "available").length;
    $("statReserved").textContent = records.filter(item => item.status === "reserved").length;
    $("statSold").textContent = records.filter(item => item.status === "sold").length;

    const query = $("searchSpecimens").value.trim().toLowerCase();
    const status = $("statusFilter").value;
    const list = records.filter(item =>
        (status === "all" || item.status === status) &&
        [item.specimenId, item.title, item.species, item.variety]
            .some(value => String(value || "").toLowerCase().includes(query))
    );

    $("specimenGrid").innerHTML = list.length ? list.map(item => {
        const sections = getImageSections(item);
        const image = imageUrl(sections.hero || item.images?.[0]);
        const imageMarkup = image
            ? `<img src="${esc(image)}" alt="${esc(item.title)}" loading="lazy" decoding="async">`
            : '<div class="specimen-card-no-image" aria-label="No specimen photograph">No specimen photo</div>';
        const filledSlots = IMAGE_KEYS.filter(key => sections[key]).length;
        return `
            <article class="specimen-card">
                ${imageMarkup}
                <div class="specimen-card-body">
                    <div class="specimen-card-top">
                        <span class="specimen-id">${esc(item.specimenId)}</span>
                        <span class="specimen-status ${esc(item.status)}">${esc(item.status)}</span>
                    </div>
                    <h3>${esc(item.title)}</h3>
                    <div class="specimen-meta">
                        ${esc(item.species)}${item.variety ? " · " + esc(item.variety) : ""}${item.grade ? " · " + esc(item.grade) : ""}
                    </div>
                    <div class="specimen-price">${money(item.price)}</div>
                    <p class="specimen-photo-count">${filledSlots}/8 storefront image placements assigned</p>
                    <div class="specimen-actions">
                        <button type="button" data-edit="${esc(item._id)}">Edit details & images</button>
                        <button type="button" data-status="${esc(item._id)}" data-next="${item.status === "available" ? "quarantined" : "available"}">${item.status === "available" ? "Quarantine" : "Set available"}</button>
                        <button type="button" data-publish="${esc(item._id)}">${item.isPublished ? "Unpublish" : "Publish"}</button>
                    </div>
                </div>
            </article>
        `;
    }).join("") : '<p class="specimen-empty">No specimens match this filter.</p>';
}

function getImageSections(specimen = {}) {
    const raw = specimen.imageSections && typeof specimen.imageSections === "object"
        ? specimen.imageSections
        : {};
    const hasAssignments = IMAGE_KEYS.some(key => Boolean(raw[key]));
    const legacy = Array.isArray(specimen.images) ? specimen.images : [];
    return Object.fromEntries(IMAGE_KEYS.map((key, index) => [
        key,
        String(hasAssignments ? (raw[key] || "") : (legacy[index] || ""))
    ]));
}

function clearObjectUrl(key) {
    const previous = objectUrls.get(key);
    if (previous) URL.revokeObjectURL(previous);
    objectUrls.delete(key);
}

function resetImageSelections() {
    for (const key of IMAGE_KEYS) {
        clearObjectUrl(key);
        const fileInput = document.querySelector(`[data-image-file="${key}"]`);
        if (fileInput) fileInput.value = "";
    }
    selectedFiles.clear();
}

function getSlotPreviewSource(key) {
    if (objectUrls.has(key)) return objectUrls.get(key);
    return imageUrl($(`imageUrl-${key}`).value.trim());
}

function setImagePreview(key, source) {
    const image = $(`imagePreview-${key}`);
    const empty = $(`imageEmpty-${key}`);
    const card = document.querySelector(`[data-slot="${key}"]`);
    if (!image || !empty || !card) return;

    if (source) {
        image.src = source;
        image.hidden = false;
        empty.hidden = true;
        card.classList.add("has-image");
    } else {
        image.removeAttribute("src");
        image.hidden = true;
        empty.hidden = false;
        card.classList.remove("has-image");
    }
}

function syncPlacementMap() {
    for (const key of IMAGE_KEYS) {
        const source = getSlotPreviewSource(key);
        setImagePreview(key, source);

        const mapImage = $(`mapImage-${key}`);
        const mapEmpty = $(`mapEmpty-${key}`);
        if (!mapImage || !mapEmpty) continue;
        if (source) {
            mapImage.src = source;
            mapImage.hidden = false;
            mapEmpty.hidden = true;
        } else {
            mapImage.removeAttribute("src");
            mapImage.hidden = true;
            mapEmpty.hidden = false;
        }
    }

    $("mapTitle").textContent = $("title").value.trim() || "Your specimen name";
    $("mapSpecies").textContent = [
        $("species").value.trim(),
        $("variety").value.trim(),
        $("grade").value.trim() ? "Grade " + $("grade").value.trim() : ""
    ].filter(Boolean).join(" · ") || "Species details";
    $("mapPrice").textContent = money($("price").value);
}

function getFormImageSections() {
    return Object.fromEntries(IMAGE_KEYS.map(key => [
        key,
        $("imageUrl-" + key).value.trim()
    ]));
}

function specimenFromForm() {
    const original = records.find(item => item._id === $("recordId").value);
    const imageSections = getFormImageSections();
    IMAGE_KEYS.forEach(key => {
        if (objectUrls.has(key)) imageSections[key] = objectUrls.get(key);
    });

    return {
        specimenId: $("specimenId").value.trim() || "PREVIEW",
        title: $("title").value.trim() || "Your specimen name",
        species: $("species").value.trim(),
        variety: $("variety").value.trim(),
        grade: $("grade").value.trim(),
        sex: $("sex").value,
        size: {
            value: $("sizeValue").value === "" ? null : Number($("sizeValue").value),
            unit: $("sizeUnit").value
        },
        price: Number($("price").value) || 0,
        description: $("description").value.trim(),
        careNotes: $("careNotes").value.trim(),
        imageSections,
        images: IMAGE_KEYS.map(key => imageSections[key]).filter(Boolean),
        status: original?.status || "available"
    };
}

function renderFullPreview() {
    const renderer = window.MIZUMI_SPECIMEN_PRESENTATION;
    if (!renderer || typeof renderer.render !== "function") return;
    try {
        const specimen = specimenFromForm();
        const html = renderer.render(specimen, {
            preview: true,
            imageUrl: value => imageUrl(value) || value || "",
            relatedSpecimens: []
        });
        $("fullSpecimenPreview").innerHTML = html;
        $("fullSpecimenPreview").querySelectorAll("[data-reveal]").forEach(node => node.classList.add("is-visible"));
    } catch (error) {
        console.error("Render specimen preview:", error);
        $("fullSpecimenPreview").innerHTML = '<p class="specimen-preview-error" role="alert">The full preview could not be rendered. Your editor and image selections are still available.</p>';
    }
}

function openFullPreview() {
    renderFullPreview();
    const modal = $("specimenPreviewModal");
    modal.hidden = false;
    modal.classList.add("open");
    $("closeSpecimenPreview").focus();
}

function closeFullPreview() {
    const modal = $("specimenPreviewModal");
    modal.classList.remove("open");
    modal.hidden = true;
    $("previewSpecimenPage").focus();
}

function populateImageSlots(specimen) {
    resetImageSelections();
    const sections = getImageSections(specimen);
    IMAGE_KEYS.forEach(key => {
        $("imageUrl-" + key).value = sections[key] || "";
        setImagePreview(key, imageUrl(sections[key]));
    });
    syncPlacementMap();
}

function openForm(specimen) {
    lastFocusedElement = document.activeElement;
    $("specimenForm").reset();
    resetImageSelections();

    $("recordId").value = specimen?._id || "";
    $("formTitle").textContent = specimen ? "Edit specimen" : "Add specimen";
    $("specimenId").value = specimen?.specimenId || "";
    $("specimenId").readOnly = !!specimen && specimen.status === "sold";
    $("title").value = specimen?.title || "";
    $("species").value = specimen?.species || "";
    $("variety").value = specimen?.variety || "";
    $("grade").value = specimen?.grade || "";
    $("sex").value = specimen?.sex || "unknown";
    $("sizeValue").value = specimen?.size?.value ?? "";
    $("sizeUnit").value = specimen?.size?.unit || "cm";
    $("price").value = specimen?.price ?? "";
    $("acquisitionCost").value = specimen?.acquisitionCost ?? "";
    $("videoUrl").value = specimen?.videoUrl || "";
    $("description").value = specimen?.description || "";
    $("careNotes").value = specimen?.careNotes || "";
    $("internalNotes").value = specimen?.internalNotes || "";
    $("published").checked = !!specimen?.isPublished;
    $("formError").textContent = "";
    $("saveSpecimen").disabled = false;
    $("saveSpecimen").textContent = specimen ? "Save changes" : "Create specimen";

    populateImageSlots(specimen || {});
    $("specimenModal").classList.add("open");
    $("specimenModal").setAttribute("aria-hidden", "false");
    $("title").focus();
}

function closeForm() {
    $("specimenModal").classList.remove("open");
    $("specimenModal").setAttribute("aria-hidden", "true");
    resetImageSelections();
    if (lastFocusedElement?.focus) lastFocusedElement.focus();
}

function installImageSlotEvents() {
    document.querySelectorAll("[data-image-file]").forEach(input => {
        input.addEventListener("change", () => {
            const key = input.dataset.imageFile;
            const file = input.files?.[0];
            clearObjectUrl(key);
            selectedFiles.delete(key);

            if (file) {
                const allowed = ["image/jpeg", "image/png", "image/webp"];
                if (!allowed.includes(file.type)) {
                    input.value = "";
                    $("formError").textContent = "Choose a JPG, PNG or WEBP image for " + key + ".";
                    return;
                }
                if (file.size > 5 * 1024 * 1024) {
                    input.value = "";
                    $("formError").textContent = "Each image must be 5 MB or smaller.";
                    return;
                }
                const objectUrl = URL.createObjectURL(file);
                objectUrls.set(key, objectUrl);
                selectedFiles.set(key, file);
                $("formError").textContent = "";
            }
            syncPlacementMap();
        });
    });

    document.querySelectorAll("[data-image-url]").forEach(input => {
        input.addEventListener("input", () => syncPlacementMap());
        input.addEventListener("change", () => syncPlacementMap());
    });

    document.querySelectorAll("[data-clear-image]").forEach(button => {
        button.addEventListener("click", () => {
            const key = button.dataset.clearImage;
            clearObjectUrl(key);
            selectedFiles.delete(key);
            $("imageFile-" + key).value = "";
            $("imageUrl-" + key).value = "";
            syncPlacementMap();
        });
    });
}

function collectPayload() {
    const imageSections = getFormImageSections();
    return {
        specimenId: $("specimenId").value.trim(),
        title: $("title").value.trim(),
        species: $("species").value.trim(),
        variety: $("variety").value.trim(),
        grade: $("grade").value.trim(),
        sex: $("sex").value,
        size: {
            value: $("sizeValue").value,
            unit: $("sizeUnit").value
        },
        price: $("price").value,
        acquisitionCost: $("acquisitionCost").value,
        imageSections,
        images: IMAGE_KEYS.map(key => imageSections[key]).filter(Boolean),
        videoUrl: $("videoUrl").value.trim(),
        description: $("description").value.trim(),
        careNotes: $("careNotes").value.trim(),
        internalNotes: $("internalNotes").value.trim(),
        isPublished: $("published").checked
    };
}

async function saveSpecimen(event) {
    event.preventDefault();
    $("formError").textContent = "";

    const recordId = $("recordId").value;
    const button = $("saveSpecimen");
    button.disabled = true;
    button.textContent = "Saving…";

    try {
        const saved = await request(recordId ? `${API}/${recordId}` : API, {
            method: recordId ? "PUT" : "POST",
            body: JSON.stringify(collectPayload())
        });
        const specimen = saved.specimen;
        if (!specimen?._id) throw new Error("The specimen was saved, but its record ID was not returned.");

        $("recordId").value = specimen._id;
        $("specimenId").value = specimen.specimenId || $("specimenId").value;
        $("formTitle").textContent = "Edit specimen";
        $("specimenId").readOnly = specimen.status === "sold";

        const uploadErrors = [];
        for (const [key, file] of [...selectedFiles.entries()]) {
            try {
                const result = await uploadImageToSlot(specimen._id, key, file);
                const savedUrl = result.imageSections?.[key];
                if (savedUrl) $("imageUrl-" + key).value = savedUrl;
                clearObjectUrl(key);
                selectedFiles.delete(key);
                $("imageFile-" + key).value = "";
                syncPlacementMap();
            } catch (error) {
                uploadErrors.push(`${key}: ${error.message}`);
            }
        }

        await load();

        if (uploadErrors.length) {
            $("formError").textContent = "Specimen details saved. Some image placements still need uploading: " + uploadErrors.join(" · ");
            message("Specimen saved with some image uploads still pending.", true);
            button.disabled = false;
            button.textContent = "Retry pending uploads";
            return;
        }

        closeForm();
        message(recordId ? "Specimen updated successfully." : "Specimen created successfully.");
    } catch (error) {
        $("formError").textContent = error.message || "Unable to save this specimen.";
    } finally {
        if (!$("specimenModal").classList.contains("open")) {
            button.disabled = false;
        } else if (button.textContent !== "Retry pending uploads") {
            button.disabled = false;
            button.textContent = $("recordId").value ? "Save changes" : "Create specimen";
        }
    }
}

$("newSpecimen").addEventListener("click", () => openForm());
document.querySelectorAll("[data-close]").forEach(element => element.addEventListener("click", closeForm));
$("specimenForm").addEventListener("submit", saveSpecimen);

$("previewSpecimenPage").addEventListener("click", openFullPreview);
$("previewSpecimenPageSecondary").addEventListener("click", openFullPreview);
$("closeSpecimenPreview").addEventListener("click", closeFullPreview);
$("closeSpecimenPreviewBackdrop").addEventListener("click", closeFullPreview);

document.addEventListener("input", event => {
    if (event.target.closest("#specimenForm") &&
        !event.target.matches("[data-image-url]")) {
        syncPlacementMap();
    }
});
document.addEventListener("change", event => {
    if (event.target.closest("#specimenForm") &&
        !event.target.matches("[data-image-file]")) {
        syncPlacementMap();
    }
});

document.addEventListener("keydown", event => {
    if (event.key !== "Escape") return;
    if (!$("specimenPreviewModal").hidden) closeFullPreview();
    else if ($("specimenModal").classList.contains("open")) closeForm();
});

$("specimenGrid").addEventListener("click", async event => {
    const edit = event.target.closest("[data-edit]");
    if (edit) {
        openForm(records.find(item => item._id === edit.dataset.edit));
        return;
    }

    const status = event.target.closest("[data-status]");
    const publish = event.target.closest("[data-publish]");
    try {
        if (status) {
            await request(`${API}/${status.dataset.status}/status`, {
                method: "PATCH",
                body: JSON.stringify({ status: status.dataset.next })
            });
            message("Specimen status updated.");
        } else if (publish) {
            const specimen = records.find(item => item._id === publish.dataset.publish);
            if (!specimen) return;
            await request(`${API}/${specimen._id}`, {
                method: "PUT",
                body: JSON.stringify({ ...specimen, isPublished: !specimen.isPublished })
            });
            message("Publication status updated.");
        } else {
            return;
        }
        await load();
    } catch (error) {
        message(error.message || "Unable to update specimen.", true);
    }
});

$("searchSpecimens").addEventListener("input", render);
$("statusFilter").addEventListener("change", render);
$("logoutButton").addEventListener("click", () => {
    sessionStorage.removeItem("mizumiAdminToken");
    sessionStorage.removeItem("mizumiAdminEmail");
    location.replace("login.html");
});

$("adminEmail").textContent = sessionStorage.getItem("mizumiAdminEmail") || "Administrator";
installImageSlotEvents();
syncPlacementMap();
load();
