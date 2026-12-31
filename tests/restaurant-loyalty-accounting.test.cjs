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
async function readyAll(orderId){for(const t of api.restaurantSnapshot().tickets.filter(x=>x.orderId===orderId&&['queued','preparing'].includes(x.status))){if(t.status==='queued')await api.updateKitchenTicket(t.id,'preparing');await api.updateKitchenTicket(t.id,'ready')}}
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
 api.sendRestaurantOrderToKitchen(o.id);await readyAll(o.id);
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
 api.sendRestaurantOrderToKitchen(o.id);await readyAll(o.id);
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

test('redeemed points on a split bill land on the chosen guest invoice; redeem after split needs the guest; nothing posted until that guest settles',async()=>{
 const c=cafe();await settled(c,[{goodsId:c.cake.id,quantity:3}]);   // +12 · 120
 const o=api.openRestaurantOrder({serviceType:'takeaway',warehouseId:c.warehouse.id,partyId:c.customer.id,lines:[{goodsId:c.cake.id,quantity:2}]});
 api.redeemRestaurantPoints(o.id,5);api.sendRestaurantOrderToKitchen(o.id);await readyAll(o.id);
 const before=ledger().length;
 const split=api.createRestaurantSplit(o.id,{mode:'equal',guests:2,loyaltyGuest:1});
 assert.equal(ledger().length,before,'creating the split posts nothing');
 assert.deepEqual(split.guests.map(g=>[g.total,g.loyaltyDiscount||0]),[[3950,50],[4000,0]]);
 assert.equal(split.total,api.restaurantBill(o.id).total);assert.equal(split.taxRoundingDelta,0);
 assert.throws(()=>api.redeemRestaurantPoints(o.id,6),/مهمان/,'after a split the guest must be named');
 const moved=api.redeemRestaurantPoints(o.id,6,{guest:2});
 assert.equal(moved.loyaltyDiscount,60);assert.deepEqual(moved.split.guests.map(g=>g.total),[4000,3940]);
 assert.equal(order(o.id).loyaltyRedeem.guest,2);
 const g2=order(o.id).split.guests[1];
 const r2=await api.settleRestaurantGuest(o.id,2,{date:DATE,payments:[{cashCode:'1001',amount:g2.total}]});
 assert.equal(r2.invoice.total,3940);
 const red=ledgerRows().find(x=>x.kind==='redeem'&&x.orderId===o.id);
 assert.equal(red.invoiceId,r2.invoice.id,'the redemption is recorded on guest 2 invoice');assert.equal(red.points,-6);
 assert.equal(bal('2305',v=>v.sourceKey==='business:restaurant-loyalty-redeem:'+o.id),60);
 assert.throws(()=>api.redeemRestaurantPoints(o.id,0,{guest:2}),/تسویه/,'locked once a guest settled');
 // the posted redemption is not also counted as reserved: the customer can spend the rest elsewhere
 const other=api.openRestaurantOrder({serviceType:'takeaway',warehouseId:c.warehouse.id,partyId:c.customer.id,lines:[{goodsId:c.cake.id,quantity:1}]});
 assert.equal(api.redeemRestaurantPoints(other.id,6).loyaltyDiscount,60);api.redeemRestaurantPoints(other.id,0);api.cancelRestaurantOrder(other.id,'تست');
 const g1=order(o.id).split.guests[0];
 const r1=await api.settleRestaurantGuest(o.id,1,{date:DATE,payments:[{cashCode:'1001',amount:g1.total}]});
 assert.equal(r1.allSettled,true);assert.equal(ledgerRows().filter(x=>x.kind==='redeem'&&x.orderId===o.id).length,1,'redeemed once');
 assert.equal(order(o.id).settlement.loyaltyDiscount,60);assert.equal(order(o.id).settlement.pointsRedeemed,6);
 // refunding guest 2 returns the 6 redeemed points (Dr 4012 / Cr 2305); guest 1 refund returns none
 const ref=await api.refundRestaurantOrder(o.id,{guest:2,full:true,restock:true,reason:'برگشت مهمان دوم',requestId:'loy-sr-'+n,date:DATE});
 assert.equal(ref.refund.pointsRestored,6);
 const rv=ledger().find(v=>v.sourceKey==='business:restaurant-loyalty-restore:'+o.id+':'+ref.refund.id);
 assert.deepEqual(rv.lines.map(l=>[l.accountCode,l.debit,l.credit]),[['4012',60,0],['2305',0,60]]);
 const ref1=await api.refundRestaurantOrder(o.id,{guest:1,full:true,restock:true,reason:'برگشت مهمان اول',requestId:'loy-sr1-'+n,date:DATE});
 assert.equal(ref1.refund.pointsRestored,0);
 assertLiabilityReconciles();
});

test('refunding an invoice that used points returns them proportionally (partial then exact remainder) and reverses the redemption voucher',async()=>{
 const c=cafe();await settled(c,[{goodsId:c.cake.id,quantity:5}]);           // +20 · 200
 const s=await settled(c,[{goodsId:c.cake.id,quantity:4}],{redeem:15});      // −15 · 150 released; total 16000−150=15850
 assert.equal(s.r.invoice.total,15850);
 const redV=ledger().find(v=>v.sourceKey==='business:restaurant-loyalty-redeem:'+s.o.id);
 assert.deepEqual(redV.lines.map(l=>[l.accountCode,l.debit,l.credit]),[['2305',150,0],['4012',0,150]]);
 const p0=pts(c.customer.id);
 const a=await api.refundRestaurantOrder(s.o.id,{lines:[{invoiceLineIndex:0,quantity:1}],restock:true,reason:'یک کیک برگشت',requestId:'loy-rr1-'+n,date:DATE});
 // floor(15 × refunded/15850)
 const expectA=Math.floor(15*a.refund.total/15850);
 assert.equal(a.refund.pointsRestored,expectA);assert.ok(expectA>=3&&expectA<=4);
 const restA=ledgerRows().find(x=>x.kind==='restore'&&x.refundId===a.refund.id);
 assert.equal(restA.value,Math.floor(150*a.refund.total/15850));assert.equal(restA.points,expectA);
 assert.equal(pts(c.customer.id),p0+expectA-a.refund.pointsReversed);
 assertLiabilityReconciles();
 const b=await api.refundRestaurantOrder(s.o.id,{full:true,restock:true,reason:'بقیه برگشت',requestId:'loy-rr2-'+n,date:DATE});
 assert.equal(a.refund.pointsRestored+b.refund.pointsRestored,15,'a full refund returns every redeemed point');
 const restored=ledgerRows().filter(x=>x.kind==='restore'&&x.orderId===s.o.id);
 assert.equal(restored.reduce((n,x)=>n+x.value,0),150,'and exactly the value released at redemption');
 const own=v=>String(v.sourceKey||'').includes(s.o.id)&&/loyalty-(redeem|restore)/.test(v.sourceKey);
 assert.equal(bal('2305',own),0,'redemption and its restoration net to zero on 2305');assert.equal(bal('4012',own),0,'and on 4012');
 const replay=await api.refundRestaurantOrder(s.o.id,{full:true,restock:true,reason:'بقیه برگشت',requestId:'loy-rr2-'+n,date:DATE});
 assert.equal(replay.replay,true);assert.equal(ledgerRows().filter(x=>x.kind==='restore'&&x.orderId===s.o.id).length,restored.length,'replay restores nothing twice');
 assertLiabilityReconciles();
});

test('pure ledger: restore and expire rows, FIFO expiry with month arithmetic, rules and summary',()=>{
 assert.equal(L.normalizeRules({}).expiryMonths,0,'expiry is off by default');
 assert.equal(L.normalizeRules({expiryMonths:'۶'}).expiryMonths,6);
 assert.throws(()=>L.normalizeRules({expiryMonths:121}),/اعتبار امتیاز/);
 assert.equal(L.addMonths('2026-03-31',-1),'2026-02-28');assert.equal(L.addMonths('2026-01-15',-2),'2025-11-15');assert.equal(L.addMonths('2024-03-31',-1),'2024-02-29');
 const inv=(id,net,date)=>({id,number:'REST-'+id,type:'sale',status:'posted',partyId:'q',net,total:net,paid:net,due:0,date});
 let led=[];
 led=L.award(led,inv('a',10000,'2026-01-10'),{earnEveryToman:1000,pointValue:10}).ledger;   // 10 · 100
 led=L.award(led,inv('b',5000,'2026-03-05'),{earnEveryToman:1000,pointValue:10}).ledger;    // 5 · 50
 led=L.redeem(led,{orderId:'o',partyId:'q',points:4,discount:40,invoiceId:'x'}).ledger;      // −4 (consumes oldest)
 assert.equal(L.expiringPoints(led,'q','2026-07-09',6),0,'not yet 6 months');
 assert.equal(L.expiringPoints(led,'q','2026-07-10',6),6,'10 earned in January minus 4 spent');
 assert.equal(L.expiringPoints(led,'q','2026-07-10',0),0,'months 0 = off');
 assert.equal(L.availableBalance(led,'q','2026-07-10',6),5);
 const e=L.expire(led,'q','2026-07-10',6);assert.equal(e.entry.points,-6);assert.equal(e.entry.value,-Math.floor(110*6/11));
 led=e.ledger;assert.equal(L.expire(led,'q','2026-07-10',6).replay,true);
 assert.equal(L.expiringPoints(led,'q','2026-09-05',6),5,'March points expire in September');
 const all=L.expireAll(led,'2026-09-05',6);assert.equal(all.entries.length,1);assert.deepEqual(L.outstanding(all.ledger,'q'),{points:0,value:0},'last expiry releases the rest');
 assert.ok(all.ledger.every(L.validRow));
 const rs=L.restoreRedeemed(led,{orderId:'o',invoiceId:'x',invoiceTotal:1000,cumulativeRefunded:500,refundId:'r1'});
 assert.deepEqual([rs.entry.kind,rs.entry.points,rs.entry.value],['restore',2,Math.floor(Math.abs(led.find(x=>x.kind==='redeem').value)/2)]);
 assert.ok(L.validRow(rs.entry));assert.equal(L.validRow({kind:'restore',partyId:'q',points:-1,value:0}),false);assert.equal(L.validRow({kind:'expire',partyId:'q',points:2,value:0}),false);
 assert.equal(L.restoreRedeemed(rs.ledger,{orderId:'o',invoiceId:'x',invoiceTotal:1000,cumulativeRefunded:500,refundId:'r1'}).replay,true);
 const sum=L.summary(all.ledger);assert.equal(sum.pointsExpired,11);assert.ok(sum.breakage>0);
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

test('points expiry (off by default): FIFO expiry releases the liability to breakage revenue 4013, idempotent per day, blocks spending expired points, backup accepts the rows',async()=>{
 const c=cafe();await settled(c,[{goodsId:c.cake.id,quantity:5}]);            // +20 · 200 dated 2026-12-15
 assert.equal((await api.expireRestaurantLoyalty('2027-06-20')).disabled,true,'expiry is off until configured');
 api.setRestaurantLoyaltyConfig({enabled:true,earnPer:1000,pointValue:10,minRedeem:0,expiryMonths:6});
 assert.equal(api.restaurantLoyaltyOverview().rules.expiryMonths,6);
 const early=await api.expireRestaurantLoyalty('2027-06-14');assert.equal(early.points,0,'six months not reached yet');
 const before4013=bal('4013'),liab0=api.restaurantLoyaltyOverview().liability;
 const r=await api.expireRestaurantLoyalty('2027-06-15');
 assert.ok(r.points>=20,'every point earned on or before 2026-12-15 and not yet spent expires (all customers)');
 const mine=r.entries.find(e=>e.partyId===c.customer.id);assert.equal(mine.points,-20);assert.equal(mine.value,-200);
 const v=ledger().find(x=>x.sourceKey==='business:restaurant-loyalty-expire:'+c.customer.id+':2027-06-15');
 assert.deepEqual(v.lines.map(l=>[l.accountCode,l.debit,l.credit]),[['2305',200,0],['4013',0,200]]);
 assert.ok(global.chartAccounts.some(a=>a.code==='4013'&&a.type==='revenue'));
 assert.equal(bal('4013')-before4013,-r.value,'breakage revenue equals the released liability');
 assert.equal(api.restaurantLoyaltyOverview().liability,liab0-r.value);
 assert.equal(pts(c.customer.id),0);
 const again=await api.expireRestaurantLoyalty('2027-06-15');assert.equal(again.points,0,'idempotent');
 const o=api.openRestaurantOrder({serviceType:'takeaway',warehouseId:c.warehouse.id,partyId:c.customer.id,lines:[{goodsId:c.cake.id,quantity:1}]});
 assert.throws(()=>api.redeemRestaurantPoints(o.id,1),/کافی نیست/);api.cancelRestaurantOrder(o.id,'تست');
 assert.ok(api.restaurantSnapshot().audit.some(e=>e.action==='loyalty.points.expired'&&e.details.months===6));
 assertLiabilityReconciles();
 const snap=Object.fromEntries([...storage.entries()].filter(([k])=>k.startsWith('hesabyar_')));
 assert.doesNotThrow(()=>global.window.HesabyarBackupValidation.validateStorage(snap));
 assert.ok(JSON.parse(snap.hesabyar_restaurant_loyalty_v1).some(x=>x.kind==='expire')&&JSON.parse(snap.hesabyar_restaurant_loyalty_v1).some(x=>x.kind==='restore'));
 api.setRestaurantLoyaltyConfig({expiryMonths:0});
});
