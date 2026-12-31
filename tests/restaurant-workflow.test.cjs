'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
global.window={HesabyarVault:{flush:async()=>{}},alert:()=>{}};
const storage=new Map();
global.localStorage={getItem(k){return storage.has(k)?storage.get(k):null},setItem(k,v){storage.set(k,String(v))},removeItem(k){storage.delete(k)}};
global.document={readyState:'loading',addEventListener(){}};
global.chartAccounts=[{code:'1001',name:'صندوق',type:'asset'},{code:'1002',name:'بانک',type:'asset'},{code:'1101',name:'دریافتنی',type:'asset'},{code:'2001',name:'پرداختنی عمومی',type:'liability'},{code:'2002',name:'پرداختنی تجاری',type:'liability'},{code:'2101',name:'تسهیلات و وام',type:'liability'},{code:'2201',name:'بدهی‌های بلندمدت',type:'liability'},{code:'3001',name:'سرمایه',type:'equity'},{code:'4001',name:'فروش',type:'revenue'},{code:'5001',name:'هزینه',type:'expense'}];
global.journalEntries=[];
global.syncAccountingSources=()=>true;
global.todayJalali=()=> '1405/09/24';
global.jalaliToIso=()=> '2026-12-15';
global.todayIso=()=> '2026-12-15';
global.fmt=n=>String(n);
global.alert=()=>{};
global.window.HesabyarMoney=require('../domain/money.js');
require('../restaurant-core.js');
require('../business-operations.js');
require('../backup-validation.js');
const Guard=require('../startup-data-guard.js');
const api=global.window.HesabyarBusiness;
const DATE='1405/09/25';

const ledger=()=>global.journalEntries;
function assertLedgerBalanced(){for(const v of ledger()){const d=v.lines.reduce((n,x)=>n+x.debit,0),c=v.lines.reduce((n,x)=>n+x.credit,0);assert.equal(d,c,'voucher '+v.sourceKey+' must balance');assert.ok(v.lines.every(x=>Number.isSafeInteger(x.debit)&&Number.isSafeInteger(x.credit)))}}
const balance=(code,filter=()=>true)=>ledger().filter(filter).reduce((n,v)=>n+v.lines.filter(x=>x.accountCode===code).reduce((m,x)=>m+x.debit-x.credit,0),0);
let n=0;
function cafe(tag=''){
 n++;const suffix=' '+n+tag;
 const warehouse=api.createWarehouse({name:'انبار کافه'+suffix});
 const customer=api.createParty({name:'مشتری کافه'+suffix,type:'customer'});
 const milk=api.createGood({name:'شیر'+suffix,kind:'goods',unit:'لیتر',price:0,cost:300,initialQty:10,warehouseId:warehouse.id});
 const bean=api.createGood({name:'دانه قهوه'+suffix,kind:'goods',unit:'کیلوگرم',price:0,cost:50000,initialQty:2,warehouseId:warehouse.id});
 const cake=api.createGood({name:'کیک'+suffix,kind:'goods',price:4000,cost:1500,initialQty:5,warehouseId:warehouse.id});
 return {warehouse,customer,milk,bean,cake,suffix};
}
async function latte(c,price=5000){return api.createRestaurantMenuItem({name:'لاته'+c.suffix,price,taxRate:0,category:'نوشیدنی گرم',ingredients:[{goodsId:c.milk.id,quantity:0.2},{goodsId:c.bean.id,quantity:0.018}]})}
async function readyAll(orderId){for(const t of api.restaurantSnapshot().tickets.filter(x=>x.orderId===orderId&&x.status==='queued')){await api.updateKitchenTicket(t.id,'preparing');await api.updateKitchenTicket(t.id,'ready')}}
function table(name){return api.createDiningTable({name:name+' '+(++n),area:'سالن',seats:4})}

test('restaurant loyalty awards once per fully settled invoice and reverses points on a full refund',async()=>{
 const c=cafe(),item=await latte(c,6000),t=table('باشگاه مشتریان');
 const order=api.openRestaurantOrder({tableId:t.id,serviceType:'dine_in',warehouseId:c.warehouse.id,partyId:c.customer.id,lines:[{goodsId:item.good.id,quantity:3}]});
 api.sendRestaurantOrderToKitchen(order.id);await readyAll(order.id);
 const bill=api.restaurantBill(order.id);
 const result=await api.settleRestaurantOrder(order.id,{date:DATE,payments:[{cashCode:'1001',amount:bill.total}]});
 assert.equal(result.invoice.due,0);
 const earned=api.restaurantLoyaltyOverview();
 assert.equal(earned.pointsIssued,Math.floor(bill.total/10000));
 assert.equal(earned.ledger.filter(x=>x.kind==='earn'&&x.invoiceId===result.invoice.id).length,1);
 await api.awardRestaurantLoyaltyDurable(result.invoice);
 assert.equal(api.restaurantLoyaltyOverview().ledger.filter(x=>x.kind==='earn'&&x.invoiceId===result.invoice.id).length,1);
 const refund=await api.refundRestaurantOrder(order.id,{full:true,reason:'استرداد کامل سفارش',requestId:'loyalty-full-refund-'+order.id});
 assert.equal(refund.refund.total,result.invoice.total);
 const after=api.restaurantLoyaltyOverview();
 assert.equal(after.balances.find(x=>x.partyId===c.customer.id).points,0);
 assert.equal(after.pointsReversed,earned.pointsIssued);
});

test('partial restaurant invoice earns no points until later durable settlement completes it',async()=>{
 const c=cafe(),item=await latte(c,6000),t=table('تسویه مرحله‌ای');
 const order=api.openRestaurantOrder({tableId:t.id,serviceType:'dine_in',warehouseId:c.warehouse.id,partyId:c.customer.id,lines:[{goodsId:item.good.id,quantity:3}]});
 api.sendRestaurantOrderToKitchen(order.id);await readyAll(order.id);
 const bill=api.restaurantBill(order.id);
 const result=await api.settleRestaurantOrder(order.id,{date:DATE,payments:[{cashCode:'1001',amount:1000}]});
 assert.ok(result.invoice.due>0);
 assert.equal(api.restaurantLoyaltyOverview().ledger.filter(x=>x.invoiceId===result.invoice.id).length,0);
 await api.settleInvoiceDurable(result.invoice.id,result.invoice.due,'1001',DATE,'loyalty-later-'+result.invoice.id);
 assert.equal(api.restaurantLoyaltyOverview().ledger.filter(x=>x.invoiceId===result.invoice.id&&x.kind==='earn').length,1);
});
test('split guest invoices each earn their own idempotent loyalty award',async()=>{
 const c=cafe(),item=await latte(c,6000),t=table('فاکتور مهمانان');
 const order=api.openRestaurantOrder({tableId:t.id,serviceType:'dine_in',warehouseId:c.warehouse.id,partyId:c.customer.id,lines:[{goodsId:item.good.id,quantity:6}]});
 api.sendRestaurantOrderToKitchen(order.id);await readyAll(order.id);
 const split=api.createRestaurantSplit(order.id,{mode:'equal',guests:2});
 for(const guest of split.guests)await api.settleRestaurantGuest(order.id,guest.guest,{date:DATE,payments:[{cashCode:'1001',amount:guest.total}]});
 const settledGuests=api.restaurantSnapshot().orders.find(x=>x.id===order.id).split.guests;
 assert.ok(settledGuests.every(g=>g.status==='settled'&&g.invoiceId));
 const ledger=api.restaurantLoyaltyOverview().ledger.filter(x=>x.kind==='earn'&&settledGuests.some(g=>g.invoiceId===x.invoiceId));
 assert.equal(ledger.length,2);
 assert.equal(new Set(ledger.map(x=>x.invoiceId)).size,2);
 assert.ok(ledger.every(x=>x.partyId===c.customer.id));
});

test('menu item with recipe is created on the shared goods/recipe core and persisted under the vaulted menu key',async()=>{
 const c=cafe();const item=await latte(c);
 assert.equal(item.good.kind,'goods');assert.equal(item.good.stockAccount,'1302');
 assert.equal(item.recipe.outputGoodId,item.good.id);assert.equal(item.recipe.inputs.length,2);
 const menu=JSON.parse(storage.get('hesabyar_restaurant_menu_v1'));
 assert.ok(menu.some(m=>m.goodsId===item.good.id&&m.recipeId===item.recipe.id));
 assert.equal(api.restaurantMenu().find(m=>m.goodsId===item.good.id).recipe.inputs[0].goodsId,c.milk.id);
 const linked=api.linkRestaurantMenuItem({goodsId:c.cake.id,category:'شیرینی'});
 assert.equal(linked.recipeId,null);
 assert.throws(()=>api.linkRestaurantMenuItem({goodsId:c.cake.id,recipeId:item.recipe.id}),/تعلق ندارد/);
 assert.doesNotThrow(()=>Guard.validateData({hesabyar_restaurant_menu_v1:storage.get('hesabyar_restaurant_menu_v1')}));
 assert.throws(()=>Guard.validateData({hesabyar_restaurant_menu_v1:'{}'}),/منوی رستوران/);
});

test('full café flow: recipe consumption at weighted cost, rounds, void, comp, discount, service charge, split payment and balanced ledger',async()=>{
 const c=cafe();const item=await latte(c);const t=table('میز کافه');
 const bank=api.createBankAccount({name:'کارتخوان ملت'+c.suffix,accountCode:'1110'+n});
 const order=api.openRestaurantOrder({tableId:t.id,serviceType:'dine_in',warehouseId:c.warehouse.id,partyId:c.customer.id,lines:[{goodsId:item.good.id,quantity:2,note:'کم‌شکر',modifiers:['شات اضافه']},{goodsId:c.cake.id,quantity:1}]});
 assert.equal(order.lines[0].unitPrice,5000);assert.deepEqual(order.lines[0].modifiers,['شات اضافه']);
 const first=api.sendRestaurantOrderToKitchen(order.id);
 assert.equal(first.length,2);assert.equal(first[0].note,'کم‌شکر');assert.deepEqual(first[0].modifiers,['شات اضافه']);
 await readyAll(order.id);
 const round=api.addRestaurantOrderItems(order.id,[{goodsId:item.good.id,quantity:1},{goodsId:c.cake.id,quantity:1}]);
 assert.equal(round.lines.length,4);assert.equal(round.round,2);
 await assert.rejects(api.settleRestaurantOrder(order.id,{date:DATE}),/آماده|ارسال نشده/);
 const second=api.sendRestaurantOrderToKitchen(order.id);
 assert.deepEqual(second.map(x=>x.lineIndex),[2,3]);assert.ok(second.every(x=>x.round===2));
 assert.equal(api.restaurantSnapshot().tickets.filter(x=>x.orderId===order.id).length,4);
 assert.throws(()=>api.voidRestaurantOrderLine(order.id,3,{mode:'void',reason:''}),/دلیل/);
 api.voidRestaurantOrderLine(order.id,3,{mode:'void',reason:'مشتری منصرف شد'});
 api.voidRestaurantOrderLine(order.id,1,{mode:'comp',reason:'مهمان مدیر'});
 assert.equal(api.restaurantSnapshot().tickets.find(x=>x.orderId===order.id&&x.lineIndex===3).status,'cancelled');
 await readyAll(order.id);
 assert.equal(api.restaurantSnapshot().orders.find(x=>x.id===order.id).status,'ready');
 const bill=api.setRestaurantBillAdjustments(order.id,{discountType:'percent',discountValue:10,serviceChargePercent:10});
 // billable: latte 3 × 5000 = 15000; discount 1500; service 10% of 13500 = 1350
 assert.equal(bill.subtotal,15000);assert.equal(bill.discount,1500);assert.equal(bill.serviceCharge,1350);assert.equal(bill.total,14850);
 const milkBefore=api.stockBalance(c.milk.id,c.warehouse.id),beanBefore=api.stockBalance(c.bean.id,c.warehouse.id),cakeBefore=api.stockBalance(c.cake.id,c.warehouse.id);
 const result=await api.settleRestaurantOrder(order.id,{date:DATE,payments:[{cashCode:'1001',amount:8000},{cashCode:bank.accountCode,amount:5000}]});
 const inv=result.invoice;
 assert.equal(inv.number,'REST-'+order.number);assert.equal(inv.total,14850);assert.equal(inv.paid,13000);assert.equal(inv.due,1850);
 assert.equal(inv.lines.length,4); // latte (round 1), latte (round 2), comped cake at 0, service charge
 assert.ok(inv.lines.some(l=>l.goodsId===c.cake.id&&l.unitPrice===0),'comped cake is on the invoice at zero price');
 assert.ok(inv.lines.some(l=>l.unitPrice===1350&&l.kind==='service'),'service charge line');
 // ingredients: 3 lattes → milk 0.6 L, beans 0.054 kg; comp cake consumed from stock, voided cake not
 assert.equal(Math.round(api.stockBalance(c.milk.id,c.warehouse.id)*1000)/1000,Math.round((milkBefore-0.6)*1000)/1000);
 assert.equal(Math.round(api.stockBalance(c.bean.id,c.warehouse.id)*1000)/1000,Math.round((beanBefore-0.054)*1000)/1000);
 assert.equal(api.stockBalance(c.cake.id,c.warehouse.id),cakeBefore-1);
 assert.equal(api.stockBalance(item.good.id,c.warehouse.id),0);
 const expectedFood=180+2700+1500;
 assert.equal(result.foodCost,expectedFood);
 assertLedgerBalanced();
 const saleVoucher=ledger().find(v=>v.sourceKey==='business:invoice:'+inv.id),recipeVoucher=ledger().find(v=>v.sourceKey==='business:restaurant-recipe:'+order.id);
 assert.equal(saleVoucher.lines.filter(x=>x.accountCode==='5102').reduce((n,x)=>n+x.debit,0),expectedFood);
 assert.deepEqual(recipeVoucher.lines.map(x=>[x.accountCode,x.debit,x.credit]),[['1301',0,2880],['1302',2880,0]]);
 const own=v=>v.sourceKey==='business:invoice:'+inv.id||v.sourceKey==='business:restaurant-recipe:'+order.id||(String(v.sourceKey).startsWith('business:settlement:')&&String(v.description||'').includes(inv.number));
 assert.equal(balance('1302',v=>v.sourceKey==='business:invoice:'+inv.id||v.sourceKey==='business:restaurant-recipe:'+order.id),0,'finished-goods account nets to zero for made-to-order recipe items');
 assert.equal(balance('1001',own),8000);assert.equal(balance(bank.accountCode,own),5000);assert.equal(balance('1101',own),1850);
 assert.equal(balance('4001',own),-(13500+1350));
 const party=api.partyBalances().find(x=>x.party.id===c.customer.id);assert.equal(party.receivable,1850);
 const snap=api.restaurantSnapshot(),settled=snap.orders.find(x=>x.id===order.id);
 assert.equal(settled.status,'settled');assert.equal(settled.settlement.foodCost,expectedFood);assert.deepEqual(settled.settlement.payments,[{cashCode:'1001',amount:8000},{cashCode:bank.accountCode,amount:5000}]);
 assert.equal(snap.tables.find(x=>x.id===t.id).status,'available');
 const audit=snap.audit.filter(x=>x.entityId===order.id).map(x=>x.action);
 for(const a of ['order.opened','order.sent_to_kitchen','order.round.added','order.line.void','order.line.comp','order.bill.adjusted','order.settled'])assert.ok(audit.includes(a),a);
 assert.equal(snap.audit.find(x=>x.action==='order.line.void'&&x.entityId===order.id).details.reason,'مشتری منصرف شد');
 // idempotent: a second settle is refused and nothing is consumed again
 const milkAfter=api.stockBalance(c.milk.id,c.warehouse.id),entries=ledger().length;
 await assert.rejects(api.settleRestaurantOrder(order.id,{date:DATE,payments:[{cashCode:'1001',amount:1}]}),/قبلاً/);
 assert.equal(api.stockBalance(c.milk.id,c.warehouse.id),milkAfter);assert.equal(ledger().length,entries);
 // report
 const rep=api.restaurantReport({from:'2026-12-15',to:'2026-12-15'});
 assert.ok(rep.orderCount>=1);
 const row=rep.byItem.find(x=>x.goodsId===item.good.id);assert.equal(row.quantity,3);assert.equal(row.net,13500);
 assert.ok(rep.voids.some(x=>x.reason==='مشتری منصرف شد'));assert.ok(rep.comps.some(x=>x.reason==='مهمان مدیر'));
 assert.ok(rep.foodCost>=expectedFood);assert.equal(rep.netSales,rep.total-rep.tax);assert.equal(rep.grossMargin,rep.netSales-rep.foodCost);
 // printable documents
 const html=api.restaurantBillHtml(order.id);assert.ok(html.includes('dir="rtl"')&&html.includes('REST-'+order.number)&&html.includes('حق سرویس'));
 const kot=api.restaurantKotHtml(order.id,{round:1});assert.ok(kot.includes('کم‌شکر')&&kot.includes('شات اضافه'));
});

test('insufficient ingredient stock blocks settlement with a clear message and posts nothing',async()=>{
 const c=cafe();const item=await latte(c);
 const order=api.openRestaurantOrder({serviceType:'takeaway',warehouseId:c.warehouse.id,partyId:c.customer.id,lines:[{goodsId:item.good.id,quantity:200}]});
 assert.ok(api.restaurantStockCheck(order.id).shortages.some(x=>x.goodsId===c.bean.id));
 api.sendRestaurantOrderToKitchen(order.id);await readyAll(order.id);
 const invoicesBefore=JSON.parse(storage.get('hesabyar_business_invoices_v1')).length,entries=ledger().length,milk=api.stockBalance(c.milk.id,c.warehouse.id);
 await assert.rejects(api.settleRestaurantOrder(order.id,{date:DATE,paid:0}),/موجودی کافی نیست: .*شیر/);
 assert.equal(JSON.parse(storage.get('hesabyar_business_invoices_v1')).length,invoicesBefore);assert.equal(ledger().length,entries);assert.equal(api.stockBalance(c.milk.id,c.warehouse.id),milk);
 assert.equal(api.restaurantSnapshot().orders.find(x=>x.id===order.id).status,'ready');
});

test('a failed durable commit rolls back invoice, payments, ingredient consumption and food-cost vouchers together',async()=>{
 const c=cafe();const item=await latte(c);
 const order=api.openRestaurantOrder({serviceType:'takeaway',warehouseId:c.warehouse.id,partyId:c.customer.id,lines:[{goodsId:item.good.id,quantity:1}]});
 api.sendRestaurantOrderToKitchen(order.id);await readyAll(order.id);
 const milk=api.stockBalance(c.milk.id,c.warehouse.id),entries=ledger().length,stockRows=JSON.parse(storage.get('hesabyar_business_stock_ledger_v1')).length,paymentsRaw=storage.get('hesabyar_business_payments_v1');
 const original=global.window.HesabyarVault.flush;let calls=0;
 global.window.HesabyarVault.flush=async()=>{calls++;if(calls===1)throw Error('vault commit failed')};
 try{await assert.rejects(api.settleRestaurantOrder(order.id,{date:DATE,payments:[{cashCode:'1001',amount:2000},{cashCode:'1002',amount:3000}]}),/vault commit failed/)}finally{global.window.HesabyarVault.flush=original}
 assert.equal(api.stockBalance(c.milk.id,c.warehouse.id),milk);assert.equal(ledger().length,entries);
 assert.equal(JSON.parse(storage.get('hesabyar_business_stock_ledger_v1')).length,stockRows);assert.equal(storage.get('hesabyar_business_payments_v1'),paymentsRaw);
 assert.ok(!JSON.parse(storage.get('hesabyar_business_invoices_v1')).some(x=>x.number==='REST-'+order.number));
 assert.ok(!ledger().some(v=>v.sourceKey==='business:restaurant-recipe:'+order.id));
 assert.equal(api.restaurantSnapshot().orders.find(x=>x.id===order.id).status,'ready');
 const ok=await api.settleRestaurantOrder(order.id,{date:DATE,payments:[{cashCode:'1001',amount:2000},{cashCode:'1002',amount:3000}]});
 assert.equal(ok.invoice.paid,5000);assert.equal(ok.invoice.due,0);assert.equal(ok.foodCost,60+900);
 assertLedgerBalanced();
});

test('order-state failure after a committed sale recovers without consuming ingredients twice',async()=>{
 const c=cafe();const item=await latte(c);
 const order=api.openRestaurantOrder({serviceType:'takeaway',warehouseId:c.warehouse.id,partyId:c.customer.id,lines:[{goodsId:item.good.id,quantity:2}]});
 api.sendRestaurantOrderToKitchen(order.id);await readyAll(order.id);
 const original=global.window.HesabyarVault.flush;let calls=0;
 global.window.HesabyarVault.flush=async()=>{calls++;if(calls===2)throw Error('order state flush failed')};
 try{
  await assert.rejects(api.settleRestaurantOrder(order.id,{date:DATE,payments:[{cashCode:'1001',amount:6000},{cashCode:'1002',amount:4000}]}),/order state flush failed/);
  const milk=api.stockBalance(c.milk.id,c.warehouse.id),consumed=JSON.parse(storage.get('hesabyar_business_stock_ledger_v1')).filter(x=>x.restaurantOrderId===order.id&&x.type==='restaurant-recipe-consumption').length;
  assert.equal(consumed,2);
  const recovered=await api.settleRestaurantOrder(order.id,{date:DATE,payments:[{cashCode:'1001',amount:6000},{cashCode:'1002',amount:4000}]});
  assert.equal(recovered.recovered,true);
  assert.equal(api.stockBalance(c.milk.id,c.warehouse.id),milk);
  assert.equal(JSON.parse(storage.get('hesabyar_business_stock_ledger_v1')).filter(x=>x.restaurantOrderId===order.id&&x.type==='restaurant-recipe-consumption').length,2);
  const s=api.restaurantSnapshot().orders.find(x=>x.id===order.id).settlement;
  assert.equal(s.foodCost,120+1800);assert.deepEqual(s.payments,[{cashCode:'1001',amount:6000},{cashCode:'1002',amount:4000}]);
 }finally{global.window.HesabyarVault.flush=original}
});

test('delivery orders carry customer, phone, address, courier and a delivery-fee service line without a table',async()=>{
 const c=cafe();
 assert.throws(()=>api.openRestaurantOrder({serviceType:'delivery',warehouseId:c.warehouse.id,partyId:c.customer.id,customerName:'سارا',delivery:{phone:'1',address:'تهران خیابان ولیعصر'},lines:[{goodsId:c.cake.id,quantity:1}]}),/شماره تماس/);
 assert.throws(()=>api.openRestaurantOrder({serviceType:'delivery',warehouseId:c.warehouse.id,partyId:c.customer.id,delivery:{phone:'09120000000',address:'تهران خیابان ولیعصر'},lines:[{goodsId:c.cake.id,quantity:1}]}),/نام گیرنده/);
 const t=table('میز ممنوع');
 assert.throws(()=>api.openRestaurantOrder({serviceType:'takeaway',tableId:t.id,warehouseId:c.warehouse.id,partyId:c.customer.id,lines:[{goodsId:c.cake.id,quantity:1}]}),/میز ندارد/);
 const order=api.openRestaurantOrder({serviceType:'delivery',warehouseId:c.warehouse.id,partyId:c.customer.id,customerName:'سارا محمدی',delivery:{phone:'۰۹۱۲۱۱۱۲۲۳۳',address:'تهران، ولیعصر، کوچه ۵، پلاک ۸'},deliveryFee:30000,lines:[{goodsId:c.cake.id,quantity:2}]});
 assert.equal(order.tableId,null);assert.equal(order.delivery.phone,'09121112233');assert.equal(order.deliveryFee,30000);
 api.setRestaurantDeliveryInfo(order.id,{courier:'پیک علی'});
 api.sendRestaurantOrderToKitchen(order.id);await readyAll(order.id);
 assert.throws(()=>api.setRestaurantBillAdjustments(order.id,{deliveryFee:'12.5'}),/صحیح/);
 const r=await api.settleRestaurantOrder(order.id,{date:DATE,payments:[{cashCode:'1001',amount:38000}]});
 assert.equal(r.invoice.total,8000+30000);assert.equal(r.invoice.due,0);
 assert.ok(r.invoice.lines.some(l=>l.unitPrice===30000&&l.kind==='service'));
 const s=api.restaurantSnapshot().orders.find(x=>x.id===order.id);assert.equal(s.delivery.courier,'پیک علی');assert.equal(s.settlement.deliveryFee,30000);
 const html=api.restaurantBillHtml(order.id);assert.ok(html.includes('پیک علی')&&html.includes('هزینه ارسال'));
 assertLedgerBalanced();
});

test('table transfer moves an open order to a free table; merge combines two dine-in orders and frees the source table',async()=>{
 const c=cafe();const t1=table('میز الف'),t2=table('میز ب'),t3=table('میز ج');
 const a=api.openRestaurantOrder({tableId:t1.id,serviceType:'dine_in',warehouseId:c.warehouse.id,partyId:c.customer.id,lines:[{goodsId:c.cake.id,quantity:1}]});
 const b=api.openRestaurantOrder({tableId:t2.id,serviceType:'dine_in',warehouseId:c.warehouse.id,partyId:c.customer.id,lines:[{goodsId:c.cake.id,quantity:2}]});
 assert.throws(()=>api.transferRestaurantOrder(a.id,t2.id),/آزاد نیست/);
 api.transferRestaurantOrder(a.id,t3.id);
 let snap=api.restaurantSnapshot();
 assert.equal(snap.tables.find(x=>x.id===t1.id).status,'available');assert.equal(snap.tables.find(x=>x.id===t3.id).status,'occupied');assert.equal(snap.orders.find(x=>x.id===a.id).tableId,t3.id);
 api.sendRestaurantOrderToKitchen(a.id);api.sendRestaurantOrderToKitchen(b.id);
 const merged=api.mergeRestaurantOrders(b.id,a.id);
 snap=api.restaurantSnapshot();
 assert.equal(merged.lines.length,2);assert.equal(snap.orders.find(x=>x.id===a.id).status,'merged');
 assert.equal(snap.tables.find(x=>x.id===t3.id).status,'available');assert.equal(snap.tables.find(x=>x.id===t2.id).status,'occupied');
 assert.ok(snap.tickets.filter(x=>x.orderId===b.id).map(x=>x.lineIndex).sort().join()==='0,1');
 assert.ok(global.window.HesabyarBackupValidation.validateStorage(Object.fromEntries(storage)));
 await readyAll(b.id);
 const r=await api.settleRestaurantOrder(b.id,{date:DATE,paid:12000,cashCode:'1001'});
 assert.equal(r.invoice.total,12000);
 assert.throws(()=>api.mergeRestaurantOrders(b.id,a.id),/قابل تغییر نیست/);
});

test('backup validation links menu items to goods and recipes',async()=>{
 const V=global.window.HesabyarBackupValidation;
 const enc=v=>JSON.stringify(v);
 assert.throws(()=>V.validateStorage({hesabyar_restaurant_menu_v1:enc([{id:'m1',goodsId:'g1',recipeId:'r1'}]),hesabyar_business_goods_v1:enc([{id:'g1'}]),hesabyar_business_recipes_v1:enc([])}),/دستور تهیه منوی رستوران/);
 assert.throws(()=>V.validateStorage({hesabyar_restaurant_menu_v1:enc([{id:'m1',goodsId:'missing'}]),hesabyar_business_goods_v1:enc([])}),/کالای منوی رستوران/);
 assert.equal(V.validateStorage({hesabyar_restaurant_menu_v1:enc([{id:'m1',goodsId:'g1',recipeId:'r1'}]),hesabyar_business_goods_v1:enc([{id:'g1'}]),hesabyar_business_recipes_v1:enc([{id:'r1',outputGoodId:'g1',inputs:[]}])}),true);
});

test('kitchen exception: a cancelled (non-void) ticket can be requeued once, duplicate kitchen sends are rejected and prints are audited',async()=>{
 const c=cafe();const t=table('میز صف');
 const order=api.openRestaurantOrder({tableId:t.id,serviceType:'dine_in',warehouseId:c.warehouse.id,partyId:c.customer.id,lines:[{goodsId:c.cake.id,quantity:1},{goodsId:c.cake.id,quantity:2}]});
 const sent=api.sendRestaurantOrderToKitchen(order.id);assert.equal(sent.length,2);
 assert.throws(()=>api.sendRestaurantOrderToKitchen(order.id),/فقط سفارش باز/);
 assert.equal(api.restaurantSnapshot().tickets.filter(x=>x.orderId===order.id).length,2,'duplicate send must not create tickets');
 await assert.rejects(()=>api.requeueKitchenTicket(sent[0].id),/فقط تیکت لغوشده/);
 await api.updateKitchenTicket(sent[0].id,'cancelled');
 assert.equal(api.restaurantSnapshot().orders.find(x=>x.id===order.id).status,'exception');
 await api.requeueKitchenTicket(sent[0].id);
 const snap=api.restaurantSnapshot();
 assert.equal(snap.tickets.find(x=>x.id===sent[0].id).status,'queued');
 assert.equal(snap.orders.find(x=>x.id===order.id).status,'preparing');
 await assert.rejects(()=>api.requeueKitchenTicket(sent[0].id),/فقط تیکت لغوشده/);
 // a void-cancelled ticket never goes back to the kitchen
 api.voidRestaurantOrderLine(order.id,1,{mode:'void',reason:'منصرف شد'});
 await assert.rejects(()=>api.requeueKitchenTicket(sent[1].id),/فقط تیکت لغوشده/);
 const entry=api.recordRestaurantPrint('kot',sent[0].id);
 assert.equal(entry.action,'print.kot');
 assert.ok(api.restaurantSnapshot().audit.some(x=>x.action==='print.kot'&&x.entityId===sent[0].id));
 assert.throws(()=>api.recordRestaurantPrint('menu','x'),/نوع چاپ/);
 assert.match(api.restaurantBillHtml(order.id,{title:'فاکتور فروش'}),/<h1>فاکتور فروش<\/h1>/);
});

test('café POS request IDs make order creation and kitchen-send retries idempotent',async()=>{
 const c=cafe(' · شناسه ارسال'),item=await latte(c,6200);
 const requestId='pos-open-retry-'+c.warehouse.id;
 const payload={serviceType:'takeaway',warehouseId:c.warehouse.id,partyId:c.customer.id,lines:[{goodsId:item.good.id,quantity:1}],notes:'آزمون ارسال مجدد'};
 const first=api.openRestaurantOrder({...payload,requestId});
 const replay=api.openRestaurantOrder({...payload,requestId});
 assert.equal(replay.id,first.id,'retry returns the already-created order');
 assert.equal(api.findRestaurantPosOrder(requestId).id,first.id,'pending request lookup finds the durable order without storing its payload in session storage');
 assert.throws(()=>api.openRestaurantOrder({...payload,lines:[{goodsId:item.good.id,quantity:2}],requestId}),/اطلاعات متفاوت/);
 const tickets=api.sendRestaurantOrderToKitchen(first.id,requestId);
 const resent=api.sendRestaurantOrderToKitchen(first.id,requestId);
 assert.deepEqual(resent.map(x=>x.id),tickets.map(x=>x.id),'retry returns the original kitchen tickets');
 assert.equal(api.restaurantSnapshot().tickets.filter(x=>x.orderId===first.id).length,tickets.length,'retry never creates duplicate KOT tickets');
});

test('café POS add-round request IDs prevent duplicate lines and duplicate KOT tickets',async()=>{
 const c=cafe(' · دور تکراری'),item=await latte(c,7100);
 const order=api.openRestaurantOrder({serviceType:'takeaway',warehouseId:c.warehouse.id,partyId:c.customer.id,lines:[{goodsId:item.good.id,quantity:1}]});
 api.sendRestaurantOrderToKitchen(order.id);
 const requestId='pos-add-retry-'+c.warehouse.id,lines=[{goodsId:item.good.id,quantity:2,note:'دور دوم'}];
 const first=api.addRestaurantOrderItems(order.id,lines,{requestId});
 const replay=api.addRestaurantOrderItems(order.id,lines,{requestId});
 assert.equal(replay.lines.length,first.lines.length,'retry does not append the same round again');
 assert.equal(api.findRestaurantPosOrder(requestId).id,order.id);
 assert.equal(replay.round,first.round);
 assert.throws(()=>api.addRestaurantOrderItems(order.id,[{goodsId:item.good.id,quantity:3,note:'دور دوم'}],{requestId}),/اطلاعات متفاوت/);
 const tickets=api.sendRestaurantOrderToKitchen(order.id,requestId);
 const resent=api.sendRestaurantOrderToKitchen(order.id,requestId);
 assert.deepEqual(resent.map(x=>x.id),tickets.map(x=>x.id));
 assert.equal(api.restaurantSnapshot().tickets.filter(x=>x.orderId===order.id).length,1+tickets.length,'replayed round does not create duplicate kitchen tickets');
});

