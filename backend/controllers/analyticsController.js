import {getOverview,setTarget} from "../services/analytics/overviewService.js";
import {validDateKey} from "../services/analytics/dateRangeService.js";
export async function overview(req,res){
 try{return res.status(200).json({success:true,...await getOverview(req.query)});}
 catch(e){if(e.statusCode===400)return res.status(400).json({success:false,message:e.message});console.error("Analytics overview:",e);return res.status(500).json({success:false,message:"Unable to retrieve analytics overview."});}
}
export async function updateTarget(req,res){
 try{
  const {month,amount}=req.body||{},value=Number(amount);
  if(typeof month!=="string"||!/^\d{4}-\d{2}$/.test(month)||!validDateKey(month+"-01"))return res.status(400).json({success:false,message:"Month must use YYYY-MM format."});
  if(!Number.isFinite(value)||value<1||value>1000000000)return res.status(400).json({success:false,message:"Enter a monthly target between ₹1 and ₹1,00,00,00,000."});
  const target=await setTarget(month,Math.round((value+Number.EPSILON)*100)/100);
  return res.status(200).json({success:true,message:"Monthly sales target saved.",target});
 }catch(e){console.error("Save analytics target:",e);return res.status(500).json({success:false,message:"Unable to save monthly sales target."});}
}
