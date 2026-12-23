'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const R=require('../restaurant-core.js');

let seq=0;const nid=()=>'id-'+(++seq);
const good=(id,price,taxRate=0)=>({id,name:'کالا '+id,price,taxRate,kind:'goods'});
const order=(lines,extra={})=>({id:'o1',number:'R-000001',serviceType:'dine_in',tableName:'میز ۱',status:'open',lines,...extra});
const line=(goodsId,quantity,unitPrice,taxRate=0,extra={})=>({lineId:nid(),goodsId,name:'قلم '+goodsId,quantity,unitPrice,taxRate,discount:0,state:'active',round:1,...extra});

test('bill totals mirror the invoice core: base, per-line VAT, integer totals',()=>{
 const bill=R.computeBill(order([line('a',2,1200,0),line('b',1,500,9)]));
 assert.equal(bill.subtotal,2900);assert.equal(bill.tax,45);assert.equal(bill.total,2945);
 assert.equal(bill.discount,0);assert.equal(bill.serviceCharge,0);
});

test('order discount (amount) is allocated across lines exactly and VAT is taken after discount',()=>{
 const bill=R.computeBill(order([line('a',1,1000,10),line('b',1,2000,0),line('c',1,3000,0)],{discount:{type:'amount',value:1001}}));
 const allocated=bill.lines.reduce((n,x)=>n+x.orderDiscount,0);
 assert.equal(allocated,1001);
 assert.deepEqual(bill.lines.map(x=>x.orderDiscount),[167,334,500]);
 assert.equal(bill.lines[0].net,833);assert.equal(bill.lines[0].tax,83);
 assert.equal(bill.total,6000-1001+83);
 assert.ok(bill.lines.every(x=>Number.isSafeInteger(x.net)&&x.net>=0));
});

test('percent discount and service charge round with HesabyarMoney (half up) and stay integer',()=>{
 const bill=R.computeBill(order([line('a',3,333,0)],{discount:{type:'percent',value:12.5},serviceChargePercent:10}));
 assert.equal(bill.subtotal,999);
 assert.equal(bill.discount,125); // 999*12.5% = 124.875 → 125
 assert.equal(bill.afterDiscount,874);
 assert.equal(bill.serviceCharge,87); // 87.4 → 87
 assert.equal(bill.total,961);
 const half=R.computeBill(order([line('a',1,5,0)],{serviceChargePercent:10}));
 assert.equal(half.serviceCharge,1); // 0.5 → 1 (half up)
});

test('service charge VAT rate and delivery fee are added; delivery fee is only allowed for delivery orders',()=>{
 const bill=R.computeBill(order([line('a',1,10000,9)],{serviceType:'delivery',deliveryFee:15000,serviceChargePercent:5}),{serviceTaxRate:9,deliveryTaxRate:0});
 assert.equal(bill.serviceCharge,500);assert.equal(bill.serviceTax,45);assert.equal(bill.deliveryFee,15000);
 assert.equal(bill.tax,900+45);assert.equal(bill.total,10000+500+15000+945);
 assert.throws(()=>R.computeBill(order([line('a',1,100)],{deliveryFee:10})),/فقط برای سفارش ارسالی/);
});

test('invalid adjustments are rejected: discount above subtotal, bad percent, fractional money',()=>{
 assert.throws(()=>R.computeBill(order([line('a',1,100)],{discount:{type:'amount',value:101}})),/بیشتر است/);
 assert.throws(()=>R.computeBill(order([line('a',1,100)],{discount:{type:'percent',value:101}})),/درصد/);
 assert.throws(()=>R.computeBill(order([line('a',1,100)],{serviceChargePercent:'5.555'})),/درصد/);
 assert.throws(()=>R.computeBill(order([line('a',1,100)],{discount:{type:'amount',value:10.5}})),/صحیح/);
 assert.throws(()=>R.computeBill(order([line('a',1,100)],{discount:{type:'weird',value:1}})),/نوع تخفیف/);
});

test('void and comp lines are excluded from the bill; comp goes to the invoice at zero price, void not at all',()=>{
 const o=order([line('a',2,1000),line('b',1,700,0,{state:'void',voidReason:'اشتباه ثبت'}),line('c',1,300,0,{state:'comp',voidReason:'مهمان مدیر'})],{serviceChargePercent:10});
 const bill=R.computeBill(o);
 assert.equal(bill.subtotal,2000);assert.equal(bill.serviceCharge,200);assert.equal(bill.total,2200);
 assert.equal(bill.voidCount,1);assert.equal(bill.voidValue,700);assert.equal(bill.compCount,1);assert.equal(bill.compValue,300);
 const lines=R.invoiceLinesFromBill(bill,{serviceGoodsId:'svc'});
 assert.deepEqual(lines,[{goodsId:'a',quantity:2,unitPrice:1000,discount:0},{goodsId:'c',quantity:1,unitPrice:0,discount:0},{goodsId:'svc',quantity:1,unitPrice:200,discount:0}]);
 const allVoid=R.computeBill(order([line('a',1,100,0,{state:'void'})]));
 assert.throws(()=>R.invoiceLinesFromBill(allVoid,{}),/لغو کن/);
 assert.throws(()=>R.invoiceLinesFromBill(bill,{}),/حق سرویس/);
});

test('voiding requires a reason, cannot repeat, and rejects closed orders',()=>{
 const o=order([line('a',1,100)]);
 assert.throws(()=>R.voidLine(o,0,'void','',''),/دلیل/);
 assert.throws(()=>R.voidLine(o,0,'void','ab',''),/دلیل/);
 const v=R.voidLine(o,0,'comp','مهمان ویژه','2026-12-15T10:00:00Z');
 assert.equal(v.lines[0].state,'comp');assert.equal(v.lines[0].voidReason,'مهمان ویژه');
 assert.throws(()=>R.voidLine(v,0,'void','دوباره ابطال',''),/قبلاً/);
 assert.throws(()=>R.voidLine({...o,status:'settled'},0,'void','دلیل کافی',''),/قابل تغییر نیست/);
 assert.throws(()=>R.voidLine(o,5,'void','دلیل کافی',''),/پیدا نشد/);
});

test('split payments merge same accounts, drop zeros, never exceed the total, and leave the rest as due',()=>{
 const r=R.normalizePayments([{cashCode:'1001',amount:'1000'},{cashCode:'1101-bank',amount:500},{cashCode:'1001',amount:200},{cashCode:'1002',amount:0}],2000,c=>c!=='bad');
 assert.deepEqual(r.payments,[{cashCode:'1001',amount:1200},{cashCode:'1101-bank',amount:500}]);
 assert.equal(r.paid,1700);assert.equal(r.due,300);
 assert.throws(()=>R.normalizePayments([{cashCode:'1001',amount:2001}],2000),/بیشتر/);
 assert.throws(()=>R.normalizePayments([{cashCode:'bad',amount:1}],10,c=>c!=='bad'),/فعال نیست/);
 assert.throws(()=>R.normalizePayments([{cashCode:'1001',amount:1.5}],10),/صحیح/);
 assert.throws(()=>R.normalizePayments([{cashCode:'',amount:5}],10),/حساب/);
 assert.deepEqual(R.normalizePayments([],10),{payments:[],paid:0,due:10});
});

test('recipe consumption plan aggregates lines per menu item, scales by output quantity and skips voided lines',()=>{
 const menu=[{goodsId:'latte',recipeId:'r1',active:true},{goodsId:'water',recipeId:null}];
 const recipes=[{id:'r1',outputGoodId:'latte',outputQuantity:2,inputs:[{goodsId:'milk',name:'شیر',quantity:0.5},{goodsId:'bean',name:'قهوه',quantity:0.036}]}];
 const plan=R.planRecipeConsumption([line('latte',1,100),line('latte',2,100),line('water',1,10),line('latte',5,100,0,{state:'void'}),line('latte',1,0,0,{state:'comp'})],menu,recipes);
 assert.equal(plan.length,1);assert.equal(plan[0].quantity,4);
 assert.deepEqual(plan[0].inputs,[{goodsId:'milk',name:'شیر',quantity:1},{goodsId:'bean',name:'قهوه',quantity:0.072}]);
 assert.throws(()=>R.planRecipeConsumption([line('latte',1,1)],[{goodsId:'latte',recipeId:'gone'}],recipes),/پیدا نشد/);
 assert.throws(()=>R.planRecipeConsumption([line('x',1,1)],[{goodsId:'x',recipeId:'r1'}],recipes),/کالای دیگری/);
});

test('stock shortages cover recipe ingredients and directly stocked items, not voided or service lines',()=>{
 const plan=[{goodsId:'latte',name:'لاته',quantity:2,inputs:[{goodsId:'milk',name:'شیر',quantity:0.6}]}];
 const balance={milk:0.5,cake:3};
 const s=R.stockShortages([line('latte',2,100),line('cake',4,100),line('cake',9,100,0,{state:'void'})],plan,g=>balance[g]||0);
 assert.deepEqual(s.map(x=>[x.goodsId,x.required,x.available,x.missing]),[['milk',0.6,0.5,0.1],['cake',4,3,1]]);
 assert.match(R.shortageMessage(s),/موجودی کافی نیست: شیر/);
 assert.deepEqual(R.stockShortages([line('cake',3,1)],[],g=>balance[g]),[]);
});

test('rounds add new lines; kitchen tickets are created only for unsent lines and order status follows tickets',()=>{
 let o=order([line('a',1,100),line('b',1,100)]);let tickets=[];
 const goods={c:good('c',300),a:good('a',100)};
 const first=R.ticketsForUnsent(o,tickets,nid,'t1');tickets=tickets.concat(first);
 assert.equal(first.length,2);assert.equal(R.deriveOrderStatus(o,tickets),'sent_to_kitchen');
 assert.throws(()=>R.ticketsForUnsent(o,tickets,nid,'t2'),/ارسال‌نشده/);
 tickets=tickets.map(t=>({...t,status:'ready'}));
 assert.equal(R.deriveOrderStatus(o,tickets),'ready');
 o=R.addRound({...o,status:'ready'},[{goodsId:'c',quantity:2,note:'بدون یخ',modifiers:'شات اضافه، شیر بادام'}],id=>goods[id],nid);
 assert.equal(o.lines.length,3);assert.equal(o.lines[2].round,2);assert.deepEqual(o.lines[2].modifiers,['شات اضافه','شیر بادام']);
 assert.equal(R.deriveOrderStatus(o,tickets),'preparing');
 assert.deepEqual(R.unsentLineIndexes(o,tickets),[2]);
 const second=R.ticketsForUnsent(o,tickets,nid,'t3');
 assert.equal(second.length,1);assert.equal(second[0].lineIndex,2);assert.equal(second[0].round,2);assert.equal(second[0].note,'بدون یخ');assert.deepEqual(second[0].modifiers,['شات اضافه','شیر بادام']);
 tickets=tickets.concat(second);
 assert.equal(R.deriveOrderStatus(o,tickets),'preparing');
 const voided=R.voidLine(o,2,'void','مشتری منصرف شد','t4');
 assert.equal(R.deriveOrderStatus(voided,tickets.map(t=>t.lineIndex===2?{...t,status:'cancelled'}:t)),'ready');
 assert.equal(R.deriveOrderStatus(o,tickets.map(t=>t.lineIndex===0?{...t,status:'cancelled'}:t)),'exception');
 assert.throws(()=>R.addRound({...o,status:'settled'},[{goodsId:'c',quantity:1}],id=>goods[id],nid),/قابل تغییر نیست/);
 assert.throws(()=>R.addRound(o,[],id=>goods[id],nid),/حداقل یک قلم/);
});

test('table transfer needs a free different table; merge re-points tickets and closes the source order',()=>{
 const o=order([line('a',1,100)],{tableId:'t1',partyId:'p',warehouseId:'w'});
 assert.throws(()=>R.transferCheck(o,{id:'t2',status:'occupied'}),/آزاد نیست/);
 assert.throws(()=>R.transferCheck(o,{id:'t1',status:'available'}),/یکی است/);
 assert.throws(()=>R.transferCheck({...o,serviceType:'takeaway'},{id:'t2',status:'available'}),/داخل سالن/);
 assert.equal(R.transferCheck(o,{id:'t2',status:'available'}),true);
 const target=order([line('a',1,100),line('b',1,200)],{id:'o2',number:'R-000002',tableId:'t2',tableName:'میز ۲',partyId:'p',warehouseId:'w',status:'ready'});
 const source={...o,status:'ready'};
 const tickets=[{id:'k1',orderId:'o2',lineIndex:0,status:'ready'},{id:'k2',orderId:'o2',lineIndex:1,status:'ready'},{id:'k3',orderId:'o1',lineIndex:0,status:'ready'}];
 const r=R.mergeOrders(target,source,tickets,'now');
 assert.equal(r.target.lines.length,3);assert.equal(r.target.lines[2].mergedFrom,'R-000001');
 assert.equal(r.source.status,'merged');assert.equal(r.source.mergedInto,'o2');
 assert.deepEqual(r.tickets.find(t=>t.id==='k3'),{id:'k3',orderId:'o2',orderNumber:'R-000002',lineIndex:2,status:'ready',tableName:'میز ۲',updatedAt:'now'});
 assert.equal(r.target.status,'ready');
 assert.equal(R.computeBill(r.target).subtotal,400);
 assert.throws(()=>R.mergeOrders(target,{...source,partyId:'other'},tickets,'n'),/طرف‌حساب/);
 assert.throws(()=>R.mergeOrders(target,target,tickets,'n'),/خودش/);
 assert.throws(()=>R.mergeOrders(target,{...source,serviceType:'takeaway'},tickets,'n'),/داخل سالن/);
});

test('delivery details require a valid phone and address; courier is optional',()=>{
 assert.deepEqual(R.normalizeDelivery({phone:'۰۹۱۲ ۱۲۳ ۴۵۶۷',address:'تهران، خیابان آزادی، پلاک ۱۰',courier:'رضا'}),{phone:'09121234567',address:'تهران، خیابان آزادی، پلاک ۱۰',courier:'رضا'});
 assert.throws(()=>R.normalizeDelivery({phone:'12',address:'تهران، خیابان آزادی'}),/شماره تماس/);
 assert.throws(()=>R.normalizeDelivery({phone:'09121234567',address:'کم'}),/نشانی/);
});

test('daily report aggregates settled orders by item, service, hour, voids, discounts, service charge and margin',()=>{
 const mk=(n,svc,date,at,s)=>({id:n,number:n,serviceType:svc,status:'settled',settlement:{businessDate:date,settledAt:at,...s}});
 const orders=[
  mk('R1','dine_in','2026-12-15','2026-12-15T09:10:00Z',{gross:3000,discount:300,serviceCharge:270,deliveryFee:0,tax:0,total:2970,paid:2970,due:0,foodCost:900,voidCount:1,voidValue:500,compCount:1,compValue:200,lines:[{goodsId:'a',name:'لاته',quantity:2,state:'active',net:2700},{goodsId:'b',name:'کیک',quantity:1,state:'void',value:500,reason:'اشتباه'},{goodsId:'c',name:'آب',quantity:1,state:'comp',net:0,value:200,reason:'مهمان'}]}),
  mk('R2','delivery','2026-12-15','2026-12-15T13:40:00Z',{gross:1000,discount:0,serviceCharge:0,deliveryFee:500,tax:90,total:1590,paid:1000,due:590,foodCost:300,lines:[{goodsId:'a',name:'لاته',quantity:1,state:'active',net:1000}]}),
  mk('R3','dine_in','2026-12-16','2026-12-16T09:00:00Z',{gross:999,discount:0,serviceCharge:0,deliveryFee:0,tax:0,total:999,paid:999,due:0,foodCost:100,lines:[]}),
  {id:'R4',number:'R4',serviceType:'dine_in',status:'ready',lines:[]}
 ];
 const rep=R.buildReport(orders,{from:'2026-12-15',to:'2026-12-15',hourOf:iso=>new Date(iso).getUTCHours()});
 assert.equal(rep.orderCount,2);assert.equal(rep.total,4560);assert.equal(rep.tax,90);assert.equal(rep.netSales,4470);
 assert.equal(rep.discount,300);assert.equal(rep.serviceCharge,270);assert.equal(rep.deliveryFee,500);assert.equal(rep.due,590);
 assert.equal(rep.foodCost,1200);assert.equal(rep.grossMargin,3270);assert.equal(rep.marginPercent,73.15);
 assert.deepEqual(rep.byItem.map(x=>[x.name,x.quantity,x.net,x.compQuantity]),[['لاته',3,3700,0],['آب',0,0,1]]);
 assert.deepEqual(rep.byService.map(x=>[x.serviceType,x.count,x.total]),[['dine_in',1,2970],['delivery',1,1590]]);
 assert.deepEqual(rep.byHour.map(x=>[x.hour,x.count,x.total]),[[9,1,2970],[13,1,1590]]);
 assert.equal(rep.voidCount,1);assert.equal(rep.voids[0].reason,'اشتباه');assert.equal(rep.comps[0].name,'آب');
 assert.throws(()=>R.buildReport(orders,{from:'2026-12-16',to:'2026-12-15'}),/بازه/);
 assert.equal(R.buildReport(orders,{}).orderCount,3);
});

test('printable bill and KOT are RTL Persian documents with escaped content and carry notes/modifiers',()=>{
 const o=order([line('a',2,1000,0,{name:'لاته <b>',note:'کم‌شکر',modifiers:['شیر بادام']}),line('b',1,500,0,{state:'void',voidReason:'x'})],{discount:{type:'percent',value:10},serviceChargePercent:5,notes:'حساسیت به گردو'});
 const bill=R.computeBill(o);
 const html=R.billHtml(o,bill,{businessName:'کافه آزمون',invoiceNumber:'REST-R-000001',payments:[{label:'صندوق',amount:1000}],due:155});
 assert.match(html,/<html lang="fa" dir="rtl">/);assert.match(html,/window|@media print/);
 assert.ok(html.includes('لاته &lt;b&gt;'));assert.ok(!html.includes('<b>'));
 assert.ok(html.includes('کم‌شکر')&&html.includes('شیر بادام'));
 assert.ok(html.includes('حق سرویس (5٪)')&&html.includes('تخفیف سفارش (10٪)'));
 assert.ok(html.includes('مانده (نسیه)')&&html.includes('REST-R-000001'));
 const tickets=[{orderId:'o1',itemName:'لاته',quantity:2,note:'کم‌شکر',modifiers:['شیر بادام'],round:2,status:'queued'}];
 const kot=R.kotHtml(o,tickets,{});
 assert.match(kot,/KOT/);assert.ok(kot.includes('دور 2')&&kot.includes('میز میز ۱')&&kot.includes('حساسیت به گردو')&&kot.includes('شیر بادام'));
 assert.throws(()=>R.kotHtml(o,[],{}),/تیکتی/);
});
