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
  } catch(error) {
   console.error("Could not load homepage section content:",error);
  }
 }
 if(document.readyState==="loading") document.addEventListener("DOMContentLoaded",loadHomepageContent);
 else loadHomepageContent();
})();