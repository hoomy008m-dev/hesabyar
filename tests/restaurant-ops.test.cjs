'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const R=require('../restaurant-core.js');
const O=require('../restaurant-ops.js');

const line=(goodsId,quantity,unitPrice,taxRate=0,extra={})=>({lineId:goodsId+quantity,goodsId,name:'قلم '+goodsId,quantity,unitPrice,taxRate,discount:0,state:'active',round:1,...extra});
const order=(lines,extra={})=>({id:'o1',number:'R-000001',serviceType:'dine_in',status:'ready',lines,...extra});
const calc=l=>Math.round(l.quantity*l.unitPrice)-l.discount;

test('invoiceLineForNet reproduces any target net with the invoice core formula and a non-negative discount',()=>{
 for(const [qm,price,target] of [[334,10000,3101],[333,10000,3340],[1000,999,1000],[1,7,1],[2500,1200,2999]]){
  const l=O.invoiceLineForNet('g',qm,price,target);
  assert.equal(calc(l),target);assert.ok(l.discount>=0);assert.ok(Number.isSafeInteger(l.unitPrice));
 }
});

test('equal split allocates quantities, nets and service charge exactly with deterministic remainders',()=>{
 const o=order([line('a',1,10000),line('b',2,1500)],{discount:{type:'amount',value:100},serviceChargePercent:12.5});
 const bill=R.computeBill(o);
 const s=O.splitBill(o,bill,{mode:'equal',guests:3});
 assert.equal(s.guests.reduce((n,g)=>n+g.net,0),bill.afterDiscount);
 assert.equal(s.guests.reduce((n,g)=>n+g.serviceCharge,0),bill.serviceCharge);
 assert.equal(s.total,bill.total);assert.equal(s.taxRoundingDelta,0);
 for(const index of [0,1]){const q=s.guests.reduce((n,g)=>n+Math.round(g.lines.find(l=>l.lineIndex===index).quantity*1000),0);assert.equal(q,Math.round(o.lines[index].quantity*1000))}
 for(const g of s.guests)for(const l of g.lines)assert.equal(calc(l.invoiceLine),l.net);
 assert.deepEqual(O.splitBill(o,bill,{mode:'equal',guests:3}),s,'same input gives the same split');
 assert.throws(()=>O.splitBill(o,bill,{mode:'equal',guests:1}),/بین ۲ تا ۳۰/);
 assert.throws(()=>O.splitBill(o,bill,{mode:'x',guests:2}),/روش تقسیم/);
});

test('item split validates coverage, rejects empty guests, keeps comps at zero and voids out of the split',()=>{
 const o=order([line('a',2,1000,10),line('b',1,500,0,{state:'comp'}),line('c',1,800,0,{state:'void'})]);
 const bill=R.computeBill(o);
 assert.throws(()=>O.splitBill(o,bill,{mode:'items',guests:2,assignments:[{lineIndex:0,guest:1,quantity:2}]}),/برابر نیست/);
 assert.throws(()=>O.splitBill(o,bill,{mode:'items',guests:2,assignments:[{lineIndex:2,guest:1,quantity:1}]}),/ابطال/);
 assert.throws(()=>O.splitBill(o,bill,{mode:'items',guests:2,assignments:[{lineIndex:0,guest:3,quantity:2}]}),/شماره مهمان/);
 const s=O.splitBill(o,bill,{mode:'items',guests:2,assignments:[{lineIndex:0,guest:1,quantity:1.5},{lineIndex:0,guest:2,quantity:0.5},{lineIndex:1,guest:2,quantity:1}]});
 assert.equal(s.guests[0].net,1500);assert.equal(s.guests[1].net,500);
 assert.equal(s.guests[0].tax,150);assert.equal(s.guests[1].tax,50);
 const comp=s.guests[1].lines.find(l=>l.state==='comp');assert.equal(comp.invoiceLine.unitPrice,0);
 const lines=O.guestInvoiceLines({...s.guests[0],serviceCharge:10},{serviceGoodsId:'svc'});assert.equal(lines.at(-1).goodsId,'svc');
 assert.throws(()=>O.guestInvoiceLines({...s.guests[0],deliveryFee:10},{}),/ارسال/);
});

test('refund plan is cumulative: partial refunds never exceed the original net and a full refund equals it exactly',()=>{
 const inv={type:'sale',lines:[{goodsId:'a',name:'لاته',quantity:3,unitPrice:5000,discount:1000,net:14000,tax:0,taxRate:0},{goodsId:'svc',kind:'service',quantity:1,unitPrice:1400,discount:0,net:1400,tax:0}]};
 const p1=O.refundPlan(inv,[{invoiceLineIndex:0,quantity:1}]);
 assert.equal(p1.net,4667);assert.equal(calc(p1.lines[0]),4667);
 const done={0:1000};
 const p2=O.refundPlan(inv,[{invoiceLineIndex:0,quantity:1}],done);assert.equal(p2.net,9333-4667);
 const p3=O.refundPlan(inv,[{invoiceLineIndex:0,quantity:1}],{0:2000});assert.equal(p3.net,14000-9333);
 assert.equal(p1.net+p2.net+p3.net,14000);
 assert.throws(()=>O.refundPlan(inv,[{invoiceLineIndex:0,quantity:1}],{0:3000}),/باقیمانده/);
 assert.throws(()=>O.refundPlan(inv,[{invoiceLineIndex:0,quantity:0}]),/مثبت/);
 assert.throws(()=>O.refundPlan(inv,[{invoiceLineIndex:0,quantity:NaN}]),/مثبت/);
 assert.throws(()=>O.refundPlan(inv,[{invoiceLineIndex:0,quantity:-1}]),/مثبت/);
 assert.throws(()=>O.refundPlan(inv,[{invoiceLineIndex:0,quantity:1}],{0:-1000}),/قبلی.*معتبر/);
 assert.throws(()=>O.refundPlan(inv,[{invoiceLineIndex:0,quantity:1}],{0:1000.5}),/قبلی.*معتبر/);
 assert.throws(()=>O.refundPlan(inv,[{invoiceLineIndex:0,quantity:1}],{0:4000}),/قبلی.*معتبر/);
 assert.throws(()=>O.refundPlan(inv,[]),/حداقل یک قلم/);
 assert.throws(()=>O.refundPlan({type:'purchase',lines:[]},[{invoiceLineIndex:0,quantity:1}]),/فروش اصلی/);
 const svc=O.refundPlan(inv,[{invoiceLineIndex:1,quantity:1}]);assert.equal(svc.details[0].kind,'service');assert.equal(svc.total,1400);
 assert.deepEqual(O.refundedMilli([{sourceInvoiceId:'i',lines:[{invoiceLineIndex:0,quantityMilli:1000}]},{sourceInvoiceId:'x',lines:[{invoiceLineIndex:0,quantityMilli:5}]}],'i'),{0:1000});
});

test('waste items: recipe lines waste ingredients (with modifiers), plain lines waste the good itself',()=>{
 const menu=[{goodsId:'latte',recipeId:'r1'}],recipes=[{id:'r1',outputGoodId:'latte',outputQuantity:1,inputs:[{goodsId:'milk',name:'شیر',quantity:0.2}]}];
 const l=line('latte',2,5000,0,{modifierItems:[{name:'شات',price:1000,ingredients:[{goodsId:'bean',quantity:0.01}]}]});
 const comp=R.lineComposition(l,menu,recipes);assert.equal(comp.hasRecipe,true);
 assert.deepEqual(O.wasteItemsForLine(l,comp).map(x=>[x.goodsId,x.quantity]),[['milk',0.4],['bean',0.02]]);
 const cake=line('cake',1,4000);assert.deepEqual(O.wasteItemsForLine(cake,R.lineComposition(cake,menu,recipes)).map(x=>[x.goodsId,x.quantity]),[['cake',1]]);
 assert.throws(()=>O.normalizeManualWaste({goodsId:'g',warehouseId:'w',quantity:0}),/تعداد|مقدار/);
 assert.equal(O.normalizeManualWaste({goodsId:'g',warehouseId:'w',quantity:'1.5',reasonCode:'spill'}).quantity,1.5);
});

test('menu modifiers: validated names/prices/ingredients, priced on the line, consumed in the recipe plan',()=>{
 assert.throws(()=>O.normalizeMenuModifiers([{name:'a',price:1},{name:'a',price:2}]),/تکراری/);
 assert.throws(()=>O.normalizeMenuModifiers([{name:'a',price:-1}]),/صحیح/);
 assert.throws(()=>O.normalizeMenuModifiers([{name:'a',price:1,ingredients:[{goodsId:'x',quantity:1}]}],()=>false),/انبارپذیر/);
 const mods=O.normalizeMenuModifiers([{name:'شات',price:1500,ingredients:[{goodsId:'bean',quantity:0.009}]},{name:'بدون شکر',price:0}]);
 assert.equal(mods[1].id,'بدون شکر','modifier ids default to their (unique) names so they stay stable when reordered');
 const row={goodsId:'latte',modifiers:mods,available:true};
 const sel=O.resolveModifierSelection(row,[mods[0].id]);assert.equal(sel[0].price,1500);
 assert.throws(()=>O.resolveModifierSelection(row,['nope']),/تعریف نشده/);
 assert.throws(()=>O.assertOrderable({available:false},'لاته'),/ناموجود/);
 const made=R.makeLine({quantity:2,modifierItems:sel,modifiers:'داغ'},{id:'latte',name:'لاته',price:5000},1,()=>'l1');
 assert.equal(made.unitPrice,6500);assert.deepEqual(made.modifiers,['داغ','شات']);
 const plan=R.planRecipeConsumption([made],[{goodsId:'latte',recipeId:'r1'}],[{id:'r1',outputGoodId:'latte',outputQuantity:1,inputs:[{goodsId:'bean',quantity:0.018}]}]);
 assert.deepEqual(plan[0].inputs.map(x=>[x.goodsId,x.quantity]),[['bean',0.054]]);
 const direct=R.planRecipeConsumption([{...made,goodsId:'cake'}],[],[]);assert.equal(direct[0].direct,true);
 assert.deepEqual(O.groupMenuByCategory([{category:'گرم',name:'a'},{name:'b'},{category:'گرم',name:'c'}]).map(g=>[g.category,g.items.length]),[['گرم',2],['منو',1]]);
});

test('tips: cash or card by account, waiter report and balances net of payouts, shift movements are signed',()=>{
 assert.equal(O.normalizeTip({amount:0,cashCode:'1001'}),null);
 assert.equal(O.normalizeTip({amount:500,cashCode:'1001'}).method,'cash');
 assert.equal(O.normalizeTip({amount:500,cashCode:'1110'},()=>true,c=>c==='1001').method,'card');
 assert.throws(()=>O.normalizeTip({amount:500,cashCode:'9'},()=>false),/فعال نیست/);
 assert.throws(()=>O.normalizeTip({amount:1.5,cashCode:'1001'}),/صحیح/);
 const orders=[{status:'settled',waiterId:'w1',settlement:{businessDate:'2026-12-15',total:1100,tax:100}},{status:'settled',waiterId:null,settlement:{businessDate:'2026-12-15',total:500,tax:0}},{status:'settled',waiterId:'w1',settlement:{businessDate:'2026-12-16',total:9,tax:0}}];
 const tips=[{kind:'tip',waiterId:'w1',amount:300,method:'cash',date:'2026-12-15',cashCode:'1001',createdAt:'t1'},{kind:'tip',waiterId:'w1',amount:200,method:'card',date:'2026-12-15',cashCode:'1110',createdAt:'t2'},{kind:'payout',waiterId:'w1',amount:100,date:'2026-12-15',cashCode:'1001',createdAt:'t3'}];
 const rep=O.waiterReport(orders,tips,{from:'2026-12-15',to:'2026-12-15'},{w1:'علی'});
 assert.deepEqual(rep[0],{waiterId:'w1',name:'علی',orderCount:1,sales:1100,netSales:1000,tips:500,tipsCash:300,tipsCard:200,tipsPaidOut:100});
 assert.equal(rep[1].name,'بدون پیشخدمت');
 assert.equal(O.tipBalance(tips,'w1'),400);
 assert.deepEqual(O.tipCashMovements(tips).map(m=>m.amount),[300,200,-100]);
});

test('reservations: normalization, window overlap on the same table and date only, state machine',()=>{
 const tables=[{id:'t1',name:'میز ۱',seats:4,active:true},{id:'t2',name:'میز ۲',seats:2,active:true}];
 const r=O.normalizeReservation({date:'2026-12-20',time:'۲۰:۰۰',partySize:'۴',name:'رضایی',phone:'۰۹۱۲ ۱۲۳ ۴۵۶۷',tableId:'t1'},tables);
 assert.equal(r.time,'20:00');assert.equal(r.phone,'09121234567');assert.equal(r.durationMinutes,90);
 assert.throws(()=>O.normalizeReservation({...r,tableId:'t2'},tables),/ظرفیت/);
 assert.throws(()=>O.normalizeReservation({...r,durationMinutes:5},tables),/مدت/);
 assert.throws(()=>O.normalizeReservation({...r,date:'1405/09/01'},tables),/تاریخ/);
 const list=[{id:'a',...r,status:'booked'},{id:'b',...r,time:'23:00',status:'cancelled'},{id:'c',...r,date:'2026-12-21',status:'booked'}];
 assert.equal(O.reservationConflicts(list,{...r,time:'21:29'}).length,1);
 assert.equal(O.reservationConflicts(list,{...r,time:'21:30'}).length,0);
 assert.equal(O.reservationConflicts(list,{...r,time:'18:31'}).length,1);
 assert.equal(O.reservationConflicts(list,{...r,time:'18:30'}).length,0);
 assert.equal(O.reservationConflicts(list,{...r,time:'22:30'}).length,0,'cancelled reservations do not block');
 assert.equal(O.reservationConflicts(list,{...r},'a').length,0,'editing ignores itself');
 assert.equal(O.reservationConflicts(list,{...r,tableId:null}).length,0);
 assert.equal(O.transitionReservation({status:'booked'},'confirmed'),'confirmed');
 assert.throws(()=>O.transitionReservation({status:'cancelled'},'seated'),/مجاز نیست/);
 assert.throws(()=>O.transitionReservation({status:'booked'},'bogus'),/معتبر نیست/);
});

test('KDS board groups by order, skips closed orders and served tickets, sorts oldest first',()=>{
 const now=Date.parse('2026-12-15T12:00:00Z');
 const at=m=>new Date(now-m*60000).toISOString();
 const tickets=[{id:'1',orderId:'o1',orderNumber:'R-1',status:'queued',createdAt:at(3),itemName:'a',quantity:1,round:1},{id:'2',orderId:'o1',orderNumber:'R-1',status:'ready',createdAt:at(5),itemName:'b',quantity:1,round:1},{id:'3',orderId:'o2',orderNumber:'R-2',status:'preparing',createdAt:at(12),itemName:'c',quantity:2,round:2},{id:'4',orderId:'o2',status:'served',createdAt:at(30)},{id:'5',orderId:'o3',status:'queued',createdAt:at(40)}];
 const orders=[{id:'o1',status:'preparing'},{id:'o2',status:'preparing'},{id:'o3',status:'settled'}];
 const board=O.kdsBoard(tickets,orders,now);
 assert.deepEqual(board.map(g=>[g.orderId,g.elapsed,g.level]),[['o2','12:00','warn'],['o1','5:00','ok']]);
 assert.equal(board[1].tickets.length,2);
 assert.equal(O.elapsedLabel(3725),'1:02:05');
});

test('allocateTax: deterministic largest remainder, exact total, each share within one unit of the invoice-core rounding',()=>{
 const taxOf=(n,r)=>Math.round(n*r/100);
 const a=O.allocateTax(91,[335,335,335],9);
 assert.equal(a.reduce((n,x)=>n+x.tax,0),91);
 assert.deepEqual(a.map(x=>x.tax),[31,30,30],'ties go to the lower guest index');
 for(const [i,x] of a.entries())assert.equal(x.tax-taxOf(335,9),x.adjustment);
 assert.deepEqual(O.allocateTax(0,[0,0],9).map(x=>x.tax),[0,0]);
 assert.deepEqual(O.allocateTax(0,[100,200],0),[{tax:0,adjustment:0},{tax:0,adjustment:0}]);
 assert.throws(()=>O.allocateTax(5,[100],0),/نرخ صفر/);
 assert.throws(()=>O.allocateTax(50,[100,100],9),/ممکن نیست/);
 // random property check against the single-bill tax
 let seed=7;const rnd=m=>{seed=(seed*1103515245+12345)%2147483648;return seed%m};
 for(let k=0;k<300;k++){
  const rate=[9,10,7.5,12.25,1][rnd(5)],n=2+rnd(6),nets=Array.from({length:n},()=>rnd(50000));
  const total=taxOf(nets.reduce((s,x)=>s+x,0),rate),r=O.allocateTax(total,nets,rate);
  assert.equal(r.reduce((s,x)=>s+x.tax,0),total);
  for(const [i,x] of r.entries()){assert.ok(Math.abs(x.adjustment)<=1);assert.equal(x.tax,taxOf(nets[i],rate)+x.adjustment);assert.ok(x.tax>=0)}
 }
});

test('split bill tax: guest invoices carry rounding adjustments so their tax sums exactly to the single-bill tax (delta 0)',()=>{
 // 3 × 1005 at 9% split three ways → per-guest rounding would give 3×90=270 vs single-bill 271
 const o=order([line('tea',3,1005,9),line('cake',1,999,9)],{serviceChargePercent:10});
 const rates={serviceTaxRate:9};
 const bill=R.computeBill(o,rates);
 for(const spec of [{mode:'equal',guests:3},{mode:'equal',guests:7},{mode:'items',guests:2,assignments:[{lineIndex:0,guest:1,quantity:2},{lineIndex:0,guest:2,quantity:1},{lineIndex:1,guest:2,quantity:1}]}]){
  const s=O.splitBill(o,bill,spec,rates);
  assert.equal(s.taxRoundingDelta,0);assert.equal(s.total,bill.total);
  assert.equal(s.guests.reduce((n,g)=>n+g.tax,0),bill.tax);
  // re-run the invoice core formula (calcLine) over each guest's invoice lines: taxes must equal the allocated guest tax
  let invoiceTax=0;
  for(const g of s.guests){
   const lines=O.guestInvoiceLines(g,{serviceGoodsId:'svc'});
   const t=lines.reduce((n,l)=>{const rate=l.goodsId==='svc'?9:9;const net=Math.round(l.quantity*l.unitPrice)-(l.discount||0);const adj=l.taxRoundingAdjustment||0;assert.ok([-1,0,1].includes(adj));return n+Math.round(net*rate/100)+adj},0);
   assert.equal(t,g.tax,'guest '+g.guest+' invoice tax');invoiceTax+=t;
  }
  assert.equal(invoiceTax,bill.tax);
  assert.deepEqual(O.splitBill(o,bill,spec,rates),s,'deterministic');
 }
});
