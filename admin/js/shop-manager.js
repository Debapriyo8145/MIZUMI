"use strict";
(() => {
  const API="http://localhost:5000/api/v1";
  const TOKEN="mizumiAdminToken", EMAIL="mizumiAdminEmail";
  const token=sessionStorage.getItem(TOKEN);
  const $=id=>document.getElementById(id);
  if(!token){window.location.replace("login.html");return;}
  if(sessionStorage.getItem(EMAIL))$("adminEmail").textContent=sessionStorage.getItem(EMAIL);
  const message=(text,error=false)=>{const n=$("shopManagerMessage");n.textContent=text;n.className="shop-manager-message"+(error?" error":"");n.hidden=false;};
  async function request(path,options={}) {
    const headers={Accept:"application/json",Authorization:"Bearer "+token,...(options.headers||{})};
    const response=await fetch(API+path,{...options,headers});
    const data=await response.json().catch(()=>({}));
    if(response.status===401||response.status===403){sessionStorage.removeItem(TOKEN);sessionStorage.removeItem(EMAIL);window.location.replace("login.html");throw Error("Admin session expired.");}
    if(!response.ok||data.success===false)throw Error(data.message||"Request failed.");
    return data;
  }
  function showImage(url){if(!url){$("shopImagePreview").hidden=true;$("shopImageEmpty").hidden=false;return;}
    const resolved=/^https?:\/\//i.test(url)?url:new URL(url,new URL(API).origin).href;
    $("shopImagePreview").src=resolved;$("shopImagePreview").hidden=false;$("shopImageEmpty").hidden=true;
  }
  async function load(){try{const result=await request("/hero");showImage(result.hero?.shopImageUrl||"");}catch(error){message(error.message,true);}}
  $("shopHeroImage").addEventListener("change",async event=>{
    const file=event.target.files?.[0];if(!file)return;
    const status=$("shopHeroUploadStatus");
    if(!["image/jpeg","image/png","image/webp"].includes(file.type)||file.size>8*1024*1024){status.textContent="Choose a JPG, PNG or WebP image under 8 MB.";event.target.value="";return;}
    status.textContent="Uploading and optimizing image…";
    try{const body=new FormData();body.append("image",file);const result=await request("/hero/shop-image",{method:"POST",body});showImage(result.imageUrl||result.hero?.shopImageUrl||"");status.textContent="Image updated successfully.";message("Shop intro image updated. Refresh the public Shop page to see it.");}
    catch(error){status.textContent=error.message;message(error.message,true);}
    finally{event.target.value="";}
  });
  $("logoutButton").addEventListener("click",()=>{sessionStorage.removeItem(TOKEN);sessionStorage.removeItem(EMAIL);window.location.replace("login.html");});
  $("mobileMenuButton").addEventListener("click",()=>{$("adminSidebar").classList.toggle("open");$("adminSidebar").classList.toggle("show");});
  document.querySelectorAll(".sidebar-group-toggle").forEach(button=>button.addEventListener("click",()=>{const group=button.closest(".sidebar-group");const open=group.classList.toggle("is-open");button.setAttribute("aria-expanded",String(open));}));
  load();
})();