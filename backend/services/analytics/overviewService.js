import Order from "../../models/Order.js";
import PaymentTransaction from "../../models/PaymentTransaction.js";
import SalesTarget from "../../models/SalesTarget.js";
import {addDays,dateKey,resolveRange} from "./dateRangeService.js";
const round=n=>Math.round((Number(n)+Number.EPSILON)*100)/100;
const change=(a,b)=>b>0?round((a-b)/b*100):null;

async function aggregate(start,end){
 const [out]=await Order.aggregate([
  {$match:{createdAt:{$gte:start,$lt:end}}},
  {$lookup:{from:PaymentTransaction.collection.name,let:{oid:"$_id"},pipeline:[
   {$match:{$expr:{$eq:["$order","$$oid"]},status:{$in:["partially_refunded","refunded"]}}},
   {$group:{_id:null,amount:{$sum:{$ifNull:["$refundedAmount",0]}}}}
  ],as:"refundRows"}},
  {$addFields:{
   refund:{$ifNull:[{$arrayElemAt:["$refundRows.amount",0]},0]},
   eligible:{$and:[{$eq:["$paymentStatus","paid"]},{$ne:["$orderStatus","cancelled"]}]},
   day:{$dateToString:{format:"%Y-%m-%d",date:"$createdAt",timezone:"Asia/Kolkata"}},
   costComplete:{$and:[
    {$gt:[{$size:{$ifNull:["$items",[]]}},0]},
    {$allElementsTrue:[{$map:{input:{$ifNull:["$items",[]]},as:"i",in:{$and:[
     {$gt:[{$ifNull:["$$i.costSnapshot.productCostPerUnit",0]},0]},
     {$ne:[{$ifNull:["$$i.costSnapshot.capturedAt",null]},null]},
     {$gte:[{$ifNull:["$$i.costSnapshot.totalLineCost",null]},0]}
    ]}}}]}
   ]}
  }},
  {$addFields:{
   net:{$cond:["$eligible",{$max:[0,{$subtract:[{$ifNull:["$total",0]},"$refund"]}]},0]},
   cogs:{$cond:["$costComplete",{$sum:{$map:{input:{$ifNull:["$items",[]]},as:"i",in:"$$i.costSnapshot.totalLineCost"}}},null]},
   productRevenue:{$max:[0,{$subtract:[{$ifNull:["$subtotal",0]},{$ifNull:["$discount",0]}]}]}
  }},
  {$addFields:{costEligible:{$and:["$eligible","$costComplete",{$eq:["$refund",0]},{$gt:["$net",0]}]}}},
  {$facet:{
   summary:[{$group:{_id:null,orders:{$sum:{$cond:["$eligible",1,0]}},cancelled:{$sum:{$cond:[{$and:[{$eq:["$paymentStatus","paid"]},{$eq:["$orderStatus","cancelled"]}]},1,0]}},paid:{$sum:{$cond:["$eligible",1,0]}},grossSales:{$sum:{$cond:["$eligible",{$ifNull:["$total",0]},0]}},revenue:{$sum:"$net"},refunds:{$sum:"$refund"},coveredOrders:{$sum:{$cond:["$costEligible",1,0]}},coveredRevenue:{$sum:{$cond:["$costEligible","$net",0]}},profit:{$sum:{$cond:["$costEligible",{$subtract:["$productRevenue","$cogs"]},0]}}}}],
   daily:[{$group:{_id:"$day",orders:{$sum:{$cond:["$eligible",1,0]}},paid:{$sum:{$cond:["$eligible",1,0]}},revenue:{$sum:"$net"}}},{$sort:{_id:1}},{$project:{_id:0,date:"$_id",orders:1,paidOrders:"$paid",revenue:1}}]
  }}
 ]);
 const s=out?.summary?.[0]||{};
 return {orders:s.orders||0,cancelled:s.cancelled||0,paid:s.paid||0,grossSales:round(s.grossSales||0),revenue:round(s.revenue||0),refunds:round(s.refunds||0),coveredOrders:s.coveredOrders||0,coveredRevenue:round(s.coveredRevenue||0),profit:round(s.profit||0),daily:out?.daily||[]};
}
export async function getOverview(q={},now=new Date()){
 const r=resolveRange(q,now);
 const [a,b]=await Promise.all([aggregate(r.start,r.end),aggregate(r.prevStart,r.prevEnd)]);
 const aov=a.paid?round(a.grossSales/a.paid):null, prevAov=b.paid?round(b.grossSales/b.paid):null;
 const today=dateKey(now),month=today.slice(0,7);
 const [m,target]=await Promise.all([aggregate(new Date(month+"-01T00:00:00+05:30"),new Date(now.getTime()+1)),SalesTarget.findById(month).lean()]);
 const daily=new Map(a.daily.map(x=>[x.date,x]));
 return {
  range:{period:r.period,from:r.from,to:r.to,days:r.days,timezone:r.timezone},
  summary:{revenue:a.revenue,orders:a.orders,paidOrders:a.paid,cancelledOrders:a.cancelled,refundedAmount:a.refunds,averageOrderValue:aov,
   estimatedGrossProfit:a.coveredOrders?a.profit:null,
   profitStatus:{status:a.coveredOrders?"estimated":"unavailable",costCoveredOrders:a.coveredOrders,costCoveragePercent:a.revenue?round(a.coveredRevenue/a.revenue*100):0,
    note:a.coveredOrders?"Estimate covers unrefunded paid orders with captured non-zero product costs; shipping, payment fees and operating expenses are excluded.":"Insufficient verified product-cost snapshots; profit is unavailable, not zero."}},
  comparison:{revenue:{current:a.revenue,previous:b.revenue,changePercent:change(a.revenue,b.revenue)},orders:{current:a.orders,previous:b.orders,changePercent:change(a.orders,b.orders)},averageOrderValue:{current:aov,previous:prevAov,changePercent:aov===null||prevAov===null?null:change(aov,prevAov)}},
  trend:Array.from({length:r.days},(_,i)=>{const d=addDays(r.from,i),x=daily.get(d);return {date:d,orders:x?.orders||0,paidOrders:x?.paidOrders||0,revenue:round(x?.revenue||0)};}),
  monthlyTarget:{month,amount:target?.amount||0,revenue:m.revenue,progressPercent:target?.amount?round(m.revenue/target.amount*100):null,remaining:target?.amount?round(Math.max(0,target.amount-m.revenue)):null}
 };
}
export async function setTarget(month,amount){return SalesTarget.findByIdAndUpdate(month,{$set:{amount}},{new:true,upsert:true,runValidators:true,setDefaultsOnInsert:true}).lean();}
export async function clearTarget(month){return SalesTarget.deleteOne({_id:month});}
