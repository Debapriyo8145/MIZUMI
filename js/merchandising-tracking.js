/* Consent-gated first-party behaviour collection for MIZUMI merchandising. */
(() => {
  "use strict";
  const API = (((window.MIZUMI_API_BASE_URL || document.querySelector('meta[name="mizumi-api-base-url"]')?.content?.trim() || (["localhost", "127.0.0.1", "::1"].includes(window.location.hostname) ? `${window.location.protocol}//${window.location.hostname}:5000/api/v1` : `${window.location.origin}/api/v1`)).replace(/\/+$/, ""))) + "/events";
  const CONSENT = "mizumi_merchandising_consent";
  const VISITOR = "mizumi_merchandising_visitor";
  const SESSION = "mizumi_merchandising_session";
  const LINKED_CUSTOMER = "mizumi_merchandising_linked_customer";
  const LIMIT = 20;
  const CARD_SELECTOR = ".product-card[data-product-id],.shop-product-card[data-product-id],.wishlist-card[data-product-id],.ps-card[data-id]";
  let queue = [];
  let banner = null;
  let observer = null;
  let mutationObserver = null;
  let sending = false;
  let identityReady = false;
  let identitySyncInFlight = null;
  let lastIdentitySyncAt = 0;
  let searchTimers = new WeakMap();
  const seen = new Set();

  const consent = () => { try { return localStorage.getItem(CONSENT); } catch (_) { return null; } };
  function uuid() {
    if (window.crypto && window.crypto.randomUUID) return window.crypto.randomUUID();
    const a = new Uint8Array(16);
    if (window.crypto && window.crypto.getRandomValues) window.crypto.getRandomValues(a);
    else for (let i=0;i<a.length;i++) a[i]=Math.floor(Math.random()*256);
    a[6]=(a[6]&15)|64; a[8]=(a[8]&63)|128;
    const h=Array.from(a,x=>x.toString(16).padStart(2,"0")).join("");
    return h.slice(0,8)+"-"+h.slice(8,12)+"-"+h.slice(12,16)+"-"+h.slice(16,20)+"-"+h.slice(20);
  }
  function getId(storage,key) {
    let id=storage.getItem(key);
    if(!id){id=uuid();storage.setItem(key,id);}
    return id;
  }
  function enqueue(eventType,fields) {
    if(consent()!=="granted" || !identityReady) return;
    try {
      queue.push({
        eventId:uuid(),
        visitorId:getId(localStorage,VISITOR),
        sessionId:getId(sessionStorage,SESSION),
        eventType,
        sourcePage:location.pathname || "/",
        ...fields
      });
      if(queue.length>=LIMIT) flush(false);
    } catch (_) {}
  }
  async function flush(keepalive) {
    if(sending || !queue.length || consent()!=="granted") return;
    const batch=queue.splice(0,LIMIT); sending=true;
    try {
      const response=await fetch(API,{
        method:"POST",credentials:"include",keepalive:Boolean(keepalive),
        headers:{"Content-Type":"application/json","Accept":"application/json"},
        body:JSON.stringify({events:batch})
      });
      if(response.status===409) {
        const data=await response.json().catch(()=>({}));
        if(data.rotateVisitorId===true) {
          queue=[];
          identityReady=false;
          stopImpressions();
          localStorage.setItem(VISITOR,uuid());
          sessionStorage.setItem(SESSION,uuid());
          localStorage.removeItem(LINKED_CUSTOMER);
          syncVisitorIdentity(true).then(ready=>{if(ready) startImpressions();});
          return;
        }
        throw new Error(data.message || "Activity identity conflict.");
      }
      if(!response.ok) throw new Error("HTTP "+response.status);
    } catch(error) {
      if(consent()==="granted") queue=batch.concat(queue).slice(-100);
      console.debug("MIZUMI activity event request failed.",error);
    } finally { sending=false; }
  }
  async function syncVisitorIdentity(force = false) {
    if(consent()!=="granted") return false;
    if(identitySyncInFlight) return identitySyncInFlight;
    if(!force && identityReady && Date.now()-lastIdentitySyncAt<15000) return true;

    identitySyncInFlight=(async()=>{
      identityReady=false;
      try {
        let visitorId=getId(localStorage,VISITOR);
        let response=await fetch(API+"/profile/link",{
          method:"POST",credentials:"include",
          headers:{"Content-Type":"application/json","Accept":"application/json"},
          body:JSON.stringify({visitorId})
        });
        let data=await response.json().catch(()=>({}));

        if(response.status===401) {
          // A logged-out browser must not keep adding activity to its previous account.
          if(localStorage.getItem(LINKED_CUSTOMER)) {
            localStorage.setItem(VISITOR,uuid());
            sessionStorage.setItem(SESSION,uuid());
            localStorage.removeItem(LINKED_CUSTOMER);
          }
          identityReady=true;
          lastIdentitySyncAt=Date.now();
          return true;
        }

        if(response.status===409 && data.rotateVisitorId===true) {
          queue=[];
          stopImpressions();
          localStorage.setItem(VISITOR,uuid());
          sessionStorage.setItem(SESSION,uuid());
          localStorage.removeItem(LINKED_CUSTOMER);
          visitorId=getId(localStorage,VISITOR);
          response=await fetch(API+"/profile/link",{
            method:"POST",credentials:"include",
            headers:{"Content-Type":"application/json","Accept":"application/json"},
            body:JSON.stringify({visitorId})
          });
          data=await response.json().catch(()=>({}));
          if(response.status===401) {
            identityReady=true;
            lastIdentitySyncAt=Date.now();
            return true;
          }
        }

        if(!response.ok || data.success!==true) {
          throw new Error(data.message || "Could not link personalisation identity.");
        }
        if(data.customerId) localStorage.setItem(LINKED_CUSTOMER,String(data.customerId));
        identityReady=true;
        lastIdentitySyncAt=Date.now();
        return true;
      } catch(error) {
        identityReady=false;
        console.debug("MIZUMI customer identity sync is unavailable.",error);
        return false;
      } finally {
        identitySyncInFlight=null;
      }
    })();
    return identitySyncInFlight;
  }

  function idOf(value) {
    if(typeof value==="string") return value;
    return value ? String(value._id || value.id || value.productId || "") : "";
  }
  function trackProductView(product) { const id=idOf(product); if(id) enqueue("product_view",{productId:id}); }
  function trackCartAdd(product) { const id=idOf(product); if(id) enqueue("cart_add",{productId:id}); }
  function trackWishlistAdd(product) { const id=idOf(product); if(id) enqueue("wishlist_add",{productId:id}); }
  function trackSpecimenView(specimenId) { if(specimenId) enqueue("specimen_view",{specimenId:String(specimenId)}); }

  function cardInfo(card) {
    if(card.matches(".ps-card[data-id]")) return {type:"specimen",id:String(card.dataset.id||"")};
    return {type:"product",id:String(card.dataset.productId||"")};
  }
  function observe(root) {
    if(!observer || consent()!=="granted") return;
    const elements=[];
    if(root instanceof Element && root.matches(CARD_SELECTOR)) elements.push(root);
    if(root.querySelectorAll) elements.push(...root.querySelectorAll(CARD_SELECTOR));
    elements.forEach(element=>{
      if(element.dataset.merchandisingObserved==="1") return;
      element.dataset.merchandisingObserved="1";
      observer.observe(element);
    });
  }
  function startImpressions() {
    if(observer || !("IntersectionObserver" in window)) return;
    observer=new IntersectionObserver(entries=>{
      entries.forEach(entry=>{
        if(!entry.isIntersecting || entry.intersectionRatio<0.5) return;
        const item=cardInfo(entry.target);
        if(!item.id) return;
        const key=item.type+":"+item.id+":"+location.pathname;
        if(!seen.has(key)) {
          seen.add(key);
          enqueue(item.type==="specimen"?"specimen_impression":"product_impression",
            item.type==="specimen"?{specimenId:item.id}:{productId:item.id});
        }
        observer.unobserve(entry.target);
      });
    },{threshold:[0.5]});
    observe(document);
    mutationObserver=new MutationObserver(records=>records.forEach(record=>record.addedNodes.forEach(node=>{
      if(node.nodeType===Node.ELEMENT_NODE) observe(node);
    })));
    mutationObserver.observe(document.documentElement,{childList:true,subtree:true});
  }
  function stopImpressions() {
    observer?.disconnect(); mutationObserver?.disconnect();
    observer=null; mutationObserver=null; seen.clear();
    document.querySelectorAll(CARD_SELECTOR).forEach(element=>delete element.dataset.merchandisingObserved);
  }
  function productPageId() { return String(document.getElementById("productContent")?.dataset.productId||""); }

  function handleClick(event) {
    if(consent()!=="granted") return;
    const target=event.target instanceof Element?event.target:null;
    if(!target) return;
    const wishlist=target.closest("[data-home-wishlist],[data-shop-wishlist],#productWishlistButton");
    if(wishlist && !wishlist.classList.contains("is-saved")) {
      const id=wishlist.dataset.homeWishlist || wishlist.dataset.shopWishlist || productPageId();
      if(id) trackWishlistAdd(id);
    }
    const add=target.closest("[data-add-to-cart],[data-shop-add],[data-wishlist-add],#productAddToCart");
    if(add) {
      const id=add.dataset.addToCart || add.dataset.shopAdd || add.dataset.wishlistAdd || productPageId();
      if(id) trackCartAdd(id);
    }
    const specimen=target.closest(".ps-card[data-id]");
    if(specimen) { enqueue("specimen_click",{specimenId:specimen.dataset.id}); return; }
    const link=target.closest(".product-card a[href*='product_view.html'],.shop-product-card a[href*='product_view.html'],.wishlist-card a[href*='product_view.html'],.search-suggestion-item[href*='product_view.html']");
    if(link) {
      const card=link.closest(".product-card,.shop-product-card,.wishlist-card");
      let id=card?.dataset.productId || "";
      if(!id) try { id=new URL(link.href,location.href).searchParams.get("id") || ""; } catch (_) {}
      if(id) enqueue("product_click",{productId:id});
    }
  }
  function handleSearch(event) {
    if(consent()!=="granted" || !(event.target instanceof HTMLInputElement)) return;
    const input=event.target;
    const type=input.id==="specimenSearch"?"specimen_search":
      (input.id==="shopSearchInput" || input.id==="searchInput"?"product_search":null);
    if(!type) return;
    const old=searchTimers.get(input); if(old) clearTimeout(old);
    const query=input.value.trim(); if(query.length<2 || query.length>120) return;
    searchTimers.set(input,setTimeout(()=>enqueue(type,{searchQuery:query}),900));
  }
  function showBanner() {
    if(banner || !document.body) return;
    banner=document.createElement("section");
    banner.className="mizumi-consent-banner";
    banner.setAttribute("aria-label","Optional product personalisation");
    banner.innerHTML='<div class="mizumi-consent-copy"><strong>Personalise MIZUMI product discovery?</strong><p>With your permission, MIZUMI can use products you view, search, save and add to your bag to improve product ordering. Activity may be linked to your customer account while signed in. This is optional.</p><a href="privacy.html">Read our Privacy Policy</a></div><div class="mizumi-consent-actions"><button type="button" class="mizumi-consent-accept">Allow</button><button type="button" class="mizumi-consent-decline">Decline</button></div>';
    banner.querySelector(".mizumi-consent-accept").addEventListener("click",()=>{
      try{localStorage.setItem(CONSENT,"granted");}catch(_){}
      banner.remove();banner=null;
      syncVisitorIdentity(true).then(ready=>{if(ready) startImpressions();});
    });
    banner.querySelector(".mizumi-consent-decline").addEventListener("click",()=>{
      try{localStorage.setItem(CONSENT,"denied");localStorage.removeItem(VISITOR);localStorage.removeItem(LINKED_CUSTOMER);sessionStorage.removeItem(SESSION);}catch(_){}
      queue=[];identityReady=false;stopImpressions();banner.remove();banner=null;
    });
    document.body.appendChild(banner);
  }
  function openPreferences() {
    identityReady=false;queue=[];stopImpressions();
    try{localStorage.removeItem(CONSENT);}catch(_){}
    showBanner();
  }
  function initialize() {
    document.addEventListener("click",handleClick,true);
    document.addEventListener("input",handleSearch,true);
    document.querySelectorAll("[data-merchandising-consent-manage]").forEach(button=>button.addEventListener("click",openPreferences));
    if(consent()==="granted") syncVisitorIdentity(true).then(ready=>{if(ready) startImpressions();});
    else if(consent()!=="denied") showBanner();
    window.addEventListener("focus",()=>{
      if(consent()==="granted") syncVisitorIdentity(false).then(ready=>{if(ready) startImpressions();});
    });
    document.addEventListener("visibilitychange",()=>{
      if(document.visibilityState==="visible" && consent()==="granted") {
        syncVisitorIdentity(false).then(ready=>{if(ready) startImpressions();});
      }
    });
    setInterval(()=>flush(false),5000);
    document.addEventListener("visibilitychange",()=>{if(document.visibilityState==="hidden") flush(true);});
    window.addEventListener("pagehide",()=>flush(true));
  }
  window.mizumiMerchandising={trackProductView,trackCartAdd,trackWishlistAdd,trackSpecimenView,flush,syncVisitorIdentity};
  if(document.readyState==="loading") document.addEventListener("DOMContentLoaded",initialize,{once:true});
  else initialize();
})();
