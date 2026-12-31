(() => {
  "use strict";
  const API = ((window.MIZUMI_API_BASE_URL || document.querySelector('meta[name="mizumi-api-base-url"]')?.content?.trim() || (["localhost","127.0.0.1","::1"].includes(window.location.hostname) ? `${window.location.protocol}//${window.location.hostname}:5000/api/v1` : `${window.location.origin}/api/v1`)).replace(/\/+$/, ""));
  const $ = id => document.getElementById(id);
  const labels = {fish:"Freshwater fish",plants:"Aquatic plants",invertebrates:"Shrimp & invertebrates",equipment:"Aquarium equipment",food:"Fish food",planted:"Planted tanks",community:"Community tanks",goldfish:"Goldfish",nano:"Nano aquariums",aquascape:"Aquascaping",shrimp:"Shrimp tanks",biotope:"Biotope setups",other:"Other styles",beginner:"Just getting started",intermediate:"Learning and experimenting",experienced:"Experienced aquarist",advanced:"Advanced hobbyist"};
  let shareToken = "";
  let profileState = null;

  const addTag = (container,value) => {
    const tag=document.createElement("span");
    tag.className="public-aquarium-tag";
    tag.textContent=labels[value]||value;
    container.appendChild(tag);
  };

  function showError(message) {
    $("publicAquariumLoading").hidden = true;
    $("publicAquariumContent").hidden = true;
    $("publicAquariumError").hidden = false;
    $("publicAquariumError").textContent = message;
  }

  function renderBadges(badges = []) {
    const section=$("publicAquariumRecognition");
    const container=$("publicAquariumBadges");
    container.replaceChildren();
    const items=Array.isArray(badges)?badges:[];
    section.hidden=items.length===0;
    items.forEach(badge=>{
      const card=document.createElement("article");
      card.className="public-aquarium-badge";
      const icon=document.createElement("span");
      icon.className="public-aquarium-badge-icon";
      const glyph=document.createElement("i");
      glyph.className="fa-solid "+String(badge.icon||"fa-award");
      glyph.setAttribute("aria-hidden","true");
      icon.appendChild(glyph);
      const copy=document.createElement("div");
      const name=document.createElement("strong");
      name.textContent=badge.name||"MIZUMI recognition";
      const description=document.createElement("p");
      description.textContent=badge.description||"";
      copy.append(name,description);
      card.append(icon,copy);
      container.appendChild(card);
    });
  }

  function renderHelpful(profile) {
    const panel=$("publicAquariumHelpfulPanel");
    const count=$("publicAquariumHelpfulCount");
    const message=$("publicAquariumHelpfulMessage");
    const button=$("publicAquariumHelpfulButton");
    const login=$("publicAquariumLoginLink");
    const total=Math.max(0,Number(profile.helpfulEndorsements)||0);
    count.textContent=total+" helpful endorsement"+(total===1?"":"s");
    panel.hidden=false;
    button.hidden=!profile.viewerCanEndorse;
    login.hidden=Boolean(profile.viewerSignedIn)||Boolean(profile.viewerIsOwner)||!profile.hasVerifiedShowcase;
    if(profile.viewerIsOwner){
      message.textContent="This is your aquarium profile.";
    }else if(!profile.hasVerifiedShowcase){
      message.textContent="Helpful endorsements become available after this aquarist has an approved aquarium setup.";
    }else if(!profile.viewerSignedIn){
      message.textContent="Found this aquarium profile helpful? Sign in to recognise its owner.";
    }else if(profile.viewerHasEndorsed){
      message.textContent="Thanks for recognising this aquarist's contribution.";
    }else{
      message.textContent="Found this aquarium profile helpful? Let its owner know.";
    }
    button.innerHTML=profile.viewerHasEndorsed
      ? '<i class="fa-solid fa-heart" aria-hidden="true"></i> Endorsed · Undo'
      : '<i class="fa-regular fa-heart" aria-hidden="true"></i> This was helpful';
    button.setAttribute("aria-pressed",String(profile.viewerHasEndorsed===true));
  }

  function render(profile) {
    profileState=profile;
    $("publicAquariumLoading").hidden = true;
    $("publicAquariumContent").hidden = false;
    $("publicAquariumName").textContent = profile.displayName || "Aquarium enthusiast";
    $("publicAquariumAvatar").textContent = (profile.displayName || "A").trim().charAt(0).toUpperCase();
    $("publicAquariumBio").textContent = profile.bio || "";
    $("publicAquariumExperience").textContent = labels[profile.experienceLevel] || "";
    const tags=$("publicAquariumTags");
    tags.replaceChildren();
    [...(profile.favoriteCategories||[]),...(profile.aquariumStyles||[])].forEach(value=>addTag(tags,value));
    renderBadges(profile.badges||[]);
    renderHelpful(profile);

    const showcase=Array.isArray(profile.showcase)?profile.showcase:[];
    $("publicAquariumShowcase").hidden=showcase.length===0;
    $("publicAquariumNoShowcase").hidden=showcase.length>0;
    const cards=$("publicAquariumCards");
    cards.replaceChildren();
    showcase.forEach(item=>{
      const card=document.createElement("article");
      card.className="public-aquarium-card";
      if(typeof item.imageUrl==="string"&&item.imageUrl.startsWith("https://")){
        const image=document.createElement("img");
        image.src=item.imageUrl;
        image.alt=item.title||"Aquarium setup";
        image.loading="lazy";
        image.referrerPolicy="no-referrer";
        image.onerror=()=>image.remove();
        card.appendChild(image);
      }
      const body=document.createElement("div");
      body.className="public-aquarium-card-body";
      const title=document.createElement("h3");
      title.textContent=item.title||"Aquarium setup";
      const type=document.createElement("span");
      type.className="public-aquarium-card-type";
      type.textContent=labels[item.setupType]||"Aquarium setup";
      const verified=document.createElement("span");
      verified.className="public-aquarium-verified";
      verified.innerHTML='<i class="fa-solid fa-circle-check" aria-hidden="true"></i> Verified setup';
      body.append(title,type,verified);
      if(item.description){
        const description=document.createElement("p");
        description.textContent=item.description;
        body.appendChild(description);
      }
      card.appendChild(body);
      cards.appendChild(card);
    });
  }

  async function toggleHelpfulEndorsement() {
    if(!profileState?.viewerCanEndorse||!shareToken)return;
    const button=$("publicAquariumHelpfulButton");
    const wasEndorsed=profileState.viewerHasEndorsed===true;
    button.disabled=true;
    try{
      const response=await fetch(`${API}/customer-identity/share/${encodeURIComponent(shareToken)}/helpful`,{
        method:wasEndorsed?"DELETE":"POST",
        credentials:"include",
        headers:{Accept:"application/json"}
      });
      const result=await response.json().catch(()=>({}));
      if(!response.ok||!result.success)throw new Error(result.message||"Unable to update this endorsement.");
      profileState.helpfulEndorsements=result.helpfulEndorsements;
      profileState.viewerHasEndorsed=result.endorsed===true;
      if(Array.isArray(result.badges))profileState.badges=result.badges;
      renderBadges(profileState.badges||[]);
      renderHelpful(profileState);
    }catch(error){
      $("publicAquariumHelpfulMessage").textContent=error.message||"Unable to update this endorsement.";
    }finally{
      button.disabled=false;
    }
  }

  async function load(){
    shareToken=new URLSearchParams(window.location.search).get("token")||"";
    if(!/^[a-f0-9]{48}$/i.test(shareToken)){
      showError("This shared aquarium profile link is invalid or incomplete.");
      return;
    }
    try{
      const response=await fetch(`${API}/customer-identity/share/${encodeURIComponent(shareToken)}`,{
        credentials:"include",
        headers:{Accept:"application/json"}
      });
      const result=await response.json().catch(()=>({}));
      if(!response.ok||!result.success||!result.profile)throw new Error(result.message||"This aquarium profile is unavailable.");
      render(result.profile);
    }catch(error){
      showError(error.message||"This aquarium profile is unavailable.");
    }
  }

  $("publicAquariumHelpfulButton").addEventListener("click",toggleHelpfulEndorsement);
  load();
})();
