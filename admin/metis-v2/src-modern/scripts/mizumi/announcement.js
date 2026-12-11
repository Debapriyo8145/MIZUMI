
import { apiRequest } from './api.js';

/* MIZUMI announcement manager — authenticated shared API client. */

let savedAnnouncement = null;

const elements = {
    form: document.getElementById("announcementForm"),
    primary: document.getElementById("primaryText"),
    secondary: document.getElementById("secondaryText"),
    active: document.getElementById("isActive"),

    primaryCount: document.getElementById("primaryCount"),
    secondaryCount: document.getElementById("secondaryCount"),

    preview: document.getElementById("announcementPreview"),
    previewPrimary: document.getElementById("previewPrimary"),
    previewSecondary: document.getElementById("previewSecondary"),
    previewDivider: document.getElementById("previewDivider"),

    status: document.getElementById("announcementStatus"),
    message: document.getElementById("announcementMessage"),

    saveButton: document.getElementById("saveAnnouncement"),
    refreshButton: document.getElementById("refreshAnnouncement"),
    resetButton: document.getElementById("resetAnnouncement"),

    adminEmail: document.getElementById("adminEmail"),
    logoutButton: document.getElementById("logoutButton"),

    mobileMenuButton: document.getElementById("mobileMenuButton"),
    sidebar: document.getElementById("adminSidebar"),
    sidebarBackdrop: document.getElementById("sidebarBackdrop")
};

/* -------------------- API -------------------- */

async function announcementRequest(endpoint, options = {}) {
    return apiRequest(endpoint, options);
}

/* -------------------- NOTIFICATIONS -------------------- */

function showMessage(message, type = "success") {
    elements.message.textContent = message;
    elements.message.className = `announcement-message ${type}`;
    elements.message.hidden = false;
}

function clearMessage() {
    elements.message.textContent = "";
    elements.message.hidden = true;
}

/* -------------------- FORM DATA -------------------- */

function getFormData() {
    return {
        primaryText: elements.primary.value.trim(),
        secondaryText: elements.secondary.value.trim(),
        isActive: elements.active.checked
    };
}

function updateCounters() {
    elements.primaryCount.textContent = elements.primary.value.length;
    elements.secondaryCount.textContent = elements.secondary.value.length;
}

function updatePreview() {
    const primary = elements.primary.value.trim();
    const secondary = elements.secondary.value.trim();

    elements.previewPrimary.textContent = primary || "YOUR ANNOUNCEMENT";
    elements.previewSecondary.textContent = secondary;
    elements.previewDivider.hidden = !secondary;

    elements.preview.classList.toggle(
        "is-hidden",
        !elements.active.checked
    );

    updateCounters();
}

function updateStatus(isActive) {
    elements.status.textContent = isActive
        ? "Announcement active"
        : "Announcement hidden";

    elements.status.classList.toggle("is-active", isActive);
    elements.status.classList.toggle("is-inactive", !isActive);
}

/* -------------------- LOAD ANNOUNCEMENT -------------------- */

async function loadAnnouncement() {
    clearMessage();

    elements.refreshButton.disabled = true;
    elements.refreshButton.textContent = "Loading...";

    try {
        const result = await announcementRequest("/announcement");
        const announcement = result.announcement;

        if (!announcement) {
            throw new Error("No announcement data was returned.");
        }

        savedAnnouncement = {
            primaryText: announcement.primaryText || "",
            secondaryText: announcement.secondaryText || "",
            isActive: announcement.isActive !== false
        };

        elements.primary.value = savedAnnouncement.primaryText;
        elements.secondary.value = savedAnnouncement.secondaryText;
        elements.active.checked = savedAnnouncement.isActive;

        updatePreview();
        updateStatus(savedAnnouncement.isActive);

    } catch (error) {
        console.error("Announcement loading error:", error);
        showMessage(error.message || "Unable to load announcement.", "error");

    } finally {
        elements.refreshButton.disabled = false;
        elements.refreshButton.textContent = "↻ Refresh";
    }
}

/* -------------------- SAVE ANNOUNCEMENT -------------------- */

async function saveAnnouncement(event) {
    event.preventDefault();
    clearMessage();

    const announcement = getFormData();

    if (!announcement.primaryText) {
        showMessage("Please enter the main announcement text.", "error");
        elements.primary.focus();
        return;
    }

    if (announcement.primaryText.length > 100) {
        showMessage("Main announcement cannot exceed 100 characters.", "error");
        return;
    }

    if (announcement.secondaryText.length > 150) {
        showMessage("Supporting text cannot exceed 150 characters.", "error");
        return;
    }

    elements.saveButton.disabled = true;
    elements.saveButton.textContent = "Saving...";

    try {
        const result = await announcementRequest("/announcement", {
            method: "PUT",
            body: JSON.stringify(announcement)
        });

        const updated = result.announcement || announcement;

        savedAnnouncement = {
            primaryText: updated.primaryText ?? announcement.primaryText,
            secondaryText: updated.secondaryText ?? announcement.secondaryText,
            isActive: updated.isActive ?? announcement.isActive
        };

        elements.primary.value = savedAnnouncement.primaryText;
        elements.secondary.value = savedAnnouncement.secondaryText;
        elements.active.checked = savedAnnouncement.isActive;

        updatePreview();
        updateStatus(savedAnnouncement.isActive);

        showMessage(
            result.message || "Announcement saved successfully.",
            "success"
        );

    } catch (error) {
        console.error("Announcement save error:", error);
        showMessage(error.message || "Unable to save announcement.", "error");

    } finally {
        elements.saveButton.disabled = false;
        elements.saveButton.innerHTML = 'Save announcement <span>→</span>';
    }
}

/* -------------------- RESET CHANGES -------------------- */

function resetAnnouncement() {
    if (!savedAnnouncement) return;

    elements.primary.value = savedAnnouncement.primaryText;
    elements.secondary.value = savedAnnouncement.secondaryText;
    elements.active.checked = savedAnnouncement.isActive;

    updatePreview();
    updateStatus(savedAnnouncement.isActive);
    clearMessage();
}

/* -------------------- INITIALIZATION -------------------- */

function initializeAnnouncementPage() {

    elements.primary.addEventListener("input", updatePreview);
    elements.secondary.addEventListener("input", updatePreview);
    elements.active.addEventListener("change", updatePreview);

    elements.form.addEventListener("submit", saveAnnouncement);
    elements.refreshButton.addEventListener("click", loadAnnouncement);
    elements.resetButton.addEventListener("click", resetAnnouncement);

    loadAnnouncement();
}

initializeAnnouncementPage();
