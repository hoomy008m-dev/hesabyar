/* ایستگاه‌های آماده‌سازی آشپزخانه: نگاشت دسته‌های منو به ایستگاه (گریل، سرد، نوشیدنی، ...) و تابلوی هر ایستگاه.
 * ماژول خالص؛ تیکت‌ها و سفارش‌ها را تغییر نمی‌دهد. ایستگاه هر تیکت از روی دسته‌ی قلم منو مشتق می‌شود.
 * دسته‌ی بدون ایستگاه به ایستگاه پیش‌فرض (id: "default") می‌رود. */
(function(root){
'use strict';
const DEFAULT={id:'default',name:'عمومی (بدون ایستگاه)',categories:[]};
const ACTIVE=['queued','preparing'];
let c=0;const makeId=()=>'st-'+Date.now().toString(36)+(c++).toString(36)+Math.random().toString(36).slice(2,5);
const clean=(v,max)=>String(v??'').replace(/\s+/g,' ').trim().slice(0,max);
function addStation(stations,d){
  const list=Array.isArray(stations)?stations:[],name=clean(d&&d.name,60);
  if(name.length<2)throw Error('نام ایستگاه معتبر نیست.');
  if(list.some(s=>s.name===name))throw Error('ایستگاه تکراری است.');
  const categories=[...new Set((d.categories||[]).map(x=>clean(x,60)).filter(Boolean))];
  if(!categories.length)throw Error('حداقل یک دسته‌ی منو برای ایستگاه لازم است.');
  for(const cat of categories){const owner=list.find(s=>s.categories.includes(cat));if(owner)throw Error('دسته‌ی «'+cat+'» قبلاً به ایستگاه «'+owner.name+'» داده شده است.')}
  const row={id:makeId(),name,categories};
  return {stations:[...list,row],station:row};
}
function removeStation(stations,id){
  if(!stations.some(s=>s.id===id))throw Error('ایستگاه پیدا نشد.');
  return stations.filter(s=>s.id!==id);
}
function stationOf(stations,category){
  const cat=clean(category,60);
  return (stations||[]).find(s=>s.categories.includes(cat))||DEFAULT;
}
/* menu: [{goodsId,category}]؛ tickets: تیکت‌های آشپزخانه؛ now: میلی‌ثانیه. */
function board(tickets,menu,stations,stationId,now){
  const cat=new Map((menu||[]).map(m=>[m.goodsId,m.category||'']));
  if(stationId!==DEFAULT.id&&!(stations||[]).some(s=>s.id===stationId))throw Error('ایستگاه پیدا نشد.');
  const t=Number.isFinite(now)?now:Date.now();
  const rows=(tickets||[]).filter(x=>ACTIVE.includes(x.status)&&stationOf(stations,cat.get(x.goodsId)).id===stationId).map(x=>{
    const created=Date.parse(x.createdAt||x.sentAt||'');
    return {ticketId:x.id,orderNumber:x.orderNumber,tableName:x.tableName||null,itemName:x.itemName,quantity:x.quantity,note:x.note||'',modifiers:x.modifiers||[],status:x.status,round:x.round||1,waitingMinutes:Number.isFinite(created)?Math.max(0,Math.floor((t-created)/60000)):null};
  }).sort((a,b)=>(b.waitingMinutes??-1)-(a.waitingMinutes??-1)||String(a.orderNumber).localeCompare(String(b.orderNumber)));
  return {stationId,queued:rows.filter(r=>r.status==='queued').length,preparing:rows.filter(r=>r.status==='preparing').length,rows};
}
function loadSummary(tickets,menu,stations,now){
  return [...(stations||[]),DEFAULT].map(s=>{const b=board(tickets,menu,stations,s.id,now);return {stationId:s.id,name:s.name,queued:b.queued,preparing:b.preparing,oldestMinutes:b.rows.length?Math.max(...b.rows.map(r=>r.waitingMinutes??0)):0}});
}
const api={DEFAULT_STATION:DEFAULT,addStation,removeStation,stationOf,board,loadSummary};
root.HesabyarRestaurantStations=api;
if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
