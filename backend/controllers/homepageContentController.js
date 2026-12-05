import HomepageContent from "../models/HomepageContent.js";

const PAGE_ID = "homepage-content";

const defaults = [
 { key:"benefits", label:"Store Benefits", isActive:true, items:[{title:"Selected Fish",description:"Thoughtfully sourced"},{title:"Aquatic Living",description:"Plants & aquascaping"},{title:"Aquarium Expertise",description:"Equipment & guidance"},{title:"Custom Setups",description:"Designed for your space"}] },
 { key:"categories", label:"Explore Categories", eyebrow:"EXPLORE OUR WORLD", heading:"Find Your Aquatic Passion", description:"From captivating freshwater fish to the smallest details of your aquarium, find everything in one place.", isActive:true, items:[{title:"Live Fish",description:"Explore species",imageUrl:"backend/img/ststic_img/parrot02.jpg",imageAlt:"Ornamental freshwater fish",url:"shop.html?category=fish"},{title:"Aquatic Plants",description:"Natural greenery",imageUrl:"backend/img/ststic_img/plant02.jpg",imageAlt:"Aquatic plants",url:"shop.html?category=plants"},{title:"Equipment",description:"Build your setup",imageUrl:"backend/img/ststic_img/equepment01.jpg",imageAlt:"Aquarium equipment",url:"shop.html?category=equipment"},{title:"Hardscape",description:"Rocks & driftwood",imageUrl:"backend/img/ststic_img/hardscape01.jpg",imageAlt:"Aquarium hardscape",url:"shop.html?category=hardscape"},{title:"Fish Food",description:"Daily nutrition",imageUrl:"backend/img/ststic_img/fishfood.jpg",imageAlt:"Aquarium fish food",url:"shop.html?category=food"},{title:"Custom Tanks",description:"Made for you",imageUrl:"backend/img/ststic_img/Custom Aquarium Stands _ Heavy-Duty Aluminum Tank Stands by Framing Te.jpg",imageAlt:"Custom aquarium",url:"#services"}] },
 { key:"featureBanner", label:"Feature Banner", eyebrow:"THE BEAUTY OF FRESHWATER", heading:"Every Aquarium\nHas a Story.", description:"Discover a world of vibrant colours, fascinating freshwater species and living underwater landscapes.", buttonText:"Discover Freshwater Fish", buttonUrl:"shop.html?category=fish", isActive:true },
 { key:"fish", label:"Freshwater Fish", eyebrow:"CURATED FOR AQUARISTS", heading:"Freshwater Collection", description:"Find the perfect additions to your underwater world.", buttonText:"VIEW ALL FISH →", buttonUrl:"shop.html?category=fish", isActive:true },
 { key:"essentials", label:"Aquarium Essentials", eyebrow:"THE RIGHT TOOLS MATTER", heading:"Aquarium Essentials", description:"Equipment and fish food to keep your aquatic ecosystem thriving.", buttonText:"EXPLORE EQUIPMENT →", buttonUrl:"shop.html?category=equipment", isActive:true },
 { key:"plants", label:"Aquatic Plants", eyebrow:"BRING YOUR AQUARIUM TO LIFE", heading:"Aquatic Plants", description:"Explore greenery for a healthier, more natural underwater world.", buttonText:"VIEW ALL PLANTS →", buttonUrl:"shop.html?category=plants", isActive:true },
 { key:"hardscape", label:"Hardscape", eyebrow:"SHAPE YOUR UNDERWATER LANDSCAPE", heading:"Hardscape", description:"Discover rocks, driftwood and natural details for your aquascape.", buttonText:"VIEW ALL HARDSCAPE →", buttonUrl:"shop.html?category=hardscape", isActive:true },
 { key:"orderProcess", label:"Order Process", eyebrow:"YOUR AQUATIC JOURNEY, MADE SIMPLE", heading:"From Our Store to Your Aquarium.", description:"From choosing your favourites to careful preparation, here's how your MIZUMI order moves from our store to you.", buttonText:"", buttonUrl:"", isActive:true, items:[{title:"Choose Your Products",description:"Browse our collection and select what suits your aquarium."},{title:"Careful Preparation",description:"We prepare and pack your order with care."},{title:"Delivered to You",description:"Your order is on its way to your aquarium."}] },
 { key:"storeLocation", label:"Store Location", heading:"Visit MIZUMI Aquatics", description:"Find our store in Ranaghat, West Bengal.", buttonText:"Get Directions", buttonUrl:"https://www.google.com/maps/dir/?api=1&destination=Ranaghat%2C%20West%20Bengal", isActive:true },
 { key:"services", label:"Our Services", eyebrow:"WHAT WE CAN DO FOR YOU", heading:"More Than Just an Aquarium Store", description:"Explore aquarium services for your home and commercial spaces.", isActive:true, items:[{title:"Custom Aquariums",description:"Aquariums designed around your space.",buttonText:"Learn More",buttonUrl:"contact.html"},{title:"Aquascaping",description:"Create a natural underwater landscape.",buttonText:"Learn More",buttonUrl:"contact.html"},{title:"Maintenance",description:"Practical support for aquarium care.",buttonText:"Learn More",buttonUrl:"contact.html"}] },
 { key:"cta", label:"Closing Call to Action", heading:"Ready to Build Your Underwater World?", description:"Explore our collection or talk to us about your aquarium.", buttonText:"Contact Us", buttonUrl:"contact.html", isActive:true }
];

async function getOrCreate() {
 let page = await HomepageContent.findById(PAGE_ID);
 if (!page) page = await HomepageContent.create({ _id: PAGE_ID, sections: defaults });
 return page;
}

export async function getHomepageContent(req,res) {
 try {
  const page = await getOrCreate();
  return res.json({ success:true, sections:page.sections });
 } catch(error) {
  console.error("Get homepage content:",error);
  return res.status(500).json({ success:false,message:"Could not load homepage content." });
 }
}

export async function updateHomepageContent(req,res) {
 try {
  if (!Array.isArray(req.body.sections) || req.body.sections.length !== defaults.length) {
   return res.status(400).json({ success:false,message:"Invalid homepage section data." });
  }
  const clean = defaults.map(base => {
   const incoming = req.body.sections.find(section => section.key === base.key);
   if (!incoming) throw new Error("Missing homepage section: " + base.key);
   const result = { ...base, isActive:incoming.isActive !== false };
   for (const field of ["eyebrow","heading","description","buttonText","buttonUrl"]) {
    if (incoming[field] !== undefined) result[field] = String(incoming[field]).trim().slice(0, field === "description" ? 1500 : field === "buttonUrl" ? 500 : 300);
   }
   if (Array.isArray(base.items)) {
    result.items = base.items.map((defaultItem,index) => {
     const item = incoming.items?.[index] || {};
     const next = { ...defaultItem };
     for (const field of ["title","description","imageUrl","imageAlt","url","buttonText","buttonUrl"]) {
      if (item[field] !== undefined) next[field] = String(item[field]).trim().slice(0,500);
     }
     return next;
    });
   }
   return result;
  });
  const page = await HomepageContent.findByIdAndUpdate(PAGE_ID,{ $set:{sections:clean} },{new:true,upsert:true,runValidators:true,setDefaultsOnInsert:true});
  return res.json({success:true,message:"Homepage content saved.",sections:page.sections});
 } catch(error) {
  console.error("Update homepage content:",error);
  return res.status(400).json({success:false,message:error.message || "Could not save homepage content."});
 }
}
