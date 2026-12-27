import HomepageContent from "../models/HomepageContent.js";
import { validateHomepageSections } from "../utils/homepageContentValidation.js";
import fs from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";
import sharp from "sharp";
import { ImageValidationError, validateImageBuffer } from "../utils/imageValidation.js";
import { publicApiUrl, homepageMediaUploadDirectory } from "../config/uploads.js";
import { resolveSocialMediaMetadata } from "../services/socialMediaMetadataService.js";

const PAGE_ID = "homepage-content";

const defaults = [
 { key:"benefits", label:"Store Benefits", isActive:true, items:[{title:"Selected Fish",description:"Thoughtfully sourced"},{title:"Aquatic Living",description:"Plants & aquascaping"},{title:"Aquarium Expertise",description:"Equipment & guidance"},{title:"Custom Setups",description:"Designed for your space"}] },
 { key:"categories", label:"Explore Categories", eyebrow:"EXPLORE OUR WORLD", heading:"Find Your Aquatic Passion", description:"From captivating freshwater fish to the smallest details of your aquarium, find everything in one place.", isActive:true, items:[{title:"Live Fish",description:"Explore species",imageUrl:"backend/img/ststic_img/parrot02.jpg",imageAlt:"Ornamental freshwater fish",url:"shop.html?category=fish"},{title:"Aquatic Plants",description:"Natural greenery",imageUrl:"backend/img/ststic_img/plant02.jpg",imageAlt:"Aquatic plants",url:"shop.html?category=plants"},{title:"Equipment",description:"Build your setup",imageUrl:"backend/img/ststic_img/equepment01.jpg",imageAlt:"Aquarium equipment",url:"shop.html?category=equipment"},{title:"Hardscape",description:"Rocks & driftwood",imageUrl:"backend/img/ststic_img/hardscape01.jpg",imageAlt:"Aquarium hardscape",url:"shop.html?category=hardscape"},{title:"Fish Food",description:"Daily nutrition",imageUrl:"backend/img/ststic_img/fishfood.jpg",imageAlt:"Aquarium fish food",url:"shop.html?category=food"},{title:"Custom Tanks",description:"Made for you",imageUrl:"backend/img/ststic_img/Custom%20Aquarium%20Stands%20_%20Heavy-Duty%20Aluminum%20Tank%20Stands%20by%20Framing%20Te.jpg",imageAlt:"Custom aquarium",url:"#services"}] },
 { key:"featureBanner", label:"Feature Banner", eyebrow:"THE BEAUTY OF FRESHWATER", heading:"Every Aquarium\nHas a Story.", description:"Discover a world of vibrant colours, fascinating freshwater species and living underwater landscapes.", buttonText:"Discover Freshwater Fish", buttonUrl:"shop.html?category=fish", isActive:true },
 { key:"fish", label:"Freshwater Fish", eyebrow:"CURATED FOR AQUARISTS", heading:"Freshwater Collection", description:"Find the perfect additions to your underwater world.", buttonText:"VIEW ALL FISH →", buttonUrl:"shop.html?category=fish", isActive:true },
 { key:"essentials", label:"Aquarium Essentials", eyebrow:"THE RIGHT TOOLS MATTER", heading:"Aquarium Essentials", description:"Equipment and fish food to keep your aquatic ecosystem thriving.", buttonText:"EXPLORE EQUIPMENT →", buttonUrl:"shop.html?category=equipment", isActive:true },
 { key:"plants", label:"Aquatic Plants", eyebrow:"BRING YOUR AQUARIUM TO LIFE", heading:"Aquatic Plants", description:"Explore greenery for a healthier, more natural underwater world.", buttonText:"VIEW ALL PLANTS →", buttonUrl:"shop.html?category=plants", isActive:true },
 { key:"hardscape", label:"Hardscape", eyebrow:"SHAPE YOUR UNDERWATER LANDSCAPE", heading:"Hardscape", description:"Discover rocks, driftwood and natural details for your aquascape.", buttonText:"VIEW ALL HARDSCAPE →", buttonUrl:"shop.html?category=hardscape", isActive:true },
 { key:"orderProcess", label:"Order Process", eyebrow:"YOUR AQUATIC JOURNEY, MADE SIMPLE", heading:"From Our Store to Your Aquarium.", description:"From choosing your favourites to careful preparation, here's how your MIZUMI order moves from our store to you.", buttonText:"Explore Our Collection", buttonUrl:"shop.html", isActive:true, items:[{title:"Browse & Add to Cart",description:"Explore our collection of freshwater fish, aquatic plants and aquarium essentials. Add your favourites to your cart.",kicker:"EXPLORE",imageUrl:"https://placehold.co/1000x800/F2F2E8/173D35?text=Packing+Photo+01",imageAlt:"MIZUMI order packing photo one"},{title:"Pay Securely",description:"Review your order, provide your delivery details and complete checkout using the available payment options.",kicker:"CHECKOUT",imageUrl:"https://placehold.co/1000x800/E8EBE4/173D35?text=Packing+Photo+02",imageAlt:"MIZUMI order preparation photo"},{title:"Receive Your Order",description:"We carefully prepare and package your items for dispatch, with handling suited to the products in your order.",kicker:"DELIVERY",imageUrl:"https://placehold.co/1000x800/EDE9DF/173D35?text=Packing+Photo+03",imageAlt:"MIZUMI order delivery package"}] },
 { key:"storeLocation", label:"Store Location", heading:"Visit MIZUMI Aquatics", description:"Find our store in Ranaghat, West Bengal.", buttonText:"Get Directions", buttonUrl:"https://www.google.com/maps/dir/?api=1&destination=Ranaghat%2C%20West%20Bengal", isActive:true },
 { key:"services", label:"Our Services", eyebrow:"WHAT WE CAN DO FOR YOU", heading:"More Than Just an Aquarium Store", description:"Explore aquarium services for your home and commercial spaces.", isActive:true, items:[{title:"A Tank Made Just for You",description:"Tell us where you want your aquarium and how big it should be. We’ll help make a tank that fits your space.",tag:"CUSTOM AQUARIUMS",kicker:"MADE FOR YOUR SPACE",imageUrl:"https://schoolofscape.com.au/cdn/shop/collections/fish-section-photo.png?v=1772109203",imageAlt:"Custom freshwater aquarium",buttonText:"LET’S BUILD IT",buttonUrl:"contact.html"},{title:"A Beautiful Underwater Garden",description:"We arrange water plants, rocks and driftwood to make your aquarium look like a little piece of nature.",tag:"AQUASCAPING",kicker:"A LITTLE BIT OF NATURE",imageUrl:"https://aquaessentials.co.uk/cdn/shop/files/aqua-aquascape.png?v=1782830466&width=940",imageAlt:"Nature-inspired aquascape",buttonText:"DESIGN MY AQUARIUM",buttonUrl:"contact.html"},{title:"Aquariums for Your Business",description:"Want an aquarium in your restaurant, hotel or office? We can help plan and set it up for you.",tag:"COMMERCIAL AQUARIUMS",kicker:"FOR SHOPS & BUSINESSES",imageUrl:"https://images.trvl-media.com/lodging/45000000/44220000/44216800/44216724/4824f287.jpg?impolicy=resizecrop&ra=fill&rh=575&rw=575",imageAlt:"Large aquarium installation in a hotel lobby",buttonText:"TALK ABOUT YOUR IDEA",buttonUrl:"contact.html"}] },
 { key:"cta", label:"Closing Call to Action", heading:"Ready to Build Your Underwater World?", description:"Explore our collection or talk to us about your aquarium.", buttonText:"Contact Us", buttonUrl:"contact.html", isActive:true },
 { key:"socialMedia", label:"Instagram & YouTube Showcase", isActive:true,
   instagramActive:true, instagramEyebrow:"FROM OUR INSTAGRAM",
   instagramHeading:"Straight from our tanks, every day",
   instagramDescription:"New arrivals, species close-ups and a look behind the scenes at MIZUMI Aquatics.",
   instagramButtonText:"Follow @mizumiaquatics_",
   instagramButtonUrl:"https://www.instagram.com/mizumiaquatics_/",
   instagramItems:[],
   youtubeActive:true, youtubeEyebrow:"ON OUR YOUTUBE",
   youtubeHeading:"Watch the fish, before they swim home",
   youtubeDescription:"Species stories, care guides and new discoveries from the MIZUMI fish room.",
   youtubeButtonText:"Subscribe",
   youtubeButtonUrl:"",
   youtubeItems:[]
 },
];

async function getOrCreate() {
 let page = await HomepageContent.findById(PAGE_ID);
 if (!page) {
  page = await HomepageContent.create({ _id: PAGE_ID, sections: defaults });
  return page;
 }

 const existingSections = Array.isArray(page.sections) ? page.sections : [];
 const byKey = new Map(existingSections.map(section => [section.key, section]));
 let changed = false;

 for (const defaultSection of defaults) {
  const existing = byKey.get(defaultSection.key);
  if (!existing) {
   existingSections.push(defaultSection);
   changed = true;
   continue;
  }

  // Add newly introduced settings to existing Mixed sections without
  // replacing values already configured by the store administrator.
  for (const [key, value] of Object.entries(defaultSection)) {
   if (existing[key] === undefined) {
    existing[key] = value;
    changed = true;
   }
  }
 }

 if (changed) {
  page.sections = existingSections;
  await page.save();
 }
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
  if (!req.body || typeof req.body !== "object" || Array.isArray(req.body)) {
   return res.status(400).json({ success:false,message:"Invalid request body." });
  }
  const validation = validateHomepageSections(req.body.sections, defaults);
  if (!validation.valid) {
   return res.status(400).json({ success:false,message:"Invalid homepage content.",errors:validation.errors });
  }
  const page = await HomepageContent.findByIdAndUpdate(PAGE_ID,{ $set:{sections:validation.sections} },{new:true,upsert:true,runValidators:true,setDefaultsOnInsert:true});
  return res.json({success:true,message:"Homepage content saved.",sections:page.sections});
 } catch(error) {
  console.error("Update homepage content:",error);
  return res.status(500).json({success:false,message:"Could not save homepage content."});
 }
}

export async function uploadHomepageMediaThumbnail(req, res) {
 let savedPath = "";
 try {
  if (!req.file) {
   return res.status(400).json({ success:false, message:"Choose an image to upload." });
  }

  await validateImageBuffer(req.file.buffer);
  await fs.mkdir(homepageMediaUploadDirectory, { recursive:true });

  const filename = `homepage-social-${randomUUID()}.webp`;
  savedPath = path.join(homepageMediaUploadDirectory, filename);

  await sharp(req.file.buffer, { limitInputPixels:40000000, failOn:"error" })
   .rotate()
   .resize({ width:1400, height:1400, fit:"inside", withoutEnlargement:true })
   .webp({ quality:84, effort:5 })
   .toFile(savedPath);

  const stats = await fs.stat(savedPath);
  if (stats.size > 5 * 1024 * 1024) {
   await fs.unlink(savedPath).catch(() => {});
   return res.status(400).json({ success:false, message:"The optimized thumbnail exceeds 5 MB." });
  }

  const imageUrl = `${publicApiUrl}/uploads/products/${filename}`;
  return res.status(201).json({
   success:true,
   message:"Homepage media thumbnail uploaded.",
   imageUrl
  });
 } catch(error) {
  if (savedPath) await fs.unlink(savedPath).catch(() => {});
  if (error instanceof ImageValidationError) {
   return res.status(400).json({ success:false, message:error.message });
  }
  console.error("Upload homepage media thumbnail:", error);
  return res.status(500).json({ success:false, message:"Could not upload this media thumbnail." });
 }
}

export async function resolveHomepageMediaLink(req, res) {
 try {
  const platform = req.body?.platform;
  const url = req.body?.url;
  if (!url || typeof url !== "string" || url.length > 2000) {
   return res.status(400).json({ success:false, message:"Paste a valid post or video link." });
  }
  const metadata = await resolveSocialMediaMetadata({ platform, url });
  return res.json(metadata);
 } catch (error) {
  return res.status(422).json({ success:false, message:error.message || "Could not read this public media link." });
 }
}
