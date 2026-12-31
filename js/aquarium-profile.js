(() => {
  "use strict";
  const API = ((window.MIZUMI_API_BASE_URL || document.querySelector('meta[name="mizumi-api-base-url"]')?.content?.trim() || (["localhost","127.0.0.1","::1"].includes(window.location.hostname) ? `${window.location.protocol}//${window.location.hostname}:5000/api/v1` : `${window.location.origin}/api/v1`)).replace(/\/+$/, ""));
  const $ = id => document.getElementById(id);
  const labels = {fish:"Freshwater fish",plants:"Aquatic plants",invertebrates:"Shrimp & invertebrates",equipment:"Aquarium equipment",food:"Fish food",planted:"Planted tanks",community:"Community tanks",goldfish:"Goldfish",nano:"Nano aquariums",aquascape:"Aquascaping",shrimp:"Shrimp tanks",biotope:"Biotope setups",other:"Other styles",beginner:"Just getting started",intermediate:"Learning and experimenting",experienced:"Experienced aquarist",advanced:"Advanced hobbyist"};
  const addTag = (container,value) => { const tag=document.createElement("span"); tag.className="public-aquarium-tag"; tag.textContent=labels[value]||value; container.appendChild(tag); };

  function showError(message) {
    $("publicAquariumLoading").hidden = true;
    $("publicAquariumContent").hidden = true;
    $("publicAquariumError").hidden = false;
    $("publicAquariumError").textContent = message;
  }
  function render(profile) {
    $("publicAquariumLoading").hidden = true;
    $("publicAquariumContent").hidden = false;
    $("publicAquariumName").textContent = profile.displayName || "Aquarium enthusiast";
    $("publicAquariumAvatar").textContent = (profile.displayName || "A").trim().charAt(0).toUpperCase();
    $("publicAquariumBio").textContent = profile.bio || "";
    $("publicAquariumExperience").textContent = labels[profile.experienceLevel] || "";
    const tags=$("publicAquariumTags"); tags.replaceChildren();
    [...(profile.favoriteCategories||[]),...(profile.aquariumStyles||[])].forEach(value=>addTag(tags,value));
    const showcase=Array.isArray(profile.showcase)?profile.showcase:[];
    $("publicAquariumShowcase").hidden=showcase.length===0;
    $("publicAquariumNoShowcase").hidden=showcase.length>0;
    const cards=$("publicAquariumCards"); cards.replaceChildren();
    showcase.forEach(item=>{
      const card=document.createElement("article"); card.className="public-aquarium-card";
      if(typeof item.imageUrl==="string" && item.imageUrl.startsWith("https://")){
        const image=document.createElement("img"); image.src=item.imageUrl; image.alt=item.title||"Aquarium setup"; image.loading="lazy"; image.referrerPolicy="no-referrer"; image.onerror=()=>image.remove(); card.appendChild(image);
      }
      const body=document.createElement("div"); body.className="public-aquarium-card-body";
      const title=document.createElement("h3"); title.textContent=item.title||"Aquarium setup";
      const type=document.createElement("span"); type.className="public-aquarium-card-type"; type.textContent=labels[item.setupType]||"Aquarium setup";
      body.append(title,type);
      if(item.description){const description=document.createElement("p");description.textContent=item.description;body.appendChild(description);}
      card.appendChild(body); cards.appendChild(card);
    });
  }
  async function load(){
    const token=new URLSearchParams(window.location.search).get("token")||"";
    if(!/^[a-f0-9]{48}$/i.test(token)){showError("This shared aquarium profile link is invalid or incomplete.");return;}
    try{
      const response=await fetch(`${API}/customer-identity/share/${encodeURIComponent(token)}`,{headers:{Accept:"application/json"}});
      const result=await response.json().catch(()=>({}));
      if(!response.ok||!result.success||!result.profile)throw new Error(result.message||"This aquarium profile is unavailable.");
      render(result.profile);
    }catch(error){showError(error.message||"This aquarium profile is unavailable.");}
  }
  load();
})();
