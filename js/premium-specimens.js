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
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
})[char]);

const money = value => new Intl.NumberFormat("en-IN", {
    style: "currency", currency: "INR", maximumFractionDigits: 0
}).format(Number(value) || 0);

function imageUrl(path) {
    if (!path) return "";
    try { return new URL(path, new URL(API_BASE).origin).href; }
    catch { return ""; }
}

function render() {
    const query = ($("specimenSearch").value || "").trim().toLowerCase();
    const list = specimens.filter(specimen =>
        [specimen.specimenId, specimen.title, specimen.species, specimen.variety]
            .some(value => String(value || "").toLowerCase().includes(query))
    );
    $("specimenGrid").innerHTML = list.length ? list.map(specimen => {
        const id = String(specimen.specimenId || "");
        const image = imageUrl(specimen.images?.[0]);
        const detailUrl = `premium-specimen-details.html?id=${encodeURIComponent(id)}`;
        return `<a class="ps-card" href="${esc(detailUrl)}" aria-label="View specimen ${esc(id)}: ${esc(specimen.title)}">
            ${image ? `<img src="${esc(image)}" alt="${esc(specimen.title)}" loading="lazy" decoding="async">` : '<div class="ps-card-image-placeholder" aria-hidden="true"></div>'}
            <div class="ps-card-body"><span class="ps-id">SPECIMEN ${esc(id)}</span><h3>${esc(specimen.title)}</h3>
                <p>${esc(specimen.species)}${specimen.variety ? " · " + esc(specimen.variety) : ""}</p>
                <div class="ps-card-bottom"><span>${money(specimen.price)}</span><span>View specimen →</span></div>
            </div>
        </a>`;
    }).join("") : '<p class="ps-loading">No available specimens found.</p>';
}

async function load() {
    try {
        const response = await fetch(API, { credentials: "include", headers: { Accept: "application/json" } });
        const data = await response.json().catch(() => ({}));
        if (!response.ok || data.success === false) throw new Error(data.message || "Unable to load specimens.");
        specimens = Array.isArray(data.specimens) ? data.specimens : [];
        render();
    } catch (error) {
        $("specimenGrid").innerHTML = "";
        $("psMessage").textContent = error.message || "Unable to load specimens.";
    }
}

$("specimenSearch").addEventListener("input", render);
load();
