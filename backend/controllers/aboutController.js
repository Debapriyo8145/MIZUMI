import fs from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";
import sharp from "sharp";
import AboutPage from "../models/AboutPage.js";
import { uploadDirectory } from "../config/uploads.js";

const PAGE_ID = "about-page";
const aboutDirectory = path.join(uploadDirectory, "about");

const defaults = [
 { key:"meet", eyebrow:"MEET MIZUMI AQUATICS", heading:"A Real Aquarium Store. A Real Passion for Aquatic Life.", description:"MIZUMI Aquatics is based in Ranaghat, West Bengal. Explore freshwater fish, aquarium essentials and practical support for building a healthy aquarium.", imageUrl:"", imageAlt:"MIZUMI Aquatics store and aquarium displays", caption:"OUR STORE · RANAGHAT", buttonText:"Explore Freshwater Fish", buttonUrl:"shop.html?category=fish", isActive:true },
 { key:"care", eyebrow:"OUR FISH CARE PROMISE", heading:"Thoughtful Care Before Every Sale.", description:"We select and care for aquatic life with attention to suitable conditions and observation. Add your actual quarantine, acclimatisation and health-check practices here—only describe steps your store consistently follows.", imageUrl:"", imageAlt:"Fish being observed in an aquarium", caption:"CARE COMES FIRST", buttonText:"Ask About Fish Availability", buttonUrl:"contact.html", isActive:true },
 { key:"support", eyebrow:"HELP BEFORE AND AFTER PURCHASE", heading:"You Don't Have to Figure It Out Alone.", description:"Need help choosing compatible fish, planning a tank or understanding feeding and basic care? Contact us with your aquarium size and current setup so we can discuss suitable options.", imageUrl:"", imageAlt:"Aquarist planning a freshwater aquarium", caption:"PRACTICAL AQUARIUM GUIDANCE", buttonText:"Ask for Recommendations", buttonUrl:"https://wa.me/918145379438", isActive:true },
 { key:"customers", eyebrow:"REAL CUSTOMER AQUARIUMS", heading:"Aquariums Shared by Our Community.", description:"See real aquarium photos shared by MIZUMI customers. These customer-submitted photos help new aquarists see what is possible.", imageUrl:"", imageAlt:"Customer aquarium gallery", caption:"FROM OUR COMMUNITY", buttonText:"Browse Our Collection", buttonUrl:"shop.html", isActive:true },
 { key:"services", eyebrow:"WHAT WE CAN BUILD FOR YOU", heading:"From a Glass Tank to a Living Landscape.", description:"Explore custom aquarium building, aquascaping and aquarium installations for homes and commercial spaces. Share your dimensions, location and ideas to start a discussion.", imageUrl:"", imageAlt:"Custom freshwater aquascape", caption:"DESIGNED AROUND YOUR SPACE", buttonText:"Discuss Your Project", buttonUrl:"contact.html", isActive:true },
 { key:"visit", eyebrow:"VISIT OUR OFFLINE STORE", heading:"Come See MIZUMI Aquatics in Person.", description:"Find us at 5H78+M59, Panthapara, Ranaghat, Nadia, West Bengal – 741201. Please contact us before visiting to confirm live-stock availability.", imageUrl:"", imageAlt:"MIZUMI Aquatics store location", caption:"PANThAPARA · RANAGHAT", buttonText:"Get Directions", buttonUrl:"https://www.google.com/maps/dir/?api=1&destination=5H78%2BM59%2C%20Panthapara%2C%20Ranaghat%2C%20West%20Bengal%20741201", isActive:true }
];

async function getOrCreate() {
 let page = await AboutPage.findById(PAGE_ID);
 if (!page) page = await AboutPage.create({ _id: PAGE_ID, sections: defaults });
 return page;
}

export async function getAboutPage(req,res) {
 try { const page = await getOrCreate(); return res.json({success:true,sections:page.sections}); }
 catch(error){ console.error("Get About page:",error); return res.status(500).json({success:false,message:"Could not load About page content."}); }
}

export async function updateAboutPage(req,res) {
 try {
  if (!Array.isArray(req.body.sections) || req.body.sections.length !== defaults.length) return res.status(400).json({success:false,message:"Invalid About page sections."});
  const clean = [];
  for (const base of defaults) {
   const incoming = req.body.sections.find(s=>s.key===base.key);
   if (!incoming) return res.status(400).json({success:false,message:"Missing section: "+base.key});
   const section = { key:base.key };
   for (const field of ["eyebrow","heading","description","imageAlt","caption","buttonText","buttonUrl","imageUrl"]) {
    if (incoming[field] !== undefined) section[field] = String(incoming[field]).trim().slice(0, field==="description"?1500:field==="buttonUrl"?500:220);
   }
   section.isActive = incoming.isActive !== false;
   clean.push(section);
  }
  const page = await AboutPage.findByIdAndUpdate(PAGE_ID,{$set:{sections:clean}},{new:true,upsert:true,runValidators:true,setDefaultsOnInsert:true});
  return res.json({success:true,message:"About page content saved.",sections:page.sections});
 } catch(error){ console.error("Update About page:",error); return res.status(500).json({success:false,message:"Could not save About page content."}); }
}

export async function uploadAboutImage(req,res) {
 let destination;
 try {
  if (!req.file) return res.status(400).json({success:false,message:"Choose an image first."});
  const sectionKey = String(req.params.key);
  if (!defaults.some(s=>s.key===sectionKey)) return res.status(404).json({success:false,message:"Unknown About section."});
  await fs.mkdir(aboutDirectory,{recursive:true});
  const filename = sectionKey+"-"+randomUUID()+".webp";
  destination = path.join(aboutDirectory,filename);
  await sharp(req.file.buffer).rotate().resize({width:2000,height:1600,fit:"inside",withoutEnlargement:true}).webp({quality:85,effort:5}).toFile(destination);
  const imageUrl = "/uploads/products/about/"+filename;
  const page = await getOrCreate();
  const section = page.sections.find(s=>s.key===sectionKey);
  section.imageUrl = imageUrl;
  await page.save();
  return res.status(201).json({success:true,imageUrl});
 } catch(error){ if(destination) await fs.unlink(destination).catch(()=>{}); console.error("About image upload:",error); return res.status(500).json({success:false,message:"Could not upload this image."}); }
}
