/* حساب‌یار کافه — منطق خالص صفحه تسویه (بازطراحی فاز ۳).
 * روش‌های پرداخت (نقد، کارتخوان، کارت‌به‌کارت، کیف پول، ترکیبی بر اساس مبلغ)، محاسبه باقی پول، انعام سریع،
 * تخفیف‌های آماده و نیاز به تأیید مدیر، و سطح مشتری (برنزی/نقره‌ای/طلایی) فقط‌خواندنی از فروش‌های تسویه‌شده.
 * هیچ چیزی ذخیره یا ثبت نمی‌کند؛ ثبت مالی همان settleRestaurantOrder / settleRestaurantGuest موجود است. */
(function(root){
'use strict';
const FA='۰۱۲۳۴۵۶۷۸۹';
const faDigits=v=>String(v===undefined||v===null?'':v).replace(/[0-9]/g,d=>FA[d]);
const latin=v=>String(v===undefined||v===null?'':v).replace(/[۰-۹]/g,d=>String(FA.indexOf(d))).replace(/[٠-٩]/g,d=>String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))).replace(/[٬,\s]/g,'');
/** مبلغ صحیح نامنفی از ورودی کاربر (ارقام فارسی و جداکننده پذیرفته می‌شود)؛ ورودی نامعتبر = NaN. */
function money(v){const s=latin(v);if(s==='')return 0;if(!/^\d+$/.test(s))return NaN;const n=Number(s);return Number.isSafeInteger(n)?n:NaN}
/** نمایش مبلغ با ارقام فارسی و جداکننده هزارگان «٬». */
function fmt(n){const v=Math.round(Number(n)||0),neg=v<0;const s=String(Math.abs(v)).replace(/\B(?=(\d{3})+(?!\d))/g,'٬');return (neg?'−':'')+faDigits(s)}

const METHODS=Object.freeze([
 {id:'cash',label:'نقد'},
 {id:'card',label:'کارتخوان'},
 {id:'card2card',label:'کارت‌به‌کارت'},
 {id:'wallet',label:'کیف پول'},
 {id:'mixed',label:'ترکیبی'}
]);
const TIP_PRESETS=Object.freeze([0,5,10,15]);
const DISCOUNT_PRESETS=Object.freeze([5,10,15,20]);

/** مبلغ انعام از درصد آماده (گرد به تومان) یا مبلغ دلخواه. */
function tipFor(base,preset,custom){
 if(preset==='custom'){const v=money(custom);return Number.isNaN(v)?NaN:v}
 const p=Number(preset)||0,b=Math.max(0,Number(base)||0);return Math.round(b*p/100);
}
/** باقی پول نقد: مبلغ دریافتی منهای سهم نقدی. short یعنی کمتر از سهم نقد داده شده. */
function changeFor(tendered,cashDue){
 const t=money(tendered),d=Math.max(0,Number(cashDue)||0);
 if(Number.isNaN(t))return {valid:false,change:0,short:0};
 if(!t)return {valid:true,change:0,short:0,empty:true};
 return {valid:true,change:Math.max(0,t-d),short:Math.max(0,d-t)};
}
/** پیشنهاد اسکناس‌های گرد برای دریافت نقد (مثلاً ۱۸۵٬۰۰۰ → ۱۹۰٬۰۰۰، ۲۰۰٬۰۰۰، ۵۰۰٬۰۰۰). */
function cashSuggestions(due){
 const d=Math.max(0,Math.round(Number(due)||0));if(!d)return [];
 const out=new Set([d]);for(const step of [10000,50000,100000,500000,1000000]){const v=Math.ceil(d/step)*step;if(v>d)out.add(v)}
 return [...out].sort((a,b)=>a-b).slice(0,4);
}

/**
 * ساخت ردیف‌های پرداخت برای settleRestaurantOrder از انتخاب صفحه تسویه.
 * input: {total, method, cashCode, cardCode, c2cCode, ref, rows:[{method,amount,ref}], walletBalance, isCashBox(code)}
 * خروجی: {payments:[{cashCode,amount,method?,ref?}], wallet, paid, due} — wallet مبلغی است که پس از صدور فاکتور از کیف پول کسر می‌شود.
 */
function buildPayments(input){
 const total=Math.max(0,Math.round(Number(input.total)||0));
 const isCashBox=typeof input.isCashBox==='function'?input.isCashBox:c=>['1001','1002'].includes(String(c));
 const cashCode=String(input.cashCode||'1001'),cardCode=String(input.cardCode||''),c2cCode=String(input.c2cCode||'');
 const walletBalance=Math.max(0,Number(input.walletBalance)||0);
 const rows=input.method==='mixed'?(input.rows||[]):[{method:input.method,amount:total,ref:input.ref}];
 const payments=[];let wallet=0,paid=0;
 for(const r of rows){
  const amount=money(r.amount);
  if(Number.isNaN(amount))throw Error('مبلغ هر پرداخت باید عدد صحیح نامنفی باشد.');
  if(!amount)continue;
  if(r.method==='cash'){if(!isCashBox(cashCode))throw Error('برای پرداخت نقد یک صندوق انتخاب کن.');payments.push({cashCode,amount})}
  else if(r.method==='card'){if(!cardCode||isCashBox(cardCode))throw Error('برای کارتخوان ابتدا حساب بانکی کارتخوان را انتخاب کن.');payments.push({cashCode:cardCode,amount})}
  else if(r.method==='card2card'){if(!c2cCode||isCashBox(c2cCode))throw Error('کارت‌به‌کارت باید به یک حساب بانکی واریز شود، نه صندوق نقدی.');payments.push({cashCode:c2cCode,amount,method:'card2card',ref:String(r.ref||'').trim().slice(0,40)})}
  else if(r.method==='wallet'){wallet+=amount}
  else throw Error('روش پرداخت معتبر نیست.');
  paid+=amount;
 }
 if(paid>total)throw Error('جمع پرداخت‌ها ('+fmt(paid)+') از مبلغ صورت‌حساب ('+fmt(total)+') بیشتر است.');
 if(wallet>walletBalance)throw Error('موجودی کیف پول ('+fmt(walletBalance)+') کمتر از مبلغ کیف پول ('+fmt(wallet)+') است.');
 return {payments,wallet,paid,due:total-paid};
}
/** مانده‌ای که در حالت ترکیبی هنوز تقسیم نشده است. */
function mixedRemaining(total,rows){let sum=0;for(const r of rows||[]){const v=money(r.amount);if(!Number.isNaN(v))sum+=v}return Math.max(0,Math.round(Number(total)||0)-sum)}

/** آیا تخفیف به تأیید مدیر نیاز دارد؟ (دسترسی‌ها فعال است و کاربر فعلی مجوز «تخفیف» ندارد). */
function discountNeedsApproval(permState){
 if(!permState||!permState.enforced)return false;
 const op=permState.operator;return !(op&&Array.isArray(op.permissions)&&op.permissions.includes('discount'));
}
/** مبلغ تخفیف درصدی برای پیش‌نمایش روی دکمه. */
function discountPreview(subtotal,percent){return Math.round(Math.max(0,Number(subtotal)||0)*(Number(percent)||0)/100)}

/* ---------- سطح مشتری ---------- */
const TIERS=Object.freeze([
 {id:'bronze',label:'برنزی',min:0},
 {id:'silver',label:'نقره‌ای',min:5000000},
 {id:'gold',label:'طلایی',min:20000000}
]);
const YEAR_MS=365*24*3600*1000;
/** سطح از جمع خرید ۱۲ ماه اخیر؛ بدون خرید = بدون سطح. */
function tierFor(spend,visits){
 const s=Math.max(0,Number(spend)||0);if(!(Number(visits)>0))return null;
 let t=TIERS[0];for(const x of TIERS)if(s>=x.min)t=x;
 const next=TIERS[TIERS.indexOf(t)+1]||null;
 return {id:t.id,label:t.label,spend:s,visits:Number(visits),next:next?{id:next.id,label:next.label,remaining:next.min-s}:null};
}
/** از سفارش‌های تسویه‌شده (settlement.total) همان مشتری؛ فقط خواندن. */
function customerTier(orders,partyId,opts={}){
 if(!partyId)return null;const now=opts.now?Date.parse(opts.now):Date.now(),from=now-YEAR_MS;
 let spend=0,visits=0;
 for(const o of Array.isArray(orders)?orders:[]){
  if(!o||o.partyId!==partyId||o.status!=='settled'||!o.settlement)continue;
  const at=Date.parse(o.settledAt||o.settlement.settledAt||'');if(Number.isFinite(at)&&(at<from||at>now+60000))continue;
  spend+=Math.round(Number(o.settlement.total)||0);visits++;
 }
 return tierFor(spend,visits);
}

const api=Object.freeze({faDigits,money,fmt,METHODS,TIP_PRESETS,DISCOUNT_PRESETS,tipFor,changeFor,cashSuggestions,buildPayments,mixedRemaining,discountNeedsApproval,discountPreview,TIERS,tierFor,customerTier});
root.HesabyarCafeCheckoutCore=api;
if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
