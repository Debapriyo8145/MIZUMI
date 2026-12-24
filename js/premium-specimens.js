"use strict";
const API=((window.MIZUMI_API_BASE_URL || document.querySelector('meta[name="mizumi-api-base-url"]')?.content?.trim() || (["localhost", "127.0.0.1", "::1"].includes(window.location.hostname) ? `${window.location.protocol}//${window.location.hostname}:5000/api/v1` : `${window.location.origin}/api/v1`)).replace(/\/+$/, ""))+"/specimens";
const $=id=>document.getElementById(id);
let specimens=[];
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const money=n=>new Intl.NumberFormat("en-IN",{style:"currency",currency:"INR",maximumFractionDigits:0}).format(Number(n)||0);
function mizumiPersonalizationRequestOptions() {
    const headers = { Accept: "application/json" };
    try {
        if (localStorage.getItem("mizumi_merchandising_consent") === "granted") {
            const visitorId = localStorage.getItem("mizumi_merchandising_visitor") || "";
            if (/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(visitorId)) {
                headers["X-MIZUMI-Visitor-Id"] = visitorId;
            }
        }
    } catch (_) {
        // Product browsing must remain available when storage is disabled.
    }
    return { credentials: "include", headers };
}

function imageUrl(path){try{return new URL(path,location.origin).href}catch{return ""}}
async function load(){try{const r=await fetch(API,mizumiPersonalizationRequestOptions());const d=await r.json();if(!r.ok)throw new Error(d.message||"Unable to load specimens.");specimens=d.specimens||[];const id=new URLSearchParams(location.search).get("id");if(id){const match=specimens.find(x=>x.specimenId.toLowerCase()===id.toLowerCase());if(match)showDetail(match);else{$("specimenGrid").innerHTML="";$("psMessage").textContent="This specimen is no longer available.";}}else render();}catch(e){$("specimenGrid").innerHTML="";$("psMessage").textContent=e.message;}}
function render(){const q=$("specimenSearch").value.toLowerCase();const list=specimens.filter(x=>[x.specimenId,x.title,x.species,x.variety].some(v=>String(v||"").toLowerCase().includes(q)));$("specimenGrid").innerHTML=list.length?list.map(x=>{const img=x.images?.[0]||"";return '<article class="ps-card" data-id="'+esc(x.specimenId)+'">'+(img?'<img src="'+esc(img)+'" alt="'+esc(x.title)+'" loading="lazy">':'<div style="height:270px;background:#eef0ea"></div>')+'<div class="ps-card-body"><span class="ps-id">SPECIMEN '+esc(x.specimenId)+'</span><h3>'+esc(x.title)+'</h3><p>'+esc(x.species)+(x.variety?' · '+esc(x.variety):'')+'</p><div class="ps-card-bottom"><span>'+money(x.price)+'</span><span>View specimen ↗</span></div></div></article>';}).join(""):'<p class="ps-loading">No available specimens found.</p>';}
function showDetail(x){window.mizumiMerchandising?.trackSpecimenView(x.specimenId);$("collectionKicker").textContent="INDIVIDUAL SPECIMEN";$("collectionTitle").textContent=x.title;$("collectionIntro").textContent="You are viewing the actual fish identified as "+x.specimenId+".";$("specimenGrid").hidden=true;const main=x.images?.[0]||"";$("specimenDetail").hidden=false;$("specimenDetail").innerHTML='<div class="ps-detail-main">'+(main?'<img id="detailMainImage" src="'+esc(main)+'" alt="'+esc(x.title)+'">':'<div style="height:350px;background:#eef0ea"></div>')+'<div class="ps-thumbs">'+(x.images||[]).map(src=>'<img src="'+esc(src)+'" alt="View specimen photo" data-image="'+esc(src)+'">').join("")+'</div></div><div class="ps-detail-info"><span class="ps-id">MIZUMI PREMIUM SPECIMEN · '+esc(x.specimenId)+'</span><h2>'+esc(x.title)+'</h2><div class="ps-detail-price">'+money(x.price)+'</div><p>'+esc(x.description||"An individually selected specimen from MIZUMI Aquatics.")+'</p><div class="ps-specs"><div><small>Species</small><strong>'+esc(x.species)+'</strong></div><div><small>Variety</small><strong>'+esc(x.variety||"—")+'</strong></div><div><small>Grade</small><strong>'+esc(x.grade||"—")+'</strong></div><div><small>Size</small><strong>'+esc(x.size?.value??"—")+' '+esc(x.size?.unit||"")+'</strong></div><div><small>Sex</small><strong>'+esc(x.sex||"Unknown")+'</strong></div><div><small>Specimen ID</small><strong>'+esc(x.specimenId)+'</strong></div></div><p>'+esc(x.careNotes||"Contact us for care and shipping guidance.")+'</p><a class="ps-contact" href="contact.html?specimen='+encodeURIComponent(x.specimenId)+'">Enquire about this specimen</a></div>';history.replaceState(null,"","?id="+encodeURIComponent(x.specimenId));}
$("specimenGrid").addEventListener("click",e=>{const card=e.target.closest("[data-id]");if(card){const x=specimens.find(v=>v.specimenId===card.dataset.id);if(x)showDetail(x);}});
$("specimenDetail").addEventListener("click",e=>{const thumb=e.target.closest("[data-image]");if(thumb&&$("detailMainImage"))$("detailMainImage").src=thumb.dataset.image;});
$("specimenSearch").addEventListener("input",render);
load();