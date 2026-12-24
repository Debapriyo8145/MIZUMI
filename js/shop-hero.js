(() => {
  "use strict";
  const API_BASE = "http://localhost:5000/api/v1";
  const text = (id, value) => { const node = document.getElementById(id); if (node && typeof value === "string") node.textContent = value; };
  const url = value => value && (value.startsWith("https://") || value.startsWith("http://")) ? value : value ? new URL(value, new URL(API_BASE).origin).href : "";
  fetch(`${API_BASE}/hero`, { headers: { Accept: "application/json" } })
    .then(response => response.ok ? response.json() : null)
    .then(data => {
      if (!data?.success || !data.hero) return;
      const hero = data.hero;
      text("shopIntroEyebrow", hero.shopEyebrow);
      text("shopIntroDescription", hero.shopDescription);
      text("shopIntroNote", hero.shopNote);
      text("shopCollectionEyebrow", hero.shopCollectionEyebrow);
      text("shopCollectionHeading", hero.shopCollectionHeading);
      text("shopCollectionHint", hero.shopCollectionHint);
      text("shopProductsEyebrow", hero.shopProductsEyebrow);
      text("shopProductsHeading", hero.shopProductsHeading);
      text("shopProductsDescription", hero.shopProductsDescription);
      text("shopCareEyebrow", hero.shopCareEyebrow);
      text("shopCareHeading", hero.shopCareHeading);
      text("shopCareDescription", hero.shopCareDescription);
      const button = document.getElementById("shopCareButton");
      if (button && hero.shopCareButtonText) { button.childNodes[0].textContent = hero.shopCareButtonText + " "; }
      if (button && hero.shopCareButtonUrl) button.href = hero.shopCareButtonUrl;
      const heading = document.getElementById("shopIntroHeading");
      if (heading && hero.shopHeading) heading.textContent = hero.shopHeading;
      const categoryImages = hero.shopCategoryImages || {};
      Object.entries(categoryImages).forEach(([category, imageUrl]) => {
        const imageNode = document.querySelector(`#shopCategoryStrip [data-category="${category}"] .shop-category-image img`);
        if (imageNode && imageUrl) { imageNode.src = url(imageUrl); imageNode.hidden = false; const fallback = imageNode.parentElement.querySelector(".shop-category-image-fallback"); if (fallback) fallback.hidden = true; }
      });
      const image = url(hero.shopImageUrl);
      if (image) document.getElementById("shopIntro").style.setProperty("--shop-intro-background", `url("${image.replace(/"/g, "%22")}")`);
    })
    .catch(error => console.warn("Shop page content unavailable; using default content.", error));
})();
