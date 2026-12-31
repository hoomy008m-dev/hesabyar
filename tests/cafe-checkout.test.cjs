'use strict';
/* بازطراحی کافه فاز ۳: صفحه تسویه (روش‌های پرداخت، باقی پول، انعام، تقسیم)، تأیید تخفیف با PIN مدیر،
 * سطح مشتری فقط‌خواندنی و کیف پول مشتری (۲۳۰۸) — همه با کنترل تراز اسناد. */
const test=require('node:test');
const assert=require('node:assert/strict');
global.window={HesabyarVault:{flush:async()=>{},assertCurrent:async()=>true},alert:()=>{}};
const storage=new Map(),session=new Map();
global.localStorage={getItem(k){return storage.has(k)?storage.get(k):null},setItem(k,v){storage.set(k,String(v))},removeItem(k){storage.delete(k)}};
global.sessionStorage={getItem(k){return session.has(k)?session.get(k):null},setItem(k,v){session.set(k,String(v))},removeItem(k){session.delete(k)}};
global.document={readyState:'loading',addEventListener(){}};
const lockQueues=new Map();
const requestLock=(name,opts,fn)=>{const previous=lockQueues.get(name)||Promise.resolve(),pending=previous.then(()=>fn(),()=>fn());lockQueues.set(name,pending.catch(()=>{}));return pending};
Object.defineProperty(globalThis,'navigator',{value:{locks:{request:requestLock}},configurable:true,writable:true});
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
global.window.HesabyarCafeCheckoutCore=require('../cafe-checkout-core.js');
require('../business-operations.js');
require('../backup-validation.js');
const K=global.window.HesabyarCafeCheckoutCore;
const fs=require('node:fs'),path=require('node:path');
const read=f=>fs.readFileSync(path.join(__dirname,'..',f),'utf8');
const api=global.window.HesabyarBusiness;
const DATE='1405/09/25';
const bal=code=>global.journalEntries.reduce((n,v)=>n+(v.lines||[]).filter(l=>String(l.accountCode)===code).reduce((m,l)=>m+Number(l.debit||0)-Number(l.credit||0),0),0);
const balanced=()=>{assert.ok(global.journalEntries.length>0);for(const v of global.journalEntries){const d=v.lines.reduce((n,l)=>n+Number(l.debit||0),0),c=v.lines.reduce((n,l)=>n+Number(l.credit||0),0);assert.equal(d,c,'voucher '+v.sourceKey+' is balanced')}const all=global.journalEntries.flatMap(v=>v.lines);assert.equal(all.reduce((n,l)=>n+Number(l.debit||0),0),all.reduce((n,l)=>n+Number(l.credit||0),0),'whole ledger balances')};
const readyAll=async id=>{for(const t of api.restaurantSnapshot().tickets.filter(x=>x.orderId===id&&['queued','preparing'].includes(x.status))){if(t.status==='queued')await api.updateKitchenTicket(t.id,'preparing');await api.updateKitchenTicket(t.id,'ready')}};
const isCashBox=c=>['1001','1002'].includes(String(c));
let fx=null;
function setup(){
 if(fx)return fx;
 const wh=api.createWarehouse({name:'انبار تسویه'});
 const cust=api.createParty({name:'مشتری کیف پول',type:'customer',phone:'09120000001'});
 const latte=api.createGood({name:'لاته تسویه',kind:'goods',price:120000,cost:40000,initialQty:500,warehouseId:wh.id});
 api.linkRestaurantMenuItem({goodsId:latte.id,category:'نوشیدنی'});
 const bank=api.createBankAccount({name:'کارتخوان ملت',accountCode:'1188'});
 fx={wh,cust,latte,bank};return fx;
}
async function readyOrder(qty,extra={}){const {wh,latte,cust}=setup();const o=api.openRestaurantOrder({serviceType:'takeaway',warehouseId:wh.id,partyId:extra.walkIn?undefined:cust.id,lines:[{goodsId:latte.id,quantity:qty}]});api.sendRestaurantOrderToKitchen(o.id);await readyAll(o.id);return o}

test('core: Persian money parsing/formatting, tip presets, change and cash suggestions',()=>{
 assert.equal(K.money('۱۲۰٬۰۰۰'),120000);assert.equal(K.money('120,000'),120000);assert.equal(K.money(''),0);assert.ok(Number.isNaN(K.money('12a')));assert.ok(Number.isNaN(K.money('-5')));
 assert.equal(K.fmt(1234567),'۱٬۲۳۴٬۵۶۷');assert.equal(K.fmt(0),'۰');
 assert.equal(K.tipFor(185000,10),18500);assert.equal(K.tipFor(185000,0),0);assert.equal(K.tipFor(185000,'custom','۲۰٬۰۰۰'),20000);assert.ok(Number.isNaN(K.tipFor(1,'custom','x')));
 assert.deepEqual(K.changeFor('200000',185000),{valid:true,change:15000,short:0});
 assert.deepEqual(K.changeFor('۱۸۰٬۰۰۰',185000),{valid:true,change:0,short:5000});
 assert.equal(K.changeFor('',185000).empty,true);assert.equal(K.changeFor('abc',1).valid,false);
 assert.deepEqual(K.cashSuggestions(185000),[185000,190000,200000,500000]);
 assert.deepEqual(K.cashSuggestions(0),[]);
});

test('core: buildPayments maps cash / card POS / card-to-card / wallet / mixed by amount and refuses overpayment or wrong accounts',()=>{
 const base={total:300000,cashCode:'1001',cardCode:'1188',c2cCode:'1188',isCashBox};
 assert.deepEqual(K.buildPayments({...base,method:'cash'}),{payments:[{cashCode:'1001',amount:300000}],wallet:0,paid:300000,due:0});
 assert.deepEqual(K.buildPayments({...base,method:'card'}).payments,[{cashCode:'1188',amount:300000}]);
 assert.deepEqual(K.buildPayments({...base,method:'card2card',ref:' ۱۲۳۴ '}).payments,[{cashCode:'1188',amount:300000,method:'card2card',ref:'۱۲۳۴'}]);
 assert.deepEqual(K.buildPayments({...base,method:'wallet',walletBalance:500000}),{payments:[],wallet:300000,paid:300000,due:0});
 assert.throws(()=>K.buildPayments({...base,method:'wallet',walletBalance:1000}),/کیف پول/);
 const mixed=K.buildPayments({...base,method:'mixed',walletBalance:50000,rows:[{method:'cash',amount:'۱۰۰٬۰۰۰'},{method:'card',amount:'120000'},{method:'card2card',amount:'30000',ref:'99'},{method:'wallet',amount:'50000'}]});
 assert.deepEqual(mixed.payments,[{cashCode:'1001',amount:100000},{cashCode:'1188',amount:120000},{cashCode:'1188',amount:30000,method:'card2card',ref:'99'}]);
 assert.equal(mixed.wallet,50000);assert.equal(mixed.paid,300000);assert.equal(mixed.due,0);
 const partial=K.buildPayments({...base,method:'mixed',rows:[{method:'cash',amount:'100000'},{method:'card',amount:''}]});assert.equal(partial.due,200000,'unassigned remainder stays as customer credit (same rule as the legacy form)');
 assert.equal(K.mixedRemaining(300000,[{amount:'100000'},{amount:'x'}]),200000);
 assert.throws(()=>K.buildPayments({...base,method:'mixed',rows:[{method:'cash',amount:'200000'},{method:'card',amount:'200000'}]}),/بیشتر/);
 assert.throws(()=>K.buildPayments({...base,cardCode:'1001',method:'card'}),/کارتخوان/);
 assert.throws(()=>K.buildPayments({...base,c2cCode:'1002',method:'card2card'}),/حساب بانکی/);
 assert.throws(()=>K.buildPayments({...base,cashCode:'1188',method:'cash'}),/صندوق/);
 assert.throws(()=>K.buildPayments({...base,method:'mixed',rows:[{method:'cash',amount:'1.5'}]}),/صحیح/);
});

test('core: discount approval rule and read-only customer tiers from settled sales in the last 12 months',()=>{
 assert.equal(K.discountNeedsApproval({enforced:false}),false);
 assert.equal(K.discountNeedsApproval({enforced:true,operator:null}),true);
 assert.equal(K.discountNeedsApproval({enforced:true,operator:{permissions:[]}}),true);
 assert.equal(K.discountNeedsApproval({enforced:true,operator:{permissions:['discount']}}),false);
 assert.equal(K.discountPreview(200000,10),20000);
 assert.equal(K.tierFor(0,0),null);
 assert.equal(K.tierFor(100,1).id,'bronze');assert.equal(K.tierFor(100,1).next.remaining,5000000-100);
 assert.equal(K.tierFor(5000000,3).id,'silver');assert.equal(K.tierFor(20000000,9).id,'gold');assert.equal(K.tierFor(20000000,9).next,null);
 const now='2026-12-27T00:00:00Z',o=(p,t,at)=>({partyId:p,status:'settled',settledAt:at,settlement:{total:t}});
 const orders=[o('a',4000000,'2026-11-01T00:00:00Z'),o('a',2000000,'2026-12-01T00:00:00Z'),o('a',30000000,'2025-06-01T00:00:00Z'),{partyId:'a',status:'open'},o('b',100,'2026-12-20T00:00:00Z')];
 const before=JSON.stringify(orders);
 assert.deepEqual(K.customerTier(orders,'a',{now}),{id:'silver',label:'نقره‌ای',spend:6000000,visits:2,next:{id:'gold',label:'طلایی',remaining:14000000}});
 assert.equal(K.customerTier(orders,'b',{now}).id,'bronze');assert.equal(K.customerTier(orders,'zz',{now}),null);
 assert.equal(JSON.stringify(orders),before,'tiers never mutate orders');
});

test('checkout settle: mixed cash + card POS + card-to-card with a tip posts a balanced invoice; cash and bank get exactly their share; tip goes to 2304',async()=>{
 const {bank}=setup();const o=await readyOrder(3);
 const bill=api.restaurantSnapshot().orders.find(x=>x.id===o.id);assert.ok(bill);
 const total=360000;
 const p=K.buildPayments({total,method:'mixed',cashCode:'1001',cardCode:bank.accountCode,c2cCode:bank.accountCode,isCashBox,rows:[{method:'cash',amount:'160000'},{method:'card',amount:'150000'},{method:'card2card',amount:'50000',ref:'4455'}]});
 const cash0=bal('1001'),bank0=bal(bank.accountCode),tips0=bal('2304');
 const tip=K.tipFor(total,10);
 const r=await api.settleRestaurantOrder(o.id,{date:DATE,payments:p.payments,tip:{amount:tip,cashCode:'1001'}});
 assert.equal(r.invoice.total,total);assert.equal(r.invoice.due,0);
 balanced();
 assert.equal(bal('1001')-cash0,160000+tip);assert.equal(bal(bank.accountCode)-bank0,200000);assert.equal(bal('2304')-tips0,-tip,'tip is a liability to staff, not revenue');
 const s=api.restaurantSnapshot().orders.find(x=>x.id===o.id).settlement;
 assert.ok(s.payments.some(x=>x.method==='card2card'&&x.ref==='4455'));
 assert.match(api.restaurantBillHtml(o.id),/کارت‌به‌کارت/,'receipt (printDoc bill) names the payment methods');
});

test('per-guest split keeps working from the checkout: equal split, each guest settles by cash or card POS, ledger stays balanced',async()=>{
 const {bank}=setup();const o=await readyOrder(2);
 const split=api.createRestaurantSplit(o.id,{mode:'equal',guests:2});assert.equal(split.guestCount,2);
 const g=api.restaurantSnapshot().orders.find(x=>x.id===o.id).split.guests;
 const r1=await api.settleRestaurantGuest(o.id,1,{date:DATE,payments:[{amount:g[0].total,cashCode:'1001'}],tip:{amount:K.tipFor(g[0].total,5),cashCode:'1001'}});
 assert.equal(r1.allSettled,false);
 const r2=await api.settleRestaurantGuest(o.id,2,{date:DATE,payments:[{amount:g[1].total,cashCode:bank.accountCode}],tip:null});
 assert.equal(r2.allSettled,true);assert.equal(r2.invoice.due,0);
 balanced();
});

test('manager-only discount: preset needs a manager PIN once permissions are on; wrong PIN refused and audited; right PIN applies without signing the manager in',async()=>{
 const o=await readyOrder(1);
 const mgr=await api.saveRestaurantStaff({name:'مدیر تسویه',role:'manager',pin:'7391'});
 assert.equal(api.restaurantOperator(),null);
 assert.equal(K.discountNeedsApproval(api.restaurantPermissionState()),true);
 assert.throws(()=>api.setRestaurantBillAdjustments(o.id,{discountType:'percent',discountValue:10}),/مدیر/);
 await assert.rejects(api.applyRestaurantDiscountWithPin(o.id,{discountType:'percent',discountValue:10},{managerId:mgr.id,pin:'0000'}),/PIN/);
 assert.ok(api.restaurantSnapshot().audit.some(e=>e.action==='discount.approval.failed'&&e.entityId===o.id&&e.details.managerId===mgr.id));
 assert.equal(api.restaurantSnapshot().orders.find(x=>x.id===o.id).discount?.type||'none','none','a refused PIN changes nothing');
 const b=await api.applyRestaurantDiscountWithPin(o.id,{discountType:'percent',discountValue:10},{managerId:mgr.id,pin:'7391'});
 assert.equal(b.discount,12000);assert.equal(b.total,108000);
 assert.equal(api.restaurantOperator(),null,'the one-shot approval does not change who is signed in');
 assert.ok(api.restaurantSnapshot().audit.some(e=>e.action==='order.bill.adjusted'&&e.entityId===o.id&&e.details.approvedBy===mgr.id&&e.details.approvedByName==='مدیر تسویه'),'approval is audited with the approving manager');
 // settling needs the bill_settle permission (enforced on main); later tests (wallet cash-out needs refund) also run signed in as this manager
 await api.restaurantSignIn(mgr.id,'7391');
 const r=await api.settleRestaurantOrder(o.id,{date:DATE,payments:[{cashCode:'1001',amount:108000}]});
 assert.equal(r.invoice.total,108000);balanced();
});

test('store-credit wallet (2308): top-up, pay a checkout from wallet, idempotent replay, overdraw refused, cash-out; every voucher balanced and shift sees top-up cash',async()=>{
 const {cust}=setup();
 assert.ok(!chartAccounts.some(a=>a.code==='2308'),'2308 is unused before the first wallet top-up');
 const cash0=bal('1001');
 const t=await api.topUpRestaurantWallet({partyId:cust.id,amount:'۵۰۰۰۰۰',cashCode:'1001',requestId:'top1',date:DATE});
 assert.equal(t.balance,500000);
 const t2=await api.topUpRestaurantWallet({partyId:cust.id,amount:500000,cashCode:'1001',requestId:'top1',date:DATE});assert.equal(t2.replay,true);assert.equal(api.restaurantWalletBalance(cust.id),500000,'same requestId never tops up twice');
 const acct=global.chartAccounts.find(a=>a.code==='2308');assert.ok(acct&&acct.type==='liability','2308 added as a liability');
 assert.equal(bal('2308'),-500000);assert.equal(bal('1001')-cash0,500000);balanced();
 assert.ok(api._shiftCashMovements().some(m=>m.kind==='restaurant-wallet'&&m.amount===500000&&m.cashCode==='1001'));
 // checkout: 240,000 bill, 200,000 from wallet + 40,000 cash
 const o=await readyOrder(2);
 const p=K.buildPayments({total:240000,method:'mixed',cashCode:'1001',isCashBox,walletBalance:api.restaurantWalletBalance(cust.id),rows:[{method:'cash',amount:'40000'},{method:'wallet',amount:'200000'}]});
 const r=await api.settleRestaurantOrder(o.id,{date:DATE,payments:p.payments});
 assert.equal(r.invoice.due,200000);
 const w=await api.payRestaurantInvoiceFromWallet({invoiceId:r.invoice.id,amount:p.wallet,requestId:'co-1',date:DATE});
 assert.equal(w.invoice.due,0);assert.equal(w.balance,300000);
 const again=await api.payRestaurantInvoiceFromWallet({invoiceId:r.invoice.id,amount:p.wallet,requestId:'co-1',date:DATE});assert.equal(again.replay,true);assert.equal(api.restaurantWalletBalance(cust.id),300000);
 assert.equal(bal('2308'),-300000);balanced();
 const s=api.restaurantSnapshot().orders.find(x=>x.id===o.id).settlement;assert.ok(s.payments.some(x=>x.cashCode==='2308'&&x.amount===200000),'Z/sales see the wallet payment');assert.equal(s.due,0);
 const o2=await readyOrder(5);const r2=await api.settleRestaurantOrder(o2.id,{date:DATE,payments:[]});
 await assert.rejects(api.payRestaurantInvoiceFromWallet({invoiceId:r2.invoice.id,amount:600000,requestId:'big'}),/موجودی کیف پول/);
 assert.deepEqual(api.restaurantWalletHistory(cust.id).map(x=>x.kind).sort(),['redeem','topup']);
 const c=await api.refundRestaurantWallet({partyId:cust.id,cashCode:'1001',requestId:'out1',date:DATE});
 assert.equal(c.balance,0);assert.equal(bal('2308'),0,'wallet liability back to zero');balanced();
 await assert.rejects(api.topUpRestaurantWallet({partyId:'nope',amount:1000}),/مشتری/);
 await assert.rejects(api.topUpRestaurantWallet({partyId:cust.id,amount:0}),/بیشتر از صفر/);
});

test('wallet refuses to take over account 2308 when the chart already uses it for something else',async()=>{
 const {cust}=setup();const saved=global.chartAccounts,savedRaw=localStorage.getItem('hesabyar_chart_accounts_v1'),before=api.restaurantWalletBalance(cust.id);
 // The wallet lock re-reads the chart from storage (cross-tab freshness), so the clashing chart must be the persisted one, as in the app.
 global.chartAccounts=saved.map(a=>a.code==='2308'?{...a,name:'وام کوتاه‌مدت دیگر',sourceKey:'manual'}:a);
 localStorage.setItem('hesabyar_chart_accounts_v1',JSON.stringify(global.chartAccounts));
 try{await assert.rejects(api.topUpRestaurantWallet({partyId:cust.id,amount:1000,cashCode:'1001',requestId:'clash'}),/2308/)}finally{global.chartAccounts=saved;if(savedRaw===null)localStorage.removeItem('hesabyar_chart_accounts_v1');else localStorage.setItem('hesabyar_chart_accounts_v1',savedRaw)}
 assert.equal(api.restaurantWalletBalance(cust.id),before,'refused top-up leaves the wallet unchanged');
 balanced();
});

test('customer tier on the checkout is derived read-only from the customer\'s settled café sales',()=>{
 const {cust}=setup();const before=global.journalEntries.length;
 const t=api.restaurantCustomerTier(cust.id);
 assert.ok(t&&t.id==='bronze'&&t.visits>=2&&t.spend>0);
 assert.equal(global.journalEntries.length,before,'reading a tier posts nothing');
});

test('wiring: checkout modules load before business-operations, are precached, cache above v231, opener on each order card, theme variables only, ≥44px targets, ≥12px text, no legacy locator collisions',()=>{
 const boot=read('vault-bootstrap.js'),bo=boot.indexOf("loadScript('./business-operations.js')");
 for(const f of ['cafe-checkout-core.js','cafe-checkout.js']){const i=boot.indexOf("loadScript('./"+f+"')");assert.ok(i>0&&i<bo,f+' loads before business-operations')}
 assert.ok(boot.indexOf("loadScript('./cafe-checkout-core.js')")<boot.indexOf("loadScript('./cafe-checkout.js')"));
 const sw=read('sw.js');for(const f of ['./cafe-checkout-core.js','./cafe-checkout.js'])assert.ok(sw.includes("'"+f+"'"),f+' precached');
 assert.ok(Number(/hesabyar-pwa-v(\d+)/.exec(sw)[1])>231,'cache bumped above v231');
 const ops=read('business-operations.js');
 assert.match(ops,/window\.HesabyarCafeCheckout;if\(CO\)section\.__cafeCheckout=CO\.mount\(\{api,section,notify,run,printDoc,/);
 assert.ok(ops.includes("const submit=button('ثبت پرداخت و صدور فاکتور'"),'legacy payment form kept');
 assert.ok(ops.includes("button('تقسیم صورت‌حساب'"),'legacy split kept');
 const ui=read('cafe-checkout.js');
 for(const call of ['api.settleRestaurantOrder(orderId','api.settleRestaurantGuest(order.id','api.payRestaurantInvoiceFromWallet(','api.applyRestaurantDiscountWithPin(','api.setRestaurantBillAdjustments(',"ctx.printDoc('bill'"])assert.ok(ui.includes(call),'uses existing API: '+call);
 const css=/const CSS=`([\s\S]*?)`;/.exec(ui)[1];
 assert.ok(!/#[0-9a-f]{3,8}\b/i.test(css),'no hex colours');assert.ok(!/font-family|@font-face|prefers-color-scheme/i.test(css),'no fonts or theme toggle');
 for(const m of css.matchAll(/font-size:(\d+)px/g))assert.ok(Number(m[1])>=12,m[0]);
 for(const m of css.matchAll(/min-(?:height|width):(\d+)px/g))assert.ok(Number(m[1])>=44,m[0]);
 assert.ok(!ui.includes('·'),'no middle dot next to amounts in the checkout sheet');
 // Playwright role names match by substring: no checkout button name may contain a legacy E2E button locator.
 const legacy=['ارسال به آشپزخانه','ثبت پرداخت و صدور فاکتور','تقسیم صورت‌حساب','تسویه مهمان','چاپ صورت‌حساب','چاپ KOT','اعمال تخفیف و سرویس','＋ پرداخت ترکیبی','آماده شد','چاپ مجدد','لغو تقسیم','ثبت برگشت','افزودن به سفارش'];
 const names=[...ui.matchAll(/text:'([^']+)'/g),...ui.matchAll(/aria:'([^']+)'/g)].map(m=>m[1]);
 for(const n of names)for(const l of legacy)assert.ok(!n.includes(l),'«'+n+'» contains legacy locator «'+l+'»');
});

test('wallet operations serialize concurrent requests, recheck balances in-transaction, and fingerprint request IDs',async()=>{
 const {cust}=setup(),topup={partyId:cust.id,amount:200000,cashCode:'1001',requestId:'wallet-concurrent-topup',date:DATE};
 const topped=await Promise.all([api.topUpRestaurantWallet(topup),api.topUpRestaurantWallet(topup)]);
 assert.deepEqual(topped.map(x=>x.replay).sort(),[false,true]);
 assert.equal(api.restaurantWalletBalance(cust.id),200000,'same request ID creates one top-up');
 await assert.rejects(api.topUpRestaurantWallet({...topup,amount:210000}),/اطلاعات متفاوت/);
 const other=api.createParty({name:'مشتری دیگر برای آزمون کیف پول',type:'customer'});
 await assert.rejects(api.topUpRestaurantWallet({...topup,partyId:other.id}),/اطلاعات متفاوت/,'request ID cannot be reused for another customer');

 const order=await readyOrder(3),settled=await api.settleRestaurantOrder(order.id,{date:DATE,payments:[]});
 const payIds=['wallet-concurrent-pay-a','wallet-concurrent-pay-b'];
 const pays=await Promise.allSettled(payIds.map(requestId=>api.payRestaurantInvoiceFromWallet({invoiceId:settled.invoice.id,amount:150000,requestId,date:DATE})));
 assert.equal(pays.filter(x=>x.status==='fulfilled').length,1,'only one 150,000 payment can use a 200,000 balance');
 assert.equal(api.restaurantWalletBalance(cust.id),50000);
 const winner=pays.findIndex(x=>x.status==='fulfilled'),winnerId=payIds[winner];
 const replay=await api.payRestaurantInvoiceFromWallet({invoiceId:settled.invoice.id,amount:150000,requestId:winnerId,date:DATE});
 assert.equal(replay.replay,true);
 await assert.rejects(api.payRestaurantInvoiceFromWallet({invoiceId:settled.invoice.id,amount:140000,requestId:winnerId,date:DATE}),/اطلاعات متفاوت/);
 const secondOrder=await readyOrder(1),secondInvoice=await api.settleRestaurantOrder(secondOrder.id,{date:DATE,payments:[]});
 await assert.rejects(api.payRestaurantInvoiceFromWallet({invoiceId:secondInvoice.invoice.id,amount:150000,requestId:winnerId,date:DATE}),/اطلاعات متفاوت/,'same request ID cannot be replayed against another invoice');
 assert.equal(api.restaurantUnpaidInvoices().find(x=>x.id===settled.invoice.id).due,210000,'invoice due is updated once');

 const refundIds=['wallet-concurrent-refund-a','wallet-concurrent-refund-b'];
 const refunds=await Promise.allSettled(refundIds.map(requestId=>api.refundRestaurantWallet({partyId:cust.id,amount:40000,cashCode:'1001',requestId,date:DATE})));
 assert.equal(refunds.filter(x=>x.status==='fulfilled').length,1,'only one 40,000 cash-out can use a 50,000 balance');
 assert.equal(api.restaurantWalletBalance(cust.id),10000);
 const refundWinner=refundIds[refunds.findIndex(x=>x.status==='fulfilled')];
 assert.equal((await api.refundRestaurantWallet({partyId:cust.id,amount:40000,cashCode:'1001',requestId:refundWinner,date:DATE})).replay,true);
 await assert.rejects(api.refundRestaurantWallet({partyId:cust.id,amount:30000,cashCode:'1001',requestId:refundWinner,date:DATE}),/اطلاعات متفاوت/);
 balanced();
});

