(() => {
"use strict";
const TOKEN_KEY="mizumiAdminToken",EMAIL_KEY="mizumiAdminEmail";
if(!sessionStorage.getItem(TOKEN_KEY)){window.location.replace("login.html");return;}
const $=s=>document.querySelector(s), today=new Date();
const pad=n=>String(n).padStart(2,"0"), key=d=>`${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;
const parse=k=>{const [y,m,d]=k.split("-").map(Number);return new Date(y,m-1,d)};
const addDays=(d,n)=>{const x=new Date(d);x.setDate(x.getDate()+n);return x};
const monthNames=["January","February","March","April","May","June","July","August","September","October","November","December"];
const types=["event","meeting","task","reminder","deadline"];
const state={date:new Date(),selected:key(today),view:"month",visible:new Set(types),events:[]};
const STORAGE="mizumiAdminCalendarEvents";
try{state.events=JSON.parse(localStorage.getItem(STORAGE)||"[]");if(!Array.isArray(state.events))state.events=[];}catch{state.events=[];}
const email=sessionStorage.getItem(EMAIL_KEY);if(email)$("#adminEmail").textContent=email;
const escape=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const fmtDate=k=>parse(k).toLocaleDateString("en-IN",{day:"numeric",month:"short",year:"numeric"});
const fmtTime=t=>{if(!t)return "All day";const [h,m]=t.split(":").map(Number);return `${h%12||12}:${pad(m)} ${h>=12?"PM":"AM"}`;};
const visibleEvents=date=>state.events.filter(e=>e.date===date&&state.visible.has(e.type)).sort((a,b)=>(a.time||"").localeCompare(b.time||""));
function persist(){localStorage.setItem(STORAGE,JSON.stringify(state.events));}
function toast(msg){const el=document.createElement("div");el.className="calendar-toast";el.textContent=msg;document.body.append(el);setTimeout(()=>el.remove(),2600);}
function renderMini(){const y=state.date.getFullYear(),m=state.date.getMonth(),first=new Date(y,m,1),start=new Date(y,m,1-first.getDay());$("#miniMonthLabel").textContent=`${monthNames[m]} ${y}`;$("#miniDays").innerHTML=Array.from({length:42},(_,i)=>{const d=addDays(start,i),k=key(d),cls=["mini-day",d.getMonth()!==m?"other-month":"",k===key(today)?"today":"",k===state.selected?"selected":"",state.events.some(e=>e.date===k)?"has-events":""].filter(Boolean).join(" ");return `<button class="${cls}" data-date="${k}">${d.getDate()}</button>`;}).join("");}
function renderCategories(){types.forEach(t=>$("#count-"+t).textContent=state.events.filter(e=>e.type===t).length);document.querySelectorAll(".calendar-categories input").forEach(i=>i.checked=state.visible.has(i.value));}
function renderUpcoming(){const list=state.events.filter(e=>e.date>=key(today)&&state.visible.has(e.type)).sort((a,b)=>(a.date+a.time).localeCompare(b.date+b.time)).slice(0,6);$("#upcomingList").innerHTML=list.length?list.map(e=>`<div class="upcoming-item" data-event="${escape(e.id)}"><div class="upcoming-time"><strong>${escape(fmtTime(e.time))}</strong><small>${escape(fmtDate(e.date))}</small></div><div class="upcoming-copy"><strong>${escape(e.title)}</strong><small>${escape(e.description||e.location||"")}</small></div><i class="upcoming-indicator event-${e.type}"></i></div>`).join(""):'<div class="upcoming-empty">No upcoming events scheduled.</div>';}
function monthTitle(){return `${monthNames[state.date.getMonth()]} ${state.date.getFullYear()}`;}
function renderMonth(){const y=state.date.getFullYear(),m=state.date.getMonth(),first=new Date(y,m,1),start=new Date(y,m,1-first.getDay());let days="";for(let i=0;i<42;i++){const d=addDays(start,i),k=key(d),events=visibleEvents(k);days+=`<div class="month-day ${d.getMonth()!==m?"other-month":""} ${k===key(today)?"today":""} ${k===state.selected?"selected":""}" data-day="${k}"><div class="month-day-number">${d.getDate()}</div>${events.slice(0,3).map(e=>`<button class="month-event event-${e.type}" data-event="${escape(e.id)}" title="${escape(e.title)} · ${escape(fmtTime(e.time))}">${escape(e.title)}</button>`).join("")}${events.length>3?`<div class="month-more" data-more="${k}">+${events.length-3} more</div>`:""}</div>`;}return `<div class="month-header">${["Sunday","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"].map(d=>`<span>${d}</span>`).join("")}</div><div class="month-grid">${days}</div>`;}
const hours=Array.from({length:17},(_,i)=>i+6);
function renderWeek(){const day=state.date.getDay(),start=addDays(state.date,-day),days=Array.from({length:7},(_,i)=>addDays(start,i));let html='<div class="week-view"><div class="week-header"><div>Time</div>'+days.map(d=>`<div class="${key(d)===key(today)?"today":""}">${d.toLocaleDateString("en-IN",{weekday:"short"})}<br>${d.getDate()}</div>`).join("")+'</div><div class="week-grid"><div>'+hours.map(h=>`<div class="week-time">${fmtTime(`${pad(h)}:00`)}</div>`).join("")+'</div>'+days.map(d=>`<div>${hours.map(h=>{const ev=visibleEvents(key(d)).filter(e=>Number((e.time||"00:00").slice(0,2))===h);return `<div class="week-cell" data-slot-date="${key(d)}" data-slot-time="${pad(h)}:00">${ev.map(e=>`<div class="week-event event-${e.type}" data-event="${escape(e.id)}">${escape(e.title)}<br>${escape(fmtTime(e.time))}</div>`).join("")}</div>`;}).join("")}</div>`).join("")+'</div></div>';return html;}
function renderDay(){const d=parse(state.selected),events=visibleEvents(state.selected);return `<div class="day-view"><div class="day-view-heading"><strong>${d.toLocaleDateString("en-IN",{weekday:"long",day:"numeric",month:"long",year:"numeric"})}</strong><span>${events.length} event${events.length===1?"":"s"}</span></div><div class="day-schedule"><div>${hours.map(h=>`<div class="day-time">${fmtTime(`${pad(h)}:00`)}</div>`).join("")}</div><div>${hours.map(h=>{const ev=events.filter(e=>Number((e.time||"00:00").slice(0,2))===h);return `<div class="day-slot" data-slot-date="${state.selected}" data-slot-time="${pad(h)}:00">${ev.map(e=>`<div class="day-event event-${e.type}" data-event="${escape(e.id)}"><strong>${escape(e.title)}</strong><small>${escape(fmtTime(e.time))} · ${escape(e.description||"")}</small></div>`).join("")}</div>`;}).join("")}</div></div></div>`;}
function render(){const title=$("#calendarTitle");if(state.view==="month")title.textContent=monthTitle();else if(state.view==="week"){const s=addDays(state.date,-state.date.getDay()),e=addDays(s,6);title.textContent=`${fmtDate(key(s))} – ${fmtDate(key(e))}`;}else title.textContent=fmtDate(state.selected);$("#calendarContent").innerHTML=state.view==="month"?renderMonth():state.view==="week"?renderWeek():renderDay();document.querySelectorAll(".calendar-view-switch button").forEach(b=>b.classList.toggle("active",b.dataset.view===state.view));renderMini();renderCategories();renderUpcoming();}
function movePeriod(n){if(state.view==="month")state.date=new Date(state.date.getFullYear(),state.date.getMonth()+n,1);else state.date=addDays(state.date,n*(state.view==="week"?7:1));if(state.view!=="month")state.selected=key(state.date);render();}
function openModal(date=state.selected){$("#eventForm").reset();$("#eventDate").value=date;$("#eventTime").value="09:00";$("#eventModal").classList.add("open");$("#eventModal").setAttribute("aria-hidden","false");$("#eventTitle").focus();}
function closeModal(){$("#eventModal").classList.remove("open");$("#eventModal").setAttribute("aria-hidden","true");}
function openEvent(id){const e=state.events.find(x=>String(x.id)===String(id));if(!e)return;const details=[e.title,fmtDate(e.date),fmtTime(e.time),e.type[0].toUpperCase()+e.type.slice(1),e.description,e.location].filter(Boolean).join("\n");if(confirm(details+"\n\nDelete this event?")){state.events=state.events.filter(x=>String(x.id)!==String(id));persist();render();toast("Event deleted.");}}
$("#prevPeriod").addEventListener("click",()=>movePeriod(-1));$("#nextPeriod").addEventListener("click",()=>movePeriod(1));$("#goToday").addEventListener("click",()=>{state.date=new Date();state.selected=key(today);render();});
$("#miniPrev").addEventListener("click",()=>{state.date=new Date(state.date.getFullYear(),state.date.getMonth()-1,1);render();});$("#miniNext").addEventListener("click",()=>{state.date=new Date(state.date.getFullYear(),state.date.getMonth()+1,1);render();});
$("#miniDays").addEventListener("click",e=>{const b=e.target.closest("[data-date]");if(!b)return;state.selected=b.dataset.date;state.date=parse(state.selected);render();});
document.querySelectorAll(".calendar-view-switch button").forEach(b=>b.addEventListener("click",()=>{state.view=b.dataset.view;render();}));
document.querySelectorAll(".calendar-categories input").forEach(i=>i.addEventListener("change",()=>{i.checked?state.visible.add(i.value):state.visible.delete(i.value);render();}));
$("#calendarContent").addEventListener("click",e=>{const event=e.target.closest("[data-event]");if(event){e.stopPropagation();openEvent(event.dataset.event);return;}const more=e.target.closest("[data-more]");if(more){state.selected=more.dataset.more;state.view="day";render();return;}const slot=e.target.closest("[data-slot-date]");if(slot){openModal(slot.dataset.slotDate);$("#eventTime").value=slot.dataset.slotTime;return;}const day=e.target.closest("[data-day]");if(day){state.selected=day.dataset.day;state.date=parse(state.selected);render();}});
$("#upcomingList").addEventListener("click",e=>{const item=e.target.closest("[data-event]");if(item)openEvent(item.dataset.event);});
["openAddEvent","sidebarAddEvent"].forEach(id=>$("#"+id).addEventListener("click",()=>openModal()));$("#closeEventModal").addEventListener("click",closeModal);$("#cancelEvent").addEventListener("click",closeModal);$("#eventModal").addEventListener("click",e=>{if(e.target.id==="eventModal")closeModal();});
$("#eventForm").addEventListener("submit",e=>{e.preventDefault();const data=Object.fromEntries(new FormData(e.currentTarget).entries());const event={...data,id:Date.now().toString(),createdAt:new Date().toISOString()};state.events.push(event);persist();state.selected=data.date;state.date=parse(data.date);state.view="month";closeModal();render();toast("Event saved to this browser.");});
$("#exportCalendar").addEventListener("click",()=>{
  const JsPDF=window.jspdf&&window.jspdf.jsPDF;
  if(!JsPDF){toast("PDF export could not load. Check your internet connection and try again.");return;}
  if(!state.events.length){toast("There are no events to export yet.");return;}
  const doc=new JsPDF({orientation:"portrait",unit:"mm",format:"a4"});
  const sorted=[...state.events].sort((a,b)=>(a.date+(a.time||"")).localeCompare(b.date+(b.time||"")));
  const rows=sorted.map(e=>[
    e.title||"Untitled",
    (e.type||"event").charAt(0).toUpperCase()+(e.type||"event").slice(1),
    fmtDate(e.date),
    fmtTime(e.time),
    e.location||"—",
    e.description||"—"
  ]);
  doc.setFont("helvetica","bold");doc.setFontSize(19);doc.setTextColor(23,61,53);
  doc.text("MIZUMI AQUATICS",14,18);
  doc.setFont("helvetica","normal");doc.setFontSize(15);doc.setTextColor(45,55,48);
  doc.text("Calendar Schedule",14,27);
  doc.setFontSize(9);doc.setTextColor(110,120,112);
  doc.text("Exported: "+new Date().toLocaleString("en-IN"),14,34);
  doc.text("Total entries: "+sorted.length,14,40);
  doc.autoTable({
    startY:46,
    head:[["Title","Category","Date","Time","Location","Description"]],
    body:rows,
    theme:"grid",
    margin:{left:14,right:14,bottom:16},
    styles:{font:"helvetica",fontSize:8,cellPadding:2.5,overflow:"linebreak",valign:"top",textColor:[45,55,48],lineColor:[225,230,225]},
    headStyles:{fillColor:[23,61,53],textColor:[255,255,255],fontStyle:"bold"},
    columnStyles:{0:{cellWidth:34},1:{cellWidth:22},2:{cellWidth:23},3:{cellWidth:17},4:{cellWidth:29},5:{cellWidth:"auto"}},
    didDrawPage:()=>{
      const pageCount=doc.internal.getNumberOfPages(),page=doc.internal.getCurrentPageInfo().pageNumber;
      doc.setFontSize(8);doc.setTextColor(130,138,132);
      doc.text("MIZUMI Aquatics · Calendar",14,287);
      doc.text("Page "+page+" of "+pageCount,196,287,{align:"right"});
    }
  });
  doc.save("mizumi-calendar.pdf");
  toast("Calendar PDF downloaded.");
});
$("#logoutButton").addEventListener("click",()=>{sessionStorage.removeItem(TOKEN_KEY);sessionStorage.removeItem(EMAIL_KEY);window.location.replace("login.html");});
const sidebar=$("#adminSidebar"),backdrop=$("#sidebarBackdrop"),menu=$("#mobileMenuButton");function closeSidebar(){sidebar.classList.remove("open");backdrop.classList.remove("show");menu.setAttribute("aria-expanded","false");}
menu.addEventListener("click",()=>{const open=sidebar.classList.toggle("open");backdrop.classList.toggle("show",open);menu.setAttribute("aria-expanded",String(open));});backdrop.addEventListener("click",closeSidebar);
render();
})();