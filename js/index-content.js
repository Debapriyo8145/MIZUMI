(() => {
 "use strict";
 const API = ((window.MIZUMI_API_BASE_URL || document.querySelector('meta[name="mizumi-api-base-url"]')?.content?.trim() || (["localhost", "127.0.0.1", "::1"].includes(window.location.hostname) ? `${window.location.protocol}//${window.location.hostname}:5000/api/v1` : `${window.location.origin}/api/v1`)).replace(/\/+$/, ""));
 const safeUrl = value => {
  const url = String(value || "").trim();
  return url && !/^(javascript|data|vbscript):/i.test(url) && !url.startsWith("//") ? url : "#";
 };
 const setText = (node,value) => { if(node && value !== undefined) node.textContent = value; };
 const setButtonText = (button,value) => {
  if(!button || value === undefined) return;
  const icon = button.querySelector("i");
  if(icon) button.replaceChildren(document.createTextNode(String(value) + " "), icon);
  else button.textContent = value;
 };
 const applySection = (section, root, selectors = {}) => {
  if(!root) return;
  root.hidden = section.isActive === false;
  setText(root.querySelector(selectors.eyebrow || ".eyebrow"), section.eyebrow);
  setText(root.querySelector(selectors.heading || "h2"), section.heading);
  setText(root.querySelector(selectors.description || "p"), section.description);
  const button = root.querySelector(selectors.button || "a");
  if(button) {
   if(section.buttonText !== undefined) setButtonText(button,section.buttonText);
   if(section.buttonUrl !== undefined) button.href = safeUrl(section.buttonUrl);
  }
 };
 const safeText = value => String(value ?? "");
 const youtubeThumbnail = value => {
  try {
   const url = new URL(String(value || "").trim());
   let id = "";
   if(url.hostname === "youtu.be") id = url.pathname.split("/").filter(Boolean)[0] || "";
   else if(/(^|\.)youtube\.com$/i.test(url.hostname)) {
    id = url.searchParams.get("v") || "";
    if(!id) {
     const parts = url.pathname.split("/").filter(Boolean);
     if(["shorts","embed","live"].includes(parts[0])) id = parts[1] || "";
    }
   }
   return /^[A-Za-z0-9_-]{11}$/.test(id) ? `https://img.youtube.com/vi/${id}/hqdefault.jpg` : "";
  } catch { return ""; }
 };
 const renderSocialItems = (items, platform) => {
  if(!Array.isArray(items)) return "";
  return items.slice(0,12).map(item => {
   if(platform === "youtube" && item && !item.imageUrl) item = { ...item, imageUrl: youtubeThumbnail(item.url) };
   return item;
  }).filter(item => item && item.title && item.imageUrl && item.url).map(item => {
   const href = safeUrl(item.url);
   const image = safeUrl(item.imageUrl);
   const title = safeText(item.title);
   const description = safeText(item.description || "");
   const alt = safeText(item.imageAlt || item.title);
   const isExternal = /^https:\/\//i.test(href);
   if(platform === "instagram") return `
    <a class="home-instagram-card" href="${esc(href)}" target="${isExternal ? "_blank" : "_self"}" ${isExternal ? 'rel="noopener noreferrer"' : ""} aria-label="Open Instagram post: ${esc(title)}">
     <img src="${esc(image)}" alt="${esc(alt)}" loading="lazy" decoding="async">
     <span class="home-instagram-card-overlay">
      <i class="fa-brands fa-instagram" aria-hidden="true"></i>
      <strong>${esc(title)}</strong>
      ${description ? `<small>${esc(description)}</small>` : ""}
     </span>
     <span class="home-social-open" aria-hidden="true"><i class="fa-solid fa-arrow-up-right-from-square"></i></span>
    </a>`;
   return `
    <a class="home-youtube-card" href="${esc(href)}" target="${isExternal ? "_blank" : "_self"}" ${isExternal ? 'rel="noopener noreferrer"' : ""} aria-label="Watch video: ${esc(title)}">
     <span class="home-youtube-thumb">
      <img src="${esc(image)}" alt="${esc(alt)}" loading="lazy" decoding="async">
      <span class="home-youtube-play" aria-hidden="true"><i class="fa-brands fa-youtube"></i></span>
     </span>
     <span class="home-youtube-card-copy"><strong>${esc(title)}</strong>${description ? `<small>${esc(description)}</small>` : ""}</span>
    </a>`;
  }).join("");
 };
 const renderSocialShowcase = section => {
  const root = document.getElementById("homeSocialShowcase");
  const instagram = document.getElementById("homeInstagramBlock");
  const youtube = document.getElementById("homeYoutubeBlock");
  if(!root || !instagram || !youtube || !section) return;

  const instagramItems = Array.isArray(section.instagramItems) ? section.instagramItems : [];
  const youtubeItems = Array.isArray(section.youtubeItems) ? section.youtubeItems.map(item =>
   item && !item.imageUrl ? { ...item, imageUrl: youtubeThumbnail(item.url) } : item
  ) : [];
  const showInstagram = section.isActive !== false && section.instagramActive !== false && instagramItems.length > 0;
  const showYoutube = section.isActive !== false && section.youtubeActive !== false && youtubeItems.length > 0;

  instagram.hidden = !showInstagram;
  youtube.hidden = !showYoutube;
  root.hidden = !showInstagram && !showYoutube;
  if(root.hidden) return;

  setText(document.getElementById("homeInstagramEyebrow"), section.instagramEyebrow || "FROM OUR INSTAGRAM");
  setText(document.getElementById("homeInstagramHeading"), section.instagramHeading || "Straight from our tanks, every day");
  setText(document.getElementById("homeInstagramDescription"), section.instagramDescription || "");
  setText(document.getElementById("homeYoutubeEyebrow"), section.youtubeEyebrow || "ON OUR YOUTUBE");
  setText(document.getElementById("homeYoutubeHeading"), section.youtubeHeading || "Watch the fish, before they swim home");
  setText(document.getElementById("homeYoutubeDescription"), section.youtubeDescription || "");

  const instagramButton = document.getElementById("homeInstagramButton");
  const instagramUrl = safeUrl(section.instagramButtonUrl);
  if(instagramButton) {
   instagramButton.hidden = !section.instagramButtonUrl || instagramUrl === "#";
   if(!instagramButton.hidden) instagramButton.href = instagramUrl;
   setButtonText(instagramButton, section.instagramButtonText || "Follow us on Instagram");
  }

  const youtubeButton = document.getElementById("homeYoutubeButton");
  const youtubeUrl = safeUrl(section.youtubeButtonUrl);
  if(youtubeButton) {
   youtubeButton.hidden = !section.youtubeButtonUrl || youtubeUrl === "#";
   if(!youtubeButton.hidden) youtubeButton.href = youtubeUrl;
   setButtonText(youtubeButton, section.youtubeButtonText || "Subscribe");
  }

  const instagramCards = document.getElementById("homeInstagramCards");
  const youtubeCards = document.getElementById("homeYoutubeCards");
  if(instagramCards) instagramCards.innerHTML = renderSocialItems(instagramItems,"instagram");
  if(youtubeCards) youtubeCards.innerHTML = renderSocialItems(youtubeItems,"youtube");
 };
 const esc = value => String(value ?? "").replace(/[&<>"']/g, character => ({
  "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"
 }[character]));
 async function loadHomepageContent() {
  try {
   const response = await fetch(API + "/homepage-content", {headers:{Accept:"application/json"}});
   if(!response.ok) throw new Error("Homepage content request failed: " + response.status);
   const result = await response.json();
   if(!result.success || !Array.isArray(result.sections)) return;
   const byKey = Object.fromEntries(result.sections.map(section => [section.key,section]));
   const benefits = byKey.benefits;
   const benefitsRoot = document.getElementById("homeBenefits");
   if(benefits && benefitsRoot) {
    benefitsRoot.hidden = benefits.isActive === false;
    benefitsRoot.querySelectorAll(".benefit").forEach((card,index) => {
     const item = benefits.items?.[index]; if(!item) return;
     setText(card.querySelector("strong"),item.title);
     setText(card.querySelector("small"),item.description);
    });
   }
   const categories = byKey.categories, categoriesRoot = document.getElementById("categories");
   if(categories && categoriesRoot) {
    applySection(categories,categoriesRoot);
    categoriesRoot.querySelectorAll(".category-card").forEach((card,index) => {
     const item = categories.items?.[index]; if(!item) return;
     const anchor = card.matches("a") ? card : card.querySelector("a");
     if(anchor) anchor.href = safeUrl(item.url);
     setText(card.querySelector("h3"),item.title);
     setText(card.querySelector("span"),item.description);
     const image = card.querySelector("img");
     if(image) { if(item.imageUrl) image.src = item.imageUrl; if(item.imageAlt) image.alt = item.imageAlt; }
    });
   }
   const banner = byKey.featureBanner, bannerRoot = document.getElementById("homeFeatureBanner");
   if(banner && bannerRoot) {
    applySection(banner,bannerRoot,{heading:"h2",button:"a"});
    const heading = bannerRoot.querySelector("h2"); if(heading && banner.heading) heading.style.whiteSpace="pre-line";
   }
   for(const [key,id] of [["fish","fish"],["essentials","essentials"],["plants","aquatic-plants"],["hardscape","hardscape"]]) {
    const section=byKey[key], root=document.getElementById(id);
    if(section && root) applySection(section,root,{heading:".section-topline h2",eyebrow:".section-topline .eyebrow",description:".section-topline p",button:".section-topline a"});
   }
   const order = byKey.orderProcess, orderRoot=document.getElementById("order-process");
   if(order && orderRoot) {
    applySection(order,orderRoot,{heading:".order-process-heading h2",eyebrow:".order-process-heading .eyebrow",description:".order-process-heading p"});
    orderRoot.querySelectorAll(".order-process-step, .process-card, .order-step").forEach((card,index)=>{
     const item=order.items?.[index]; if(item){setText(card.querySelector("h3"),item.title);setText(card.querySelector("p"),item.description);}
    });
   }
   const location=byKey.storeLocation, locationRoot=document.getElementById("storeLocation");
   if(location && locationRoot) applySection(location,locationRoot,{heading:"h2",description:"p",button:"a"});
   const services=byKey.services, servicesRoot=document.getElementById("services");
   if(services && servicesRoot) {
    applySection(services,servicesRoot,{heading:".section-heading h2, h2",eyebrow:".section-heading .eyebrow, .eyebrow",description:".section-heading p"});
    const cards=servicesRoot.querySelectorAll(".service-card, .service-item, .services-grid article");
    cards.forEach((card,index)=>{const item=services.items?.[index];if(!item)return;setText(card.querySelector("h3"),item.title);setText(card.querySelector("p"),item.description);const a=card.querySelector("a");if(a){if(item.buttonText)a.textContent=item.buttonText;if(item.buttonUrl)a.href=safeUrl(item.buttonUrl);}});
   }
   const cta=byKey.cta, ctaRoot=document.getElementById("homeCta");
   if(cta && ctaRoot) applySection(cta,ctaRoot,{heading:"h2",description:"p",button:"a, .btn"});
   renderSocialShowcase(byKey.socialMedia);
  } catch(error) {
   console.error("Could not load homepage section content:",error);
  }
 }
 document.addEventListener("click", event => {
  const button = event.target.closest("[data-social-scroll]");
  if(!button) return;
  const trackId = button.dataset.socialScroll === "instagram" ? "homeInstagramCards" : "homeYoutubeCards";
  const track = document.getElementById(trackId);
  if(!track) return;
  const direction = Number(button.dataset.direction) < 0 ? -1 : 1;
  const firstCard = track.firstElementChild;
  const distance = firstCard ? firstCard.getBoundingClientRect().width + 14 : track.clientWidth * .8;
  track.scrollBy({ left: direction * distance * 2, behavior: "smooth" });
 });
 if(document.readyState==="loading") document.addEventListener("DOMContentLoaded",loadHomepageContent);
 else loadHomepageContent();
})();
