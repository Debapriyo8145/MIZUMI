"use strict";
const API="http://localhost:5000/api/v1",TOKEN="mizumiAdminToken",EMAIL="mizumiAdminEmail",token=sessionStorage.getItem(TOKEN),$=id=>document.getElementById(id);
if(!token)window.location.replace("login.html");
if(sessionStorage.getItem(EMAIL))$("adminEmail").textContent=sessionStorage.getItem(EMAIL);
let sections=[],hero={};
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
async function request(path,options={}){const headers={Accept:"application/json",Authorization:"Bearer "+token,...(options.headers||{})};const response=await fetch(API+path,{...options,headers});const data=await response.json().catch(()=>({}));if(response.status===401||response.status===403){sessionStorage.removeItem(TOKEN);sessionStorage.removeItem(EMAIL);window.location.replace("login.html");throw Error("Admin session expired.");}if(!response.ok||data.success===false)throw Error(data.message||"Request failed.");return data;}
function message(text,error=false){const node=$("indexManagerMessage");node.textContent=text;node.className="index-message"+(error?" error":"");node.hidden=false;}
function field(label,key,value,multiline=false){return '<label>'+label+(multiline?'<textarea rows="3" data-field="'+key+'">'+esc(value)+'</textarea>':'<input data-field="'+key+'" value="'+esc(value)+'">')+'</label>';}
function render(){
 let output='<section class="index-edit-card" data-hero><header><div><small>SECTION 01</small><h2>HOMEPAGE HERO</h2></div><label class="index-toggle"><input type="checkbox" data-hero-field="isActive" '+(hero.isActive!==false?'checked':'')+'> Show section</label></header><div class="index-fields">';
 for(const [label,key,multi] of [["Eyebrow","eyebrow",false],["Heading","heading",true],["Description","description",true],["Primary button text","primaryButtonText",false],["Primary button URL","primaryButtonUrl",false],["Secondary button text","secondaryButtonText",false],["Secondary button URL","secondaryButtonUrl",false],["Hero note","heroNote",false],["Background image URL","imageUrl",false]]) output+=field(label,key,hero[key],multi);
 output+='</div><p class="index-hint">Image position and overlay controls remain on the legacy Hero Manager page for now.</p></section>';
 sections.forEach((s,i)=>{
  output+='<section class="index-edit-card" data-key="'+esc(s.key)+'"><header><div><small>SECTION '+String(i+2).padStart(2,"0")+'</small><h2>'+esc(s.label||s.key)+'</h2></div><label class="index-toggle"><input type="checkbox" data-field="isActive" '+(s.isActive!==false?'checked':'')+'> Show section</label></header><div class="index-fields">';
  for(const [label,key,multi] of [["Eyebrow","eyebrow",false],["Heading","heading",true],["Description","description",true],["Button text","buttonText",false],["Button URL","buttonUrl",false]]) if(s[key]!==undefined) output+=field(label,key,s[key],multi);
  output+='</div>';
  if(Array.isArray(s.items)){output+='<div class="index-items"><h3>Section content items</h3>';s.items.forEach((item,n)=>{output+='<article class="index-item"><h4>Item '+(n+1)+'</h4><div class="index-fields">';for(const [label,key,multi] of [["Title","title",false],["Description","description",true],["Image URL","imageUrl",false],["Image alt text","imageAlt",false],["Link URL","url",false],["Button text","buttonText",false],["Button URL","buttonUrl",false]])if(item[key]!==undefined)output+=field(label,key,item[key],multi);output+='</div></article>';});output+='</div>';}
  output+='</section>';
 });
 $("indexSectionEditor").innerHTML=output;
 document.querySelectorAll("[data-hero-field]").forEach(input=>input.addEventListener("input",()=>hero[input.dataset.heroField]=input.type==="checkbox"?input.checked:input.value));
 document.querySelectorAll(".index-edit-card[data-key]").forEach(card=>{const section=sections.find(s=>s.key===card.dataset.key);card.querySelectorAll(":scope > .index-fields [data-field]").forEach(input=>input.addEventListener("input",()=>section[input.dataset.field]=input.value));card.querySelectorAll(".index-item").forEach((item,index)=>item.querySelectorAll("[data-field]").forEach(input=>input.addEventListener("input",()=>section.items[index][input.dataset.field]=input.value)));card.querySelector('[data-field="isActive"]').addEventListener("change",e=>section.isActive=e.target.checked);});
}
async function load(){try{const [content,heroResult]=await Promise.all([request("/homepage-content"),request("/hero")]);sections=content.sections||[];hero=heroResult.hero||{};render();}catch(error){$("indexSectionEditor").textContent=error.message;message(error.message,true);}}
async function save(){const button=$("saveIndexContent");button.disabled=true;button.textContent="Saving…";try{const heroData={...hero};["_id","createdAt","updatedAt","__v"].forEach(key=>delete heroData[key]);await request("/hero",{method:"PUT",headers:{"Content-Type":"application/json"},body:JSON.stringify(heroData)});const result=await request("/homepage-content",{method:"PUT",headers:{"Content-Type":"application/json"},body:JSON.stringify({sections})});sections=result.sections||sections;message("Homepage content saved successfully.");render();}catch(error){message(error.message,true);}finally{button.disabled=false;button.textContent="Save homepage changes";}}
$("saveIndexContent").addEventListener("click",save);
$("logoutButton").addEventListener("click",()=>{sessionStorage.removeItem(TOKEN);sessionStorage.removeItem(EMAIL);window.location.replace("login.html");});
$("mobileMenuButton").addEventListener("click",()=>$("adminSidebar").classList.toggle("open"));
document.querySelectorAll(".sidebar-group-toggle").forEach(button=>button.addEventListener("click",()=>{const group=button.closest(".sidebar-group");const open=group.classList.toggle("is-open");button.setAttribute("aria-expanded",String(open));}));
load();