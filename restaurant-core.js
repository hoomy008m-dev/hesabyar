/* بسته کافه و رستوران حساب‌یار: منطق خالص دامنه (بدون storage، بدون دفتر کل یا انبار موازی).
 * محاسبه صورت‌حساب (تخفیف سفارش، حق سرویس، هزینه ارسال، مالیات ردیف‌ها)، دورهای سفارش، ابطال/مهمانی،
 * تقسیم پرداخت، برنامه مصرف مواد اولیه از دستور تهیه، انتقال/ادغام میز، گزارش روزانه و قالب چاپ.
 * همه مبالغ عدد صحیح امن (تومان) هستند و محاسبه نسبت‌ها با HesabyarMoney انجام می‌شود.
 * ثبت سند، گردش انبار و ذخیره‌سازی با business-operations.js است. */
(function(root){
'use strict';
const Money=root.HesabyarMoney||(typeof require==='function'?require('./domain/money.js'):null);
if(!Money)throw Error('HesabyarMoney پیش از ماژول رستوران بارگذاری نشده است.');

const SERVICE_TYPES=Object.freeze({dine_in:'داخل سالن',takeaway:'بیرون‌بر',delivery:'ارسال',counter:'پیشخوان'});
const LINE_STATES=Object.freeze({active:'فعال',void:'ابطال‌شده',comp:'مهمانی (رایگان)'});
const ACTIVE_ORDER=new Set(['open','sent_to_kitchen','preparing','ready','served','exception']);
const copy=v=>JSON.parse(JSON.stringify(v));
const clean=(v,n)=>String(v??'').trim().slice(0,n);
const isMoney=v=>Number.isSafeInteger(v)&&v>=0;
const digits=s=>String(s??'').replace(/[۰-۹]/g,d=>'۰۱۲۳۴۵۶۷۸۹'.indexOf(d)).replace(/[٠-٩]/g,d=>'٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[٬،,\s]/g,'').replace(/٫/g,'.');
const round3=n=>Math.round(n*1000)/1000;
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

function toMoney(value,label){
 const n=typeof value==='number'?value:Number(digits(value===undefined||value===null||value===''?'0':value));
 if(!isMoney(n))throw Error((label||'مبلغ')+' باید عدد صحیح و نامنفی (تومان) باشد.');
 return n;
}
/** درصد با حداکثر دو رقم اعشار به «پایه ده‌هزار» (basis point) تبدیل می‌شود تا محاسبه کاملاً صحیح بماند. */
function percentToBasisPoints(value,label){
 const n=typeof value==='number'?value:Number(digits(value===undefined||value===null||value===''?'0':value));
 const bp=Math.round(n*100);
 if(!Number.isFinite(n)||n<0||n>100||Math.abs(bp-n*100)>1e-6)throw Error((label||'درصد')+' باید بین ۰ تا ۱۰۰ و حداکثر با دو رقم اعشار باشد.');
 return bp;
}
function validQuantity(q){const n=Number(q);if(!Number.isFinite(n)||n<=0||n>1e6||Math.round(n*1000)!==n*1000)throw Error('تعداد قلم سفارش باید مثبت و حداکثر با سه رقم اعشار باشد.');return n}
function normalizeModifiers(values){
 if(values===undefined||values===null||values==='')return [];
 const list=Array.isArray(values)?values:String(values).split(/[،,]/);
 const out=list.map(x=>clean(x,60)).filter(Boolean);
 if(out.length>10)throw Error('حداکثر ۱۰ افزودنی/تغییر برای هر قلم مجاز است.');
 return [...new Set(out)];
}
/** افزودنی قیمت‌دار منو: نام، مبلغ اضافه (تومان، صحیح) و مصرف اختیاری مواد اولیه برای هر واحد قلم. */
function normalizeModifierItems(items){
 if(items===undefined||items===null||items==='')return [];
 if(!Array.isArray(items))throw Error('فهرست افزودنی‌های قلم معتبر نیست.');
 if(items.length>10)throw Error('حداکثر ۱۰ افزودنی برای هر قلم مجاز است.');
 const seen=new Set();
 return items.map(item=>{
  const name=clean(item&&item.name,60);if(!name)throw Error('نام افزودنی الزامی است.');
  if(seen.has(name))throw Error('افزودنی «'+name+'» تکراری است.');seen.add(name);
  const price=toMoney(item.price||0,'مبلغ افزودنی «'+name+'»');
  const ingredients=(Array.isArray(item.ingredients)?item.ingredients:[]).map(x=>{const goodsId=clean(x&&x.goodsId,80);if(!goodsId)throw Error('ماده اولیه افزودنی «'+name+'» معتبر نیست.');return {goodsId,name:clean(x.name,120),quantity:validQuantity(x.quantity)}});
  if(ingredients.length>10)throw Error('حداکثر ۱۰ ماده اولیه برای هر افزودنی مجاز است.');
  return {id:clean(item.id,80)||name,name,price,ingredients};
 });
}
function normalizeDiscount(d){
 const type=d&&d.type?String(d.type):'none';
 if(type==='none')return {type:'none',value:0};
 if(type==='amount')return {type,value:toMoney(d.value,'تخفیف سفارش')};
 if(type==='percent'){percentToBasisPoints(d.value,'درصد تخفیف');return {type,value:Number(digits(d.value))||0}}
 throw Error('نوع تخفیف سفارش معتبر نیست.');
}
function lineState(line){return line&&(line.state==='void'||line.state==='comp')?line.state:'active'}

/** محاسبه ردیف هم‌سان با calcLine هسته فاکتور: پایه=round(تعداد×قیمت)، مالیات=round(خالص×نرخ/۱۰۰). */
function lineBase(line){
 const q=validQuantity(line.quantity),p=Number(line.unitPrice);
 if(!isMoney(p))throw Error('قیمت واحد قلم سفارش باید عدد صحیح نامنفی باشد.');
 const base=Math.round(q*p);Money.assertSafe(base,'مبلغ ردیف');
 const discount=toMoney(line.discount||0,'تخفیف ردیف');if(discount>base)throw Error('تخفیف ردیف از مبلغ ردیف بیشتر است.');
 return {base,discount};
}
const taxOf=(net,rate)=>{const r=Number(rate||0);if(!Number.isFinite(r)||r<0||r>100)throw Error('نرخ مالیات باید بین صفر تا ۱۰۰ باشد.');return Math.round(net*r/100)};

/**
 * صورت‌حساب سفارش. اقلام ابطال‌شده و مهمانی در جمع حساب نمی‌آیند؛ تخفیف سفارش به‌نسبت خالص ردیف‌ها
 * با Money.allocate پخش می‌شود (مجموع دقیقاً برابر تخفیف)، حق سرویس درصدی از (جمع − تخفیف) است.
 */
function computeBill(order,opts={}){
 if(!order||!Array.isArray(order.lines))throw Error('سفارش برای محاسبه صورت‌حساب معتبر نیست.');
 const discount=normalizeDiscount(order.discount);
 const serviceBp=percentToBasisPoints(order.serviceChargePercent||0,'درصد حق سرویس');
 const deliveryFee=toMoney(order.deliveryFee||0,'هزینه ارسال');
 if(deliveryFee>0&&order.serviceType!=='delivery')throw Error('هزینه ارسال فقط برای سفارش ارسالی مجاز است.');
 const rows=order.lines.map((line,index)=>{const {base,discount:lineDiscount}=lineBase(line);const state=lineState(line);return {index,lineId:line.lineId||null,goodsId:line.goodsId,name:line.name,quantity:Number(line.quantity),unitPrice:Number(line.unitPrice),taxRate:Number(line.taxRate||0),note:line.note||'',modifiers:normalizeModifiers(line.modifiers),state,base,lineDiscount,orderDiscount:0,net:0,tax:0,total:0,billable:state==='active',voidReason:line.voidReason||''}});
 const billable=rows.filter(x=>x.billable);
 const preNet=billable.map(x=>x.base-x.lineDiscount);
 const subtotal=Money.sum(preNet);
 let orderDiscount=0;
 if(discount.type==='amount')orderDiscount=discount.value;
 else if(discount.type==='percent')orderDiscount=subtotal?Money.mulRatio(subtotal,percentToBasisPoints(discount.value),10000):0;
 if(orderDiscount>subtotal)throw Error('تخفیف سفارش از جمع اقلام قابل پرداخت بیشتر است.');
 // فاز چهارم: استفاده از امتیاز باشگاه مشتریان به‌صورت تخفیف مبلغی جدا روی همان پایه (پس از تخفیف/کد تخفیف)؛ مالیات روی خالص پس از آن.
 const promoDiscount=orderDiscount,loyaltyDiscount=toMoney(order.loyaltyDiscount||0,'تخفیف امتیاز باشگاه');
 if(loyaltyDiscount>subtotal-orderDiscount)throw Error('ارزش امتیاز استفاده‌شده از مانده صورت‌حساب بیشتر است.');
 orderDiscount=Money.add(orderDiscount,loyaltyDiscount);
 const allocation=billable.length?Money.allocate(orderDiscount,preNet):[];
 billable.forEach((row,i)=>{row.orderDiscount=allocation[i];row.net=preNet[i]-allocation[i];row.tax=taxOf(row.net,row.taxRate);row.total=Money.add(row.net,row.tax)});
 const afterDiscount=Money.sub(subtotal,orderDiscount);
 const serviceCharge=serviceBp?Money.mulRatio(afterDiscount,serviceBp,10000):0;
 const serviceTax=taxOf(serviceCharge,opts.serviceTaxRate||0),deliveryTax=taxOf(deliveryFee,opts.deliveryTaxRate||0);
 const linesTax=Money.sum(billable.map(x=>x.tax));
 const tax=Money.sum([linesTax,serviceTax,deliveryTax]);
 const total=Money.sum([afterDiscount,serviceCharge,deliveryFee,tax]);
 const gross=Money.sum(billable.map(x=>x.base));
 const lineDiscounts=Money.sum(billable.map(x=>x.lineDiscount));
 const voids=rows.filter(x=>x.state==='void'),comps=rows.filter(x=>x.state==='comp');
 return {lines:rows,gross,lineDiscounts,subtotal,discountType:discount.type,discountValue:discount.value,discount:orderDiscount,promoDiscount,loyaltyDiscount,promoCode:order.promo&&order.promo.code||'',afterDiscount,serviceChargePercent:serviceBp/100,serviceCharge,serviceTax,deliveryFee,deliveryTax,linesTax,tax,total,
  voidCount:voids.length,voidValue:Money.sum(voids.map(x=>x.base-x.lineDiscount)),compCount:comps.length,compValue:Money.sum(comps.map(x=>x.base-x.lineDiscount))};
}

/** ردیف‌های فاکتور فروش هسته از روی صورت‌حساب: اقلام مهمانی با قیمت صفر (برای ثبت مصرف و بهای تمام‌شده). */
function invoiceLinesFromBill(bill,refs={}){
 const lines=[];
 for(const row of bill.lines){
  if(row.state==='void')continue;
  if(row.state==='comp'){lines.push({goodsId:row.goodsId,quantity:row.quantity,unitPrice:0,discount:0});continue}
  lines.push({goodsId:row.goodsId,quantity:row.quantity,unitPrice:row.unitPrice,discount:Money.add(row.lineDiscount,row.orderDiscount)});
 }
 if(bill.serviceCharge>0){if(!refs.serviceGoodsId)throw Error('کالای خدمت «حق سرویس» تعریف نشده است.');lines.push({goodsId:refs.serviceGoodsId,quantity:1,unitPrice:bill.serviceCharge,discount:0})}
 if(bill.deliveryFee>0){if(!refs.deliveryGoodsId)throw Error('کالای خدمت «هزینه ارسال» تعریف نشده است.');lines.push({goodsId:refs.deliveryGoodsId,quantity:1,unitPrice:bill.deliveryFee,discount:0})}
 if(!lines.length)throw Error('همه اقلام سفارش ابطال شده‌اند؛ به‌جای تسویه، سفارش را لغو کن.');
 return lines;
}

/**
 * پرداخت چندگانه: کدهای تکراری ادغام، مبالغ صفر حذف؛ جمع نباید از مبلغ صورت‌حساب بیشتر شود.
 * روش «کارت‌به‌کارت» (method:'card2card') جدا از پرداخت معمولی همان حساب نگه داشته می‌شود و شماره پیگیری
 * (ref) را حفظ می‌کند؛ اگر options.isCashBox داده شود، کارت‌به‌کارت به صندوق نقدی پذیرفته نیست.
 */
function normalizePayments(payments,total,isValidAccount,options={}){
 if(!isMoney(total))throw Error('مبلغ صورت‌حساب معتبر نیست.');
 const list=Array.isArray(payments)?payments:[];
 if(list.length>10)throw Error('حداکثر ۱۰ روش پرداخت برای یک صورت‌حساب مجاز است.');
 const merged=new Map();
 for(const p of list){
  const amount=toMoney(p&&p.amount,'مبلغ پرداخت');if(!amount)continue;
  const cashCode=clean(p.cashCode,20);if(!cashCode)throw Error('برای هر پرداخت، حساب صندوق یا بانک را انتخاب کن.');
  if(typeof isValidAccount==='function'&&!isValidAccount(cashCode))throw Error('حساب دریافت '+cashCode+' صندوق یا بانک فعال نیست.');
  const c2c=p.method==='card2card';
  if(c2c&&options&&typeof options.isCashBox==='function'&&options.isCashBox(cashCode))throw Error('کارت‌به‌کارت باید به یک حساب بانکی واریز شود، نه صندوق نقدی.');
  const key=c2c?cashCode+'|c2c':cashCode,prev=merged.get(key);
  const ref=c2c?clean(String(p.ref??'').replace(/[\u0000-\u001f]/g,''),40):'';
  merged.set(key,{cashCode,amount:Money.add(prev?prev.amount:0,amount),...(c2c?{method:'card2card',ref:[prev&&prev.ref,ref].filter(Boolean).join('، ').slice(0,80)}:{})});
 }
 const out=[...merged.values()].map(x=>x.method?{cashCode:x.cashCode,amount:x.amount,method:x.method,ref:x.ref}:{cashCode:x.cashCode,amount:x.amount});
 const paid=Money.sum(out.map(x=>x.amount));
 if(paid>total)throw Error('جمع پرداخت‌ها ('+paid+') از مبلغ صورت‌حساب ('+total+') بیشتر است.');
 return {payments:out,paid,due:total-paid};
}

/** برنامه مصرف مواد اولیه: فقط اقلامی که در منو به دستور تهیه وصل‌اند؛ اقلام ابطال‌شده مصرف ندارند. */
function planRecipeConsumption(lines,menu,recipes){
 const byGood=new Map(),modifierInputs=[];
 for(const line of lines||[]){
  if(lineState(line)==='void')continue;
  for(const mod of normalizeModifierItems(line.modifierItems))for(const ing of mod.ingredients)modifierInputs.push({lineGoodsId:line.goodsId,lineName:line.name||'',goodsId:ing.goodsId,name:ing.name||'',quantity:round3(ing.quantity*validQuantity(line.quantity))});
  const item=(menu||[]).find(m=>m.goodsId===line.goodsId&&m.active!==false&&m.recipeId);
  if(!item)continue;
  const recipe=(recipes||[]).find(r=>r.id===item.recipeId);
  if(!recipe)throw Error('دستور تهیه قلم منو «'+(line.name||line.goodsId)+'» پیدا نشد.');
  if(recipe.outputGoodId!==line.goodsId)throw Error('دستور تهیه قلم «'+(line.name||line.goodsId)+'» به کالای دیگری تعلق دارد.');
  const entry=byGood.get(line.goodsId)||{goodsId:line.goodsId,name:line.name||'',recipeId:recipe.id,quantity:0,recipe};
  entry.quantity=round3(entry.quantity+validQuantity(line.quantity));byGood.set(line.goodsId,entry);
 }
 const plan=[...byGood.values()].map(entry=>{
  const out=Number(entry.recipe.outputQuantity||1);if(!(out>0))throw Error('مقدار خروجی دستور تهیه معتبر نیست.');
  const inputs=(entry.recipe.inputs||[]).map(input=>{const quantity=round3(Number(input.quantity)*entry.quantity/out);if(!(quantity>0))throw Error('مقدار مصرف «'+(input.name||input.goodsId)+'» پس از گرد کردن صفر شد.');return {goodsId:input.goodsId,name:input.name||'',quantity}});
  if(!inputs.length)throw Error('دستور تهیه «'+entry.name+'» ماده اولیه ندارد.');
  return {goodsId:entry.goodsId,name:entry.name,recipeId:entry.recipeId,quantity:entry.quantity,inputs};
 });
 // مواد اولیه افزودنی‌ها: روی قلم دستوردار به ورودی همان دستور اضافه می‌شود (وارد بهای کالای آماده و بهای تمام‌شده فروش)؛
 // روی قلم بدون دستور، به‌صورت «مصرف مستقیم» مستقیماً به بهای تمام‌شده می‌رود.
 for(const m of modifierInputs){
  let req=plan.find(r=>!r.direct&&r.goodsId===m.lineGoodsId);
  if(!req){req=plan.find(r=>r.direct&&r.goodsId===m.lineGoodsId);if(!req){req={goodsId:m.lineGoodsId,name:m.lineName,recipeId:null,quantity:0,inputs:[],direct:true};plan.push(req)}}
  const input=req.inputs.find(x=>x.goodsId===m.goodsId);
  if(input)input.quantity=round3(input.quantity+m.quantity);else req.inputs.push({goodsId:m.goodsId,name:m.name,quantity:m.quantity});
 }
 return plan;
}
/** ترکیب مصرف هر واحد قلم (برای برگشت از فروش و ضایعات): دستور تهیه به نسبت خروجی + مواد افزودنی‌ها. */
function lineComposition(line,menu,recipes){
 const perUnit=new Map();const add=(goodsId,name,q)=>{const row=perUnit.get(goodsId)||{goodsId,name:name||'',quantity:0};row.quantity=round3(row.quantity+q);perUnit.set(goodsId,row)};
 const item=(menu||[]).find(m=>m.goodsId===line.goodsId&&m.active!==false&&m.recipeId);
 let recipe=null;
 if(item){recipe=(recipes||[]).find(r=>r.id===item.recipeId);if(!recipe)throw Error('دستور تهیه قلم منو «'+(line.name||line.goodsId)+'» پیدا نشد.');const out=Number(recipe.outputQuantity||1);for(const input of recipe.inputs||[])add(input.goodsId,input.name,Number(input.quantity)/out)}
 for(const mod of normalizeModifierItems(line.modifierItems))for(const ing of mod.ingredients)add(ing.goodsId,ing.name,ing.quantity);
 return {goodsId:line.goodsId,recipeId:recipe?recipe.id:null,hasRecipe:!!recipe,perUnit:[...perUnit.values()]};
}
/** کسری موجودی: مواد اولیه اقلام دستوردار + خود کالای اقلام بدون دستور تهیه. balance(goodsId) موجودی انبار سفارش است. */
function stockShortages(lines,plan,balance,names={}){
 const need=new Map();
 const add=(goodsId,name,q)=>{const row=need.get(goodsId)||{goodsId,name:name||names[goodsId]||goodsId,required:0};row.required=round3(row.required+q);need.set(goodsId,row)};
 const recipeGoods=new Set(plan.filter(x=>!x.direct).map(x=>x.goodsId));
 for(const req of plan)for(const input of req.inputs)add(input.goodsId,input.name,input.quantity);
 for(const line of lines||[]){if(lineState(line)==='void'||recipeGoods.has(line.goodsId)||line.kind==='service')continue;add(line.goodsId,line.name,validQuantity(line.quantity))}
 const out=[];
 for(const row of need.values()){const available=round3(Number(balance(row.goodsId))||0);if(available+1e-9<row.required)out.push({...row,available,missing:round3(row.required-available)})}
 return out;
}
function shortageMessage(shortages,fmtQty=String){return 'موجودی کافی نیست: '+shortages.map(x=>x.name+' (نیاز '+fmtQty(x.required)+'، موجود '+fmtQty(x.available)+')').join('، ')}

/* ---------- چرخه سفارش و آشپزخانه ---------- */
function makeLine(input,good,round,idFn){
 if(!good)throw Error('کالای منو معتبر نیست.');
 const quantity=validQuantity(input.quantity),basePrice=Number(input.unitPrice===undefined||input.unitPrice===null||input.unitPrice===''?good.price:input.unitPrice);
 if(!isMoney(basePrice))throw Error('تعداد یا قیمت قلم سفارش معتبر نیست.');
 const modifierItems=normalizeModifierItems(input.modifierItems),extra=Money.sum(modifierItems.map(x=>x.price)),unitPrice=Money.add(basePrice,extra);
 const discount=toMoney(input.discount||0,'تخفیف ردیف');if(discount>Math.round(quantity*unitPrice))throw Error('تخفیف ردیف از مبلغ ردیف بیشتر است.');
 const names=normalizeModifiers([...normalizeModifiers(input.modifiers),...modifierItems.map(x=>x.name)]);
 const row={lineId:idFn(),goodsId:good.id,name:good.name,quantity,unitPrice,discount,taxRate:Number(good.taxRate||0),note:clean(input.note,240),modifiers:names,state:'active',round,status:'queued'};
 if(modifierItems.length){row.basePrice=basePrice;row.modifierItems=modifierItems}
 return row;
}
const lineHasTicket=(tickets,orderId,index)=>tickets.some(t=>t.orderId===orderId&&t.lineIndex===index);
function unsentLineIndexes(order,tickets){return order.lines.map((line,i)=>i).filter(i=>lineState(order.lines[i])!=='void'&&!lineHasTicket(tickets,order.id,i))}
/** وضعیت سفارش از تیکت‌های اقلام غیرابطالی محاسبه می‌شود (اولویت: exception، served، ready). */
function deriveOrderStatus(order,tickets){
 if(!ACTIVE_ORDER.has(order.status))return order.status;
 const relevant=order.lines.map((line,i)=>({line,i})).filter(x=>lineState(x.line)!=='void').map(x=>tickets.find(t=>t.orderId===order.id&&t.lineIndex===x.i)).filter(Boolean);
 if(!relevant.length)return 'open';
 const st=relevant.map(t=>t.status);
 if(st.includes('cancelled'))return 'exception';
 if(st.every(s=>s==='served')&&!unsentLineIndexes(order,tickets).length)return 'served';
 if(st.every(s=>s==='ready'||s==='served')&&!unsentLineIndexes(order,tickets).length)return 'ready';
 if(st.every(s=>s==='queued'))return 'sent_to_kitchen';
 return 'preparing';
}
/** تیکت آشپزخانه فقط برای اقلام ارسال‌نشده (دور جدید) ساخته می‌شود. */
function ticketsForUnsent(order,tickets,idFn,now,opts={}){
 const all=unsentLineIndexes(order,tickets),indexes=all.filter(i=>!order.lines[i].hold);
 if(!indexes.length)throw Error(all.length?'همه اقلام ارسال‌نشده برای «ارسال بعدی» نگه داشته شده‌اند؛ برای ارسال از دکمه «ارسال اقلام نگه‌داشته» استفاده کن.':'قلم ارسال‌نشده‌ای برای آشپزخانه وجود ندارد.');
 const stationOf=typeof opts.stationOf==='function'?opts.stationOf:()=>null;
 const round=Math.max(1,...indexes.map(i=>Number(order.lines[i].round||1)));
 return indexes.map(i=>{const line=order.lines[i];return {id:idFn(),orderId:order.id,orderNumber:order.number,lineIndex:i,lineId:line.lineId||null,goodsId:line.goodsId,itemName:line.name,quantity:line.quantity,note:line.note||'',modifiers:normalizeModifiers(line.modifiers),round:Number(line.round||round),tableName:order.tableName||null,serviceType:order.serviceType,queueNumber:order.queueNumber||null,stationId:stationOf(line)||null,status:'queued',createdAt:now,updatedAt:now}});
}
function assertModifiable(order){if(!order)throw Error('سفارش پیدا نشد.');if(!ACTIVE_ORDER.has(order.status)||order.invoiceId)throw Error('این سفارش بسته، تسویه، ادغام یا لغو شده و قابل تغییر نیست.');if(order.split&&Array.isArray(order.split.guests)&&order.split.guests.length)throw Error('صورت‌حساب این سفارش بین مهمانان تقسیم شده است؛ برای تغییر، ابتدا تقسیم را لغو کن.')}
function addRound(order,lines,goodsLookup,idFn){
 assertModifiable(order);
 if(!Array.isArray(lines)||!lines.length)throw Error('دور جدید باید حداقل یک قلم داشته باشد.');
 const round=Math.max(0,...order.lines.map(x=>Number(x.round||1)))+1;
 const added=lines.map(x=>makeLine(x,goodsLookup(x.goodsId),round,idFn));
 return {...order,lines:[...order.lines,...added],round};
}
/** ابطال (void) یا مهمانی (comp) یک قلم با دلیل اجباری؛ قلم از جمع صورت‌حساب خارج می‌شود. */
function voidLine(order,index,mode,reason,now){
 assertModifiable(order);
 if(!['void','comp'].includes(mode))throw Error('نوع ابطال قلم معتبر نیست.');
 const why=clean(reason,240);if(why.length<3)throw Error('ثبت دلیل ابطال یا مهمانی الزامی است (حداقل ۳ نویسه).');
 const line=order.lines[index];if(!line)throw Error('قلم سفارش پیدا نشد.');
 if(lineState(line)!=='active')throw Error('این قلم قبلاً ابطال یا مهمانی شده است.');
 return {...order,lines:order.lines.map((x,i)=>i===index?{...x,state:mode,voidReason:why,voidedAt:now}:x)};
}
function transferCheck(order,target){
 assertModifiable(order);
 if(order.serviceType!=='dine_in')throw Error('فقط سفارش داخل سالن به میز دیگر منتقل می‌شود.');
 if(!target||target.active===false)throw Error('میز مقصد معتبر نیست.');
 if(target.id===order.tableId)throw Error('میز مقصد با میز فعلی یکی است.');
 if(target.status!=='available')throw Error('میز مقصد آزاد نیست.');
 return true;
}
/** ادغام سفارش مبدأ در مقصد: اقلام و تیکت‌ها با اندیس جدید به مقصد منتقل می‌شوند و مبدأ «merged» می‌شود. */
function mergeOrders(target,source,tickets,now){
 assertModifiable(target);assertModifiable(source);
 if(target.id===source.id)throw Error('یک سفارش با خودش ادغام نمی‌شود.');
 if(target.serviceType!=='dine_in'||source.serviceType!=='dine_in')throw Error('فقط دو سفارش داخل سالن قابل ادغام‌اند.');
 if(target.partyId!==source.partyId)throw Error('ادغام سفارش‌های دو طرف‌حساب مختلف مجاز نیست.');
 if(target.warehouseId!==source.warehouseId)throw Error('انبار دو سفارش یکی نیست؛ ادغام مجاز نیست.');
 const offset=target.lines.length;
 const moved=source.lines.map(x=>({...copy(x),mergedFrom:source.number}));
 const nextTickets=tickets.map(t=>t.orderId===source.id?{...t,orderId:target.id,orderNumber:target.number,lineIndex:t.lineIndex+offset,tableName:target.tableName||null,updatedAt:now}:t);
 const merged={...target,lines:[...target.lines,...moved],round:Math.max(Number(target.round||1),Number(source.round||1)),updatedAt:now};
 merged.status=deriveOrderStatus(merged,nextTickets);
 const closed={...source,status:'merged',mergedInto:target.id,mergedAt:now,updatedAt:now};
 return {target:merged,source:closed,tickets:nextTickets};
}

/* ---------- گزارش روزانه ---------- */
function defaultHour(iso){const d=new Date(iso);return Number.isFinite(d.getTime())?d.getHours():0}
function buildReport(orders,range={}){
 const from=String(range.from||''),to=String(range.to||'');
 if(from&&to&&from>to)throw Error('بازه گزارش نامعتبر است.');
 const hourOf=typeof range.hourOf==='function'?range.hourOf:defaultHour;
 const rows=(orders||[]).filter(o=>o.status==='settled'&&o.settlement&&(!from||o.settlement.businessDate>=from)&&(!to||o.settlement.businessDate<=to));
 const items=new Map(),services={},hours=new Map(),voidRows=[],compRows=[];
 const totals={orderCount:rows.length,gross:0,discount:0,serviceCharge:0,deliveryFee:0,tax:0,total:0,paid:0,due:0,netSales:0,foodCost:0,grossMargin:0,voidCount:0,voidValue:0,compCount:0,compValue:0};
 for(const o of rows){
  const s=o.settlement;
  for(const k of ['gross','discount','serviceCharge','deliveryFee','tax','total','paid','due','foodCost','voidValue','compValue'])totals[k]=Money.add(totals[k],Number(s[k]||0));
  totals.voidCount+=Number(s.voidCount||0);totals.compCount+=Number(s.compCount||0);
  const svc=services[o.serviceType]||(services[o.serviceType]={serviceType:o.serviceType,label:SERVICE_TYPES[o.serviceType]||o.serviceType,count:0,total:0,netSales:0});
  svc.count++;svc.total=Money.add(svc.total,s.total);svc.netSales=Money.add(svc.netSales,Money.sub(s.total,s.tax));
  const h=hourOf(s.settledAt||o.settledAt),hr=hours.get(h)||{hour:h,count:0,total:0};hr.count++;hr.total=Money.add(hr.total,s.total);hours.set(h,hr);
  for(const line of s.lines||[]){
   if(line.state==='void'){voidRows.push({orderNumber:o.number,name:line.name,quantity:line.quantity,value:line.value||0,reason:line.reason||''});continue}
   if(line.state==='comp')compRows.push({orderNumber:o.number,name:line.name,quantity:line.quantity,value:line.value||0,reason:line.reason||''});
   const it=items.get(line.goodsId)||{goodsId:line.goodsId,name:line.name,quantity:0,net:0,compQuantity:0};
   if(line.state==='comp')it.compQuantity=round3(it.compQuantity+Number(line.quantity));else{it.quantity=round3(it.quantity+Number(line.quantity));it.net=Money.add(it.net,Number(line.net||0))}
   items.set(line.goodsId,it);
  }
 }
 totals.netSales=Money.sub(totals.total,totals.tax);
 totals.grossMargin=totals.netSales-totals.foodCost;
 totals.marginPercent=totals.netSales>0?Math.round(totals.grossMargin*10000/totals.netSales)/100:0;
 return {from,to,...totals,byItem:[...items.values()].sort((a,b)=>b.net-a.net||String(a.name).localeCompare(String(b.name))),byService:Object.values(services),byHour:[...hours.values()].sort((a,b)=>a.hour-b.hour),voids:voidRows,comps:compRows};
}
/** خلاصه تسویه که روی سفارش ذخیره می‌شود و مبنای گزارش است. */
function settlementSummary(order,bill,extra){
 return {invoiceId:extra.invoiceId,invoiceNumber:extra.invoiceNumber,businessDate:extra.businessDate,settledAt:extra.settledAt,gross:bill.gross,discount:Money.add(bill.discount,bill.lineDiscounts),serviceCharge:bill.serviceCharge,deliveryFee:bill.deliveryFee,tax:bill.tax,total:bill.total,paid:extra.paid,due:extra.due,payments:copy(extra.payments||[]),foodCost:extra.foodCost||0,voidCount:bill.voidCount,voidValue:bill.voidValue,compCount:bill.compCount,compValue:bill.compValue,
  lines:bill.lines.map(x=>({goodsId:x.goodsId,name:x.name,quantity:x.quantity,state:x.state,net:x.net,value:x.base-x.lineDiscount,reason:x.voidReason||''}))};
}

/* ---------- چاپ (HTML راست‌به‌چپ) ---------- */
const PRINT_CSS='@page{size:80mm auto;margin:4mm}*{box-sizing:border-box}body{font-family:Vazirmatn,Tahoma,"Segoe UI",sans-serif;direction:rtl;color:#111;margin:0;padding:8px;font-size:13px;background:#fff}h1{font-size:16px;margin:0 0 4px;text-align:center}.muted{color:#555;font-size:12px;text-align:center;margin:0 0 6px}table{width:100%;border-collapse:collapse;margin:6px 0}th,td{padding:4px 2px;border-bottom:1px dashed #999;text-align:right;vertical-align:top}td.n,th.n{text-align:left;white-space:nowrap}.sum td{border:0;padding:2px}.grand td{font-weight:700;font-size:15px;border-top:2px solid #111}.note{font-size:12px;color:#333}.void{text-decoration:line-through;color:#777}.big{font-size:18px;font-weight:700}@media print{.noprint{display:none}}';
function htmlDoc(title,body){return '<!doctype html><html lang="fa" dir="rtl"><head><meta charset="utf-8"><title>'+esc(title)+'</title><style>'+PRINT_CSS+'</style></head><body>'+body+'</body></html>'}
function billHtml(order,bill,meta={}){
 const f=typeof meta.fmt==='function'?meta.fmt:String;
 const rows=bill.lines.map(x=>{const priced=(order.lines[x.index]&&order.lines[x.index].modifierItems)||[];const modText=x.modifiers.map(m=>{const p=priced.find(i=>i.name===m);return p&&p.price?m+' (+'+f(p.price)+')':m}).join('، ');const extra=[modText,x.note].filter(Boolean).join(' · ');const label=x.state==='void'?' (ابطال)':x.state==='comp'?' (مهمانی)':'';return '<tr class="'+(x.state==='void'?'void':'')+'"><td>'+esc(x.name)+esc(label)+(extra?'<div class="note">'+esc(extra)+'</div>':'')+'</td><td class="n">'+esc(f(x.quantity))+'</td><td class="n">'+esc(f(x.unitPrice))+'</td><td class="n">'+esc(f(x.state==='active'?x.base-x.lineDiscount:0))+'</td></tr>'}).join('');
 const sum=(label,value,cls='')=>'<tr class="'+cls+'"><td>'+esc(label)+'</td><td class="n">'+esc(f(value))+'</td></tr>';
 const where=order.serviceType==='dine_in'?('میز: '+(order.tableName||'')):SERVICE_TYPES[order.serviceType];
 const delivery=order.serviceType==='delivery'&&order.delivery?'<p class="muted">گیرنده: '+esc(order.customerName||'')+' · '+esc(order.delivery.phone||'')+'<br>'+esc(order.delivery.address||'')+(order.delivery.courier?'<br>پیک: '+esc(order.delivery.courier):'')+'</p>':'';
 const payments=(meta.payments||[]).map(p=>sum('پرداخت · '+(p.label||p.cashCode),p.amount)).join('');
 const body='<h1>'+esc(meta.businessName||'صورت‌حساب')+'</h1>'+(order.queueNumber?'<p class="muted big">شماره صف: '+esc(f(order.queueNumber))+'</p>':'')+'<p class="muted">صورت‌حساب مشتری · سفارش '+esc(order.number)+(meta.invoiceNumber?' · فاکتور '+esc(meta.invoiceNumber):'')+'<br>'+esc(where||'')+' · '+esc(meta.dateText||'')+'</p>'+delivery+
  '<table><thead><tr><th>شرح</th><th class="n">تعداد</th><th class="n">فی</th><th class="n">مبلغ</th></tr></thead><tbody>'+rows+'</tbody></table>'+
  '<table class="sum">'+sum('جمع اقلام',bill.subtotal)+((bill.promoDiscount===undefined?bill.discount:bill.promoDiscount)?sum((bill.promoCode?'کد تخفیف '+bill.promoCode:'تخفیف سفارش')+(bill.discountType==='percent'?' ('+bill.discountValue+'٪)':''),-(bill.promoDiscount===undefined?bill.discount:bill.promoDiscount)):'')+(bill.loyaltyDiscount?sum('امتیاز باشگاه مشتریان',-bill.loyaltyDiscount):'')+(bill.serviceCharge?sum('حق سرویس ('+bill.serviceChargePercent+'٪)',bill.serviceCharge):'')+(bill.deliveryFee?sum('هزینه ارسال',bill.deliveryFee):'')+(bill.tax?sum('مالیات بر ارزش افزوده',bill.tax):'')+sum('مبلغ قابل پرداخت (تومان)',bill.total,'grand')+payments+(meta.due!==undefined&&meta.due>0?sum('مانده (نسیه)',meta.due):'')+'</table>'+
  (bill.voidCount||bill.compCount?'<p class="note">اقلام ابطال/مهمانی در جمع صورت‌حساب محاسبه نشده‌اند.</p>':'')+'<p class="muted">از انتخاب شما سپاسگزاریم</p>';
 return htmlDoc('صورت‌حساب '+order.number,body);
}
function kotHtml(order,tickets,meta={}){
 const f=typeof meta.fmt==='function'?meta.fmt:String;
 const list=(tickets||[]).filter(t=>t.orderId===order.id);
 if(!list.length)throw Error('تیکتی برای چاپ این سفارش وجود ندارد.');
 const round=Math.max(...list.map(t=>Number(t.round||1)));
 const where=order.serviceType==='dine_in'?('میز '+(order.tableName||'')):SERVICE_TYPES[order.serviceType];
 const rows=list.map(t=>{const extra=[(t.modifiers||[]).join('، '),t.note].filter(Boolean).join(' · ');return '<tr><td class="n big">'+esc(f(t.quantity))+'×</td><td><strong>'+esc(t.itemName)+'</strong>'+(extra?'<div class="note">'+esc(extra)+'</div>':'')+(t.status==='cancelled'?'<div class="note">لغو شد</div>':'')+'</td></tr>'}).join('');
 const body='<h1>KOT · سفارش آشپزخانه</h1>'+(meta.stationName?'<p class="muted">ایستگاه: '+esc(meta.stationName)+'</p>':'')+'<p class="muted big">'+esc(where||'')+(order.queueNumber?' · صف '+esc(f(order.queueNumber)):'')+'</p><p class="muted">سفارش '+esc(order.number)+' · دور '+esc(f(round))+' · '+esc(meta.dateText||'')+'</p><table><tbody>'+rows+'</tbody></table>'+(order.notes?'<p class="note">یادداشت سفارش: '+esc(order.notes)+'</p>':'');
 return htmlDoc('KOT '+order.number,body);
}

/* ---------- اعتبارسنجی ارسال ---------- */
function normalizeDelivery(d){
 const phone=digits(d&&d.phone).replace(/^\+/,'');
 if(!/^\d{7,15}$/.test(phone))throw Error('شماره تماس گیرنده سفارش ارسالی معتبر نیست.');
 const address=clean(d&&d.address,300);if(address.length<5)throw Error('نشانی گیرنده سفارش ارسالی را کامل وارد کن.');
 return {phone,address,courier:clean(d&&d.courier,80)};
}

const api=Object.freeze({SERVICE_TYPES,LINE_STATES,ACTIVE_ORDER_STATUSES:[...ACTIVE_ORDER],toMoney,percentToBasisPoints,normalizeModifiers,normalizeModifierItems,lineComposition,validQuantity,normalizeDiscount,lineState,computeBill,invoiceLinesFromBill,normalizePayments,planRecipeConsumption,stockShortages,shortageMessage,makeLine,unsentLineIndexes,deriveOrderStatus,ticketsForUnsent,addRound,voidLine,transferCheck,mergeOrders,buildReport,settlementSummary,billHtml,kotHtml,normalizeDelivery,escapeHtml:esc});
root.HesabyarRestaurantCore=api;
if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
