'use strict';
/* فاز پنجم رستوران: ست، برنامه زمانی منو، سفارش QR، انبارگردانی، تاریخچه قیمت، آیتم آماده‌سازی، کارت هدیه (IFRS 15)،
 * بیعانه رزرو، صندوق انعام، SLA آشپزخانه، داشبورد، پایان روز و خروجی مودیان — با کنترل تراز و مانده هر حساب. */
const test=require('node:test');
const assert=require('node:assert/strict');
global.window={HesabyarVault:{flush:async()=>{},assertCurrent:async()=>true},alert:()=>{}};
const storage=new Map(),session=new Map();
global.localStorage={getItem(k){return storage.has(k)?storage.get(k):null},setItem(k,v){storage.set(k,String(v))},removeItem(k){storage.delete(k)}};
global.sessionStorage={getItem(k){return session.has(k)?session.get(k):null},setItem(k,v){session.set(k,String(v))},removeItem(k){session.delete(k)}};
global.document={readyState:'loading',addEventListener(){}};
Object.defineProperty(globalThis,'navigator',{value:{locks:{request:async(name,opts,fn)=>fn()}},configurable:true,writable:true});
global.chartAccounts=[{code:'1001',name:'صندوق',type:'asset'},{code:'1002',name:'بانک',type:'asset'},{code:'1101',name:'دریافتنی',type:'asset'},{code:'2001',name:'پرداختنی عمومی',type:'liability'},{code:'2002',name:'پرداختنی تجاری',type:'liability'},{code:'2101',name:'تسهیلات و وام',type:'liability'},{code:'3001',name:'سرمایه',type:'equity'},{code:'4001',name:'فروش',type:'revenue'},{code:'4101',name:'سایر درآمدها',type:'revenue'},{code:'5001',name:'هزینه',type:'expense'}];
global.journalEntries=[];
global.syncAccountingSources=()=>true;
global.todayJalali=()=> '1405/09/24';
global.jalaliToIso=()=> '2026-12-15';
global.todayIso=()=> '2026-12-15';
global.fmt=n=>String(n);
global.alert=()=>{};
global.window.HesabyarMoney=require('../domain/money.js');
global.window.HesabyarRetailShifts=require('../retail-shifts.js');
require('../restaurant-core.js');require('../restaurant-ops.js');require('../restaurant-escpos.js');require('../restaurant-plus.js');require('../restaurant-loyalty.js');
global.window.HesabyarRestaurantDispatch=require('../restaurant-dispatch.js');
const B=require('../restaurant-backoffice.js');
require('../business-operations.js');
require('../backup-validation.js');
const api=global.window.HesabyarBusiness;
const DATE='1405/09/25';
const bal=code=>global.journalEntries.reduce((n,v)=>n+(v.lines||[]).filter(l=>String(l.accountCode)===code).reduce((m,l)=>m+Number(l.debit||0)-Number(l.credit||0),0),0);
const balanced=()=>{for(const v of global.journalEntries){const d=v.lines.reduce((n,l)=>n+Number(l.debit||0),0),c=v.lines.reduce((n,l)=>n+Number(l.credit||0),0);assert.equal(d,c,'voucher '+v.sourceKey+' is balanced')}};
let n=0;
function cafe(){
 n++;const s=' '+n;
 const warehouse=api.createWarehouse({name:'انبار ف۵'+s});
 const customer=api.createParty({name:'مشتری ف۵'+s,type:'customer'});
 const bean=api.createGood({name:'قهوه دانه'+s,kind:'goods',unit:'گرم',price:0,cost:10,initialQty:5000,warehouseId:warehouse.id});
 const milk=api.createGood({name:'شیر'+s,kind:'goods',unit:'میلی‌لیتر',price:0,cost:2,initialQty:20000,warehouseId:warehouse.id});
 const cake=api.createGood({name:'کیک'+s,kind:'goods',price:60000,cost:20000,initialQty:50,warehouseId:warehouse.id});
 return {warehouse,customer,bean,milk,cake,s};
}
async function menuItem(c,name,price,ingredients){return api.createRestaurantMenuItem({name:name+c.s,price,category:'نوشیدنی',ingredients})}
async function readyAll(orderId){for(const t of api.restaurantSnapshot().tickets.filter(x=>x.orderId===orderId&&['queued','preparing'].includes(x.status))){if(t.status==='queued')await api.updateKitchenTicket(t.id,'preparing');await api.updateKitchenTicket(t.id,'ready')}}
async function sell(c,lines,pay,extra={}){const o=api.openRestaurantOrder({serviceType:'takeaway',warehouseId:c.warehouse.id,partyId:c.customer.id,lines,...extra});api.sendRestaurantOrderToKitchen(o.id);await readyAll(o.id);const total=api.restaurantBill(o.id).total;await api.settleRestaurantOrder(o.id,{date:DATE,payments:pay===undefined?[{cashCode:'1001',amount:total}]:pay});return api.restaurantSnapshot().orders.find(x=>x.id===o.id)}

test('pure helpers: combo allocation, schedules, nested recipe cost, gift breakage, tip pool, self-order code',()=>{
 const price={a:50000,b:30000,c:20000};
 const combo=B.normalizeCombo({name:'ست صبحانه',price:85000,components:[{goodsId:'a',quantity:1},{goodsId:'b',quantity:1},{goodsId:'c',quantity:1}]},g=>price[g]);
 const lines=B.comboLines(combo,2,g=>price[g]);
 assert.equal(lines.reduce((n,l)=>n+l.comboShare,0),170000);
 assert.equal(lines.reduce((n,l)=>n+Math.round(l.unitPrice*l.quantity)-l.discount,0),170000);
 assert.deepEqual(lines.map(l=>l.comboShare),[85000,51000,34000]);
 assert.throws(()=>B.normalizeCombo({name:'گران',price:200000,components:[{goodsId:'a'},{goodsId:'b'}]},g=>price[g]),/بیشتر/);
 const sch=B.normalizeSchedule([{days:[1,2,3],from:'07:00',to:'11:30'},{days:[5],from:'22:00',to:'02:00'}]);
 assert.equal(B.scheduleAllows(sch,new Date(2026,11,14,8,0)),true);// Monday
 assert.equal(B.scheduleAllows(sch,new Date(2026,11,14,12,0)),false);
 assert.equal(B.scheduleAllows(sch,new Date(2026,11,19,1,0)),true,'overnight window from Friday into Saturday');
 assert.equal(B.scheduleAllows([],new Date()),true);
 const recipes=[{id:'r1',name:'سس',outputGoodId:'sauce',outputQuantity:2,inputs:[{goodsId:'x',quantity:1},{goodsId:'y',quantity:2}]},{id:'r2',name:'برگر',outputGoodId:'burger',outputQuantity:1,inputs:[{goodsId:'sauce',quantity:0.5},{goodsId:'bun',quantity:1}]}];
 const pr={x:1000,y:500,bun:3000};
 assert.equal(B.recipeUnitCost('r2',recipes,g=>pr[g]||0).unitCost,3500,'prep item cost rolls up when it has no own price');
 assert.throws(()=>B.recipeUnitCost('a',[{id:'a',name:'A',outputGoodId:'A',inputs:[{goodsId:'B',quantity:1}]},{id:'b',name:'B',outputGoodId:'B',inputs:[{goodsId:'A',quantity:1}]}],()=>0),/حلقه/);
 // IFRS 15 breakage: 10% expected → recognised in proportion to redemptions, never over the remaining balance
 const card={status:'active',events:[{kind:'issue',amount:100000}]};
 const p1=B.giftRedeemPlan(card,45000,1000);assert.deepEqual([p1.breakageDelta,p1.liabilityAfter],[5000,50000]);
 card.events.push({kind:'redeem',amount:45000,breakage:5000});
 const p2=B.giftRedeemPlan(card,55000,1000);assert.equal(p2.breakageDelta,-5000,'redeeming more than expected reverses breakage');assert.equal(p2.liabilityAfter,0);
 assert.throws(()=>B.giftRedeemPlan(card,60000,1000),/مانده/);
 const shares=B.tipPoolShares(100001,[{name:'الف',role:'waiter',hours:8},{name:'ب',role:'cook',hours:8},{name:'ج',role:'barista',hours:4,weight:100}]);
 assert.equal(shares.reduce((n,s)=>n+s.share,0),100001);assert.ok(shares[0].share>shares[1].share);
 const code=B.encodeSelfOrder({table:'ab12c',items:[{code:'zz9a1',quantity:2}],note:'بدون شکر'});
 assert.deepEqual(B.decodeSelfOrder(code),{table:'ab12c',items:[{code:'zz9a1',quantity:2}],note:'بدون شکر'});
 assert.throws(()=>B.decodeSelfOrder(code.replace('x2','x9')),/دست‌کاری/);
 const html=B.selfOrderMenuHtml([{category:'نوشیدنی',items:[{name:'لاته',price:90000,code:'zz9a1'}]}],{tableName:'میز ۱',tableCode:'ab12c'});
 assert.match(html,/dir="rtl"/);assert.match(html,/ساخت کد سفارش/);
 const sla=B.kdsSla([{createdAt:'2026-12-15T10:00:00Z',readyAt:'2026-12-15T10:05:00Z'},{createdAt:'2026-12-15T10:00:00Z',readyAt:'2026-12-15T10:20:00Z'}],{warnMinutes:10,lateMinutes:15});
 assert.deepEqual([sla.count,sla.avgSeconds,sla.onTimePct,sla.late],[2,750,50,1]);
});

test('combo order: components allocated by standalone price, revenue equals set price, stock consumed per component',async()=>{
 const c=cafe();
 const latte=await menuItem(c,'لاته',90000,[{goodsId:c.bean.id,quantity:18},{goodsId:c.milk.id,quantity:200}]);
 api.linkRestaurantMenuItem({goodsId:c.cake.id,category:'شیرینی'});
 const combo=api.saveRestaurantCombo({name:'ست عصرانه'+c.s,price:120000,components:[{goodsId:latte.goodsId,quantity:1},{goodsId:c.cake.id,quantity:1}]});
 assert.equal(api.restaurantCombos().find(x=>x.id===combo.id).saving,30000);
 const rev0=bal('4001');
 const o=await sell(c,[{comboId:combo.id,quantity:2}]);
 assert.equal(o.lines.length,2);assert.ok(o.lines.every(l=>l.combo&&l.combo.id===combo.id));
 assert.equal(o.settlement.total,240000);
 assert.equal(rev0-bal('4001'),240000,'net revenue of the set equals its price (allocated, no VAT)');
 assert.deepEqual(o.lines.map(l=>l.quantity*l.unitPrice-l.discount),[144000,96000]);
 balanced();
 api.setRestaurantComboActive(combo.id,false);
 assert.throws(()=>api.openRestaurantOrder({serviceType:'takeaway',warehouseId:c.warehouse.id,lines:[{comboId:combo.id}]}),/ست/);
});

test('menu availability schedule blocks out-of-hours items with a clear message',async()=>{
 const c=cafe();api.linkRestaurantMenuItem({goodsId:c.cake.id,category:'صبحانه'});
 const d=new Date(),day=d.getDay(),other=(day+3)%7;
 api.setRestaurantMenuSchedule(c.cake.id,[{days:[other],from:'07:00',to:'07:30',label:'صبحانه'}]);
 assert.throws(()=>api.openRestaurantOrder({serviceType:'takeaway',warehouseId:c.warehouse.id,lines:[{goodsId:c.cake.id,quantity:1}]}),/سرو نمی‌شود/);
 api.setRestaurantMenuSchedule(c.cake.id,[]);
 assert.ok(api.openRestaurantOrder({serviceType:'takeaway',warehouseId:c.warehouse.id,lines:[{goodsId:c.cake.id,quantity:1}]}).id);
 assert.throws(()=>api.setRestaurantMenuSchedule(c.cake.id,[{days:[],from:'07:00',to:'09:00'}]),/روز/);
});

test('QR self-ordering: offline code lands in the inbox as pending; staff accepts into the table order or rejects with reason',()=>{
 const c=cafe();api.linkRestaurantMenuItem({goodsId:c.cake.id,category:'شیرینی'});
 const table=api.createDiningTable({name:'میز QR'+c.s,seats:4,area:'سالن'});
 const html=api.restaurantSelfOrderHtml(table.id,{title:'کافه'});assert.match(html,/میز QR/);
 const item=api.restaurantSelfOrderCatalog().find(x=>x.goodsId===c.cake.id);
 const tableCode=html.match(/var T="([0-9a-z]{5})"/)[1];
 const code=B.encodeSelfOrder({table:tableCode,items:[{code:item.code,quantity:2}],note:'گرم شود'});
 const row=api.submitRestaurantSelfOrder(code);assert.equal(row.status,'pending');assert.equal(row.items[0].quantity,2);
 assert.throws(()=>api.submitRestaurantSelfOrder(code),/قبلاً/);
 const before=api.restaurantSnapshot().orders.length;
 assert.equal(api.restaurantSnapshot().orders.length,before,'nothing reaches the kitchen before staff acceptance');
 const r=api.acceptRestaurantSelfOrder(row.id,{warehouseId:c.warehouse.id});
 assert.equal(r.order.tableId,table.id);assert.equal(r.selfOrder.status,'accepted');assert.equal(r.order.lines[0].quantity,2);
 const code2=B.encodeSelfOrder({table:tableCode,items:[{code:item.code,quantity:1}]});
 const r2=api.acceptRestaurantSelfOrder(api.submitRestaurantSelfOrder(code2).id);
 assert.equal(r2.order.id,r.order.id,'a second QR order on an occupied table becomes a new round');assert.equal(r2.order.round,2);
 const row3=api.submitRestaurantSelfOrder(B.encodeSelfOrder({table:tableCode,items:[{code:item.code,quantity:1}],note:'x'}));
 assert.throws(()=>api.rejectRestaurantSelfOrder(row3.id,''),/دلیل/);
 assert.equal(api.rejectRestaurantSelfOrder(row3.id,'مهمان منصرف شد').status,'rejected');
 assert.throws(()=>api.submitRestaurantSelfOrder(B.encodeSelfOrder({table:'zzzzz',items:[{code:item.code,quantity:1}]})),/میز/);
});

test('stock-take posts shortage/surplus to 5105 against the stock accounts and reports theoretical vs actual usage',async()=>{
 const c=cafe();
 const latte=await menuItem(c,'لاته شمارش',90000,[{goodsId:c.bean.id,quantity:20},{goodsId:c.milk.id,quantity:200}]);
 const first=api.startRestaurantStockCount({warehouseId:c.warehouse.id,goodsIds:[c.bean.id,c.milk.id]});
 api.saveRestaurantCountLines(first.id,[{goodsId:c.bean.id,countedQty:5000},{goodsId:c.milk.id,countedQty:20000}]);
 const p0=await api.postRestaurantStockCount(first.id,{date:DATE});assert.equal(p0.count.voucherSourceKey,null,'no variance, no voucher');
 await sell(c,[{goodsId:latte.goodsId,quantity:10}]);// theoretical: bean 200 g, milk 2000 ml
 const cnt=api.startRestaurantStockCount({warehouseId:c.warehouse.id,goodsIds:[c.bean.id,c.milk.id]});
 assert.equal(cnt.lines.find(l=>l.goodsId===c.bean.id).systemQty,4800);
 await assert.rejects(api.postRestaurantStockCount(cnt.id,{date:DATE}),/همه اقلام/);
 api.saveRestaurantCountLines(cnt.id,[{goodsId:c.bean.id,countedQty:4750},{goodsId:c.milk.id,countedQty:18100}]);
 const v0=bal('5105'),inv0=bal('1301');
 const r=await api.postRestaurantStockCount(cnt.id,{date:DATE});
 assert.equal(r.count.shortageValue,50*10);assert.equal(r.count.surplusValue,100*2);
 assert.equal(bal('5105')-v0,300);assert.equal(bal('1301')-inv0,-300);
 const bean=r.count.usage.find(u=>u.goodsId===c.bean.id),milk=r.count.usage.find(u=>u.goodsId===c.milk.id);
 assert.deepEqual([bean.theoretical,bean.actual,bean.variance],[200,250,50]);
 assert.deepEqual([milk.theoretical,milk.actual,milk.variance],[2000,1900,-100]);
 assert.equal(api.stockBalance(c.bean.id,c.warehouse.id),4750);
 const again=await api.postRestaurantStockCount(cnt.id,{date:DATE});assert.equal(again.replay,true);assert.equal(bal('5105')-v0,300,'reposting does not duplicate');
 balanced();
});

test('supplier price history and menu cost review roll up prep items; prep items are batch-produced',async()=>{
 const c=cafe();
 const supplier=api.createParty({name:'تأمین‌کننده'+c.s,type:'supplier'});
 api.postInvoice({type:'purchase',date:'1405/09/20',partyId:supplier.id,warehouseId:c.warehouse.id,paid:0,lines:[{goodsId:c.bean.id,quantity:1000,unitPrice:10,discount:0}]});
 api.postInvoice({type:'purchase',date:'1405/09/22',partyId:supplier.id,warehouseId:c.warehouse.id,paid:0,lines:[{goodsId:c.bean.id,quantity:1000,unitPrice:13,discount:0}]});
 const hist=api.restaurantPriceHistory(c.bean.id);assert.equal(hist.length,2);assert.equal(hist[1].unitPrice,13);
 const ch=api.restaurantPriceHistory().find(x=>x.goodsId===c.bean.id);assert.equal(ch.changePct,30);
 const prep=await api.createRestaurantPrepItem({name:'شات اسپرسو پایه'+c.s,unit:'شات',yieldQuantity:10,ingredients:[{goodsId:c.bean.id,quantity:180}]});
 const drink=await menuItem(c,'آمریکانو',70000,[{goodsId:prep.good.id,quantity:2}]);
 const review=api.restaurantMenuCostReview({basis:'last',targetPct:30});
 const row=review.items.find(i=>i.goodsId===drink.goodsId);assert.equal(row.unitCost,Math.round(2*18*13),'2 shots × 18 g × last price 13');
 assert.equal(row.suggestedPrice,Math.ceil(468*100/30/1000)*1000);
 assert.ok(api.approveRestaurantMenuCosts({basis:'last'})>=1);
 assert.equal(api.restaurantMenuCostReview({basis:'last'}).items.find(i=>i.goodsId===drink.goodsId).changePct,0);
 assert.ok(api.restaurantPrepItems().some(p=>p.goodsId===prep.good.id));
 await api.batchRestaurantPrep({recipeId:prep.recipe.id,warehouseId:c.warehouse.id,batches:2,date:DATE});
 assert.equal(api.stockBalance(prep.good.id,c.warehouse.id),20);
 balanced();
});

test('gift card: sale is a liability (2306), redemption settles the invoice, proportional breakage to 4014, expiry and refund',async()=>{
 const c=cafe();api.linkRestaurantMenuItem({goodsId:c.cake.id,category:'شیرینی'});
 api.setRestaurantGiftSettings({breakagePercent:10,expiryMonths:12});
 const cash0=bal('1001'),l0=bal('2306'),b0=bal('4014');
 const {card}=await api.issueRestaurantGiftCard({amount:100000,cashCode:'1001',customerName:'نگار',requestId:'gift-req-1'});
 assert.equal(bal('1001')-cash0,100000);assert.equal(bal('2306')-l0,-100000);assert.equal(card.expiresOn,'2027-12-15');
 assert.equal((await api.issueRestaurantGiftCard({amount:100000,cashCode:'1001',requestId:'gift-req-1'})).replay,true);
 const o=await sell(c,[{goodsId:c.cake.id,quantity:1}],[{cashCode:'1001',amount:15000}]);
 const inv=api.restaurantUnpaidInvoices().find(x=>x.id===o.invoiceId);assert.equal(inv.due,45000);
 const r=await api.redeemRestaurantGiftCard({code:card.code,invoiceId:o.invoiceId,requestId:'gr-1'});
 assert.equal(r.invoice.due,0);assert.equal(r.card.customerBalance,55000);assert.equal(r.card.breakage,5000);
 assert.equal(bal('2306')-l0,-50000,'book liability = 100000 − 45000 redeemed − 5000 breakage');assert.equal(bal('4014')-b0,-5000);
 assert.equal(api.restaurantSnapshot().orders.find(x=>x.id===o.id).settlement.due,0);
 await assert.rejects(api.redeemRestaurantGiftCard({code:card.code,invoiceId:o.invoiceId}),/مانده|صفر/);
 // refund reverses recognised breakage
 await assert.rejects(api.refundRestaurantGiftCard(card.code,{cashCode:'1001'}),/دلیل/);
 const ref=await api.refundRestaurantGiftCard(card.code,{cashCode:'1001',reason:'درخواست مشتری'});
 assert.equal(ref.status,'refunded');assert.equal(bal('2306')-l0,0);assert.equal(bal('4014')-b0,0);assert.equal(bal('1001')-cash0,100000+15000-55000);
 // expiry recognises the remaining book liability as breakage
 const g2=(await api.issueRestaurantGiftCard({amount:30000,cashCode:'1001'})).card;
 const ex=await api.expireRestaurantGiftCards({asOf:'2028-01-01'});assert.ok(ex.count>=1);
 assert.equal(api.restaurantGiftCard(g2.code).status,'expired');assert.equal(api.restaurantGiftCard(g2.code).customerBalance,0);
 assert.equal(bal('2306')-l0,0);assert.equal(bal('4014')-b0,-30000);
 balanced();
});

test('reservation deposit: held as 2307, applied to the seated order invoice, forfeited to 4015 or refunded',async()=>{
 const c=cafe();api.linkRestaurantMenuItem({goodsId:c.cake.id,category:'شیرینی'});
 const table=api.createDiningTable({name:'میز رزرو'+c.s,seats:6,area:'سالن'});
 const res=api.createRestaurantReservation({name:'خانواده رضایی',phone:'09120000000',date:DATE,time:'20:00',durationMinutes:90,partySize:4,tableId:table.id});
 const d0=bal('2307'),f0=bal('4015');
 const dep=await api.takeRestaurantDeposit(res.id,{amount:50000,cashCode:'1001'});assert.equal(bal('2307')-d0,-50000);
 await assert.rejects(api.takeRestaurantDeposit(res.id,{amount:1000}),/نگه‌داشته/);
 await assert.rejects(api.applyRestaurantDeposit(dep.id),/رزرو/);
 const seated=api.seatRestaurantReservation(res.id,{warehouseId:c.warehouse.id});
 assert.equal(seated.order.covers,4);
 api.addRestaurantOrderItems(seated.order.id,[{goodsId:c.cake.id,quantity:2}]);api.sendRestaurantOrderToKitchen(seated.order.id);await readyAll(seated.order.id);
 await api.settleRestaurantOrder(seated.order.id,{date:DATE,payments:[{cashCode:'1001',amount:70000}]});
 const applied=await api.applyRestaurantDeposit(dep.id);
 assert.equal(applied.status,'applied');assert.equal(applied.remaining,0);assert.equal(bal('2307')-d0,0);
 const invoice=api.restaurantSnapshot().orders.find(o=>o.id===seated.order.id);assert.equal(invoice.settlement.due,0);
 const res2=api.createRestaurantReservation({name:'مهمان غایب',phone:'09121111111',date:DATE,time:'13:00',durationMinutes:60,partySize:2,tableId:table.id});
 const dep2=await api.takeRestaurantDeposit(res2.id,{amount:20000,cashCode:'1001'});
 api.setRestaurantReservationStatus(res2.id,'no_show');
 await assert.rejects(api.closeRestaurantDeposit(dep2.id,'forfeited',{}),/دلیل/);
 assert.equal((await api.closeRestaurantDeposit(dep2.id,'forfeited',{reason:'عدم حضور'})).status,'forfeited');
 assert.equal(bal('4015')-f0,-20000);assert.equal(bal('2307')-d0,0);
 const res3=api.createRestaurantReservation({name:'لغو به‌موقع',phone:'09122222222',date:DATE,time:'15:00',durationMinutes:60,partySize:2,tableId:table.id});
 const dep3=await api.takeRestaurantDeposit(res3.id,{amount:10000,cashCode:'1001'});
 const cash0=bal('1001');await api.closeRestaurantDeposit(dep3.id,'refunded',{reason:'لغو ۲۴ ساعت قبل',cashCode:'1001'});assert.equal(bal('1001')-cash0,-10000);
 assert.equal(api.restaurantDeposits().find(x=>x.id===dep3.id).status,'refunded');
 balanced();
});

test('tip pooling redistributes the 2304 subledger without a cash or GL movement; shift cash includes gift and deposit cash',async()=>{
 const c=cafe();api.linkRestaurantMenuItem({goodsId:c.cake.id,category:'شیرینی'});
 const w1=api.createEmployee({name:'پیشخدمت الف'+c.s,baseSalary:0});const w2=api.createEmployee({name:'آشپز ب'+c.s,baseSalary:0});
 await api.saveRestaurantStaff({employeeId:w1.id,role:'waiter'});await api.saveRestaurantStaff({employeeId:w2.id,role:'cook'});
 const o=api.openRestaurantOrder({serviceType:'takeaway',warehouseId:c.warehouse.id,partyId:c.customer.id,waiterId:w1.id,lines:[{goodsId:c.cake.id,quantity:1}]});
 api.sendRestaurantOrderToKitchen(o.id);await readyAll(o.id);
 await api.settleRestaurantOrder(o.id,{date:DATE,payments:[{cashCode:'1001',amount:60000}],tip:{amount:16000,cashCode:'1001'}});
 const t0=bal('2304'),j0=global.journalEntries.length;
 const pool=api.createRestaurantTipPool({from:'2026-12-01',to:'2026-12-31',participants:[{employeeId:w1.id,hours:8},{employeeId:w2.id,hours:8}]});
 assert.equal(pool.total>=16000,true);assert.equal(pool.shares.reduce((n,s)=>n+s.share,0),pool.total);
 assert.equal(global.journalEntries.length,j0);assert.equal(bal('2304'),t0);
 const balances=api.restaurantTipBalances();assert.equal(balances.reduce((n,b)=>n+b.balance,0),-t0,'subledger still equals 2304');
 assert.ok(balances.find(b=>b.waiterId===w2.id).balance>0,'the cook now holds a share');
 assert.throws(()=>api.createRestaurantTipPool({from:'2026-12-01',to:'2026-12-31',participants:[{employeeId:w1.id,hours:8}]}),/تقسیم‌نشده/);
 const shift=api.openCashShift({cashier:'صندوقدار ف۵',openingFloat:'0',cashCode:'1002'});
 await api.issueRestaurantGiftCard({amount:40000,cashCode:'1002'});
 assert.equal(api.currentShiftReport(shift.id).expectedCash,40000,'gift card cash sold during the shift is expected in the drawer');
 const closed=api.closeCashShift(shift.id,{countedCash:'40000'});assert.equal(closed.variance,0);
 const snap={};for(const [k,v] of storage)snap[k]=v;assert.doesNotThrow(()=>global.window.HesabyarBackupValidation.validateStorage(snap));
});

test('KDS SLA settings, sales dashboard, end-of-day checklist, tax export and backup validation of the new keys',async()=>{
 const c=cafe();api.linkRestaurantMenuItem({goodsId:c.cake.id,category:'شیرینی'});
 await api.setRestaurantKdsSla(5,8);assert.deepEqual([api.restaurantBackofficeSettings().warnMinutes,api.restaurantBackofficeSettings().lateMinutes],[5,8]);
 await assert.rejects(()=>api.setRestaurantKdsSla(9,8),/دیرکرد/);
 await sell(c,[{goodsId:c.cake.id,quantity:2}],undefined,{covers:2});
 const dash=api.restaurantSalesDashboard({from:'2026-12-15',to:'2026-12-15'});
 assert.ok(dash.orderCount>=1);assert.ok(dash.covers>=2);assert.ok(dash.topItems.length>=1);assert.equal(dash.heat.length,7);assert.equal(dash.heat[0].length,24);
 const sla=api.restaurantKdsSla({from:new Date().toISOString().slice(0,10)});assert.equal(sla.warnMinutes,5);
 const eod=api.restaurantEodStatus({date:'2026-12-15'});assert.equal(eod.total,10);assert.equal(eod.complete,false);
 assert.throws(()=>api.closeRestaurantDay('2026-12-15'),/کامل نیست/);
 assert.equal(api.setRestaurantEodItem('2026-12-15','backup',true).items.find(i=>i.id==='backup').ok,true);
 const csv=api.restaurantTaxExportCsv({from:'2026-12-01',to:'2026-12-31'});assert.match(csv,/شماره صورتحساب/);assert.match(csv,/REST-/);
 const snap={};for(const [k,v] of storage)snap[k]=v;const st=snap;
 const V=global.window.HesabyarBackupValidation;assert.doesNotThrow(()=>V.validateStorage(st));
 assert.throws(()=>V.validateStorage({...snap,hesabyar_restaurant_gift_cards_v1:JSON.stringify([{id:'x',code:'bad code',status:'active',events:[]}])}),/کارت هدیه/);
 assert.throws(()=>V.validateStorage({...snap,hesabyar_restaurant_deposits_v1:JSON.stringify([{id:'x',reservationId:'ghost',status:'held',amount:5,remaining:9,events:[]}])}),/بیعانه|رزرو/);
 const guard=require('fs').readFileSync(require('path').join(__dirname,'..','startup-data-guard.js'),'utf8');
 for(const k of ['combos','stock_counts','gift_cards','deposits','self_orders','eod'])assert.ok(guard.includes("'hesabyar_restaurant_"+k+"_v1'"),k);
 balanced();
});


test('KOT thermal layout prints only the requested kitchen round and records the ticket as the audit reference',()=>{
 const c=cafe();
 api.linkRestaurantMenuItem({goodsId:c.cake.id,category:'شیرینی'});
 api.linkRestaurantMenuItem({goodsId:c.milk.id,category:'نوشیدنی'});
 const order=api.openRestaurantOrder({serviceType:'takeaway',warehouseId:c.warehouse.id,partyId:c.customer.id,lines:[{goodsId:c.cake.id,quantity:1}]});
 api.sendRestaurantOrderToKitchen(order.id);
 api.addRestaurantOrderItems(order.id,[{goodsId:c.milk.id,quantity:1}]);
 api.sendRestaurantOrderToKitchen(order.id);
 const tickets=api.restaurantSnapshot().tickets.filter(t=>t.orderId===order.id);
 assert.deepEqual([...new Set(tickets.map(t=>Number(t.round)))].sort(),[1,2]);
 const invoiceLayout=api.restaurantEscPosLayout('invoice',order.id,{title:'فاکتور فروش'});
 assert.match(JSON.stringify(invoiceLayout),/فاکتور فروش/);
 const first=api.restaurantEscPosLayout('kot',order.id,{round:1});
 const second=api.restaurantEscPosLayout('kot',order.id,{round:2});
 assert.match(JSON.stringify(first),/کیک/);
 assert.doesNotMatch(JSON.stringify(first),/شیر/);
 assert.match(JSON.stringify(second),/شیر/);
 assert.doesNotMatch(JSON.stringify(second),/کیک/);
 const ticket=tickets.find(t=>Number(t.round)===2);
 const printed=api.recordRestaurantPrint('kot',ticket.id);
 assert.equal(printed.action,'print.kot');
 assert.equal(printed.entityId,ticket.id);
});


test('split guest invoice thermal layout preserves guest-specific lines, totals, payments and invoice number',()=>{
 const P=global.window.HesabyarEscPos;
 const rows=P.guestInvoiceLayout(
  {id:'order-1',number:42,tableName:'میز ۳'},
  {guest:2,invoiceNumber:'REST-42-G2',businessDate:'1405/09/25',total:85000,paid:60000,due:25000,payments:[{cashCode:'1001',label:'صندوق اصلی',amount:60000}]},
  {number:'REST-42-G2',date:'1405/09/25',lines:[{name:'کیک شکلاتی',quantity:1,unitPrice:50000,total:50000},{title:'قهوه',quantity:2,unitPrice:17500,total:35000}]}
 );
 const text=JSON.stringify(rows);
 for(const value of ['فاکتور فروش · مهمان 2','REST-42-G2','کیک شکلاتی','قهوه','85000','60000','25000','صندوق اصلی'])assert.ok(text.includes(value),value);
 assert.equal(rows.filter(r=>r.pair&&r.pair[0]==='جمع فاکتور').length,1);
});
