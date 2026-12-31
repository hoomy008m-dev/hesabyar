/* بسته کافه و رستوران حساب‌یار — فاز چهارم: منطق خالص دامنه (بدون storage، بدون دفتر کل یا انبار موازی).
 * نقشه میزها و بخش‌ها، صف سفارش بیرون‌بر/پیشخوان با شماره روزانه، ایستگاه‌های آشپزخانه و مسیریابی KOT/KDS،
 * قواعد قیمت (ساعت خوش/زمان‌دار)، کد تخفیف با اعتبار و سقف استفاده، باشگاه مشتریان و امتیاز، گزارش‌های تحلیلی
 * (فروش به تفکیک ابعاد، مهندسی منو، پرفروش‌ها، گزارش Z) و CSV، سطح نگهداری (par) و پیشنهاد خرید، نقش‌ها و
 * مجوزهای مدیر، منوی دیجیتال و QR محلی. همه مبالغ عدد صحیح (تومان) و محاسبه نسبت‌ها با HesabyarMoney است. */
(function(root){
'use strict';
const Money=root.HesabyarMoney||(typeof require==='function'?require('./domain/money.js'):null);
if(!Money)throw Error('HesabyarMoney پیش از ماژول فاز چهارم رستوران بارگذاری نشده است.');

const copy=v=>JSON.parse(JSON.stringify(v));
const clean=(v,n)=>String(v??'').trim().slice(0,n);
const isMoney=v=>Number.isSafeInteger(v)&&v>=0;
const round3=n=>Math.round(n*1000)/1000;
const ceil3=n=>Math.ceil(Math.round(n*1e6)/1000)/1000;
const digits=s=>String(s??'').replace(/[۰-۹]/g,d=>'۰۱۲۳۴۵۶۷۸۹'.indexOf(d)).replace(/[٠-٩]/g,d=>'٠١٢٣٤٥٦٧٨٩'.indexOf(d));
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const ACTIVE=new Set(['open','sent_to_kitchen','preparing','ready','served','exception']);
const isoDate=v=>/^\d{4}-\d{2}-\d{2}$/.test(String(v||''));
function toMoney(value,label){const n=typeof value==='number'?value:Number(digits(value===undefined||value===null||value===''?'0':value).replace(/[٬،,\s]/g,''));if(!isMoney(n))throw Error((label||'مبلغ')+' باید عدد صحیح و نامنفی (تومان) باشد.');return n}
function percentBp(value,label){const n=typeof value==='number'?value:Number(digits(value).replace(/٫/g,'.'));const bp=Math.round(n*100);if(!Number.isFinite(n)||n<=0||n>100||Math.abs(bp-n*100)>1e-6)throw Error((label||'درصد')+' باید بیشتر از ۰ و حداکثر ۱۰۰ با حداکثر دو رقم اعشار باشد.');return bp}
function hhmm(v,label){const s=digits(v).trim();if(!/^\d{2}:\d{2}$/.test(s))throw Error((label||'ساعت')+' باید به شکل HH:MM باشد.');const h=Number(s.slice(0,2)),m=Number(s.slice(3));if(h>23||m>59)throw Error((label||'ساعت')+' معتبر نیست.');return s}
const minutesOf=s=>Number(s.slice(0,2))*60+Number(s.slice(3));

/* ---------- بخش‌ها و نقشه میزها ---------- */
const DEFAULT_ZONES=Object.freeze(['سالن','تراس','VIP']);
const TABLE_STATUS=Object.freeze({free:'آزاد',occupied:'اشغال',reserved:'رزرو',bill:'درخواست صورت‌حساب'});
function normalizeZoneName(name,zones,excludeId){
 const n=clean(name,40);if(n.length<2&&n!=='VIP')throw Error('نام بخش سالن باید حداقل ۲ نویسه باشد.');
 if((zones||[]).some(z=>z.active!==false&&z.id!==excludeId&&z.name.toLocaleLowerCase()===n.toLocaleLowerCase()))throw Error('بخش «'+n+'» قبلاً تعریف شده است.');
 return n;
}
/** فهرست بخش‌ها: بخش‌های تعریف‌شده به ترتیب، سپس بخش‌های ضمنی میزهای قدیمی (برای سازگاری با داده فاز قبل). */
function zoneList(zones,tables){
 const out=(zones||[]).filter(z=>z.active!==false).slice().sort((a,b)=>Number(a.order||0)-Number(b.order||0)||String(a.name).localeCompare(String(b.name))).map(z=>({id:z.id,name:z.name,implicit:false}));
 for(const t of tables||[])if(t.active!==false&&t.area&&!out.some(z=>z.name===t.area))out.push({id:null,name:t.area,implicit:true});
 for(const z of out)z.tableCount=(tables||[]).filter(t=>t.active!==false&&t.area===z.name).length;
 return out;
}
/**
 * نقشه میز: وضعیت هر میز فعال (آزاد/اشغال/رزرو/درخواست صورت‌حساب)، مدت اشغال (دقیقه) و جمع فعلی صورت‌حساب.
 * ctx: {now(ms), dateIso, nowMinutes (دقیقه محلی روز), billTotal(order)→عدد}. رزرو فعال امروز از ۳۰ دقیقه پیش از شروع تا پایان بازه «رزرو» دیده می‌شود.
 */
function tableMap(data,ctx={}){
 const tables=(data.tables||[]).filter(t=>t.active!==false),orders=data.orders||[],reservations=data.reservations||[];
 const now=Number(ctx.now)||Date.now(),zones=zoneList(data.zones,tables);
 const cell=t=>{
  const order=orders.find(o=>o.tableId===t.id&&o.serviceType==='dine_in'&&ACTIVE.has(o.status)&&!o.invoiceId)||null;
  let status='free',reservation=null;
  if(order)status=order.billRequestedAt?'bill':'occupied';
  else if(t.status==='occupied')status='occupied';
  else if(ctx.dateIso&&Number.isFinite(ctx.nowMinutes)){
   reservation=reservations.find(r=>r.tableId===t.id&&['booked','confirmed'].includes(r.status)&&r.date===ctx.dateIso&&(()=>{const s=minutesOf(r.time),e=s+Number(r.durationMinutes||90);return ctx.nowMinutes>=s-30&&ctx.nowMinutes<e})())||null;
   if(reservation)status='reserved';
  }
  let total=null;if(order&&typeof ctx.billTotal==='function'){try{total=ctx.billTotal(order)}catch{total=null}}
  const since=order?Date.parse(order.createdAt):NaN;
  return {id:t.id,name:t.name,area:t.area||'سالن',seats:Number(t.seats||0),status,label:TABLE_STATUS[status],orderId:order?.id||null,orderNumber:order?.number||null,waiterName:order?.waiterName||'',minutes:order&&Number.isFinite(since)?Math.max(0,Math.floor((now-since)/60000)):null,total,billRequested:!!order?.billRequestedAt,reservation:reservation?{id:reservation.id,name:reservation.name,time:reservation.time,partySize:reservation.partySize}:null};
 };
 return zones.map(z=>({zone:z.name,zoneId:z.id,implicit:z.implicit,tables:tables.filter(t=>(t.area||'سالن')===z.name).map(cell).sort((a,b)=>String(a.name).localeCompare(String(b.name),'fa',{numeric:true}))}));
}

/* ---------- صف سفارش بیرون‌بر و پیشخوان ---------- */
const QUEUE_TYPES=Object.freeze(['takeaway','counter']);
/** شماره صف روزانه: بزرگ‌ترین شماره همان روز کاری + ۱؛ با تغییر روز از ۱ شروع می‌شود. */
function nextQueueNumber(orders,dateIso){
 if(!isoDate(dateIso))throw Error('تاریخ روز کاری صف معتبر نیست.');
 let max=0;for(const o of orders||[])if(o.queueDate===dateIso&&Number.isSafeInteger(o.queueNumber))max=Math.max(max,o.queueNumber);
 return max+1;
}
/** تابلوی تحویل: سفارش‌های صف‌دار امروز که تحویل نشده‌اند؛ «آماده» یعنی همه تیکت‌های غیرلغو آماده/تحویل شده‌اند. */
function pickupBoard(orders,tickets,dateIso){
 const preparing=[],ready=[];
 for(const o of orders||[]){
  if(!QUEUE_TYPES.includes(o.serviceType)||!Number.isSafeInteger(o.queueNumber)||o.pickedUpAt||['cancelled','merged'].includes(o.status))continue;
  if(dateIso&&o.queueDate!==dateIso)continue;
  const own=(tickets||[]).filter(t=>t.orderId===o.id&&t.status!=='cancelled');
  const held=(o.lines||[]).some(l=>l.hold&&l.state!=='void');
  const row={orderId:o.id,orderNumber:o.number,queueNumber:o.queueNumber,serviceType:o.serviceType,customerName:o.customerName||'',status:o.status,settled:o.status==='settled'};
  if(own.length&&!held&&own.every(t=>['ready','served'].includes(t.status)))ready.push(row);else if(o.status!=='settled'||own.length)preparing.push(row);
 }
 const by=(a,b)=>a.queueNumber-b.queueNumber;
 return {preparing:preparing.sort(by),ready:ready.sort(by)};
}

/* ---------- ایستگاه‌های آشپزخانه ---------- */
const DEFAULT_STATIONS=Object.freeze([{name:'آشپزخانه',categories:[]},{name:'بار/کافه',categories:[]}]);
function normalizeStation(d,stations,excludeId){
 const name=clean(d&&d.name,40);if(name.length<2)throw Error('نام ایستگاه باید حداقل ۲ نویسه باشد.');
 if((stations||[]).some(s=>s.active!==false&&s.id!==excludeId&&s.name===name))throw Error('ایستگاه «'+name+'» قبلاً تعریف شده است.');
 const printer=['html','escpos'].includes(d.printer)?d.printer:'html';
 const list=v=>[...new Set((Array.isArray(v)?v:String(v||'').split(/[،,]/)).map(x=>clean(x,80)).filter(Boolean))];
 const categories=list(d.categories),goodsIds=list(d.goodsIds);
 if(categories.length>50||goodsIds.length>500)throw Error('تعداد دسته/قلم‌های ایستگاه بیش از حد مجاز است.');
 return {name,printer,categories,goodsIds,isDefault:d.isDefault===true};
}
/** مسیریابی: تخصیص قلم بر تخصیص دسته مقدم است؛ در نبود هر دو، ایستگاه پیش‌فرض (یا اولین ایستگاه فعال). */
function stationFor(goodsId,category,stations){
 const act=(stations||[]).filter(s=>s.active!==false);if(!act.length)return null;
 const s=act.find(x=>(x.goodsIds||[]).includes(goodsId))||act.find(x=>category&&(x.categories||[]).includes(category))||act.find(x=>x.isDefault)||act[0];
 return s.id;
}
function defaultStationId(stations){const act=(stations||[]).filter(s=>s.active!==false);return (act.find(x=>x.isDefault)||act[0]||{}).id||null}
/** تیکت‌های یک ایستگاه؛ تیکت‌های قدیمی بدون ایستگاه متعلق به ایستگاه پیش‌فرض‌اند. */
function ticketsForStation(tickets,stationId,stations){
 if(!stationId)return (tickets||[]).slice();
 const def=defaultStationId(stations);
 return (tickets||[]).filter(t=>t.stationId===stationId||(!t.stationId&&stationId===def)||(t.stationId&&!(stations||[]).some(s=>s.id===t.stationId&&s.active!==false)&&stationId===def));
}

/* ---------- قواعد قیمت و کد تخفیف ---------- */
function normalizePriceRule(d){
 const name=clean(d&&d.name,80);if(name.length<2)throw Error('نام قاعده قیمت الزامی است.');
 const type=d.type==='amount'?'amount':'percent';
 const value=type==='percent'?percentBp(d.value,'درصد تخفیف قاعده')/100:toMoney(d.value,'مبلغ تخفیف قاعده');if(type==='amount'&&!value)throw Error('مبلغ تخفیف قاعده باید بیشتر از صفر باشد.');
 const from=hhmm(d.from,'ساعت شروع'),to=hhmm(d.to,'ساعت پایان');if(from===to)throw Error('ساعت شروع و پایان قاعده یکی است.');
 const days=[...new Set((Array.isArray(d.days)&&d.days.length?d.days:[0,1,2,3,4,5,6]).map(Number))];if(days.some(x=>!Number.isInteger(x)||x<0||x>6))throw Error('روزهای هفته قاعده معتبر نیست.');
 const list=v=>[...new Set((Array.isArray(v)?v:String(v||'').split(/[،,]/)).map(x=>clean(x,80)).filter(Boolean))];
 const validFrom=d.validFrom?String(d.validFrom):'',validTo=d.validTo?String(d.validTo):'';
 if(validFrom&&!isoDate(validFrom)||validTo&&!isoDate(validTo)||validFrom&&validTo&&validFrom>validTo)throw Error('بازه اعتبار قاعده معتبر نیست.');
 return {name,type,value,from,to,days:days.sort(),categories:list(d.categories),goodsIds:list(d.goodsIds),validFrom,validTo,active:d.active!==false};
}
/** at: {dateIso, weekday (0=یکشنبه … 6=شنبه، مانند Date.getDay), minutes}. بازه شبانه (شروع > پایان) پشتیبانی می‌شود. */
function ruleApplies(rule,item,at){
 if(!rule||rule.active===false||!at)return false;
 if(rule.validFrom&&at.dateIso<rule.validFrom||rule.validTo&&at.dateIso>rule.validTo)return false;
 const s=minutesOf(rule.from),e=minutesOf(rule.to),m=at.minutes;
 const overnight=s>e,inWindow=overnight?(m>=s||m<e):(m>=s&&m<e);if(!inWindow)return false;
 const day=overnight&&m<e?(at.weekday+6)%7:at.weekday;if(!(rule.days||[]).includes(day))return false;
 const scoped=(rule.categories||[]).length||(rule.goodsIds||[]).length;
 return !scoped||(rule.goodsIds||[]).includes(item.goodsId)||!!item.category&&(rule.categories||[]).includes(item.category);
}
function ruleDiscount(rule,quantity,unitPrice){
 const base=Math.round(Number(quantity)*Number(unitPrice));if(!isMoney(base))throw Error('مبلغ ردیف معتبر نیست.');
 if(rule.type==='percent')return Money.mulRatio(base,Math.round(rule.value*100),10000);
 return Math.min(base,Math.round(rule.value*Number(quantity)));
}
/** بیشترین تخفیف بین قواعد فعال (در تساوی، قاعده زودتر تعریف‌شده). */
function bestPriceRule(rules,item,at){
 let best=null;
 for(const r of rules||[]){if(r.kind&&r.kind!=='rule')continue;if(!ruleApplies(r,item,at))continue;const discount=ruleDiscount(r,item.quantity,item.unitPrice);if(discount>0&&(!best||discount>best.discount))best={rule:{id:r.id,name:r.name,type:r.type,value:r.value},discount}}
 return best;
}
function normalizePromoCode(code){const c=digits(code).trim().toUpperCase().replace(/\s+/g,'');if(!/^[A-Z0-9_-]{3,20}$/.test(c))throw Error('کد تخفیف باید ۳ تا ۲۰ نویسه لاتین، عدد، - یا _ باشد.');return c}
function normalizePromo(d,promos,excludeId){
 const code=normalizePromoCode(d&&d.code);
 if((promos||[]).some(p=>p.kind==='promo'&&p.id!==excludeId&&p.code===code))throw Error('کد «'+code+'» قبلاً تعریف شده است.');
 const type=d.type==='amount'?'amount':'percent';
 const value=type==='percent'?percentBp(d.value,'درصد کد تخفیف')/100:toMoney(d.value,'مبلغ کد تخفیف');if(type==='amount'&&!value)throw Error('مبلغ کد تخفیف باید بیشتر از صفر باشد.');
 const validFrom=d.validFrom?String(d.validFrom):'',validTo=d.validTo?String(d.validTo):'';
 if(validFrom&&!isoDate(validFrom)||validTo&&!isoDate(validTo)||validFrom&&validTo&&validFrom>validTo)throw Error('بازه اعتبار کد تخفیف معتبر نیست.');
 const maxUses=Number(digits(d.maxUses===undefined||d.maxUses===''?0:d.maxUses));if(!Number.isSafeInteger(maxUses)||maxUses<0||maxUses>1e6)throw Error('سقف استفاده کد تخفیف معتبر نیست.');
 return {code,name:clean(d.name,80)||code,type,value,validFrom,validTo,maxUses,minSubtotal:toMoney(d.minSubtotal||0,'حداقل مبلغ سفارش'),active:d.active!==false};
}
/** کنترل کد تخفیف: فعال بودن، بازه اعتبار، حداقل مبلغ و سقف استفاده (استفاده ثبت‌شده + سفارش‌های باز دیگر که کد را دارند). */
function validatePromo(promo,ctx={}){
 if(!promo||promo.kind!=='promo')throw Error('کد تخفیف پیدا نشد.');
 if(promo.active===false)throw Error('کد تخفیف «'+promo.code+'» غیرفعال است.');
 if(promo.validFrom&&ctx.dateIso<promo.validFrom)throw Error('اعتبار کد تخفیف «'+promo.code+'» هنوز شروع نشده است.');
 if(promo.validTo&&ctx.dateIso>promo.validTo)throw Error('اعتبار کد تخفیف «'+promo.code+'» تمام شده است.');
 if(promo.minSubtotal&&Number(ctx.subtotal||0)<promo.minSubtotal)throw Error('حداقل مبلغ سفارش برای کد «'+promo.code+'» رعایت نشده است.');
 const used=Number(promo.uses||0)+Number(ctx.pending||0);
 if(promo.maxUses&&used>=promo.maxUses)throw Error('سقف استفاده از کد «'+promo.code+'» پر شده است.');
 return {type:promo.type,value:promo.value};
}
function lineDiscountValue(spec,quantity,unitPrice){
 const base=Math.round(Number(quantity)*Number(unitPrice));
 if(!spec||spec.type==='none')return 0;
 if(spec.type==='percent')return Money.mulRatio(base,percentBp(spec.value,'درصد تخفیف قلم'),10000);
 const v=toMoney(spec.value,'تخفیف قلم');if(v>base)throw Error('تخفیف قلم از مبلغ ردیف بیشتر است.');return v;
}

/* ---------- باشگاه مشتریان ---------- */
function normalizePhone(v){const p=digits(v).replace(/[\s\-()]/g,'').replace(/^\+98/,'0').replace(/^0098/,'0');if(!/^0?\d{7,14}$/.test(p))throw Error('شماره تلفن مشتری معتبر نیست.');return p}
/** سابقه مشتری: تعداد مراجعه (سفارش تسویه‌شده)، جمع خرید، میانگین، آخرین مراجعه و مانده امتیاز. */
function customerProfile(orders,partyId,points){
 const rows=(orders||[]).filter(o=>o.partyId===partyId&&o.status==='settled'&&o.settlement);
 const spend=Money.sum(rows.map(o=>Number(o.settlement.total||0)));
 const last=rows.map(o=>o.settlement.businessDate||'').sort().pop()||'';
 return {partyId,visits:rows.length,spend,average:rows.length?Math.round(spend/rows.length):0,lastVisit:last,points:Number(points)||0,history:rows.slice(-10).reverse().map(o=>({orderNumber:o.number,date:o.settlement.businessDate,total:o.settlement.total}))};
}

/* ---------- نقش‌ها و مجوزها ---------- */
const ROLES=Object.freeze({waiter:'پیشخدمت',cashier:'صندوقدار',barista:'باریستا',cook:'آشپز',manager:'مدیر'});
const ACTIONS=Object.freeze({void:'ابطال قلم',comp:'مهمانی (رایگان)',discount:'تخفیف',refund:'برگشت/استرداد',price_override:'تغییر قیمت',z_report:'گزارش Z',promo_manage:'مدیریت قیمت و کد تخفیف',staff_manage:'مدیریت کارکنان و دسترسی',stock_count:'انبارگردانی و اصلاح موجودی',gift_card:'کارت هدیه، بیعانه و استرداد آن‌ها',data_import:'ورود اطلاعات از اکسل',order_create:'ثبت سفارش',order_edit:'ویرایش سفارش',order_send:'ارسال سفارش به آشپزخانه',order_transfer:'انتقال و ادغام سفارش',order_cancel:'لغو سفارش',table_manage:'مدیریت میزها',kitchen_update:'به‌روزرسانی تیکت آشپزخانه',bill_settle:'تسویه سفارش',bill_request:'درخواست صورت‌حساب',delivery_manage:'مدیریت ارسال',waiter_assign:'تخصیص پیشخدمت',bill_adjust:'تغییر مبالغ و هزینه‌های صورت‌حساب'});
const ROLE_PERMISSIONS=Object.freeze({manager:Object.freeze(Object.keys(ACTIONS)),cashier:Object.freeze(['bill_settle','bill_request']),waiter:Object.freeze(['order_create','order_edit','order_send','order_transfer','bill_request','delivery_manage']),barista:Object.freeze(['kitchen_update']),cook:Object.freeze(['kitchen_update'])});
/** کنترل دسترسی به سبک موتور گردش‌کار (actor با roles و permissions). اگر هیچ مدیری با PIN تعریف نشده باشد، حالت تک‌کاربره است و همه‌چیز مجاز است. */
function permissionsEnforced(staff){return (staff||[]).some(s=>s.active!==false&&s.role==='manager'&&s.pinHash)}
function actorFor(member){return member?{id:member.id,name:member.name,roles:[member.role],permissions:[...(ROLE_PERMISSIONS[member.role]||[])]}:null}
function can(staff,actor,action){
 if(!ACTIONS[action])throw Error('عملیات دسترسی ناشناخته است.');
 if(!permissionsEnforced(staff))return true;
 return !!actor&&Array.isArray(actor.permissions)&&actor.permissions.includes(action)&&(staff||[]).some(s=>s.id===actor.id&&s.active!==false);
}
function deniedMessage(action,actor){const delegated=Object.entries(ROLE_PERMISSIONS).some(([role,actions])=>role!=='manager'&&actions.includes(action));return 'دسترسی «'+ACTIONS[action]+'» '+(delegated?'برای نقش فعلی مجاز نیست':'فقط برای مدیر مجاز است')+(actor?' (کاربر فعلی: '+actor.name+')':' (ابتدا با PIN وارد شوید)')+'.'}
function validPin(pin){const p=digits(pin);if(!/^\d{4,12}$/.test(p))throw Error('PIN باید ۴ تا ۱۲ رقم باشد.');return p}
const webCrypto=()=>root.crypto||(typeof globalThis!=='undefined'?globalThis.crypto:null);
function b64(bytes){if(typeof btoa==='function')return btoa(String.fromCharCode(...bytes));return Buffer.from(bytes).toString('base64')}
function unb64(s){if(typeof atob==='function')return Uint8Array.from(atob(s),c=>c.charCodeAt(0));return new Uint8Array(Buffer.from(s,'base64'))}
async function pinDigest(pin,salt,iterations=150000){
 const subtle=webCrypto()&&webCrypto().subtle;if(!subtle)throw Error('برای ذخیره امن PIN، مرورگر باید از Web Crypto پشتیبانی کند.');
 const enc=new TextEncoder(),key=await subtle.importKey('raw',enc.encode(validPin(pin)),'PBKDF2',false,['deriveBits']);
 const bits=await subtle.deriveBits({name:'PBKDF2',salt:unb64(salt),iterations,hash:'SHA-256'},key,256);
 return Array.from(new Uint8Array(bits)).map(x=>x.toString(16).padStart(2,'0')).join('');
}
async function hashPin(pin,iterations=150000){const salt=b64(webCrypto().getRandomValues(new Uint8Array(16)));return {pinSalt:salt,pinIterations:iterations,pinHash:await pinDigest(pin,salt,iterations)}}
async function verifyPin(member,pin){if(!member||!member.pinHash)return false;return (await pinDigest(pin,member.pinSalt,member.pinIterations||150000))===member.pinHash}

/* ---------- گزارش‌ها ---------- */
const SERVICE_LABELS=Object.freeze({dine_in:'داخل سالن',takeaway:'بیرون‌بر',delivery:'ارسال',counter:'پیشخوان'});
function settledInRange(orders,from,to){return (orders||[]).filter(o=>o.status==='settled'&&o.settlement&&(!from||o.settlement.businessDate>=from)&&(!to||o.settlement.businessDate<=to))}
const bump=(map,key,init,fn)=>{const row=map.get(key)||init();fn(row);map.set(key,row);return row};
/**
 * فروش به تفکیک قلم، دسته، ساعت، نوع سفارش، پیشخدمت و روش پرداخت از خلاصه تسویه سفارش‌ها.
 * ctx: {from,to,categoryOf(goodsId),hourOf(iso),waiterName(id),paymentLabel(code)}.
 * «خالص» یعنی مبلغ اقلام پس از تخفیف (بدون حق سرویس، ارسال و مالیات)؛ «جمع» شامل همه است.
 */
function salesBreakdown(orders,ctx={}){
 const from=String(ctx.from||''),to=String(ctx.to||'');if(from&&to&&from>to)throw Error('بازه گزارش نامعتبر است.');
 const cat=typeof ctx.categoryOf==='function'?ctx.categoryOf:()=>'بدون دسته',hourOf=typeof ctx.hourOf==='function'?ctx.hourOf:(iso=>{const d=new Date(iso);return Number.isFinite(d.getTime())?d.getHours():0});
 const wn=typeof ctx.waiterName==='function'?ctx.waiterName:(id=>id||'بدون پیشخدمت'),pl=typeof ctx.paymentLabel==='function'?ctx.paymentLabel:(c=>c);
 const items=new Map(),cats=new Map(),hours=new Map(),types=new Map(),waiters=new Map(),pays=new Map();
 const rows=settledInRange(orders,from,to);let itemsNet=0,total=0,tax=0,orderCount=0;
 for(const o of rows){
  const s=o.settlement;orderCount++;total=Money.add(total,Number(s.total||0));tax=Money.add(tax,Number(s.tax||0));
  let orderNet=0;
  for(const l of s.lines||[]){
   if(l.state==='void')continue;const net=l.state==='comp'?0:Number(l.net||0),q=Number(l.quantity||0);orderNet=Money.add(orderNet,net);
   bump(items,l.goodsId,()=>({goodsId:l.goodsId,name:l.name,category:cat(l.goodsId),quantity:0,net:0,compQuantity:0}),r=>{if(l.state==='comp')r.compQuantity=round3(r.compQuantity+q);else{r.quantity=round3(r.quantity+q);r.net=Money.add(r.net,net)}});
  }
  itemsNet=Money.add(itemsNet,orderNet);
  const add=(map,key,label)=>bump(map,key,()=>({key,label,count:0,net:0,total:0}),r=>{r.count++;r.net=Money.add(r.net,orderNet);r.total=Money.add(r.total,Number(s.total||0))});
  const h=hourOf(s.settledAt||o.settledAt);add(hours,h,String(h).padStart(2,'0')+':00');
  add(types,o.serviceType,SERVICE_LABELS[o.serviceType]||o.serviceType);
  const w=s.waiterId||o.waiterId||'';add(waiters,w,w?wn(w):'بدون پیشخدمت');
  for(const p of s.payments||[]){const c2c=p.method==='card2card',key=c2c?p.cashCode+'|c2c':p.cashCode;bump(pays,key,()=>({key,label:c2c?'کارت‌به‌کارت · '+pl(p.cashCode):pl(p.cashCode),count:0,amount:0}),r=>{r.count++;r.amount=Money.add(r.amount,Number(p.amount||0))})}
  if(Number(s.due||0)>0)bump(pays,'credit',()=>({key:'credit',label:'نسیه (حساب دریافتنی)',count:0,amount:0}),r=>{r.count++;r.amount=Money.add(r.amount,Number(s.due))});
 }
 for(const it of items.values())bump(cats,it.category,()=>({key:it.category,label:it.category,quantity:0,net:0,items:0}),r=>{r.quantity=round3(r.quantity+it.quantity);r.net=Money.add(r.net,it.net);r.items++});
 const byNet=(a,b)=>b.net-a.net||String(a.label||a.name).localeCompare(String(b.label||b.name));
 return {from,to,orderCount,itemsNet,tax,total,byItem:[...items.values()].sort(byNet),byCategory:[...cats.values()].sort(byNet),byHour:[...hours.values()].sort((a,b)=>a.key-b.key),byOrderType:[...types.values()].sort(byNet),byWaiter:[...waiters.values()].sort(byNet),byPayment:[...pays.values()].sort((a,b)=>b.amount-a.amount),paymentsTotal:Money.sum([...pays.values()].map(p=>p.amount))};
}
const ME_CLASSES=Object.freeze({star:'ستاره',plowhorse:'اسب کار',puzzle:'معما',dog:'سگ'});
/**
 * مهندسی منو (Kasavana-Smith): محبوبیت بالا یعنی سهم فروش ≥ ۷۰٪ × (۱/تعداد اقلام)؛ سودآوری بالا یعنی حاشیه مشارکت واحد ≥
 * میانگین موزون حاشیه. حاشیه واحد = (فروش خالص/تعداد) − بهای رسپی واحد. اقلام بدون بهای رسپی دسته‌بندی نمی‌شوند.
 */
function menuEngineering(items,unitCost){
 const rows=(items||[]).filter(x=>Number(x.quantity)>0).map(x=>{const c=typeof unitCost==='function'?unitCost(x.goodsId):null;return {...x,unitCost:Number.isFinite(c)&&c>=0?Math.round(c):null}});
 const costed=rows.filter(r=>r.unitCost!==null);
 const totalQty=costed.reduce((n,r)=>n+Number(r.quantity),0),N=costed.length;
 const threshold=N?0.7/N:0;
 for(const r of rows){const price=Math.round(r.net/Number(r.quantity));r.avgPrice=price;r.margin=r.unitCost===null?null:price-r.unitCost;r.totalMargin=r.unitCost===null?null:r.net-Math.round(r.unitCost*Number(r.quantity));r.mix=totalQty&&r.unitCost!==null?Number(r.quantity)/totalQty:null}
 const avgMargin=totalQty?costed.reduce((n,r)=>n+r.margin*Number(r.quantity),0)/totalQty:0;
 for(const r of rows){if(r.unitCost===null){r.class=null;r.classLabel='بدون بهای رسپی';continue}const pop=r.mix>=threshold-1e-12,prof=r.margin>=avgMargin-1e-9;r.class=pop&&prof?'star':pop?'plowhorse':prof?'puzzle':'dog';r.classLabel=ME_CLASSES[r.class];r.mixPercent=Math.round(r.mix*10000)/100}
 return {threshold:Math.round(threshold*10000)/100,averageMargin:Math.round(avgMargin),items:rows.sort((a,b)=>Number(b.quantity)-Number(a.quantity)),counts:Object.fromEntries(Object.keys(ME_CLASSES).map(k=>[k,rows.filter(r=>r.class===k).length]))};
}
function bestSellers(items,n=5){return (items||[]).filter(x=>Number(x.quantity)>0).slice().sort((a,b)=>Number(b.quantity)-Number(a.quantity)||b.net-a.net).slice(0,Math.max(1,Number(n)||5))}
/** گزارش Z پایان روز: فروش، پرداخت‌ها، انعام، ابطال، ضایعات، برگشت و سفارش‌های باز در یک شیء قابل چاپ و CSV. */
function zReport(input){
 const r=input.report||{},b=input.breakdown||{},open=input.openOrders||[];
 const openTotal=Money.sum(open.map(o=>Number(o.total||0)));
 return {date:input.date,generatedAt:input.generatedAt,by:input.by||'',orderCount:r.orderCount||0,gross:r.gross||0,discount:r.discount||0,serviceCharge:r.serviceCharge||0,deliveryFee:r.deliveryFee||0,tax:r.tax||0,total:r.total||0,netSales:r.netSales||0,foodCost:r.foodCost||0,grossMargin:r.grossMargin||0,
  payments:b.byPayment||[],paymentsTotal:b.paymentsTotal||0,byOrderType:b.byOrderType||[],tips:r.tips||0,tipsCash:r.tipsCash||0,tipsCard:r.tipsCard||0,
  voidCount:r.voidCount||0,voidValue:r.voidValue||0,compCount:r.compCount||0,compValue:r.compValue||0,wasteCount:r.wasteCount||0,wasteTotal:r.wasteTotal||0,refundCount:r.refundCount||0,refundTotal:r.refundTotal||0,netAfterRefunds:r.netAfterRefunds===undefined?(r.total||0)-(r.refundTotal||0):r.netAfterRefunds,
  loyaltyRedeemed:input.loyaltyRedeemed||0,promoUses:input.promoUses||0,openOrderCount:open.length,openOrderTotal:openTotal,openOrders:open.map(o=>({number:o.number,where:o.where,total:o.total}))};
}
function zReportRows(z){
 const rows=[['بخش','شرح','مبلغ / تعداد'],['فروش','تعداد سفارش',z.orderCount],['فروش','فروش ناخالص',z.gross],['فروش','تخفیف',z.discount],['فروش','حق سرویس',z.serviceCharge],['فروش','هزینه ارسال',z.deliveryFee],['فروش','مالیات',z.tax],['فروش','جمع فروش',z.total],['فروش','فروش خالص (بدون مالیات)',z.netSales],['فروش','بهای تمام‌شده غذا',z.foodCost],['فروش','سود ناخالص',z.grossMargin]];
 for(const p of z.payments)rows.push(['پرداخت',p.label,p.amount]);
 rows.push(['پرداخت','جمع دریافت‌ها و نسیه',z.paymentsTotal]);
 for(const t of z.byOrderType)rows.push(['نوع سفارش',t.label+' ('+t.count+')',t.total]);
 rows.push(['انعام','انعام نقدی',z.tipsCash],['انعام','انعام کارتی',z.tipsCard],['ابطال','ابطال ('+z.voidCount+')',z.voidValue],['ابطال','مهمانی ('+z.compCount+')',z.compValue],['ضایعات','ضایعات ('+z.wasteCount+')',z.wasteTotal],['برگشت','برگشت از فروش ('+z.refundCount+')',z.refundTotal],['برگشت','فروش پس از برگشت',z.netAfterRefunds],['باشگاه','امتیاز استفاده‌شده (تومان)',z.loyaltyRedeemed],['تخفیف','استفاده از کد تخفیف',z.promoUses],['باز','سفارش‌های باز ('+z.openOrderCount+')',z.openOrderTotal]);
 for(const o of z.openOrders)rows.push(['باز',o.number+' · '+o.where,o.total]);
 return rows;
}
/** CSV با BOM برای اکسل، نقل‌قول استاندارد و خنثی‌سازی فرمول (= + - @ در ابتدای متن). */
function toCsv(rows){
 const cell=v=>{let s=v===null||v===undefined?'':String(v);if(typeof v!=='number'&&/^[=+\-@\t\r]/.test(s))s="'"+s;return /[",\n\r]/.test(s)?'"'+s.replace(/"/g,'""')+'"':s};
 return '\ufeff'+rows.map(r=>r.map(cell).join(',')).join('\r\n');
}
function zReportHtml(z,meta={}){
 const f=typeof meta.fmt==='function'?meta.fmt:String,w=meta.width==='58'?'58':'80';
 const rows=zReportRows(z).slice(1);let section='';
 const body=rows.map(r=>{const head=r[0]!==section?'<tr class="sec"><td colspan="2">'+esc(r[0])+'</td></tr>':'';section=r[0];return head+'<tr><td>'+esc(r[1])+'</td><td class="n">'+esc(f(r[2]))+'</td></tr>'}).join('');
 const css='@page{size:'+w+'mm auto;margin:'+(w==='58'?3:4)+'mm}*{box-sizing:border-box}body{font-family:Vazirmatn,Tahoma,sans-serif;direction:rtl;margin:0;padding:6px;font-size:'+(w==='58'?11:13)+'px;color:#111;background:#fff;max-width:'+w+'mm}h1{font-size:15px;text-align:center;margin:0 0 4px}.muted{text-align:center;color:#444;font-size:11px;margin:0 0 6px}table{width:100%;border-collapse:collapse}td{padding:3px 2px;border-bottom:1px dashed #999}td.n{text-align:left;white-space:nowrap}tr.sec td{font-weight:700;border-bottom:1px solid #111;padding-top:8px}';
 return '<!doctype html><html lang="fa" dir="rtl"><head><meta charset="utf-8"><title>گزارش Z '+esc(z.date)+'</title><style>'+css+'</style></head><body data-print-ready="1" data-print-width="'+w+'"><h1>'+esc(meta.businessName||'گزارش Z پایان روز')+'</h1><p class="muted">تاریخ '+esc(meta.dateText||z.date)+(z.by?' · '+esc(z.by):'')+'</p><table><tbody>'+body+'</tbody></table></body></html>';
}

/* ---------- سطح نگهداری و پیشنهاد خرید ---------- */
function normalizePar(d){
 const goodsId=clean(d&&d.goodsId,80),warehouseId=clean(d&&d.warehouseId,80);if(!goodsId||!warehouseId)throw Error('کالا و انبار سطح نگهداری را انتخاب کن.');
 const par=Number(digits(d.par).replace(/٫/g,'.'));if(!Number.isFinite(par)||par<=0||Math.abs(Math.round(par*1000)-par*1000)>1e-6)throw Error('سطح نگهداری (par) باید مثبت و حداکثر با سه رقم اعشار باشد.');
 const leadDays=Number(digits(d.leadDays===undefined||d.leadDays===''?1:d.leadDays));if(!Number.isInteger(leadDays)||leadDays<0||leadDays>60)throw Error('روزهای تأمین باید بین ۰ تا ۶۰ باشد.');
 return {goodsId,warehouseId,par:round3(par),leadDays,supplierId:clean(d.supplierId,80)||null};
}
function lowStock(pars,balance){return (pars||[]).filter(p=>p.active!==false).map(p=>({...p,balance:round3(Number(balance(p.goodsId,p.warehouseId))||0)})).filter(p=>p.balance<p.par-1e-9).map(p=>({...p,missing:round3(p.par-p.balance)}))}
/**
 * پیشنهاد خرید: مصرف میانگین روزانه از گردش انبار N روز اخیر؛ مقدار = par − موجودی + مصرف میانگین × روزهای تأمین (گرد به بالا تا هزارم).
 * فقط وقتی پیشنهاد می‌شود که موجودی پیش‌بینی‌شده پایان دوره تأمین زیر par باشد.
 */
function purchaseSuggestion(pars,balance,consumption,opts={}){
 const days=Number(opts.days||14);if(!Number.isInteger(days)||days<1||days>365)throw Error('بازه مصرف باید بین ۱ تا ۳۶۵ روز باشد.');
 const out=[];
 for(const p of pars||[]){
  if(p.active===false)continue;
  const bal=round3(Number(balance(p.goodsId,p.warehouseId))||0),used=Math.max(0,Number(consumption(p.goodsId,p.warehouseId,days))||0),avg=used/days,lead=Number(p.leadDays??1);
  const projected=bal-avg*lead;if(projected>=p.par-1e-9)continue;
  const quantity=ceil3(p.par-bal+avg*lead);if(quantity<=0)continue;
  const unitCost=typeof opts.unitCost==='function'?Math.max(0,Math.round(Number(opts.unitCost(p.goodsId,p.warehouseId))||0)):0;
  out.push({goodsId:p.goodsId,warehouseId:p.warehouseId,supplierId:p.supplierId||null,par:p.par,balance:bal,avgDaily:round3(avg),leadDays:lead,quantity,unitCost,estimate:Math.round(quantity*unitCost)});
 }
 return out;
}

/* ---------- منوی دیجیتال ---------- */
function menuHtml(groups,meta={}){
 const f=typeof meta.fmt==='function'?meta.fmt:String;
 const sections=(groups||[]).map(g=>'<section><h2>'+esc(g.category)+'</h2><ul>'+g.items.map(i=>'<li class="'+(i.available===false?'na':'')+'"><span class="name">'+esc(i.name)+(i.available===false?' <small>(ناموجود)</small>':'')+(i.modifiers&&i.modifiers.length?'<small class="mods">'+esc(i.modifiers.map(m=>m.name+(m.price?' +'+f(m.price):'')).join('، '))+'</small>':'')+'</span><span class="price">'+esc(f(i.price))+'</span></li>').join('')+'</ul></section>').join('');
 const css='*{box-sizing:border-box}body{font-family:Vazirmatn,Tahoma,sans-serif;direction:rtl;margin:0;background:#f4f6f9;color:#1f2937}main{max-width:720px;margin:0 auto;padding:16px}header{text-align:center;padding:12px 0}h1{margin:0;font-size:22px;color:#1e3a8a}.muted{color:#6b7280;font-size:13px}section{background:#fff;border:1px solid #dbe2ea;border-radius:12px;margin:12px 0;padding:8px 14px}h2{font-size:16px;color:#1d4ed8;border-bottom:1px solid #e5e7eb;padding-bottom:6px}ul{list-style:none;margin:0;padding:0}li{display:flex;justify-content:space-between;gap:12px;padding:8px 0;border-bottom:1px dashed #e5e7eb}li:last-child{border:0}.name small{display:block;color:#6b7280;font-size:12px}.price{white-space:nowrap;font-weight:700}li.na{color:#9ca3af}li.na .name{text-decoration:line-through}.qr{text-align:center;margin:16px 0}.qr svg{width:160px;height:160px}@media print{body{background:#fff}section{break-inside:avoid;border-color:#999}}';
 return '<!doctype html><html lang="fa" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+esc(meta.title||'منو')+'</title><style>'+css+'</style></head><body><main><header><h1>'+esc(meta.title||'منو')+'</h1><p class="muted">قیمت‌ها به تومان'+(meta.dateText?' · به‌روزرسانی '+esc(meta.dateText):'')+'</p></header>'+(sections||'<p class="muted">منو خالی است.</p>')+(meta.qrSvg?'<div class="qr">'+meta.qrSvg+'<p class="muted">'+esc(meta.url||'')+'</p></div>':'')+'</main></body></html>';
}

/* ---------- QR محلی (حالت بایت، تصحیح خطای M، نسخه ۱ تا ۱۰) ---------- */
const QR_M=[null,[10,1,16,0,0],[16,1,28,0,0],[26,1,44,0,0],[18,2,32,0,0],[24,2,43,0,0],[16,4,27,0,0],[18,4,31,0,0],[22,2,38,2,39],[22,3,36,2,37],[26,4,43,1,44]];
const QR_ALIGN=[null,[],[6,18],[6,22],[6,26],[6,30],[6,34],[6,22,38],[6,24,42],[6,26,46],[6,28,50]];
const GF_EXP=new Array(512),GF_LOG=new Array(256);
(()=>{let x=1;for(let i=0;i<255;i++){GF_EXP[i]=x;GF_LOG[x]=i;x<<=1;if(x&256)x^=0x11d}for(let i=255;i<512;i++)GF_EXP[i]=GF_EXP[i-255]})();
const gfMul=(a,b)=>a&&b?GF_EXP[GF_LOG[a]+GF_LOG[b]]:0;
function rsRemainder(data,ec){
 let gen=[1];for(let i=0;i<ec;i++){const next=new Array(gen.length+1).fill(0);for(let j=0;j<gen.length;j++){next[j]^=gen[j];next[j+1]^=gfMul(gen[j],GF_EXP[i])}gen=next}
 const res=new Array(ec).fill(0);
 for(const b of data){const factor=b^res[0];res.shift();res.push(0);for(let i=0;i<ec;i++)res[i]^=gfMul(gen[i+1],factor)}
 return res;
}
function utf8(text){if(typeof TextEncoder!=='undefined')return Array.from(new TextEncoder().encode(text));return Array.from(Buffer.from(text,'utf8'))}
function qrMatrix(text,opts={}){
 const bytes=utf8(String(text));
 let version=opts.version||0;
 const cap=v=>{const t=QR_M[v];return t[1]*t[2]+t[3]*t[4]};
 if(!version){for(let v=1;v<=10;v++){if(4+(v<10?8:16)+bytes.length*8<=cap(v)*8){version=v;break}}if(!version)throw Error('متن QR برای این نسخه بیش از حد طولانی است (حداکثر حدود ۲۱۰ بایت).')}
 const [ecLen,b1,d1,b2,d2]=QR_M[version],dataCap=cap(version);
 const bits=[];const put=(v,n)=>{for(let i=n-1;i>=0;i--)bits.push((v>>>i)&1)};
 put(4,4);put(bytes.length,version<10?8:16);for(const b of bytes)put(b,8);
 if(bits.length>dataCap*8)throw Error('متن QR جا نمی‌شود.');
 put(0,Math.min(4,dataCap*8-bits.length));while(bits.length%8)bits.push(0);
 const data=[];for(let i=0;i<bits.length;i+=8)data.push(bits.slice(i,i+8).reduce((n,b)=>n*2+b,0));
 for(let p=0;data.length<dataCap;p++)data.push(p%2?0x11:0xec);
 const blocks=[];let k=0;for(let i=0;i<b1+b2;i++){const len=i<b1?d1:d2;const d=data.slice(k,k+len);k+=len;blocks.push({d,e:rsRemainder(d,ecLen)})}
 const final=[];const maxD=Math.max(d1,d2);for(let i=0;i<maxD;i++)for(const b of blocks)if(i<b.d.length)final.push(b.d[i]);for(let i=0;i<ecLen;i++)for(const b of blocks)final.push(b.e[i]);
 const size=version*4+17,mod=[...Array(size)].map(()=>Array(size).fill(false)),fn=[...Array(size)].map(()=>Array(size).fill(false));
 const set=(x,y,dark)=>{mod[y][x]=!!dark;fn[y][x]=true};
 for(let i=0;i<size;i++){set(6,i,i%2===0);set(i,6,i%2===0)}
 const finder=(cx,cy)=>{for(let dy=-4;dy<=4;dy++)for(let dx=-4;dx<=4;dx++){const x=cx+dx,y=cy+dy;if(x<0||y<0||x>=size||y>=size)continue;const d=Math.max(Math.abs(dx),Math.abs(dy));set(x,y,d!==2&&d!==4)}};
 finder(3,3);finder(size-4,3);finder(3,size-4);
 const al=QR_ALIGN[version];for(let i=0;i<al.length;i++)for(let j=0;j<al.length;j++){if(i===0&&j===0||i===0&&j===al.length-1||i===al.length-1&&j===0)continue;for(let dy=-2;dy<=2;dy++)for(let dx=-2;dx<=2;dx++)set(al[i]+dx,al[j]+dy,Math.max(Math.abs(dx),Math.abs(dy))!==1)}
 const formatBits=mask=>{const d=(0<<3)|mask;let r=d;for(let i=0;i<10;i++)r=(r<<1)^((r>>>9)*0x537);return ((d<<10)|r)^0x5412};
 const drawFormat=mask=>{const b=formatBits(mask),g=i=>((b>>>i)&1)===1;for(let i=0;i<=5;i++)set(8,i,g(i));set(8,7,g(6));set(8,8,g(7));set(7,8,g(8));for(let i=9;i<15;i++)set(14-i,8,g(i));for(let i=0;i<8;i++)set(size-1-i,8,g(i));for(let i=8;i<15;i++)set(8,size-15+i,g(i));set(8,size-8,true)};
 drawFormat(0);
 if(version>=7){let r=version;for(let i=0;i<12;i++)r=(r<<1)^((r>>>11)*0x1f25);const b=(version<<12)|r;for(let i=0;i<18;i++){const bit=((b>>>i)&1)===1,a=size-11+i%3,c=Math.floor(i/3);set(a,c,bit);set(c,a,bit)}}
 let i=0;for(let right=size-1;right>=1;right-=2){if(right===6)right=5;for(let vert=0;vert<size;vert++)for(let j=0;j<2;j++){const x=right-j,up=((right+1)&2)===0,y=up?size-1-vert:vert;if(!fn[y][x]&&i<final.length*8){mod[y][x]=((final[i>>>3]>>>(7-(i&7)))&1)===1;i++}}}
 const maskFn=[(x,y)=>(x+y)%2===0,(x,y)=>y%2===0,(x)=>x%3===0,(x,y)=>(x+y)%3===0,(x,y)=>(Math.floor(x/3)+Math.floor(y/2))%2===0,(x,y)=>x*y%2+x*y%3===0,(x,y)=>(x*y%2+x*y%3)%2===0,(x,y)=>((x+y)%2+x*y%3)%2===0];
 const apply=m=>{for(let y=0;y<size;y++)for(let x=0;x<size;x++)if(!fn[y][x]&&maskFn[m](x,y))mod[y][x]=!mod[y][x]};
 const penalty=()=>{let p=0;for(let pass=0;pass<2;pass++)for(let a=0;a<size;a++){let run=1;for(let b=1;b<size;b++){const c=pass?mod[b][a]:mod[a][b],prev=pass?mod[b-1][a]:mod[a][b-1];if(c===prev){run++;if(run===5)p+=3;else if(run>5)p++}else run=1}}
  for(let y=0;y<size-1;y++)for(let x=0;x<size-1;x++){const c=mod[y][x];if(c===mod[y][x+1]&&c===mod[y+1][x]&&c===mod[y+1][x+1])p+=3}
  const pat=[true,false,true,true,true,false,true];for(let y=0;y<size;y++)for(let x=0;x+7<=size;x++){let h=true,v=true;for(let q=0;q<7;q++){if(mod[y][x+q]!==pat[q])h=false;if(mod[x+q][y]!==pat[q])v=false}if(h)p+=40;if(v)p+=40}
  let dark=0;for(const row of mod)for(const c of row)if(c)dark++;p+=Math.floor(Math.abs(dark*20-size*size*10)/(size*size))*10;return p};
 let mask=opts.mask;
 if(mask===undefined){let best=Infinity;for(let m=0;m<8;m++){apply(m);drawFormat(m);const s=penalty();if(s<best){best=s;mask=m}apply(m)}}
 apply(mask);drawFormat(mask);
 return {version,mask,size,modules:mod};
}
function qrSvg(text,opts={}){
 const q=qrMatrix(text,opts),b=4,n=q.size+b*2;let path='';
 for(let y=0;y<q.size;y++)for(let x=0;x<q.size;x++)if(q.modules[y][x])path+='M'+(x+b)+','+(y+b)+'h1v1h-1z';
 return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 '+n+' '+n+'" shape-rendering="crispEdges" role="img" aria-label="'+esc(opts.label||'کد QR')+'"><rect width="100%" height="100%" fill="#fff"/><path d="'+path+'" fill="#000"/></svg>';
}

const api=Object.freeze({DEFAULT_ZONES,TABLE_STATUS,normalizeZoneName,zoneList,tableMap,QUEUE_TYPES,nextQueueNumber,pickupBoard,DEFAULT_STATIONS,normalizeStation,stationFor,defaultStationId,ticketsForStation,
 normalizePriceRule,ruleApplies,ruleDiscount,bestPriceRule,normalizePromoCode,normalizePromo,validatePromo,lineDiscountValue,normalizePhone,customerProfile,
 ROLES,ACTIONS,ROLE_PERMISSIONS,permissionsEnforced,actorFor,can,deniedMessage,validPin,pinDigest,hashPin,verifyPin,SERVICE_LABELS,salesBreakdown,ME_CLASSES,menuEngineering,bestSellers,zReport,zReportRows,zReportHtml,toCsv,
 normalizePar,lowStock,purchaseSuggestion,menuHtml,qrMatrix,qrSvg,escapeHtml:esc});
root.HesabyarRestaurantPlus=api;
if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
