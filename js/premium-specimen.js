"use strict";

const API_BASE = ((window.MIZUMI_API_BASE_URL ||
    document.querySelector('meta[name="mizumi-api-base-url"]')?.content?.trim() ||
    (["localhost", "127.0.0.1", "::1"].includes(window.location.hostname)
        ? `${window.location.protocol}//${window.location.hostname}:5000/api/v1`
        : `${window.location.origin}/api/v1`)).replace(/\/+$/, ""));
const API = API_BASE + "/specimens";
const product = document.getElementById("specimenProduct");
const lightbox = document.getElementById("specimenLightbox");
const lightboxImage = document.getElementById("specimenLightboxImage");
const lightboxCaption = document.getElementById("specimenLightboxCaption");
const previousButton = document.getElementById("specimenLightboxPrev");
const nextButton = document.getElementById("specimenLightboxNext");
let lightboxPhotos = [];
let activePhoto = 0;
let pointerStart = null;
let suppressZoomClick = false;

function imageUrl(path) {
    if (!path) return "";
    try { return new URL(path, new URL(API_BASE).origin).href; }
    catch { return ""; }
}

function showUnavailable(message) {
    product.innerHTML = '<section class="ps-product-error"><h1>Specimen unavailable</h1><p></p><a href="premium-specimens.html">Return to Premium Specimens</a></section>';
    product.querySelector("p").textContent = message;
}

function relatedFor(specimen, specimens) {
    return specimens.filter(item => item.specimenId !== specimen.specimenId)
        .sort((a, b) => Number(b.species === specimen.species) - Number(a.species === specimen.species))
        .slice(0, 4);
}

function initializeReveals() {
    const targets = product.querySelectorAll("[data-reveal]");
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches || !("IntersectionObserver" in window)) {
        targets.forEach(target => target.classList.add("is-visible"));
        return;
    }
    const observer = new IntersectionObserver(entries => {
        entries.forEach(entry => {
            if (!entry.isIntersecting) return;
            entry.target.classList.add("is-visible");
            observer.unobserve(entry.target);
        });
    }, { threshold: 0.12 });
    targets.forEach(target => observer.observe(target));
}

function openSpecimen(specimen, specimens) {
    window.mizumiMerchandising?.trackSpecimenView(specimen.specimenId);
    const registry = window.MIZUMI_SPECIMEN_TEMPLATES;
    if (!registry) {
        showUnavailable("The specimen presentation could not be loaded. Please try again.");
        return;
    }
    const templateId = registry.resolveId(specimen.presentationTemplate);
    product.innerHTML = registry.render(templateId, specimen, {
        imageUrl,
        relatedSpecimens: relatedFor(specimen, specimens)
    });
    document.title = `${specimen.title || "Premium specimen"} | MIZUMI Aquatics`;
    initializeReveals();
}

function updateLightbox() {
    const photo = lightboxPhotos[activePhoto];
    if (!photo) return;
    lightboxImage.classList.remove("is-zoomed");
        const zoomButton = lightbox.querySelector("[data-lightbox-zoom]");
        if (zoomButton) zoomButton.setAttribute("aria-pressed", "false");
    lightboxImage.src = photo.src;
    lightboxImage.alt = photo.alt;
    lightboxCaption.textContent = `${activePhoto + 1} / ${lightboxPhotos.length} · ${photo.caption}`;
    previousButton.hidden = lightboxPhotos.length < 2;
    nextButton.hidden = lightboxPhotos.length < 2;
}

function moveLightbox(direction) {
    if (lightboxPhotos.length < 2) return;
    activePhoto = (activePhoto + direction + lightboxPhotos.length) % lightboxPhotos.length;
    updateLightbox();
}

function openLightbox(trigger) {
    const template = product.querySelector(".mz-specimen-page");
    const sources = JSON.parse(template?.dataset.photos || "[]");
    const visiblePhotos = new Map([...product.querySelectorAll("[data-specimen-lightbox]")].map(button => [
        button.dataset.specimenLightbox,
        button.querySelector("img")?.alt || template?.dataset.title || "Premium specimen photograph"
    ]));
    lightboxPhotos = sources.map((src, index) => ({
        src,
        alt: visiblePhotos.get(src) || `${template?.dataset.title || "Premium specimen"}, photograph ${index + 1}`,
        caption: `${template?.dataset.title || "Premium specimen"} · photograph ${index + 1}`
    }));
    activePhoto = Math.max(0, sources.indexOf(trigger.dataset.specimenLightbox));
    updateLightbox();
    lightbox.showModal();
}

product.addEventListener("click", event => {
    if (event.target.closest("[data-return-collection]")) {
        window.location.assign("premium-specimens.html");
        return;
    }
    const related = event.target.closest("[data-related-specimen]");
    if (related) {
        window.location.assign(`premium-specimen-details.html?id=${encodeURIComponent(related.dataset.relatedSpecimen)}`);
        return;
    }
    const photo = event.target.closest("[data-specimen-lightbox]");
    if (photo) openLightbox(photo);
});

document.getElementById("specimenLightboxClose")?.addEventListener("click", () => lightbox.close());
previousButton?.addEventListener("click", () => moveLightbox(-1));
nextButton?.addEventListener("click", () => moveLightbox(1));
document.getElementById("specimenLightboxZoom")?.addEventListener("click", () => {
    lightboxImage.classList.toggle("is-zoomed");
    document.getElementById("specimenLightboxZoom").setAttribute("aria-pressed", String(lightboxImage.classList.contains("is-zoomed")));
});
lightboxImage?.addEventListener("click", () => {
    if (suppressZoomClick) {
        suppressZoomClick = false;
        return;
    }
    lightboxImage.classList.toggle("is-zoomed");
    document.getElementById("specimenLightboxZoom").setAttribute("aria-pressed", String(lightboxImage.classList.contains("is-zoomed")));
});
lightboxImage?.addEventListener("pointerdown", event => {
    pointerStart = event.clientX;
    suppressZoomClick = false;
});
lightboxImage?.addEventListener("pointerup", event => {
    if (pointerStart === null) return;
    const delta = event.clientX - pointerStart;
    pointerStart = null;
    if (Math.abs(delta) < 55) return;
    suppressZoomClick = true;
    moveLightbox(delta < 0 ? 1 : -1);
});
lightbox?.addEventListener("keydown", event => {
    if (event.key === "ArrowRight") { event.preventDefault(); moveLightbox(1); }
    else if (event.key === "ArrowLeft") { event.preventDefault(); moveLightbox(-1); }
    else if (event.key === "+" || event.key === "=") { event.preventDefault(); lightboxImage.classList.add("is-zoomed"); }
    else if (event.key === "-" || event.key === "0") { event.preventDefault(); lightboxImage.classList.remove("is-zoomed"); }
    if (["+", "=", "-", "0"].includes(event.key)) {
        document.getElementById("specimenLightboxZoom").setAttribute("aria-pressed", String(lightboxImage.classList.contains("is-zoomed")));
    }
});
lightbox?.addEventListener("click", event => {
    if (event.target === lightbox) lightbox.close();
});

async function requestJson(url) {
    const response = await fetch(url, { credentials: "include", headers: { Accept: "application/json" } });
    const data = await response.json().catch(() => ({}));
    if (!response.ok || data.success === false) throw new Error(data.message || "Unable to load specimens.");
    return data;
}

async function loadSpecimen() {
    const id = new URLSearchParams(window.location.search).get("id");
    if (!id || !/^[a-z0-9-]{1,32}$/i.test(id)) {
        showUnavailable("Choose an individual specimen from the collection to view its details.");
        return;
    }
    try {
        const collectionData = await requestJson(API);
        const specimens = Array.isArray(collectionData.specimens) ? collectionData.specimens : [];
        let specimen = specimens.find(item => String(item.specimenId || "").toLowerCase() === id.toLowerCase());
        if (!specimen) {
            const detailData = await requestJson(`${API}/${encodeURIComponent(id)}`);
            specimen = detailData.specimen;
        }
        if (!specimen) {
            showUnavailable("This specimen may no longer be available.");
            return;
        }
        openSpecimen(specimen, specimens);
    } catch (error) {
        showUnavailable(error.message || "Unable to load this specimen right now.");
    }
}

loadSpecimen();
