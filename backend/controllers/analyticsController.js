import {getOverview,setTarget,clearTarget} from "../services/analytics/overviewService.js";
import {validDateKey} from "../services/analytics/dateRangeService.js";
export async function overview(req,res){
 try{return res.status(200).json({success:true,...await getOverview(req.query)});}
 catch(e){if(e.statusCode===400)return res.status(400).json({success:false,message:e.message});console.error("Analytics overview:",e);return res.status(500).json({success:false,message:"Unable to retrieve analytics overview."});}
}
export async function updateTarget(req,res){
 try{
  const {month,amount}=req.body||{},value=Number(amount);
  if(typeof month!=="string"||!/^\d{4}-\d{2}$/.test(month)||!validDateKey(month+"-01"))return res.status(400).json({success:false,message:"Month must use YYYY-MM format."});
  if(amount===null||amount===undefined||amount===""||!Number.isFinite(value)||value<0||value>1000000000)return res.status(400).json({success:false,message:"Enter ₹0 to remove the target, or a value up to ₹1,00,00,00,000."});
  if(value===0){await clearTarget(month);return res.status(200).json({success:true,message:"Monthly target removed.",target:null});}
  const target=await setTarget(month,Math.round((value+Number.EPSILON)*100)/100);
  return res.status(200).json({success:true,message:"Monthly sales target saved.",target});
 }catch(e){console.error("Save analytics target:",e);return res.status(500).json({success:false,message:"Unable to save monthly sales target."});}
}
