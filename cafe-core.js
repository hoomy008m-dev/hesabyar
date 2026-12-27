/* حساب‌یار کافه — هسته خالص پوسته طراحی جدید (فاز ۰ و ۱ بازطراحی).
 * بدون DOM و بدون storage: قالب‌بندی عدد/مبلغ/تاریخ با ارقام فارسی، برچسب فارسی وضعیت‌ها، پنج مقصد ناوبری،
 * دسترسی صفحه‌ها بر اساس نقش پس از ورود با PIN، خلاصه «امروز» و «سود واقعی امروز» (فروش − بهای مواد − هزینه‌ها − حقوق)
 * و محاسبه کنتراست WCAG برای آزمون توکن‌ها. همه مبالغ عدد صحیح تومان‌اند. */
(function(root){
'use strict';

const FA='۰۱۲۳۴۵۶۷۸۹';
/** تبدیل ارقام لاتین (و عربی) به فارسی؛ متن غیرعددی دست‌نخورده می‌ماند. */
function faDigits(value){return String(value??'').replace(/[0-9]/g,d=>FA[d]).replace(/[٠-٩]/g,d=>FA['٠١٢٣٤٥٦٧٨٩'.indexOf(d)])}
/** تبدیل ارقام فارسی/عربی به لاتین (برای ورودی). */
function latinDigits(value){return String(value??'').replace(/[۰-۹]/g,d=>String(FA.indexOf(d))).replace(/[٠-٩]/g,d=>String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))}
/** عدد صحیح با جداکننده «٬» و ارقام فارسی؛ منفی با علامت منفی فارسی‌خوان. */
function formatNumber(value){
 const n=Math.round(Number(value)||0),abs=Math.abs(n);
 const grouped=String(abs).replace(/\B(?=(\d{3})+(?!\d))/g,'٬');
 return (n<0?'−':'')+faDigits(grouped);
}
/** مبلغ تومان: «۱۲٬۰۰۰ تومان». */
function formatMoney(value,unit='تومان'){return formatNumber(value)+(unit?' '+unit:'')}
/** تاریخ شمسی «۱۴۰۵/۱۰/۰۵» (ورودی لاتین یا فارسی). */
function formatJalali(value){const s=latinDigits(value).trim();const m=s.match(/^(\d{4})[/-](\d{1,2})[/-](\d{1,2})$/);if(!m)return faDigits(s);return faDigits(m[1]+'/'+m[2].padStart(2,'0')+'/'+m[3].padStart(2,'0'))}
const JALALI_MONTHS=['فروردین','اردیبهشت','خرداد','تیر','مرداد','شهریور','مهر','آبان','آذر','دی','بهمن','اسفند'];
/** تاریخ خوانا «۵ دی ۱۴۰۵». */
function formatJalaliLong(value){const s=latinDigits(value).trim();const m=s.match(/^(\d{4})[/-](\d{1,2})[/-](\d{1,2})$/);if(!m)return faDigits(s);const month=JALALI_MONTHS[Number(m[2])-1];return month?faDigits(String(Number(m[3])))+' '+month+' '+faDigits(m[1]):formatJalali(s)}
/** ساعت ۲۴ساعته فارسی «۲۰:۳۰» از ISO یا Date. */
function formatTime(value){const d=value instanceof Date?value:new Date(value);if(Number.isNaN(d.getTime()))return '';return faDigits(String(d.getHours()).padStart(2,'0')+':'+String(d.getMinutes()).padStart(2,'0'))}
/** جداکننده امن کنار رقم فارسی: خط عمودی نازک به‌جای نقطه وسط. */
const SEPARATOR=' | ';

/* ---------- برچسب فارسی وضعیت‌ها ---------- */
const STATUS_LABELS=Object.freeze({
 open:'باز',draft:'پیش‌نویس',sent_to_kitchen:'ارسال به آشپزخانه',queued:'در صف',preparing:'در حال آماده‌سازی',ready:'آماده',served:'سرو شد',
 settled:'تسویه‌شده',cancelled:'لغو',canceled:'لغو',merged:'ادغام‌شده',exception:'نیازمند بررسی',void:'ابطال',comp:'مهمانی',active:'فعال',
 available:'آزاد',occupied:'اشغال',reserved:'رزرو',bill_requested:'منتظر صورت‌حساب',dirty:'نیازمند نظافت',
 pending:'منتظر تأیید',booked:'رزرو شده',accepted:'پذیرفته',rejected:'رد شد',confirmed:'تأیید شده',seated:'نشسته',no_show:'نیامد',completed:'انجام شد',
 assigned:'تعیین پیک',picked_up:'تحویل به پیک',out_for_delivery:'در مسیر',delivered:'تحویل شد',failed:'ناموفق',returned:'برگشتی',
 held:'نگهداری‌شده',applied:'اعمال‌شده',refunded:'مسترد',forfeited:'ضبط‌شده',closed:'بسته',posted:'ثبت قطعی'
});
const STATUS_TONE=Object.freeze({ready:'ok',served:'ok',settled:'ok',available:'ok',delivered:'ok',confirmed:'ok',completed:'ok',
 preparing:'warn',queued:'info',sent_to_kitchen:'info',open:'neutral',occupied:'warn',bill_requested:'danger',exception:'danger',cancelled:'neutral',reserved:'res',booked:'res',pending:'info',failed:'danger'});
function statusLabel(status){const k=String(status||'').toLowerCase();return STATUS_LABELS[k]||String(status||'')}
function statusTone(status){return STATUS_TONE[String(status||'').toLowerCase()]||'neutral'}

/* ---------- پنج مقصد و صفحه‌ها ---------- */
const DESTINATIONS=Object.freeze([
 Object.freeze({id:'today',page:'home',label:'امروز',icon:'home'}),
 Object.freeze({id:'tables',page:'floor',label:'میزها',icon:'tables'}),
 Object.freeze({id:'order',page:'orders',label:'سفارش',icon:'pos'}),
 Object.freeze({id:'kitchen',page:'kitchen',label:'آشپزخانه',icon:'kitchen'}),
 Object.freeze({id:'manage',page:'manage',label:'مدیریت',icon:'more'})
]);
/** صفحه‌های زیرمجموعه «مدیریت» با برچسب کوتاه و آیکن. */
const MANAGE_PAGES=Object.freeze([
 Object.freeze({page:'menu',label:'منو و رسپی',hint:'اقلام، منوی ست، برنامه زمانی، QR',icon:'menu'}),
 Object.freeze({page:'stock',label:'انبار و خرید',hint:'خرید، انبارگردانی، آماده‌سازی، ضایعات',icon:'box'}),
 Object.freeze({page:'customers',label:'مشتریان',hint:'فهرست مشتری‌ها، مراجعه، خرید و امتیاز',icon:'users'}),
 Object.freeze({page:'club',label:'باشگاه و تخفیف',hint:'امتیاز، کد تخفیف، کارت هدیه',icon:'star'}),
 Object.freeze({page:'people',label:'کارکنان و شیفت',hint:'PIN، نقش‌ها، انعام، صندوق و شیفت',icon:'user'}),
 Object.freeze({page:'reports',label:'گزارش و پایان روز',hint:'داشبورد، Z، چک‌لیست، مودیان',icon:'reports'}),
 Object.freeze({page:'setup',label:'تنظیمات پایه',hint:'انبار، مشتری حضوری، کالاها، حساب‌ها',icon:'settings'}),
 Object.freeze({page:'other',label:'سایر ابزارها',hint:'ابزارهای کم‌کاربرد',icon:'apps'})
]);
const DESTINATION_PAGES=new Set(DESTINATIONS.map(d=>d.page));
/** مقصد فعال برای یک صفحه: صفحه‌های غیراصلی زیر «مدیریت» هستند. */
function destinationForPage(page){const d=DESTINATIONS.find(x=>x.page===page);return d?d.id:'manage'}

/* ---------- نقش‌ها ---------- */
/** صفحه‌های مجاز هر نقش پس از ورود با PIN (مدیر همه). صفحه‌ها همان data-workspace-page هستند. */
const ROLE_PAGES=Object.freeze({
 manager:null,
 cashier:Object.freeze(['home','floor','orders','people','customers']),
 waiter:Object.freeze(['home','floor','orders']),
 barista:Object.freeze(['kitchen','orders']),
 cook:Object.freeze(['kitchen'])
});
const ROLE_HOME=Object.freeze({manager:'home',cashier:'orders',waiter:'floor',barista:'kitchen',cook:'kitchen'});
/**
 * دسترسی صفحه‌ها: اگر کنترل دسترسی فعال نیست (هیچ مدیری با PIN تعریف نشده) یا کاربری وارد نشده، همه صفحه‌ها
 * نمایش داده می‌شوند (عملیات حساس همچنان با PIN مدیر محافظت می‌شود). نقش ناشناخته فقط به صفحه سفارش می‌رسد.
 * @returns {null|string[]} null یعنی همه صفحه‌ها
 */
function allowedPages(role,enforced){
 if(!enforced||!role)return null;
 if(!Object.prototype.hasOwnProperty.call(ROLE_PAGES,role))return ['orders'];
 const pages=ROLE_PAGES[role];
 return pages?[...pages]:null;
}
function canSeePage(page,role,enforced){const allowed=allowedPages(role,enforced);return allowed===null||allowed.includes(page)}
function homePageFor(role,enforced){const allowed=allowedPages(role,enforced);if(allowed===null)return 'home';const home=ROLE_HOME[role];return allowed.includes(home)?home:allowed[0]}
/** مقصدهای نوار پایین/ستون کناری که برای نقش دیده می‌شوند؛ «مدیریت» فقط وقتی دست‌کم یک صفحه مدیریتی مجاز است. */
function visibleDestinations(role,enforced){
 const allowed=allowedPages(role,enforced);
 if(allowed===null)return DESTINATIONS.map(d=>d.id);
 return DESTINATIONS.filter(d=>d.id==='manage'?allowed.some(p=>!DESTINATION_PAGES.has(p)):allowed.includes(d.page)).map(d=>d.id);
}

/* ---------- خلاصه امروز ---------- */
const ACTIVE_ORDER=new Set(['open','sent_to_kitchen','preparing','ready','served','exception']);
const KITCHEN_ACTIVE=new Set(['queued','preparing','sent_to_kitchen']);
const sameJalali=(a,b)=>latinDigits(a).trim()===latinDigits(b).trim();
/** تاریخ کسب‌وکار ممکن است شمسی (۱۴۰۵/۱۰/۰۵) یا ISO (2026-12-26) ذخیره شده باشد. */
const sameDay=(value,jalali,iso)=>{const v=latinDigits(value).trim();if(!v)return false;return (!!jalali&&v===latinDigits(jalali).trim())||(!!iso&&v.slice(0,10)===String(iso))};
const int=v=>{const n=Math.round(Number(v)||0);return Number.isFinite(n)?n:0};
/**
 * شاخص‌های صفحه «امروز» از snapshot رستوران.
 * @param {object} snap restaurantSnapshot()
 * @param {object} opt {today:'1405/10/05', now:Date|ms, lateMinutes:number, cashCodes:string[]}
 */
function todaySummary(snap,opt={}){
 const orders=Array.isArray(snap&&snap.orders)?snap.orders:[],tables=(Array.isArray(snap&&snap.tables)?snap.tables:[]).filter(t=>t.active!==false);
 const tickets=Array.isArray(snap&&snap.tickets)?snap.tickets:[];
 const now=opt.now instanceof Date?opt.now.getTime():Number(opt.now||Date.now()),late=Math.max(1,int(opt.lateMinutes||15));
 const cashCodes=new Set((opt.cashCodes||['1001','1002']).map(String));
 const settled=orders.filter(o=>o.status==='settled'&&o.settlement&&sameDay(o.settlement.businessDate,opt.today,opt.todayIso));
 let sales=0,cash=0;for(const o of settled){sales+=int(o.settlement.total);for(const p of o.settlement.payments||[])if(cashCodes.has(String(p.cashCode))&&p.method!=='card2card')cash+=int(p.amount)}
 const active=orders.filter(o=>ACTIVE_ORDER.has(String(o.status||'')));
 const takeaway=active.filter(o=>o.serviceType&&o.serviceType!=='dine_in').length;
 const occupied=tables.filter(t=>t.status==='occupied'||t.currentOrderId).length;
 const kitchen=tickets.filter(t=>KITCHEN_ACTIVE.has(String(t.status||'')));
 const lateTickets=kitchen.filter(t=>{const at=Date.parse(t.createdAt||t.sentAt||'');return Number.isFinite(at)&&now-at>late*60000});
 return {sales,invoiceCount:settled.length,average:settled.length?Math.round(sales/settled.length):0,cash,openOrders:active.length,takeawayOpen:takeaway,
  occupiedTables:occupied,totalTables:tables.length,kitchenActive:kitchen.length,lateTickets:lateTickets.length,
  activeOrders:active.slice().reverse().slice(0,8).map(o=>({id:o.id,number:o.number,tableName:o.tableName||'',serviceType:o.serviceType,status:o.status,covers:o.covers||0,waiterName:o.waiterName||''}))};
}

/**
 * سود واقعی امروز = فروش خالص (بدون مالیات) − بهای مواد مصرفی − هزینه‌های ثبت‌شده امروز − سهم حقوق امروز.
 * - فروش و بهای مواد از تسویه سفارش‌های امروز (settlement.total − tax و settlement.foodCost).
 * - هزینه‌ها: سندهای دفتر کل با تاریخ امروز روی حساب‌های نوع «هزینه»، به‌جز ۵۱۰۲ (بهای تمام‌شده که در بهای مواد آمده)
 *   و ۵۱۰۱ (حقوق که جداگانه حساب می‌شود). ضایعات (۵۱۰۴) و کسری انبار (۵۱۰۵) هزینه واقعی‌اند و می‌آیند.
 * - سهم حقوق امروز: جمع حقوق پایه ماهانه کارکنان فعال ÷ ۳۰ (برآورد روزانه، گرد به پایین).
 */
function realProfitToday(input={}){
 const today=input.today||'',todayIso=String(input.todayIso||'');
 const orders=Array.isArray(input.orders)?input.orders:[];
 let netSales=0,foodCost=0,count=0;
 for(const o of orders){if(o.status!=='settled'||!o.settlement||!sameDay(o.settlement.businessDate,today,todayIso))continue;count++;netSales+=int(o.settlement.total)-int(o.settlement.tax);foodCost+=int(o.settlement.foodCost)}
 const types=new Map((Array.isArray(input.chartAccounts)?input.chartAccounts:[]).map(a=>[String(a.code),a.type]));
 const excluded=new Set(['5101','5102']);
 let expenses=0;
 for(const v of Array.isArray(input.journalEntries)?input.journalEntries:[]){
  if(!todayIso||String(v.date||'').slice(0,10)!==todayIso||v.status==='void'||v.reversed===true)continue;
  for(const l of v.lines||[]){const code=String(l.accountCode);if(excluded.has(code))continue;const type=types.get(code)||(/^5/.test(code)?'expense':'');if(type!=='expense')continue;expenses+=int(l.debit)-int(l.credit)}
 }
 const monthlyPayroll=(Array.isArray(input.employees)?input.employees:[]).filter(e=>e&&e.active!==false).reduce((n,e)=>n+int(e.baseSalary),0);
 const payroll=Math.floor(monthlyPayroll/30);
 const profit=netSales-foodCost-expenses-payroll;
 return {netSales,foodCost,expenses,payroll,monthlyPayroll,profit,orderCount:count,margin:netSales>0?Math.round(profit*1000/netSales)/10:0};
}

/** فهرست مشتریان برای هاب مدیریت (مرتب بر اساس آخرین مراجعه، سپس جمع خرید). */
function customerRows(parties,orders,loyaltyBalance){
 const rows=[];const bal=typeof loyaltyBalance==='function'?loyaltyBalance:()=>0;
 for(const p of Array.isArray(parties)?parties:[]){
  if(!p||!['customer','both'].includes(p.type)||p.active===false)continue;
  const own=(orders||[]).filter(o=>o.partyId===p.id&&o.status==='settled'&&o.settlement);
  const spend=own.reduce((n,o)=>n+int(o.settlement.total),0);
  const last=own.map(o=>latinDigits(o.settlement.businessDate||'')).sort().pop()||'';
  rows.push({id:p.id,name:p.name||'',phone:p.phone||'',visits:own.length,spend,lastVisit:last,points:int(bal(p.id))});
 }
 return rows.sort((a,b)=>String(b.lastVisit).localeCompare(String(a.lastVisit))||b.spend-a.spend||String(a.name).localeCompare(String(b.name),'fa'));
}

/* ---------- قفل ارسال ---------- */
/** همان قفل فرم‌های اصلی رستوران (#237/#238/#239) برای دکمه‌های کافه: تا پایان ذخیره کلیک دوباره نادیده گرفته می‌شود،
 * دکمه‌ها غیرفعال و aria-busy می‌شوند و در پایان (موفق یا ناموفق) به حالت قبل برمی‌گردند. خود قفل DOM نمی‌سازد. */
function createSubmitLock(){
 let pending=false;
 return Object.freeze({
  isPending(){return pending},
  async run(targets,fn){
   if(pending)return undefined;
   pending=true;
   const els=(Array.isArray(targets)?targets:[targets]).filter(Boolean);
   const prev=els.map(el=>({el,disabled:!!el.disabled,busy:typeof el.getAttribute==='function'?el.getAttribute('aria-busy'):null}));
   for(const p of prev){p.el.disabled=true;if(typeof p.el.setAttribute==='function')p.el.setAttribute('aria-busy','true')}
   try{return await fn()}
   finally{pending=false;for(const p of prev){p.el.disabled=p.disabled;if(p.busy===null||p.busy===undefined){if(typeof p.el.removeAttribute==='function')p.el.removeAttribute('aria-busy')}else if(typeof p.el.setAttribute==='function')p.el.setAttribute('aria-busy',p.busy)}}
  }
 });
}

/* ---------- کنتراست WCAG ---------- */
function luminance(hex){const h=String(hex).replace('#','');const full=h.length===3?h.split('').map(c=>c+c).join(''):h;const rgb=[0,2,4].map(i=>parseInt(full.slice(i,i+2),16)/255).map(c=>c<=0.03928?c/12.92:Math.pow((c+0.055)/1.055,2.4));return 0.2126*rgb[0]+0.7152*rgb[1]+0.0722*rgb[2]}
function contrastRatio(a,b){const la=luminance(a),lb=luminance(b);const hi=Math.max(la,lb),lo=Math.min(la,lb);return Math.round((hi+0.05)/(lo+0.05)*100)/100}

const api=Object.freeze({faDigits,latinDigits,formatNumber,formatMoney,formatJalali,formatJalaliLong,formatTime,SEPARATOR,STATUS_LABELS,statusLabel,statusTone,
 DESTINATIONS,MANAGE_PAGES,destinationForPage,ROLE_PAGES,ROLE_HOME,allowedPages,canSeePage,homePageFor,visibleDestinations,todaySummary,realProfitToday,customerRows,luminance,contrastRatio,createSubmitLock});
root.HesabyarCafeCore=api;
if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
