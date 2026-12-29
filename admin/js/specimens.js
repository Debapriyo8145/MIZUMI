"use strict";

const API = window.MIZUMI_API_BASE_URL + "/specimens";
const SHIPPING_API = API.replace(/\/specimens\/?$/, "/shipping");
const token = sessionStorage.getItem("mizumiAdminToken");
if (!token) location.replace("login.html");

const $ = id => document.getElementById(id);
const IMAGE_KEYS = [
    "hero", "gallery2", "gallery3", "gallery4", "storySpecies", "storyProfile", "storyCare", "extra", "gallery5"
];
let records = [];
let shippingSettings = {};
let selectedFiles = new Map();
let objectUrls = new Map();
let lastFocusedElement = null;
let cropSession = null;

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

function livePackagingProfiles() {
    return (Array.isArray(shippingSettings.packagingProfiles) ? shippingSettings.packagingProfiles : [])
        .filter(profile =>
            profile.profileType === "live_aquatic" &&
            profile.enabled !== false &&
            Number(profile.maxGrossWeightKg) > 0 &&
            Number.isInteger(Number(profile.maxItems)) &&
            Number(profile.maxItems) > 0
        );
}

function renderShippingProfiles() {
    const target = $("shippingProfilesReadiness");
    if (!target) return;
    const profiles = livePackagingProfiles();
    if (!profiles.length) {
        target.textContent = "No usable live-aquatic carton profile is configured. Add an enabled profile with a positive maximum gross weight and item capacity in Shipping Settings before accepting an automatic shipping estimate.";
        target.classList.add("is-warning");
        return;
    }
    target.classList.remove("is-warning");
    target.textContent = "Automatic carton selection is available. " + profiles.map(profile =>
        `${profile.name || profile.profileId}: ${profile.lengthCm} × ${profile.widthCm} × ${profile.heightCm} cm · up to ${profile.maxGrossWeightKg} kg gross · ${profile.maxItems} item(s)`
    ).join("  |  ");
}

function updateSpecimenShippingUI() {
    const live = $("specimenShippingType").value === "live_aquatic";
    $("specimenShippingWeightWrap").hidden = !live;
    $("specimenShippingWeightKg").disabled = !live;
    $("specimenShippingWeightKg").required = live;
    $("specimenAirOnlyWrap").hidden = !live;
    $("specimenRequiresAirOnly").disabled = !live;
    if (!live) $("specimenRequiresAirOnly").checked = false;
    $("shippingProfilesReadiness").hidden = !live;
}

async function load() {
    try {
        const [data, shippingData] = await Promise.all([
            request(API + "/admin"),
            request(SHIPPING_API).catch(error => {
                console.warn("Shipping settings unavailable in specimen editor:", error);
                return null;
            })
        ]);
        records = Array.isArray(data.specimens) ? data.specimens : [];
        shippingSettings = shippingData?.settings || {};
        renderShippingProfiles();
        updateSpecimenShippingUI();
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
            <p class="specimen-photo-count">${filledSlots}/9 storefront image placements assigned</p>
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
    const preview = card.querySelector(".specimen-slot-preview");
    if (preview) preview.style.aspectRatio = getCropAspect(key) + " / 1";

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
        videoUrl: $("videoUrl").value.trim(),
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
        setSlotStatus(
            key,
            sections[key] ? "Saved image assigned · choose a new image to replace it." : "No image selected."
        );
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
    const shipping = specimen?.shipping || {};
    $("specimenShippingType").value = ["live_aquatic", "manual_quote"].includes(shipping.shippingType)
        ? shipping.shippingType
        : "live_aquatic";
    $("specimenShippingWeightKg").value = shipping.packageWeightKg ?? "";
    $("specimenRequiresAirOnly").checked = shipping.requiresAirOnly === true;
    updateSpecimenShippingUI();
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

function setSlotStatus(key, text, isError = false) {
    const status = $("imageStatus-" + key);
    if (!status) return;
    status.textContent = text;
    status.classList.toggle("is-error", isError);
}

function getCropAspect(key) {
    const assignments = getFormImageSections();
    if (key === "hero") {
        const galleryKeys = ["hero", "gallery2", "gallery3", "gallery4", "gallery5"];
        const filledCount = galleryKeys.filter(imageKey => assignments[imageKey] || selectedFiles.has(imageKey)).length;
        const visibleCount = filledCount + (assignments[key] || selectedFiles.has(key) ? 0 : 1);
        return visibleCount >= 3 ? 0.58 : 1;
    }
    if (key.startsWith("gallery")) return 1;
    if (key.startsWith("story")) return 1.45;
    return 0.95;
}

function centerCropImage() {
    if (!cropSession) return;
    const { canvas, image, zoom } = cropSession;
    const width = canvas.getBoundingClientRect().width;
    const height = canvas.getBoundingClientRect().height;
    if (!width || !height) return;
    const scale = Math.max(width / image.naturalWidth, height / image.naturalHeight) * zoom;
    cropSession.offsetX = (width - image.naturalWidth * scale) / 2;
    cropSession.offsetY = (height - image.naturalHeight * scale) / 2;
}

function drawCropPreview() {
    if (!cropSession) return;
    const { canvas, image, aspect, zoom } = cropSession;
    const bounds = canvas.getBoundingClientRect();
    const width = bounds.width;
    const height = bounds.height;
    if (!width || !height) return;
    const scale = Math.max(width / image.naturalWidth, height / image.naturalHeight) * zoom;
    const drawWidth = image.naturalWidth * scale;
    const drawHeight = image.naturalHeight * scale;
    cropSession.scale = scale;
    cropSession.offsetX = Math.max(width - drawWidth, Math.min(0, cropSession.offsetX));
    cropSession.offsetY = Math.max(height - drawHeight, Math.min(0, cropSession.offsetY));
    const context = canvas.getContext("2d");
    const ratio = window.devicePixelRatio || 1;
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    context.clearRect(0, 0, width, height);
    context.drawImage(image, cropSession.offsetX, cropSession.offsetY, drawWidth, drawHeight);
}

function openSpecimenCrop(key, file, sourceUrl, image) {
    const aspect = getCropAspect(key);
    const maxWidth = Math.min(560, window.innerWidth - 90);
    const maxHeight = Math.min(600, window.innerHeight * 0.58);
    const stageWidth = Math.min(maxWidth, maxHeight * aspect);
    const stageHeight = stageWidth / aspect;
    const canvas = $("specimenCropCanvas");
    canvas.style.width = `${stageWidth}px`;
    canvas.style.height = `${stageHeight}px`;
    const filledBefore = Boolean(getFormImageSections()[key] || selectedFiles.has(key));
    cropSession = {
        key,
        file,
        sourceUrl,
        image,
        aspect,
        canvas,
        zoom: 1,
        offsetX: 0,
        offsetY: 0,
        drag: null,
        filledBefore,
        previousFocus: document.activeElement
    };
    $("specimenCropTitle").textContent = `Crop for ${$("imageStatus-" + key).closest(".specimen-image-slot").querySelector("h4").textContent}`;
    $("specimenCropZoom").value = "1";
    $("specimenCropZoomValue").textContent = "1.00×";
    $("specimenCropStatus").textContent = "Frame preview · " + aspect.toFixed(2) + ":1";
    $("specimenCropStatus").classList.remove("is-error");
    const modal = $("specimenCropModal");
    modal.hidden = false;
    modal.setAttribute("aria-hidden", "false");
    document.body.classList.add("specimen-crop-open");
    centerCropImage();
    drawCropPreview();
    $("applySpecimenCrop").focus();
}

function closeSpecimenCrop() {
    if (!cropSession) return;
    const session = cropSession;
    cropSession = null;
    URL.revokeObjectURL(session.sourceUrl);
    const modal = $("specimenCropModal");
    modal.hidden = true;
    modal.setAttribute("aria-hidden", "true");
    document.body.classList.remove("specimen-crop-open");
    session.previousFocus?.focus?.();
}

function cancelSpecimenCrop() {
    if (!cropSession) return;
    const { key, filledBefore } = cropSession;
    closeSpecimenCrop();
    $("imageFile-" + key).value = "";
    setSlotStatus(key, filledBefore ? "Crop canceled. The previous image is unchanged." : "Crop canceled. No image selected.");
}

async function encodeCrop(session) {
    const { image, canvas, scale, offsetX, offsetY, aspect } = session;
    const sourceWidth = canvas.clientWidth / scale;
    const sourceHeight = canvas.clientHeight / scale;
    const sourceX = Math.max(0, Math.min(image.naturalWidth - sourceWidth, -offsetX / scale));
    const sourceY = Math.max(0, Math.min(image.naturalHeight - sourceHeight, -offsetY / scale));
    const outputWidth = aspect >= 1 ? 1800 : Math.round(1800 * aspect);
    const outputHeight = Math.round(outputWidth / aspect);
    const output = document.createElement("canvas");
    output.width = outputWidth;
    output.height = outputHeight;
    output.getContext("2d").drawImage(image, sourceX, sourceY, sourceWidth, sourceHeight, 0, 0, outputWidth, outputHeight);
    let blob = null;
    for (const quality of [0.88, 0.78, 0.68]) {
        blob = await new Promise(resolve => output.toBlob(resolve, "image/webp", quality));
        if (blob && blob.size <= 5 * 1024 * 1024) break;
    }
    if (!blob) throw new Error("The crop could not be created. Please try again.");
    if (blob.size > 5 * 1024 * 1024) throw new Error("The cropped image is still over 5 MB. Choose a smaller source image.");
    const name = session.file.name.replace(/\.[^.]+$/, "") + "-cropped.webp";
    return new File([blob], name, { type: "image/webp", lastModified: Date.now() });
}

async function applySpecimenCrop() {
    if (!cropSession) return;
    const session = cropSession;
    const button = $("applySpecimenCrop");
    const status = $("specimenCropStatus");
    button.disabled = true;
    button.textContent = "Preparing…";
    status.textContent = "Preparing your cropped image…";
    try {
        const croppedFile = await encodeCrop(session);
        if (cropSession !== session) return;
        const croppedUrl = URL.createObjectURL(croppedFile);
        clearObjectUrl(session.key);
        objectUrls.set(session.key, croppedUrl);
        selectedFiles.set(session.key, croppedFile);
        $("imageFile-" + session.key).value = "";
        $("imageUrl-" + session.key).value = "";
        $("formError").textContent = "";
        closeSpecimenCrop();
        setSlotStatus(session.key, `Cropped and ready: ${croppedFile.name}`);
        syncPlacementMap();
    } catch (error) {
        status.textContent = error.message;
        status.classList.add("is-error");
    } finally {
        button.disabled = false;
        button.textContent = "Use this crop";
    }
}

function acceptImageFile(key, file) {
    if (!file) return;

    const extension = String(file.name || "").split(".").pop().toLowerCase();
    const allowedTypes = new Set(["image/jpeg", "image/png", "image/webp"]);
    const allowedExtensions = new Set(["jpg", "jpeg", "png", "webp"]);

    if (!allowedTypes.has(file.type) && !allowedExtensions.has(extension)) {
        setSlotStatus(key, "Unsupported file. Choose JPG, PNG or WEBP.", true);
        $("imageFile-" + key).value = "";
        return;
    }
    if (file.size > 5 * 1024 * 1024) {
        setSlotStatus(key, "This image is larger than 5 MB.", true);
        $("imageFile-" + key).value = "";
        return;
    }

    const input = $("imageFile-" + key);
    if (input && input.files?.[0] !== file) {
        // The original File object remains in selectedFiles; the picker
        // does not need to be assigned programmatically.
    }

    let objectUrl;
    try {
        objectUrl = URL.createObjectURL(file);
    } catch (error) {
        setSlotStatus(key, "The selected image could not be opened. Try another file.", true);
        console.error("Specimen image preview:", error);
        return;
    }

    const probe = new Image();
    probe.onload = () => openSpecimenCrop(key, file, objectUrl, probe);
    probe.onerror = () => {
        URL.revokeObjectURL(objectUrl);
        if (input) input.value = "";
        setSlotStatus(key, "This file is not a readable image. Try another JPG, PNG or WEBP.", true);
    };
    probe.src = objectUrl;
}

function openImagePicker(key) {
    const input = $("imageFile-" + key);
    if (!input) {
        setSlotStatus(key, "The image picker is unavailable. Refresh the admin page.", true);
        return;
    }

    try {
        // showPicker() is called directly from the trusted button click.
        if (typeof input.showPicker === "function") input.showPicker();
        else input.click();
    } catch (error) {
        try {
            input.click();
        } catch (fallbackError) {
            setSlotStatus(key, "Your browser could not open the file picker. Drag an image into the preview area instead.", true);
            console.error("Specimen file picker:", error, fallbackError);
        }
    }
}

function installImageSlotEvents() {
    document.querySelectorAll("[data-open-file]").forEach(button => {
        button.addEventListener("click", event => {
            event.preventDefault();
            openImagePicker(button.dataset.openFile);
        });
    });

    document.querySelectorAll("[data-image-file]").forEach(input => {
        input.addEventListener("change", () => {
            const file = input.files?.[0];
            if (file) acceptImageFile(input.dataset.imageFile, file);
        });
        input.addEventListener("cancel", () => {
            setSlotStatus(input.dataset.imageFile, "No new image selected.");
        });
    });

    document.querySelectorAll("[data-image-drop]").forEach(target => {
        const key = target.dataset.imageDrop;
        target.addEventListener("dragover", event => {
            event.preventDefault();
            target.classList.add("is-drag-over");
        });
        target.addEventListener("dragleave", event => {
            if (!target.contains(event.relatedTarget)) target.classList.remove("is-drag-over");
        });
        target.addEventListener("drop", event => {
            event.preventDefault();
            target.classList.remove("is-drag-over");
            const file = [...(event.dataTransfer?.files || [])]
                .find(item => item.type.startsWith("image/") || /\.(jpe?g|png|webp)$/i.test(item.name));
            if (!file) {
                setSlotStatus(key, "Drop a JPG, PNG or WEBP image here.", true);
                return;
            }
            const input = $("imageFile-" + key);
            if (input) input.value = "";
            acceptImageFile(key, file);
        });
        target.addEventListener("keydown", event => {
            if (event.key !== "Enter" && event.key !== " ") return;
            event.preventDefault();
            openImagePicker(key);
        });
    });

    document.querySelectorAll("[data-image-url]").forEach(input => {
        const updateFromUrl = () => {
            const key = input.dataset.imageUrl;
            clearObjectUrl(key);
            selectedFiles.delete(key);
            const fileInput = $("imageFile-" + key);
            if (fileInput) fileInput.value = "";
            setSlotStatus(key, input.value.trim() ? "Using image URL. Save to apply." : "No image selected.");
            syncPlacementMap();
        };
        input.addEventListener("input", updateFromUrl);
        input.addEventListener("change", updateFromUrl);
    });

    document.querySelectorAll("[data-clear-image]").forEach(button => {
        button.addEventListener("click", () => {
            const key = button.dataset.clearImage;
            clearObjectUrl(key);
            selectedFiles.delete(key);
            $("imageFile-" + key).value = "";
            $("imageUrl-" + key).value = "";
            setSlotStatus(key, "Image placement cleared. Save to apply.");
            syncPlacementMap();
        });
    });
}

function installCropEvents() {
    const canvas = $("specimenCropCanvas");
    canvas.addEventListener("pointerdown", event => {
        if (!cropSession) return;
        canvas.setPointerCapture(event.pointerId);
        canvas.classList.add("is-dragging");
        cropSession.drag = { x: event.clientX, y: event.clientY, offsetX: cropSession.offsetX, offsetY: cropSession.offsetY };
    });
    canvas.addEventListener("pointermove", event => {
        if (!cropSession?.drag) return;
        cropSession.offsetX = cropSession.drag.offsetX + event.clientX - cropSession.drag.x;
        cropSession.offsetY = cropSession.drag.offsetY + event.clientY - cropSession.drag.y;
        drawCropPreview();
    });
    const stopDragging = () => {
        if (!cropSession) return;
        cropSession.drag = null;
        canvas.classList.remove("is-dragging");
    };
    canvas.addEventListener("pointerup", stopDragging);
    canvas.addEventListener("pointercancel", stopDragging);
    $("specimenCropZoom").addEventListener("input", event => {
        if (!cropSession) return;
        cropSession.zoom = Number(event.target.value) || 1;
        $("specimenCropZoomValue").textContent = cropSession.zoom.toFixed(2) + "×";
        centerCropImage();
        drawCropPreview();
    });
    $("applySpecimenCrop").addEventListener("click", applySpecimenCrop);
    $("cancelSpecimenCrop").addEventListener("click", cancelSpecimenCrop);
    $("closeSpecimenCrop").addEventListener("click", cancelSpecimenCrop);
    $("specimenCropBackdrop").addEventListener("click", cancelSpecimenCrop);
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
        isPublished: $("published").checked,
        shipping: {
            shippingType: $("specimenShippingType").value,
            packageWeightKg: $("specimenShippingType").value === "live_aquatic"
                ? $("specimenShippingWeightKg").value
                : null,
            requiresAirOnly: $("specimenShippingType").value === "live_aquatic" &&
                $("specimenRequiresAirOnly").checked
        }
    };
}

async function saveSpecimen(event) {
    event.preventDefault();
    $("formError").textContent = "";

    const recordId = $("recordId").value;
    const button = $("saveSpecimen");
    const shippingType = $("specimenShippingType").value;
    const grossWeight = $("specimenShippingWeightKg").value.trim();
    if (shippingType === "live_aquatic" &&
        (!grossWeight || !Number.isFinite(Number(grossWeight)) || Number(grossWeight) <= 0)) {
        $("formError").textContent = "Enter the gross fish + water + transport-bag weight per specimen.";
        $("specimenShippingWeightKg").focus();
        return;
    }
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
$("specimenShippingType").addEventListener("change", updateSpecimenShippingUI);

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
    if (!$("specimenCropModal").hidden) cancelSpecimenCrop();
    else if (!$("specimenPreviewModal").hidden) closeFullPreview();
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
installCropEvents();
syncPlacementMap();
load();
