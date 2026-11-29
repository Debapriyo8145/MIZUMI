import express from "express";
import multer from "multer";
import { protectAdmin } from "../middleware/authMiddleware.js";
import { getAboutPage, updateAboutPage, uploadAboutImage } from "../controllers/aboutController.js";

const router = express.Router();
const upload = multer({
 storage:multer.memoryStorage(),
 limits:{fileSize:8*1024*1024,files:1},
 fileFilter:(req,file,callback)=>{
  if(!["image/jpeg","image/png","image/webp"].includes(file.mimetype)) return callback(new Error("Only JPG, PNG and WebP images are allowed."));
  callback(null,true);
 }
});
router.get("/",getAboutPage);
router.put("/",protectAdmin,updateAboutPage);
router.post("/image/:key",protectAdmin,upload.single("image"),uploadAboutImage);
export default router;
