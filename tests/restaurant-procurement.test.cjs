'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
global.window={HesabyarVault:{flush:async()=>{}},alert:()=>{}};

const storage=new Map();
global.localStorage={getItem(k){return storage.has(k)?storage.get(k):null},setItem(k,v){storage.set(k,String(v))},removeItem(k){storage.delete(k)}};
global.document={readyState:'loading',addEventListener(){}};
global.chartAccounts=[{code:'1001',name:'صندوق',type:'asset'},{code:'1002',name:'بانک',type:'asset'},{code:'1101',name:'دریافتنی',type:'asset'},{code:'2001',name:'پرداختنی عمومی',type:'liability'},{code:'2002',name:'پرداختنی تجاری',type:'liability'},{code:'3001',name:'سرمایه',type:'equity'},{code:'4001',name:'فروش',type:'revenue'},{code:'5001',name:'هزینه',type:'expense'}];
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
require('../backup-validation.js');
const Guard=require('../startup-data-guard.js');
const core=require('../business-operations.js');
const api=global.window.HesabyarBusiness;

test('restaurant procurement posts supplier purchase durably into shared stock and ledger',async()=>{
 const supplier=api.createParty({name:'تأمین‌کننده رستوران',type:'supplier'});
 const warehouse=api.createWarehouse({name:'انبار مواد اولیه رستوران'});
 const ingredient=api.createGood({name:'دانه قهوه',kind:'goods',role:'raw',unit:'کیلوگرم',price:0,cost:0,taxRate:0,initialQty:0,minStock:6,warehouseId:warehouse.id});
 const invoice=await api.postRestaurantPurchaseDurable({type:'purchase',date:'1405/09/24',partyId:supplier.id,warehouseId:warehouse.id,paid:2000,cashCode:'1001',lines:[{goodsId:ingredient.id,quantity:5,unitPrice:1000,discount:0}],requestId:'restaurant-purchase-test-1'});
 assert.equal(invoice.status,'posted');
 assert.equal(invoice.type,'purchase');
 assert.equal(invoice.total,5000);
 assert.equal(api.stockBalance(ingredient.id,warehouse.id),5);
 const voucher=global.journalEntries.find(x=>x.sourceKey==='business:invoice:'+invoice.id);
 assert.ok(voucher);
 assert.equal(voucher.lines.find(x=>x.accountCode==='1301').debit,5000);
 assert.equal(voucher.lines.find(x=>x.accountCode==='1001').credit,2000);
 assert.equal(voucher.lines.find(x=>x.accountCode==='2002').credit,3000);
 const snapshot=api.restaurantProcurementSnapshot();
 assert.ok(snapshot.suppliers.some(x=>x.id===supplier.id));
 assert.equal(snapshot.supplierBalances.find(x=>x.id===supplier.id).payable,3000);
 assert.ok(snapshot.purchaseInvoices.some(x=>x.id===invoice.id));
 assert.ok(snapshot.goods.some(x=>x.id===ingredient.id));
 const stockLevel=snapshot.stockLevels.find(x=>x.goodsId===ingredient.id&&x.warehouseId===warehouse.id);
 assert.equal(stockLevel.quantity,5);
 assert.equal(stockLevel.minStock,6);
 assert.equal(stockLevel.reorderNeeded,true);
 assert.equal(snapshot.stockLevels.find(x=>x.goodsId===ingredient.id&&x.warehouseId===warehouse.id).quantity,5);
});

test('restaurant staff records retain a role for waiter and cashier assignment',()=>{
 const cashier=api.createEmployee({name:'صندوقدار آزمون',phone:'09120000000',baseSalary:12000000,restaurantRole:'cashier'});
 const waiter=api.createEmployee({name:'پیشخدمت آزمون',restaurantRole:'waiter'});
 assert.equal(cashier.restaurantRole,'cashier');
 assert.equal(waiter.restaurantRole,'waiter');
});

test('restaurant purchase endpoint rejects non-purchase invoices',()=>{
 assert.throws(()=>api.postRestaurantPurchaseDurable({type:'sale'}),/فقط فاکتور خرید/);
});
