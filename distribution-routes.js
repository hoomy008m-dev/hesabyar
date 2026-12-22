/* بسته بازرگانی و پخش: مسیر توزیع و ویزیت. مسیرهای هفتگی ویزیتور، ثبت ویزیت و گزارش پوشش.
 * ماژول خالص و مستقل. تاریخ‌ها ISO میلادی؛ روز هفته 0=یکشنبه … 6=شنبه (استاندارد JS). */
(function(root){
'use strict';
const DATE=/^\d{4}-\d{2}-\d{2}$/;
const validDate=d=>DATE.test(d)&&new Date(d+'T00:00:00Z').toISOString().slice(0,10)===d;
const weekday=d=>new Date(d+'T00:00:00Z').getUTCDay();
const OUTCOMES=['order','no_order','closed','absent'];
let c=0;const makeId=p=>p+Date.now().toString(36)+(c++).toString(36)+Math.random().toString(36).slice(2,5);

function createRoute(routes,d){
  const list=Array.isArray(routes)?routes:[],name=String(d?.name||'').trim();
  if(name.length<2||name.length>80)throw Error('نام مسیر معتبر نیست.');
  if(!d.salespersonId)throw Error('ویزیتور مشخص نیست.');
  if(!Array.isArray(d.weekdays)||!d.weekdays.length||d.weekdays.some(x=>!Number.isInteger(x)||x<0||x>6)||new Set(d.weekdays).size!==d.weekdays.length)throw Error('روزهای هفته معتبر نیستند.');
  if(!Array.isArray(d.stops)||!d.stops.length||d.stops.length>200)throw Error('مسیر باید ۱ تا ۲۰۰ ایستگاه داشته باشد.');
  if(new Set(d.stops).size!==d.stops.length)throw Error('مشتری تکراری در مسیر وجود دارد.');
  // یک مشتری در یک روز فقط در یک مسیر فعال ویزیتور
  for(const r of list)if(r.active&&r.salespersonId===d.salespersonId&&r.weekdays.some(w=>d.weekdays.includes(w))&&r.stops.some(s=>d.stops.includes(s)))throw Error('بخشی از این ایستگاه‌ها در همان روز در مسیر «'+r.name+'» هست.');
  const row={id:makeId('rt-'),name,salespersonId:d.salespersonId,weekdays:[...d.weekdays].sort(),stops:[...d.stops],active:true};
  return {routes:[...list,row],route:row};
}
// برنامه‌ی یک روز: ایستگاه‌های مسیرهای فعال آن روز هفته (و ویزیتور اختیاری).
function plannedVisits(routes,date,salespersonId){
  if(!validDate(date))throw Error('تاریخ معتبر نیست.');
  const wd=weekday(date),out=[];
  for(const r of routes.filter(x=>x.active&&x.weekdays.includes(wd)&&(!salespersonId||x.salespersonId===salespersonId)))for(const partyId of r.stops)out.push({routeId:r.id,salespersonId:r.salespersonId,partyId,date});
  return out;
}
function logVisit(visits,routes,d){
  const list=Array.isArray(visits)?visits:[];
  if(!validDate(d?.date))throw Error('تاریخ ویزیت معتبر نیست.');
  if(!OUTCOMES.includes(d.outcome))throw Error('نتیجه‌ی ویزیت معتبر نیست.');
  if(!d.partyId||!d.salespersonId)throw Error('مشتری یا ویزیتور مشخص نیست.');
  if(list.some(v=>v.date===d.date&&v.partyId===d.partyId&&v.salespersonId===d.salespersonId))throw Error('این ویزیت قبلاً ثبت شده است.');
  if(d.outcome==='order'&&!d.invoiceId)throw Error('ویزیت منجر به سفارش باید به فاکتور وصل باشد.');
  if(d.outcome!=='order'&&d.invoiceId)throw Error('فقط ویزیت منجر به سفارش فاکتور دارد.');
  const planned=plannedVisits(routes,d.date,d.salespersonId).some(p=>p.partyId===d.partyId);
  const row={id:makeId('vs-'),date:d.date,salespersonId:d.salespersonId,partyId:d.partyId,outcome:d.outcome,invoiceId:d.invoiceId||null,planned,note:String(d.note||'').slice(0,200)};
  return {visits:[...list,row],visit:row};
}
function coverageReport(visits,routes,from,to,salespersonId){
  if(!validDate(from)||!validDate(to)||from>to)throw Error('بازه‌ی گزارش معتبر نیست.');
  if((Date.parse(to)-Date.parse(from))/86400000>366)throw Error('بازه‌ی گزارش بیش از یک سال است.');
  let planned=0,plannedDone=0;const doneKey=new Set(visits.filter(v=>(!salespersonId||v.salespersonId===salespersonId)).map(v=>v.date+'|'+v.salespersonId+'|'+v.partyId));
  for(let t=Date.parse(from);t<=Date.parse(to);t+=86400000){
    const date=new Date(t).toISOString().slice(0,10);
    for(const p of plannedVisits(routes,date,salespersonId)){planned++;if(doneKey.has(date+'|'+p.salespersonId+'|'+p.partyId))plannedDone++}
  }
  const inRange=visits.filter(v=>v.date>=from&&v.date<=to&&(!salespersonId||v.salespersonId===salespersonId));
  const orders=inRange.filter(v=>v.outcome==='order').length;
  return {planned,plannedDone,missed:planned-plannedDone,coveragePct:planned?Math.round(plannedDone/planned*1000)/10:null,totalVisits:inRange.length,unplannedVisits:inRange.filter(v=>!v.planned).length,orders,conversionPct:inRange.length?Math.round(orders/inRange.length*1000)/10:null};
}
const api={OUTCOMES,createRoute,plannedVisits,logVisit,coverageReport};
root.HesabyarDistributionRoutes=api;
if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
