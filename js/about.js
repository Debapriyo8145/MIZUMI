"use strict";
const ABOUT_API = "http://localhost:5000/api/v1";
const aboutRoot = document.getElementById("aboutDynamicContent");
const escapeAbout = value => String(value || "").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
function aboutImage(url){ if(!url)return ""; try{return new URL(url,"http://localhost:5000").href;}catch{return "";} }
function aboutButton(section, extra=""){ if(!section.buttonText || !section.buttonUrl)return ""; const external=/^https?:\/\//i.test(section.buttonUrl); return '<a class="'+extra+'" href="'+escapeAbout(section.buttonUrl)+'" '+(external?'target="_blank" rel="noopener"':'')+'>'+escapeAbout(section.buttonText)+' <i class="fa-solid fa-arrow-right"></i></a>'; }
function renderAboutSection(s){
 const img=aboutImage(s.imageUrl);
 const image=img?'<div class="about-dynamic-image"><img src="'+escapeAbout(img)+'" alt="'+escapeAbout(s.imageAlt)+'" loading="lazy"><span>'+escapeAbout(s.caption)+'</span></div>':'<div class="about-dynamic-image about-image-empty"><span>MIZUMI AQUATICS</span></div>';
 if(s.key==="meet") return '<section class="about-dynamic-section about-meet"><div class="container-custom about-dynamic-grid">'+image+'<div><span class="about-eyebrow dark">'+escapeAbout(s.eyebrow)+'</span><h2>'+escapeAbout(s.heading)+'</h2><p>'+escapeAbout(s.description)+'</p>'+aboutButton(s,"about-text-link")+'</div></div></section>';
 if(s.key==="care") return '<section class="about-dynamic-section about-care"><div class="container-custom about-dynamic-grid reverse"><div><span class="about-eyebrow dark">'+escapeAbout(s.eyebrow)+'</span><h2>'+escapeAbout(s.heading)+'</h2><p>'+escapeAbout(s.description)+'</p>'+aboutButton(s,"about-text-link")+'</div>'+image+'</div></section>';
 if(s.key==="support") return '<section class="about-dynamic-section about-support"><div class="container-custom about-centered"><span class="about-eyebrow dark">'+escapeAbout(s.eyebrow)+'</span><h2>'+escapeAbout(s.heading)+'</h2><p>'+escapeAbout(s.description)+'</p>'+aboutButton(s,"about-dynamic-button")+'</div></section>';
 if(s.key==="customers") return '<section class="about-dynamic-section about-customers"><div class="container-custom"><div class="about-centered"><span class="about-eyebrow dark">'+escapeAbout(s.eyebrow)+'</span><h2>'+escapeAbout(s.heading)+'</h2><p>'+escapeAbout(s.description)+'</p></div><div id="aboutCustomerPhotos" class="about-customer-photos"></div></div></section>';
 if(s.key==="services") return '<section class="about-dynamic-section about-services-dynamic"><div class="container-custom about-dynamic-grid">'+image+'<div><span class="about-eyebrow dark">'+escapeAbout(s.eyebrow)+'</span><h2>'+escapeAbout(s.heading)+'</h2><p>'+escapeAbout(s.description)+'</p>'+aboutButton(s,"about-text-link")+'</div></div></section>';
 if(s.key==="visit") return '<section class="about-dynamic-section about-visit"><div class="container-custom about-centered"><span class="about-eyebrow">'+escapeAbout(s.eyebrow)+'</span><h2>'+escapeAbout(s.heading)+'</h2><p>'+escapeAbout(s.description)+'</p>'+aboutButton(s,"about-light-button")+'<div class="about-map"><iframe title="MIZUMI Aquatics store map" src="https://maps.google.com/maps?q=5H78%2BM59%2C%20Panthapara%2C%20Ranaghat%2C%20West%20Bengal%20741201&z=16&output=embed" loading="lazy" referrerpolicy="no-referrer-when-downgrade"></iframe></div></div></section>';
 return "";
}
async function loadAboutCustomerPhotos(){
 const target=document.getElementById("aboutCustomerPhotos"); if(!target)return;
 try{const r=await fetch(ABOUT_API+"/reviews");const data=await r.json();const photos=Array.isArray(data.reviews)?data.reviews:[];if(!photos.length){target.innerHTML='<p class="about-no-photos">Customer photos will appear here as they are shared.</p>';return;}
 target.innerHTML=photos.map((p,i)=>'<button class="about-customer-photo" type="button" data-about-story="'+i+'"><img src="'+escapeAbout(aboutImage(p.imageUrl))+'" alt="Customer aquarium photo '+(i+1)+'" loading="lazy"></button>').join("");
 target.addEventListener("click",e=>{const b=e.target.closest("[data-about-story]");if(b){const homeGallery=document.querySelector("#customerReviewGallery [data-customer-story]");if(homeGallery){homeGallery.click();return;}window.open(aboutImage(photos[Number(b.dataset.aboutStory)]?.imageUrl),"_blank","noopener");}});
 }catch{target.innerHTML="";}
}
async function loadAboutPage(){
 if(!aboutRoot)return;
 try{const response=await fetch(ABOUT_API+"/about");if(!response.ok)throw new Error("About page unavailable");const data=await response.json();const sections=(data.sections||[]).filter(s=>s.isActive!==false);aboutRoot.innerHTML=sections.map(renderAboutSection).join("");await loadAboutCustomerPhotos();}
 catch(error){console.error(error);aboutRoot.innerHTML='<section class="about-dynamic-section"><div class="container-custom"><p>We could not load this page right now. Please try again shortly.</p></div></section>';}
}
loadAboutPage();
try{const cart=JSON.parse(localStorage.getItem("mizumi_cart")||"[]");const count=Array.isArray(cart)?cart.reduce((n,item)=>n+Number(item.quantity||0),0):0;const node=document.getElementById("aboutCartCount");if(node)node.textContent=count;}catch{}
document.getElementById("aboutCurrentYear").textContent=new Date().getFullYear();
const toggle=document.getElementById("aboutMobileToggle"),nav=document.getElementById("aboutNavLinks");
toggle?.addEventListener("click",()=>{const open=nav.classList.toggle("show");toggle.setAttribute("aria-expanded",String(open));toggle.innerHTML=open?'<i class="fa-solid fa-xmark"></i>':'<i class="fa-solid fa-bars"></i>';});
nav?.querySelectorAll("a").forEach(a=>a.addEventListener("click",()=>{nav.classList.remove("show");toggle?.setAttribute("aria-expanded","false");}));
