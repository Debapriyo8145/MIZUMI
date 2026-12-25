"use strict";
const API = window.MIZUMI_API_BASE_URL + "/specimens";
const token = sessionStorage.getItem("mizumiAdminToken");
if (!token) location.replace("login.html");
const $ = id => document.getElementById(id);
let records = [];

const headers = () => ({ Authorization: "Bearer " + token, "Content-Type": "application/json" });
const money = value => new Intl.NumberFormat("en-IN", {
    style: "currency", currency: "INR", maximumFractionDigits: 0
}).format(Number(value) || 0);
const esc = value => String(value ?? "").replace(/[&<>"']/g, character => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
})[character]);

function imageUrl(path) {
    if (!path) return "";
    try { return new URL(path, new URL(window.MIZUMI_API_BASE_URL).origin).href; }
    catch { return ""; }
}

function message(text, error = false) {
    $("specimenMessage").textContent = text;
    $("specimenMessage").className = "specimen-message" + (error ? " error" : "");
}

async function request(url, options = {}) {
    const response = await fetch(url, { ...options, headers: { ...headers(), ...(options.headers || {}) } });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.message || "Request failed");
    return data;
}

async function load() {
    try {
        const data = await request(API + "/admin");
        records = data.specimens || [];
        render();
    } catch (error) {
        message(error.message, true);
    }
}

function render() {
    $("statTotal").textContent = records.length;
    $("statAvailable").textContent = records.filter(item => item.status === "available").length;
    $("statReserved").textContent = records.filter(item => item.status === "reserved").length;
    $("statSold").textContent = records.filter(item => item.status === "sold").length;
    const query = $("searchSpecimens").value.toLowerCase();
    const status = $("statusFilter").value;
    const list = records.filter(item => (status === "all" || item.status === status) &&
        [item.specimenId, item.title, item.species, item.variety].some(value => String(value || "").toLowerCase().includes(query)));
    $("specimenGrid").innerHTML = list.length ? list.map(item => {
        const image = imageUrl(item.images?.[0]);
        const template = window.MIZUMI_SPECIMEN_TEMPLATES?.get(item.presentationTemplate);
        return `<article class="specimen-card">
            ${image ? `<img src="${esc(image)}" alt="${esc(item.title)}" loading="lazy">` : `<div class="specimen-card-no-image" aria-label="No specimen photograph">No specimen photo</div>`}
            <div class="specimen-card-body"><div class="specimen-card-top"><span class="specimen-id">${esc(item.specimenId)}</span><span class="specimen-status ${esc(item.status)}">${esc(item.status)}</span></div>
                <h3>${esc(item.title)}</h3><div class="specimen-meta">${esc(item.species)}${item.variety ? " · " + esc(item.variety) : ""}${item.grade ? " · " + esc(item.grade) : ""}</div>
                  <div class="specimen-price">${money(item.price)}</div><p class="specimen-template-badge">Presentation: ${esc(template?.name || "The Minimalist Atelier")}</p>
                <div class="specimen-actions"><button type="button" data-edit="${esc(item._id)}">Edit</button><button type="button" data-status="${esc(item._id)}" data-next="${item.status === "available" ? "quarantined" : "available"}">${item.status === "available" ? "Quarantine" : "Set available"}</button><button type="button" data-publish="${esc(item._id)}">${item.isPublished ? "Unpublish" : "Publish"}</button></div>
            </div>
        </article>`;
    }).join("") : '<p class="specimen-empty">No specimens match this filter.</p>';
}

function renderTemplateChoices(selectedId, specimen = {}) {
    const registry = window.MIZUMI_SPECIMEN_TEMPLATES;
    const container = $("presentationTemplateChoices");
    if (!registry || !container) return;
    const selected = registry.resolveId(selectedId);
    const thumbnail = imageUrl(specimen.images?.[0]);
    container.innerHTML = registry.list().map(template => {
        const chosen = template.id === selected;
        const previewStyle = template.available && thumbnail ? ` style="--template-preview-image:url('${esc(thumbnail)}')"` : "";
        return `<button type="button" class="specimen-template-option${chosen ? " is-selected" : ""}" data-template-select="${esc(template.id)}" aria-pressed="${chosen}" ${template.available ? "" : "disabled aria-disabled=\"true\""}>
            <span class="specimen-template-thumb specimen-template-thumb-${esc(template.number)}"${previewStyle}><span>${esc(template.number)}</span></span>
            <span class="specimen-template-option-copy"><strong>${esc(template.name)}</strong><small>${esc(template.description)}</small><em>${template.available ? "Available" : "Coming soon"}</em></span>
            <span class="specimen-template-check" aria-hidden="true">${chosen ? "✓" : ""}</span>
        </button>`;
    }).join("");
    $("presentationTemplate").value = selected;
    $("previewPresentationTemplate").disabled = !registry.get(selected)?.available;
}

function specimenFromForm() {
    const id = $("specimenId").value.trim() || "PREVIEW";
    const original = records.find(item => item._id === $("recordId").value);
    return {
        specimenId: id,
        title: $("title").value.trim() || "Specimen title",
        species: $("species").value.trim(),
        variety: $("variety").value.trim(),
        grade: $("grade").value.trim(),
        sex: $("sex").value,
        size: { value: $("sizeValue").value === "" ? null : Number($("sizeValue").value), unit: $("sizeUnit").value },
        price: Number($("price").value) || 0,
        description: $("description").value.trim(),
        careNotes: $("careNotes").value.trim(),
        images: $("images").value.split("\n").map(value => value.trim()).filter(Boolean).slice(0, 8).map(imageUrl),
        status: original?.status || "available",
        presentationTemplate: $("presentationTemplate").value
    };
}

function openTemplatePreview() {
    const registry = window.MIZUMI_SPECIMEN_TEMPLATES;
    if (!registry || registry.resolveId($("presentationTemplate").value) !== "template-01") return;
    const specimen = specimenFromForm();
    $("templatePreviewContent").innerHTML = registry.render("template-01", specimen, { imageUrl, preview: true, relatedSpecimens: [] });
    const modal = $("templatePreviewModal");
    modal.hidden = false;
    modal.classList.add("open");
    $("closeTemplatePreview").focus();
}

function closeTemplatePreview() {
    const modal = $("templatePreviewModal");
    modal.classList.remove("open");
    modal.hidden = true;
    $("previewPresentationTemplate").focus();
}

function openForm(specimen) {
    $("specimenForm").reset();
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
    $("images").value = (specimen?.images || []).join("\n");
    $("videoUrl").value = specimen?.videoUrl || "";
    $("description").value = specimen?.description || "";
    $("careNotes").value = specimen?.careNotes || "";
    $("internalNotes").value = specimen?.internalNotes || "";
    $("published").checked = !!specimen?.isPublished;
    $("formError").textContent = "";
    renderTemplateChoices(specimen?.presentationTemplate || "template-01", specimen || {});
    $("specimenModal").classList.add("open");
    $("specimenModal").setAttribute("aria-hidden", "false");
}

function closeForm() {
    $("specimenModal").classList.remove("open");
    $("specimenModal").setAttribute("aria-hidden", "true");
}

$("newSpecimen").addEventListener("click", () => openForm());
document.querySelectorAll("[data-close]").forEach(element => element.addEventListener("click", closeForm));
$("closeTemplatePreview").addEventListener("click", closeTemplatePreview);
$("templatePreviewBackdrop").addEventListener("click", closeTemplatePreview);
$("previewPresentationTemplate").addEventListener("click", openTemplatePreview);

$("presentationTemplateChoices").addEventListener("click", event => {
    const option = event.target.closest("[data-template-select]");
    if (!option || option.disabled) return;
    renderTemplateChoices(option.dataset.templateSelect, specimenFromForm());
});

document.addEventListener("keydown", event => {
    if (event.key === "Escape" && !$("templatePreviewModal").hidden) closeTemplatePreview();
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
            await request(API + "/" + status.dataset.status + "/status", { method: "PATCH", body: JSON.stringify({ status: status.dataset.next }) });
            message("Specimen status updated.");
        } else if (publish) {
            const specimen = records.find(item => item._id === publish.dataset.publish);
            await request(API + "/" + specimen._id, { method: "PUT", body: JSON.stringify({ ...specimen, isPublished: !specimen.isPublished }) });
            message("Publication status updated.");
        } else return;
        await load();
    } catch (error) {
        message(error.message, true);
    }
});

$("specimenForm").addEventListener("submit", async event => {
    event.preventDefault();
    $("formError").textContent = "";
    const id = $("recordId").value;
    const body = {
        specimenId: $("specimenId").value,
        title: $("title").value,
        species: $("species").value,
        variety: $("variety").value,
        presentationTemplate: $("presentationTemplate").value,
        grade: $("grade").value,
        sex: $("sex").value,
        size: { value: $("sizeValue").value, unit: $("sizeUnit").value },
        price: $("price").value,
        acquisitionCost: $("acquisitionCost").value,
        images: $("images").value.split("\n").map(value => value.trim()).filter(Boolean),
        videoUrl: $("videoUrl").value,
        description: $("description").value,
        careNotes: $("careNotes").value,
        internalNotes: $("internalNotes").value,
        isPublished: $("published").checked
    };
    const files = [...$("imageFiles").files];
    const button = $("saveSpecimen");
    button.disabled = true;
    try {
        const saved = await request(id ? API + "/" + id : API, { method: id ? "PUT" : "POST", body: JSON.stringify(body) });
        if (files.length) {
            const form = new FormData();
            files.forEach(file => form.append("images", file));
            const upload = await fetch(API + "/" + saved.specimen._id + "/images", { method: "POST", headers: { Authorization: "Bearer " + token }, body: form });
            const result = await upload.json().catch(() => ({}));
            if (!upload.ok) throw new Error(result.message || "Specimen saved, but photo upload failed.");
        }
        closeForm();
        message(id ? "Specimen updated." : "Specimen created.");
        await load();
    } catch (error) {
        $("formError").textContent = error.message;
    } finally {
        button.disabled = false;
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
load();
