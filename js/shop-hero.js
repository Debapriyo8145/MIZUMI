(() => {
  "use strict";
  const API_BASE = "http://localhost:5000/api/v1";
  const imageWrap = document.getElementById("shopIntroImage");
  const image = document.getElementById("shopIntroImageElement");
  if (!imageWrap || !image) return;

  fetch(`${API_BASE}/hero`, { headers: { Accept: "application/json" } })
    .then(response => response.ok ? response.json() : null)
    .then(data => {
      const imageUrl = data?.success && data.hero?.shopImageUrl;
      if (!imageUrl) return;
      const resolvedUrl = /^https?:\/\//i.test(imageUrl)
        ? imageUrl
        : new URL(imageUrl, new URL(API_BASE).origin).href;
      image.src = resolvedUrl;
      imageWrap.hidden = false;
    })
    .catch(error => console.warn("Shop intro image unavailable; using the default layout.", error));
})();
