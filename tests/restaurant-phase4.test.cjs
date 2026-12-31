'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
global.window={HesabyarVault:{flush:async()=>{},assertCurrent:async()=>true},alert:()=>{}};
const storage=new Map();
global.localStorage={getItem(k){return storage.has(k)?storage.get(k):null},setItem(k,v){storage.set(k,String(v))},removeItem(k){storage.delete(k)}};
global.document={readyState:'loading',addEventListener(){}};
Object.defineProperty(globalThis,'navigator',{value:{locks:{request:async(name,opts,fn)=>fn()}},configurable:true,writable:true});
global.chartAccounts=[{code:'1001',name:'صندوق',type:'asset'},{code:'1002',name:'بانک',type:'asset'},{code:'1101',name:'دریافتنی',type:'asset'},{code:'2001',name:'پرداختنی عمومی',type:'liability'},{code:'2002',name:'پرداختنی تجاری',type:'liability'},{code:'2101',name:'تسهیلات و وام',type:'liability'},{code:'2201',name:'بدهی‌های بلندمدت',type:'liability'},{code:'3001',name:'سرمایه',type:'equity'},{code:'4001',name:'فروش',type:'revenue'},{code:'5001',name:'هزینه',type:'expense'}];
global.journalEntries=[];
global.syncAccountingSources=()=>true;
global.todayJalali=()=> '1405/09/24';
global.jalaliToIso=()=> '2026-12-15';
global.todayIso=()=> '2026-12-15';
global.fmt=n=>String(n);
global.alert=()=>{};
global.window.HesabyarMoney=require('../domain/money.js');
global.window.HesabyarRetailShifts=require('../retail-shifts.js');
require('../restaurant-core.js');
require('../restaurant-ops.js');
require('../restaurant-escpos.js');
const P=require('../restaurant-plus.js');
require('../business-operations.js');
require('../backup-validation.js');
const Guard=require('../startup-data-guard.js');
const api=global.window.HesabyarBusiness;
const DATE='1405/09/25',ISO='2026-12-15';

const ledger=()=>global.journalEntries;
function assertLedgerBalanced(){for(const v of ledger()){const d=v.lines.reduce((n,x)=>n+x.debit,0),c=v.lines.reduce((n,x)=>n+x.credit,0);assert.equal(d,c,'voucher '+v.sourceKey+' must balance');assert.ok(v.lines.every(x=>Number.isSafeInteger(x.debit)&&Number.isSafeInteger(x.credit)))}}
const bal=(code,filter=()=>true)=>ledger().filter(filter).reduce((n,v)=>n+v.lines.filter(x=>x.accountCode===code).reduce((m,x)=>m+x.debit-x.credit,0),0);
const invoicesRaw=()=>JSON.parse(storage.get('hesabyar_business_invoices_v1')||'[]');
const local=(h,m)=>new Date(2026,11,15,h,m).toISOString();
let n=0;
function cafe(){
 n++;const suffix=' '+n;
 const warehouse=api.createWarehouse({name:'انبار فاز چهار'+suffix});
 const customer=api.createParty({name:'مشتری فاز چهار'+suffix,type:'customer'});
 const milk=api.createGood({name:'شیر'+suffix,kind:'goods',unit:'لیتر',price:0,cost:300,initialQty:20,warehouseId:warehouse.id});
 const bean=api.createGood({name:'قهوه'+suffix,kind:'goods',unit:'کیلوگرم',price:0,cost:50000,initialQty:3,warehouseId:warehouse.id});
 const cake=api.createGood({name:'کیک'+suffix,kind:'goods',price:4000,cost:1500,initialQty:30,warehouseId:warehouse.id});
 return {warehouse,customer,milk,bean,cake,suffix};
}
async function latte(c,price=5000){const r=await api.createRestaurantMenuItem({name:'لاته'+c.suffix,price,taxRate:0,category:'نوشیدنی گرم'+c.suffix,ingredients:[{goodsId:c.milk.id,quantity:0.2},{goodsId:c.bean.id,quantity:0.018}]});api.linkRestaurantMenuItem({goodsId:c.cake.id,category:'شیرینی'+c.suffix});return r}
async function readyAll(orderId){for(const t of api.restaurantSnapshot().tickets.filter(x=>x.orderId===orderId&&['queued','preparing'].includes(x.status))){if(t.status==='queued')await api.updateKitchenTicket(t.id,'preparing');await api.updateKitchenTicket(t.id,'ready')}}
const order=id=>api.restaurantSnapshot().orders.find(o=>o.id===id);

test('table map: default zones, VIP table, occupancy time and total, bill requested, reservation colour; edit, rename and remove rules',async()=>{
 const c=cafe();await latte(c);
 const zones=api.ensureRestaurantZones().map(z=>z.name);
 for(const z of ['سالن','تراس','VIP'])assert.ok(zones.includes(z));
 const terrace=api.createRestaurantZone('حیاط'+c.suffix);
 assert.throws(()=>api.createRestaurantZone('حیاط'+c.suffix),/قبلاً/);
 const vip=api.createDiningTable({name:'V1'+c.suffix,area:'VIP',seats:6});
 const t2=api.createDiningTable({name:'T2'+c.suffix,area:terrace.name,seats:2});
 {const zl=api.restaurantZones();const tz=zl.find(z=>z.name===terrace.name);assert.equal(tz.tableCount,1,'zone chip shows its active table count');for(const z of zl)assert.ok(Number.isInteger(z.tableCount),'every zone has a numeric table count: '+z.name)}
 const o=api.openRestaurantOrder({serviceType:'dine_in',tableId:vip.id,warehouseId:c.warehouse.id,partyId:c.customer.id,lines:[{goodsId:c.cake.id,quantity:2}]});
 const later=new Date(Date.parse(order(o.id).createdAt)+25*60000).toISOString();
 let cell=api.restaurantTableMap({now:later}).find(z=>z.zone==='VIP').tables.find(t=>t.id===vip.id);
 assert.equal(cell.status,'occupied');assert.equal(cell.total,8000);assert.equal(cell.minutes,25);assert.equal(cell.orderNumber,o.number);
 api.requestRestaurantBill(o.id);
 cell=api.restaurantTableMap({now:later}).find(z=>z.zone==='VIP').tables.find(t=>t.id===vip.id);
 assert.equal(cell.status,'bill');assert.equal(cell.label,'درخواست صورت‌حساب');
 api.createRestaurantReservation({date:DATE,time:'20:00',durationMinutes:90,partySize:2,name:'رزرو نقشه',phone:'09120000000',tableId:t2.id});
 const at=new Date(2026,11,15,19,45).toISOString();
 const t2cell=api.restaurantTableMap({now:at,date:ISO}).find(z=>z.zone===terrace.name).tables.find(t=>t.id===t2.id);
 assert.equal(t2cell.status,'reserved');assert.equal(t2cell.reservation.name,'رزرو نقشه');
 const free=api.restaurantTableMap({now:new Date(2026,11,15,12,0).toISOString(),date:ISO}).find(z=>z.zone===terrace.name).tables.find(t=>t.id===t2.id);
 assert.equal(free.status,'free');
 // edit and remove
 api.updateDiningTable(vip.id,{name:'V1b'+c.suffix,seats:8});
 assert.equal(order(o.id).tableName,'V1b'+c.suffix,'open order follows the renamed table');
 assert.throws(()=>api.removeDiningTable(vip.id),/اشغال/);
 assert.throws(()=>api.removeDiningTable(t2.id),/رزرو فعال/);
 assert.throws(()=>api.removeRestaurantZone(terrace.id),/میز فعال/);
 const t3=api.createDiningTable({name:'T3'+c.suffix,area:'تراس',seats:2});
 assert.equal(api.removeDiningTable(t3.id),true);
 assert.ok(!api.restaurantTableMap().some(z=>z.tables.some(t=>t.id===t3.id)),'removed table leaves the map');
 api.renameRestaurantZone(terrace.id,'حیاط پشتی'+c.suffix);
 assert.equal(api.restaurantSnapshot().tables.find(t=>t.id===t2.id).area,'حیاط پشتی'+c.suffix);
});

test('order types and queue: takeaway and counter get daily queue numbers that reset on a new day, printed on bill/KOT; ready-for-pickup list',async()=>{
 const c=cafe();await latte(c);
 const q1=api.openRestaurantOrder({serviceType:'takeaway',warehouseId:c.warehouse.id,partyId:c.customer.id,date:'2026-12-20',lines:[{goodsId:c.cake.id,quantity:1}]});
 const q2=api.openRestaurantOrder({serviceType:'counter',warehouseId:c.warehouse.id,partyId:c.customer.id,date:'2026-12-20',lines:[{goodsId:c.cake.id,quantity:1}]});
 const dine=api.openRestaurantOrder({serviceType:'dine_in',tableId:api.createDiningTable({name:'صف'+c.suffix,area:'سالن',seats:2}).id,warehouseId:c.warehouse.id,partyId:c.customer.id,lines:[{goodsId:c.cake.id,quantity:1}]});
 assert.equal(q1.queueNumber,1);assert.equal(q2.queueNumber,2);assert.equal(dine.queueNumber,undefined,'dine-in has no queue number');
 const next=api.openRestaurantOrder({serviceType:'takeaway',warehouseId:c.warehouse.id,partyId:c.customer.id,date:'2026-12-21',lines:[{goodsId:c.cake.id,quantity:1}]});
 assert.equal(next.queueNumber,1,'queue numbers reset daily');
 assert.equal(P.nextQueueNumber([{queueDate:'2026-12-20',queueNumber:7},{queueDate:'2026-12-21',queueNumber:2}],'2026-12-20'),8);
 assert.throws(()=>api.openRestaurantOrder({serviceType:'counter',tableId:'x',warehouseId:c.warehouse.id,partyId:c.customer.id,lines:[{goodsId:c.cake.id,quantity:1}]}),/میز ندارد/);
 api.sendRestaurantOrderToKitchen(q2.id);
 assert.match(api.restaurantKotHtml(q2.id),/صف ۲|صف 2/);
 assert.match(api.restaurantBillHtml(q2.id),/شماره صف/);
 let board=api.restaurantPickupBoard('2026-12-20');
 assert.deepEqual(board.preparing.map(x=>x.queueNumber),[1,2]);assert.equal(board.ready.length,0);
 assert.throws(()=>api.markRestaurantPickedUp(q2.id),/آماده/);
 await readyAll(q2.id);
 board=api.restaurantPickupBoard('2026-12-20');
 assert.deepEqual(board.ready.map(x=>x.queueNumber),[2]);
 const r=await api.settleRestaurantOrder(q2.id,{date:DATE,payments:[{cashCode:'1001',amount:4000}]});
 assert.equal(r.order.settlement.queueNumber,2);
 assert.deepEqual(api.restaurantPickupBoard('2026-12-20').ready.map(x=>x.queueNumber),[2],'paid but not yet handed over stays on the pickup list');
 api.markRestaurantPickedUp(q2.id);
 assert.equal(api.restaurantPickupBoard('2026-12-20').ready.length,0);
 assert.ok(api.restaurantSnapshot().audit.some(e=>e.action==='order.picked_up'&&e.entityId===q2.id));
});

test('kitchen stations: category and item routing, KDS and KOT per station, per-station printer, and fire-later held items',async()=>{
 const c=cafe();const item=await latte(c);
 const stations=api.ensureRestaurantStations();
 const kitchen=stations.find(s=>s.name==='آشپزخانه'),bar=stations.find(s=>s.name==='بار/کافه');
 assert.ok(kitchen.isDefault);
 api.saveRestaurantStation({id:bar.id,name:bar.name,printer:'escpos',categories:['نوشیدنی گرم'+c.suffix]});
 const pastry=api.saveRestaurantStation({name:'شیرینی'+c.suffix,printer:'html',goodsIds:[c.cake.id]});
 assert.equal(api.restaurantStations().find(s=>s.id===bar.id).printer,'escpos');
 const t=api.createDiningTable({name:'ایستگاه'+c.suffix,area:'سالن',seats:4});
 const o=api.openRestaurantOrder({serviceType:'dine_in',tableId:t.id,warehouseId:c.warehouse.id,partyId:c.customer.id,lines:[{goodsId:item.good.id,quantity:1},{goodsId:c.cake.id,quantity:1},{goodsId:c.cake.id,quantity:2,hold:true}]});
 const sent=api.sendRestaurantOrderToKitchen(o.id);
 assert.equal(sent.length,2,'held line is not sent');
 assert.equal(sent.find(x=>x.goodsId===item.good.id).stationId,bar.id,'category routing');
 assert.equal(sent.find(x=>x.goodsId===c.cake.id).stationId,pastry.id,'item routing beats category');
 const barBoard=api.restaurantKdsBoard(Date.now(),{stationId:bar.id});
 assert.equal(barBoard.length,1);assert.deepEqual(barBoard[0].tickets.map(x=>x.itemName),['لاته'+c.suffix]);
 assert.equal(api.restaurantKdsBoard(Date.now(),{stationId:kitchen.id}).filter(g=>g.orderId===o.id).length,0);
 const barKot=api.restaurantKotHtml(o.id,{stationId:bar.id});
 assert.ok(barKot.includes('لاته'+c.suffix)&&!barKot.includes('کیک'+c.suffix)&&barKot.includes('ایستگاه: بار/کافه'));
 assert.throws(()=>api.restaurantKotHtml(o.id,{stationId:kitchen.id}),/ایستگاه/);
 const lay=api.restaurantEscPosLayout('kot',o.id,{stationId:pastry.id});
 assert.ok(JSON.stringify(lay).includes('کیک'+c.suffix)&&!JSON.stringify(lay).includes('لاته'+c.suffix));
 await readyAll(o.id);
 assert.notEqual(order(o.id).status,'ready','held item keeps the order from being ready');
 await assert.rejects(api.settleRestaurantOrder(o.id,{date:DATE,payments:[{cashCode:'1001',amount:17000}]}),/ارسال نشده/);
 assert.throws(()=>api.sendRestaurantOrderToKitchen(o.id),/ارسال بعدی|نگه داشته/);
 const fired=api.fireRestaurantHeldItems(o.id);
 assert.equal(fired.length,1);assert.equal(fired[0].stationId,pastry.id);assert.equal(fired[0].quantity,2);
 assert.throws(()=>api.fireRestaurantHeldItems(o.id),/نگه‌داشته‌ای/);
 await readyAll(o.id);
 const r=await api.settleRestaurantOrder(o.id,{date:DATE,payments:[{cashCode:'1001',amount:17000}]});
 assert.equal(r.invoice.total,17000);
 assert.ok(api.restaurantSnapshot().audit.some(e=>e.action==='order.held.fired'));
 assert.equal(P.stationFor('x','none',[{id:'a',active:false},{id:'b'}]),'b');
 assert.equal(P.ticketsForStation([{id:1},{id:2,stationId:'b'}],'a',[{id:'a',isDefault:true},{id:'b'}]).length,1,'legacy tickets go to the default station');
});

test('happy hour: time window, weekday, scope and overnight rules; best discount wins and reaches invoice lines with an audit trail',async()=>{
 const c=cafe();const item=await latte(c,10000);
 assert.throws(()=>api.saveRestaurantPriceRule({name:'بد',type:'percent',value:120,from:'16:00',to:'18:00'}),/درصد/);
 const happy=api.saveRestaurantPriceRule({name:'ساعت خوش'+c.suffix,type:'percent',value:20,from:'16:00',to:'18:00',categories:['نوشیدنی گرم'+c.suffix]});
 api.saveRestaurantPriceRule({name:'کیک عصر'+c.suffix,type:'amount',value:500,from:'16:00',to:'18:00',goodsIds:[c.cake.id]});
 const at=local(17,0),weekday=new Date(at).getDay();
 const o=api.openRestaurantOrder({serviceType:'takeaway',warehouseId:c.warehouse.id,partyId:c.customer.id,at,lines:[{goodsId:item.good.id,quantity:2},{goodsId:c.cake.id,quantity:3}]});
 assert.equal(o.lines[0].discount,4000);assert.equal(o.lines[0].priceRule.name,'ساعت خوش'+c.suffix);
 assert.equal(o.lines[1].discount,1500);
 const off=api.openRestaurantOrder({serviceType:'takeaway',warehouseId:c.warehouse.id,partyId:c.customer.id,at:local(18,0),lines:[{goodsId:item.good.id,quantity:1}]});
 assert.equal(off.lines[0].discount,0,'end of window is exclusive');
 assert.ok(api.restaurantSnapshot().audit.some(e=>e.action==='pricing.rule.applied'&&e.entityId===o.id&&e.details.discount===4000));
 api.sendRestaurantOrderToKitchen(o.id);await readyAll(o.id);
 const r=await api.settleRestaurantOrder(o.id,{date:DATE,payments:[{cashCode:'1001',amount:26500}]});
 assert.equal(r.invoice.total,20000-4000+12000-1500);
 assert.equal(r.invoice.lines[0].discount,4000);
 // pure rule semantics: overnight window belongs to the start day, scope and validity
 const rule=P.normalizePriceRule({name:'شب',type:'percent',value:10,from:'22:00',to:'02:00',days:[5]});
 assert.equal(P.ruleApplies(rule,{goodsId:'g'},{dateIso:ISO,weekday:5,minutes:23*60}),true);
 assert.equal(P.ruleApplies(rule,{goodsId:'g'},{dateIso:ISO,weekday:6,minutes:60}),true,'01:00 Saturday belongs to Friday night');
 assert.equal(P.ruleApplies(rule,{goodsId:'g'},{dateIso:ISO,weekday:5,minutes:60}),false);
 const dated=P.normalizePriceRule({name:'محدود',type:'amount',value:100,from:'00:00',to:'23:59',validFrom:'2026-12-16'});
 assert.equal(P.ruleApplies(dated,{goodsId:'g'},{dateIso:ISO,weekday,minutes:600}),false);
 const best=P.bestPriceRule([{id:'1',kind:'rule',...P.normalizePriceRule({name:'الف',type:'percent',value:10,from:'00:00',to:'23:59'})},{id:'2',kind:'rule',...P.normalizePriceRule({name:'دوم',type:'amount',value:1500,from:'00:00',to:'23:59'})}],{goodsId:'g',quantity:1,unitPrice:10000},{dateIso:ISO,weekday,minutes:600});
 assert.equal(best.rule.id,'2');assert.equal(best.discount,1500);
 api.setRestaurantPricingActive(happy.id,false);
 const later=api.openRestaurantOrder({serviceType:'takeaway',warehouseId:c.warehouse.id,partyId:c.customer.id,at,lines:[{goodsId:item.good.id,quantity:1}]});
 assert.equal(later.lines[0].discount,0,'deactivated rule no longer applies');
 assertLedgerBalanced();
});

test('promo codes: percent and fixed, validity window, minimum, usage limit counting open orders, item-level discount; all audited and on the invoice',async()=>{
 const c=cafe();const item=await latte(c,10000);
 const code='OFF10X'+n;
 api.saveRestaurantPromo({code,type:'percent',value:10,maxUses:1});
 assert.throws(()=>api.saveRestaurantPromo({code,type:'amount',value:1000}),/قبلاً/);
 api.saveRestaurantPromo({code:'OLD'+n,type:'amount',value:1000,validTo:'2026-12-01'});
 api.saveRestaurantPromo({code:'BIG'+n,type:'amount',value:3000,minSubtotal:50000});
 const mk=()=>api.openRestaurantOrder({serviceType:'takeaway',warehouseId:c.warehouse.id,partyId:c.customer.id,lines:[{goodsId:item.good.id,quantity:2}]});
 const a=mk(),b=mk();
 assert.throws(()=>api.applyRestaurantPromo(a.id,'old'+n),/تمام شده/);
 assert.throws(()=>api.applyRestaurantPromo(a.id,'BIG'+n),/حداقل مبلغ/);
 assert.throws(()=>api.applyRestaurantPromo(a.id,'NOPE'),/پیدا نشد/);
 const bill=api.applyRestaurantPromo(a.id,code.toLowerCase());
 assert.equal(bill.promoDiscount,2000);assert.equal(bill.total,18000);assert.equal(bill.promoCode,code);
 assert.throws(()=>api.applyRestaurantPromo(b.id,code),/سقف استفاده/,'an open order already holds the only use');
 // item-level discount on b, audited
 const lb=api.setRestaurantLineDiscount(b.id,0,{type:'percent',value:25,reason:'مشتری دائمی'});
 assert.equal(lb.lines[0].lineDiscount,5000);
 assert.throws(()=>api.setRestaurantLineDiscount(b.id,0,{type:'amount',value:100,reason:''}),/دلیل/);
 for(const o of [a,b]){api.sendRestaurantOrderToKitchen(o.id);await readyAll(o.id)}
 const ra=await api.settleRestaurantOrder(a.id,{date:DATE,payments:[{cashCode:'1001',amount:18000}]});
 assert.equal(ra.invoice.total,18000);
 assert.equal(ra.invoice.lines[0].discount,2000,'promo discount allocated into the invoice line');
 assert.equal(ra.order.settlement.promoCode,code);assert.equal(ra.order.settlement.promoDiscount,2000);
 assert.equal(api.restaurantPricing().promos.find(p=>p.code===code).uses,1);
 const rb=await api.settleRestaurantOrder(b.id,{date:DATE,payments:[{cashCode:'1001',amount:15000}]});
 assert.equal(rb.invoice.total,15000);assert.equal(rb.invoice.lines[0].discount,5000);
 const c3=mk();
 assert.throws(()=>api.applyRestaurantPromo(c3.id,code),/سقف استفاده/,'settled use counts toward the limit');
 const amt=api.saveRestaurantPromo({code:'FIX'+n,type:'amount',value:1500});
 assert.equal(api.applyRestaurantPromo(c3.id,'FIX'+n).promoDiscount,1500);
 assert.equal(api.removeRestaurantPromo(c3.id).discount,0);
 api.setRestaurantPricingActive(amt.id,false);
 assert.throws(()=>api.applyRestaurantPromo(c3.id,'FIX'+n),/غیرفعال/);
 const audit=api.restaurantSnapshot().audit;
 for(const action of ['promo.created','promo.applied','promo.rejected','pricing.line_discount','promo.removed'])assert.ok(audit.some(e=>e.action===action),action+' audited');
 assertLedgerBalanced();
});

test('customer club: link by phone, earn points to a liability, redeem as a discount that releases it; postings balance and revenue reconciles',async()=>{
 const c=cafe();const item=await latte(c,10000);
 api.setRestaurantLoyaltyConfig({enabled:true,earnPer:1000,pointValue:10,minRedeem:5});
 const o1=api.openRestaurantOrder({serviceType:'takeaway',warehouseId:c.warehouse.id,lines:[{goodsId:item.good.id,quantity:2}]});
 assert.throws(()=>api.attachRestaurantCustomer(o1.id,{phone:'0912 123 45'+String(n).padStart(2,'0')}),/نام مشتری/);
 const phone='0912123'+String(4500+n);
 const linked=api.attachRestaurantCustomer(o1.id,{phone,name:'مهمان باشگاه'+c.suffix});
 assert.equal(linked.created,true);
 assert.equal(api.findRestaurantCustomerByPhone('+98'+phone.slice(1)).id,linked.party.id,'phone lookup normalises +98');
 assert.throws(()=>api.redeemRestaurantPoints(o1.id,5),/کافی نیست/);
 api.sendRestaurantOrderToKitchen(o1.id);await readyAll(o1.id);
 const r1=await api.settleRestaurantOrder(o1.id,{date:DATE,payments:[{cashCode:'1001',amount:20000}]});
 assert.equal(r1.order.settlement.pointsEarned,20);
 assert.equal(bal('2305'),-200,'earned points are a liability (20 × 10)');
 assert.equal(bal('4012'),200,'and reduce revenue until redeemed');
 let prof=api.restaurantCustomerProfile(linked.party.id);
 assert.equal(prof.visits,1);assert.equal(prof.spend,20000);assert.equal(prof.points,20);
 // second visit: redeem 15 points = 150 toman discount, earn on the net
 const o2=api.openRestaurantOrder({serviceType:'takeaway',warehouseId:c.warehouse.id,lines:[{goodsId:c.cake.id,quantity:1}]});
 api.attachRestaurantCustomer(o2.id,{phone});
 assert.throws(()=>api.redeemRestaurantPoints(o2.id,3),/حداقل/);
 assert.throws(()=>api.redeemRestaurantPoints(o2.id,21),/کافی نیست/);
 const b2=api.redeemRestaurantPoints(o2.id,15);
 assert.equal(b2.loyaltyDiscount,150);assert.equal(b2.total,3850);
 const o3=api.openRestaurantOrder({serviceType:'takeaway',warehouseId:c.warehouse.id,lines:[{goodsId:c.cake.id,quantity:1}]});api.attachRestaurantCustomer(o3.id,{phone});
 assert.throws(()=>api.redeemRestaurantPoints(o3.id,10),/کافی نیست/,'points reserved by an open order cannot be spent twice');
 api.cancelRestaurantOrder(o3.id,'تست');
 assert.match(api.restaurantBillHtml(o2.id),/امتیاز باشگاه مشتریان/);
 api.sendRestaurantOrderToKitchen(o2.id);await readyAll(o2.id);
 const revenue0=bal('4001');
 const r2=await api.settleRestaurantOrder(o2.id,{date:DATE,payments:[{cashCode:'1001',amount:3850}]});
 assert.equal(r2.invoice.total,3850);
 assert.equal(r2.order.settlement.pointsRedeemed,15);assert.equal(r2.order.settlement.pointsEarned,3);
 assert.equal(bal('4001')-revenue0,-3850,'invoice revenue is net of the redemption');
 assert.equal(bal('2305',v=>v.sourceKey==='business:restaurant-loyalty-redeem:'+o2.id),150);
 // liability = outstanding points × value; total revenue (4001+4012) = cash received − value of points still outstanding
 prof=api.restaurantCustomerProfile(linked.party.id);
 assert.equal(prof.points,20-15+3);assert.equal(prof.visits,2);
 assert.equal(bal('2305'),-(prof.points*10));
 assert.equal(-(bal('4001',v=>v.sourceKey&&v.sourceKey.includes(o1.id)||v.sourceKey&&v.sourceKey.includes(o2.id)||(v.sourceKey||'').includes(r1.invoice.id)||(v.sourceKey||'').includes(r2.invoice.id))+bal('4012')),20000+3850-prof.points*10,'recognised revenue (4001 net of 4012) = cash received − value of points still outstanding');
 assert.ok(global.chartAccounts.some(a=>a.code==='2305'&&a.type==='liability')&&global.chartAccounts.some(a=>a.code==='4012'&&a.type==='revenue'));
 // split with points applied: the whole redemption lands on the chosen guest's share (not refused, not spread)
 const o4=api.openRestaurantOrder({serviceType:'takeaway',warehouseId:c.warehouse.id,lines:[{goodsId:c.cake.id,quantity:2}]});api.attachRestaurantCustomer(o4.id,{phone});api.redeemRestaurantPoints(o4.id,5);
 api.sendRestaurantOrderToKitchen(o4.id);await readyAll(o4.id);
 const sp4=api.createRestaurantSplit(o4.id,{mode:'equal',guests:2,loyaltyGuest:2});
 assert.equal(sp4.loyaltyGuest,2);assert.deepEqual(sp4.guests.map(g=>g.total),[4000,3950]);assert.equal(sp4.total,api.restaurantBill(o4.id).total);
 assert.ok(api.cancelRestaurantSplit(o4.id));
 assertLedgerBalanced();
});

test('reports: sales by item, category, hour, order type, waiter and payment reconcile with the ledger; menu engineering classes; best-sellers; CSV',async()=>{
 const c=cafe();const item=await latte(c,10000);
 const w=api.createEmployee({name:'پیشخدمت گزارش'+c.suffix});
 const bank=api.createBankAccount({name:'کارتخوان گزارش'+c.suffix,accountCode:'1190'+n});
 const rows=[];
 for(const [svc,lines,pay] of [['takeaway',[{goodsId:item.good.id,quantity:3}],[{cashCode:'1001',amount:30000}]],['counter',[{goodsId:c.cake.id,quantity:2}],[{cashCode:bank.accountCode,amount:5000}]],['delivery',[{goodsId:item.good.id,quantity:1},{goodsId:c.cake.id,quantity:1}],[{cashCode:'1001',amount:14000}]]]){
  const o=api.openRestaurantOrder({serviceType:svc,warehouseId:c.warehouse.id,partyId:c.customer.id,waiterId:svc==='takeaway'?w.id:null,customerName:'گیرنده',delivery:{phone:'09121112233',address:'خیابان آزمایش'},lines});
  api.sendRestaurantOrderToKitchen(o.id);await readyAll(o.id);
  rows.push(await api.settleRestaurantOrder(o.id,{date:DATE,payments:pay}));
 }
 const a=api.restaurantSalesAnalysis({from:ISO,to:ISO});
 const mine=new Set(rows.map(r=>r.invoice.id));
 const invTotal=invoicesRaw().filter(x=>x.type==='sale'&&String(x.number).startsWith('REST-')).reduce((s,x)=>s+x.total,0);
 assert.equal(a.total,invTotal,'report total equals posted restaurant sale invoices');
 const ledgerRevenue=-bal('4001',v=>[...mine].some(id=>(v.sourceKey||'')==='business:invoice:'+id));
 assert.equal(rows.reduce((s,r)=>s+r.invoice.total,0),ledgerRevenue,'ledger revenue for these invoices equals their totals (no tax)');
 assert.equal(a.paymentsTotal,a.total,'payments plus credit equal sales');
 assert.equal(a.byOrderType.reduce((s,x)=>s+x.total,0),a.total);
 assert.equal(a.byHour.reduce((s,x)=>s+x.total,0),a.total);
 assert.equal(a.byWaiter.reduce((s,x)=>s+x.total,0),a.total);
 assert.equal(a.byCategory.reduce((s,x)=>s+x.net,0),a.byItem.reduce((s,x)=>s+x.net,0));
 assert.ok(a.byWaiter.some(x=>x.label==='پیشخدمت گزارش'+c.suffix));
 assert.ok(a.byPayment.some(x=>x.key===bank.accountCode&&x.amount>=5000));
 assert.ok(a.byOrderType.some(x=>x.key==='counter'&&x.label==='پیشخوان'));
 const lat=a.byItem.find(x=>x.goodsId===item.good.id);assert.equal(lat.quantity,4);assert.equal(lat.category,'نوشیدنی گرم'+c.suffix);
 assert.equal(a.bestSellers[0].goodsId,item.good.id);
 const me=a.menuEngineering.items.find(x=>x.goodsId===item.good.id);
 assert.ok(Number.isSafeInteger(me.unitCost)&&me.unitCost>0&&me.class);
 const csv=api.restaurantSalesCsv({from:ISO,to:ISO},'item');
 assert.ok(csv.startsWith('\ufeff'));assert.ok(csv.includes('لاته'+c.suffix));
 assert.throws(()=>api.restaurantSalesCsv({},'nope'),/بعد/);
 // pure Kasavana-Smith classification
 const m=P.menuEngineering([{goodsId:'a',name:'A',quantity:50,net:500000},{goodsId:'b',name:'B',quantity:45,net:270000},{goodsId:'c',name:'C',quantity:5,net:75000},{goodsId:'d',name:'D',quantity:4,net:20000},{goodsId:'e',name:'E',quantity:1,net:100}],g=>({a:4000,b:4000,c:5000,d:4000,e:null})[g]);
 const cls=Object.fromEntries(m.items.map(x=>[x.goodsId,x.classLabel]));
 assert.deepEqual(cls,{a:'ستاره',b:'اسب کار',c:'معما',d:'سگ',e:'بدون بهای رسپی'});
 assert.equal(P.toCsv([['=1+1','-x','a"b',5]]),'\ufeff\'=1+1,\'-x,"a""b",5','CSV formula injection guard and quoting');
});

test('Z-report: sales, payments, tips, voids, waste, refunds and open orders; printable 80/58 mm and CSV',async()=>{
 const c=cafe();const item=await latte(c,10000);
 const o=api.openRestaurantOrder({serviceType:'takeaway',warehouseId:c.warehouse.id,partyId:c.customer.id,lines:[{goodsId:item.good.id,quantity:1},{goodsId:c.cake.id,quantity:1}]});
 api.sendRestaurantOrderToKitchen(o.id);
 api.voidRestaurantOrderLine(o.id,1,{reason:'اشتباه ثبت شد'});
 await readyAll(o.id);
 await api.settleRestaurantOrder(o.id,{date:DATE,payments:[{cashCode:'1001',amount:10000}],tip:{amount:500,cashCode:'1001'}});
 await api.refundRestaurantOrder(o.id,{full:true,restock:true,reason:'مشتری ناراضی',payments:[{cashCode:'1001',amount:10000}],requestId:'z-ref-'+n,date:DATE});
 await api.recordRestaurantManualWaste({goodsId:c.milk.id,warehouseId:c.warehouse.id,quantity:1,reasonCode:'spoilage',requestId:'z-w-'+n,date:DATE});
 api.openRestaurantOrder({serviceType:'takeaway',warehouseId:c.warehouse.id,partyId:c.customer.id,lines:[{goodsId:c.cake.id,quantity:1}]});
 const z=api.restaurantZReport(ISO);
 const rep=api.restaurantReport({from:ISO,to:ISO});
 assert.equal(z.total,rep.total);assert.equal(z.tips,rep.tips);assert.ok(z.tipsCash>=500);
 assert.ok(z.voidCount>=1&&z.voidValue>=4000);assert.ok(z.refundCount>=1&&z.refundTotal>=10000);assert.ok(z.wasteCount>=1&&z.wasteTotal>0);
 assert.ok(z.openOrderCount>=1&&z.openOrderTotal>=4000);
 assert.equal(z.netAfterRefunds,z.total-z.refundTotal);
 assert.equal(z.paymentsTotal,z.payments.reduce((s,p)=>s+p.amount,0));
 const h80=api.restaurantZReportHtml(ISO,{width:'80'}),h58=api.restaurantZReportHtml(ISO,{width:'58'});
 assert.match(h80,/size:80mm/);assert.match(h58,/size:58mm/);assert.match(h58,/سفارش‌های باز/);assert.match(h80,/ضایعات/);
 const csv=api.restaurantZReportCsv(ISO);assert.ok(csv.startsWith('\ufeff')&&csv.includes('انعام نقدی'));
 assert.ok(api.restaurantSnapshot().audit.some(e=>e.action==='report.z'));
});

test('par levels: low-stock alert, purchase suggestion from consumption, and a draft purchase through the shared draft flow',async()=>{
 const c=cafe();const item=await latte(c,10000);
 const supplier=api.createParty({name:'تأمین‌کننده شیر'+c.suffix,type:'supplier'});
 assert.throws(()=>api.setRestaurantParLevel({goodsId:c.milk.id,warehouseId:c.warehouse.id,par:0}),/par/);
 assert.throws(()=>api.setRestaurantParLevel({goodsId:c.milk.id,warehouseId:c.warehouse.id,par:5,supplierId:c.customer.id}),/تأمین‌کننده/);
 api.setRestaurantParLevel({goodsId:c.milk.id,warehouseId:c.warehouse.id,par:19,leadDays:2,supplierId:supplier.id});
 api.setRestaurantParLevel({goodsId:c.bean.id,warehouseId:c.warehouse.id,par:1,leadDays:1});
 assert.equal(api.restaurantLowStock().filter(x=>x.warehouseId===c.warehouse.id).length,0);
 // sell 10 lattes: 2 litres milk consumed today
 const o=api.openRestaurantOrder({serviceType:'takeaway',warehouseId:c.warehouse.id,partyId:c.customer.id,lines:[{goodsId:item.good.id,quantity:10}]});
 api.sendRestaurantOrderToKitchen(o.id);await readyAll(o.id);
 await api.settleRestaurantOrder(o.id,{date:DATE,payments:[{cashCode:'1001',amount:100000}]});
 const low=api.restaurantLowStock().filter(x=>x.warehouseId===c.warehouse.id);
 assert.deepEqual(low.map(x=>x.goodsId),[c.milk.id]);assert.equal(low[0].balance,18);assert.equal(low[0].missing,1);
 const sug=api.restaurantPurchaseSuggestion({days:7,date:ISO}).filter(x=>x.warehouseId===c.warehouse.id);
 const milk=sug.find(x=>x.goodsId===c.milk.id);
 assert.ok(milk,'milk suggested');
 assert.equal(milk.avgDaily,Math.round(2/7*1000)/1000);
 assert.equal(milk.quantity,Math.ceil((19-18+2/7*2)*1000)/1000);
 assert.equal(milk.unitCost,300);
 assert.ok(!sug.some(x=>x.goodsId===c.bean.id),'bean stays above par after lead-time consumption');
 const draft=await api.createRestaurantPurchaseDraft({supplierId:supplier.id,warehouseId:c.warehouse.id,days:7,date:ISO});
 const saved=api.getBusinessDraft(draft.draftId);
 assert.equal(saved.type,'invoice');assert.equal(saved.payload.type,'purchase');assert.equal(saved.payload.partyId,supplier.id);
 assert.equal(saved.payload.lines[0].goodsId,c.milk.id);assert.equal(saved.payload.lines[0].quantity,milk.quantity);
 assert.ok(api.listBusinessDrafts('invoice').some(x=>x.id===draft.draftId));
 await assert.rejects(api.createRestaurantPurchaseDraft({supplierId:c.customer.id,warehouseId:c.warehouse.id}),/تأمین‌کننده/);
 // pure: no suggestion when projected stock stays above par
 assert.deepEqual(P.purchaseSuggestion([{goodsId:'g',warehouseId:'w',par:5,leadDays:1}],()=>10,()=>7,{days:7}),[]);
});

test('digital menu: categories, prices and 86 status, local QR (matches reference encoder), no external resources',async()=>{
 const c=cafe();const item=await latte(c,12000);
 api.setRestaurantMenuAvailability(c.cake.id,false,'تمام شد');
 const html=api.restaurantDigitalMenuHtml({title:'کافه آزمایش',url:'https://cafe.example/menu'});
 assert.ok(html.includes('نوشیدنی گرم'+c.suffix)&&html.includes('لاته'+c.suffix)&&html.includes('۱۲٬۰۰۰'));
 assert.match(html,/ناموجود/);assert.match(html,/<svg/);
 assert.ok(!/\s(src|href)=["']?https?:/i.test(html),'no external resource is loaded');
 assert.throws(()=>api.restaurantDigitalMenuHtml({url:'javascript:alert(1)'}),/http/);
 assert.ok(item);
 // reference matrices produced by the python qrcode package (version, mask fixed), row-major '1' = dark
 const ref=require('./fixtures/qr-reference.json');
 assert.ok(ref.cases.length>=8&&ref.cases.some(r=>r.version>=7),'reference set covers version-info versions');
 for(const r of ref.cases){const q=P.qrMatrix(r.text,{version:r.version,mask:r.mask});assert.deepEqual(q.modules.map(row=>row.map(x=>x?'1':'0').join('')),r.rows,'QR v'+r.version+' mask '+r.mask)}
 const auto=P.qrMatrix('https://cafe.example/menu');assert.equal(auto.version,2);assert.ok(auto.mask>=0&&auto.mask<8);
});

test('backup validation and startup guard know every phase-4 key',()=>{
 const snap=Object.fromEntries([...storage.entries()].filter(([k])=>k.startsWith('hesabyar_')));
 assert.doesNotThrow(()=>global.window.HesabyarBackupValidation.validateStorage(snap));
 for(const k of ['zones','stations','promos','loyalty','loyalty_rules','par','staff']){
  const key='hesabyar_restaurant_'+k+'_v1';
  assert.ok(require('fs').readFileSync(require('path').join(__dirname,'..','backup-validation.js'),'utf8').includes("'"+key+"'"),key+' in backup validation');
  assert.ok(require('fs').readFileSync(require('path').join(__dirname,'..','startup-data-guard.js'),'utf8').includes("'"+key+"'"),key+' in startup guard');
 }
 const bad={...snap,hesabyar_restaurant_loyalty_v1:JSON.stringify([{id:'x',kind:'gift',partyId:'p',points:1,value:1}])};
 const validate=global.window.HesabyarBackupValidation?.validateStorage;
 if(typeof validate==='function'){assert.throws(()=>validate(bad),/امتیاز/);assert.throws(()=>validate({...snap,hesabyar_restaurant_par_v1:JSON.stringify([{id:'p',goodsId:'ghost',warehouseId:'w',par:1}])}),/سطح نگهداری|ارتباط/)}
 else assert.fail('backup validator not found');
 assert.doesNotThrow(()=>Guard.validateStorage(global.localStorage));
});

test('manager-only actions: void, comp, discount, refund, price override and Z-report are denied without a manager PIN and logged with who did what',async()=>{
 const c=cafe();const item=await latte(c,10000);
 const o=api.openRestaurantOrder({serviceType:'takeaway',warehouseId:c.warehouse.id,partyId:c.customer.id,lines:[{goodsId:item.good.id,quantity:2},{goodsId:c.cake.id,quantity:1}]});
 assert.equal(api.restaurantPermissionState().enforced,false,'single-user mode until a manager PIN exists');
 await assert.rejects(api.saveRestaurantStaff({name:'مدیر بدون رمز',role:'manager'}),/PIN/);
 const mgr=await api.saveRestaurantStaff({name:'مدیر شیفت',role:'manager',pin:'4826'});
 await assert.rejects(api.saveRestaurantStaff({name:'پیشخدمت بدون PIN',role:'waiter'}),/مدیریت کارکنان/,'once a manager PIN exists only a signed-in manager edits staff');
 await api.restaurantSignIn(mgr.id,'4826');
 const waiter=await api.saveRestaurantStaff({name:'پیشخدمت بدون PIN',role:'waiter'});
 const cashier=await api.saveRestaurantStaff({name:'صندوقدار',role:'cashier',pin:'1111'});
 const cook=await api.saveRestaurantStaff({name:'آشپز شیفت',role:'cook'});
 api.restaurantSignOut();
 // one staff model: the role lives on the shared employee record; the restaurant key only stores PIN credentials
 const emps=JSON.parse(storage.get('hesabyar_business_employees_v1'));
 assert.equal(emps.find(e=>e.id===waiter.id).restaurantRole,'waiter');assert.equal(emps.find(e=>e.id===mgr.id).restaurantRole,'manager');
 assert.ok(JSON.parse(storage.get('hesabyar_restaurant_staff_v1')).every(s=>s.employeeId&&!('role' in s)&&!('name' in s)));
 assert.equal(api.restaurantStaff().find(s=>s.id===waiter.id).hasPin,false);
 assert.equal(api.restaurantPermissionState().enforced,true);
 assert.ok(!JSON.stringify(api.restaurantSnapshot().staff).includes('4826')&&!api.restaurantSnapshot().staff.some(s=>s.pinHash),'PIN hash never leaves storage via the snapshot');
 assert.ok(JSON.parse(storage.get('hesabyar_restaurant_staff_v1')).every(s=>!s.pinHash||/^[0-9a-f]{64}$/.test(s.pinHash)));
 assert.throws(()=>api.voidRestaurantOrderLine(o.id,1,{reason:'اشتباه ثبت شد'}),/فقط برای مدیر/);
 await api.restaurantSignIn(waiter.id);
 assert.throws(()=>api.voidRestaurantOrderLine(o.id,1,{reason:'اشتباه ثبت شد'}),/پیشخدمت بدون PIN/);
 assert.throws(()=>api.voidRestaurantOrderLine(o.id,1,{mode:'comp',reason:'مهمان مدیر'}),/مهمانی/);
 assert.throws(()=>api.setRestaurantBillAdjustments(o.id,{discountType:'amount',discountValue:1000}),/تخفیف/);
 assert.throws(()=>api.setRestaurantLineDiscount(o.id,0,{type:'amount',value:500,reason:'دلیل تست'}),/تخفیف/);
 assert.throws(()=>api.openRestaurantOrder({serviceType:'takeaway',warehouseId:c.warehouse.id,partyId:c.customer.id,lines:[{goodsId:c.cake.id,quantity:1,unitPrice:1000}]}),/تغییر قیمت/);
 assert.throws(()=>api.restaurantZReport(ISO),/گزارش Z/);
 assert.throws(()=>api.saveRestaurantPromo({code:'NOPE'+n,type:'amount',value:100}),/مدیریت قیمت/);
 assert.doesNotThrow(()=>api.setRestaurantBillAdjustments(o.id,{discountType:'none',serviceChargePercent:10}),'service charge without a discount needs no manager');
 await assert.rejects(api.restaurantSignIn(cashier.id,'9999'),/PIN/);
 await api.restaurantSignIn(waiter.id);
 api.sendRestaurantOrderToKitchen(o.id);
 api.restaurantSignOut();
 await api.restaurantSignIn(cook.id);
 await readyAll(o.id);
 api.restaurantSignOut();
 await api.restaurantSignIn(cashier.id,'1111');
 const r=await api.settleRestaurantOrder(o.id,{date:DATE,payments:[{cashCode:'1001',amount:26400}]});
 await assert.rejects(api.refundRestaurantOrder(o.id,{full:true,restock:true,reason:'برگشت تست',payments:[],requestId:'perm-'+n,date:DATE}),/برگشت/);
 await assert.rejects(api.restaurantSignIn(mgr.id,'0000'),/PIN/);
 await api.restaurantSignIn(mgr.id,'4826');
 assert.equal(api.restaurantOperator().role,'manager');
 const ref=await api.refundRestaurantOrder(o.id,{lines:[{invoiceLineIndex:1,quantity:1}],restock:true,reason:'برگشت تست',payments:[],requestId:'perm-'+n,date:DATE});
 assert.ok(ref);
 const z=api.restaurantZReport(ISO);assert.equal(z.by,'مدیر شیفت');
 const o2=api.openRestaurantOrder({serviceType:'takeaway',warehouseId:c.warehouse.id,partyId:c.customer.id,lines:[{goodsId:c.cake.id,quantity:2,unitPrice:3500}]});
 assert.deepEqual(o2.lines[0].priceOverride,{from:4000,to:3500});
 api.voidRestaurantOrderLine(o2.id,0,{reason:'تأیید مدیر'});
 const audit=api.restaurantSnapshot().audit;
 const denied=audit.filter(e=>e.action==='permission.denied');
 assert.ok(denied.length>=7);
 assert.ok(denied.some(e=>e.details.action==='void'&&e.actor===null),'denial without sign-in is logged');
 assert.ok(denied.some(e=>e.details.action==='void'&&e.actor&&e.actor.name==='پیشخدمت بدون PIN'),'denial records who tried');
 assert.ok(denied.some(e=>e.details.action==='refund'&&e.actor.role==='cashier'));
 const v=audit.find(e=>e.action==='order.line.void'&&e.entityId===o2.id);assert.equal(v.actor.name,'مدیر شیفت');assert.equal(v.actor.role,'manager');
 assert.ok(audit.some(e=>e.action==='pricing.price_override'&&e.actor&&e.actor.role==='manager'));
 assert.ok(audit.some(e=>e.action==='staff.signin.failed'));
 assert.throws(()=>api.removeRestaurantStaff(mgr.id),/آخرین مدیر/);
 api.restaurantSignOut();
 assert.equal(api.restaurantOperator(),null);
 assert.ok(r.invoice);
 assert.deepEqual(P.ROLE_PERMISSIONS.waiter,['order_create','order_edit','order_send','order_transfer','bill_request','delivery_manage']);
 assert.equal(P.can([{id:'m',role:'manager',pinHash:'x'}],P.actorFor({id:'m',name:'m',role:'manager'}),'z_report'),true);
 assert.equal(P.can([{id:'m',role:'manager',pinHash:'x'}],null,'void'),false);
 assert.equal(P.can([],null,'void'),true);
});
