document.addEventListener("DOMContentLoaded", () => {
  try {
    const saved = JSON.parse(localStorage.getItem("mizumi_wishlist") || "[]");
    const count = Array.isArray(saved) ? saved.length : 0;
    document.querySelectorAll(".wishlist-nav-count").forEach(el => {
      el.textContent = count;
      el.classList.toggle("d-none", count === 0);
    });
  } catch (error) {
    console.warn("Could not read wishlist count:", error);
  }
});