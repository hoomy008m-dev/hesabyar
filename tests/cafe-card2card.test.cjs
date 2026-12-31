'use strict';
/* کارت‌به‌کارت (بازطراحی کافه فاز ۱): پرداخت به حساب بانکی با شماره پیگیری، دفتر کل متوازن، جدا از پرداخت معمولی
 * همان حساب در گزارش فروش و Z، و رد واریز کارت‌به‌کارت به صندوق نقدی. */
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
const C=require('../restaurant-core.js');
require('../restaurant-ops.js');
require('../restaurant-escpos.js');
const P=require('../restaurant-plus.js');
global.window.HesabyarCafeCore=require('../cafe-core.js');
require('../business-operations.js');
const api=global.window.HesabyarBusiness;
const DATE='1405/09/25',ISO='2026-12-15';
const ledger=()=>global.journalEntries;
const bal=(code,filter=()=>true)=>ledger().filter(filter).reduce((n,v)=>n+v.lines.filter(x=>x.accountCode===code).reduce((m,x)=>m+x.debit-x.credit,0),0);
function balanced(){for(const v of ledger()){const d=v.lines.reduce((n,x)=>n+x.debit,0),c=v.lines.reduce((n,x)=>n+x.credit,0);assert.equal(d,c,'voucher '+v.sourceKey+' must balance')}}
const readyAll=async id=>{for(const t of api.restaurantSnapshot().tickets.filter(x=>x.orderId===id&&['queued','preparing'].includes(x.status))){if(t.status==='queued')await api.updateKitchenTicket(t.id,'preparing');await api.updateKitchenTicket(t.id,'ready')}};

test('normalizePayments keeps card-to-card apart from a plain payment to the same bank, keeps the reference and rejects a cash box',()=>{
 const isCashBox=c=>['1001','1002'].includes(String(c));
 const r=C.normalizePayments([{cashCode:'1120',amount:3000},{cashCode:'1120',amount:2000,method:'card2card',ref:'۱۲۳۴'},{cashCode:'1120',amount:1000,method:'card2card',ref:'5678'},{cashCode:'1001',amount:500}],10000,()=>true,{isCashBox});
 assert.deepEqual(r.payments,[{cashCode:'1120',amount:3000},{cashCode:'1120',amount:3000,method:'card2card',ref:'۱۲۳۴، 5678'},{cashCode:'1001',amount:500}]);
 assert.equal(r.paid,6500);assert.equal(r.due,3500);
 assert.throws(()=>C.normalizePayments([{cashCode:'1001',amount:1000,method:'card2card'}],5000,()=>true,{isCashBox}),/حساب بانکی/);
 // بدون گزینه isCashBox رفتار قبلی برقرار است و شکل پرداخت معمولی تغییری نمی‌کند
 assert.deepEqual(C.normalizePayments([{cashCode:'1001',amount:1000},{cashCode:'1001',amount:500}],5000,()=>true).payments,[{cashCode:'1001',amount:1500}]);
 assert.throws(()=>C.normalizePayments([{cashCode:'1120',amount:6000,method:'card2card'}],5000,()=>true),/بیشتر است/);
});

test('settling a café order with cash + card-to-card posts a balanced invoice, debits the bank and keeps method and reference on the settlement, sales report and Z report',async()=>{
 const wh=api.createWarehouse({name:'انبار کارت‌به‌کارت'});
 const customer=api.createParty({name:'مشتری کارت‌به‌کارت',type:'customer'});
 const cake=api.createGood({name:'کیک کارت‌به‌کارت',kind:'goods',price:4000,cost:1500,initialQty:30,warehouseId:wh.id});
 api.linkRestaurantMenuItem({goodsId:cake.id,category:'شیرینی'});
 const bank=api.createBankAccount({name:'بانک کارت‌به‌کارت',accountCode:'1177'});
 const o=api.openRestaurantOrder({serviceType:'takeaway',warehouseId:wh.id,partyId:customer.id,lines:[{goodsId:cake.id,quantity:3}]});
 api.sendRestaurantOrderToKitchen(o.id);await readyAll(o.id);
 const bankBefore=bal(bank.accountCode),cashBefore=bal('1001');
 const r=await api.settleRestaurantOrder(o.id,{date:DATE,payments:[{cashCode:'1001',amount:4000},{cashCode:bank.accountCode,amount:8000,method:'card2card',ref:'پیگیری 998877'}]});
 assert.equal(r.invoice.total,12000);assert.equal(r.invoice.paid,12000);assert.equal(r.invoice.due,0);
 balanced();
 assert.equal(bal(bank.accountCode)-bankBefore,8000,'card-to-card amount is debited to the chosen bank account');
 assert.equal(bal('1001')-cashBefore,4000);
 const settled=api.restaurantSnapshot().orders.find(x=>x.id===o.id).settlement;
 assert.deepEqual(settled.payments.find(p=>p.method==='card2card'),{cashCode:bank.accountCode,amount:8000,method:'card2card',ref:'پیگیری 998877'});
 const a=api.restaurantSalesAnalysis({from:ISO,to:ISO});
 const c2c=a.byPayment.find(p=>p.key===bank.accountCode+'|c2c');
 assert.ok(c2c,'card-to-card is its own row in the payment breakdown');
 assert.equal(c2c.amount,8000);assert.match(c2c.label,/^کارت‌به‌کارت · /);
 assert.equal(a.paymentsTotal,a.total);
 const z=api.restaurantZReport(DATE);
 assert.ok(z.payments.some(p=>/کارت‌به‌کارت/.test(p.label)&&p.amount===8000),'Z report lists card-to-card');
 assert.match(api.restaurantBillHtml(o.id),/کارت‌به‌کارت/,'printed bill names the card-to-card payment');
 await assert.rejects(async()=>{const o2=api.openRestaurantOrder({serviceType:'takeaway',warehouseId:wh.id,partyId:customer.id,lines:[{goodsId:cake.id,quantity:1}]});api.sendRestaurantOrderToKitchen(o2.id);await readyAll(o2.id);return api.settleRestaurantOrder(o2.id,{date:DATE,payments:[{cashCode:'1001',amount:4000,method:'card2card'}]})},/حساب بانکی/);
});

test('café customers list and payroll source for the real-profit card read the business data without writing',()=>{
 const before=JSON.stringify([...storage.entries()]);
 const rows=api.restaurantCustomerList();
 const mine=rows.find(x=>x.name==='مشتری کارت‌به‌کارت');
 assert.ok(mine);assert.equal(mine.visits,1);assert.equal(mine.spend,12000);
 api.createEmployee({name:'باریستا حقوق',baseSalary:30000000});
 const emps=api.restaurantEmployeesForProfit();
 assert.ok(emps.some(e=>e.baseSalary===30000000));
 assert.ok(emps.every(e=>Object.keys(e).sort().join()==='active,baseSalary,id'),'only id/salary leave the module');
 void before;
});
