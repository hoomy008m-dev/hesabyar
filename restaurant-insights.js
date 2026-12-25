/* تحلیل منو و تقاضای رستوران: مهندسی منو، الگوی تقاضای روز×ساعت و پیش‌بینی ساده، سبد هم‌خرید.
 * ماژول خالص و فقط‌خواندنی؛ هیچ داده‌ای را تغییر یا ذخیره نمی‌کند. ورودی: سفارش‌های تسویه‌شده‌ی بسته‌ی رستوران
 * (order.settlement با businessDate ISO، settledAt و lines). مبالغ تومان صحیح. */
(function(root){
'use strict';
const DATE=/^\d{4}-\d{2}-\d{2}$/;
const validDate=d=>DATE.test(d)&&new Date(d+'T00:00:00Z').toISOString().slice(0,10)===d;
const isInt=v=>Number.isSafeInteger(v);
const weekdayOf=d=>new Date(d+'T00:00:00Z').getUTCDay();
const hourOf=iso=>{const d=new Date(iso);return Number.isFinite(d.getTime())?d.getHours():0};
const inRange=(o,from,to)=>o&&o.status==='settled'&&o.settlement&&DATE.test(String(o.settlement.businessDate))&&(!from||o.settlement.businessDate>=from)&&(!to||o.settlement.businessDate<=to);
function checkRange(from,to){
  if(from&&!validDate(from))throw Error('تاریخ شروع معتبر نیست.');
  if(to&&!validDate(to))throw Error('تاریخ پایان معتبر نیست.');
  if(from&&to&&from>to)throw Error('بازه‌ی گزارش معتبر نیست.');
}
const r2=n=>Math.round(n*100)/100;

/* مهندسی منو (کاساوانا–اسمیت). rows: [{goodsId,name,quantity,net,unitCost}]؛ unitCost برآورد بهای هر واحد (صحیح ≥ ۰).
 * محبوب: سهم تعداد ≥ ۷۰٪ میانگین سهم؛ حاشیه‌ی بالا: حاشیه‌ی هر واحد ≥ میانگین وزنی حاشیه‌ها. */
function menuEngineering(rows){
  const list=(Array.isArray(rows)?rows:[]).filter(r=>r&&Number(r.quantity)>0);
  for(const r of list){
    if(!r.goodsId)throw Error('شناسه‌ی قلم منو لازم است.');
    if(!isInt(r.net)||r.net<0)throw Error('فروش خالص قلم معتبر نیست.');
    if(!isInt(r.unitCost)||r.unitCost<0)throw Error('بهای واحد قلم معتبر نیست: '+(r.name||r.goodsId));
  }
  if(!list.length)return {items:[],avgMargin:0,popularityThreshold:0};
  const totalQty=list.reduce((n,r)=>n+Number(r.quantity),0);
  const popularityThreshold=r2(100/list.length*0.7);
  const totalMargin=list.reduce((n,r)=>n+(r.net-r.unitCost*Number(r.quantity)),0);
  const avgMargin=Math.round(totalMargin/totalQty);
  const items=list.map(r=>{
    const q=Number(r.quantity),unitPrice=Math.round(r.net/q),unitMargin=Math.round(r.net/q-r.unitCost),share=r2(q/totalQty*100);
    const popular=share>=popularityThreshold,highMargin=unitMargin>=avgMargin;
    const cls=popular&&highMargin?'star':popular?'plowhorse':highMargin?'puzzle':'dog';
    return {goodsId:r.goodsId,name:r.name||'',quantity:q,net:r.net,unitPrice,unitCost:r.unitCost,unitMargin,marginPct:r.net>0?r2((r.net-r.unitCost*q)/r.net*100):0,sharePct:share,class:cls};
  }).sort((a,b)=>b.net-a.net||String(a.name).localeCompare(String(b.name)));
  return {items,avgMargin,popularityThreshold};
}
const ADVICE={star:'نگه‌دار و برجسته کن',plowhorse:'قیمت یا بهای مواد را بازبینی کن',puzzle:'بیشتر معرفی و پیشنهاد بده',dog:'حذف یا بازطراحی را بررسی کن'};

/* الگوی تقاضا: میانگین تعداد سفارش و فروش به‌ازای هر (روز هفته، ساعت) روی روزهای مشاهده‌شده‌ی همان روز هفته. */
function demandProfile(orders,range={}){
  const from=range.from||'',to=range.to||'';checkRange(from,to);
  const hf=typeof range.hourOf==='function'?range.hourOf:hourOf;
  const cells=new Map(),daysSeen=new Map();
  for(const o of orders||[]){
    if(!inRange(o,from,to))continue;
    const date=o.settlement.businessDate,wd=weekdayOf(date),h=hf(o.settlement.settledAt||o.settledAt);
    if(!daysSeen.has(wd))daysSeen.set(wd,new Set());daysSeen.get(wd).add(date);
    const key=wd+':'+h,c=cells.get(key)||{weekday:wd,hour:h,orders:0,total:0};
    c.orders++;c.total+=Number(o.settlement.total||0);cells.set(key,c);
  }
  const rows=[...cells.values()].map(c=>{const n=daysSeen.get(c.weekday).size;return {...c,days:n,avgOrders:r2(c.orders/n),avgTotal:Math.round(c.total/n)}}).sort((a,b)=>a.weekday-b.weekday||a.hour-b.hour);
  return {rows,observedDays:[...daysSeen.values()].reduce((n,s)=>n+s.size,0)};
}
function forecast(profile,date){
  if(!validDate(date))throw Error('تاریخ پیش‌بینی معتبر نیست.');
  const wd=weekdayOf(date),hours=profile.rows.filter(r=>r.weekday===wd).map(r=>({hour:r.hour,expectedOrders:r.avgOrders,expectedSales:r.avgTotal,basedOnDays:r.days}));
  const peak=hours.slice().sort((a,b)=>b.expectedSales-a.expectedSales||a.hour-b.hour)[0]||null;
  return {date,weekday:wd,hours,expectedOrders:r2(hours.reduce((n,h)=>n+h.expectedOrders,0)),expectedSales:hours.reduce((n,h)=>n+h.expectedSales,0),peakHour:peak?peak.hour:null,confidence:hours.length?Math.min(...hours.map(h=>h.basedOnDays))>=4?'medium':'low':'none'};
}

/* سبد هم‌خرید: جفت‌قلم‌هایی که در یک سفارش با هم آمده‌اند (بدون ردیف‌های ابطال‌شده). */
function basketPairs(orders,opts={}){
  const from=opts.from||'',to=opts.to||'',top=opts.top===undefined?10:opts.top,minSupport=opts.minSupport===undefined?2:opts.minSupport;
  checkRange(from,to);
  if(!Number.isInteger(top)||top<1||top>200)throw Error('تعداد نتایج معتبر نیست.');
  if(!Number.isInteger(minSupport)||minSupport<1)throw Error('حداقل تکرار معتبر نیست.');
  const names=new Map(),single=new Map(),pairs=new Map();let n=0;
  for(const o of orders||[]){
    if(!inRange(o,from,to))continue;
    const ids=[...new Set((o.settlement.lines||[]).filter(l=>l.state!=='void'&&l.goodsId).map(l=>{names.set(l.goodsId,l.name||'');return l.goodsId}))].sort();
    if(!ids.length)continue;n++;
    ids.forEach(id=>single.set(id,(single.get(id)||0)+1));
    for(let i=0;i<ids.length;i++)for(let j=i+1;j<ids.length;j++){const k=ids[i]+'|'+ids[j];pairs.set(k,(pairs.get(k)||0)+1)}
  }
  const rows=[...pairs.entries()].filter(([,c])=>c>=minSupport).map(([k,c])=>{const [a,b]=k.split('|');return {a,b,aName:names.get(a),bName:names.get(b),orders:c,supportPct:r2(c/n*100),liftPct:r2(c*n/(single.get(a)*single.get(b))*100)}}).sort((x,y)=>y.orders-x.orders||String(x.aName).localeCompare(String(y.aName))).slice(0,top);
  return {orderCount:n,pairs:rows};
}
const api={menuEngineering,ADVICE,demandProfile,forecast,basketPairs};
root.HesabyarRestaurantInsights=api;
if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
