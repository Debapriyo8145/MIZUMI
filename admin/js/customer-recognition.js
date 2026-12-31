"use strict";

const API = window.MIZUMI_API_BASE_URL;
const TOKEN_KEY = "mizumiAdminToken";
const EMAIL_KEY = "mizumiAdminEmail";
const token = sessionStorage.getItem(TOKEN_KEY);
const $ = selector => document.querySelector(selector);

if (!token) window.location.replace("login.html");
if ($("#adminEmail")) $("#adminEmail").textContent = sessionStorage.getItem(EMAIL_KEY) || "Administrator";

function escapeText(value) {
    return String(value ?? "");
}
function formatDate(value) {
    if (!value) return "—";
    const parsed = new Date(value);
    if (Number.isNaN(parsed.getTime())) return "—";
    return new Intl.DateTimeFormat("en-IN", {
        day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata"
    }).format(parsed);
}
function showAlert(message, type = "error") {
    const alert = $("#recognitionAlert");
    alert.textContent = message;
    alert.className = "recognition-alert " + type;
    alert.hidden = !message;
}
async function request(path, options = {}) {
    const response = await fetch(API + path, {
        ...options,
        headers: {
            Accept: "application/json",
            ...(options.body ? { "Content-Type": "application/json" } : {}),
            Authorization: "Bearer " + token,
            ...options.headers
        }
    });
    const data = await response.json().catch(() => ({}));
    if (response.status === 401) {
        sessionStorage.removeItem(TOKEN_KEY);
        sessionStorage.removeItem(EMAIL_KEY);
        window.location.replace("login.html");
        throw new Error("Your admin session has expired. Please sign in again.");
    }
    if (!response.ok || !data.success) throw new Error(data.message || "Unable to process this request.");
    return data;
}
function makeElement(tag, className, text) {
    const element = document.createElement(tag);
    if (className) element.className = className;
    if (text !== undefined) element.textContent = escapeText(text);
    return element;
}
function renderQueue(items, status) {
    const queue = $("#recognitionQueue");
    queue.replaceChildren();
    $("#recognitionQueueCount").textContent = items.length + " contribution" + (items.length === 1 ? "" : "s");
    if (!items.length) {
        queue.appendChild(makeElement("div", "recognition-empty",
            status === "pending" ? "No aquarium contributions are waiting for review." :
            status === "approved" ? "No approved contributions found." : "No rejected contributions found."));
        return;
    }

    items.forEach(item => {
        const card = makeElement("article", "recognition-card");
        if (item.imageUrl && /^https:\/\//i.test(item.imageUrl)) {
            const image = makeElement("img", "recognition-card-image");
            image.src = item.imageUrl;
            image.alt = item.title || "Customer aquarium setup";
            image.loading = "lazy";
            image.referrerPolicy = "no-referrer";
            image.onerror = () => image.remove();
            card.appendChild(image);
        }

        const content = makeElement("div", "recognition-card-content");
        const top = makeElement("div", "recognition-card-top");
        const titleGroup = makeElement("div", "recognition-card-title");
        titleGroup.appendChild(makeElement("span", "recognition-setup-type", item.setupType || "Aquarium setup"));
        titleGroup.appendChild(makeElement("h2", "", item.title || "Aquarium setup"));
        titleGroup.appendChild(makeElement("p", "recognition-customer", "Submitted by " + (item.customerName || "Customer") + " · " + (item.customerEmail || "Email unavailable")));
        top.appendChild(titleGroup);
        const statusPill = makeElement("span", "recognition-status " + status,
            status === "pending" ? "Awaiting review" : status === "approved" ? "Approved" : "Not approved");
        top.appendChild(statusPill);
        content.appendChild(top);

        if (item.description) content.appendChild(makeElement("p", "recognition-description", item.description));
        content.appendChild(makeElement("p", "recognition-date", "Submitted " + formatDate(item.submittedAt)));

        if (status === "pending") {
            const noteLabel = makeElement("label", "recognition-note-label", "Optional note for the customer");
            const note = makeElement("textarea", "recognition-note");
            note.rows = 2;
            note.maxLength = 300;
            note.placeholder = "Explain what needs to be corrected if you reject this setup.";
            noteLabel.appendChild(note);
            content.appendChild(noteLabel);

            const actions = makeElement("div", "recognition-actions");
            const approve = makeElement("button", "recognition-approve", "Approve contribution");
            approve.type = "button";
            const reject = makeElement("button", "recognition-reject", "Reject contribution");
            reject.type = "button";
            if (!item.imageUrl) {
                approve.disabled = true;
                content.appendChild(makeElement(
                    "p",
                    "recognition-evidence-note",
                    "A setup photo is required before this contribution can be approved for recognition. Reject with a note asking the customer to resubmit with a photo."
                ));
            }
            approve.addEventListener("click", () => reviewItem(item, "approved", note, approve, reject));
            reject.addEventListener("click", () => reviewItem(item, "rejected", note, approve, reject));
            actions.append(approve, reject);
            content.appendChild(actions);
        } else if (item.moderationNote) {
            content.appendChild(makeElement("p", "recognition-review-note", "Review note: " + item.moderationNote));
        }

        card.appendChild(content);
        queue.appendChild(card);
    });
}
async function reviewItem(item, decision, note, approveButton, rejectButton) {
    approveButton.disabled = true;
    rejectButton.disabled = true;
    showAlert("");
    try {
        const data = await request(
            "/customer-identity/admin/showcase/" + encodeURIComponent(item.customerId) + "/" + encodeURIComponent(item.showcaseId),
            { method: "PATCH", body: JSON.stringify({ decision, note: note.value.trim() }) }
        );
        await loadQueue();
        showAlert(data.message || "Contribution review saved.", "success");
    } catch (error) {
        showAlert(error.message);
        approveButton.disabled = false;
        rejectButton.disabled = false;
    }
}
async function loadQueue() {
    const status = $("#recognitionStatus").value;
    $("#recognitionQueue").replaceChildren(makeElement("div", "recognition-loading", "Loading aquarium contributions…"));
    showAlert("");
    try {
        const data = await request("/customer-identity/admin/showcase?status=" + encodeURIComponent(status));
        renderQueue(data.items || [], status);
    } catch (error) {
        $("#recognitionQueue").replaceChildren(makeElement("div", "recognition-empty", "The review queue could not be loaded."));
        $("#recognitionQueueCount").textContent = "—";
        showAlert(error.message);
    }
}
$("#recognitionStatus").addEventListener("change", loadQueue);
const sidebar = $("#adminSidebar");
const backdrop = $("#sidebarBackdrop");
const menu = $("#mobileMenuButton");
function closeSidebar() {
    sidebar.classList.remove("open");
    backdrop.classList.remove("show");
    menu.setAttribute("aria-expanded", "false");
}
menu.addEventListener("click", () => {
    const open = sidebar.classList.toggle("open");
    backdrop.classList.toggle("show", open);
    menu.setAttribute("aria-expanded", String(open));
});
backdrop.addEventListener("click", closeSidebar);
if ($("#logoutButton")) $("#logoutButton").addEventListener("click", () => {
    sessionStorage.removeItem(TOKEN_KEY);
    sessionStorage.removeItem(EMAIL_KEY);
    window.location.replace("login.html");
});
if (token && API) loadQueue();
else showAlert("The admin API configuration is missing. Check api-config.js.");
