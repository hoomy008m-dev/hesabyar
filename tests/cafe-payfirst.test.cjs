'use strict';
/* بازطراحی کافه فاز ۵: «اول پرداخت» پیشخوان/بیرون‌بر (پیش‌فرض خاموش) و کیوسک سفارش.
 * دفتر کل متوازن، کسر موجودی دقیقاً یک‌بار، تیکت باز پس از پرداخت و مسیر عادی KDS، ابطال ممنوع و برگشت پس از پرداخت،
 * تقسیم، انعام، تکرارناپذیری با requestId، خاموش کردن گزینه = رفتار قدیم، و صف کیوسک با شماره روزانه. */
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
require('../restaurant-backoffice.js');
require('../business-operations.js');
require('../backup-validation.js');
const api=global.window.HesabyarBusiness;
const DATE='1405/09/25';
const bal=code=>global.journalEntries.reduce((n,v)=>n+(v.lines||[]).filter(l=>String(l.accountCode)===code).reduce((m,l)=>m+Number(l.debit||0)-Number(l.credit||0),0),0);
const balanced=()=>{for(const v of global.journalEntries){const d=v.lines.reduce((n,l)=>n+Number(l.debit||0),0),c=v.lines.reduce((n,l)=>n+Number(l.credit||0),0);assert.equal(d,c,'voucher '+v.sourceKey+' is balanced')}};
const snap=()=>api.restaurantSnapshot();
const orderOf=id=>snap().orders.find(o=>o.id===id);
const ticketsOf=id=>snap().tickets.filter(t=>t.orderId===id);
const recipeVouchers=id=>global.journalEntries.filter(v=>v.sourceKey==='business:restaurant-recipe:'+id).length;
const consumptionRows=()=>JSON.parse(localStorage.getItem('hesabyar_business_stock_ledger_v1')||'[]');
let n=0;
async function cafe(){
 n++;const s=' پ'+n;
 const warehouse=api.createWarehouse({name:'انبار اول‌پرداخت'+s});
 const customer=api.createParty({name:'مشتری اول‌پرداخت'+s,type:'customer'});
 const bean=api.createGood({name:'قهوه'+s,kind:'goods',unit:'گرم',price:0,cost:10,initialQty:5000,warehouseId:warehouse.id});
 const milk=api.createGood({name:'شیر'+s,kind:'goods',unit:'میلی‌لیتر',price:0,cost:2,initialQty:20000,warehouseId:warehouse.id});
 const latte=await api.createRestaurantMenuItem({name:'لاته'+s,price:90000,category:'نوشیدنی',ingredients:[{goodsId:bean.id,quantity:18},{goodsId:milk.id,quantity:200}]});
 const esp=await api.createRestaurantMenuItem({name:'اسپرسو'+s,price:60000,category:'نوشیدنی',ingredients:[{goodsId:bean.id,quantity:18}]});
 return {warehouse,customer,bean,milk,latte:latte.good||latte,esp:esp.good||esp,s};
}
const gid=m=>m.goodsId||m.id;
function counterOrder(c,serviceType='counter',lines){const o=api.openRestaurantOrder({serviceType,warehouseId:c.warehouse.id,partyId:c.customer.id,lines:lines||[{goodsId:gid(c.latte),quantity:2},{goodsId:gid(c.esp),quantity:1}]});api.sendRestaurantOrderToKitchen(o.id);return orderOf(o.id)}
const total=id=>api.restaurantBill(id).total;

test('pay-first is OFF by default: a sent counter order cannot be settled before the kitchen finishes (old behaviour)',async()=>{
 const c=await cafe();
 assert.equal(api.restaurantPayFirstEnabled(),false);
 const o=counterOrder(c);
 assert.equal(o.status,'sent_to_kitchen');
 assert.equal(api.restaurantSettleState(o.id).payable,false);
 await assert.rejects(api.settleRestaurantOrder(o.id,{date:DATE,payments:[{cashCode:'1001',amount:total(o.id)}]}),/تا آماده‌شدن همه اقلام/);
 assert.equal(orderOf(o.id).invoiceId,null);
 assert.equal(recipeVouchers(o.id),0,'nothing consumed');
 await assert.rejects(Promise.resolve().then(()=>api.createRestaurantSplit(o.id,{mode:'equal',guests:2})),/آماده/);
});

test('pay-first ON: counter order is paid while queued; one invoice, balanced ledger, stock deducted exactly once; ticket stays open through KDS and the ready board',async()=>{
 const c=await cafe();
 api.setRestaurantPayFirst(true);
 assert.equal(api.restaurantPayFirstEnabled(),true);
 const beanBefore=api.stockBalance(c.bean.id,c.warehouse.id),milkBefore=api.stockBalance(c.milk.id,c.warehouse.id),cashBefore=bal('1001');
 const o=counterOrder(c);
 assert.deepEqual(api.restaurantSettleState(o.id),{payable:true,payFirst:true,needsSend:false,reason:''});
 const t=total(o.id);
 const r=await api.settleRestaurantOrder(o.id,{date:DATE,payments:[{cashCode:'1001',amount:t}],requestId:'pf-1'});
 assert.equal(r.payFirst,true);assert.equal(r.invoice.total,t);assert.equal(r.invoice.due,0);
 const after=orderOf(o.id);
 assert.equal(after.status,'settled');assert.equal(after.payFirst,true);assert.equal(after.kitchenStatus,'sent_to_kitchen');assert.equal(after.settlement.payFirst,true);
 assert.ok(Number.isSafeInteger(after.queueNumber),'counter order keeps its queue number');
 assert.ok(ticketsOf(o.id).every(x=>x.status==='queued'),'kitchen tickets stay queued after payment');
 balanced();
 assert.equal(bal('1001')-cashBefore,t,'cash received once');
 assert.equal(api.stockBalance(c.bean.id,c.warehouse.id),beanBefore-54);
 assert.equal(api.stockBalance(c.milk.id,c.warehouse.id),milkBefore-400);
 assert.equal(recipeVouchers(o.id),1);
 // KDS shows the paid order and moves it through the normal stages
 const card=api.restaurantKdsBoard().find(g=>g.orderId===o.id);
 assert.ok(card,'paid order is on the KDS');assert.equal(card.paid,true);
 await api.bumpRestaurantKitchenTickets(ticketsOf(o.id).map(x=>x.id),'preparing');
 assert.equal(orderOf(o.id).status,'settled','order stays settled while the kitchen works');
 assert.equal(orderOf(o.id).kitchenStatus,'preparing');
 let board=api.restaurantPickupBoard(DATE);
 assert.ok(board.preparing.some(x=>x.orderId===o.id),'ready board lists it as preparing');
 const first=ticketsOf(o.id)[0];await api.updateKitchenTicket(first.id,'ready');
 const rest=ticketsOf(o.id).filter(x=>x.status!=='ready').map(x=>x.id);
 const changes=await api.bumpRestaurantKitchenTickets(rest,'ready');
 await api.undoRestaurantKitchenBump(changes);assert.equal(orderOf(o.id).kitchenStatus,'preparing','undo works after payment');
 await api.bumpRestaurantKitchenTickets(rest,'ready');
 assert.equal(orderOf(o.id).kitchenStatus,'ready');
 board=api.restaurantPickupBoard(DATE);
 assert.ok(board.ready.some(x=>x.orderId===o.id&&x.settled),'ready board calls the number');
 api.markRestaurantPickedUp(o.id);
 assert.ok(ticketsOf(o.id).every(x=>x.status==='served'));
 assert.equal(orderOf(o.id).status,'settled');assert.equal(orderOf(o.id).kitchenStatus,'served');
 assert.equal(api.restaurantKdsBoard().some(g=>g.orderId===o.id),false,'served order leaves the KDS');
 // kitchen steps never touched stock or the ledger again
 assert.equal(api.stockBalance(c.bean.id,c.warehouse.id),beanBefore-54);
 assert.equal(recipeVouchers(o.id),1);
 {const rows=consumptionRows().filter(x=>x.restaurantOrderId===o.id&&x.type==='restaurant-recipe-consumption');const sum=g=>rows.filter(x=>x.goodsId===g).reduce((n,x)=>n+x.quantity,0);assert.equal(sum(c.bean.id),-54,'beans consumed once');assert.equal(sum(c.milk.id),-400,'milk consumed once')}
 balanced();
 // idempotent: the same requestId replays; another settle is refused
 const again=await api.settleRestaurantOrder(o.id,{date:DATE,payments:[{cashCode:'1001',amount:t}],requestId:'pf-1'});
 assert.equal(again.replay,true);assert.equal(again.invoice.id,r.invoice.id);
 await assert.rejects(api.settleRestaurantOrder(o.id,{date:DATE,payments:[{cashCode:'1001',amount:t}],requestId:'pf-other'}),/قبلاً/);
 assert.equal(bal('1001')-cashBefore,t,'no second receipt');
 api.setRestaurantPayFirst(false);
});

test('pay-first never applies to dine-in tables or delivery, and needs every item sent first',async()=>{
 const c=await cafe();api.setRestaurantPayFirst(true);
 const table=api.createDiningTable({name:'میز اول‌پرداخت'+c.s,area:'سالن',seats:2});
 const dine=api.openRestaurantOrder({serviceType:'dine_in',tableId:table.id,warehouseId:c.warehouse.id,lines:[{goodsId:gid(c.esp),quantity:1}]});api.sendRestaurantOrderToKitchen(dine.id);
 assert.equal(api.restaurantSettleState(dine.id).payable,false);
 await assert.rejects(api.settleRestaurantOrder(dine.id,{date:DATE,payments:[{cashCode:'1001',amount:total(dine.id)}]}),/تا آماده‌شدن همه اقلام/);
 const del=api.openRestaurantOrder({serviceType:'delivery',warehouseId:c.warehouse.id,customerName:'گیرنده تست',delivery:{address:'خیابان تست پلاک ۱',phone:'09120000000'},lines:[{goodsId:gid(c.esp),quantity:1}]});api.sendRestaurantOrderToKitchen(del.id);
 await assert.rejects(api.settleRestaurantOrder(del.id,{date:DATE,payments:[{cashCode:'1001',amount:total(del.id)}]}),/تا آماده‌شدن همه اقلام/);
 const open=api.openRestaurantOrder({serviceType:'takeaway',warehouseId:c.warehouse.id,lines:[{goodsId:gid(c.esp),quantity:1}]});
 const st=api.restaurantSettleState(open.id);assert.equal(st.payable,true);assert.equal(st.needsSend,true);
 await assert.rejects(api.settleRestaurantOrder(open.id,{date:DATE,payments:[{cashCode:'1001',amount:total(open.id)}]}),/ابتدا همه اقلام را به آشپزخانه بفرست/);
 assert.equal(recipeVouchers(open.id),0);
 api.setRestaurantPayFirst(false);
});

test('pay-first with tip and card: tip goes to tips payable, payments split by method, ledger balanced',async()=>{
 const c=await cafe();api.setRestaurantPayFirst(true);
 const tipBefore=bal('2304'),cashBefore=bal('1001'),bankBefore=bal('1002');
 const o=counterOrder(c,'takeaway');const t=total(o.id);
 await api.settleRestaurantOrder(o.id,{date:DATE,payments:[{cashCode:'1001',amount:t-100000},{cashCode:'1002',amount:100000}],tip:{amount:20000,cashCode:'1001'}});
 balanced();
 assert.equal(bal('2304')-tipBefore,-20000,'tip credited to 2304');
 assert.equal(bal('1001')-cashBefore,t-100000+20000);assert.equal(bal('1002')-bankBefore,100000);
 const after=orderOf(o.id);assert.equal(after.payFirst,true);assert.equal(after.settlement.tip,20000);
 assert.ok(ticketsOf(o.id).every(x=>x.status==='queued'));
 api.setRestaurantPayFirst(false);
});

test('pay-first split: each guest pays before the kitchen finishes; tickets stay open; stock consumed once',async()=>{
 const c=await cafe();api.setRestaurantPayFirst(true);
 const beanBefore=api.stockBalance(c.bean.id,c.warehouse.id);
 const o=counterOrder(c);
 const sp=api.createRestaurantSplit(o.id,{mode:'equal',guests:2});
 for(const g of sp.guests)await api.settleRestaurantGuest(o.id,g.guest,{date:DATE,payments:[{cashCode:'1001',amount:g.total}]});
 const after=orderOf(o.id);
 assert.equal(after.status,'settled');assert.equal(after.payFirst,true);assert.equal(after.settlement.split,true);
 assert.ok(ticketsOf(o.id).every(x=>x.status==='queued'),'tickets still queued after both guests paid');
 assert.equal(api.stockBalance(c.bean.id,c.warehouse.id),beanBefore-54);
 assert.equal(recipeVouchers(o.id),1);
 balanced();
 await api.bumpRestaurantKitchenTickets(ticketsOf(o.id).map(x=>x.id),'ready');
 assert.equal(orderOf(o.id).kitchenStatus,'ready');
 assert.equal(api.stockBalance(c.bean.id,c.warehouse.id),beanBefore-54);
 api.setRestaurantPayFirst(false);
});

test('after pay-first payment: void and ticket cancel are refused; a refund (sale return) restocks and takes the item off the kitchen queue',async()=>{
 const c=await cafe();api.setRestaurantPayFirst(true);
 const beanStart=api.stockBalance(c.bean.id,c.warehouse.id),milkStart=api.stockBalance(c.milk.id,c.warehouse.id),cashStart=bal('1001');
 const o=counterOrder(c);const t=total(o.id);
 await api.settleRestaurantOrder(o.id,{date:DATE,payments:[{cashCode:'1001',amount:t}]});
 assert.throws(()=>api.voidRestaurantOrderLine(o.id,0,{reason:'اشتباه ثبت'}));
 const tk=ticketsOf(o.id)[0];
 await assert.rejects(()=>api.updateKitchenTicket(tk.id,'cancelled'),/برگشت فروش/);
 assert.throws(()=>api.addRestaurantOrderItems(o.id,[{goodsId:gid(c.esp),quantity:1}]));
 // partial refund: the espresso line (order line 1) only
 const inv=snap().orders.find(x=>x.id===o.id).invoiceId;
 const r1=await api.refundRestaurantOrder(o.id,{reason:'مشتری منصرف شد',lines:[{invoiceLineIndex:1,quantity:1}],requestId:'rf-pf-1',date:DATE});
 assert.equal(r1.replay,false);
 const tks=ticketsOf(o.id);
 assert.equal(tks.find(x=>x.lineIndex===1).status,'cancelled');assert.equal(tks.find(x=>x.lineIndex===1).voided,true);
 assert.equal(tks.find(x=>x.lineIndex===0).status,'queued','the latte stays in the kitchen');
 assert.equal(api.restaurantKdsBoard().find(g=>g.orderId===o.id).tickets.length,1);
 assert.equal(api.stockBalance(c.bean.id,c.warehouse.id),beanStart-54+18,'espresso beans restocked');
 const replay=await api.refundRestaurantOrder(o.id,{reason:'مشتری منصرف شد',lines:[{invoiceLineIndex:1,quantity:1}],requestId:'rf-pf-1',date:DATE});
 assert.equal(replay.replay,true);
 // full refund of the rest
 await api.refundRestaurantOrder(o.id,{reason:'سفارش لغو شد',full:true,date:DATE});
 assert.ok(ticketsOf(o.id).every(x=>x.status==='cancelled'),'nothing left for the kitchen');
 assert.equal(api.restaurantKdsBoard().some(g=>g.orderId===o.id),false);
 assert.equal(api.stockBalance(c.bean.id,c.warehouse.id),beanStart);
 assert.equal(api.stockBalance(c.milk.id,c.warehouse.id),milkStart);
 assert.equal(bal('1001'),cashStart,'all cash returned');
 assert.equal(inv,orderOf(o.id).invoiceId);
 balanced();
 api.setRestaurantPayFirst(false);
});

test('turning pay-first off restores the old rule for new orders; an order already paid first finishes in the kitchen',async()=>{
 const c=await cafe();api.setRestaurantPayFirst(true);
 const paid=counterOrder(c);await api.settleRestaurantOrder(paid.id,{date:DATE,payments:[{cashCode:'1001',amount:total(paid.id)}]});
 api.setRestaurantPayFirst(false);
 const o=counterOrder(c);
 assert.equal(api.restaurantSettleState(o.id).payable,false);
 await assert.rejects(api.settleRestaurantOrder(o.id,{date:DATE,payments:[{cashCode:'1001',amount:total(o.id)}]}),/تا آماده‌شدن همه اقلام/);
 for(const t of ticketsOf(o.id)){await api.updateKitchenTicket(t.id,'preparing');await api.updateKitchenTicket(t.id,'ready')}
 const r=await api.settleRestaurantOrder(o.id,{date:DATE,payments:[{cashCode:'1001',amount:total(o.id)}]});
 assert.ok(!r.payFirst);const done=orderOf(o.id);assert.equal(done.payFirst,undefined);
 assert.ok(ticketsOf(o.id).every(x=>x.status==='served'),'old path marks ready tickets served at settlement');
 await api.bumpRestaurantKitchenTickets(ticketsOf(paid.id).map(x=>x.id),'ready');
 assert.equal(orderOf(paid.id).kitchenStatus,'ready');
 balanced();
 // a normal (not pay-first) settled order still refuses kitchen moves
 await assert.rejects(()=>api.bumpRestaurantKitchenTickets(ticketsOf(o.id).map(x=>x.id),'served'),/بسته/);
});

test('kiosk: orders land in the pending queue with a daily queue number; approval opens a counter/takeaway order with the same number',async()=>{
 const c=await cafe();
 const cat=api.restaurantKioskCatalog();
 const item=cat.find(x=>x.goodsId===gid(c.latte));
 assert.ok(item);assert.deepEqual(Object.keys(item).sort(),['available','category','goodsId','name','price'],'no cost, recipe or staff data');
 assert.equal(api.restaurantKioskSettings().idleSeconds,60);
 api.setRestaurantKioskSettings({idleSeconds:'۹۰'});assert.equal(api.restaurantKioskSettings().idleSeconds,90);
 assert.throws(()=>api.setRestaurantKioskSettings({idleSeconds:5}),/۱۵/);
 api.setRestaurantKioskSettings({idleSeconds:60});
 assert.throws(()=>api.submitRestaurantKioskOrder({serviceType:'dine_in',items:[{goodsId:gid(c.latte),quantity:1}]}),/کیوسک/);
 assert.throws(()=>api.submitRestaurantKioskOrder({serviceType:'counter',items:[]}),/خالی/);
 const before=Math.max(0,...snap().orders.filter(o=>o.queueDate).map(o=>o.queueNumber));
 const k1=api.submitRestaurantKioskOrder({serviceType:'counter',items:[{goodsId:gid(c.latte),quantity:1},{goodsId:gid(c.latte),quantity:1}],requestId:'kiosk-a'});
 assert.equal(k1.status,'pending');assert.equal(k1.source,'kiosk');assert.equal(k1.items[0].quantity,2);assert.equal(k1.total,180000);
 const k1b=api.submitRestaurantKioskOrder({serviceType:'counter',items:[{goodsId:gid(c.latte),quantity:2}],requestId:'kiosk-a'});
 assert.equal(k1b.replay,true);assert.equal(k1b.id,k1.id);
 const k2=api.submitRestaurantKioskOrder({serviceType:'takeaway',items:[{goodsId:gid(c.esp),quantity:1}],note:'بدون شکر'});
 assert.equal(k2.queueNumber,k1.queueNumber+1);
 assert.ok(k1.queueNumber>before);
 // a cashier order opened meanwhile skips the numbers already given at the kiosk
 const walk=api.openRestaurantOrder({serviceType:'takeaway',warehouseId:c.warehouse.id,lines:[{goodsId:gid(c.esp),quantity:1}]});
 assert.equal(walk.queueNumber,k2.queueNumber+1);
 assert.equal(api.restaurantSelfOrders({status:'pending'}).filter(x=>x.source==='kiosk').length>=2,true);
 assert.equal(recipeVouchers(walk.id),0);
 const acc=api.acceptRestaurantSelfOrder(k2.id,{warehouseId:c.warehouse.id});
 assert.equal(acc.order.serviceType,'takeaway');assert.equal(acc.order.queueNumber,k2.queueNumber);assert.equal(acc.order.status,'open');
 assert.equal(acc.selfOrder.status,'accepted');assert.equal(acc.selfOrder.orderId,acc.order.id);
 assert.match(acc.order.lines[0].note,/کیوسک/);
 assert.throws(()=>api.acceptRestaurantSelfOrder(k2.id,{warehouseId:c.warehouse.id}),/قبلاً/);
 // with pay-first the cashier sends and takes payment at once; the order then reaches the kitchen already paid
 api.setRestaurantPayFirst(true);
 api.sendRestaurantOrderToKitchen(acc.order.id);
 await api.settleRestaurantOrder(acc.order.id,{date:DATE,payments:[{cashCode:'1001',amount:total(acc.order.id)}]});
 assert.equal(orderOf(acc.order.id).payFirst,true);
 assert.ok(api.restaurantKdsBoard().some(g=>g.orderId===acc.order.id&&g.paid&&g.queueNumber===k2.queueNumber));
 api.setRestaurantPayFirst(false);
 const rej=api.rejectRestaurantSelfOrder(k1.id,'مشتری رفت');assert.equal(rej.status,'rejected');
 assert.equal(await api.verifyRestaurantManagerPin('', ''),true,'no manager PIN set: kiosk exit is free');
 balanced();
});
