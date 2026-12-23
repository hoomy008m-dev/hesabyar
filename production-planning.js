/* تولید پیشرفته: برنامه‌ریزی ظرفیت، بازرسی کیفیت، ضایعات و بازده. ماژول خالص و مستقل.
 * تاریخ‌ها ISO میلادی؛ روز هفته 0=یکشنبه … 6=شنبه. زمان به دقیقه (عدد صحیح) برای جلوگیری از خطای اعشار. */
(function(root){
'use strict';
const DATE=/^\d{4}-\d{2}-\d{2}$/;
const validDate=d=>DATE.test(d)&&new Date(d+'T00:00:00Z').toISOString().slice(0,10)===d;
const addDay=d=>new Date(Date.parse(d+'T00:00:00Z')+86400000).toISOString().slice(0,10);
const wd=d=>new Date(d+'T00:00:00Z').getUTCDay();
const posInt=(v,msg)=>{if(!Number.isInteger(v)||v<=0)throw Error(msg);return v};

// مراکز کار: {id, minutesPerDay, workdays:[…]}؛ سفارش‌ها: {id, centerId, minutes, dueDate}.
// زمان‌بندی «زودترین سررسید اول»؛ هر سفارش می‌تواند در چند روز تقسیم شود.
function planCapacity(centers,orders,startDate,horizonDays=366){
  if(!validDate(startDate))throw Error('تاریخ شروع معتبر نیست.');
  posInt(horizonDays,'افق برنامه‌ریزی معتبر نیست.');
  const byId=new Map();
  for(const c of centers||[]){
    posInt(c.minutesPerDay,'ظرفیت روزانه‌ی مرکز '+c.id+' معتبر نیست.');
    if(!Array.isArray(c.workdays)||!c.workdays.length||c.workdays.some(x=>!Number.isInteger(x)||x<0||x>6))throw Error('روزهای کاری مرکز '+c.id+' معتبر نیست.');
    byId.set(c.id,c);
  }
  const used=new Map(),plan=[],unscheduled=[];
  const sorted=[...(orders||[])].map(o=>{
    if(!byId.has(o.centerId))throw Error('مرکز کار سفارش '+o.id+' پیدا نشد.');
    posInt(o.minutes,'زمان سفارش '+o.id+' معتبر نیست.');
    if(!validDate(o.dueDate))throw Error('سررسید سفارش '+o.id+' معتبر نیست.');
    return o;
  }).sort((a,b)=>a.dueDate.localeCompare(b.dueDate)||String(a.id).localeCompare(String(b.id)));
  for(const o of sorted){
    const c=byId.get(o.centerId);let left=o.minutes,day=startDate,slices=[],steps=0;
    while(left>0&&steps<horizonDays){
      if(c.workdays.includes(wd(day))){
        const key=c.id+'|'+day,free=c.minutesPerDay-(used.get(key)||0);
        if(free>0){const take=Math.min(free,left);used.set(key,(used.get(key)||0)+take);slices.push({date:day,minutes:take});left-=take}
      }
      day=addDay(day);steps++;
    }
    if(left>0){unscheduled.push({orderId:o.id,remainingMinutes:left});continue}
    const finish=slices[slices.length-1].date;
    plan.push({orderId:o.id,centerId:o.centerId,start:slices[0].date,finish,slices,dueDate:o.dueDate,late:finish>o.dueDate,lateDays:finish>o.dueDate?Math.round((Date.parse(finish)-Date.parse(o.dueDate))/86400000):0});
  }
  const utilization={};
  for(const [key,m] of used){const id=key.slice(0,key.indexOf('|'));utilization[id]=(utilization[id]||0)+m}
  return {plan,unscheduled,lateCount:plan.filter(p=>p.late).length,minutesByCenter:utilization};
}

// بازرسی کیفیت نمونه‌ای: عیوب بیش از سقف درصد = رد دسته.
function recordInspection(inspections,d){
  const list=Array.isArray(inspections)?inspections:[];
  if(!d?.batchId)throw Error('دسته‌ی تولید مشخص نیست.');
  posInt(d.sampleSize,'اندازه‌ی نمونه معتبر نیست.');
  if(!Number.isInteger(d.defects)||d.defects<0||d.defects>d.sampleSize)throw Error('تعداد عیوب باید بین صفر و اندازه‌ی نمونه باشد.');
  const limit=d.maxDefectPct===undefined?2:d.maxDefectPct;
  if(!Number.isFinite(limit)||limit<0||limit>100)throw Error('سقف عیب معتبر نیست.');
  if(list.some(x=>x.batchId===d.batchId))throw Error('برای این دسته قبلاً بازرسی ثبت شده است.');
  const defectPct=Math.round(d.defects/d.sampleSize*10000)/100;
  const row={batchId:d.batchId,sampleSize:d.sampleSize,defects:d.defects,defectPct,maxDefectPct:limit,result:defectPct>limit?'rejected':'accepted',inspector:String(d.inspector||'').slice(0,80)};
  return {inspections:[...list,row],inspection:row};
}

// بازده: تولید خوب / برنامه؛ ضایعه: ضایعات / (خوب + ضایعات). دسته‌ی ردشده بازده خوب ندارد.
function yieldReport(batches,inspections,tolerancePct=5){
  if(!Number.isFinite(tolerancePct)||tolerancePct<0||tolerancePct>100)throw Error('تلورانس معتبر نیست.');
  const rejected=new Set((inspections||[]).filter(i=>i.result==='rejected').map(i=>i.batchId));
  const rows=(batches||[]).map(b=>{
    posInt(b.plannedQty,'مقدار برنامه‌ی دسته '+b.id+' معتبر نیست.');
    for(const k of ['producedQty','scrapQty'])if(!Number.isFinite(b[k])||b[k]<0)throw Error('مقدار '+k+' دسته '+b.id+' معتبر نیست.');
    const good=rejected.has(b.id)?0:b.producedQty,gross=b.producedQty+b.scrapQty;
    const yieldPct=Math.round(good/b.plannedQty*1000)/10,scrapPct=gross?Math.round(b.scrapQty/gross*1000)/10:0;
    return {batchId:b.id,plannedQty:b.plannedQty,goodQty:good,scrapQty:b.scrapQty,yieldPct,scrapPct,rejected:rejected.has(b.id),belowTolerance:yieldPct<100-tolerancePct};
  });
  const planned=rows.reduce((n,r)=>n+r.plannedQty,0),good=rows.reduce((n,r)=>n+r.goodQty,0),scrap=rows.reduce((n,r)=>n+r.scrapQty,0);
  return {rows,totals:{plannedQty:planned,goodQty:good,scrapQty:scrap,yieldPct:planned?Math.round(good/planned*1000)/10:null}};
}
const api={planCapacity,recordInspection,yieldReport};
root.HesabyarProductionPlanning=api;
if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
