import express from "express";
import multer from "multer";
import { protectAdmin } from "../middleware/authMiddleware.js";
import { handleImageUpload } from "../middleware/handleImageUpload.js";
import { getAboutPage, updateAboutPage, uploadAboutImages } from "../controllers/aboutController.js";

const router = express.Router();
const upload = multer({
 storage:multer.memoryStorage(),
 limits:{fileSize:8*1024*1024,files:12},
 fileFilter:(req,file,callback)=>{
  if(!["image/jpeg","image/png","image/webp"].includes(file.mimetype)) return callback(new Error("Only JPG, PNG and WebP images are allowed."));
  callback(null,true);
 }
});
router.get("/",getAboutPage);
router.put("/",protectAdmin,updateAboutPage);
router.post("/images/:key",protectAdmin,handleImageUpload(upload.array("images",12)),uploadAboutImages);
export default router;
