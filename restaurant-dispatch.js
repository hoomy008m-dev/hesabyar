/* ارسال بیرون‌بر: تخصیص پیک به سفارش ارسالی، وضعیت تحویل و گزارش پیک‌ها.
 * ماژول خالص؛ هر سفارش در هر لحظه حداکثر یک ارسال فعال (assigned/out_for_delivery) دارد.
 * جریان: assigned → out_for_delivery → delivered | failed(با دلیل)؛ assigned → cancelled. */
(function(root){
'use strict';
const FLOW={assigned:['out_for_delivery','cancelled'],out_for_delivery:['delivered','failed'],delivered:[],failed:[],cancelled:[]};
const ACTIVE=['assigned','out_for_delivery'];
const DATE=/^\d{4}-\d{2}-\d{2}$/;
const validDate=d=>DATE.test(d)&&new Date(d+'T00:00:00Z').toISOString().slice(0,10)===d;
let c=0;const makeId=()=>'dp-'+Date.now().toString(36)+(c++).toString(36)+Math.random().toString(36).slice(2,5);
const clean=(v,max)=>String(v??'').replace(/\s+/g,' ').trim().slice(0,max);
const iso=now=>{const d=new Date(now);if(!Number.isFinite(d.getTime()))throw Error('زمان معتبر نیست.');return d.toISOString()};
function assign(dispatches,order,d,now){
  const list=Array.isArray(dispatches)?dispatches:[];
  if(!order)throw Error('سفارش پیدا نشد.');
  if(order.serviceType!=='delivery')throw Error('فقط سفارش ارسالی پیک می‌گیرد.');
  if(['cancelled','merged'].includes(order.status))throw Error('سفارش لغو یا ادغام‌شده پیک نمی‌گیرد.');
  const courier=clean(d&&d.courier,80);
  if(courier.length<2)throw Error('نام پیک معتبر نیست.');
  if(list.some(x=>x.orderId===order.id&&ACTIVE.includes(x.status)))throw Error('برای این سفارش ارسال فعال وجود دارد.');
  const at=iso(now);
  const row={id:makeId(),orderId:order.id,orderNumber:order.number,courier,courierId:d.courierId||null,address:clean(order.delivery&&order.delivery.address,300),phone:clean(order.delivery&&order.delivery.phone,20),status:'assigned',assignedAt:at,date:at.slice(0,10),events:[{status:'assigned',at}]};
  return {dispatches:[...list,row],dispatch:row};
}
function advance(dispatches,id,status,now,reason){
  const cur=dispatches.find(x=>x.id===id);
  if(!cur)throw Error('ارسال پیدا نشد.');
  if(!FLOW[cur.status]||!FLOW[cur.status].includes(status))throw Error('انتقال از «'+cur.status+'» به «'+status+'» مجاز نیست.');
  const why=clean(reason,200);
  if(status==='failed'&&why.length<3)throw Error('برای ارسال ناموفق دلیل لازم است.');
  const at=iso(now),next={...cur,status,events:[...cur.events,{status,at,...(why?{reason:why}:{})}]};
  if(status==='out_for_delivery')next.outAt=at;
  if(status==='delivered')next.deliveredAt=at;
  if(status==='failed')next.failedReason=why;
  return {dispatches:dispatches.map(x=>x.id===id?next:x),dispatch:next};
}
function courierReport(dispatches,from,to){
  if(!validDate(from)||!validDate(to)||from>to)throw Error('بازه‌ی گزارش معتبر نیست.');
  const by=new Map();
  for(const d of dispatches||[]){
    if(d.date<from||d.date>to)continue;
    const r=by.get(d.courier)||{courier:d.courier,total:0,delivered:0,failed:0,cancelled:0,active:0,minutes:[]};
    r.total++;
    if(d.status==='delivered'){r.delivered++;r.minutes.push((Date.parse(d.deliveredAt)-Date.parse(d.assignedAt))/60000)}
    else if(d.status==='failed')r.failed++;else if(d.status==='cancelled')r.cancelled++;else r.active++;
    by.set(d.courier,r);
  }
  return [...by.values()].map(r=>{const m=r.minutes;return {courier:r.courier,total:r.total,delivered:r.delivered,failed:r.failed,cancelled:r.cancelled,active:r.active,avgMinutes:m.length?Math.round(m.reduce((a,b)=>a+b,0)/m.length*10)/10:null,successPct:r.delivered+r.failed?Math.round(r.delivered/(r.delivered+r.failed)*1000)/10:null}}).sort((a,b)=>b.delivered-a.delivered||a.courier.localeCompare(b.courier));
}
const api={FLOW,ACTIVE_STATUSES:ACTIVE,assign,advance,courierReport};
root.HesabyarRestaurantDispatch=api;
if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
