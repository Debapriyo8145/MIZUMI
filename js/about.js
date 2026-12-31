"use strict";
const ABOUT_API = ((window.MIZUMI_API_BASE_URL || document.querySelector('meta[name="mizumi-api-base-url"]')?.content?.trim() || (["localhost", "127.0.0.1", "::1"].includes(window.location.hostname) ? `${window.location.protocol}//${window.location.hostname}:5000/api/v1` : `${window.location.origin}/api/v1`)).replace(/\/+$/, ""));
const aboutRoot = document.getElementById("aboutDynamicContent");
const escapeAbout = value => String(value || "").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
function aboutImage(url){ if(!url)return ""; try{return new URL(url, new URL(ABOUT_API).origin).href;}catch{return "";} }
function aboutButton(section, extra=""){ if(!section.buttonText || !section.buttonUrl)return ""; const external=/^https?:\/\//i.test(section.buttonUrl); return '<a class="'+extra+'" href="'+escapeAbout(section.buttonUrl)+'" '+(external?'target="_blank" rel="noopener"':'')+'>'+escapeAbout(section.buttonText)+' <i class="fa-solid fa-arrow-right"></i></a>'; }
function renderAboutSection(s, headingTag = "h2"){
 const imageList=Array.isArray(s.images)&&s.images.length?s.images:(s.imageUrl?[s.imageUrl]:[]);
 const image=imageList.length?'<div class="about-dynamic-image about-image-carousel" data-about-carousel><div class="about-carousel-track">'+imageList.map((url,index)=>'<div class="about-carousel-slide '+(index===0?'is-active':'')+'"><img src="'+escapeAbout(aboutImage(url))+'" alt="'+escapeAbout(s.imageAlt)+'" loading="lazy"></div>').join('')+'</div>'+(imageList.length>1?'<button class="about-carousel-arrow prev" type="button" data-carousel-prev aria-label="Previous image"><i class="fa-solid fa-chevron-left"></i></button><button class="about-carousel-arrow next" type="button" data-carousel-next aria-label="Next image"><i class="fa-solid fa-chevron-right"></i></button><span class="about-carousel-count">1 / '+imageList.length+'</span>':'')+'<span>'+escapeAbout(s.caption)+'</span></div>':'<div class="about-dynamic-image about-image-empty"><span>MIZUMI AQUATICS</span></div>';
 if(s.key==="meet") return '<section class="about-dynamic-section about-meet"><div class="container-custom about-dynamic-grid">'+image+'<div><span class="about-eyebrow dark">'+escapeAbout(s.eyebrow)+'</span><'+headingTag+'>'+escapeAbout(s.heading)+'</'+headingTag+'><p>'+escapeAbout(s.description)+'</p>'+aboutButton(s,"about-text-link")+'</div></div></section>';
 if(s.key==="care") return '<section class="about-dynamic-section about-care"><div class="container-custom about-dynamic-grid reverse"><div><span class="about-eyebrow dark">'+escapeAbout(s.eyebrow)+'</span><'+headingTag+'>'+escapeAbout(s.heading)+'</'+headingTag+'><p>'+escapeAbout(s.description)+'</p>'+aboutButton(s,"about-text-link")+'</div>'+image+'</div></section>';
 if(s.key==="support") return '<section class="about-dynamic-section about-support"><div class="container-custom about-centered"><span class="about-eyebrow dark">'+escapeAbout(s.eyebrow)+'</span><'+headingTag+'>'+escapeAbout(s.heading)+'</'+headingTag+'><p>'+escapeAbout(s.description)+'</p>'+aboutButton(s,"about-dynamic-button")+'</div></section>';
 if(s.key==="customers") return '<section class="about-dynamic-section about-customers"><div class="container-custom"><div class="about-centered"><span class="about-eyebrow dark">'+escapeAbout(s.eyebrow)+'</span><'+headingTag+'>'+escapeAbout(s.heading)+'</'+headingTag+'><p>'+escapeAbout(s.description)+'</p></div>'+image+'<div id="aboutCustomerPhotos" class="about-customer-photos"></div></div></section>';
 if(s.key==="services") return '<section class="about-dynamic-section about-services-dynamic"><div class="container-custom about-dynamic-grid">'+image+'<div><span class="about-eyebrow dark">'+escapeAbout(s.eyebrow)+'</span><'+headingTag+'>'+escapeAbout(s.heading)+'</'+headingTag+'><p>'+escapeAbout(s.description)+'</p>'+aboutButton(s,"about-text-link")+'</div></div></section>';
 if(s.key==="visit") return '<section class="about-dynamic-section about-visit"><div class="container-custom about-centered"><span class="about-eyebrow">'+escapeAbout(s.eyebrow)+'</span><'+headingTag+'>'+escapeAbout(s.heading)+'</'+headingTag+'><p>'+escapeAbout(s.description)+'</p>'+aboutButton(s,"about-light-button")+'<div class="about-map"><iframe title="MIZUMI Aquatics store map" data-store-field="map" src="https://maps.google.com/maps?q=5H78%2BM59%2C%20Panthapara%2C%20Ranaghat%2C%20West%20Bengal%20741201&z=16&output=embed" loading="lazy" referrerpolicy="no-referrer-when-downgrade"></iframe></div></div></section>';
 return "";
}
function applyAboutStoreMap() {
 const settings=window.mizumiStoreSettings;
 const frame=aboutRoot?.querySelector("[data-store-field='map']");
 if(!settings||!frame)return;
 const address=[settings.addressLine,settings.city,settings.district,settings.state,settings.postalCode,settings.country].filter(Boolean).join(", ");
 frame.src="https://maps.google.com/maps?q="+encodeURIComponent(address)+"&z=16&output=embed";
}
document.addEventListener("mizumi:settings-loaded",applyAboutStoreMap);
async function loadAboutCustomerPhotos(){
 const target=document.getElementById("aboutCustomerPhotos"); if(!target)return;
 try{const r=await fetch(ABOUT_API+"/reviews");const data=await r.json();const photos=Array.isArray(data.reviews)?data.reviews:[];const photoUrls=photos.map(photo=>aboutImage(photo.imageUrl)).filter(Boolean);if(!photoUrls.length){target.innerHTML='<p class="about-no-photos">Customer photos will appear here as they are shared.</p>';return;}
 target.innerHTML=photoUrls.map((url,i)=>'<button class="about-customer-photo" type="button" data-about-story="'+i+'" aria-label="View customer aquarium photo '+(i+1)+'"><img src="'+escapeAbout(url)+'" alt="Customer aquarium photo '+(i+1)+'" loading="lazy"></button>').join("");
 target.addEventListener("click",e=>{const b=e.target.closest("[data-about-story]");if(b)window.CustomerStoryViewer?.open(photoUrls,Number(b.dataset.aboutStory));});
 }catch{target.innerHTML="";}
}
async function loadAboutPage(){
 if(!aboutRoot)return;
 try{const response=await fetch(ABOUT_API+"/about");if(!response.ok)throw new Error("About page unavailable");const data=await response.json();const sections=(data.sections||[]).filter(s=>s.isActive!==false);aboutRoot.innerHTML=sections.map((section,index)=>renderAboutSection(section,index===0?"h1":"h2")).join("");applyAboutStoreMap();
 aboutRoot.querySelectorAll("[data-about-carousel]").forEach(carousel=>{
  const slides=Array.from(carousel.querySelectorAll(".about-carousel-slide"));if(slides.length<2)return;
  let index=0;const count=carousel.querySelector(".about-carousel-count");
  const show=next=>{index=(next+slides.length)%slides.length;slides.forEach((slide,i)=>slide.classList.toggle("is-active",i===index));count.textContent=(index+1)+" / "+slides.length;};
  let autoSlide=null;
  const stop=()=>{clearInterval(autoSlide);autoSlide=null;};
  const start=()=>{stop();if(!window.matchMedia("(prefers-reduced-motion: reduce)").matches)autoSlide=setInterval(()=>show(index+1),5000);};
  carousel.querySelector("[data-carousel-prev]").addEventListener("click",()=>{show(index-1);start();});
  carousel.querySelector("[data-carousel-next]").addEventListener("click",()=>{show(index+1);start();});
  carousel.addEventListener("mouseenter",stop);
  carousel.addEventListener("mouseleave",start);
  carousel.addEventListener("focusin",stop);
  carousel.addEventListener("focusout",event=>{if(!carousel.contains(event.relatedTarget))start();});
  start();
 });
 await loadAboutCustomerPhotos();}
 catch(error){console.error(error);aboutRoot.innerHTML='<section class="about-dynamic-section"><div class="container-custom"><p>We could not load this page right now. Please try again shortly.</p></div></section>';}
}
loadAboutPage();
try{const cart=JSON.parse(localStorage.getItem("mizumi_cart")||"[]");const count=Array.isArray(cart)?cart.reduce((n,item)=>n+Number(item.quantity||0),0):0;const node=document.getElementById("aboutCartCount");if(node)node.textContent=count;}catch{}
document.getElementById("aboutCurrentYear").textContent=new Date().getFullYear();
const toggle=document.getElementById("aboutMobileToggle"),nav=document.getElementById("aboutNavLinks");
toggle?.addEventListener("click",()=>{const open=nav.classList.toggle("show");toggle.setAttribute("aria-expanded",String(open));toggle.innerHTML=open?'<i class="fa-solid fa-xmark"></i>':'<i class="fa-solid fa-bars"></i>';});
nav?.querySelectorAll("a").forEach(a=>a.addEventListener("click",()=>{nav.classList.remove("show");toggle?.setAttribute("aria-expanded","false");}));
