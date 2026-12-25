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
 const warehouse=api.createWarehouse({name:'انبار باشگاه'+suffix});
 const customer=api.createParty({name:'مشتری باشگاه'+suffix,type:'customer'});
 const milk=api.createGood({name:'شیر'+suffix,kind:'goods',unit:'لیتر',price:0,cost:300,initialQty:20,warehouseId:warehouse.id});
 const bean=api.createGood({name:'قهوه'+suffix,kind:'goods',unit:'کیلوگرم',price:0,cost:50000,initialQty:3,warehouseId:warehouse.id});
 const cake=api.createGood({name:'کیک'+suffix,kind:'goods',price:4000,cost:1500,initialQty:30,warehouseId:warehouse.id});
 return {warehouse,customer,milk,bean,cake,suffix};
}
async function latte(c,price=5000){const r=await api.createRestaurantMenuItem({name:'لاته'+c.suffix,price,taxRate:0,category:'نوشیدنی گرم'+c.suffix,ingredients:[{goodsId:c.milk.id,quantity:0.2},{goodsId:c.bean.id,quantity:0.018}]});api.linkRestaurantMenuItem({goodsId:c.cake.id,category:'شیرینی'+c.suffix});return r}
function readyAll(orderId){for(const t of api.restaurantSnapshot().tickets.filter(x=>x.orderId===orderId&&['queued','preparing'].includes(x.status))){if(t.status==='queued')api.updateKitchenTicket(t.id,'preparing');api.updateKitchenTicket(t.id,'ready')}}
const order=id=>api.restaurantSnapshot().orders.find(o=>o.id===id);
const L=require('../restaurant-loyalty.js');
const ledgerRows=()=>api.restaurantLoyaltyOverview().ledger;
const pts=partyId=>L.balance(ledgerRows(),partyId);
const loyaltyVouchers=()=>ledger().filter(v=>String(v.sourceKey||'').startsWith('business:restaurant-loyalty-'));
/** 2305 روی دفتر کل همیشه برابر ارزش معوق باز دفتر امتیاز است. */
function assertLiabilityReconciles(){const owed=-bal('2305'),liability=api.restaurantLoyaltyOverview().liability;assert.ok(owed===liability,'2305 ('+owed+') equals the deferred value carried by the loyalty ledger ('+liability+')');assertLedgerBalanced()}
async function settled(c,lines,extra={}){
 const o=api.openRestaurantOrder({serviceType:'takeaway',warehouseId:c.warehouse.id,partyId:c.customer.id,lines});
 if(extra.redeem)api.redeemRestaurantPoints(o.id,extra.redeem);
 api.sendRestaurantOrderToKitchen(o.id);readyAll(o.id);
 const bill=api.restaurantBill(o.id);
 const r=await api.settleRestaurantOrder(o.id,{date:DATE,payments:[{cashCode:'1001',amount:extra.paid===undefined?bill.total:extra.paid}]});
 return {o,r,bill};
}

test('pure ledger: average release, last point clears the liability, signed rows validate',()=>{
 let led=[];const inv=(id,net)=>({id,number:'REST-'+id,type:'sale',status:'posted',partyId:'p',net,total:net,paid:net,due:0});
 led=L.award(led,inv('a',10000),{earnEveryToman:1000,pointValue:10}).ledger;      // 10 pts · 100
 led=L.award(led,inv('b',5000),{earnEveryToman:1000,pointValue:30}).ledger;       // 5 pts · 150 (value changed)
 assert.deepEqual(L.outstanding(led,'p'),{points:15,value:250});
 assert.equal(L.releaseValue(led,'p',6),100,'floor(250×6/15)');
 const r=L.redeem(led,{orderId:'o1',partyId:'p',points:6,discount:180});led=r.ledger;
 assert.equal(r.entry.points,-6);assert.equal(r.entry.value,-100);assert.equal(r.entry.discount,180);
 assert.equal(L.redeem(led,{orderId:'o1',partyId:'p',points:6,discount:180}).replay,true,'one redemption per order');
 assert.throws(()=>L.redeem(led,{orderId:'o2',partyId:'p',points:10,discount:1}),/کافی نیست/);
 const last=L.redeem(led,{orderId:'o3',partyId:'p',points:9,discount:0});
 assert.equal(last.entry.value,-150,'last points release everything left');assert.deepEqual(L.outstanding(last.ledger,'p'),{points:0,value:0});
 assert.ok(last.ledger.every(L.validRow));
 assert.equal(L.validRow({kind:'redeem',partyId:'p',points:3,value:0}),false,'redeem must be negative');
 assert.equal(L.validRow({kind:'earn',partyId:'p',points:3,value:-1}),false);
 const rr=L.refundReversalPoints(last.ledger,inv('a',10000),10000);
 assert.deepEqual(rr,{points:0,target:10,shortfall:10},'spent points are not taken below zero');
 assert.equal(L.normalizeRules({earnPer:500}).earnEveryToman,500,'legacy earnPer alias');
});

test('default rules: points are counted but carry no value, so no voucher is posted and redemption stays closed',async()=>{
 const c=cafe();
 const {r}=await settled(c,[{goodsId:c.cake.id,quantity:3}]);
 assert.equal(r.order.settlement.pointsEarned,1,'12000 net / 10000 per point');
 assert.equal(loyaltyVouchers().filter(v=>v.sourceKey.includes(r.invoice.id)).length,0);
 const o=api.openRestaurantOrder({serviceType:'takeaway',warehouseId:c.warehouse.id,partyId:c.customer.id,lines:[{goodsId:c.cake.id,quantity:1}]});
 assert.throws(()=>api.redeemRestaurantPoints(o.id,1),/ارزش ریالی/);
 api.cancelRestaurantOrder(o.id,'تست');
});

test('refunds reverse earned points proportionally (partial then full) and release the deferred revenue',async()=>{
 api.setRestaurantLoyaltyConfig({enabled:true,earnPer:1000,pointValue:10,minRedeem:0});
 const c=cafe();
 const {o,r}=await settled(c,[{goodsId:c.cake.id,quantity:5}]);
 assert.equal(r.invoice.total,20000);assert.equal(pts(c.customer.id),20);
 const earnV=ledger().find(v=>v.sourceKey==='business:restaurant-loyalty-earn:'+r.invoice.id);
 assert.deepEqual(earnV.lines.map(l=>[l.accountCode,l.debit,l.credit]),[['4012',200,0],['2305',0,200]]);
 assertLiabilityReconciles();
 const p1=await api.refundRestaurantOrder(o.id,{lines:[{invoiceLineIndex:0,quantity:2}],restock:true,reason:'دو کیک برگشت',requestId:'loy-p1-'+n,date:DATE});
 assert.equal(p1.refund.total,8000);assert.equal(p1.refund.pointsReversed,8,'8000/20000 of 20 points');
 assert.equal(pts(c.customer.id),12);
 const rev1=ledger().find(v=>v.sourceKey==='business:restaurant-loyalty-reverse:'+r.invoice.id+':'+p1.refund.id);
 assert.deepEqual(rev1.lines.map(l=>[l.accountCode,l.debit,l.credit]),[['2305',80,0],['4012',0,80]]);
 assertLiabilityReconciles();
 const replay=await api.refundRestaurantOrder(o.id,{lines:[{invoiceLineIndex:0,quantity:2}],restock:true,reason:'دو کیک برگشت',requestId:'loy-p1-'+n,date:DATE});
 assert.equal(replay.replay,true);assert.equal(pts(c.customer.id),12,'replayed refund does not reverse twice');
 const p2=await api.refundRestaurantOrder(o.id,{full:true,restock:true,reason:'بقیه برگشت',requestId:'loy-p2-'+n,date:DATE});
 assert.equal(p2.refund.pointsReversed,12);assert.equal(pts(c.customer.id),0);
 // revenue for the fully refunded sale nets to zero across 4001, 4010 and 4012
 const own=v=>String(v.sourceKey||'').includes(r.invoice.id)||String(v.sourceKey||'').includes(p1.invoice.id)||String(v.sourceKey||'').includes(p2.invoice.id);
 assert.equal(bal('4001',own)+bal('4010',own)+bal('4012',own),0);
 assert.equal(bal('2305',own),0);
 assertLiabilityReconciles();
 assert.ok(api.restaurantSnapshot().audit.some(e=>e.action==='loyalty.points.reversed'&&e.details.refundId===p1.refund.id));
});

test('refund after the points were spent never drives the balance below zero; the shortfall is recorded',async()=>{
 const c=cafe();
 const first=await settled(c,[{goodsId:c.cake.id,quantity:5}]);         // +20 · 200
 const second=await settled(c,[{goodsId:c.cake.id,quantity:1}],{redeem:18}); // −18 · 180 released, then +3 on 3820
 assert.equal(second.r.invoice.total,4000-180);assert.equal(second.r.order.settlement.pointsRedeemed,18);
 assert.equal(pts(c.customer.id),20-18+3);
 const ref=await api.refundRestaurantOrder(first.o.id,{full:true,restock:true,reason:'برگشت کامل',requestId:'loy-sf-'+n,date:DATE});
 assert.equal(ref.refund.pointsReversed,5);assert.equal(ref.refund.pointsShortfall,15);
 assert.equal(pts(c.customer.id),0);
 assert.deepEqual(L.outstanding(ledgerRows(),c.customer.id),{points:0,value:0});
 assertLiabilityReconciles();
});

test('split bills: each guest invoice earns on its own net (proportional) and a guest refund reverses only that guest',async()=>{
 const c=cafe();
 const o=api.openRestaurantOrder({serviceType:'takeaway',warehouseId:c.warehouse.id,partyId:c.customer.id,lines:[{goodsId:c.cake.id,quantity:6}]});
 api.sendRestaurantOrderToKitchen(o.id);readyAll(o.id);
 const split=api.createRestaurantSplit(o.id,{mode:'equal',guests:2});
 assert.throws(()=>api.redeemRestaurantPoints(o.id,5),/تقسیم/,'no redemption once the bill is split');
 const invs=[];for(const g of split.guests){const r=await api.settleRestaurantGuest(o.id,g.guest,{date:DATE,payments:[{cashCode:'1001',amount:g.total}]});invs.push(r.invoice)}
 const guests=api.restaurantSnapshot().orders.find(x=>x.id===o.id).split.guests;
 assert.deepEqual(guests.map(g=>g.pointsEarned),[12,12]);
 const earned=ledgerRows().filter(x=>x.kind==='earn'&&invs.some(i=>i.id===x.invoiceId));
 assert.deepEqual(earned.map(x=>x.points),[12,12]);assert.equal(earned.reduce((s,x)=>s+x.points,0),Math.floor(24000/1000));
 assert.deepEqual(earned.map(x=>x.value),[120,120]);
 const ref=await api.refundRestaurantOrder(o.id,{guest:2,full:true,restock:true,reason:'مهمان دوم برگشت',requestId:'loy-sg-'+n,date:DATE});
 assert.equal(ref.refund.pointsReversed,12);
 assert.equal(ledgerRows().filter(x=>x.kind==='reverse'&&x.invoiceId===invs[0].id).length,0,'guest 1 keeps its points');
 assertLiabilityReconciles();
});

test('redeemed points and split bills are mutually exclusive (clear message, nothing posted)',async()=>{
 const c=cafe();await settled(c,[{goodsId:c.cake.id,quantity:3}]);
 const o=api.openRestaurantOrder({serviceType:'takeaway',warehouseId:c.warehouse.id,partyId:c.customer.id,lines:[{goodsId:c.cake.id,quantity:2}]});
 api.redeemRestaurantPoints(o.id,5);api.sendRestaurantOrderToKitchen(o.id);readyAll(o.id);
 const before=ledger().length;
 assert.throws(()=>api.createRestaurantSplit(o.id,{mode:'equal',guests:2}),/امتیاز/);
 assert.equal(ledger().length,before);
 api.redeemRestaurantPoints(o.id,0);
 assert.ok(api.createRestaurantSplit(o.id,{mode:'equal',guests:2}).guests.length===2,'after clearing the redemption the split works');
});

test('a credit sale earns only when paid in full later, with its voucher dated at that settlement',async()=>{
 const c=cafe();
 const {r}=await settled(c,[{goodsId:c.cake.id,quantity:5}],{paid:5000});
 assert.ok(r.invoice.due>0);assert.equal(r.order.settlement.pointsEarned,0);
 assert.equal(ledgerRows().filter(x=>x.invoiceId===r.invoice.id).length,0);
 await api.settleInvoiceDurable(r.invoice.id,r.invoice.due,'1001',DATE,'loy-later-'+r.invoice.id);
 const row=ledgerRows().find(x=>x.kind==='earn'&&x.invoiceId===r.invoice.id);
 assert.equal(row.points,20);assert.equal(row.value,200);
 assert.ok(ledger().some(v=>v.sourceKey==='business:restaurant-loyalty-earn:'+r.invoice.id));
 await api.awardRestaurantLoyaltyDurable(api.restaurantSnapshot().orders.find(x=>x.invoiceId===r.invoice.id)&&JSON.parse(storage.get('hesabyar_business_invoices_v1')).find(x=>x.id===r.invoice.id));
 assert.equal(ledgerRows().filter(x=>x.kind==='earn'&&x.invoiceId===r.invoice.id).length,1,'idempotent');
 assertLiabilityReconciles();
});

test('backup validation rejects malformed loyalty rows and dangling invoice links',()=>{
 const snap=Object.fromEntries([...storage.entries()].filter(([k])=>k.startsWith('hesabyar_')));
 const validate=global.window.HesabyarBackupValidation.validateStorage;
 assert.doesNotThrow(()=>validate(snap));
 const rows=JSON.parse(snap.hesabyar_restaurant_loyalty_v1);
 assert.throws(()=>validate({...snap,hesabyar_restaurant_loyalty_v1:JSON.stringify([...rows,{id:'z',kind:'redeem',partyId:rows[0].partyId,points:4,value:0}])}),/امتیاز/);
 assert.throws(()=>validate({...snap,hesabyar_restaurant_loyalty_v1:JSON.stringify([...rows,{id:'y',kind:'earn',partyId:rows[0].partyId,invoiceId:'ghost',points:4,value:0}])}),/فاکتور امتیاز|ارتباط|پیدا/);
});
