/* ---------- فاز پنجم: بک‌آفیس (ست، برنامه زمانی منو، سفارش QR، انبارگردانی، کارت هدیه، بیعانه، صندوق انعام، SLA، داشبورد، پایان روز) ---------- */
const BOF=()=>{let c=window.HesabyarRestaurantBackoffice;if(!c&&typeof module!=='undefined'&&module.exports&&typeof require==='function'){try{c=require('./restaurant-backoffice.js')}catch{}}if(!c)throw Error('ماژول بک‌آفیس رستوران (restaurant-backoffice.js) بارگذاری نشده است.');return c};
const MoneyP5=()=>window.HesabyarMoney||(typeof require==='function'?require('./domain/money.js'):null);
const p5Date=v=>{const iso=v?isoOrJalali(v):businessDateIso();if(!validDate(iso))throw Error('تاریخ معتبر نیست.');return iso};
const p5Cash=code=>{const c=String(code||'1001');if(!validCashAccount(c))throw Error('حساب دریافت/پرداخت باید صندوق یا بانک فعال باشد.');return c};
const p5Rid=(prefix,requestId)=>prefix+'-'+(requestId?clean(requestId,60).replace(/[^A-Za-z0-9_-]/g,''):id());
const p5Settings=()=>restaurantSettingsRow();
function saveP5Settings(patch,action){const row={...p5Settings(),id:'restaurant',...patch,updatedAt:nowIso()};persist({settings:[...state.settings.filter(x=>!(x&&x.id==='restaurant')),row],audit:[...state.audit,event(action,'settings',patch)]});return copy(row)}

/* منوی ست (کمبو): اجزا با قیمت مستقل و «تخفیف ست» تخصیص‌یافته؛ درآمد هر جزء = سهم آن از قیمت ست (IFRS 15). */
const comboPriceOf=gid=>{const row=menuRow(gid),g=menuGood(gid);if(!row||!g)throw Error('اجزای ست باید از اقلام منو باشند.');return Number(g.price||0)};
function saveRestaurantCombo(d={}){
 assertWritable();assertRestaurantPermission('promo_manage','combo',{name:clean(d.name,80)});
 const v=BOF().normalizeCombo(d,comboPriceOf),existing=d.id?state.combos.find(c=>c.id===String(d.id)):null;
 if(d.id&&!existing)throw Error('منوی ست پیدا نشد.');
 if(state.combos.some(c=>c.id!==existing?.id&&c.active!==false&&c.name===v.name))throw Error('منوی ستی با این نام وجود دارد.');
 const comps=v.components.map(c=>({...c,name:goods.find(g=>g.id===c.goodsId)?.name||''}));
 const row={...(existing||{id:'cmb-'+id(),createdAt:nowIso()}),...v,components:comps,updatedAt:nowIso()};
 persist({combos:existing?state.combos.map(c=>c.id===row.id?row:c):[...state.combos,row],audit:[...state.audit,event(existing?'combo.updated':'combo.created',row.id,{name:row.name,price:row.price,components:comps.length})]});
 return copy(row);
}
function setRestaurantComboActive(comboId,active){assertRestaurantPermission('promo_manage','combo');const c=state.combos.find(x=>x.id===String(comboId));if(!c)throw Error('منوی ست پیدا نشد.');const next={...c,active:active!==false,updatedAt:nowIso()};persist({combos:state.combos.map(x=>x.id===c.id?next:x),audit:[...state.audit,event(next.active?'combo.activated':'combo.deactivated',c.id,{})]});return copy(next)}
function restaurantCombos(){return state.combos.map(c=>{let available=true,reason='';try{for(const comp of c.components){const row=menuRow(comp.goodsId);OPS().assertOrderable(row,comp.name);if(row&&!BOF().scheduleAllows(row.schedule,Date.now()))throw Error('«'+comp.name+'» خارج از ساعت سرو است.')}}catch(e){available=false;reason=e.message}let standaloneTotal=0;try{standaloneTotal=c.components.reduce((n,x)=>n+Math.round(comboPriceOf(x.goodsId)*x.quantity),0)}catch{}return {...copy(c),standaloneTotal,saving:Math.max(0,standaloneTotal-c.price),available,unavailableReason:reason}})}
/** ورودی سفارش با comboId به ردیف‌های اجزا باز می‌شود (هر ست یک شناسه نمونه دارد تا در صورت‌حساب و KOT کنار هم دیده شوند). */
function expandComboInputs(lines){
 const out=[];
 for(const x of Array.isArray(lines)?lines:[]){
  if(!x||!x.comboId){out.push(x);continue}
  const combo=state.combos.find(c=>c.id===String(x.comboId)&&c.active!==false);if(!combo)throw Error('منوی ست پیدا نشد یا غیرفعال است.');
  const instance='ci-'+id(),rows=BOF().comboLines(combo,x.quantity===undefined?1:x.quantity,gid=>{const g=menuGood(gid);if(!g)throw Error('یکی از اجزای ست «'+combo.name+'» دیگر در منو نیست.');return Number(g.price||0)});
  for(const r of rows)out.push({goodsId:r.goodsId,quantity:r.quantity,discount:r.discount,note:clean(['ست '+combo.name,x.note].filter(Boolean).join(' · '),240),hold:x.hold===true,_combo:{id:combo.id,name:combo.name,instance,share:r.comboShare}});
 }
 return out;
}

/* برنامه زمانی موجود بودن منو (صبحانه/ناهار/شام). */
function setRestaurantMenuSchedule(goodsId,schedule){
 assertRestaurantPermission('promo_manage','menu-schedule',{goodsId});
 const row=menuRow(String(goodsId||''));if(!row)throw Error('قلم منو پیدا نشد؛ ابتدا کالا را به منو پیوند بده.');
 const next={...row,schedule:BOF().normalizeSchedule(schedule),updatedAt:nowIso()};
 persist({menu:state.menu.map(m=>m.id===row.id?next:m),audit:[...state.audit,event('menu.item.schedule',row.id,{goodsId:row.goodsId,windows:next.schedule.length})]});
 return copy(next);
}
function assertScheduled(row,name,at){if(row&&Array.isArray(row.schedule)&&row.schedule.length&&!BOF().scheduleAllows(row.schedule,at===undefined?Date.now():at))throw Error('«'+(name||'قلم')+'» الان سرو نمی‌شود (برنامه: '+BOF().scheduleText(row.schedule)+').')}

/* ---------- سفارش QR مهمان: کد آفلاین → صندوق QR → تأیید کارکنان ---------- */
const tableCodeOf=t=>BOF().shortCode('table:'+t.id);
function restaurantSelfOrderCatalog(){const now=Date.now();return restaurantMenu().filter(m=>m.active!==false).map(m=>({goodsId:m.goodsId,name:m.name,price:m.price,category:m.category||'منو',code:BOF().shortCode(m.goodsId),available:m.available!==false&&BOF().scheduleAllows(m.schedule,now)}))}
function restaurantSelfOrderHtml(tableId,meta={}){
 const t=state.tables.find(x=>x.id===String(tableId)&&x.active!==false);if(!t)throw Error('میز پیدا نشد.');
 const cat=restaurantSelfOrderCatalog(),groups=[];for(const it of cat){let g=groups.find(x=>x.category===it.category);if(!g){g={category:it.category,items:[]};groups.push(g)}g.items.push(it)}
 return BOF().selfOrderMenuHtml(groups,{title:clean(meta.title,80)||'سفارش از میز',tableName:t.name,tableCode:tableCodeOf(t),scripts:meta.scripts||[],fmt:meta.fmt});
}
function submitRestaurantSelfOrder(code,d={}){
 assertWritable();
 const text=String(code||'').trim(),o=BOF().decodeSelfOrder(text);
 const table=state.tables.find(t=>t.active!==false&&tableCodeOf(t)===o.table);if(!table)throw Error('میز این کد سفارش پیدا نشد؛ ممکن است QR میز قدیمی باشد.');
 if(state.selfOrders.some(s=>s.code===text&&s.status!=='rejected'))throw Error('این کد سفارش قبلاً دریافت شده است.');
 const cat=restaurantSelfOrderCatalog();
 const items=o.items.map(i=>{const m=cat.find(c=>c.code===i.code);if(!m)throw Error('یکی از اقلام این کد در منوی فعلی نیست؛ از مهمان بخواه منو را دوباره باز کند.');return {goodsId:m.goodsId,name:m.name,quantity:i.quantity,price:m.price}});
 const row={id:'qr-'+id(),code:text,tableId:table.id,tableName:table.name,items,note:o.note,status:'pending',source:d.source==='kiosk'?'kiosk':'qr',createdAt:nowIso()};
 persist({selfOrders:[...state.selfOrders,row],audit:[...state.audit,event('selforder.received',row.id,{tableId:table.id,items:items.length})]});
 return copy(row);
}
function restaurantSelfOrders(filter={}){return copy(state.selfOrders.filter(s=>!filter.status||s.status===filter.status).slice().reverse())}
function acceptRestaurantSelfOrder(selfOrderId,d={}){
 const row=state.selfOrders.find(s=>s.id===String(selfOrderId));if(!row)throw Error('سفارش QR پیدا نشد.');if(row.status!=='pending')throw Error('این سفارش QR قبلاً بررسی شده است.');
 const lines=row.items.map(i=>({goodsId:i.goodsId,quantity:i.quantity,note:row.note?'QR: '+row.note:'QR'}));
 const open=state.orders.find(o=>o.tableId===row.tableId&&!o.invoiceId&&ACTIVE_STATUSES.includes(o.status));
 const mark=(next,orderId)=>{const accepted={...row,status:'accepted',orderId,acceptedAt:nowIso(),actor:currentActor()?.name||''};next.selfOrders=state.selfOrders.map(s=>s.id===row.id?accepted:s);next.audit=[...(next.audit||state.audit),event('selforder.accepted',row.id,{orderId})]};
 let order;
 if(open)order=addRestaurantOrderItems(open.id,lines,{_beforePersist:next=>mark(next,open.id)});
 else{const table=state.tables.find(t=>t.id===row.tableId);if(!table||table.status!=='available')throw Error('میز «'+row.tableName+'» آزاد نیست و سفارش بازی هم ندارد؛ وضعیت میز را بررسی کن.');const warehouseId=String(d.warehouseId||warehouses.find(w=>w.active!==false)?.id||'');order=openRestaurantOrder({serviceType:'dine_in',tableId:row.tableId,warehouseId,waiterId:d.waiterId||null,customerName:'سفارش QR',notes:'سفارش QR مهمان'+(row.note?' · '+row.note:''),lines,_beforePersist:(next,o)=>mark(next,o.id)})}
 return {order,selfOrder:copy(state.selfOrders.find(s=>s.id===row.id))};
}
function rejectRestaurantSelfOrder(selfOrderId,reason){const row=state.selfOrders.find(s=>s.id===String(selfOrderId));if(!row)throw Error('سفارش QR پیدا نشد.');if(row.status!=='pending')throw Error('این سفارش QR قبلاً بررسی شده است.');const r=clean(reason,200);if(r.length<3)throw Error('دلیل رد سفارش QR را بنویس.');const next={...row,status:'rejected',reason:r,rejectedAt:nowIso()};persist({selfOrders:state.selfOrders.map(s=>s.id===row.id?next:s),audit:[...state.audit,event('selforder.rejected',row.id,{reason:r})]});return copy(next)}

/* ---------- انبارگردانی (شمارش فیزیکی) ---------- */
function startRestaurantStockCount(d={}){
 assertWritable();
 const w=warehouses.find(x=>x.id===String(d.warehouseId||'')&&x.active!==false);if(!w)throw Error('انبار شمارش معتبر نیست.');
 if(state.counts.some(c=>c.warehouseId===w.id&&c.status==='open'))throw Error('برای این انبار یک شمارش باز وجود دارد؛ ابتدا آن را ثبت یا لغو کن.');
 const ids=Array.isArray(d.goodsIds)&&d.goodsIds.length?d.goodsIds.map(String):goods.filter(g=>g.kind==='goods'&&g.active!==false).map(g=>g.id);
 const lines=ids.map(gid=>{const g=goods.find(x=>x.id===gid&&x.kind==='goods'&&x.active!==false);if(!g)throw Error('کالای شمارش انبارپذیر یا فعال نیست.');return {goodsId:g.id,name:g.name,unit:g.unit||'عدد',systemQty:Math.round(stockBalance(g.id,w.id)*1000)/1000,countedQty:null}});
 if(!lines.length)throw Error('کالایی برای شمارش نیست.');
 const row={id:'cnt-'+id(),number:'C-'+String(state.counts.length+1).padStart(5,'0'),warehouseId:w.id,warehouseName:w.name,status:'open',lines,startedAt:nowIso(),by:currentActor()?.name||''};
 persist({counts:[...state.counts,row],audit:[...state.audit,event('count.started',row.id,{warehouseId:w.id,items:lines.length})]});return copy(row);
}
function saveRestaurantCountLines(countId,entries){
 const c=state.counts.find(x=>x.id===String(countId));if(!c||c.status!=='open')throw Error('شمارش باز پیدا نشد.');
 const map=new Map((entries||[]).map(e=>[String(e.goodsId),e.countedQty]));
 const lines=c.lines.map(l=>{if(!map.has(l.goodsId))return l;const v=map.get(l.goodsId);return {...l,countedQty:v===''||v===null||v===undefined?null:BOF().toQty(v,'مقدار شمارش «'+l.name+'»')}});
 const next={...c,lines,updatedAt:nowIso()};persist({counts:state.counts.map(x=>x.id===c.id?next:x)});return copy(next);
}
function cancelRestaurantStockCount(countId){const c=state.counts.find(x=>x.id===String(countId));if(!c||c.status!=='open')throw Error('شمارش باز پیدا نشد.');const next={...c,status:'cancelled',cancelledAt:nowIso()};persist({counts:state.counts.map(x=>x.id===c.id?next:x),audit:[...state.audit,event('count.cancelled',c.id,{})]});return copy(next)}
/**
 * ثبت شمارش: اختلاف هر قلم نسبت به موجودی دفتری لحظه ثبت؛ کسری: ۵۱۰۵ بدهکار / موجودی بستانکار (ارزش دفتری خارج‌شده)،
 * اضافی: موجودی بدهکار / ۵۱۰۵ بستانکار (به بهای میانگین موزون). یک سند با sourceKey یکتا؛ تکرار سند نمی‌سازد.
 */
async function postRestaurantStockCount(countId,d={}){
 assertWritable();assertRestaurantPermission('stock_count',String(countId||''));
 const c=state.counts.find(x=>x.id===String(countId));if(!c)throw Error('شمارش پیدا نشد.');if(c.status==='posted')return {count:copy(c),replay:true};if(c.status!=='open')throw Error('شمارش لغو شده است.');
 if(c.lines.some(l=>l.countedQty===null||l.countedQty===undefined))throw Error('مقدار شمارش همه اقلام را وارد کن (برای قلمی که نداری ۰ بزن).');
 const sourceKey='business:restaurant-count:'+c.id,w=warehouses.find(x=>x.id===c.warehouseId);if(!w)throw Error('انبار شمارش دیگر وجود ندارد.');
 const isoDate=p5Date(d.date);let result=null;
 if(!journalEntries.some(v=>v.sourceKey===sourceKey)&&!stock.some(r=>r.restaurantCountId===c.id)){
  await runDurableBusinessTransaction(()=>{
   const vr=BOF().countVariance(c.lines.map(l=>({...l,systemQty:Math.round(stockBalance(l.goodsId,w.id)*1000)/1000,unitCost:averageUnitCost(l.goodsId,w.id)||Number(goods.find(g=>g.id===l.goodsId)?.cost||0)})));
   let next=stock.slice();const acc={};const add=(code,v)=>{acc[code]=(acc[code]||0)+v};
   for(const r of vr.rows){if(!r.delta)continue;const g=goods.find(x=>x.id===r.goodsId),stockAcct=g?.stockAccount||'1301';const before=Math.round(stockCarryingValue(r.goodsId,w.id,next));next=applyStockMovement(next,{goodsId:r.goodsId,warehouseId:w.id,quantity:r.delta,unitCost:r.unitCost,type:'stock-count',date:isoDate,reference:c.number,note:'انبارگردانی '+c.number,restaurantCountId:c.id});const value=Math.round(stockCarryingValue(r.goodsId,w.id,next))-before;r.value=value;add(stockAcct,value)}
   const lines=[];let net=0;for(const [code,v] of Object.entries(acc)){if(v>0)lines.push({accountCode:code,debit:v});else if(v<0)lines.push({accountCode:code,credit:-v});net+=v}
   if(net>0)lines.push({accountCode:'5105',credit:net});else if(net<0)lines.push({accountCode:'5105',debit:-net});
   const persistNext={stock:next};
   if(lines.length>=2){const chart=stagedRestaurantChart(['countVar']);if(chart)persistNext.chartAccounts=chart;persistNext.voucher=makeVoucher({voucherId:'biz-restcount-'+c.id,date:isoDate,description:'انبارگردانی '+c.number+' · '+w.name,lines,sourceKey,branchId:w.branchId||null})}
   atomicPersist(persistNext);result={rows:vr.rows,shortage:vr.rows.filter(r=>r.value<0).reduce((n,r)=>n-r.value,0),surplus:vr.rows.filter(r=>r.value>0).reduce((n,r)=>n+r.value,0)};
  });
 }
 if(!result){const rows=stock.filter(r=>r.restaurantCountId===c.id);const vr=c.lines.map(l=>{const m=rows.find(r=>r.goodsId===l.goodsId);return {...l,delta:m?Number(m.quantity):0,value:m?Math.round(Number(m.quantity)*Number(m.unitCost||0)):0}});result={rows:vr,shortage:vr.filter(r=>r.value<0).reduce((n,r)=>n-r.value,0),surplus:vr.filter(r=>r.value>0).reduce((n,r)=>n+r.value,0)}}
 const prev=state.counts.filter(x=>x.warehouseId===c.warehouseId&&x.status==='posted').sort((a,b)=>String(b.postedAt).localeCompare(String(a.postedAt)))[0];
 const markIdx=stock.findIndex(r=>r.restaurantCountId===c.id),endIdx=markIdx>=0?markIdx:stock.length;
 const window=stock.slice(prev&&Number.isInteger(prev.ledgerMark)?prev.ledgerMark:0,endIdx).filter(r=>r.warehouseId===c.warehouseId);
 const usage=BOF().usageVariance(window,result.rows.map(r=>({...r,warehouseId:c.warehouseId})));
 const posted={...c,status:'posted',postedAt:nowIso(),date:isoDate,lines:result.rows.map(r=>({goodsId:r.goodsId,name:r.name,unit:r.unit,systemQty:r.systemQty,countedQty:r.countedQty,delta:r.delta,unitCost:r.unitCost,value:r.value})),shortageValue:result.shortage,surplusValue:result.surplus,usage,ledgerMark:stock.length,voucherSourceKey:journalEntries.some(v=>v.sourceKey===sourceKey)?sourceKey:null,by:currentActor()?.name||''};
 await persistDurable({counts:state.counts.map(x=>x.id===c.id?posted:x),audit:[...state.audit,event('count.posted',c.id,{shortage:posted.shortageValue,surplus:posted.surplusValue})]});
 return {count:copy(posted),replay:false};
}
function restaurantStockCounts(){return copy(state.counts.slice().reverse())}

/* ---------- تاریخچه قیمت خرید و بازبینی بهای منو ---------- */
function restaurantPriceHistory(goodsId){const h=BOF().purchasePriceHistory(invoices);return goodsId?copy(h.get(String(goodsId))||[]):BOF().priceChanges(h)}
function restaurantMenuCostReview(opts={}){
 const h=BOF().purchasePriceHistory(invoices),last=gid=>{const rows=h.get(gid);return rows&&rows.length?rows[rows.length-1].unitPrice:0};
 const basis=opts.basis==='average'?'average':'last';
 const avg=gid=>{const ws=warehouses.filter(w=>w.active!==false).map(w=>[stockBalance(gid,w.id),averageUnitCost(gid,w.id)]).filter(([q])=>q>0);const q=ws.reduce((n,[x])=>n+x,0);return q>0?ws.reduce((n,[x,c])=>n+x*c,0)/q:Number(goods.find(g=>g.id===gid)?.cost||0)};
 const priceOf=gid=>basis==='last'?(last(gid)||avg(gid)):avg(gid);
 const items=restaurantMenu().filter(m=>m.recipeId).map(m=>{let unitCost=0,error='';try{unitCost=BOF().recipeUnitCost(m.recipeId,recipes,priceOf,{rollup:true}).unitCost}catch(e){error=e.message}return {goodsId:m.goodsId,name:m.name,price:m.price,unitCost,approvedCost:m.approvedCost??null,error}});
 return {basis,targetPct:Number(opts.targetPct||p5Settings().foodCostTarget||30),items:BOF().menuCostReview(items,opts.targetPct||p5Settings().foodCostTarget||30)};
}
function approveRestaurantMenuCosts(opts={}){assertRestaurantPermission('promo_manage','menu-cost');const r=restaurantMenuCostReview(opts),map=new Map(r.items.filter(i=>!i.error).map(i=>[i.goodsId,i.unitCost]));persist({menu:state.menu.map(m=>map.has(m.goodsId)?{...m,approvedCost:map.get(m.goodsId),approvedCostAt:nowIso()}:m),audit:[...state.audit,event('menu.cost.approved','menu',{items:map.size,basis:r.basis})]});return map.size}
/* آیتم آماده‌سازی (سس، خمیر، شربت پایه…): کالا + دستور تهیه؛ پخت دسته‌ای با تولید واقعی هسته. */
async function createRestaurantPrepItem(d={}){
 assertWritable();const name=clean(d.name,120);if(name.length<2)throw Error('نام آیتم آماده‌سازی معتبر نیست.');
 const inputs=(Array.isArray(d.ingredients)?d.ingredients:[]).filter(x=>x&&x.goodsId);if(!inputs.length)throw Error('آیتم آماده‌سازی باید حداقل یک ماده اولیه داشته باشد.');
 return runDurableBusinessTransaction(()=>{const good=createGood({name,kind:'goods',role:'raw',unit:clean(d.unit,20)||'کیلوگرم',price:0,cost:0,taxRate:0,category:'آماده‌سازی'});const recipe=createRecipe({name:'آماده‌سازی '+name,outputGoodId:good.id,outputQuantity:d.yieldQuantity||1,inputs:inputs.map(x=>({goodsId:String(x.goodsId),quantity:x.quantity})),description:'prep'});return {good:copy(goods.find(g=>g.id===good.id)),recipe:copy(recipe)}});
}
function restaurantPrepItems(){const menuIds=new Set(state.menu.map(m=>m.goodsId));return recipes.filter(r=>!menuIds.has(r.outputGoodId)).map(r=>{let unitCost=0;try{unitCost=BOF().recipeUnitCost(r.id,recipes,gid=>{const ws=warehouses.filter(w=>w.active!==false);const q=ws.reduce((n,w)=>n+stockBalance(gid,w.id),0);return q>0?ws.reduce((n,w)=>n+stockBalance(gid,w.id)*averageUnitCost(gid,w.id),0)/q:Number(goods.find(g=>g.id===gid)?.cost||0)},{rollup:false}).unitCost}catch{}return {recipeId:r.id,name:r.outputGoodName||r.name,goodsId:r.outputGoodId,unit:goods.find(g=>g.id===r.outputGoodId)?.unit||'',yieldQuantity:r.outputQuantity,inputs:copy(r.inputs),unitCost,onHand:Math.round(stockBalance(r.outputGoodId)*1000)/1000}})}
function batchRestaurantPrep(d={}){assertWritable();return runProductionDurable({recipeId:String(d.recipeId||''),warehouseId:String(d.warehouseId||''),batchCount:Number(d.batches||1),date:d.date||dateNow(),requestId:d.requestId||undefined})}

/* ---------- کارت هدیه (پیش‌دریافت ۲۳۰۶، شکست ۴۰۱۴) و بیعانه رزرو (۲۳۰۷، ضبط ۴۰۱۵) ---------- */
/** تسویه بخشی از مانده فاکتور فروش از محل بدهی پیش‌دریافت (کارت هدیه/بیعانه): بدهکار بدهی، بستانکار ۱۱۰۱. داخل تراکنش پایدار. */
function applyInvoiceCreditInTransaction(p){
 const inv=invoices.find(x=>x.id===p.invoiceId&&x.status==='posted'&&x.type==='sale');if(!inv)throw Error('فاکتور فروش ثبت‌شده پیدا نشد.');
 if(!(p.amount>0)||p.amount>inv.due)throw Error('مبلغ ('+p.amount+') باید بیشتر از صفر و حداکثر برابر مانده فاکتور ('+inv.due+') باشد.');
 if(journalEntries.some(v=>v.sourceKey===p.sourceKey))throw Error('این تسویه قبلاً ثبت شده است.');
 const payment={id:makeId(),invoiceId:inv.id,amount:p.amount,cashCode:p.liabilityCode,method:p.method,date:p.date,sourceKey:p.sourceKey,createdAt:nowIso()};
 let remaining=p.amount;const nextInstallments=installments.map(item=>{if(item.invoiceId!==inv.id||item.status==='cancelled'||remaining<=0)return item;const due=Math.max(0,item.amount-item.paid),allocated=Math.min(due,remaining);if(!allocated)return item;remaining-=allocated;const paid=item.paid+allocated;return {...item,paid,status:paid>=item.amount?'paid':'partial',paidAt:p.date}});
 const next={invoices:invoices.map(x=>x.id===inv.id?{...inv,paid:inv.paid+p.amount,due:inv.due-p.amount}:x),payments:[...payments,payment],installments:nextInstallments,voucher:makeVoucher({voucherId:'biz-rcredit-'+p.sourceKey.split(':').slice(2).join('-'),date:p.date,description:p.description+' · '+inv.number,lines:[{accountCode:p.liabilityCode,debit:p.amount},{accountCode:'1101',credit:p.amount},...(p.extraLines||[])],sourceKey:p.sourceKey,branchId:inv.branchId||null})};
 if(p.chart)next.chartAccounts=p.chart;atomicPersist(next);return inv;
}
/** پس از اعمال اعتبار، خلاصه تسویه سفارش (برای گزارش Z و تحلیل فروش) هم به‌روز می‌شود. */
function noteOrderCredit(invoiceId,amount,code){const o=state.orders.find(x=>x.invoiceId===invoiceId&&x.settlement);if(!o)return state.orders;const s=o.settlement;return state.orders.map(x=>x.id===o.id?{...x,settlement:{...s,payments:[...(s.payments||[]),{cashCode:code,amount}],paid:Number(s.paid||0)+amount,due:Math.max(0,Number(s.due||0)-amount)}}:x)}
const restaurantInvoice=invoiceId=>{const inv=invoices.find(x=>x.id===String(invoiceId||'')&&x.type==='sale'&&x.status==='posted');if(!inv||!/^REST-/.test(String(inv.number)))throw Error('فاکتور فروش رستوران پیدا نشد.');return inv};
function restaurantUnpaidInvoices(){return copy(invoices.filter(x=>x.type==='sale'&&x.status==='posted'&&/^REST-/.test(String(x.number))&&x.due>0).map(x=>({id:x.id,number:x.number,partyName:x.partyName,total:x.total,due:x.due,date:x.date})))}
const giftByCode=code=>{const c=BOF().normalizeGiftCode(code);return state.giftCards.find(g=>g.code===c)||null};
const todayIso=()=>businessDateIso();
function addMonthsIso(iso,months){const d=new Date(iso+'T00:00:00Z');d.setUTCMonth(d.getUTCMonth()+months);return d.toISOString().slice(0,10)}
function setRestaurantGiftSettings(d={}){assertRestaurantPermission('gift_card','settings');const bp=Math.round(Number(digits(String(d.breakagePercent??0)))*100),m=Number(digits(String(d.expiryMonths??0)));if(!Number.isInteger(bp)||bp<0||bp>9000)throw Error('نرخ شکست مورد انتظار باید بین ۰ تا ۹۰ درصد باشد.');if(!Number.isInteger(m)||m<0||m>60)throw Error('اعتبار کارت هدیه باید بین ۰ تا ۶۰ ماه باشد.');return saveP5Settings({giftBreakageBp:bp,giftExpiryMonths:m},'giftcard.settings')}
async function issueRestaurantGiftCard(d={}){
 assertWritable();
 const amount=BOF().toMoney(d.amount,'مبلغ کارت هدیه');if(amount<1000)throw Error('مبلغ کارت هدیه باید حداقل ۱٬۰۰۰ تومان باشد.');
 const cashCode=p5Cash(d.cashCode),cardId=p5Rid('gc',d.requestId);
 const existing=state.giftCards.find(g=>g.id===cardId);if(existing)return {card:copy(existing),replay:true};
 let code=d.code?BOF().normalizeGiftCode(d.code):BOF().makeGiftCode();while(!d.code&&state.giftCards.some(g=>g.code===code))code=BOF().makeGiftCode();
 if(state.giftCards.some(g=>g.code===code))throw Error('این کد کارت هدیه قبلاً صادر شده است.');
 const isoDate=p5Date(d.date),sourceKey='business:restaurant-gift-issue:'+cardId,months=Number(p5Settings().giftExpiryMonths||0);
 if(!journalEntries.some(v=>v.sourceKey===sourceKey))await runDurableBusinessTransaction(()=>{const chart=stagedRestaurantChart(['gift']);const next={voucher:makeVoucher({voucherId:'biz-restgift-'+cardId,date:isoDate,description:'فروش کارت هدیه '+code,lines:[{accountCode:cashCode,debit:amount},{accountCode:'2306',credit:amount}],sourceKey})};if(chart)next.chartAccounts=chart;atomicPersist(next)});
 const card={id:cardId,code,status:'active',customerName:clean(d.customerName,120),phone:clean(d.phone,20),breakageBp:Number(p5Settings().giftBreakageBp||0),issuedOn:isoDate,expiresOn:months>0?addMonthsIso(isoDate,months):null,events:[{id:'e-'+id(),kind:'issue',amount,cashCode,sourceKey,date:isoDate,createdAt:nowIso()}],createdAt:nowIso()};
 await persistDurable({giftCards:[...state.giftCards,card],audit:[...state.audit,event('giftcard.issued',cardId,{code,amount,cashCode})]});
 return {card:copy(card),replay:false};
}
function restaurantGiftCards(){return state.giftCards.map(g=>({...copy(g),...BOF().giftCardState(g)})).reverse()}
function restaurantGiftCard(code){const g=giftByCode(code);if(!g)throw Error('کارت هدیه‌ای با این کد پیدا نشد.');return {...copy(g),...BOF().giftCardState(g)}}
async function redeemRestaurantGiftCard(d={}){
 assertWritable();
 const card=giftByCode(d.code);if(!card)throw Error('کارت هدیه‌ای با این کد پیدا نشد.');
 if(card.status!=='active')throw Error('کارت هدیه فعال نیست ('+(card.status==='expired'?'منقضی':'مسترد')+').');
 if(card.expiresOn&&card.expiresOn<todayIso())throw Error('اعتبار این کارت هدیه در '+card.expiresOn+' تمام شده است.');
 const inv=restaurantInvoice(d.invoiceId),st=BOF().giftCardState(card),amount=d.amount===undefined||d.amount===''?Math.min(st.customerBalance,inv.due):BOF().toMoney(d.amount,'مبلغ استفاده');
 const plan=BOF().giftRedeemPlan(card,amount,card.breakageBp),eid=p5Rid('gr',d.requestId),sourceKey='business:restaurant-gift-redeem:'+eid;
 if(card.events.some(e=>e.sourceKey===sourceKey))return {card:restaurantGiftCard(card.code),replay:true};
 const isoDate=p5Date(d.date);
 if(!journalEntries.some(v=>v.sourceKey===sourceKey))await runDurableBusinessTransaction(()=>{const kinds=plan.breakageDelta?['gift','giftBreakage']:['gift'];const extra=plan.breakageDelta>0?[{accountCode:'2306',debit:plan.breakageDelta},{accountCode:'4014',credit:plan.breakageDelta}]:plan.breakageDelta<0?[{accountCode:'4014',debit:-plan.breakageDelta},{accountCode:'2306',credit:-plan.breakageDelta}]:[];applyInvoiceCreditInTransaction({invoiceId:inv.id,amount:plan.amount,liabilityCode:'2306',extraLines:extra,sourceKey,date:isoDate,description:'تسویه با کارت هدیه '+card.code,method:'gift_card',chart:stagedRestaurantChart(kinds)})});
 const ev={id:eid,kind:'redeem',amount:plan.amount,breakage:plan.breakageDelta,invoiceId:inv.id,invoiceNumber:inv.number,sourceKey,date:isoDate,createdAt:nowIso()};
 await persistDurable({giftCards:state.giftCards.map(g=>g.id===card.id?{...g,events:[...g.events,ev]}:g),orders:noteOrderCredit(inv.id,plan.amount,'2306'),audit:[...state.audit,event('giftcard.redeemed',card.id,{invoiceNumber:inv.number,amount:plan.amount,breakage:plan.breakageDelta})]});
 const fresh=invoices.find(x=>x.id===inv.id);if(fresh&&fresh.due===0)await window.HesabyarBusiness?.awardRestaurantLoyaltyDurable?.(fresh);
 return {card:restaurantGiftCard(card.code),invoice:copy(fresh),replay:false};
}
/** انقضای کارت‌های سررسیده: مانده بدهی دفتری → درآمد شکست کارت هدیه (۴۰۱۴). برای هر کارت یک‌بار. */
async function expireRestaurantGiftCards(d={}){
 assertWritable();const asOf=d.asOf?isoOrJalali(d.asOf):todayIso();let count=0,value=0;
 for(const card of state.giftCards.filter(g=>g.status==='active'&&g.expiresOn&&g.expiresOn<asOf)){
  const plan=BOF().giftExpirePlan(card),sourceKey='business:restaurant-gift-expire:'+card.id;
  if(plan.amount>0&&!journalEntries.some(v=>v.sourceKey===sourceKey))await runDurableBusinessTransaction(()=>{const chart=stagedRestaurantChart(['gift','giftBreakage']);const next={voucher:makeVoucher({voucherId:'biz-restgiftexp-'+card.id,date:card.expiresOn,description:'انقضای کارت هدیه '+card.code,lines:[{accountCode:'2306',debit:plan.amount},{accountCode:'4014',credit:plan.amount}],sourceKey})};if(chart)next.chartAccounts=chart;atomicPersist(next)});
  const ev={id:'gx-'+card.id,kind:'expire',amount:plan.customerBalance,breakage:plan.amount,sourceKey,date:card.expiresOn,createdAt:nowIso()};
  await persistDurable({giftCards:state.giftCards.map(g=>g.id===card.id?{...g,status:'expired',events:[...g.events,ev]}:g),audit:[...state.audit,event('giftcard.expired',card.id,{breakage:plan.amount})]});
  count++;value+=plan.amount;
 }
 return {count,value};
}
/** استرداد مانده کارت به مشتری (مثلاً به حکم قانون یا رضایت مدیر): بدهی دفتری بدهکار، برگشت شکست شناسایی‌شده (۴۰۱۴) بدهکار، صندوق بستانکار. */
async function refundRestaurantGiftCard(code,d={}){
 assertWritable();const card=giftByCode(code);if(!card)throw Error('کارت هدیه‌ای با این کد پیدا نشد.');if(card.status!=='active')throw Error('فقط کارت فعال قابل استرداد است.');
 assertRestaurantPermission('gift_card',card.id,{action:'refund'});const reason=clean(d.reason,200);if(reason.length<3)throw Error('دلیل استرداد کارت هدیه را بنویس.');
 const st=BOF().giftCardState(card),cashCode=p5Cash(d.cashCode),sourceKey='business:restaurant-gift-refund:'+card.id,isoDate=p5Date(d.date);if(!(st.customerBalance>0))throw Error('مانده‌ای برای استرداد نیست.');
 if(!journalEntries.some(v=>v.sourceKey===sourceKey))await runDurableBusinessTransaction(()=>{const lines=[{accountCode:'2306',debit:st.bookLiability},{accountCode:'4014',debit:st.breakage},{accountCode:cashCode,credit:st.customerBalance}];const chart=stagedRestaurantChart(st.breakage?['gift','giftBreakage']:['gift']);const next={voucher:makeVoucher({voucherId:'biz-restgiftref-'+card.id,date:isoDate,description:'استرداد کارت هدیه '+card.code,lines,sourceKey})};if(chart)next.chartAccounts=chart;atomicPersist(next)});
 const ev={id:'gf-'+card.id,kind:'refund',amount:st.customerBalance,breakage:-st.breakage,cashCode,reason,sourceKey,date:isoDate,createdAt:nowIso()};
 await persistDurable({giftCards:state.giftCards.map(g=>g.id===card.id?{...g,status:'refunded',events:[...g.events,ev]}:g),audit:[...state.audit,event('giftcard.refunded',card.id,{amount:st.customerBalance,reason})]});
 return restaurantGiftCard(card.code);
}
async function takeRestaurantDeposit(reservationId,d={}){
 assertWritable();const r=state.reservations.find(x=>x.id===String(reservationId||''));if(!r)throw Error('رزرو پیدا نشد.');
 if(!['booked','confirmed','seated'].includes(r.status))throw Error('بیعانه فقط برای رزرو فعال دریافت می‌شود.');
 if(state.deposits.some(x=>x.reservationId===r.id&&x.status==='held'))throw Error('برای این رزرو بیعانه نگه‌داشته‌شده وجود دارد.');
 const amount=BOF().toMoney(d.amount,'مبلغ بیعانه');if(!amount)throw Error('مبلغ بیعانه باید بیشتر از صفر باشد.');
 const cashCode=p5Cash(d.cashCode),depId=p5Rid('dep',d.requestId),sourceKey='business:restaurant-deposit:'+depId,isoDate=p5Date(d.date);
 const existing=state.deposits.find(x=>x.id===depId);if(existing)return copy(existing);
 if(!journalEntries.some(v=>v.sourceKey===sourceKey))await runDurableBusinessTransaction(()=>{const chart=stagedRestaurantChart(['deposit']);const next={voucher:makeVoucher({voucherId:'biz-restdep-'+depId,date:isoDate,description:'بیعانه رزرو '+r.name+' · '+r.date+' '+r.time,lines:[{accountCode:cashCode,debit:amount},{accountCode:'2307',credit:amount}],sourceKey})};if(chart)next.chartAccounts=chart;atomicPersist(next)});
 const row={id:depId,reservationId:r.id,name:r.name,phone:r.phone||'',reservationDate:r.date,amount,remaining:amount,status:'held',cashCode,events:[{kind:'received',amount,cashCode,sourceKey,date:isoDate,createdAt:nowIso()}],createdAt:nowIso()};
 await persistDurable({deposits:[...state.deposits,row],audit:[...state.audit,event('deposit.received',depId,{reservationId:r.id,amount,cashCode})]});
 return copy(row);
}
function restaurantDeposits(){return copy(state.deposits.slice().reverse().map(d=>({...d,statusLabel:BOF().DEPOSIT_STATUS[d.status]||d.status,reservationStatus:state.reservations.find(r=>r.id===d.reservationId)?.status||''})))}
/** اعمال بیعانه روی فاکتور سفارشِ همان رزرو (۲۳۰۷ بدهکار / ۱۱۰۱ بستانکار)؛ اگر بیعانه بیشتر از مانده باشد بقیه نگه‌داشته می‌ماند. */
async function applyRestaurantDeposit(depositId,d={}){
 assertWritable();const dep=state.deposits.find(x=>x.id===String(depositId||''));BOF().depositTransition(dep,'applied');
 const r=state.reservations.find(x=>x.id===dep.reservationId),order=r&&r.orderId?state.orders.find(o=>o.id===r.orderId):null;
 const invIds=order?[order.invoiceId,...((order.split&&order.split.guests)||[]).map(g=>g.invoiceId)].filter(Boolean):[];
 const invoiceId=d.invoiceId?String(d.invoiceId):invIds.find(i=>(invoices.find(x=>x.id===i)?.due||0)>0);
 if(!invoiceId||!invIds.includes(invoiceId))throw Error('بیعانه فقط روی فاکتور سفارشِ همین رزرو (پس از تسویه با مانده) اعمال می‌شود.');
 const inv=restaurantInvoice(invoiceId),amount=Math.min(dep.remaining,inv.due);if(!amount)throw Error('فاکتور این رزرو مانده پرداخت‌نشده ندارد.');
 const eid=p5Rid('da',d.requestId),sourceKey='business:restaurant-deposit-apply:'+eid,isoDate=p5Date(d.date);
 if(!journalEntries.some(v=>v.sourceKey===sourceKey))await runDurableBusinessTransaction(()=>applyInvoiceCreditInTransaction({invoiceId:inv.id,amount,liabilityCode:'2307',sourceKey,date:isoDate,description:'اعمال بیعانه رزرو '+dep.name,method:'deposit',chart:stagedRestaurantChart(['deposit'])}));
 const remaining=dep.remaining-amount,next={...dep,remaining,status:remaining?'held':'applied',events:[...dep.events,{kind:'applied',amount,invoiceId:inv.id,invoiceNumber:inv.number,sourceKey,date:isoDate,createdAt:nowIso()}]};
 await persistDurable({deposits:state.deposits.map(x=>x.id===dep.id?next:x),orders:noteOrderCredit(inv.id,amount,'2307'),audit:[...state.audit,event('deposit.applied',dep.id,{invoiceNumber:inv.number,amount})]});
 const fresh=invoices.find(x=>x.id===inv.id);if(fresh&&fresh.due===0)await window.HesabyarBusiness?.awardRestaurantLoyaltyDurable?.(fresh);
 return copy(next);
}
/** استرداد (۲۳۰۷ بدهکار / صندوق بستانکار) یا ضبط بیعانه (۲۳۰۷ بدهکار / ۴۰۱۵ بستانکار)، با دلیل و مجوز مدیر. */
async function closeRestaurantDeposit(depositId,action,d={}){
 assertWritable();const dep=state.deposits.find(x=>x.id===String(depositId||''));BOF().depositTransition(dep,action);if(action==='applied')throw Error('برای اعمال از «اعمال روی فاکتور» استفاده کن.');
 assertRestaurantPermission('gift_card',dep.id,{action});const reason=clean(d.reason,200);if(reason.length<3)throw Error('دلیل '+(action==='refunded'?'استرداد':'ضبط')+' بیعانه را بنویس.');
 const amount=dep.remaining,isoDate=p5Date(d.date),sourceKey='business:restaurant-deposit-'+(action==='refunded'?'refund':'forfeit')+':'+dep.id,cashCode=action==='refunded'?p5Cash(d.cashCode||dep.cashCode):null;
 if(!journalEntries.some(v=>v.sourceKey===sourceKey))await runDurableBusinessTransaction(()=>{const chart=stagedRestaurantChart(action==='forfeited'?['deposit','depositForfeit']:['deposit']);const next={voucher:makeVoucher({voucherId:'biz-restdep'+(action==='refunded'?'ref':'forf')+'-'+dep.id,date:isoDate,description:(action==='refunded'?'استرداد':'ضبط')+' بیعانه رزرو '+dep.name,lines:[{accountCode:'2307',debit:amount},{accountCode:action==='refunded'?cashCode:'4015',credit:amount}],sourceKey})};if(chart)next.chartAccounts=chart;atomicPersist(next)});
 const next={...dep,remaining:0,status:action,events:[...dep.events,{kind:action,amount,cashCode,reason,sourceKey,date:isoDate,createdAt:nowIso()}]};
 await persistDurable({deposits:state.deposits.map(x=>x.id===dep.id?next:x),audit:[...state.audit,event('deposit.'+action,dep.id,{amount,reason})]});
 return copy(next);
}
/** گردش نقدی کارت هدیه و بیعانه برای گزارش شیفت صندوق (دریافت مثبت، استرداد منفی). */
function backofficeCashMovements(){const out=[];for(const g of state.giftCards)for(const e of g.events||[])if(e.cashCode&&(e.kind==='issue'||e.kind==='refund'))out.push({cashCode:e.cashCode,amount:e.kind==='refund'?-e.amount:e.amount,createdAt:e.createdAt,kind:'restaurant-gift'});for(const dp of state.deposits)for(const e of dp.events||[])if(e.cashCode&&(e.kind==='received'||e.kind==='refunded'))out.push({cashCode:e.cashCode,amount:e.kind==='refunded'?-e.amount:e.amount,createdAt:e.createdAt,kind:'restaurant-deposit'});return out}

/* ---------- صندوق انعام (tip pooling) ---------- */
function restaurantTipPoolPreview(d={}){
 const from=d.from?isoOrJalali(d.from):todayIso(),to=d.to?isoOrJalali(d.to):from;if(from>to)throw Error('بازه صندوق انعام نامعتبر است.');
 const tips=state.tips.filter(t=>t.kind==='tip'&&!t.pooledIn&&t.date>=from&&t.date<=to),total=tips.reduce((n,t)=>n+Number(t.amount||0),0);
 const parts=(d.participants||[]).filter(p=>p&&p.employeeId).map(p=>{const e=employees.find(x=>x.id===String(p.employeeId)&&x.active!==false);if(!e)throw Error('کارمند انتخاب‌شده در فهرست کارکنان فعال نیست.');return {employeeId:e.id,name:e.name,role:e.restaurantRole||'waiter',hours:p.hours,weight:p.weight}});
 return {from,to,tips,total,shares:parts.length&&total?BOF().tipPoolShares(total,parts):[]};
}
function createRestaurantTipPool(d={}){
 assertWritable();assertRestaurantPermission('staff_manage','tip-pool');
 const pv=restaurantTipPoolPreview(d);if(!pv.total)throw Error('انعام تقسیم‌نشده‌ای در این بازه نیست.');if(!pv.shares.length)throw Error('حداقل یک نفر برای تقسیم انعام انتخاب کن.');
 const poolId='pool-'+id(),now=nowIso(),out=new Map();for(const t of pv.tips)out.set(t.waiterId||'',(out.get(t.waiterId||'')||0)+Number(t.amount));
 const ids=new Set(pv.tips.map(t=>t.id));
 const rows=[...[...out.entries()].map(([w,amount])=>({id:'po-'+id(),kind:'pool_out',poolId,orderId:null,waiterId:w||null,waiterName:w?employees.find(e=>e.id===w)?.name||'':'',amount,date:pv.to,createdAt:now})),...pv.shares.filter(s=>s.share>0).map(s=>({id:'pi-'+id(),kind:'pool_in',poolId,orderId:null,waiterId:s.employeeId,waiterName:s.name,amount:s.share,hours:s.hours,weight:s.weight,date:pv.to,createdAt:now}))];
 persist({tips:[...state.tips.map(t=>ids.has(t.id)?{...t,pooledIn:poolId}:t),...rows],audit:[...state.audit,event('tips.pooled',poolId,{from:pv.from,to:pv.to,total:pv.total,participants:pv.shares.length})]});
 return {poolId,from:pv.from,to:pv.to,total:pv.total,shares:pv.shares.map(s=>({employeeId:s.employeeId,name:s.name,hours:s.hours,weight:s.weight,share:s.share}))};
}

/* ---------- SLA آشپزخانه، داشبورد، پایان روز، خروجی مودیان ---------- */
function setRestaurantKdsSla(warn,late){assertRestaurantPermission('staff_manage','kds-sla');return saveP5Settings(BOF().normalizeSlaMinutes(warn,late),'kds.sla')}
const kdsSlaMinutes=()=>{const s=p5Settings();try{return BOF().normalizeSlaMinutes(s.warnMinutes??10,s.lateMinutes??15)}catch{return {warnMinutes:10,lateMinutes:15}}};
function restaurantKdsSla(d={}){const from=d.from?isoOrJalali(d.from):todayIso(),to=d.to?isoOrJalali(d.to):from;const day=t=>String(t.createdAt||'').slice(0,10);return {...BOF().kdsSla(state.tickets.filter(t=>day(t)>=from&&day(t)<=to),kdsSlaMinutes()),...kdsSlaMinutes(),from,to,stations:state.stations.map(s=>({id:s.id,name:s.name}))}}
function restaurantSalesDashboard(d={}){const from=d.from?isoOrJalali(d.from):todayIso(),to=d.to?isoOrJalali(d.to):from;return BOF().salesDashboard(state.orders,{from,to})}
function restaurantEodStatus(d={}){
 const iso=d.date?isoOrJalali(d.date):todayIso(),man=(state.eod.find(x=>x.date===iso)||{}).manual||{};
 const unpaid=invoices.filter(x=>x.type==='sale'&&x.status==='posted'&&/^REST-/.test(String(x.number))&&x.date===iso&&x.due>0).length;
 const ctx={openOrders:state.orders.filter(o=>ACTIVE_STATUSES.includes(o.status)&&!o.invoiceId).length,openTickets:state.tickets.filter(t=>['queued','preparing'].includes(t.status)).length,openShifts:shifts.filter(s=>s.status==='open').length,unpaidInvoices:unpaid,staleDeposits:state.deposits.filter(x=>x.status==='held'&&x.reservationDate&&x.reservationDate<iso).length,pendingQr:state.selfOrders.filter(s=>s.status==='pending').length,unpaidTips:Math.max(0,restaurantTipBalances().reduce((n,b)=>n+b.balance,0)),zDone:state.audit.some(e=>e.action==='report.z'&&String(e.details?.date||e.entityId||'').includes(iso)),countDone:state.counts.some(c=>c.status==='posted'&&String(c.date||'')===iso),backupDone:man.backup===true,manual:man};
 return {date:iso,...BOF().eodChecklist(ctx),closedAt:(state.eod.find(x=>x.date===iso)||{}).closedAt||null};
}
function setRestaurantEodItem(date,itemId,checked){const iso=date?isoOrJalali(date):todayIso();const row=state.eod.find(x=>x.date===iso)||{id:'eod-'+iso,date:iso,manual:{}};const next={...row,manual:{...row.manual,[clean(itemId,20)]:checked===true},updatedAt:nowIso()};persist({eod:[...state.eod.filter(x=>x.date!==iso),next],audit:[...state.audit,event('eod.item',next.id,{item:itemId,checked:checked===true})]});return restaurantEodStatus({date:iso})}
function closeRestaurantDay(date){const st=restaurantEodStatus({date});if(!st.complete)throw Error('چک‌لیست پایان روز کامل نیست: '+st.items.filter(i=>!i.ok).map(i=>i.label).join('، '));const row=state.eod.find(x=>x.date===st.date)||{id:'eod-'+st.date,date:st.date,manual:{}};const next={...row,closedAt:nowIso(),closedBy:currentActor()?.name||''};persist({eod:[...state.eod.filter(x=>x.date!==st.date),next],audit:[...state.audit,event('eod.closed',next.id,{date:st.date})]});return {...st,closedAt:next.closedAt}}
function restaurantTaxExportCsv(d={}){const from=d.from?isoOrJalali(d.from):'',to=d.to?isoOrJalali(d.to):'';return PLUS().toCsv(BOF().taxExportRows(invoices.filter(x=>/^REST-/.test(String(x.number))||invoices.some(o=>o.id===x.originalInvoiceId&&/^REST-/.test(String(o.number)))),{from,to}))}
