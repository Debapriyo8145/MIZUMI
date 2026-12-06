import Order from "../../models/Order.js";
const TZ="Asia/Kolkata", DAY=86400000;
export function dateKey(date){
 const p=new Intl.DateTimeFormat("en-US",{timeZone:TZ,year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(date);
 const v=t=>p.find(x=>x.type===t).value; return `${v("year")}-${v("month")}-${v("day")}`;
}
export function validDateKey(s){
 if(typeof s!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(s))return false;
 const [y,m,d]=s.split("-").map(Number),x=new Date(Date.UTC(y,m-1,d));
 return x.getUTCFullYear()===y&&x.getUTCMonth()===m-1&&x.getUTCDate()===d;
}
export function addDays(s,n){const [y,m,d]=s.split("-").map(Number);return new Date(Date.UTC(y,m-1,d+n)).toISOString().slice(0,10);}
const midnight=s=>new Date(`${s}T00:00:00+05:30`);
export async function resolveRange(q={},now=new Date()){
 const today=dateKey(now),period=q.period||"30d";let from,to;
 if(period==="lifetime"){
  const earliest=await Order.findOne({}).sort({createdAt:1}).select("createdAt").lean();
  from=earliest?.createdAt?dateKey(earliest.createdAt):today;to=today;
  const days=Math.round((Date.parse(to+"T00:00:00Z")-Date.parse(from+"T00:00:00Z"))/DAY)+1;
  return {period,from,to,days,timezone:TZ,start:midnight(from),end:midnight(addDays(to,1)),prevFrom:null,prevTo:null,prevStart:null,prevEnd:null};
 }
 if(q.from!==undefined||q.to!==undefined){
  if(!validDateKey(q.from)||!validDateKey(q.to))throw Object.assign(new Error("Provide valid from and to dates in YYYY-MM-DD format."),{statusCode:400});
  from=q.from;to=q.to;if(from>to)throw Object.assign(new Error("The start date must not be after the end date."),{statusCode:400});
 }else if(period==="7d"||period==="30d"){to=today;from=addDays(today,period==="7d"?-6:-29);}
 else if(period==="thisMonth"){from=today.slice(0,7)+"-01";to=today;}
 else if(period==="lastMonth"){const [y,m]=today.split("-").map(Number),last=new Date(Date.UTC(y,m-1,0));to=last.toISOString().slice(0,10);from=to.slice(0,7)+"-01";}
 else throw Object.assign(new Error("Unsupported reporting period."),{statusCode:400});
 const days=Math.round((Date.parse(to+"T00:00:00Z")-Date.parse(from+"T00:00:00Z"))/DAY)+1;
 if(days>366)throw Object.assign(new Error("Custom reporting ranges cannot exceed 366 days."),{statusCode:400});
 const prevTo=addDays(from,-1),prevFrom=addDays(prevTo,-days+1);
 return {period:q.from!==undefined||q.to!==undefined?"custom":period,from,to,days,timezone:TZ,start:midnight(from),end:midnight(addDays(to,1)),prevFrom,prevTo,prevStart:midnight(prevFrom),prevEnd:midnight(from)};
}
