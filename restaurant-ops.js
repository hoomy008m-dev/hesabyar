/* بسته کافه و رستوران حساب‌یار — فاز دوم: منطق خالص دامنه (بدون storage، بدون دفتر کل یا انبار موازی).
 * تقسیم صورت‌حساب بین مهمانان، برنامه برگشت از فروش، ضایعات، منوی افزودنی‌دار، انعام و گزارش پیشخدمت،
 * رزرو میز با کنترل تداخل و تابلوی آشپزخانه (KDS). همه مبالغ عدد صحیح (تومان) و تخصیص باقیمانده‌ها
 * با HesabyarMoney.allocate (بزرگ‌ترین باقیمانده، سپس ترتیب) قطعی است. ثبت سند و انبار در business-operations.js است. */
(function(root){
'use strict';
const Money=root.HesabyarMoney||(typeof require==='function'?require('./domain/money.js'):null);
if(!Money)throw Error('HesabyarMoney پیش از ماژول عملیات رستوران بارگذاری نشده است.');
const Core=root.HesabyarRestaurantCore||(typeof require==='function'?require('./restaurant-core.js'):null);
if(!Core)throw Error('restaurant-core.js پیش از ماژول عملیات رستوران بارگذاری نشده است.');

const copy=v=>JSON.parse(JSON.stringify(v));
const clean=(v,n)=>String(v??'').trim().slice(0,n);
const isMoney=v=>Number.isSafeInteger(v)&&v>=0;
const round3=n=>Math.round(n*1000)/1000;
const milli=q=>{const m=Math.round(Number(q)*1000);if(!Number.isSafeInteger(m)||m<=0||Math.abs(m-Number(q)*1000)>1e-6)throw Error('مقدار باید مثبت و حداکثر با سه رقم اعشار باشد.');return m};
const digits=s=>String(s??'').replace(/[۰-۹]/g,d=>'۰۱۲۳۴۵۶۷۸۹'.indexOf(d)).replace(/[٠-٩]/g,d=>'٠١٢٣٤٥٦٧٨٩'.indexOf(d));

/* ---------- قیمت‌گذاری ردیف فاکتور با مبلغ خالص هدف ---------- */
/** ردیف فاکتور هسته (calcLine: پایه=round(تعداد×فی)) که خالص آن دقیقاً target شود؛ کسری با تخفیف ردیف جبران می‌شود. */
function invoiceLineForNet(goodsId,qm,unitPrice,target){
 if(!Number.isSafeInteger(qm)||qm<=0)throw Error('مقدار ردیف معتبر نیست.');
 if(!isMoney(target))throw Error('مبلغ خالص ردیف معتبر نیست.');
 const q=qm/1000;let u=Number(unitPrice)||0,base=Math.round(q*u);
 if(base<target){u=Math.ceil(target/q);base=Math.round(q*u);while(base<target){u++;base=Math.round(q*u)}}
 if(!Number.isSafeInteger(u)||!Number.isSafeInteger(base))throw Error('مبلغ ردیف از محدوده امن خارج است.');
 return {goodsId,quantity:q,unitPrice:u,discount:base-target};
}
const taxOf=(net,rate)=>Math.round(net*Number(rate||0)/100);
/**
 * مالیات کل یک ردیف (یا حق سرویس/ارسال) بین سهم‌ها با «بزرگ‌ترین باقیمانده» قطعی پخش می‌شود: هر سهم کف مالیات دقیق خود
 * را می‌گیرد و واحدهای باقیمانده به بزرگ‌ترین کسرها (در تساوی، سهم با اندیس کمتر) داده می‌شود. جمع دقیقاً total است و
 * اختلاف هر سهم با فرمول گرد کردن فاکتور هسته (taxOf) حداکثر یک تومان است که در taxRoundingAdjustment ردیف فاکتور می‌نشیند.
 */
function allocateTax(total,nets,rate){
 const r=Number(rate||0);
 if(!isMoney(total))throw Error('مالیات قابل تقسیم معتبر نیست.');
 if(!nets.length){if(total)throw Error('مالیات بدون سهم قابل تقسیم نیست.');return []}
 if(!r){if(total)throw Error('مالیات برای نرخ صفر معتبر نیست.');return nets.map(()=>({tax:0,adjustment:0}))}
 const bp=Math.round(r*100);if(Math.abs(bp-r*100)>1e-6)throw Error('نرخ مالیات حداکثر با دو رقم اعشار پشتیبانی می‌شود.');
 const parts=nets.map((net,i)=>{if(!isMoney(net))throw Error('مبلغ خالص سهم معتبر نیست.');const num=BigInt(net)*BigInt(bp);return {i,floor:Number(num/10000n),rem:Number(num%10000n)}});
 let need=total-parts.reduce((n,p)=>n+p.floor,0);
 if(need<0||need>parts.length)throw Error('تقسیم مالیات بین مهمانان ممکن نیست؛ تقسیم متوقف شد.');
 const order=parts.slice().sort((a,b)=>b.rem-a.rem||a.i-b.i);const tax=parts.map(p=>p.floor);
 for(const p of order){if(!need)break;tax[p.i]++;need--}
 return tax.map((t,i)=>{const adjustment=t-taxOf(nets[i],r);if(adjustment<-1||adjustment>1)throw Error('اختلاف گرد کردن مالیات سهم بیش از یک واحد است؛ تقسیم متوقف شد.');return {tax:t,adjustment}});
}

/* ---------- تقسیم صورت‌حساب بین مهمانان ---------- */
/**
 * spec: {mode:'equal',guests:N} یا {mode:'items',guests:N,assignments:[{lineIndex,guest,quantity}]}.
 * خالص هر ردیف (پس از تخفیف ردیف و سفارش) با Money.allocate به نسبت سهم مقدار (هزارم واحد) بین مهمانان پخش می‌شود؛
 * حق سرویس و هزینه ارسال به نسبت خالص هر مهمان. مالیات هر ردیف صورت‌حساب (و مالیات حق سرویس/ارسال) با allocateTax
 * بین سهم‌ها پخش می‌شود، پس جمع مالیات فاکتورهای مهمانان دقیقاً برابر مالیات صورت‌حساب واحد و taxRoundingDelta همیشه صفر است.
 */
function splitBill(order,bill,spec,rates={}){
 if(!order||!bill||!Array.isArray(bill.lines))throw Error('سفارش یا صورت‌حساب برای تقسیم معتبر نیست.');
 const N=Number(spec&&spec.guests);
 if(!Number.isInteger(N)||N<2||N>30)throw Error('تعداد مهمانان برای تقسیم باید بین ۲ تا ۳۰ باشد.');
 const mode=spec.mode==='items'?'items':spec.mode==='equal'?'equal':null;
 if(!mode)throw Error('روش تقسیم صورت‌حساب معتبر نیست.');
 const rows=bill.lines.filter(r=>r.state!=='void');
 if(!rows.length)throw Error('قلم قابل تقسیمی در سفارش نیست.');
 const shares=new Map();
 if(mode==='equal'){for(const r of rows)shares.set(r.index,Money.allocate(milli(r.quantity),Array(N).fill(1)))}
 else{
  const list=Array.isArray(spec.assignments)?spec.assignments:[];
  for(const r of rows)shares.set(r.index,Array(N).fill(0));
  for(const a of list){
   const index=Number(a.lineIndex),guest=Number(a.guest),q=Number(a.quantity);
   if(!shares.has(index))throw Error('قلم انتخاب‌شده برای تقسیم در سفارش نیست یا ابطال شده است.');
   if(!Number.isInteger(guest)||guest<1||guest>N)throw Error('شماره مهمان باید بین ۱ تا '+N+' باشد.');
   if(!q)continue;
   const arr=shares.get(index);arr[guest-1]+=milli(q);
  }
  for(const r of rows){const total=shares.get(r.index).reduce((n,x)=>n+x,0);if(total!==milli(r.quantity))throw Error('مقدار تقسیم‌شده قلم «'+r.name+'» ('+round3(total/1000)+') با مقدار سفارش ('+r.quantity+') برابر نیست.')}
 }
 const guests=Array.from({length:N},(_,i)=>({guest:i+1,lines:[],net:0,tax:0,serviceCharge:0,serviceTax:0,deliveryFee:0,deliveryTax:0,total:0}));
 for(const r of rows){
  const qms=shares.get(r.index);
  const nets=r.state==='active'?Money.allocate(r.net,qms):qms.map(()=>0);
  const holders=qms.map((qm,g)=>qm?g:-1).filter(g=>g>=0);
  const taxes=r.state==='active'?allocateTax(r.tax,holders.map(g=>nets[g]),r.taxRate):holders.map(()=>({tax:0,adjustment:0}));
  qms.forEach((qm,g)=>{
   if(!qm)return;
   const net=nets[g],share=taxes[holders.indexOf(g)];
   const inv=r.state==='comp'?{goodsId:r.goodsId,quantity:qm/1000,unitPrice:0,discount:0}:invoiceLineForNet(r.goodsId,qm,r.unitPrice,net);
   if(share.adjustment)inv.taxRoundingAdjustment=share.adjustment;
   const tax=share.tax;
   guests[g].lines.push({lineIndex:r.index,goodsId:r.goodsId,name:r.name,state:r.state,quantity:qm/1000,net,tax,invoiceLine:inv});
   guests[g].net=Money.add(guests[g].net,net);guests[g].tax=Money.add(guests[g].tax,tax);
  });
 }
 const empty=guests.find(g=>!g.lines.length);
 if(empty)throw Error('مهمان '+empty.guest+' هیچ قلمی ندارد؛ هر مهمان باید حداقل یک قلم داشته باشد.');
 const weights=guests.map(g=>g.net),anyNet=weights.some(w=>w>0);
 const spread=(amount)=>amount?(anyNet?Money.allocate(amount,weights):Money.allocate(amount,Array(N).fill(1))):Array(N).fill(0);
 const service=spread(bill.serviceCharge||0),delivery=spread(bill.deliveryFee||0);
 const sTax=allocateTax(bill.serviceTax||0,service,rates.serviceTaxRate),dTax=allocateTax(bill.deliveryTax||0,delivery,rates.deliveryTaxRate);
 guests.forEach((g,i)=>{
  g.serviceCharge=service[i];g.serviceTax=sTax[i].tax;g.serviceTaxAdjustment=sTax[i].adjustment;
  g.deliveryFee=delivery[i];g.deliveryTax=dTax[i].tax;g.deliveryTaxAdjustment=dTax[i].adjustment;
  g.tax=Money.sum([g.tax,g.serviceTax,g.deliveryTax]);
  g.total=Money.sum([g.net,g.serviceCharge,g.deliveryFee,g.tax]);
 });
 const total=Money.sum(guests.map(g=>g.total));
 const net=Money.sum(guests.map(g=>g.net));
 if(net!==Money.sub(bill.afterDiscount,0))throw Error('جمع خالص سهم مهمانان با صورت‌حساب برابر نیست؛ تقسیم متوقف شد.');
 const tax=Money.sum(guests.map(g=>g.tax));
 if(tax!==bill.tax||total!==bill.total)throw Error('جمع مالیات یا مبلغ سهم مهمانان با صورت‌حساب برابر نیست؛ تقسیم متوقف شد.');
 return {mode,guestCount:N,guests,total,billTotal:bill.total,taxRoundingDelta:total-bill.total};
}
/**
 * امتیاز باشگاه روی صورت‌حساب تقسیم‌شده: تقسیم روی صورت‌حساب «بدون» تخفیف امتیاز انجام شده (split) و کل تخفیف امتیاز
 * فقط روی فاکتور مهمانی می‌نشیند که امتیاز را استفاده کرده است. تخفیف بین ردیف‌های فعال همان مهمان به نسبت خالص با
 * Money.allocate پخش و مالیات ردیف دوباره (با همان تعدیل گرد کردن) محاسبه می‌شود؛ حق سرویس کل برابر صورت‌حساب با امتیاز
 * (loyaltyBill) می‌شود و کاهش آن ابتدا از سهم همان مهمان برداشته می‌شود؛ مالیات حق سرویس دوباره با allocateTax پخش می‌شود.
 * اختلاف گرد کردن احتمالی با صورت‌حساب واحد در taxRoundingDelta نشان داده می‌شود.
 */
function applyGuestLoyalty(split,loyaltyBill,guestNo,amount,rates={}){
 const L=Number(amount),k=Number(guestNo);
 if(!split||!Array.isArray(split.guests))throw Error('تقسیم صورت‌حساب معتبر نیست.');
 if(!isMoney(L))throw Error('تخفیف امتیاز معتبر نیست.');
 const out=copy(split);if(!L)return out;
 const g=out.guests.find(x=>x.guest===k);if(!g)throw Error('مهمان استفاده‌کننده از امتیاز در تقسیم نیست.');
 const rows=g.lines.filter(l=>l.state==='active'&&l.net>0);
 const base=Money.sum(rows.map(l=>l.net));
 if(L>base)throw Error('ارزش امتیاز ('+L+') از سهم اقلام مهمان '+k+' ('+base+') بیشتر است؛ مهمان دیگری را انتخاب کن یا امتیاز کمتری استفاده کن.');
 const rateOf=l=>{const b=(loyaltyBill.lines||[]).find(x=>x.index===l.lineIndex);return Number(b&&b.taxRate||0)};
 const alloc=Money.allocate(L,rows.map(l=>l.net));
 rows.forEach((l,i)=>{
  const net=l.net-alloc[i],qm=milli(l.quantity),adj=Number(l.invoiceLine.taxRoundingAdjustment||0);
  const inv=invoiceLineForNet(l.goodsId,qm,l.invoiceLine.unitPrice,net);
  let tax=taxOf(net,rateOf(l))+adj,keep=adj;if(tax<0||!net){tax=taxOf(net,rateOf(l));keep=0}
  if(keep)inv.taxRoundingAdjustment=keep;
  l.loyaltyDiscount=alloc[i];l.net=net;l.tax=tax;l.invoiceLine=inv;
 });
 g.loyaltyDiscount=L;
 // حق سرویس: جمع کل برابر صورت‌حساب با امتیاز؛ کاهش ابتدا از سهم مهمان استفاده‌کننده
 const target=Number(loyaltyBill.serviceCharge||0),current=Money.sum(out.guests.map(x=>x.serviceCharge));
 let cut=current-target;
 if(cut<0)throw Error('حق سرویس صورت‌حساب با امتیاز معتبر نیست.');
 const order=[g,...out.guests.filter(x=>x!==g)];
 for(const x of order){if(!cut)break;const c=Math.min(cut,x.serviceCharge);x.serviceCharge-=c;cut-=c}
 const sTax=allocateTax(Number(loyaltyBill.serviceTax||0),out.guests.map(x=>x.serviceCharge),rates.serviceTaxRate);
 out.guests.forEach((x,i)=>{
  x.serviceTax=sTax[i].tax;x.serviceTaxAdjustment=sTax[i].adjustment;
  x.net=Money.sum(x.lines.map(l=>l.net));
  x.tax=Money.sum([Money.sum(x.lines.map(l=>l.tax)),x.serviceTax,x.deliveryTax]);
  x.total=Money.sum([x.net,x.serviceCharge,x.deliveryFee,x.tax]);
 });
 out.total=Money.sum(out.guests.map(x=>x.total));out.billTotal=loyaltyBill.total;out.taxRoundingDelta=out.total-loyaltyBill.total;
 out.loyaltyGuest=k;out.loyaltyDiscount=L;
 return out;
}
/** ردیف‌های فاکتور هسته برای یک مهمان (به‌اضافه ردیف خدمت حق سرویس/ارسال). */
function guestInvoiceLines(guest,refs={}){
 const lines=guest.lines.map(l=>copy(l.invoiceLine));
 if(guest.serviceCharge>0){if(!refs.serviceGoodsId)throw Error('کالای خدمت «حق سرویس» تعریف نشده است.');lines.push({goodsId:refs.serviceGoodsId,quantity:1,unitPrice:guest.serviceCharge,discount:0,...(guest.serviceTaxAdjustment?{taxRoundingAdjustment:guest.serviceTaxAdjustment}:{})})}
 if(guest.deliveryFee>0){if(!refs.deliveryGoodsId)throw Error('کالای خدمت «هزینه ارسال» تعریف نشده است.');lines.push({goodsId:refs.deliveryGoodsId,quantity:1,unitPrice:guest.deliveryFee,discount:0,...(guest.deliveryTaxAdjustment?{taxRoundingAdjustment:guest.deliveryTaxAdjustment}:{})})}
 return lines;
}

/* ---------- برگشت از فروش ---------- */
/**
 * برنامه برگشت از یک فاکتور فروش: request=[{invoiceLineIndex,quantity}]. خالص برگشت به‌صورت تجمعی محاسبه می‌شود
 * (هدف تجمعی = خالص اصلی × مقدار تجمعی/مقدار اصلی؛ در برگشت کامل دقیقاً برابر خالص اصلی) تا جمع برگشت‌های جزئی
 * هرگز از فاکتور اصلی بیشتر نشود. priorQty: نقشه invoiceLineIndex → هزارم واحدِ قبلاً برگشت‌شده.
 */
function refundPlan(invoice,request,priorQty={}){
 if(!invoice||invoice.type!=='sale'||!Array.isArray(invoice.lines))throw Error('فاکتور فروش اصلی برای برگشت معتبر نیست.');
 const list=Array.isArray(request)?request:[];
 const merged=new Map();
 for(const r of list){const index=Number(r&&r.invoiceLineIndex),q=Number(r&&r.quantity);if(!Number.isSafeInteger(index)||index<0||!invoice.lines[index])throw Error('ردیف فاکتور برای برگشت معتبر نیست.');if(!Number.isFinite(q)||q<=0)throw Error('مقدار برگشت باید عددی مثبت باشد.');const qm=milli(q),next=(merged.get(index)||0)+qm;if(!Number.isSafeInteger(next))throw Error('مقدار برگشت از محدوده مجاز بیشتر است.');merged.set(index,next)}
 if(!merged.size)throw Error('حداقل یک قلم و مقدار برای برگشت انتخاب کن.');
 const lines=[],details=[];
 for(const [index,qm] of [...merged].sort((a,b)=>a[0]-b[0])){
  const src=invoice.lines[index],Qm=milli(src.baseQuantity??src.quantity),rawDone=priorQty&&priorQty[index]!==undefined?Number(priorQty[index]):0;
  if(!Number.isSafeInteger(rawDone)||rawDone<0||rawDone>Qm)throw Error('مقدار برگشت‌های قبلی برای «'+(src.name||src.goodsId)+'» معتبر نیست.');
  const done=rawDone,cum=done+qm;
  if(!Number.isSafeInteger(cum)||cum>Qm)throw Error('مقدار برگشت «'+(src.name||src.goodsId)+'» بیش از مقدار باقیمانده فاکتور است (باقیمانده '+round3((Qm-done)/1000)+').');
  const net=Number(src.net||0),target=c=>c===Qm?net:Money.mulRatio(net,c,Qm);
  const lineNet=target(cum)-target(done);
  const unitPrice=Number(src.unitPrice||0)*(src.unitFactor&&src.unitFactor!==1?1/src.unitFactor:1);
  const inv=invoiceLineForNet(src.goodsId,qm,Math.round(unitPrice),lineNet);
  /* برگشت کامل ردیفی که در تقسیم صورت‌حساب تعدیل گرد کردن مالیات گرفته، همان تعدیل را می‌برد تا مالیات برگشتی دقیقاً برابر مالیات اصلی شود. */
  const adj=cum===Qm&&!done&&[-1,1].includes(Number(src.taxRoundingAdjustment))?Number(src.taxRoundingAdjustment):0;
  if(adj)inv.taxRoundingAdjustment=adj;
  lines.push(inv);
  details.push({invoiceLineIndex:index,goodsId:src.goodsId,name:src.name||'',kind:src.kind||'goods',quantity:qm/1000,quantityMilli:qm,net:lineNet,tax:taxOf(lineNet,src.taxRate)+adj,full:cum===Qm});
 }
 const net=Money.sum(details.map(d=>d.net)),tax=Money.sum(details.map(d=>d.tax));
 return {lines,details,net,tax,total:Money.add(net,tax)};
}
/** مقدار باقیمانده قابل برگشت هر ردیف فاکتور (هزارم واحد) با کسر برگشت‌های قبلی ثبت‌شده روی سفارش. */
function refundedMilli(refunds,invoiceId){
 const out={};for(const r of refunds||[]){if(r.sourceInvoiceId!==invoiceId||r.status==='failed')continue;for(const l of r.lines||[])out[l.invoiceLineIndex]=(out[l.invoiceLineIndex]||0)+Number(l.quantityMilli||milli(l.quantity))}
 return out;
}

/* ---------- ضایعات ---------- */
const WASTE_REASONS=Object.freeze({void_prepared:'ابطال پس از آماده‌سازی',spoilage:'فساد / تاریخ گذشته',spill:'ریختن / شکستن',quality:'کیفیت نامناسب',refund:'برگشت غذای مصرف‌شده',other:'سایر'});
/** اقلام ضایعات یک قلم سفارش: برای قلم دستوردار مواد اولیه (دستور + افزودنی‌ها)، برای قلم ساده خود کالا (+ مواد افزودنی). */
function wasteItemsForLine(line,composition,quantity){
 const q=Number(quantity===undefined?line.quantity:quantity);milli(q);
 const out=new Map();const add=(goodsId,name,qty)=>{const v=round3(qty);if(!(v>0))return;const row=out.get(goodsId)||{goodsId,name:name||'',quantity:0};row.quantity=round3(row.quantity+v);out.set(goodsId,row)};
 if(!composition||!composition.hasRecipe)add(line.goodsId,line.name,q);
 for(const p of (composition&&composition.perUnit)||[])add(p.goodsId,p.name,p.quantity*q);
 const items=[...out.values()];
 if(!items.length)throw Error('برای این قلم ماده‌ای جهت ثبت ضایعات پیدا نشد.');
 return items;
}
function normalizeManualWaste(d){
 const goodsId=clean(d&&d.goodsId,80),warehouseId=clean(d&&d.warehouseId,80);
 if(!goodsId)throw Error('ماده یا کالای ضایع‌شده را انتخاب کن.');
 if(!warehouseId)throw Error('انبار ضایعات را انتخاب کن.');
 const quantity=Core.validQuantity(d.quantity);
 const reasonCode=WASTE_REASONS[d.reasonCode]?d.reasonCode:'other';
 const note=clean(d.note,240);
 if(reasonCode==='other'&&note.length<3)throw Error('برای ضایعات «سایر» توضیح (حداقل ۳ نویسه) الزامی است.');
 return {goodsId,warehouseId,quantity,reasonCode,note};
}

/* ---------- منو: دسته، موجود/ناموجود (86) و افزودنی ---------- */
function normalizeMenuModifiers(list,goodExists){
 const items=Core.normalizeModifierItems(list);
 if(typeof goodExists==='function')for(const m of items)for(const ing of m.ingredients)if(!goodExists(ing.goodsId))throw Error('ماده اولیه افزودنی «'+m.name+'» کالای انبارپذیر فعال نیست.');
 return items.map((m,i)=>({...m,id:clean(m.id,80)||('mod-'+(i+1))}));
}
/** افزودنی‌های انتخاب‌شده سفارش فقط از تعریف منو (قیمت و مصرف از منو خوانده می‌شود، نه از ورودی کاربر). */
function resolveModifierSelection(menuRow,selected){
 const ids=(Array.isArray(selected)?selected:[]).map(x=>String(x&&typeof x==='object'?x.id:x));
 if(!ids.length)return [];
 const defs=(menuRow&&menuRow.modifiers)||[];
 return ids.map(id=>{const def=defs.find(m=>m.id===id||m.name===id);if(!def)throw Error('افزودنی انتخاب‌شده در منوی این قلم تعریف نشده است.');return copy(def)});
}
function assertOrderable(menuRow,name){if(menuRow&&menuRow.available===false)throw Error('«'+(name||'این قلم')+'» فعلاً ناموجود (۸۶) است و قابل سفارش نیست.')}
function groupMenuByCategory(rows){const map=new Map();for(const r of rows||[]){const c=r.category||'منو';if(!map.has(c))map.set(c,[]);map.get(c).push(r)}return [...map].map(([category,items])=>({category,items}))}

/* ---------- انعام و پیشخدمت ---------- */
function normalizeTip(tip,isValidAccount,isCashBox){
 if(!tip)return null;
 const amount=Core.toMoney(tip.amount||0,'مبلغ انعام');if(!amount)return null;
 const cashCode=clean(tip.cashCode,20);if(!cashCode)throw Error('حساب دریافت انعام را انتخاب کن.');
 if(typeof isValidAccount==='function'&&!isValidAccount(cashCode))throw Error('حساب دریافت انعام '+cashCode+' صندوق یا بانک فعال نیست.');
 const method=typeof isCashBox==='function'?(isCashBox(cashCode)?'cash':'card'):(['1001','1002'].includes(cashCode)?'cash':'card');
 return {amount,cashCode,method};
}
function waiterReport(orders,tips,range={},names={}){
 const from=String(range.from||''),to=String(range.to||'');
 const inRange=d=>(!from||d>=from)&&(!to||d<=to);
 const map=new Map();const row=id=>{const key=id||'';if(!map.has(key))map.set(key,{waiterId:key||null,name:key?(names[key]||key):'بدون پیشخدمت',orderCount:0,sales:0,netSales:0,tips:0,tipsCash:0,tipsCard:0,tipsPaidOut:0});return map.get(key)};
 for(const o of orders||[]){if(o.status!=='settled'||!o.settlement||!inRange(o.settlement.businessDate))continue;const r=row(o.waiterId);r.orderCount++;r.sales=Money.add(r.sales,Number(o.settlement.total||0));r.netSales=Money.add(r.netSales,Money.sub(Number(o.settlement.total||0),Number(o.settlement.tax||0)))}
 for(const t of tips||[]){if(!inRange(t.date))continue;const r=row(t.waiterId);if(t.kind==='pool_out'||t.kind==='pool_in')continue;if(t.kind==='payout'){r.tipsPaidOut=Money.add(r.tipsPaidOut,t.amount);continue}r.tips=Money.add(r.tips,t.amount);if(t.method==='cash')r.tipsCash=Money.add(r.tipsCash,t.amount);else r.tipsCard=Money.add(r.tipsCard,t.amount)}
 return [...map.values()].sort((a,b)=>b.sales-a.sales||String(a.name).localeCompare(String(b.name)));
}
/** مانده انعام پرداختنی هر پیشخدمت (دریافت‌ها منهای پرداخت‌ها). */
/** مانده انعام هر نفر: انعام دریافتی + سهم صندوق انعام − پرداخت − سهم واگذارشده به صندوق انعام. */
function tipBalance(tips,waiterId){return (tips||[]).filter(t=>(t.waiterId||null)===(waiterId||null)).reduce((n,t)=>t.kind==='payout'||t.kind==='pool_out'?n-t.amount:n+t.amount,0)}
/** گردش نقدی انعام برای گزارش شیفت صندوق (دریافت مثبت، پرداخت منفی). */
function tipCashMovements(tips){return (tips||[]).filter(t=>t.kind==='tip'||t.kind==='payout'||!t.kind).map(t=>({cashCode:t.cashCode,amount:t.kind==='payout'?-t.amount:t.amount,createdAt:t.createdAt,kind:'restaurant-tip'}))}

/* ---------- رزرو میز ---------- */
const RESERVATION_STATUS=Object.freeze({booked:'رزرو شده',confirmed:'تأیید شده',seated:'نشسته',cancelled:'لغو شده',no_show:'نیامد'});
const RES_ACTIVE=new Set(['booked','confirmed','seated']);
const RES_TRANSITIONS=Object.freeze({booked:['confirmed','seated','cancelled','no_show'],confirmed:['seated','cancelled','no_show'],seated:[],cancelled:[],no_show:[]});
const toMinutes=t=>{const m=/^(\d{1,2}):(\d{2})$/.exec(digits(t).trim());if(!m)return NaN;const h=Number(m[1]),mi=Number(m[2]);return h<24&&mi<60?h*60+mi:NaN};
function normalizeReservation(d,tables){
 const date=clean(d&&d.date,10);
 if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Number.isFinite(Date.parse(date+'T12:00:00Z')))throw Error('تاریخ رزرو معتبر نیست.');
 const start=toMinutes(d.time);if(!Number.isFinite(start))throw Error('ساعت رزرو باید به شکل ۲۰:۳۰ باشد.');
 const time=String(Math.floor(start/60)).padStart(2,'0')+':'+String(start%60).padStart(2,'0');
 const duration=Number(d.durationMinutes===undefined||d.durationMinutes===''?90:digits(d.durationMinutes));
 if(!Number.isInteger(duration)||duration<15||duration>480)throw Error('مدت رزرو باید بین ۱۵ تا ۴۸۰ دقیقه باشد.');
 const partySize=Number(digits(d.partySize));if(!Number.isInteger(partySize)||partySize<1||partySize>100)throw Error('تعداد نفرات رزرو باید بین ۱ تا ۱۰۰ باشد.');
 const name=clean(d.name,120);if(name.length<2)throw Error('نام رزروکننده را وارد کن.');
 const phone=digits(d.phone).replace(/[\s\-+()]/g,'');if(!/^\d{7,15}$/.test(phone))throw Error('شماره تماس رزرو معتبر نیست.');
 const tableId=d.tableId?clean(d.tableId,80):null;
 if(tableId){const t=(tables||[]).find(x=>x.id===tableId&&x.active!==false);if(!t)throw Error('میز رزرو معتبر نیست.');if(Number(t.seats)&&partySize>Number(t.seats))throw Error('ظرفیت '+t.name+' ('+t.seats+' نفر) برای '+partySize+' نفر کافی نیست.')}
 return {date,time,durationMinutes:duration,partySize,name,phone,tableId,note:clean(d.note,240)};
}
const window_=r=>{const s=toMinutes(r.time);return [s,s+Number(r.durationMinutes||90)]};
/** تداخل: همان میز، همان تاریخ، بازه‌های [شروع، پایان) هم‌پوشان و رزرو فعال. */
function reservationConflicts(list,candidate,excludeId){
 if(!candidate.tableId)return [];
 const [s,e]=window_(candidate);
 return (list||[]).filter(r=>r.id!==excludeId&&r.tableId===candidate.tableId&&r.date===candidate.date&&RES_ACTIVE.has(r.status)&&(()=>{const [rs,re]=window_(r);return s<re&&rs<e})());
}
function transitionReservation(r,status){
 if(!r)throw Error('رزرو پیدا نشد.');
 if(!RESERVATION_STATUS[status])throw Error('وضعیت رزرو معتبر نیست.');
 if(!(RES_TRANSITIONS[r.status]||[]).includes(status))throw Error('تغییر وضعیت رزرو از «'+RESERVATION_STATUS[r.status]+'» به «'+RESERVATION_STATUS[status]+'» مجاز نیست.');
 return status;
}

/* ---------- تابلوی آشپزخانه (KDS) ---------- */
function elapsedLabel(seconds){const s=Math.max(0,Math.floor(Number(seconds)||0)),h=Math.floor(s/3600),m=Math.floor((s%3600)/60),r=s%60;return (h?h+':'+String(m).padStart(2,'0'):String(m))+':'+String(r).padStart(2,'0')}
function kdsBoard(tickets,orders,now,opts={}){
 const t=typeof now==='number'?now:Date.parse(now||new Date().toISOString());
 const warn=Number(opts.warnSeconds||600),late=Number(opts.lateSeconds||900);
 const groups=new Map();
 for(const k of tickets||[]){
  if(!['queued','preparing','ready'].includes(k.status))continue;
  const order=(orders||[]).find(o=>o.id===k.orderId);
  const paidFirst=!!(order&&order.status==='settled'&&order.payFirst===true);
  if(order&&['settled','cancelled','merged'].includes(order.status)&&!paidFirst)continue;
  const g=groups.get(k.orderId)||{orderId:k.orderId,orderNumber:k.orderNumber,tableName:k.tableName||null,serviceType:k.serviceType,waiterName:order&&order.waiterName||'',notes:order&&order.notes||'',paid:paidFirst,queueNumber:order&&Number.isSafeInteger(order.queueNumber)?order.queueNumber:null,oldest:Infinity,tickets:[]};
  const created=Date.parse(k.createdAt);g.oldest=Math.min(g.oldest,Number.isFinite(created)?created:t);
  g.tickets.push({id:k.id,itemName:k.itemName,quantity:k.quantity,modifiers:k.modifiers||[],note:k.note||'',round:k.round||1,status:k.status,elapsedSeconds:Math.max(0,Math.floor((t-(Number.isFinite(created)?created:t))/1000))});
  groups.set(k.orderId,g);
 }
 return [...groups.values()].map(g=>{const elapsed=Math.max(0,Math.floor((t-g.oldest)/1000));g.tickets.sort((a,b)=>a.round-b.round||b.elapsedSeconds-a.elapsedSeconds);return {...g,oldest:new Date(g.oldest).toISOString(),elapsedSeconds:elapsed,elapsed:elapsedLabel(elapsed),level:elapsed>=late?'late':elapsed>=warn?'warn':'ok',allReady:g.tickets.every(x=>x.status==='ready')}}).sort((a,b)=>b.elapsedSeconds-a.elapsedSeconds);
}

const api=Object.freeze({invoiceLineForNet,allocateTax,splitBill,applyGuestLoyalty,guestInvoiceLines,refundPlan,refundedMilli,WASTE_REASONS,wasteItemsForLine,normalizeManualWaste,normalizeMenuModifiers,resolveModifierSelection,assertOrderable,groupMenuByCategory,normalizeTip,waiterReport,tipBalance,tipCashMovements,RESERVATION_STATUS,normalizeReservation,reservationConflicts,transitionReservation,toMinutes,elapsedLabel,kdsBoard,milli});
root.HesabyarRestaurantOps=api;
if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
