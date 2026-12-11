"use strict";
const API="http://localhost:5000/api/v1",TK="mizumiAdminToken",EK="mizumiAdminEmail",token=sessionStorage.getItem(TK);
if(!token)location.replace("login.html");
const $=s=>document.querySelector(s),state={data:null,busy:false};
if($("#adminEmail"))$("#adminEmail").textContent=sessionStorage.getItem(EK)||"Administrator";
const money=(v,d=0)=>v===null||v===undefined||!Number.isFinite(Number(v))?"—":new Intl.NumberFormat("en-IN",{style:"currency",currency:"INR",maximumFractionDigits:d}).format(Number(v));
const num=v=>new Intl.NumberFormat("en-IN").format(Number(v)||0);
function date(s){const [y,m,d]=s.split("-").map(Number);return new Intl.DateTimeFormat("en-IN",{day:"numeric",month:"short",year:"numeric",timeZone:"Asia/Kolkata"}).format(new Date(Date.UTC(y,m-1,d,6)));}
async function request(path,options={}){const r=await fetch(API+path,{...options,headers:{Accept:"application/json",...(options.body?{"Content-Type":"application/json"}:{}),Authorization:"Bearer "+token,...options.headers}}),data=await r.json().catch(()=>({}));if(r.status===401){sessionStorage.removeItem(TK);sessionStorage.removeItem(EK);location.replace("login.html");throw Error("Session expired. Sign in again.");}if(!r.ok||!data.success)throw Error(data.message||"Analytics request failed.");return data;}
function change(el,v){el.classList.remove("positive","negative");if(v===null||v===undefined){el.textContent="No sales in the previous period";return;}const n=Math.abs(v).toFixed(1);if(v>0){el.textContent="↑ "+n+"% vs previous";el.classList.add("positive");}else if(v<0){el.textContent="↓ "+n+"% vs previous";el.classList.add("negative");}else el.textContent="No change vs previous";}
let revenueChartInstance=null;
let revenueView="daily";
let revenueChartRows=[];
let revenueProfitRatio=null;

function aggregateRevenueRows(rows,view){
  const sorted=[...(rows||[])].sort((a,b)=>a.date.localeCompare(b.date));
  if(view==="daily")return sorted.map(r=>({
    label:new Intl.DateTimeFormat("en-IN",{day:"numeric",month:"short",timeZone:"Asia/Kolkata"}).format(new Date(r.date+"T06:00:00Z")),
    revenue:Number(r.revenue)||0,
    orders:Number(r.orders)||0
  }));
  const buckets=new Map();
  sorted.forEach(r=>{
    const dt=new Date(r.date+"T06:00:00Z");
    let key,label;
    if(view==="weekly"){
      const start=new Date(dt);
      start.setUTCDate(start.getUTCDate()-((start.getUTCDay()+6)%7));
      key=start.toISOString().slice(0,10);
      label="Week of "+new Intl.DateTimeFormat("en-IN",{day:"numeric",month:"short",timeZone:"UTC"}).format(start);
    }else{
      key=r.date.slice(0,7);
      label=new Intl.DateTimeFormat("en-IN",{month:"short",year:"numeric",timeZone:"UTC"}).format(new Date(key+"-01T00:00:00Z"));
    }
    if(!buckets.has(key))buckets.set(key,{label,revenue:0,orders:0});
    const bucket=buckets.get(key);
    bucket.revenue+=Number(r.revenue)||0;
    bucket.orders+=Number(r.orders)||0;
  });
  return [...buckets.values()];
}

function chart(rows){
  const el=$("#revenueChart");
  if(!el)return;
  if(!window.ApexCharts){
    el.innerHTML='<div class="analytics-empty">Chart library could not be loaded.</div>';
    return;
  }
  revenueChartRows=rows||[];
  const data=aggregateRevenueRows(revenueChartRows,revenueView);
  if(!data.length||data.every(x=>!x.revenue)){
    if(revenueChartInstance){revenueChartInstance.destroy();revenueChartInstance=null;}
    el.innerHTML='<div class="analytics-empty">No paid orders in this period yet.</div>';
    return;
  }

  const revenueTotal=data.reduce((sum,item)=>sum+item.revenue,0);
  const profitAvailable=Number.isFinite(revenueProfitRatio)&&revenueProfitRatio>=0;
  const revenueSeries=data.map(x=>Number(x.revenue.toFixed(2)));
  const profitSeries=profitAvailable?data.map(x=>Number((x.revenue*revenueProfitRatio).toFixed(2))):null;
  const axisColor=document.documentElement.classList.contains("admin-dark-theme")?"#a0ada3":"#78817a";
  const gridColor=document.documentElement.classList.contains("admin-dark-theme")?"#3a4b3e":"#e9ece5";
  const series=[{name:"Revenue",data:revenueSeries}];
  if(profitSeries)series.push({name:"Estimated profit",data:profitSeries});

  const options={
    series,
    chart:{
      height:350,width:"100%",type:"area",
      toolbar:{show:false},zoom:{enabled:false},sparkline:{enabled:false},
      redrawOnParentResize:true,redrawOnWindowResize:true,
      animations:{enabled:true,easing:"easeinout",speed:650},
      foreColor:axisColor
    },
    responsive:[
      {breakpoint:1200,options:{chart:{height:300},legend:{position:"bottom",horizontalAlign:"center"}}},
      {breakpoint:768,options:{chart:{height:270},xaxis:{labels:{rotate:-45,rotateAlways:true}}}}
    ],
    dataLabels:{enabled:false},
    stroke:{curve:"smooth",width:2.5},
    colors:["#2864f0","#009688"],
    fill:{
      type:"gradient",
      gradient:{shadeIntensity:1,opacityFrom:.4,opacityTo:.08,stops:[0,90,100]}
    },
    markers:{size:0,hover:{size:6}},
    xaxis:{
      categories:data.map(x=>x.label),
      tickAmount:Math.min(data.length,12),
      labels:{style:{fontSize:"12px",colors:axisColor},hideOverlappingLabels:true},
      axisBorder:{show:false},
      axisTicks:{show:false},
      crosshairs:{show:true,stroke:{color:"#9aa7b5",width:1,dashArray:4}}
    },
    yaxis:{
      min:0,
      labels:{formatter:v=>money(v),style:{fontSize:"12px",colors:axisColor}}
    },
    grid:{borderColor:gridColor,strokeDashArray:3,padding:{left:8,right:12}},
    legend:{
      show:true,position:"top",horizontalAlign:"right",
      fontSize:"12px",fontFamily:"DM Sans, sans-serif",
      markers:{width:8,height:8,radius:8},
      itemMargin:{horizontal:10,vertical:2}
    },
    tooltip:{
      shared:true,intersect:false,
      x:{formatter:(value,{dataPointIndex})=>{
        const point=data[dataPointIndex];
        return point?point.label+" · "+num(point.orders)+" paid orders":"";
      }},
      y:{formatter:(value,{seriesIndex})=>{
        const label=seriesIndex===1?"Estimated profit":"Revenue";
        return label+": "+money(value,2);
      }}
    },
    noData:{text:"No sales data available"}
  };

  if(revenueChartInstance){
    revenueChartInstance.updateOptions(options,true,true);
  }else{
    el.innerHTML="";
    revenueChartInstance=new ApexCharts(el,options);
    revenueChartInstance.render();
  }
}

function setRevenueView(view){
  revenueView=view;
  document.querySelectorAll("[data-revenue-view]").forEach(button=>{
    const active=button.dataset.revenueView===view;
    button.classList.toggle("active",active);
    button.setAttribute("aria-pressed",String(active));
  });
  if(state.data)chart(state.data.trend||[]);
}
document.querySelectorAll("[data-revenue-view]").forEach(button=>
  button.addEventListener("click",()=>setRevenueView(button.dataset.revenueView))
);
function render(d){state.data=d;const s=d.summary,c=d.comparison,t=d.monthlyTarget;revenueProfitRatio=(s.revenue>0&&s.estimatedGrossProfit!==null&&s.estimatedGrossProfit!==undefined&&Number.isFinite(Number(s.estimatedGrossProfit)))?Math.max(0,Number(s.estimatedGrossProfit)/Number(s.revenue)):null;$("#reportingRange").textContent=date(d.range.from)+" – "+date(d.range.to);$("#revenueValue").textContent=money(s.revenue);$("#ordersValue").textContent=num(s.orders);$("#paidOrdersNote").textContent="Successful online payments only";$("#aovValue").textContent=money(s.averageOrderValue,2);if(d.range.period==="lifetime"){["#revenueChange","#ordersChange","#aovChange"].forEach(id=>{$(id).textContent="Since the store began";$(id).classList.remove("positive","negative");});}else{change($("#revenueChange"),c.revenue.changePercent);change($("#ordersChange"),c.orders.changePercent);change($("#aovChange"),c.averageOrderValue.changePercent);}$("#profitValue").textContent=s.estimatedGrossProfit===null?"Unavailable":money(s.estimatedGrossProfit,2);$("#profitCoverage").textContent="Product cost details available for "+Number(s.profitStatus.costCoveragePercent||0).toFixed(1)+"% of sales";$("#profitNote").textContent=s.profitStatus.status==="estimated"?"Estimate only. Delivery, payment fees and other expenses are not included.":"Add product cost details to see an estimated product profit.";$("#comparisonRevenue").textContent=money(c.revenue.current);$("#comparisonOrders").textContent=num(c.orders.current);$("#comparisonAov").textContent=money(c.averageOrderValue.current,2);if(d.range.period==="lifetime"){["#comparisonRevenueChange","#comparisonOrdersChange","#comparisonAovChange"].forEach(id=>{$(id).textContent="Lifetime total";$(id).classList.remove("positive","negative");});}else{change($("#comparisonRevenueChange"),c.revenue.changePercent);change($("#comparisonOrdersChange"),c.orders.changePercent);change($("#comparisonAovChange"),c.averageOrderValue.changePercent);}$("#refundsValue").textContent=money(s.refundedAmount,2);$("#targetMonthLabel").textContent="Target for "+new Intl.DateTimeFormat("en-IN",{month:"long",year:"numeric",timeZone:"Asia/Kolkata"}).format(new Date(t.month+"-01T06:00:00Z"));$("#targetRevenue").textContent=t.amount?money(t.amount):"No goal set";$("#targetProgress").textContent=t.amount?Number(t.progressPercent).toFixed(1)+"% of goal reached":"No monthly goal";$("#targetAchieved").textContent="Sales so far: "+money(t.revenue);$("#targetRemaining").textContent=t.amount?"Left to reach goal: "+money(t.remaining):"Set a goal to track progress";$("#targetProgressBar").style.width=Math.min(100,Math.max(0,Number(t.progressPercent)||0))+"%";$("#targetAmount").value=t.amount>0?t.amount:"";chart(d.trend||[]);}
async function load(){if(state.busy)return;state.busy=true;$("#analyticsAlert").hidden=true;if(revenueChartInstance){revenueChartInstance.destroy();revenueChartInstance=null;}$("#revenueChart").innerHTML='<div class="analytics-loading">Loading sales data…</div>';try{render(await request("/analytics/overview?period="+encodeURIComponent($("#periodSelect").value)));}catch(e){$("#analyticsAlert").textContent=e.message;$("#analyticsAlert").hidden=false;$("#revenueChart").innerHTML='<div class="analytics-empty">Analytics data could not be loaded.</div>';}finally{state.busy=false;}}
$("#periodSelect").addEventListener("change",load);
$("#targetForm").addEventListener("submit",async e=>{e.preventDefault();const amount=Number($("#targetAmount").value),month=state.data?.monthlyTarget?.month,b=$("#saveTargetButton");if(!month||!Number.isFinite(amount)||amount<0){$("#targetSaveMessage").textContent="Enter 0 to remove this month’s goal, or enter a positive amount.";return;}b.disabled=true;$("#targetSaveMessage").textContent="Saving…";try{const result=await request("/analytics/target",{method:"PUT",body:JSON.stringify({month,amount})});$("#targetSaveMessage").textContent=result.message;await load();}catch(err){$("#targetSaveMessage").textContent=err.message;}finally{b.disabled=false;}});
$("#logoutButton").addEventListener("click",()=>{sessionStorage.removeItem(TK);sessionStorage.removeItem(EK);location.replace("login.html");});
const side=$("#adminSidebar"),back=$("#sidebarBackdrop"),menu=$("#mobileMenuButton");function close(){side.classList.remove("open");back.classList.remove("show");menu.setAttribute("aria-expanded","false");}menu.addEventListener("click",()=>{const open=side.classList.toggle("open");back.classList.toggle("show",open);menu.setAttribute("aria-expanded",String(open));});back.addEventListener("click",close);if(token)load();
