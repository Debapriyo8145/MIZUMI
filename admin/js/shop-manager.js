"use strict";
(() => {
  const API = window.MIZUMI_API_BASE_URL;
  const TOKEN = "mizumiAdminToken";
  const EMAIL = "mizumiAdminEmail";
  const token = sessionStorage.getItem(TOKEN);
  const $ = id => document.getElementById(id);
  const form = $("shopContentForm");
  const fields = [
    "shopEyebrow", "shopHeading", "shopDescription", "shopNote",
    "shopCollectionEyebrow", "shopCollectionHeading", "shopCollectionHint",
    "shopProductsEyebrow", "shopProductsHeading", "shopProductsDescription",
    "shopCareEyebrow", "shopCareHeading", "shopCareDescription",
    "shopCareButtonText", "shopCareButtonUrl"
  ];
  const allowedImageTypes = ["image/jpeg", "image/png", "image/webp"];
  let cropper = null;
  let selectedFile = null;
  let objectUrl = null;
  let cropTarget = "hero";
  let cropInput = null;

  if (!token) {
    window.location.replace("login.html");
    return;
  }
  if (sessionStorage.getItem(EMAIL)) $("adminEmail").textContent = sessionStorage.getItem(EMAIL);

  const message = (text, error = false) => {
    const node = $("shopManagerMessage");
    node.textContent = text;
    node.className = "shop-manager-message" + (error ? " error" : "");
    node.hidden = false;
  };

  async function request(path, options = {}) {
    const headers = {
      Accept: "application/json",
      Authorization: "Bearer " + token,
      ...(options.headers || {})
    };
    const response = await fetch(API + path, { ...options, headers });
    const data = await response.json().catch(() => ({}));
    if (response.status === 401 || response.status === 403) {
      sessionStorage.removeItem(TOKEN);
      sessionStorage.removeItem(EMAIL);
      window.location.replace("login.html");
      throw new Error("Admin session expired.");
    }
    if (!response.ok || data.success === false) throw new Error(data.message || "Request failed.");
    return data;
  }

  function resolvedImageUrl(url) {
    if (!url) return "";
    return /^https?:\/\//i.test(url) ? url : new URL(url, new URL(API).origin).href;
  }

  function showShopImage(url) {
    const image = $("shopImagePreview");
    const empty = $("shopImageEmpty");
    if (!url) {
      image.removeAttribute("src");
      image.hidden = true;
      empty.hidden = false;
      return;
    }
    image.src = resolvedImageUrl(url);
    image.hidden = false;
    empty.hidden = true;
  }

  function showShopCategoryHero(category, url) {
    const image = $("shopHeroPreview-" + category);
    const empty = $("shopHeroEmpty-" + category);
    if (!image || !empty) return;
    if (!url) {
      image.removeAttribute("src");
      image.hidden = true;
      empty.hidden = false;
      return;
    }
    image.src = resolvedImageUrl(url);
    image.hidden = false;
    empty.hidden = true;
  }

  function showCollectionImage(category, url) {
    const image = $("shopCategoryPreview-" + category);
    const empty = $("shopCategoryEmpty-" + category);
    if (!image || !empty) return;
    if (!url) {
      image.removeAttribute("src");
      image.hidden = true;
      empty.hidden = false;
      return;
    }
    image.src = resolvedImageUrl(url);
    image.hidden = false;
    empty.hidden = true;
  }

  async function load() {
    try {
      const result = await request("/hero");
      const hero = result.hero || {};
      fields.forEach(name => { form.elements[name].value = hero[name] ?? ""; });
      showShopImage(hero.shopImageUrl || "");
      Object.entries(hero.shopHeroImages || {}).forEach(([category, url]) => showShopCategoryHero(category, url));
      Object.entries(hero.shopCategoryImages || {}).forEach(([category, url]) => showCollectionImage(category, url));
    } catch (error) {
      message(error.message, true);
    }
  }

  function closeCropper() {
    $("shopCropModal").hidden = true;
    document.body.classList.remove("shop-crop-open");
    if (cropper) {
      cropper.destroy();
      cropper = null;
    }
    if (objectUrl) {
      URL.revokeObjectURL(objectUrl);
      objectUrl = null;
    }
    if (cropInput) cropInput.value = "";
    cropInput = null;
    selectedFile = null;
  }

  function openCropper(file, target, input) {
    if (typeof Cropper === "undefined") {
      message("Image editor could not load. Check your internet connection and reload this page.", true);
      return;
    }
    selectedFile = file;
    cropTarget = target;
    cropInput = input;
    objectUrl = URL.createObjectURL(file);
    const image = $("shopCropSource");
    image.src = objectUrl;
    $("shopCropModal").hidden = false;
    document.body.classList.add("shop-crop-open");
    if (cropper) cropper.destroy();
    image.onload = () => {
      const isHero = target === "hero" || target.startsWith("shop-hero:");
      cropper = new Cropper(image, {
        viewMode: 1,
        dragMode: "move",
        aspectRatio: isHero ? 3.46 : 1.5,
        autoCropArea: 1,
        restore: false,
        guides: true,
        center: true,
        highlight: false,
        background: false,
        responsive: true,
        movable: true,
        zoomable: true,
        rotatable: true,
        scalable: false,
        checkOrientation: true
      });
    };
  }

  function attachFilePicker(input, target, status) {
    input.addEventListener("change", event => {
      const file = event.target.files?.[0];
      if (!file) return;
      if (!allowedImageTypes.includes(file.type) || file.size > 8 * 1024 * 1024) {
        status.textContent = "Choose JPG, PNG or WebP under 8 MB.";
        input.value = "";
        return;
      }
      openCropper(file, target, input);
    });
  }

  attachFilePicker($("shopHeroImage"), "hero", $("shopHeroUploadStatus"));
  document.querySelectorAll(".shop-hero-file").forEach(input => {
    attachFilePicker(input, "shop-hero:" + input.dataset.category, $("shopHeroStatus-" + input.dataset.category));
  });
  document.querySelectorAll(".shop-category-file").forEach(input => {
    attachFilePicker(input, "collection:" + input.dataset.category, $("shopCategoryStatus-" + input.dataset.category));
  });

  async function removeShopHero(category) {
    const button = category ? document.querySelector(`[data-remove-shop-hero="${category}"]`) : $("removeShopHeroImage");
    const status = category ? $("shopHeroStatus-" + category) : $("shopHeroUploadStatus");
    button.disabled = true;
    try {
      const payload = category ? { shopHeroImages: { [category]: "" } } : { shopImageUrl: "" };
      await request("/hero", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });
      if (category) showShopCategoryHero(category, "");
      else showShopImage("");
      status.textContent = category ? "Removed. This category now uses the default Shop hero." : "Default Shop hero removed.";
      message(category ? "Category hero removed." : "Default Shop hero removed.");
    } catch (error) {
      status.textContent = error.message;
      message(error.message, true);
    } finally {
      button.disabled = false;
    }
  }

  $("removeShopHeroImage").addEventListener("click", () => removeShopHero(null));
  document.querySelectorAll("[data-remove-shop-hero]").forEach(button => {
    button.addEventListener("click", () => removeShopHero(button.dataset.removeShopHero));
  });

  $("shopCropZoomIn").addEventListener("click", () => cropper?.zoom(0.1));
  $("shopCropZoomOut").addEventListener("click", () => cropper?.zoom(-0.1));
  $("shopCropRotate").addEventListener("click", () => cropper?.rotate(90));
  $("shopCropReset").addEventListener("click", () => cropper?.reset());
  $("shopCropClose").addEventListener("click", closeCropper);
  $("shopCropCancel").addEventListener("click", closeCropper);
  $("shopCropModal").addEventListener("click", event => {
    if (event.target === $("shopCropModal")) closeCropper();
  });
  document.addEventListener("keydown", event => {
    if (event.key === "Escape" && !$("shopCropModal").hidden) closeCropper();
  });

  $("shopCropConfirm").addEventListener("click", async () => {
    if (!cropper || !selectedFile) return;
    const button = $("shopCropConfirm");
    const isDefault = cropTarget === "hero";
    const isCategoryHero = cropTarget.startsWith("shop-hero:");
    const category = isCategoryHero ? cropTarget.slice("shop-hero:".length) : cropTarget.slice("collection:".length);
    const status = isDefault ? $("shopHeroUploadStatus")
      : isCategoryHero ? $("shopHeroStatus-" + category) : $("shopCategoryStatus-" + category);
    button.disabled = true;
    status.textContent = "Cropping and uploading image…";
    try {
      const canvas = cropper.getCroppedCanvas(isDefault || isCategoryHero
        ? { width: 2400, height: 694, minWidth: 1200, minHeight: 347, fillColor: "#142d28", imageSmoothingEnabled: true, imageSmoothingQuality: "high" }
        : { width: 1200, height: 800, minWidth: 600, minHeight: 400, fillColor: "#ffffff", imageSmoothingEnabled: true, imageSmoothingQuality: "high" });
      if (!canvas) throw new Error("Could not create the cropped image. Try another image.");
      const blob = await new Promise((resolve, reject) => canvas.toBlob(
        result => result ? resolve(result) : reject(new Error("Image crop failed.")), "image/webp", 0.9
      ));
      const body = new FormData();
      body.append("image", blob, `shop-${category || "page"}-hero.webp`);
      const path = isDefault ? "/hero/shop-image"
        : isCategoryHero ? "/hero/shop-hero-image/" + encodeURIComponent(category)
          : "/hero/shop-category-image/" + encodeURIComponent(category);
      const result = await request(path, { method: "POST", body });
      if (isDefault) {
        showShopImage(result.imageUrl || result.hero?.shopImageUrl || "");
      } else if (isCategoryHero) {
        showShopCategoryHero(category, result.imageUrl || "");
      } else {
        showCollectionImage(category, result.imageUrl || "");
      }
      status.textContent = "Image saved.";
      message("Shop hero image saved independently.");
      closeCropper();
    } catch (error) {
      status.textContent = error.message;
      message(error.message, true);
    } finally {
      button.disabled = false;
    }
  });

  form.addEventListener("submit", async event => {
    event.preventDefault();
    const button = $("saveShopContent");
    button.disabled = true;
    try {
      const payload = {};
      fields.forEach(name => { payload[name] = form.elements[name].value.trim(); });
      await request("/hero", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });
      message("Shop page content saved and published.");
    } catch (error) {
      message(error.message, true);
    } finally {
      button.disabled = false;
    }
  });

  $("logoutButton").addEventListener("click", () => {
    sessionStorage.removeItem(TOKEN);
    sessionStorage.removeItem(EMAIL);
    window.location.replace("login.html");
  });
  $("mobileMenuButton").addEventListener("click", () => {
    $("adminSidebar").classList.toggle("open");
    $("adminSidebar").classList.toggle("show");
  });
  document.querySelectorAll(".sidebar-group-toggle").forEach(button => button.addEventListener("click", () => {
    const group = button.closest(".sidebar-group");
    const open = group.classList.toggle("is-open");
    button.setAttribute("aria-expanded", String(open));
  }));
  load();
})();
