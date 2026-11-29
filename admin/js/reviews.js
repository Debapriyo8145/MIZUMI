"use strict";
const API_BASE_URL = "http://localhost:5000/api/v1";
const token = sessionStorage.getItem("mizumiAdminToken");
const email = sessionStorage.getItem("mizumiAdminEmail");
const $ = id => document.getElementById(id);
if (!token) window.location.replace("login.html");
if (email) $("adminEmail").textContent = email;
async function reviewRequest(endpoint, options = {}) {
    const headers = { Accept: "application/json", Authorization: "Bearer " + token, ...(options.headers || {}) };
    const response = await fetch(API_BASE_URL + endpoint, { ...options, headers });
    const result = await response.json().catch(() => ({}));
    if (response.status === 401 || response.status === 403) {
        sessionStorage.removeItem("mizumiAdminToken"); sessionStorage.removeItem("mizumiAdminEmail");
        window.location.replace("login.html"); throw new Error("Your admin session has expired.");
    }
    if (!response.ok || result.success === false) throw new Error(result.message || "Request failed.");
    return result;
}
function showReviewMessage(text, error = false) {
    const node = $("reviewMessage"); node.textContent = text;
    node.className = "review-message" + (error ? " error" : ""); node.hidden = false;
}
function reviewImageUrl(url) { return new URL(url, API_BASE_URL.replace(/\/api\/v1\/?$/, "")).href; }
async function loadReviewPhotos() {
    $("reviewGrid").innerHTML = '<p class="review-empty">Loading photos…</p>';
    try {
        const result = await reviewRequest("/reviews");
        const reviews = Array.isArray(result.reviews) ? result.reviews : [];
        $("reviewCount").textContent = reviews.length + (reviews.length === 1 ? " photo" : " photos");
        if (!reviews.length) {
            $("reviewGrid").innerHTML = '<p class="review-empty">No photos uploaded yet. Choose a photo above to add your first one.</p>'; return;
        }
        $("reviewGrid").innerHTML = reviews.map((review, index) => {
            const date = new Date(review.createdAt).toLocaleDateString("en-IN");
            return '<article class="review-photo-card"><img src="' + reviewImageUrl(review.imageUrl) + '" alt="Customer aquarium photo ' + (index + 1) + '" loading="lazy"><div class="review-photo-footer"><small>Photo ' + (index + 1) + ' · ' + date + '</small><button class="review-delete-button" type="button" data-delete="' + review._id + '">Delete</button></div></article>';
        }).join("");
    } catch (error) {
        $("reviewGrid").innerHTML = '<p class="review-empty"></p>'; $("reviewGrid").firstElementChild.textContent = error.message;
    }
}
$("reviewImage").addEventListener("change", () => { $("reviewFileName").textContent = $("reviewImage").files[0]?.name || "Choose a photo"; });
$("reviewUploadForm").addEventListener("submit", async event => {
    event.preventDefault(); const file = $("reviewImage").files[0]; if (!file) return;
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) return showReviewMessage("Choose a JPG, PNG or WebP image.", true);
    if (file.size > 8 * 1024 * 1024) return showReviewMessage("Image must be 8 MB or smaller.", true);
    const button = $("reviewUploadButton"); button.disabled = true; button.textContent = "Uploading…";
    try {
        const body = new FormData(); body.append("image", file);
        await reviewRequest("/reviews", { method: "POST", body });
        $("reviewUploadForm").reset(); $("reviewFileName").textContent = "Choose a photo";
        showReviewMessage("Photo uploaded successfully."); await loadReviewPhotos();
    } catch (error) { showReviewMessage(error.message, true); }
    finally { button.disabled = false; button.textContent = "Upload photo"; }
});
$("reviewGrid").addEventListener("click", async event => {
    const button = event.target.closest("[data-delete]"); if (!button) return;
    if (!window.confirm("Delete this photo permanently?")) return;
    button.disabled = true;
    try {
        await reviewRequest("/reviews/" + encodeURIComponent(button.dataset.delete), { method: "DELETE" });
        showReviewMessage("Photo deleted."); await loadReviewPhotos();
    } catch (error) { showReviewMessage(error.message, true); button.disabled = false; }
});
$("refreshReviews").addEventListener("click", loadReviewPhotos);
$("logoutButton").addEventListener("click", () => {
    sessionStorage.removeItem("mizumiAdminToken"); sessionStorage.removeItem("mizumiAdminEmail"); window.location.replace("login.html");
});
$("mobileMenuButton").addEventListener("click", () => {
    const open = $("adminSidebar").classList.toggle("show"); $("mobileMenuButton").setAttribute("aria-expanded", String(open));
});
document.querySelectorAll(".sidebar-group-toggle").forEach(button => button.addEventListener("click", () => {
    const group = button.closest(".sidebar-group"); const open = group.classList.toggle("is-open"); button.setAttribute("aria-expanded", String(open));
}));
loadReviewPhotos();
