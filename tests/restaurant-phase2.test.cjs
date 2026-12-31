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
global.window.HesabyarRetailShifts=require('../retail-shifts.js');
require('../restaurant-core.js');
require('../restaurant-ops.js');
require('../restaurant-escpos.js');
require('../business-operations.js');
require('../backup-validation.js');
const Guard=require('../startup-data-guard.js');
const api=global.window.HesabyarBusiness;
const DATE='1405/09/25';

const ledger=()=>global.journalEntries;
function assertLedgerBalanced(){for(const v of ledger()){const d=v.lines.reduce((n,x)=>n+x.debit,0),c=v.lines.reduce((n,x)=>n+x.credit,0);assert.equal(d,c,'voucher '+v.sourceKey+' must balance');assert.ok(v.lines.every(x=>Number.isSafeInteger(x.debit)&&Number.isSafeInteger(x.credit)))}}
const bal=(code,filter=()=>true)=>ledger().filter(filter).reduce((n,v)=>n+v.lines.filter(x=>x.accountCode===code).reduce((m,x)=>m+x.debit-x.credit,0),0);
const invoicesRaw=()=>JSON.parse(storage.get('hesabyar_business_invoices_v1')||'[]');
const round3=n=>Math.round(n*1000)/1000;
let n=0;
function cafe(){
 n++;const suffix=' '+n;
 const warehouse=api.createWarehouse({name:'انبار فاز دو'+suffix});
 const customer=api.createParty({name:'مشتری فاز دو'+suffix,type:'customer'});
 const milk=api.createGood({name:'شیر'+suffix,kind:'goods',unit:'لیتر',price:0,cost:300,initialQty:20,warehouseId:warehouse.id});
 const bean=api.createGood({name:'قهوه'+suffix,kind:'goods',unit:'کیلوگرم',price:0,cost:50000,initialQty:3,warehouseId:warehouse.id});
 const syrup=api.createGood({name:'سیروپ'+suffix,kind:'goods',unit:'لیتر',price:0,cost:2000,initialQty:5,warehouseId:warehouse.id});
 const cake=api.createGood({name:'کیک'+suffix,kind:'goods',price:4000,cost:1500,initialQty:10,warehouseId:warehouse.id});
 return {warehouse,customer,milk,bean,syrup,cake,suffix};
}
async function latte(c,price=5000,extra={}){return api.createRestaurantMenuItem({name:'لاته'+c.suffix,price,taxRate:0,category:'نوشیدنی گرم',ingredients:[{goodsId:c.milk.id,quantity:0.2},{goodsId:c.bean.id,quantity:0.018}],...extra})}
async function readyAll(orderId){for(const t of api.restaurantSnapshot().tickets.filter(x=>x.orderId===orderId&&['queued','preparing'].includes(x.status))){if(t.status==='queued')await api.updateKitchenTicket(t.id,'preparing');await api.updateKitchenTicket(t.id,'ready')}}
function table(name,seats=4){return api.createDiningTable({name:name+' '+(++n),area:'سالن',seats})}

test('modifiers: priced add-ons from the menu, extra ingredient consumption, carried to KOT, bill and invoice; 86 hides the item',async()=>{
 const c=cafe();
 const item=await latte(c,5000,{modifiers:[{id:'shot',name:'شات اضافه',price:1500,ingredients:[{goodsId:c.bean.id,quantity:0.009}]},{id:'syrup',name:'سیروپ وانیل',price:1000,ingredients:[{goodsId:c.syrup.id,quantity:0.02}]},{id:'lid',name:'بدون درپوش',price:0}]});
 assert.equal(api.restaurantMenu().find(m=>m.goodsId===item.good.id).modifiers.length,3);
 api.linkRestaurantMenuItem({goodsId:c.cake.id,category:'شیرینی',modifiers:[{id:'cream',name:'خامه',price:2000,ingredients:[{goodsId:c.milk.id,quantity:0.05}]}]});
 // modifier price comes from the menu definition; a spoofed price is ignored
 const order=api.openRestaurantOrder({serviceType:'takeaway',warehouseId:c.warehouse.id,partyId:c.customer.id,lines:[{goodsId:item.good.id,quantity:2,modifierIds:['shot','syrup'],modifierItems:[{name:'شات اضافه',price:1}]},{goodsId:c.cake.id,quantity:1,modifierIds:['cream']}]});
 assert.equal(order.lines[0].unitPrice,7500);assert.equal(order.lines[0].basePrice,5000);
 assert.deepEqual(order.lines[0].modifiers,['شات اضافه','سیروپ وانیل']);
 assert.equal(order.lines[1].unitPrice,6000);
 assert.throws(()=>api.openRestaurantOrder({serviceType:'takeaway',warehouseId:c.warehouse.id,partyId:c.customer.id,lines:[{goodsId:item.good.id,quantity:1,modifierIds:['nope']}]}),/تعریف نشده/);
 const tickets=api.sendRestaurantOrderToKitchen(order.id);
 assert.deepEqual(tickets[0].modifiers,['شات اضافه','سیروپ وانیل']);
 assert.ok(api.restaurantKotHtml(order.id).includes('سیروپ وانیل'));
 await readyAll(order.id);
 const bill=api.restaurantBill(order.id);assert.equal(bill.total,2*7500+6000);
 assert.ok(api.restaurantBillHtml(order.id).includes('شات اضافه (+'));
 const milk0=api.stockBalance(c.milk.id,c.warehouse.id),bean0=api.stockBalance(c.bean.id,c.warehouse.id),syrup0=api.stockBalance(c.syrup.id,c.warehouse.id);
 const r=await api.settleRestaurantOrder(order.id,{date:DATE,payments:[{cashCode:'1001',amount:21000}]});
 assert.equal(r.invoice.total,21000);
 assert.deepEqual(r.invoice.lines[0].modifiers,['شات اضافه','سیروپ وانیل']);
 assert.ok(r.invoice.lines[0].modifierItems.some(m=>m.name==='شات اضافه'&&m.price===1500));
 // 2 lattes: milk 0.4 + cream 0.05; beans 0.036 + 2×0.009; syrup 0.04
 assert.equal(round3(milk0-api.stockBalance(c.milk.id,c.warehouse.id)),0.45);
 assert.equal(round3(bean0-api.stockBalance(c.bean.id,c.warehouse.id)),0.054);
 assert.equal(round3(syrup0-api.stockBalance(c.syrup.id,c.warehouse.id)),0.04);
 // food cost: recipe incl. modifiers through 1302 → 5102, plus direct cream cost (0.05 L × 300 = 15)
 assert.equal(r.foodCost,Math.round(0.4*300+0.054*50000+0.04*2000)+1500+15);
 assertLedgerBalanced();
 // 86: unavailable items are refused at order entry and in a new round
 api.setRestaurantMenuAvailability(item.good.id,false,'شیر تمام شد');
 assert.equal(api.restaurantMenu().find(m=>m.goodsId===item.good.id).available,false);
 assert.throws(()=>api.openRestaurantOrder({serviceType:'takeaway',warehouseId:c.warehouse.id,partyId:c.customer.id,lines:[{goodsId:item.good.id,quantity:1}]}),/ناموجود/);
 const o2=api.openRestaurantOrder({serviceType:'takeaway',warehouseId:c.warehouse.id,partyId:c.customer.id,lines:[{goodsId:c.cake.id,quantity:1}]});
 assert.throws(()=>api.addRestaurantOrderItems(o2.id,[{goodsId:item.good.id,quantity:1}]),/ناموجود/);
 api.setRestaurantMenuAvailability(item.good.id,true);
 assert.doesNotThrow(()=>api.addRestaurantOrderItems(o2.id,[{goodsId:item.good.id,quantity:1}]));
 api.setRestaurantMenuModifiers(item.good.id,[{name:'شیر بادام',price:3000}]);
 assert.equal(api.restaurantMenu().find(m=>m.goodsId===item.good.id).modifiers[0].name,'شیر بادام');
 assert.throws(()=>api.setRestaurantMenuModifiers(item.good.id,[{name:'x',price:'1.5'}]),/صحیح/);
 assert.doesNotThrow(()=>Guard.validateData(Object.fromEntries(storage)));
});

test('per-guest split: equal shares with exact remainder allocation, separate invoices and payments, idempotent and balanced',async()=>{
 const c=cafe();const item=await latte(c,10000);const t=table('میز تقسیم');
 const order=api.openRestaurantOrder({tableId:t.id,serviceType:'dine_in',warehouseId:c.warehouse.id,partyId:c.customer.id,lines:[{goodsId:item.good.id,quantity:1},{goodsId:c.cake.id,quantity:1}]});
 api.sendRestaurantOrderToKitchen(order.id);await readyAll(order.id);
 api.setRestaurantBillAdjustments(order.id,{discountType:'amount',discountValue:1001,serviceChargePercent:10});
 const bill=api.restaurantBill(order.id); // 14000-1001=12999, service 1300 → 14299
 assert.equal(bill.total,14299);
 const split=api.createRestaurantSplit(order.id,{mode:'equal',guests:3});
 assert.equal(split.guests.length,3);
 const totals=split.guests.map(g=>g.total);
 assert.deepEqual(totals,[4775,4762,4762]); // nets 4341/4329/4329 (largest remainder), service 434/433/433
 assert.equal(split.guests.reduce((s,g)=>s+g.net,0),12999);
 assert.equal(split.total,bill.total);assert.equal(split.taxRoundingDelta,0);
 assert.deepEqual(split.guests.map(g=>g.lines[0].quantity),[0.334,0.333,0.333]);
 assert.throws(()=>api.addRestaurantOrderItems(order.id,[{goodsId:c.cake.id,quantity:1}]),/تقسیم/);
 await assert.rejects(api.settleRestaurantOrder(order.id,{date:DATE,paid:0}),/تقسیم/);
 const r1=await api.settleRestaurantGuest(order.id,1,{date:DATE,payments:[{cashCode:'1001',amount:totals[0]}],tip:{amount:500,cashCode:'1001'}});
 assert.equal(r1.invoice.number,'REST-'+order.number+'-G1');assert.equal(r1.invoice.total,totals[0]);assert.equal(r1.allSettled,false);
 await assert.rejects(api.settleRestaurantGuest(order.id,1,{date:DATE,payments:[{cashCode:'1001',amount:1}]}),/قبلاً/);
 assert.throws(()=>api.cancelRestaurantSplit(order.id),/تسویه شده/);
 // recipe consumed once even though guests settle separately
 const consumption=()=>JSON.parse(storage.get('hesabyar_business_stock_ledger_v1')).filter(x=>x.restaurantOrderId===order.id&&x.type==='restaurant-recipe-consumption').length;
 assert.equal(consumption(),2);
 await api.settleRestaurantGuest(order.id,2,{date:DATE,payments:[{cashCode:'1002',amount:2000}]});
 const r3=await api.settleRestaurantGuest(order.id,3,{date:DATE,payments:[{cashCode:'1001',amount:totals[2]}]});
 assert.equal(consumption(),2);
 assert.equal(r3.allSettled,true);
 const settled=api.restaurantSnapshot().orders.find(x=>x.id===order.id);
 assert.equal(settled.status,'settled');assert.equal(settled.settlement.total,14299);assert.equal(settled.settlement.paid,totals[0]+2000+totals[2]);assert.equal(settled.settlement.due,totals[1]-2000);
 assert.equal(settled.settlement.guestInvoices.length,3);
 const guestInvoices=invoicesRaw().filter(x=>x.number.startsWith('REST-'+order.number+'-G'));
 assert.equal(guestInvoices.reduce((s,x)=>s+x.total,0),14299);
 assert.equal(guestInvoices.reduce((s,x)=>s+x.lines.filter(l=>l.goodsId===item.good.id).reduce((m,l)=>m+Number(l.quantity),0),0),1);
 assert.ok(Math.abs(api.stockBalance(item.good.id,c.warehouse.id))<1e-9,'menu item stock nets to zero across guest invoices');
 assert.equal(api.restaurantSnapshot().tables.find(x=>x.id===t.id).status,'available');
 const tip=api.restaurantSnapshot().tips.find(x=>x.orderId===order.id);assert.equal(tip.amount,500);assert.equal(tip.guest,1);
 assertLedgerBalanced();
 assert.ok(global.window.HesabyarBackupValidation.validateStorage(Object.fromEntries(storage)));
});

test('split by line and quantity: assignments must cover each line exactly; VAT per guest invoice reported as rounding delta',async()=>{
 const c=cafe();const t=table('میز اقلام');
 const tea=api.createGood({name:'چای'+c.suffix,kind:'goods',price:1005,cost:100,taxRate:9,initialQty:10,warehouseId:c.warehouse.id});
 const order=api.openRestaurantOrder({tableId:t.id,serviceType:'dine_in',warehouseId:c.warehouse.id,partyId:c.customer.id,lines:[{goodsId:tea.id,quantity:3},{goodsId:c.cake.id,quantity:2}]});
 api.sendRestaurantOrderToKitchen(order.id);await readyAll(order.id);
 assert.throws(()=>api.createRestaurantSplit(order.id,{mode:'items',guests:2,assignments:[{lineIndex:0,guest:1,quantity:2},{lineIndex:1,guest:2,quantity:2}]}),/برابر نیست/);
 assert.throws(()=>api.createRestaurantSplit(order.id,{mode:'items',guests:2,assignments:[{lineIndex:0,guest:1,quantity:3},{lineIndex:1,guest:1,quantity:2}]}),/هیچ قلمی/);
 const split=api.createRestaurantSplit(order.id,{mode:'items',guests:2,assignments:[{lineIndex:0,guest:1,quantity:2},{lineIndex:0,guest:2,quantity:1},{lineIndex:1,guest:2,quantity:2}]});
 const bill=api.restaurantBill(order.id);
 assert.equal(split.guests[0].net,2010);assert.equal(split.guests[1].net,1005+8000);
 assert.equal(split.total-bill.total,split.taxRoundingDelta);
 const r1=await api.settleRestaurantGuest(order.id,1,{date:DATE,payments:[{cashCode:'1001',amount:split.guests[0].total}]});
 assert.equal(r1.invoice.total,split.guests[0].total);
 const r2=await api.settleRestaurantGuest(order.id,2,{date:DATE,payments:[{cashCode:'1001',amount:split.guests[1].total}]});
 assert.equal(r2.invoice.tax,split.guests[1].tax);
 assert.equal(api.stockBalance(tea.id,c.warehouse.id),7);
 assertLedgerBalanced();
});

test('split guest settlement rolls back on a failed commit and recovers without double consumption',async()=>{
 const c=cafe();const item=await latte(c,6000);const t=table('میز بازیابی');
 const order=api.openRestaurantOrder({tableId:t.id,serviceType:'dine_in',warehouseId:c.warehouse.id,partyId:c.customer.id,lines:[{goodsId:item.good.id,quantity:2}]});
 api.sendRestaurantOrderToKitchen(order.id);await readyAll(order.id);
 api.createRestaurantSplit(order.id,{mode:'equal',guests:2});
 const entries=ledger().length,original=global.window.HesabyarVault.flush;let calls=0;
 global.window.HesabyarVault.flush=async()=>{calls++;if(calls===1)throw Error('vault commit failed')};
 try{await assert.rejects(api.settleRestaurantGuest(order.id,1,{date:DATE,payments:[{cashCode:'1001',amount:6000}]}),/vault commit failed/)}finally{global.window.HesabyarVault.flush=original}
 assert.equal(ledger().length,entries);
 assert.ok(!invoicesRaw().some(x=>x.number==='REST-'+order.number+'-G1'));
 calls=0;global.window.HesabyarVault.flush=async()=>{calls++;if(calls===2)throw Error('order state flush failed')};
 try{await assert.rejects(api.settleRestaurantGuest(order.id,1,{date:DATE,payments:[{cashCode:'1001',amount:6000}]}),/order state flush failed/)}finally{global.window.HesabyarVault.flush=original}
 assert.ok(invoicesRaw().some(x=>x.number==='REST-'+order.number+'-G1'));
 const rec=await api.settleRestaurantGuest(order.id,1,{date:DATE,payments:[{cashCode:'1001',amount:6000}]});
 assert.equal(rec.recovered,true);
 await api.settleRestaurantGuest(order.id,2,{date:DATE,payments:[{cashCode:'1001',amount:6000}]});
 assert.equal(JSON.parse(storage.get('hesabyar_business_stock_ledger_v1')).filter(x=>x.restaurantOrderId===order.id&&x.type==='restaurant-recipe-consumption').length,2);
 assertLedgerBalanced();
});

test('refund: partial lines via sale return, ingredient stock restored for recipe items, cash reversed, original invoice kept, idempotent',async()=>{
 const c=cafe();const item=await latte(c,5000);
 const order=api.openRestaurantOrder({serviceType:'takeaway',warehouseId:c.warehouse.id,partyId:c.customer.id,lines:[{goodsId:item.good.id,quantity:3},{goodsId:c.cake.id,quantity:2}]});
 api.sendRestaurantOrderToKitchen(order.id);await readyAll(order.id);
 api.setRestaurantBillAdjustments(order.id,{discountType:'percent',discountValue:10});
 const sale=await api.settleRestaurantOrder(order.id,{date:DATE,payments:[{cashCode:'1001',amount:20700}]});
 assert.equal(sale.invoice.total,20700);
 await assert.rejects(api.refundRestaurantOrder(order.id,{lines:[{invoiceLineIndex:0,quantity:1}],reason:''}),/دلیل/);
 const milk0=api.stockBalance(c.milk.id,c.warehouse.id),bean0=api.stockBalance(c.bean.id,c.warehouse.id),cake0=api.stockBalance(c.cake.id,c.warehouse.id);
 const cash0=bal('1001');
 const r=await api.refundRestaurantOrder(order.id,{lines:[{invoiceLineIndex:0,quantity:1}],reason:'سرد بود',restock:true,cashCode:'1001',requestId:'rf-req-1',date:DATE});
 // latte line net 13500 for 3 → one = 4500
 assert.equal(r.refund.total,4500);assert.equal(r.invoice.type,'sale_return');assert.equal(r.invoice.originalInvoiceId,sale.invoice.id);
 assert.equal(bal('1001')-cash0,-4500);
 assert.equal(round3(api.stockBalance(c.milk.id,c.warehouse.id)-milk0),0.2);
 assert.equal(round3(api.stockBalance(c.bean.id,c.warehouse.id)-bean0),0.018);
 assert.equal(api.stockBalance(item.good.id,c.warehouse.id),0,'returned dish is disassembled back to ingredients');
 assert.equal(api.stockBalance(c.cake.id,c.warehouse.id),cake0);
 const replay=await api.refundRestaurantOrder(order.id,{lines:[{invoiceLineIndex:0,quantity:1}],reason:'سرد بود',cashCode:'1001',requestId:'rf-req-1',date:DATE});
 assert.equal(replay.replay,true);assert.equal(invoicesRaw().filter(x=>x.type==='sale_return'&&x.originalInvoiceId===sale.invoice.id).length,1);
 // cake refunded without restock → written off to waste expense 5104
 const w=await api.refundRestaurantOrder(order.id,{lines:[{invoiceLineIndex:1,quantity:2}],reason:'افتاد زمین',restock:false,cashCode:'1001',date:DATE});
 assert.equal(w.refund.total,7200);
 assert.equal(api.stockBalance(c.cake.id,c.warehouse.id),cake0);
 assert.ok(global.chartAccounts.some(a=>a.code==='5104'&&a.type==='expense'));
 assert.equal(bal('5104',v=>v.sourceKey==='business:restaurant-refund:'+w.refund.id),3000);
 // remaining latte quantity is capped; full refund takes exactly what is left and never exceeds the original net
 await assert.rejects(api.refundRestaurantOrder(order.id,{lines:[{invoiceLineIndex:0,quantity:3}],reason:'بیش از حد',date:DATE}),/باقیمانده/);
 const rest=await api.refundRestaurantOrder(order.id,{full:true,reason:'لغو کامل باقیمانده',date:DATE});
 assert.equal(rest.refund.total,9000);
 const totalRefunded=invoicesRaw().filter(x=>x.type==='sale_return'&&x.originalInvoiceId===sale.invoice.id).reduce((s,x)=>s+x.total,0);
 assert.equal(totalRefunded,sale.invoice.total);
 assert.ok(invoicesRaw().some(x=>x.id===sale.invoice.id&&x.status==='posted'),'original invoice is not deleted');
 const snap=api.restaurantSnapshot().orders.find(x=>x.id===order.id);
 assert.equal(snap.refunds.length,3);assert.equal(snap.refundedTotal,20700);
 assert.ok(api.restaurantSnapshot().audit.some(x=>x.action==='order.refunded'&&x.entityId===order.id));
 const rep=api.restaurantReport({from:'2026-12-15',to:'2026-12-15'});assert.ok(rep.refundTotal>=20700);assert.ok(rep.wasteTotal>=3000);
 assertLedgerBalanced();
 assert.ok(global.window.HesabyarBackupValidation.validateStorage(Object.fromEntries(storage)));
});

test('refund of a split guest invoice and partial cash refund keeps the rest as payable to the customer',async()=>{
 const c=cafe();const t=table('میز استرداد');
 const order=api.openRestaurantOrder({tableId:t.id,serviceType:'dine_in',warehouseId:c.warehouse.id,partyId:c.customer.id,lines:[{goodsId:c.cake.id,quantity:2}]});
 api.sendRestaurantOrderToKitchen(order.id);await readyAll(order.id);
 api.createRestaurantSplit(order.id,{mode:'equal',guests:2});
 await api.settleRestaurantGuest(order.id,1,{date:DATE,payments:[{cashCode:'1001',amount:4000}]});
 await assert.rejects(api.refundRestaurantOrder(order.id,{guest:2,full:true,reason:'تست مهمان دوم'}),/مبدأ/);
 const r=await api.refundRestaurantOrder(order.id,{guest:1,full:true,reason:'مهمان راضی نبود',payments:[{cashCode:'1001',amount:1000}],date:DATE});
 assert.equal(r.refund.total,4000);assert.equal(r.invoice.paid,1000);assert.equal(r.invoice.due,3000);
 assert.equal(bal('2001',v=>v.sourceKey==='business:invoice:'+r.invoice.id),-3000);
 assertLedgerBalanced();
});

test('waste: voided prepared lines post ingredients at weighted cost to 5104 once; manual waste with reason; shortages refused',async()=>{
 const c=cafe();const item=await latte(c,5000);
 const order=api.openRestaurantOrder({serviceType:'takeaway',warehouseId:c.warehouse.id,partyId:c.customer.id,lines:[{goodsId:item.good.id,quantity:2},{goodsId:c.cake.id,quantity:1},{goodsId:c.cake.id,quantity:1}]});
 const tickets=api.sendRestaurantOrderToKitchen(order.id);
 await api.updateKitchenTicket(tickets[0].id,'preparing');
 api.voidRestaurantOrderLine(order.id,0,{mode:'void',reason:'مشتری رفت'});
 api.voidRestaurantOrderLine(order.id,2,{mode:'void',reason:'اشتباه ثبت شد'});
 const snap=api.restaurantSnapshot().orders.find(x=>x.id===order.id);
 assert.equal(snap.lines[0].preparedBeforeVoid,true);assert.ok(!snap.lines[2].preparedBeforeVoid);
 await assert.rejects(api.recordRestaurantLineWaste(order.id,2),/آماده‌سازی شده/);
 await assert.rejects(api.recordRestaurantLineWaste(order.id,1),/آماده‌سازی شده/);
 const milk0=api.stockBalance(c.milk.id,c.warehouse.id),bean0=api.stockBalance(c.bean.id,c.warehouse.id);
 const w=await api.recordRestaurantLineWaste(order.id,0,{date:DATE});
 assert.equal(round3(milk0-api.stockBalance(c.milk.id,c.warehouse.id)),0.4);
 assert.equal(round3(bean0-api.stockBalance(c.bean.id,c.warehouse.id)),0.036);
 assert.equal(w.waste.total,120+1800);
 assert.equal(bal('5104',v=>v.sourceKey==='business:restaurant-waste:'+w.waste.id),1920);
 assert.equal(bal('1301',v=>v.sourceKey==='business:restaurant-waste:'+w.waste.id),-1920);
 const again=await api.recordRestaurantLineWaste(order.id,0,{date:DATE});
 assert.equal(again.replay,true);assert.equal(round3(milk0-api.stockBalance(c.milk.id,c.warehouse.id)),0.4);
 // manual waste
 await assert.rejects(api.recordRestaurantManualWaste({goodsId:c.milk.id,warehouseId:c.warehouse.id,quantity:1,reasonCode:'other',note:''}),/توضیح/);
 await assert.rejects(api.recordRestaurantManualWaste({goodsId:c.milk.id,warehouseId:c.warehouse.id,quantity:999,reasonCode:'spoilage'}),/کافی نیست/);
 const m=await api.recordRestaurantManualWaste({goodsId:c.milk.id,warehouseId:c.warehouse.id,quantity:1.5,reasonCode:'spoilage',note:'ترش شد',requestId:'mw-1',date:DATE});
 assert.equal(m.waste.total,450);
 const m2=await api.recordRestaurantManualWaste({goodsId:c.milk.id,warehouseId:c.warehouse.id,quantity:1.5,reasonCode:'spoilage',note:'ترش شد',requestId:'mw-1',date:DATE});
 assert.equal(m2.replay,true);
 const rep=api.restaurantReport({from:'2026-12-15',to:'2026-12-15'});assert.ok(rep.waste.some(x=>x.id===m.waste.id));
 assertLedgerBalanced();
});

test('waste rollback: a failed vault commit leaves stock, ledger and waste list untouched',async()=>{
 const c=cafe();
 const entries=ledger().length,milk0=api.stockBalance(c.milk.id,c.warehouse.id),wasteCount=api.restaurantSnapshot().waste.length;
 const original=global.window.HesabyarVault.flush;let calls=0;global.window.HesabyarVault.flush=async()=>{calls++;if(calls===1)throw Error('flush boom')};
 try{await assert.rejects(api.recordRestaurantManualWaste({goodsId:c.milk.id,warehouseId:c.warehouse.id,quantity:1,reasonCode:'spill'}),/flush boom/)}finally{global.window.HesabyarVault.flush=original}
 assert.equal(ledger().length,entries);assert.equal(api.stockBalance(c.milk.id,c.warehouse.id),milk0);assert.equal(api.restaurantSnapshot().waste.length,wasteCount);
});

test('chart conflict: a foreign account on 5104 blocks waste posting instead of silently reusing it',async()=>{
 const c=cafe();const saved=global.chartAccounts;
 global.chartAccounts=saved.filter(a=>a.code!=='5104').concat({code:'5104',name:'هزینه اجاره',type:'expense'});
 const milk0=api.stockBalance(c.milk.id,c.warehouse.id),entries=ledger().length;
 try{await assert.rejects(api.recordRestaurantManualWaste({goodsId:c.milk.id,warehouseId:c.warehouse.id,quantity:1,reasonCode:'spill'}),/حساب دیگری/)}finally{global.chartAccounts=saved}
 assert.equal(api.stockBalance(c.milk.id,c.warehouse.id),milk0);assert.equal(ledger().length,entries);
});

test('staff: waiter per order, card and cash tips to 2304 (not revenue), per-waiter report, payout and open cash shift integration',async()=>{
 const c=cafe();
 const ali=api.createEmployee({name:'علی پیشخدمت'+c.suffix});const sara=api.createEmployee({name:'سارا پیشخدمت'+c.suffix});
 const bank=api.createBankAccount({name:'کارتخوان'+c.suffix,accountCode:'1120'+n});
 const shift=api.openCashShift({cashier:'صندوقدار',openingFloat:0,cashCode:'1001'});
 assert.throws(()=>api.openRestaurantOrder({serviceType:'takeaway',warehouseId:c.warehouse.id,partyId:c.customer.id,waiterId:'ghost',lines:[{goodsId:c.cake.id,quantity:1}]}),/پیشخدمت/);
 const o1=api.openRestaurantOrder({serviceType:'takeaway',warehouseId:c.warehouse.id,partyId:c.customer.id,waiterId:ali.id,lines:[{goodsId:c.cake.id,quantity:2}]});
 const o2=api.openRestaurantOrder({serviceType:'takeaway',warehouseId:c.warehouse.id,partyId:c.customer.id,lines:[{goodsId:c.cake.id,quantity:1}]});
 api.setRestaurantOrderWaiter(o2.id,sara.id);
 for(const o of [o1,o2]){api.sendRestaurantOrderToKitchen(o.id);await readyAll(o.id)}
 const revenue0=bal('4001');
 const r1=await api.settleRestaurantOrder(o1.id,{date:DATE,payments:[{cashCode:'1001',amount:8000}],tip:{amount:1000,cashCode:'1001'}});
 assert.equal(r1.tip.method,'cash');
 await api.settleRestaurantOrder(o2.id,{date:DATE,payments:[{cashCode:bank.accountCode,amount:4000}],tip:{amount:700,cashCode:bank.accountCode}});
 assert.equal(bal('4001')-revenue0,-12000,'tips are not revenue');
 assert.equal(bal('2304',v=>v.sourceKey==='business:restaurant-tip:'+o2.id),-700,'card tip goes to tips payable');
 assert.equal(bal(bank.accountCode,v=>v.sourceKey==='business:restaurant-tip:'+o2.id),700);
 assert.equal(bal('2304',v=>v.sourceKey==='business:restaurant-tip:'+o1.id),-1000);
 assert.ok(global.chartAccounts.some(a=>a.code==='2304'&&a.type==='liability'));
 const s1=api.restaurantSnapshot().orders.find(x=>x.id===o1.id).settlement;
 assert.equal(s1.waiterId,ali.id);assert.equal(s1.tip,1000);assert.deepEqual(s1.shiftIds,[shift.id]);
 const rep=api.restaurantReport({from:'2026-12-15',to:'2026-12-15'});
 const a=rep.byWaiter.find(x=>x.waiterId===ali.id),s=rep.byWaiter.find(x=>x.waiterId===sara.id);
 assert.deepEqual([a.orderCount,a.sales,a.tips,a.tipsCash,a.tipsCard],[1,8000,1000,1000,0]);
 assert.deepEqual([s.orderCount,s.sales,s.tips,s.tipsCash,s.tipsCard],[1,4000,700,0,700]);
 // the open shift sees restaurant cash sales and the cash tip
 const report=api.currentShiftReport(shift.id);
 assert.ok(report.salesCash>=8000);assert.ok(report.otherCash>=1000);
 assert.equal(report.expectedCash,report.salesCash+report.settlementsCash-report.returnsCash+report.otherCash);
 // payout capped by the waiter's balance
 await assert.rejects(api.payoutRestaurantTips({waiterId:ali.id,amount:1001,cashCode:'1001'}),/مانده انعام/);
 const p=await api.payoutRestaurantTips({waiterId:ali.id,amount:1000,cashCode:'1001',requestId:'po-1',date:DATE});
 assert.equal(p.payout.kind,'payout');
 assert.equal((await api.payoutRestaurantTips({waiterId:ali.id,amount:1000,cashCode:'1001',requestId:'po-1'})).replay,true);
 assert.equal(api.restaurantTipBalances().find(x=>x.waiterId===ali.id).balance,0);
 const after=api.currentShiftReport(shift.id);assert.equal(after.otherCash,report.otherCash-1000);
 const closed=api.closeCashShift(shift.id,{countedCash:String(after.expectedCash)});assert.equal(closed.variance,0);
 assertLedgerBalanced();
});

test('reservations: create, conflicts on same table/time window rejected, confirm, seat opens a dine-in order, cancel and no-show',async()=>{
 const c=cafe();const t=table('میز رزرو',4),t2=table('میز رزرو دوم',2);
 const base={date:'2026-12-20',time:'20:00',durationMinutes:90,partySize:4,name:'خانواده رضایی',phone:'09121234567',tableId:t.id};
 const r1=api.createRestaurantReservation(base);
 assert.equal(r1.status,'booked');
 assert.throws(()=>api.createRestaurantReservation({...base,time:'21:00',name:'تداخل'}),/رزرو دیگری/);
 assert.throws(()=>api.createRestaurantReservation({...base,time:'19:00',name:'تداخل قبل'}),/رزرو دیگری/);
 const r2=api.createRestaurantReservation({...base,time:'21:30',name:'بعدی'});
 assert.equal(r2.time,'21:30');
 assert.throws(()=>api.createRestaurantReservation({...base,tableId:t2.id,name:'ظرفیت'}),/ظرفیت/);
 assert.throws(()=>api.createRestaurantReservation({...base,time:'25:00'}),/ساعت/);
 assert.throws(()=>api.createRestaurantReservation({...base,phone:'12'}),/شماره تماس/);
 api.setRestaurantReservationStatus(r2.id,'cancelled',{reason:'تماس گرفت'});
 const r3=api.createRestaurantReservation({...base,time:'22:00',name:'جایگزین'});
 api.setRestaurantReservationStatus(r3.id,'no_show');
 assert.throws(()=>api.setRestaurantReservationStatus(r3.id,'confirmed'),/مجاز نیست/);
 api.setRestaurantReservationStatus(r1.id,'confirmed');
 const seated=api.seatRestaurantReservation(r1.id,{warehouseId:c.warehouse.id});
 assert.equal(seated.reservation.status,'seated');assert.equal(seated.reservation.orderId,seated.order.id);
 assert.equal(seated.order.tableId,t.id);assert.equal(seated.order.customerName,'خانواده رضایی');assert.equal(seated.order.lines.length,0);
 assert.equal(api.restaurantSnapshot().tables.find(x=>x.id===t.id).status,'occupied');
 assert.ok(global.window.HesabyarBackupValidation.validateStorage(Object.fromEntries(storage)),'an empty seated order is a valid backup');
 api.addRestaurantOrderItems(seated.order.id,[{goodsId:c.cake.id,quantity:2}]);
 api.sendRestaurantOrderToKitchen(seated.order.id);await readyAll(seated.order.id);
 const r=await api.settleRestaurantOrder(seated.order.id,{date:DATE,payments:[{cashCode:'1001',amount:8000}]});
 assert.equal(r.invoice.total,8000);
 assert.ok(api.restaurantSnapshot().reservations.find(x=>x.id===r1.id).completedAt);
 assert.throws(()=>api.seatRestaurantReservation(r1.id,{warehouseId:c.warehouse.id}),/مجاز نیست/);
 // seating into an occupied table is refused and does not change the reservation
 const r4=api.createRestaurantReservation({...base,date:'2026-12-21',name:'میز اشغال'});
 const blocker=api.openRestaurantOrder({tableId:t.id,serviceType:'dine_in',warehouseId:c.warehouse.id,partyId:c.customer.id,lines:[{goodsId:c.cake.id,quantity:1}]});
 assert.throws(()=>api.seatRestaurantReservation(r4.id,{warehouseId:c.warehouse.id}),/آزاد/);
 assert.equal(api.restaurantSnapshot().reservations.find(x=>x.id===r4.id).status,'booked');
 api.cancelRestaurantOrder(blocker.id,'آزمون');
 assert.ok(global.window.HesabyarBackupValidation.validateStorage(Object.fromEntries(storage)));
 assert.doesNotThrow(()=>Guard.validateData(Object.fromEntries(storage)));
});

test('kitchen display board groups active tickets by order with elapsed time and lateness level',async()=>{
 const c=cafe();const t=table('میز KDS');
 const o=api.openRestaurantOrder({tableId:t.id,serviceType:'dine_in',warehouseId:c.warehouse.id,partyId:c.customer.id,lines:[{goodsId:c.cake.id,quantity:1,note:'گرم شود'},{goodsId:c.cake.id,quantity:2}]});
 const tickets=api.sendRestaurantOrderToKitchen(o.id);
 const created=Date.parse(tickets[0].createdAt);
 let board=api.restaurantKdsBoard(created+16*60*1000).find(g=>g.orderId===o.id);
 assert.equal(board.tickets.length,2);assert.equal(board.level,'late');assert.equal(board.elapsed,'16:00');
 await api.updateKitchenTicket(tickets[0].id,'preparing');await api.updateKitchenTicket(tickets[0].id,'ready');
 board=api.restaurantKdsBoard(created+60*1000).find(g=>g.orderId===o.id);
 assert.deepEqual(board.tickets.map(x=>x.status).sort(),['queued','ready']);assert.equal(board.level,'ok');
 const layout=api.restaurantEscPosLayout('kot',o.id);assert.ok(layout.some(r=>r.text&&r.text.includes('گرم شود')));
 const bill=api.restaurantEscPosLayout('bill',o.id);assert.ok(bill.some(r=>r.pair&&r.pair[0].includes('قابل پرداخت')));
});

test('backup validation: new restaurant keys are linked and validated',()=>{
 const V=global.window.HesabyarBackupValidation,enc=v=>JSON.stringify(v);
 assert.throws(()=>V.validateStorage({hesabyar_restaurant_reservations_v1:enc([{id:'r',date:'2026-12-01',time:'20:00',status:'booked',partySize:2,tableId:'missing'}]),hesabyar_restaurant_tables_v1:enc([])}),/میز رزرو/);
 assert.throws(()=>V.validateStorage({hesabyar_restaurant_reservations_v1:enc([{id:'r',date:'bad',time:'20:00',status:'booked',partySize:2}])}),/رزرو رستوران/);
 assert.throws(()=>V.validateStorage({hesabyar_restaurant_tips_v1:enc([{id:'t',kind:'tip',amount:1.5}])}),/مبلغ/);
 assert.throws(()=>V.validateStorage({hesabyar_restaurant_tips_v1:enc([{id:'t',kind:'bonus',amount:1}])}),/نوع ردیف انعام/);
 assert.throws(()=>V.validateStorage({hesabyar_restaurant_waste_v1:enc([{id:'w',total:-1}])}),/مبلغ/);
 assert.throws(()=>V.validateStorage({hesabyar_restaurant_printer_v1:'[]'}),/شیء/);
 assert.equal(V.validateStorage({hesabyar_restaurant_printer_v1:enc({kind:'serial'}),hesabyar_restaurant_tips_v1:enc([]),hesabyar_restaurant_waste_v1:enc([]),hesabyar_restaurant_reservations_v1:enc([])}),true);
 assert.throws(()=>Guard.validateData({hesabyar_restaurant_reservations_v1:'{}'}),/رزروهای رستوران/);
 assert.throws(()=>Guard.validateData({hesabyar_restaurant_printer_v1:'[]'}),/چاپگر/);
});

test('split tax equals single-bill tax: three equal guests of 3 × 1005 at 9% post 271 VAT in total (not 270), delta 0',async()=>{
 const c=cafe();const t=table('میز مالیات');
 const tea=api.createGood({name:'چای مالیات'+c.suffix,kind:'goods',price:1005,cost:100,taxRate:9,initialQty:10,warehouseId:c.warehouse.id});
 const order=api.openRestaurantOrder({tableId:t.id,serviceType:'dine_in',warehouseId:c.warehouse.id,partyId:c.customer.id,lines:[{goodsId:tea.id,quantity:3}]});
 api.sendRestaurantOrderToKitchen(order.id);await readyAll(order.id);
 const bill=api.restaurantBill(order.id);assert.equal(bill.tax,271);
 const split=api.createRestaurantSplit(order.id,{mode:'equal',guests:3});
 assert.equal(split.taxRoundingDelta,0);assert.equal(split.total,bill.total);
 assert.deepEqual(split.guests.map(g=>g.tax),[91,90,90]);
 const vatBefore=bal('2202');
 const invoices=[];
 for(const g of split.guests){const r=await api.settleRestaurantGuest(order.id,g.guest,{date:DATE,payments:[{cashCode:'1001',amount:g.total}]});assert.equal(r.invoice.tax,g.tax);assert.equal(r.invoice.total,g.total);invoices.push(r.invoice)}
 assert.equal(invoices.reduce((n,x)=>n+x.tax,0),bill.tax,'sum of guest invoice VAT equals single-bill VAT');
 assert.equal(invoices.reduce((n,x)=>n+x.total,0),bill.total);
 assert.equal(vatBefore-bal('2202'),bill.tax,'VAT payable credited exactly once with the single-bill amount');
 const adjusted=invoices.flatMap(x=>x.lines).filter(l=>l.taxRoundingAdjustment);
 assert.equal(adjusted.length,1);assert.equal(adjusted[0].taxRoundingAdjustment,1);
 assert.equal(api.restaurantSnapshot().orders.find(x=>x.id===order.id).status,'settled');
 // a full refund of the guest whose line carried the +1 adjustment returns exactly the VAT that was charged
 const refund=await api.refundRestaurantOrder(order.id,{guest:1,full:true,reason:'برگشت کامل مهمان اول',payments:[{cashCode:'1001',amount:invoices[0].total}],date:DATE});
 assert.equal(refund.invoice.tax,invoices[0].tax);assert.equal(refund.invoice.total,invoices[0].total);
 assertLedgerBalanced();
 assert.ok(global.window.HesabyarBackupValidation.validateStorage(Object.fromEntries(storage)));
 // the invoice core keeps the adjustment bounded to one unit on taxable lines only
 assert.throws(()=>api.postInvoice({type:'sale',partyId:c.customer.id,warehouseId:c.warehouse.id,date:DATE,paid:0,lines:[{goodsId:tea.id,quantity:1,unitPrice:1005,discount:0,taxRoundingAdjustment:2}]}),/تعدیل گرد کردن/);
 assert.throws(()=>api.postInvoice({type:'sale',partyId:c.customer.id,warehouseId:c.warehouse.id,date:DATE,paid:0,lines:[{goodsId:c.cake.id,quantity:1,unitPrice:4000,discount:0,taxRoundingAdjustment:1}]}),/تعدیل گرد کردن/);
});

test('refund of add-ons on an item without a recipe: extra ingredients go back to stock at their original cost, or to waste when restock is off',async()=>{
 const c=cafe();
 api.linkRestaurantMenuItem({goodsId:c.cake.id,category:'شیرینی',modifiers:[{id:'cream',name:'خامه',price:2000,ingredients:[{goodsId:c.milk.id,quantity:0.05}]}]});
 const order=api.openRestaurantOrder({serviceType:'takeaway',warehouseId:c.warehouse.id,partyId:c.customer.id,lines:[{goodsId:c.cake.id,quantity:3,modifierIds:['cream']}]});
 api.sendRestaurantOrderToKitchen(order.id);await readyAll(order.id);
 const milkStart=api.stockBalance(c.milk.id,c.warehouse.id),cakeStart=api.stockBalance(c.cake.id,c.warehouse.id);
 const sale=await api.settleRestaurantOrder(order.id,{date:DATE,payments:[{cashCode:'1001',amount:18000}]});
 assert.equal(sale.invoice.total,18000);
 assert.equal(round3(milkStart-api.stockBalance(c.milk.id,c.warehouse.id)),0.15,'3 × 0.05 L cream consumed directly');
 const cogsDirect=bal('5102',v=>v.sourceKey==='business:restaurant-recipe:'+order.id);assert.equal(cogsDirect,45);
 // restock: one cake back to stock (core sale return) and its 0.05 L cream back to the milk stock at 300/L
 const milk0=api.stockBalance(c.milk.id,c.warehouse.id);
 const r1=await api.refundRestaurantOrder(order.id,{lines:[{invoiceLineIndex:0,quantity:1}],reason:'سفارش اشتباه',restock:true,cashCode:'1001',date:DATE});
 assert.equal(r1.refund.total,6000);
 assert.equal(round3(api.stockBalance(c.milk.id,c.warehouse.id)-milk0),0.05);
 assert.equal(api.stockBalance(c.cake.id,c.warehouse.id),cakeStart-2);
 const v1=v=>v.sourceKey==='business:restaurant-refund:'+r1.refund.id;
 assert.equal(bal('5102',v1),-15,'direct add-on cost reversed');assert.equal(bal('1301',v1),15);
 // no restock: the two cakes and their cream are written off to 5104; cream is not put back in stock
 const milk1=api.stockBalance(c.milk.id,c.warehouse.id);
 const r2=await api.refundRestaurantOrder(order.id,{full:true,reason:'افتاد زمین',restock:false,cashCode:'1001',date:DATE});
 assert.equal(r2.refund.total,12000);
 assert.equal(api.stockBalance(c.milk.id,c.warehouse.id),milk1);
 const v2=v=>v.sourceKey==='business:restaurant-refund:'+r2.refund.id;
 assert.equal(bal('5104',v2),2*1500+30);assert.equal(bal('5102',v2),-30);
 const waste=api.restaurantSnapshot().waste.find(w=>w.id==='wr-'+r2.refund.id);
 assert.ok(waste.items.some(i=>i.goodsId===c.milk.id&&i.modifier&&round3(i.quantity)===0.1&&i.value===30));
 assert.equal(waste.total,3030);
 assert.equal(cogsDirect+bal('5102',v1)+bal('5102',v2),0,'all direct add-on cost is reversed once the whole sale is refunded');
 assertLedgerBalanced();
 assert.ok(global.window.HesabyarBackupValidation.validateStorage(Object.fromEntries(storage)));
});

test('background cross-tab refresh: restaurant memory reads the newer snapshot while the screen is closed, never runs over unsaved or in-flight work, and refuses stale-base writes',async()=>{
 const vault=global.window.HesabyarVault;
 const t=table('میز تب اول');
 const TABLES='hesabyar_restaurant_tables_v1';
 const localTablesBefore=storage.get(TABLES);
 // the other tab's newer persisted snapshot: same data plus one table (read-only peek; this tab's storage is untouched)
 const newer=()=>{const out={};for(const k of ['hesabyar_restaurant_tables_v1','hesabyar_restaurant_orders_v1','hesabyar_restaurant_kitchen_tickets_v1','hesabyar_restaurant_audit_v1','hesabyar_restaurant_menu_v1','hesabyar_restaurant_reservations_v1','hesabyar_restaurant_waste_v1','hesabyar_restaurant_tips_v1'])out[k]=storage.has(k)?storage.get(k):null;const rows=JSON.parse(out[TABLES]);rows.push({id:'other-tab-table',name:'میز تب دوم',area:'سالن',seats:2,status:'available',active:true,createdAt:new Date().toISOString()});out[TABLES]=JSON.stringify(rows);return out};
 let calls=0,latest=null;vault.readLatestKeys=async keys=>{calls++;assert.ok(keys.includes(TABLES));return latest};
 try{
  // nothing newer persisted: no change
  assert.deepEqual(await api.refreshRestaurantInBackground(),{refreshed:false,reason:'current'});
  latest=newer();
  // unsaved local changes: nothing is read and nothing is overwritten
  Object.defineProperty(vault,'dirty',{value:true,configurable:true});
  assert.deepEqual(await api.refreshRestaurantInBackground(),{refreshed:false,reason:'busy'});
  assert.equal(calls,1);
  Object.defineProperty(vault,'dirty',{value:false,configurable:true});
  // an in-flight durable restaurant write blocks the refresh as well
  let release,gated=false;const gate=new Promise(r=>{release=r});const flush=vault.flush,MENU='hesabyar_restaurant_menu_v1';
  const c=cafe();const menuBefore=JSON.parse(storage.get(MENU)||'[]').length;
  vault.flush=()=>{if(JSON.parse(storage.get(MENU)||'[]').length>menuBefore){gated=true;return gate}return Promise.resolve()};
  const durable=api.createRestaurantMenuItem({name:'منوی در جریان'+c.suffix,price:1000,taxRate:0});
  for(let i=0;i<50&&!gated;i++)await new Promise(r=>setImmediate(r));
  assert.equal(gated,true);
  const blocked=await api.refreshRestaurantInBackground();
  vault.flush=flush;release();await durable;
  assert.equal(blocked.refreshed,false);assert.equal(calls,1);
  // clean tab: the newer table reaches restaurant memory without opening the screen; local storage is not touched
  latest=newer();const localTables=storage.get(TABLES);
  assert.deepEqual(await api.refreshRestaurantInBackground(),{refreshed:true,ahead:true});
  const snap=api.restaurantSnapshot();
  assert.ok(snap.tables.some(x=>x.id==='other-tab-table'),'table saved in the other tab is visible');
  assert.ok(snap.tables.some(x=>x.id===t.id),'this tab\'s own saved table is kept');
  assert.equal(storage.get(TABLES),localTables,'read-only: local data and the compare-and-set base are unchanged');
  assert.notEqual(localTablesBefore,null);
  // writes on the stale base are refused with a clear message and change nothing
  assert.throws(()=>api.createDiningTable({name:'میز روی مبنای کهنه',area:'سالن',seats:2}),/تب یا دستگاه دیگری/);
  await assert.rejects(api.settleRestaurantOrder('x',{}),/تب یا دستگاه دیگری/);
  assert.equal(storage.get(TABLES),localTables);
  // after a full refresh (simulated: storage now holds the newer snapshot) writes build on the newer data
  storage.set(TABLES,latest[TABLES]);api.reloadRestaurantState();
  const order=api.openRestaurantOrder({tableId:'other-tab-table',serviceType:'dine_in',warehouseId:c.warehouse.id,partyId:c.customer.id,lines:[{goodsId:c.cake.id,quantity:1}]});
  assert.equal(order.tableName,'میز تب دوم');
  assert.ok(JSON.parse(storage.get(TABLES)).some(x=>x.id==='other-tab-table'&&x.status==='occupied'));
 }finally{delete vault.readLatestKeys;delete vault.dirty}
});
