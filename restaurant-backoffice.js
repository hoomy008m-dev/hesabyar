/* بسته کافه و رستوران حساب‌یار — فاز پنجم (بک‌آفیس): منطق خالص دامنه، بدون storage و بدون دفتر کل یا انبار موازی.
 * منوی ست (کمبو) با تخصیص قیمت به نسبت قیمت مستقل اقلام (IFRS 15)، برنامه زمانی موجود بودن منو، بهای رسپی تودرتو
 * (آیتم‌های آماده‌سازی)، تاریخچه قیمت خرید، انبارگردانی و مغایرت مصرف تئوری/واقعی، کارت هدیه و شکست (breakage)،
 * بیعانه رزرو، تقسیم صندوق انعام، SLA آشپزخانه، داشبورد فروش، چک‌لیست پایان روز، سفارش QR مهمان (کد آفلاین)
 * و خروجی آماده‌سازی سامانه مودیان (بدون ارسال). همه مبالغ عدد صحیح تومان و تخصیص‌ها با HesabyarMoney است. */
(function(root){
'use strict';
const Money=root.HesabyarMoney||(typeof require==='function'?require('./domain/money.js'):null);
if(!Money)throw Error('HesabyarMoney پیش از ماژول بک‌آفیس رستوران بارگذاری نشده است.');
const clean=(v,n)=>String(v??'').trim().slice(0,n);
const digits=s=>String(s??'').replace(/[۰-۹]/g,d=>'۰۱۲۳۴۵۶۷۸۹'.indexOf(d)).replace(/[٠-٩]/g,d=>'٠١٢٣٤٥٦٧٨٩'.indexOf(d));
const round3=n=>Math.round(Number(n)*1000)/1000;
const isMoney=v=>Number.isSafeInteger(v)&&v>=0;
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function toMoney(v,label){const n=typeof v==='number'?v:Number(digits(v===undefined||v===null||v===''?'0':v).replace(/[٬،,\s]/g,''));if(!isMoney(n))throw Error((label||'مبلغ')+' باید عدد صحیح نامنفی باشد.');return n}
function toQty(v,label){const n=Number(digits(v));if(!Number.isFinite(n)||n<0||n>1e9||Math.abs(round3(n)-n)>1e-9)throw Error((label||'مقدار')+' باید عدد نامنفی با حداکثر سه رقم اعشار باشد.');return round3(n)}
function hhmm(v,label){const s=digits(v).trim();if(!/^\d{2}:\d{2}$/.test(s))throw Error((label||'ساعت')+' باید به شکل HH:MM باشد.');const h=Number(s.slice(0,2)),m=Number(s.slice(3));if(h>23||m>59)throw Error((label||'ساعت')+' معتبر نیست.');return s}
const minutesOf=s=>Number(s.slice(0,2))*60+Number(s.slice(3));

/* ---------- منوی ست (کمبو) ---------- */
/** ست: نام، قیمت ست و اجزا (اقلام منو و مقدار). قیمت ست نباید از جمع قیمت مستقل اجزا بیشتر باشد (تخفیف منفی نداریم). */
function normalizeCombo(d,priceOf){
 const name=clean(d&&d.name,80);if(name.length<2)throw Error('نام منوی ست معتبر نیست.');
 const price=toMoney(d.price,'قیمت ست');if(!price)throw Error('قیمت ست باید بیشتر از صفر باشد.');
 const comps=(Array.isArray(d.components)?d.components:[]).filter(c=>c&&c.goodsId).map(c=>({goodsId:String(c.goodsId),quantity:toQty(c.quantity||1,'مقدار جزء ست')}));
 if(comps.length<2)throw Error('منوی ست باید حداقل دو جزء داشته باشد.');
 if(comps.some(c=>!(c.quantity>0)))throw Error('مقدار هر جزء ست باید بیشتر از صفر باشد.');
 if(new Set(comps.map(c=>c.goodsId)).size!==comps.length)throw Error('هر قلم فقط یک‌بار در ست می‌آید؛ مقدار آن را بیشتر کن.');
 const standalone=comps.map(c=>{const p=priceOf(c.goodsId);if(!isMoney(p))throw Error('قیمت یکی از اجزای ست پیدا نشد.');return Math.round(p*c.quantity)});
 const sum=Money.sum(standalone);if(price>sum)throw Error('قیمت ست ('+price+') از جمع قیمت مستقل اجزا ('+sum+') بیشتر است.');
 return {name,price,category:clean(d.category,60)||'منوی ست',active:d.active!==false,components:comps,standaloneTotal:sum};
}
/**
 * ردیف‌های سفارش یک ست: هر جزء با قیمت مستقل خود و «تخفیف ست» = قیمت مستقل − سهم تخصیص‌یافته. سهم هر جزء از قیمت ست
 * به نسبت قیمت فروش مستقل (Money.allocate، بزرگ‌ترین باقیمانده) است؛ جمع خالص اجزا دقیقاً قیمت ست × تعداد است.
 */
function comboLines(combo,count,priceOf){
 const n=Number(count);if(!Number.isSafeInteger(n)||n<1||n>99)throw Error('تعداد ست باید عدد صحیح ۱ تا ۹۹ باشد.');
 const units=combo.components.map(c=>({...c,unitPrice:priceOf(c.goodsId),quantity:round3(c.quantity*n)}));
 const bases=units.map(u=>Math.round(u.unitPrice*u.quantity));
 const price=Money.mulRatio(combo.price,n,1);if(price>Money.sum(bases))throw Error('قیمت ست «'+combo.name+'» از جمع قیمت فعلی اجزا بیشتر شده است؛ قیمت ست را اصلاح کن.');
 const shares=Money.allocate(price,bases.some(b=>b>0)?bases:bases.map(()=>1));
 return units.map((u,i)=>({goodsId:u.goodsId,quantity:u.quantity,unitPrice:u.unitPrice,discount:bases[i]-shares[i],comboShare:shares[i]}));
}

/* ---------- برنامه زمانی موجود بودن منو ---------- */
/** هر بازه: روزهای هفته (۰=یکشنبه … ۶=شنبه) و ساعت شروع/پایان؛ بازه شبانه (پایان کمتر از شروع) پشتیبانی می‌شود. فهرست خالی یعنی همیشه. */
function normalizeSchedule(list){
 const out=(Array.isArray(list)?list:[]).map(w=>{const days=[...new Set((Array.isArray(w.days)?w.days:[]).map(Number))].filter(d=>Number.isInteger(d)&&d>=0&&d<=6).sort();if(!days.length)throw Error('برای هر بازه زمانی حداقل یک روز هفته انتخاب کن.');const from=hhmm(w.from,'ساعت شروع'),to=hhmm(w.to,'ساعت پایان');if(from===to)throw Error('ساعت شروع و پایان بازه نباید یکی باشد.');return {label:clean(w.label,40),days,from,to}});
 if(out.length>7)throw Error('حداکثر هفت بازه زمانی برای هر قلم مجاز است.');
 return out;
}
function scheduleAllows(schedule,at){
 if(!Array.isArray(schedule)||!schedule.length)return true;
 const d=at instanceof Date?at:new Date(at===undefined?Date.now():at);if(!Number.isFinite(d.getTime()))return true;
 const day=d.getDay(),min=d.getHours()*60+d.getMinutes(),prev=(day+6)%7;
 return schedule.some(w=>{const f=minutesOf(w.from),t=minutesOf(w.to);if(f<t)return w.days.includes(day)&&min>=f&&min<t;return (w.days.includes(day)&&min>=f)||(w.days.includes(prev)&&min<t)});
}
const DAY_LABELS=['یکشنبه','دوشنبه','سه‌شنبه','چهارشنبه','پنجشنبه','جمعه','شنبه'];
function scheduleText(schedule){if(!Array.isArray(schedule)||!schedule.length)return 'همیشه';return schedule.map(w=>(w.label?w.label+': ':'')+w.days.map(d=>DAY_LABELS[d]).join('، ')+' '+w.from+'–'+w.to).join(' | ')}

/* ---------- بهای رسپی تودرتو و تاریخچه قیمت خرید ---------- */
/** تاریخچه قیمت خرید هر کالا از فاکتورهای خرید ثبت‌شده: قیمت واحد خالص (پس از تخفیف ردیف، بدون مالیات) به واحد پایه. */
function purchasePriceHistory(invoices){
 const map=new Map();
 for(const inv of (invoices||[]).filter(x=>x&&x.type==='purchase'&&x.status==='posted')){
  for(const l of inv.lines||[]){const q=Number(l.baseQuantity??l.quantity);if(!(q>0)||l.kind==='service')continue;const unit=Number(l.net||0)/q;const rows=map.get(l.goodsId)||[];rows.push({goodsId:l.goodsId,name:l.name,date:inv.date,supplierId:inv.partyId,supplier:inv.partyName||'',invoiceNumber:inv.number,quantity:q,unitPrice:Math.round(unit*100)/100,createdAt:inv.createdAt||''});map.set(l.goodsId,rows)}
 }
 for(const rows of map.values())rows.sort((a,b)=>String(a.date).localeCompare(String(b.date))||String(a.createdAt).localeCompare(String(b.createdAt)));
 return map;
}
function priceChanges(history){
 return [...history.values()].map(rows=>{const last=rows[rows.length-1],prev=rows.length>1?rows[rows.length-2]:null;const changePct=prev&&prev.unitPrice>0?Math.round((last.unitPrice-prev.unitPrice)/prev.unitPrice*1000)/10:null;return {goodsId:last.goodsId,name:last.name,last,previous:prev,changePct,count:rows.length}}).sort((a,b)=>Math.abs(b.changePct||0)-Math.abs(a.changePct||0));
}
/**
 * بهای هر واحد خروجی رسپی، تودرتو: اگر ماده خودش خروجی رسپی دیگری باشد (آیتم آماده‌سازی) و قیمت مستقیم نداشته باشد یا
 * opts.rollup=true، بهای آن از رسپی خودش محاسبه می‌شود. unitPriceOf(goodsId) قیمت مبنا (مثلاً آخرین خرید یا میانگین موزون).
 * چرخه رسپی شناسایی و رد می‌شود.
 */
function recipeUnitCost(recipeId,recipes,unitPriceOf,opts={},stack=[]){
 const r=(recipes||[]).find(x=>x.id===recipeId);if(!r)throw Error('دستور تهیه پیدا نشد.');
 if(stack.includes(recipeId))throw Error('دستور تهیه حلقه دارد: «'+r.name+'» به خودش ارجاع می‌دهد.');
 if(stack.length>6)throw Error('عمق دستور تهیه‌های تودرتو بیش از حد است.');
 let total=0;const parts=[];
 for(const inp of r.inputs||[]){
  const sub=(recipes||[]).find(x=>x.outputGoodId===inp.goodsId);let unit=Number(unitPriceOf(inp.goodsId)||0),source='price';
  if(sub&&(opts.rollup===true||!(unit>0))){unit=recipeUnitCost(sub.id,recipes,unitPriceOf,opts,[...stack,recipeId]).unitCost;source='sub-recipe'}
  const cost=unit*Number(inp.quantity||0);total+=cost;parts.push({goodsId:inp.goodsId,name:inp.name,quantity:Number(inp.quantity),unitCost:Math.round(unit*100)/100,cost:Math.round(cost),source});
 }
 const out=Number(r.outputQuantity||1);
 return {recipeId:r.id,name:r.name,outputGoodId:r.outputGoodId,batchCost:Math.round(total),unitCost:Math.round(total/out*100)/100,parts};
}
/** هشدار تغییر بهای منو: بهای جدید در برابر آخرین بهای تأییدشده؛ قیمت پیشنهادی برای حفظ درصد بهای غذای هدف. */
function menuCostReview(items,targetPct){
 const t=Number(targetPct||30);if(!(t>0&&t<100))throw Error('درصد بهای غذای هدف باید بین ۱ تا ۹۹ باشد.');
 return (items||[]).map(it=>{const cost=Math.round(Number(it.unitCost||0)),base=it.approvedCost===undefined||it.approvedCost===null?null:Number(it.approvedCost);const pct=it.price>0?Math.round(cost/it.price*1000)/10:null;const changePct=base&&base>0?Math.round((cost-base)/base*1000)/10:null;const suggested=cost>0?Math.ceil(cost*100/t/1000)*1000:0;return {...it,unitCost:cost,foodCostPct:pct,approvedCost:base,changePct,suggestedPrice:suggested,alert:changePct!==null&&Math.abs(changePct)>=5||pct!==null&&pct>t}});
}

/* ---------- انبارگردانی و مغایرت مصرف ---------- */
/** ردیف‌های شمارش: اختلاف = شمارش − سیستم؛ ارزش به بهای میانگین موزون (گرد به تومان). */
function countVariance(lines){
 let shortage=0,surplus=0;
 const rows=(lines||[]).map(l=>{const system=round3(Number(l.systemQty||0)),counted=toQty(l.countedQty,'مقدار شمارش‌شده «'+(l.name||'')+'»'),delta=round3(counted-system),value=Math.round(Math.abs(delta)*Number(l.unitCost||0));if(delta<0)shortage+=value;else if(delta>0)surplus+=value;return {...l,systemQty:system,countedQty:counted,delta,value:delta<0?-value:value}});
 return {rows,shortage,surplus,net:surplus-shortage};
}
/**
 * مصرف تئوری در برابر واقعی برای یک بازه (بین دو انبارگردانی): تئوری = خروج ثبت‌شده (فروش، مصرف دستور تهیه، ضایعات،
 * مصرف تولید) بدون اصلاح شمارش؛ واقعی = تئوری + کسری شمارش (یا منهای اضافی). movements ردیف‌های دفتر موجودی است.
 */
const COUNT_TYPES=new Set(['stock-count','inventory-adjustment','opening']);
function usageVariance(movements,countRows,range={}){
 const from=String(range.fromTs||''),to=String(range.toTs||'');
 const out=[];
 for(const r of countRows||[]){
  let theoretical=0;
  for(const m of movements||[]){if(m.goodsId!==r.goodsId||m.warehouseId!==r.warehouseId)continue;const t=String(m.createdAt||m.date||'');if(from&&t<=from)continue;if(to&&t>to)continue;if(COUNT_TYPES.has(m.type)||Number(m.quantity)>=0)continue;if(String(m.type||'').startsWith('warehouse-transfer'))continue;theoretical+=-Number(m.quantity)}
  theoretical=round3(theoretical);const actual=round3(theoretical-Number(r.delta||0)),variance=round3(actual-theoretical);
  out.push({goodsId:r.goodsId,name:r.name,unit:r.unit||'',theoretical,actual,variance,variancePct:theoretical>0?Math.round(variance/theoretical*1000)/10:null,varianceValue:-Number(r.value||0)});
 }
 return out;
}

/* ---------- کارت هدیه (IFRS 15: پیش‌دریافت + شکست) ---------- */
function normalizeGiftCode(code){const c=digits(code).trim().toUpperCase().replace(/[\s-]+/g,'');if(!/^[A-Z0-9]{6,20}$/.test(c))throw Error('کد کارت هدیه باید ۶ تا ۲۰ نویسه لاتین یا عدد باشد.');return c}
function makeGiftCode(rand){const r=typeof rand==='function'?rand:Math.random;const A='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';let s='';for(let i=0;i<12;i++)s+=A[Math.floor(r()*A.length)];return s}
/** مانده حق مشتری و مانده بدهی دفتری یک کارت از رویدادهای آن. */
function giftCardState(card){
 let face=0,redeemed=0,breakage=0,refunded=0;
 for(const e of card.events||[]){const a=Number(e.amount||0);if(e.kind==='issue'||e.kind==='reload')face+=a;else if(e.kind==='redeem')redeemed+=a;else if(e.kind==='refund')refunded+=a;if(e.breakage)breakage+=Number(e.breakage)}
 const balance=face-redeemed-refunded-(card.status==='expired'?Math.max(0,face-redeemed-refunded):0);
 return {face,redeemed,refunded,breakage,customerBalance:Math.max(0,balance),bookLiability:face-redeemed-refunded-breakage};
}
/**
 * برنامه حسابداری استفاده از کارت هدیه (IFRS 15 B46): اگر نرخ شکست مورد انتظار b>0 باشد، شکست به نسبت الگوی استفاده شناسایی
 * می‌شود: هدف تجمعی = min(⌊F×b⌋، ⌊R×b/(1−b)⌋، F−R)؛ تفاوت با شکست شناسایی‌شده قبلی (مثبت: ۲۳۰۶ بدهکار/۴۰۱۴ بستانکار،
 * منفی: برگشت برآورد) در همان سند می‌آید. سپس ۲۳۰۶ بدهکار / حساب دریافتنی فاکتور بستانکار به مبلغ استفاده.
 */
function giftRedeemPlan(card,amount,breakageBp){
 const s=giftCardState(card),a=toMoney(amount,'مبلغ استفاده از کارت هدیه');
 if(!a)throw Error('مبلغ استفاده باید بیشتر از صفر باشد.');
 if(a>s.customerBalance)throw Error('مانده کارت هدیه ('+s.customerBalance+') کمتر از مبلغ درخواستی است.');
 const bp=Number(breakageBp||0);if(!Number.isInteger(bp)||bp<0||bp>9000)throw Error('نرخ شکست مورد انتظار معتبر نیست.');
 const net=s.face-s.refunded,redeemedAfter=s.redeemed+a;
 const target=bp>0?Math.max(0,Math.min(Money.mulRatio(net,bp,10000,'floor'),Money.mulRatio(redeemedAfter,bp,10000-bp,'floor'),net-redeemedAfter)):0;
 const breakageDelta=target-s.breakage;
 if(s.bookLiability-a-breakageDelta<0)throw Error('مانده بدهی دفتری کارت هدیه منفی می‌شود.');
 return {amount:a,breakageDelta,breakageAfter:target,liabilityAfter:s.bookLiability-a-breakageDelta};
}
/** انقضا: کل مانده بدهی دفتری به درآمد شکست (۴۰۱۴) می‌رود و مانده حق مشتری صفر می‌شود. */
function giftExpirePlan(card){const s=giftCardState(card);return {amount:s.bookLiability,customerBalance:s.customerBalance}}

/* ---------- بیعانه رزرو ---------- */
const DEPOSIT_STATUS=Object.freeze({held:'نگه‌داشته (بدهی)',applied:'اعمال‌شده روی صورت‌حساب',refunded:'مسترد',forfeited:'ضبط‌شده'});
function depositTransition(dep,action){
 if(!dep||dep.status!=='held')throw Error('فقط بیعانه نگه‌داشته‌شده قابل اعمال، استرداد یا ضبط است.');
 if(!['applied','refunded','forfeited'].includes(action))throw Error('عملیات بیعانه معتبر نیست.');
 return action;
}

/* ---------- صندوق انعام ---------- */
/** تقسیم صندوق انعام بین شرکت‌کنندگان به نسبت ساعت × ضریب سمت (بزرگ‌ترین باقیمانده؛ جمع دقیقاً برابر کل). */
const POOL_WEIGHTS=Object.freeze({waiter:100,barista:80,cashier:60,cook:60,manager:0});
function tipPoolShares(total,participants){
 const t=toMoney(total,'جمع صندوق انعام');if(!t)throw Error('صندوق انعام در این بازه خالی است.');
 const ps=(participants||[]).map(p=>{const hours=Number(digits(p.hours));if(!Number.isFinite(hours)||hours<0||hours>24*31)throw Error('ساعت کار «'+(p.name||'')+'» معتبر نیست.');const weight=p.weight===undefined||p.weight===null||p.weight===''?(POOL_WEIGHTS[p.role]??100):Number(p.weight);if(!Number.isInteger(weight)||weight<0||weight>1000)throw Error('ضریب سهم «'+(p.name||'')+'» باید عدد صحیح ۰ تا ۱۰۰۰ باشد.');return {...p,hours:Math.round(hours*100)/100,weight,points:Math.round(hours*100)*weight}});
 if(!ps.length)throw Error('حداقل یک نفر برای تقسیم انعام انتخاب کن.');
 if(!ps.some(p=>p.points>0))throw Error('جمع امتیاز سهم (ساعت × ضریب) صفر است.');
 const shares=Money.allocate(t,ps.map(p=>p.points));
 return ps.map((p,i)=>({...p,share:shares[i]}));
}

/* ---------- SLA آشپزخانه ---------- */
function kdsSla(tickets,opts={}){
 const warn=Number(opts.warnMinutes||10)*60,late=Number(opts.lateMinutes||15)*60;let n=0,sum=0,onTime=0,lateN=0;const byStation=new Map();
 for(const t of tickets||[]){const s=Date.parse(t.createdAt||t.sentAt),r=Date.parse(t.readyAt||'');if(!Number.isFinite(s)||!Number.isFinite(r)||r<s)continue;const sec=Math.round((r-s)/1000);n++;sum+=sec;if(sec<=warn)onTime++;if(sec>late)lateN++;const k=t.stationId||'';const row=byStation.get(k)||{stationId:k||null,count:0,sum:0,late:0};row.count++;row.sum+=sec;if(sec>late)row.late++;byStation.set(k,row)}
 return {count:n,avgSeconds:n?Math.round(sum/n):0,onTimePct:n?Math.round(onTime/n*1000)/10:null,late:lateN,byStation:[...byStation.values()].map(r=>({stationId:r.stationId,count:r.count,avgSeconds:Math.round(r.sum/r.count),late:r.late}))};
}
function normalizeSlaMinutes(warn,late){const w=Number(digits(warn)),l=Number(digits(late));if(!Number.isInteger(w)||w<1||w>120||!Number.isInteger(l)||l<2||l>180||l<=w)throw Error('زمان هشدار (۱ تا ۱۲۰) و دیرکرد (بیشتر از هشدار، تا ۱۸۰ دقیقه) باید عدد صحیح باشد.');return {warnMinutes:w,lateMinutes:l}}

/* ---------- داشبورد فروش روزانه ---------- */
/** نقشه حرارتی روز هفته × ساعت (تعداد و فروش خالص)، پرفروش‌ها، میانگین صورت‌حساب، نفرات و میانگین هر نفر. */
function salesDashboard(orders,range={}){
 const from=String(range.from||''),to=String(range.to||'');if(from&&to&&from>to)throw Error('بازه داشبورد نامعتبر است.');
 const heat=Array.from({length:7},()=>Array.from({length:24},()=>({count:0,net:0})));
 const items=new Map();let count=0,total=0,net=0,covers=0,coverOrders=0;const types={};
 for(const o of orders||[]){
  const s=o.settlement;if(o.status!=='settled'||!s)continue;const bd=s.businessDate||'';if(from&&bd<from)continue;if(to&&bd>to)continue;
  count++;total+=Number(s.total||0);let orderNet=0;
  for(const l of s.lines||[]){if(l.state!=='active'&&l.state!==undefined)continue;const v=Number(l.net||0);orderNet+=v;const row=items.get(l.goodsId)||{goodsId:l.goodsId,name:l.name,quantity:0,net:0};row.quantity=round3(row.quantity+Number(l.quantity||0));row.net+=v;items.set(l.goodsId,row)}
  net+=orderNet;types[o.serviceType]=(types[o.serviceType]||0)+1;
  if(Number(o.covers)>0){covers+=Number(o.covers);coverOrders++}
  const d=new Date(s.settledAt||o.settledAt||o.updatedAt);if(Number.isFinite(d.getTime())){const c=heat[d.getDay()][d.getHours()];c.count++;c.net+=orderNet}
 }
 let peak=null;for(let d=0;d<7;d++)for(let h=0;h<24;h++){const c=heat[d][h];if(c.count&&(!peak||c.net>peak.net))peak={day:d,dayLabel:DAY_LABELS[d],hour:h,...c}}
 const top=[...items.values()].sort((a,b)=>b.net-a.net||b.quantity-a.quantity).slice(0,10);
 return {from,to,orderCount:count,total,net,avgTicket:count?Math.round(total/count):0,covers,coverOrders,perCover:covers?Math.round(net/covers):0,byServiceType:types,heat,peak,topItems:top,maxCellNet:Math.max(0,...heat.flat().map(c=>c.net))};
}

/* ---------- چک‌لیست پایان روز ---------- */
function eodChecklist(ctx={}){
 const items=[
  ['orders','همه سفارش‌های امروز تسویه یا لغو شده‌اند',!(ctx.openOrders>0),ctx.openOrders?ctx.openOrders+' سفارش باز':''],
  ['kitchen','تیکت آشپزخانه باز نمانده است',!(ctx.openTickets>0),ctx.openTickets?ctx.openTickets+' تیکت باز':''],
  ['shift','شیفت صندوق بسته و اختلاف صندوق ثبت شده است',!(ctx.openShifts>0),ctx.openShifts?ctx.openShifts+' شیفت باز':''],
  ['credit','صورت‌حساب‌های امروز مانده پرداخت‌نشده ندارند (یا عمداً نسیه است)',!(ctx.unpaidInvoices>0),ctx.unpaidInvoices?ctx.unpaidInvoices+' فاکتور با مانده':''],
  ['deposits','بیعانه رزروهای گذشته تعیین تکلیف شده است',!(ctx.staleDeposits>0),ctx.staleDeposits?ctx.staleDeposits+' بیعانه معوق':''],
  ['qr','صندوق سفارش QR خالی است',!(ctx.pendingQr>0),ctx.pendingQr?ctx.pendingQr+' سفارش در انتظار':''],
  ['tips','انعام‌ها تقسیم یا پرداخت شده‌اند',!(ctx.unpaidTips>0),ctx.unpaidTips?'مانده انعام '+ctx.unpaidTips:''],
  ['z','گزارش Z امروز تهیه شده است',ctx.zDone===true,''],
  ['count','شمارش موجودی (حداقل اقلام کلیدی) انجام شده است',ctx.countDone===true,''],
  ['backup','نسخه پشتیبان رمزگذاری‌شده گرفته شده است',ctx.backupDone===true,'']
 ].map(([id,label,auto,detail])=>({id,label,auto:!!auto,detail,manual:!!(ctx.manual&&ctx.manual[id]),ok:!!auto||!!(ctx.manual&&ctx.manual[id])}));
 return {items,done:items.filter(i=>i.ok).length,total:items.length,complete:items.every(i=>i.ok)};
}

/* ---------- سفارش QR مهمان (کد آفلاین) ---------- */
/** کد کوتاه پایدار هر قلم منو (FNV-1a، ۵ نویسه base36). */
function shortCode(idText){let h=0x811c9dc5;for(const ch of String(idText)){h^=ch.charCodeAt(0);h=Math.imul(h,0x01000193)>>>0}return h.toString(36).padStart(7,'0').slice(-5)}
function checksum(text){let s=0;for(const ch of text)s=(s*31+ch.charCodeAt(0))%1679616;return s.toString(36).padStart(4,'0')}
/** کد سفارش: HY1;T=<کد میز>;I=<کد قلم>x<تعداد>,…;N=<یادداشت>;C=<چک‌سام>. */
function encodeSelfOrder(o){
 const items=(o.items||[]).filter(i=>Number(i.quantity)>0);if(!items.length)throw Error('سبد سفارش خالی است.');
 const body='HY1;T='+String(o.table||'').replace(/[;=,]/g,'')+';I='+items.map(i=>String(i.code)+'x'+Math.min(99,Math.floor(Number(i.quantity)))).join(',')+(o.note?';N='+encodeURIComponent(String(o.note).slice(0,80)):'');
 return body+';C='+checksum(body);
}
function decodeSelfOrder(code){
 const text=String(code||'').trim();const m=/^(HY1;.*);C=([0-9a-z]{4})$/.exec(text);if(!m)throw Error('کد سفارش QR معتبر نیست.');
 if(checksum(m[1])!==m[2])throw Error('کد سفارش QR ناقص یا دست‌کاری‌شده است.');
 const parts=Object.fromEntries(m[1].split(';').slice(1).map(p=>{const i=p.indexOf('=');return [p.slice(0,i),p.slice(i+1)]}));
 const items=String(parts.I||'').split(',').filter(Boolean).map(x=>{const mm=/^([0-9a-z]{5})x(\d{1,2})$/.exec(x);if(!mm)throw Error('قلم سفارش QR معتبر نیست.');return {code:mm[1],quantity:Number(mm[2])}}).filter(i=>i.quantity>0);
 if(!items.length)throw Error('سفارش QR قلمی ندارد.');
 let note='';try{note=parts.N?decodeURIComponent(parts.N).slice(0,80):''}catch{note=''}
 return {table:String(parts.T||''),items,note};
}
/** صفحه ایستای سفارش مهمان برای یک میز: انتخاب اقلام موجود، ساخت کد و نمایش QR آن برای نشان دادن به کارکنان. */
function selfOrderMenuHtml(groups,meta={}){
 const f=typeof meta.fmt==='function'?meta.fmt:String;
 const sections=(groups||[]).map(g=>'<section><h2>'+esc(g.category)+'</h2>'+g.items.map(i=>'<div class="it'+(i.available===false?' na':'')+'"><div><b>'+esc(i.name)+'</b><small>'+esc(f(i.price))+' تومان'+(i.available===false?' · ناموجود':'')+'</small></div>'+(i.available===false?'':'<div class="q"><button type="button" data-d="-1" data-c="'+esc(i.code)+'" aria-label="کم کردن '+esc(i.name)+'">−</button><output data-o="'+esc(i.code)+'">0</output><button type="button" data-d="1" data-c="'+esc(i.code)+'" aria-label="افزودن '+esc(i.name)+'">+</button></div>')+'</div>').join('')+'</section>').join('');
 const css='*{box-sizing:border-box}body{font-family:Vazirmatn,Tahoma,sans-serif;direction:rtl;margin:0;background:#f4f6f9;color:#111827}main{max-width:640px;margin:0 auto;padding:14px}h1{font-size:20px;margin:6px 0;color:#1e3a8a}p{color:#4b5563;font-size:13px}section{background:#fff;border:1px solid #d1d9e3;border-radius:12px;margin:10px 0;padding:6px 12px}h2{font-size:15px;color:#1d4ed8}.it{display:flex;justify-content:space-between;align-items:center;gap:10px;padding:8px 0;border-top:1px dashed #e5e7eb}.it small{display:block;color:#4b5563}.it.na{color:#9ca3af}.q{display:flex;align-items:center;gap:6px}.q button{width:38px;height:38px;border-radius:10px;border:1px solid #1d4ed8;background:#fff;color:#1d4ed8;font-size:20px}.q output{min-width:22px;text-align:center;font-weight:700}textarea{width:100%;min-height:54px;border-radius:10px;border:1px solid #d1d9e3;padding:8px;font:inherit}#go{width:100%;min-height:46px;border:0;border-radius:12px;background:#1d4ed8;color:#fff;font:inherit;font-weight:700;margin-top:8px}#out{text-align:center;background:#fff;border:2px solid #1d4ed8;border-radius:14px;padding:12px;margin-top:12px}#out svg{width:min(78vw,280px);height:auto}#code{direction:ltr;font-family:monospace;word-break:break-all;font-size:12px;color:#111827}';
 const script='(function(){var cart={};var T='+JSON.stringify(String(meta.tableCode||''))+';function ck(t){var s=0;for(var i=0;i<t.length;i++)s=(s*31+t.charCodeAt(i))%1679616;var r=s.toString(36);while(r.length<4)r="0"+r;return r}document.addEventListener("click",function(e){var b=e.target.closest("[data-c]");if(!b)return;var c=b.getAttribute("data-c");cart[c]=Math.max(0,Math.min(99,(cart[c]||0)+Number(b.getAttribute("data-d"))));document.querySelector("[data-o=\\""+c+"\\"]").textContent=cart[c]});document.getElementById("go").onclick=function(){var it=Object.keys(cart).filter(function(k){return cart[k]>0}).map(function(k){return k+"x"+cart[k]});var out=document.getElementById("out");if(!it.length){out.hidden=false;out.textContent="ابتدا حداقل یک قلم انتخاب کنید.";return}var n=document.getElementById("note").value.trim().slice(0,80);var body="HY1;T="+T+";I="+it.join(",")+(n?";N="+encodeURIComponent(n):"");var code=body+";C="+ck(body);out.hidden=false;out.innerHTML="";var p=document.createElement("p");p.textContent="این کد را به پیشخدمت یا صندوق نشان دهید تا سفارش تأیید شود.";out.appendChild(p);try{if(window.HesabyarRestaurantPlus){var w=document.createElement("div");w.innerHTML=window.HesabyarRestaurantPlus.qrSvg(code,{label:"کد سفارش"});out.appendChild(w)}}catch(err){}var c=document.createElement("div");c.id="code";c.textContent=code;out.appendChild(c)}})();';
 const libs=(meta.scripts||[]).map(s=>'<script>'+String(s).replace(/<\/script/gi,'<\\/script')+'<\/script>').join('');
 return '<!doctype html><html lang="fa" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+esc(meta.title||'سفارش از میز')+'</title><style>'+css+'</style></head><body><main><h1>'+esc(meta.title||'سفارش از میز')+'</h1><p>میز: <b>'+esc(meta.tableName||'')+'</b> · سفارش پس از تأیید کارکنان ثبت می‌شود؛ پرداخت در صندوق.</p>'+(sections||'<p>منو خالی است.</p>')+'<label for="note">یادداشت برای آشپزخانه (اختیاری)</label><textarea id="note" maxlength="80"></textarea><button id="go" type="button">ساخت کد سفارش</button><div id="out" hidden aria-live="polite"></div></main>'+libs+'<script>'+script+'<\/script></body></html>';
}

/* ---------- خروجی آماده‌سازی سامانه مودیان (بدون ارسال) ---------- */
const TAX_HEADER=['شماره صورتحساب','تاریخ','نوع','شماره صورتحساب مرجع','خریدار','شناسه کالا/خدمت (۱۳ رقمی، تکمیل توسط مؤدی)','شرح','مقدار','واحد','مبلغ واحد','مبلغ قبل از تخفیف','تخفیف','مبلغ پس از تخفیف','نرخ مالیات','مالیات','مبلغ کل ردیف'];
function taxExportRows(invoices,opts={}){
 const rows=[TAX_HEADER];const sid=opts.serviceIdOf||(()=> '');
 for(const inv of (invoices||[]).filter(x=>x&&x.status==='posted'&&['sale','sale_return'].includes(x.type)&&(!opts.from||x.date>=opts.from)&&(!opts.to||x.date<=opts.to))){
  const orig=inv.originalInvoiceId?(invoices.find(x=>x.id===inv.originalInvoiceId)||{}).number||'':'';
  for(const l of inv.lines||[]){const gross=Math.round(Number(l.quantity||0)*Number(l.unitPrice||0));rows.push([inv.number,inv.date,inv.type==='sale'?'اصلی':'برگشت از فروش',orig,inv.partyName||'',sid(l.goodsId),l.name,String(l.quantity),l.unit||'',String(l.unitPrice),String(gross),String(l.discount||0),String(l.net||0),String(l.taxRate||0),String(l.tax||0),String(Number(l.net||0)+Number(l.tax||0))])}
 }
 return rows;
}

const api=Object.freeze({toMoney,toQty,normalizeCombo,comboLines,normalizeSchedule,scheduleAllows,scheduleText,DAY_LABELS,purchasePriceHistory,priceChanges,recipeUnitCost,menuCostReview,
 countVariance,usageVariance,normalizeGiftCode,makeGiftCode,giftCardState,giftRedeemPlan,giftExpirePlan,DEPOSIT_STATUS,depositTransition,POOL_WEIGHTS,tipPoolShares,kdsSla,normalizeSlaMinutes,
 salesDashboard,eodChecklist,shortCode,encodeSelfOrder,decodeSelfOrder,selfOrderMenuHtml,TAX_HEADER,taxExportRows,escapeHtml:esc});
root.HesabyarRestaurantBackoffice=api;
if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
