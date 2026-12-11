let statePeriod="30d";
"use strict";
const API="http://localhost:5000/api/v1",TK="mizumiAdminToken",EK="mizumiAdminEmail",token=sessionStorage.getItem(TK);
if(!token)location.replace("login.html");
const $=selector=>document.querySelector(selector);
const money=value=>value===null||value===undefined||!Number.isFinite(Number(value))?"—":new Intl.NumberFormat("en-IN",{style:"currency",currency:"INR",maximumFractionDigits:2}).format(Number(value));
const number=value=>new Intl.NumberFormat("en-IN").format(Number(value)||0);
const escapeHtml=value=>String(value??"").replace(/[&<>"']/g,char=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[char]));
function date(value){const [year,month,day]=value.split("-").map(Number);return new Intl.DateTimeFormat("en-IN",{day:"numeric",month:"short",year:"numeric",timeZone:"Asia/Kolkata"}).format(new Date(Date.UTC(year,month-1,day,6)));}
function categoryName(slug){return String(slug||"uncategorized").split("-").map(part=>part?part[0].toUpperCase()+part.slice(1):"").join(" ");}
async function request(path){const response=await fetch(API+path,{headers:{Accept:"application/json",Authorization:"Bearer "+token}}),data=await response.json().catch(()=>({}));if(response.status===401){sessionStorage.removeItem(TK);sessionStorage.removeItem(EK);location.replace("login.html");throw Error("Your session has expired. Please sign in again.");}if(!response.ok||!data.success)throw Error(data.message||"Unable to load sales analytics.");return data;}
function setChange(element,value){element.classList.remove("positive","negative");if(value===null||value===undefined){element.textContent="No earlier sales to compare";return;}const formatted=Math.abs(value).toFixed(1)+"%";if(value>0){element.textContent="↑ "+formatted+" vs before";element.classList.add("positive");}else if(value<0){element.textContent="↓ "+formatted+" vs before";element.classList.add("negative");}else element.textContent="No change vs before";}
let salesTrendChartInstance = null;
function renderTrend(rows){
 const element=$("#salesTrendChart");
 if(!element)return;
 if(!window.ApexCharts){element.innerHTML='<div class="analytics-empty">Chart library could not be loaded.</div>';return;}
 if(!rows?.length||rows.every(row=>!Number(row.sales))){
  if(salesTrendChartInstance){salesTrendChartInstance.destroy();salesTrendChartInstance=null;}
  element.innerHTML='<div class="analytics-empty">No sales after refunds in this period.</div>';
  return;
 }
 const axisColor=document.documentElement.classList.contains("admin-dark-theme")?"#a0ada3":"#78817a";
 const gridColor=document.documentElement.classList.contains("admin-dark-theme")?"#3a4b3e":"#e9ece5";
 const categories=rows.map(row=>statePeriod==="lifetime"
  ?new Intl.DateTimeFormat("en-IN",{month:"short",year:"2-digit",timeZone:"Asia/Kolkata"}).format(new Date(row.date+"T06:00:00+05:30"))
  :date(row.date).replace(/, \\d{4}$/,""));
 const options={
  series:[{name:"Sales after refunds",data:rows.map(row=>Number(row.sales)||0)}],
  chart:{height:350,width:"100%",type:"area",toolbar:{show:false},zoom:{enabled:false},redrawOnParentResize:true,redrawOnWindowResize:true,animations:{enabled:true,easing:"easeinout",speed:650},foreColor:axisColor},
  responsive:[
   {breakpoint:1200,options:{chart:{height:300},legend:{position:"bottom",horizontalAlign:"center"}}},
   {breakpoint:768,options:{chart:{height:270},xaxis:{labels:{rotate:-45,rotateAlways:true}}}}
  ],
  dataLabels:{enabled:false},stroke:{curve:"smooth",width:2.5},colors:["#2563eb"],
  fill:{type:"gradient",gradient:{shadeIntensity:1,opacityFrom:.4,opacityTo:.08,stops:[0,90,100]}},
  markers:{size:0,hover:{size:6}},
  xaxis:{categories,tickAmount:Math.min(categories.length,12),labels:{style:{fontSize:"12px",colors:axisColor},hideOverlappingLabels:true},axisBorder:{show:false},axisTicks:{show:false},crosshairs:{show:true,stroke:{color:"#9aa7b5",width:1,dashArray:4}}},
  yaxis:{min:0,labels:{formatter:value=>money(value),style:{fontSize:"12px",colors:axisColor}}},
  grid:{borderColor:gridColor,strokeDashArray:3,padding:{left:8,right:12}},
  legend:{show:false},
  tooltip:{shared:true,intersect:false,x:{formatter:(value,{dataPointIndex})=>{const row=rows[dataPointIndex];return row?date(row.date)+" · "+number(row.orders)+" paid orders":"";}},y:{formatter:value=>"Sales after refunds: "+money(value)}},
  noData:{text:"No sales data available"}
 };
 if(salesTrendChartInstance)salesTrendChartInstance.updateOptions(options,true,true);
 else{element.innerHTML="";salesTrendChartInstance=new ApexCharts(element,options);salesTrendChartInstance.render();}
}

function renderCategories(categories){const element=$("#categorySales");if(!categories?.length){element.innerHTML='<div class="analytics-empty">No product sales in this period.</div>';return;}const max=Math.max(1,...categories.map(item=>item.revenue));element.innerHTML=categories.map(item=>'<div class="category-sales-item"><div class="category-sales-top"><strong>'+escapeHtml(categoryName(item.category))+'</strong><span>'+money(item.revenue)+'</span></div><div class="category-sales-track"><span style="width:'+Math.max(0,Math.min(100,item.revenue/max*100)).toFixed(1)+'%"></span></div><small>'+number(item.units)+' units · '+number(item.productCount)+' products</small></div>').join("");}
function renderProducts(target,products){const element=$(target);if(!products?.length){element.innerHTML='<div class="analytics-empty">No product sales in this period yet.</div>';return;}element.innerHTML='<table class="sales-product-table"><thead><tr><th>Product</th><th>Category</th><th>Units sold</th><th>Product sales</th></tr></thead><tbody>'+products.map(product=>'<tr><td><strong>'+escapeHtml(product.name)+'</strong><small>'+escapeHtml(product.sku||"")+'</small></td><td>'+escapeHtml(categoryName(product.category))+'</td><td>'+number(product.quantity)+'</td><td>'+money(product.revenue)+'</td></tr>').join("")+'</tbody></table>';}
function render(data){statePeriod=data.range.period;const summary=data.summary,comparison=data.comparison;$("#compareSales").textContent=money(comparison.netSales.current);$("#compareOrders").textContent=number(comparison.orders.current);$("#compareUnits").textContent=number(comparison.unitsSold.current);$("#compareAov").textContent=money(comparison.averageOrderValue.current);$("#reportingRange").textContent=data.range.period==="lifetime"?"All recorded order history":date(data.range.from)+" – "+date(data.range.to);$("#netSalesValue").textContent=money(summary.netSales);$("#productSalesValue").textContent=money(summary.productSales);$("#ordersValue").textContent=number(summary.orders);$("#unitsValue").textContent=number(summary.unitsSold);$("#aovValue").textContent=money(summary.averageOrderValue);if(data.range.period==="lifetime"){["#netSalesChange","#ordersChange","#unitsChange","#aovChange","#compareSalesChange","#compareOrdersChange","#compareUnitsChange","#compareAovChange"].forEach(id=>{$(id).textContent="Lifetime total";$(id).classList.remove("positive","negative");});}else{setChange($("#netSalesChange"),comparison.netSales.changePercent);setChange($("#ordersChange"),comparison.orders.changePercent);setChange($("#unitsChange"),comparison.unitsSold.changePercent);setChange($("#aovChange"),comparison.averageOrderValue.changePercent);$("#compareSales").textContent=money(comparison.netSales.current);$("#compareOrders").textContent=number(comparison.orders.current);$("#compareUnits").textContent=number(comparison.unitsSold.current);$("#compareAov").textContent=money(comparison.averageOrderValue.current);setChange($("#compareSalesChange"),comparison.netSales.changePercent);setChange($("#compareOrdersChange"),comparison.orders.changePercent);setChange($("#compareUnitsChange"),comparison.unitsSold.changePercent);setChange($("#compareAovChange"),comparison.averageOrderValue.changePercent);}$("#salesTrendHeading").textContent=data.range.period==="lifetime"?"Monthly sales":"Daily sales";renderTrend(data.trend);renderCategories(data.categories);renderProducts("#bestProducts",data.bestSellingProducts);renderProducts("#slowProducts",data.slowestSellingProducts);}
let loading=false;
async function load(){if(loading)return;loading=true;$("#analyticsAlert").hidden=true;try{const data=await request("/analytics/sales?period="+encodeURIComponent($("#periodSelect").value));render(data);}catch(error){$("#analyticsAlert").textContent=error.message;$("#analyticsAlert").hidden=false;$("#salesTrendChart").innerHTML='<div class="analytics-empty">Sales data could not be loaded.</div>';}finally{loading=false;}}
$("#periodSelect").addEventListener("change",load);
$("#logoutButton").addEventListener("click",()=>{sessionStorage.removeItem(TK);sessionStorage.removeItem(EK);location.replace("login.html");});
if($("#adminEmail"))$("#adminEmail").textContent=sessionStorage.getItem(EK)||"Administrator";
const sidebar=$("#adminSidebar"),backdrop=$("#sidebarBackdrop"),menu=$("#mobileMenuButton");function closeSidebar(){sidebar.classList.remove("open");backdrop.classList.remove("show");menu.setAttribute("aria-expanded","false");}menu.addEventListener("click",()=>{const open=sidebar.classList.toggle("open");backdrop.classList.toggle("show",open);menu.setAttribute("aria-expanded",String(open));});backdrop.addEventListener("click",closeSidebar);if(token)load();
