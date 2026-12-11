"use strict";
const API="http://localhost:5000/api/v1",token=sessionStorage.getItem("mizumiAdminToken");
const $=id=>document.getElementById(id);
if(!token)window.location.replace("login.html");
const email=sessionStorage.getItem("mizumiAdminEmail");if(email)$("adminEmail").textContent=email;
let sections=[];
async function request(url,options={}){const headers={Accept:"application/json",Authorization:"Bearer "+token,...(options.headers||{})};const r=await fetch(API+url,{...options,headers});const d=await r.json().catch(()=>({}));if(r.status===401||r.status===403){sessionStorage.removeItem("mizumiAdminToken");sessionStorage.removeItem("mizumiAdminEmail");window.location.replace("login.html");throw Error("Admin session expired.");}if(!r.ok||d.success===false)throw Error(d.message||"Request failed.");return d;}
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const imageUrl=url=>new URL(url,API_BASE_URL.replace("/api/v1","")).href;
function message(text,error=false){const n=$("aboutManagerMessage");n.textContent=text;n.className="about-manager-message"+(error?" error":"");n.hidden=false;}
function render(){
 $("aboutSectionEditor").innerHTML=sections.map((s,i)=>{
  s.images=Array.isArray(s.images)&&s.images.length?s.images:(s.imageUrl?[s.imageUrl]:[]);
  const previews=s.images.map((url,index)=>'<div class="about-image-thumb"><img src="'+esc(imageUrl(url))+'" alt="About image '+(index+1)+'"><button type="button" data-remove-image="'+index+'" aria-label="Remove image '+(index+1)+'">×</button></div>').join("");
  return '<section class="about-edit-card" data-key="'+esc(s.key)+'"><header><div><small>SECTION '+String(i+1).padStart(2,"0")+'</small><h2>'+esc(s.key.toUpperCase())+'</h2></div><label class="about-active-toggle"><input type="checkbox" data-field="isActive" '+(s.isActive!==false?"checked":"")+'> Show section</label></header><div class="about-edit-grid"><div class="about-edit-fields"><label>Eyebrow<input data-field="eyebrow" maxlength="220" value="'+esc(s.eyebrow)+'"></label><label>Heading<textarea data-field="heading" rows="2">'+esc(s.heading)+'</textarea></label><label>Description<textarea data-field="description" rows="5" maxlength="1500">'+esc(s.description)+'</textarea></label><div class="about-edit-two"><label>Button text<input data-field="buttonText" value="'+esc(s.buttonText)+'"></label><label>Button URL<input data-field="buttonUrl" value="'+esc(s.buttonUrl)+'"></label></div><label>Image alt text<input data-field="imageAlt" value="'+esc(s.imageAlt)+'"></label><label>Image caption<input data-field="caption" value="'+esc(s.caption)+'"></label></div><div class="about-edit-image"><div class="about-image-preview-grid">'+previews+'</div><label class="about-image-upload"><i class="fa-solid fa-cloud-arrow-up"></i><span>Add images (up to 5)</span><input type="file" accept="image/jpeg,image/png,image/webp" data-images multiple '+(s.images.length>=5?"disabled":"")+'></label><small>'+s.images.length+' / 5 images · JPG, PNG or WebP · Max 8 MB each</small><span class="about-image-status"></span></div></div></section>';
 }).join("")+'<div class="about-manager-actions"><button id="saveAboutPage" type="button">Save all About page changes</button></div>';
 document.querySelectorAll(".about-edit-card").forEach(card=>{
  const section=sections.find(s=>s.key===card.dataset.key);
  card.querySelectorAll("[data-field]").forEach(input=>input.addEventListener("input",()=>{section[input.dataset.field]=input.type==="checkbox"?input.checked:input.value;}));
  card.querySelectorAll("[data-remove-image]").forEach(button=>button.addEventListener("click",()=>{section.images.splice(Number(button.dataset.removeImage),1);section.imageUrl=section.images[0]||"";render();}));
  card.querySelector("[data-images]").addEventListener("change",async e=>{
   const selected=Array.from(e.target.files||[]);if(!selected.length)return;
   if(section.images.length+selected.length>5){message("You can add only "+(5-section.images.length)+" more image(s) to this section.",true);e.target.value="";return;}
   const invalid=selected.find(file=>!["image/jpeg","image/png","image/webp"].includes(file.type)||file.size>8*1024*1024);
   if(invalid){message("Each image must be JPG, PNG or WebP and under 8 MB.",true);e.target.value="";return;}
   const status=card.querySelector(".about-image-status");status.textContent="Uploading "+selected.length+" image(s)…";
   const body=new FormData();selected.forEach(file=>body.append("images",file));
   try{const result=await request("/about/images/"+encodeURIComponent(section.key),{method:"POST",body});section.images=result.images||section.images;section.imageUrl=section.images[0]||"";status.textContent="Images uploaded.";render();}
   catch(err){status.textContent=err.message;message(err.message,true);}
  });
 });
 $("saveAboutPage").addEventListener("click",saveAll);
}
async function saveAll(){const b=$("saveAboutPage");b.disabled=true;b.textContent="Saving…";try{const result=await request("/about",{method:"PUT",headers:{"Content-Type":"application/json"},body:JSON.stringify({sections})});sections=result.sections||sections;message("About page saved. Refresh the public About page to see changes.");render();}catch(e){message(e.message,true);}finally{const button=$("saveAboutPage");if(button){button.disabled=false;button.textContent="Save all About page changes";}}}
async function load(){try{const result=await request("/about");sections=result.sections||[];render();}catch(e){$("aboutSectionEditor").textContent=e.message;message(e.message,true);}}
$("logoutButton").addEventListener("click",()=>{sessionStorage.removeItem("mizumiAdminToken");sessionStorage.removeItem("mizumiAdminEmail");window.location.replace("login.html");});
$("mobileMenuButton").addEventListener("click",()=>{$("adminSidebar").classList.toggle("show");});
document.querySelectorAll(".sidebar-group-toggle").forEach(b=>b.addEventListener("click",()=>{const g=b.closest(".sidebar-group");const open=g.classList.toggle("is-open");b.setAttribute("aria-expanded",String(open));}));
load();