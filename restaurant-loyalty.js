/* HesabYar restaurant loyalty ledger — the single loyalty implementation of the café/restaurant package.
 * Pure domain module: points are earned only on a fully settled, posted restaurant sale invoice (idempotent per invoice),
 * redeemed per order as an invoice discount, and reversed proportionally on refunds. Every row is append-only and signed:
 * earn (+points, +value), redeem (−points, −value released), reverse (−points, −value released),
 * restore (+points, +value: redeemed points returned when that invoice is refunded), expire (−points, −value released as breakage).
 * `value` is the deferred-revenue amount carried on account 2305 (IFRS 15: points are a separate performance obligation).
 * The caller posts the matching vouchers (earn and restore: Dr 4012 / Cr 2305; redeem and reverse: Dr 2305 / Cr 4012;
 * expire: Dr 2305 / Cr 4013 breakage revenue) and persists the
 * returned ledger with the restaurant vault transaction. */
(function(root){
'use strict';
const copy=value=>JSON.parse(JSON.stringify(value));
const digits=s=>String(s??'').replace(/[۰-۹]/g,d=>'۰۱۲۳۴۵۶۷۸۹'.indexOf(d)).replace(/[٠-٩]/g,d=>'٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[٬،,\s]/g,'');
const num=(v,fallback)=>v===undefined||v===null||v===''?fallback:Number(digits(v));
const DEFAULT_RULES=Object.freeze({enabled:true,earnEveryToman:10000,pointsPerStep:1,pointValue:0,minRedeem:0,expiryMonths:0});
/** قواعد باشگاه: هر earnEveryToman تومان خرید خالص (بدون مالیات) = pointsPerStep امتیاز؛ pointValue ارزش ریالی هر امتیاز هنگام استفاده (۰ یعنی امتیاز فعلاً ارزش پولی و قابلیت استفاده ندارد). earnPer نام قدیمی earnEveryToman است. */
function normalizeRules(input={}){
 const src=input||{};
 const earnEveryToman=num(src.earnEveryToman??src.earnPer,DEFAULT_RULES.earnEveryToman),pointsPerStep=num(src.pointsPerStep,DEFAULT_RULES.pointsPerStep);
 const pointValue=num(src.pointValue,DEFAULT_RULES.pointValue),minRedeem=num(src.minRedeem,DEFAULT_RULES.minRedeem);
 if(!Number.isSafeInteger(earnEveryToman)||earnEveryToman<1||earnEveryToman>1000000000)throw Error('آستانه کسب امتیاز باید عدد صحیح مثبت باشد.');
 if(!Number.isSafeInteger(pointsPerStep)||pointsPerStep<1||pointsPerStep>1000000)throw Error('تعداد امتیاز هر آستانه معتبر نیست.');
 if(!Number.isSafeInteger(pointValue)||pointValue<0||pointValue>1000000000)throw Error('ارزش هر امتیاز باید عدد صحیح نامنفی (تومان) باشد.');
 if(!Number.isSafeInteger(minRedeem)||minRedeem<0||minRedeem>1000000000)throw Error('حداقل امتیاز قابل استفاده معتبر نیست.');
 const expiryMonths=num(src.expiryMonths,DEFAULT_RULES.expiryMonths);
 if(!Number.isSafeInteger(expiryMonths)||expiryMonths<0||expiryMonths>120)throw Error('مدت اعتبار امتیاز باید عدد صحیح بین ۰ (بدون انقضا) تا ۱۲۰ ماه باشد.');
 return {enabled:src.enabled!==false,earnEveryToman,pointsPerStep,pointValue,minRedeem,expiryMonths};
}
function rulesOf(stored){try{return normalizeRules({...DEFAULT_RULES,...(stored||{})})}catch{return {...DEFAULT_RULES}}}
function pointsFor(base,rules){const r=rulesOf(rules);const b=Number(base);return r.enabled&&Number.isSafeInteger(b)&&b>0?Math.floor(b/r.earnEveryToman)*r.pointsPerStep:0}
const own=(ledger,partyId)=>(Array.isArray(ledger)?ledger:[]).filter(x=>x.partyId===String(partyId));
function balance(ledger,partyId){if(!partyId)return 0;return own(ledger,partyId).reduce((n,x)=>n+Number(x.points||0),0)}
/** مانده امتیاز و تعهد (ارزش معوق روی ۲۳۰۵) یک مشتری. */
function outstanding(ledger,partyId){const rows=own(ledger,partyId);return {points:rows.reduce((n,x)=>n+Number(x.points||0),0),value:rows.reduce((n,x)=>n+Number(x.value||0),0)}}
/** آزادسازی تعهد به روش میانگین: سهم امتیازهای خارج‌شده از ارزش معوق مانده؛ آخرین امتیاز کل مانده را آزاد می‌کند تا ۲۳۰۵ دقیقاً صفر شود. */
function releaseValue(ledger,partyId,points){
 const o=outstanding(ledger,partyId),n=Number(points);
 if(!Number.isSafeInteger(n)||n<=0||o.points<=0||o.value<=0)return 0;
 if(n>=o.points)return o.value;
 return Math.floor(o.value*n/o.points);
}
function eligible(invoice){return !!invoice&&invoice.status==='posted'&&invoice.type==='sale'&&!!invoice.id&&!!invoice.partyId&&Number.isSafeInteger(invoice.total)&&invoice.total>0&&invoice.due===0&&invoice.paid===invoice.total}
function award(ledger,invoice,rules={}){
 if(!Array.isArray(ledger))throw Error('دفتر امتیاز مشتریان معتبر نیست.');
 if(!invoice||invoice.status!=='posted'||invoice.type!=='sale'||!invoice.id||!invoice.partyId)throw Error('فقط فاکتور فروش ثبت‌شده مشتری واجد امتیاز است.');
 if(!Number.isSafeInteger(invoice.total)||invoice.total<=0||invoice.due!==0||invoice.paid!==invoice.total)throw Error('امتیاز فقط پس از تسویه کامل فاکتور صادر می‌شود.');
 const key='earn:'+String(invoice.id),prior=ledger.find(x=>x.idempotencyKey===key);
 if(prior)return {ledger:copy(ledger),entry:copy(prior),replay:true};
 const config=rulesOf(rules);
 if(!config.enabled)return {ledger:copy(ledger),entry:null,replay:false,disabled:true};
 const base=Number.isSafeInteger(invoice.net)&&invoice.net>=0?invoice.net:invoice.total;
 const points=pointsFor(base,config);
 if(!Number.isSafeInteger(points)||points<0)throw Error('محاسبه امتیاز فاکتور معتبر نیست.');
 if(!points)return {ledger:copy(ledger),entry:null,replay:false,belowThreshold:true};
 const value=points*config.pointValue;
 if(!Number.isSafeInteger(value))throw Error('ارزش امتیاز فاکتور خارج از محدوده است.');
 const entry={id:key,idempotencyKey:key,kind:'earn',invoiceId:String(invoice.id),partyId:String(invoice.partyId),invoiceNumber:String(invoice.number||''),amount:base,points,value,pointValue:config.pointValue,date:String(invoice.date||''),createdAt:new Date().toISOString()};
 return {ledger:[...copy(ledger),entry],entry:copy(entry),replay:false};
}
/** استفاده از امتیاز روی یک سفارش (یک‌بار برای هر سفارش). discount مبلغ تخفیف صورت‌حساب است و value تعهد آزادشده. */
function redeem(ledger,d={}){
 if(!Array.isArray(ledger))throw Error('دفتر امتیاز مشتریان معتبر نیست.');
 const key='redeem:'+String(d.orderId||''),prior=ledger.find(x=>x.idempotencyKey===key);
 if(prior)return {ledger:copy(ledger),entry:copy(prior),replay:true};
 const points=Number(d.points),discount=Number(d.discount);
 if(!d.orderId||!d.partyId||!Number.isSafeInteger(points)||points<=0||!Number.isSafeInteger(discount)||discount<0)throw Error('اطلاعات استفاده از امتیاز معتبر نیست.');
 if(points>balance(ledger,d.partyId))throw Error('امتیاز مشتری کافی نیست.');
 const released=releaseValue(ledger,d.partyId,points);
 const entry={id:key,idempotencyKey:key,kind:'redeem',orderId:String(d.orderId),orderNumber:String(d.orderNumber||''),invoiceId:d.invoiceId?String(d.invoiceId):null,partyId:String(d.partyId),points:-points,value:-released,discount,date:String(d.date||''),createdAt:new Date().toISOString()};
 return {ledger:[...copy(ledger),entry],entry:copy(entry),replay:false};
}
function reverse(ledger,invoice,points,reason='refund'){
 if(!Array.isArray(ledger)||!invoice||!invoice.id)throw Error('اطلاعات برگشت امتیاز معتبر نیست.');
 const earned=ledger.filter(x=>x.kind==='earn'&&x.invoiceId===String(invoice.id));
 const already=ledger.filter(x=>x.kind==='reverse'&&x.invoiceId===String(invoice.id)).reduce((n,x)=>n+Math.abs(x.points),0);
 const total=earned.reduce((n,x)=>n+x.points,0),remaining=total-already;
 const amount=Number(points);
 if(!Number.isSafeInteger(amount)||amount<=0||amount>remaining)throw Error('تعداد امتیاز قابل برگشت از مانده امتیاز فاکتور بیشتر است یا معتبر نیست.');
 const idempotencyKey='reverse:'+String(invoice.id)+':'+String(reason)+':'+String(amount);
 const prior=ledger.find(x=>x.idempotencyKey===idempotencyKey);
 if(prior)return {ledger:copy(ledger),entry:copy(prior),replay:true};
 const partyId=String(invoice.partyId||earned[0]?.partyId||'');
 const released=releaseValue(ledger,partyId,amount);
 const entry={id:idempotencyKey,idempotencyKey,kind:'reverse',invoiceId:String(invoice.id),partyId,points:-amount,value:-released,reason:String(reason).slice(0,80),createdAt:new Date().toISOString()};
 return {ledger:[...copy(ledger),entry],entry:copy(entry),replay:false};
}
/**
 * امتیاز قابل برگشت پس از برگشت از فروش: سهم مبلغ برگشتی تجمعی از امتیاز کسب‌شده همان فاکتور، منهای برگشت‌های قبلی،
 * حداکثر به اندازه مانده فعلی مشتری (امتیازی که قبلاً خرج شده دوباره کم نمی‌شود و مانده منفی نمی‌شود).
 */
function refundReversalPoints(ledger,invoice,cumulativeRefunded){
 if(!invoice||!invoice.id||!(invoice.total>0))return {points:0,target:0,shortfall:0};
 const earned=(ledger||[]).filter(x=>x.kind==='earn'&&x.invoiceId===String(invoice.id)).reduce((n,x)=>n+x.points,0);
 const already=(ledger||[]).filter(x=>x.kind==='reverse'&&x.invoiceId===String(invoice.id)).reduce((n,x)=>n+Math.abs(x.points),0);
 const target=Math.floor(earned*Math.min(invoice.total,Math.max(0,Number(cumulativeRefunded)||0))/invoice.total);
 const wanted=Math.max(0,target-already),available=Math.max(0,balance(ledger,invoice.partyId));
 const points=Math.min(wanted,available);
 return {points,target,shortfall:wanted-points};
}

/* ---------- بازگشت امتیاز استفاده‌شده هنگام برگشت از فروش ---------- */
/**
 * امتیازی که روی فاکتوری استفاده شده و آن فاکتور (کلی یا جزئی) برگشت خورده، به نسبت مبلغ برگشتی تجمعی به مشتری برمی‌گردد.
 * هدف تجمعی = کف(امتیاز استفاده‌شده × برگشتی تجمعی / جمع فاکتور) و ارزش آن به همان نسبت از تعهد آزادشده هنگام استفاده؛
 * در برگشت کامل دقیقاً همه امتیاز و همه ارزش آزادشده بازمی‌گردد. ردیف «restore» مثبت است (مانند کسب): ۴۰۱۲ بدهکار / ۲۳۰۵ بستانکار.
 */
function restoreRedeemed(ledger,d={}){
 if(!Array.isArray(ledger))throw Error('دفتر امتیاز مشتریان معتبر نیست.');
 const red=ledger.find(x=>x.kind==='redeem'&&x.orderId===String(d.orderId||'')&&(!d.invoiceId||x.invoiceId===String(d.invoiceId)));
 if(!red)return {ledger:copy(ledger),entry:null,replay:false};
 const key='restore:'+String(d.orderId)+':'+String(d.refundId||'');
 const prior=ledger.find(x=>x.idempotencyKey===key);
 if(prior)return {ledger:copy(ledger),entry:copy(prior),replay:true};
 const total=Number(d.invoiceTotal),cum=Math.max(0,Number(d.cumulativeRefunded)||0);
 if(!Number.isSafeInteger(total)||total<=0||!d.refundId)throw Error('اطلاعات بازگشت امتیاز استفاده‌شده معتبر نیست.');
 const ratioCum=Math.min(total,cum),redPts=Math.abs(Number(red.points)),redVal=Math.abs(Number(red.value||0));
 const done=ledger.filter(x=>x.kind==='restore'&&x.redeemId===red.id);
 const donePts=done.reduce((n,x)=>n+Number(x.points),0),doneVal=done.reduce((n,x)=>n+Number(x.value||0),0);
 const targetPts=ratioCum===total?redPts:Math.floor(redPts*ratioCum/total),targetVal=ratioCum===total?redVal:Math.floor(redVal*ratioCum/total);
 const points=Math.max(0,targetPts-donePts),value=Math.max(0,targetVal-doneVal);
 if(!points)return {ledger:copy(ledger),entry:null,replay:false};
 const entry={id:key,idempotencyKey:key,kind:'restore',redeemId:red.id,orderId:red.orderId,invoiceId:red.invoiceId||null,refundId:String(d.refundId),partyId:red.partyId,points,value,date:String(d.date||''),createdAt:new Date().toISOString()};
 return {ledger:[...copy(ledger),entry],entry:copy(entry),replay:false};
}

/* ---------- انقضای امتیاز (FIFO) ---------- */
const ISO=/^\d{4}-\d{2}-\d{2}$/;
const rowDate=x=>ISO.test(String(x.date||''))?String(x.date):String(x.createdAt||'').slice(0,10);
/** تاریخ ISO منهای n ماه (روز آخر ماه در صورت نبودن همان روز). */
function addMonths(iso,months){
 if(!ISO.test(String(iso||'')))throw Error('تاریخ انقضای امتیاز معتبر نیست.');
 const [y,m,d]=iso.split('-').map(Number),t=y*12+(m-1)+months,ny=Math.floor(t/12),nm=t-ny*12+1;
 const last=new Date(Date.UTC(ny,nm,0)).getUTCDate();
 return String(ny).padStart(4,'0')+'-'+String(nm).padStart(2,'0')+'-'+String(Math.min(d,last)).padStart(2,'0');
}
/**
 * امتیاز منقضی‌شدنی یک مشتری در تاریخ asOf با اعتبار months ماه، به روش «اول صادرشده، اول مصرف‌شده»: هر خروجی امتیاز
 * (استفاده، برگشت، انقضای قبلی) ابتدا قدیمی‌ترین امتیازها را مصرف می‌کند؛ هر بسته امتیاز (کسب یا بازگشت) که تاریخ آن + months
 * ماه به asOf رسیده و هنوز مصرف نشده، منقضی می‌شود. months=۰ یعنی بدون انقضا.
 */
function expiringPoints(ledger,partyId,asOf,months){
 const m=Number(months);if(!partyId||!Number.isSafeInteger(m)||m<=0)return 0;
 const cutoff=addMonths(asOf,-m),rows=own(ledger,partyId);
 const old=rows.filter(x=>Number(x.points)>0&&rowDate(x)<=cutoff).reduce((n,x)=>n+Number(x.points),0);
 const out=rows.filter(x=>Number(x.points)<0).reduce((n,x)=>n-Number(x.points),0);
 return Math.max(0,Math.min(old-out,balance(ledger,partyId)));
}
/** ردیف انقضا (منفی): ارزش معوق به روش میانگین آزاد و به‌عنوان درآمد امتیاز منقضی‌شده (breakage) شناسایی می‌شود: ۲۳۰۵ بدهکار / ۴۰۱۳ بستانکار. */
function expire(ledger,partyId,asOf,months){
 if(!Array.isArray(ledger))throw Error('دفتر امتیاز مشتریان معتبر نیست.');
 const key='expire:'+String(partyId)+':'+String(asOf),prior=ledger.find(x=>x.idempotencyKey===key);
 if(prior)return {ledger:copy(ledger),entry:copy(prior),replay:true};
 const points=expiringPoints(ledger,partyId,asOf,months);
 if(!points)return {ledger:copy(ledger),entry:null,replay:false};
 const released=releaseValue(ledger,partyId,points);
 const entry={id:key,idempotencyKey:key,kind:'expire',partyId:String(partyId),points:-points,value:-released,date:String(asOf),months:Number(months),createdAt:new Date().toISOString()};
 return {ledger:[...copy(ledger),entry],entry:copy(entry),replay:false};
}
/** همه انقضاهای سررسیده تا asOf برای همه مشتریان (ترتیب پایدار بر اساس شناسه مشتری). */
function expireAll(ledger,asOf,months){
 let rows=Array.isArray(ledger)?copy(ledger):[];const entries=[];
 for(const partyId of [...new Set(rows.map(x=>x.partyId).filter(Boolean))].sort()){const r=expire(rows,partyId,asOf,months);if(r.entry&&!r.replay){entries.push(r.entry);rows=r.ledger}}
 return {ledger:rows,entries};
}
/** مانده قابل استفاده: مانده منهای امتیازی که تا امروز منقضی شده ولی هنوز ثبت نشده است. */
function availableBalance(ledger,partyId,asOf,months){return Math.max(0,balance(ledger,partyId)-(asOf&&Number(months)>0?expiringPoints(ledger,partyId,asOf,months):0))}
function summary(ledger){
 const rows=Array.isArray(ledger)?ledger:[];
 const ids=[...new Set(rows.map(x=>x.partyId).filter(Boolean))];
 const sum=(kind,f)=>rows.filter(x=>x.kind===kind).reduce((n,x)=>n+Number(f(x)||0),0);
 return {customers:ids.length,pointsIssued:sum('earn',x=>x.points),pointsReversed:-sum('reverse',x=>x.points),pointsRedeemed:-sum('redeem',x=>x.points),pointsRestored:sum('restore',x=>x.points),pointsExpired:-sum('expire',x=>x.points),breakage:-sum('expire',x=>x.value),redeemedDiscount:sum('redeem',x=>x.discount),liability:rows.reduce((n,x)=>n+Number(x.value||0),0),balances:ids.map(partyId=>({partyId,points:balance(rows,partyId),value:outstanding(rows,partyId).value}))};
}
/** کنترل ساختار ردیف دفتر امتیاز (برای اعتبارسنجی پشتیبان). */
function validRow(row){
 if(!row||!['earn','redeem','reverse','restore','expire'].includes(row.kind)||!row.partyId)return false;
 const p=Number(row.points),v=Number(row.value??0);
 if(!Number.isSafeInteger(p)||p===0||!Number.isSafeInteger(v))return false;
 return row.kind==='earn'||row.kind==='restore'?p>0&&v>=0:p<0&&v<=0;
}
const api={DEFAULT_RULES,normalizeRules,rulesOf,pointsFor,eligible,award,redeem,reverse,refundReversalPoints,restoreRedeemed,addMonths,expiringPoints,expire,expireAll,availableBalance,balance,outstanding,releaseValue,summary,validRow};
if(typeof module!=='undefined'&&module.exports)module.exports=api;
root.HesabyarRestaurantLoyalty=api;
})(typeof window!=='undefined'?window:globalThis);
