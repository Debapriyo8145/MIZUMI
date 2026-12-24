"use strict";

const API_BASE = ((window.MIZUMI_API_BASE_URL ||
    document.querySelector('meta[name="mizumi-api-base-url"]')?.content?.trim() ||
    (["localhost", "127.0.0.1", "::1"].includes(window.location.hostname)
        ? `${window.location.protocol}//${window.location.hostname}:5000/api/v1`
        : `${window.location.origin}/api/v1`)).replace(/\/+$/, ""));
const API = API_BASE + "/specimens";
const $ = id => document.getElementById(id);
let specimens = [];

const esc = value => String(value ?? "").replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
})[char]);

const money = value => new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0
}).format(Number(value) || 0);

const collectionDefaults = {
    kicker: $("collectionKicker")?.textContent || "THE COLLECTION",
    title: $("collectionTitle")?.textContent || "Premium specimens",
    intro: $("collectionIntro")?.textContent || ""
};

function mizumiPersonalizationRequestOptions() {
    const headers = { Accept: "application/json" };
    try {
        if (localStorage.getItem("mizumi_merchandising_consent") === "granted") {
            const visitorId = localStorage.getItem("mizumi_merchandising_visitor") || "";
            if (/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(visitorId)) {
                headers["X-MIZUMI-Visitor-Id"] = visitorId;
            }
        }
    } catch (_) {
        // Browsing remains available when storage is disabled.
    }
    return { credentials: "include", headers };
}

function imageUrl(path) {
    if (!path) return "";
    try {
        return new URL(path, new URL(API_BASE).origin).href;
    } catch {
        return "";
    }
}

function render() {
    const search = $("specimenSearch");
    const query = (search?.value || "").trim().toLowerCase();
    const list = specimens.filter(specimen =>
        [specimen.specimenId, specimen.title, specimen.species, specimen.variety]
            .some(value => String(value || "").toLowerCase().includes(query))
    );

    $("specimenGrid").innerHTML = list.length
        ? list.map(specimen => {
            const id = String(specimen.specimenId || "");
            const image = imageUrl(specimen.images?.[0]);
            return `
                <article
                    class="ps-card"
                    data-id="${esc(id)}"
                    role="button"
                    tabindex="0"
                    aria-label="View specimen ${esc(id)}: ${esc(specimen.title)}"
                    aria-keyshortcuts="Enter Space"
                >
                    ${image
                        ? `<img src="${esc(image)}" alt="${esc(specimen.title)}" loading="lazy" decoding="async">`
                        : '<div class="ps-card-image-placeholder" aria-hidden="true"></div>'}
                    <div class="ps-card-body">
                        <span class="ps-id">SPECIMEN ${esc(id)}</span>
                        <h3>${esc(specimen.title)}</h3>
                        <p>${esc(specimen.species)}${specimen.variety ? " · " + esc(specimen.variety) : ""}</p>
                        <div class="ps-card-bottom">
                            <span>${money(specimen.price)}</span>
                            <span>View specimen ↗</span>
                        </div>
                    </div>
                </article>
            `;
        }).join("")
        : '<p class="ps-loading">No available specimens found.</p>';
}

function showDetail(specimen, updateHistory = false) {
    window.mizumiMerchandising?.trackSpecimenView(specimen.specimenId);

    $("collectionKicker").textContent = "INDIVIDUAL SPECIMEN";
    $("collectionTitle").textContent = specimen.title || "Selected specimen";
    $("collectionIntro").textContent =
        "You are viewing the actual fish identified as " + specimen.specimenId + ".";
    $("specimenGrid").hidden = true;
    $("specimenDetail").hidden = false;

    const images = Array.isArray(specimen.images) ? specimen.images.filter(Boolean) : [];
    const mainImage = imageUrl(images[0]);
    const thumbnails = images.map((source, index) => {
        const resolved = imageUrl(source);
        if (!resolved) return "";
        return `
            <button class="ps-thumb" type="button" data-image="${esc(resolved)}"
                aria-label="View specimen photograph ${index + 1}">
                <img src="${esc(resolved)}" alt="" loading="lazy" decoding="async">
            </button>
        `;
    }).join("");

    $("specimenDetail").innerHTML = `
        <div class="ps-detail-main">
            ${mainImage
                ? `<img id="detailMainImage" src="${esc(mainImage)}" alt="${esc(specimen.title)}" decoding="async">`
                : '<div class="ps-detail-image-placeholder" aria-hidden="true"></div>'}
            <div class="ps-thumbs">${thumbnails}</div>
        </div>
        <div class="ps-detail-info">
            <span class="ps-id">MIZUMI PREMIUM SPECIMEN · ${esc(specimen.specimenId)}</span>
            <h2>${esc(specimen.title)}</h2>
            <div class="ps-detail-price">${money(specimen.price)}</div>
            <p>${esc(specimen.description || "An individually selected specimen from MIZUMI Aquatics.")}</p>
            <div class="ps-specs">
                <div><small>Species</small><strong>${esc(specimen.species)}</strong></div>
                <div><small>Variety</small><strong>${esc(specimen.variety || "—")}</strong></div>
                <div><small>Grade</small><strong>${esc(specimen.grade || "—")}</strong></div>
                <div><small>Size</small><strong>${esc(specimen.size?.value ?? "—")} ${esc(specimen.size?.unit || "")}</strong></div>
                <div><small>Sex</small><strong>${esc(specimen.sex || "Unknown")}</strong></div>
                <div><small>Specimen ID</small><strong>${esc(specimen.specimenId)}</strong></div>
            </div>
            <p>${esc(specimen.careNotes || "Contact us for care and shipping guidance.")}</p>
            <a class="ps-contact" href="contact.html?specimen=${encodeURIComponent(specimen.specimenId)}">Enquire about this specimen</a>
        </div>
    `;

    if (updateHistory) {
        const url = new URL(window.location.href);
        url.searchParams.set("id", specimen.specimenId);
        history.pushState({ specimenId: specimen.specimenId }, "", url);
    }
}

function restoreCollectionView() {
    $("specimenDetail").hidden = true;
    $("specimenGrid").hidden = false;
    $("collectionKicker").textContent = collectionDefaults.kicker;
    $("collectionTitle").textContent = collectionDefaults.title;
    $("collectionIntro").textContent = collectionDefaults.intro;
    render();
}

function findSpecimen(id) {
    return specimens.find(specimen =>
        String(specimen.specimenId || "").toLowerCase() === String(id || "").toLowerCase()
    );
}

async function load() {
    try {
        const response = await fetch(API, mizumiPersonalizationRequestOptions());
        const data = await response.json().catch(() => ({}));
        if (!response.ok || data.success === false) {
            throw new Error(data.message || "Unable to load specimens.");
        }

        specimens = Array.isArray(data.specimens) ? data.specimens : [];
        const id = new URLSearchParams(location.search).get("id");
        if (id) {
            const match = findSpecimen(id);
            if (match) showDetail(match);
            else {
                $("specimenGrid").hidden = true;
                $("psMessage").textContent = "This specimen is no longer available.";
            }
        } else {
            render();
        }
    } catch (error) {
        $("specimenGrid").innerHTML = "";
        $("psMessage").textContent = error.message || "Unable to load specimens.";
    }
}

function openSpecimenCard(card) {
    if (!card) return;
    const specimen = findSpecimen(card.dataset.id);
    if (specimen) showDetail(specimen, true);
}

$("specimenGrid").addEventListener("click", event => {
    openSpecimenCard(event.target.closest("[data-id]"));
});

$("specimenGrid").addEventListener("keydown", event => {
    if (event.key !== "Enter" && event.key !== " ") return;
    const card = event.target.closest("[data-id]");
    if (!card) return;
    event.preventDefault();
    openSpecimenCard(card);
});

$("specimenDetail").addEventListener("click", event => {
    const thumbnail = event.target.closest("[data-image]");
    const mainImage = $("detailMainImage");
    if (thumbnail && mainImage) {
        mainImage.src = thumbnail.dataset.image;
        mainImage.alt = thumbnail.querySelector("img")?.alt || "Selected specimen photograph";
    }
});

$("specimenSearch").addEventListener("input", render);

window.addEventListener("popstate", () => {
    const id = new URLSearchParams(location.search).get("id");
    if (id) {
        const specimen = findSpecimen(id);
        if (specimen) {
            showDetail(specimen);
            return;
        }
    }
    restoreCollectionView();
});

load();
