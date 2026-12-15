'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
global.window={};
const persisted=new Map();
persisted.set('hesabyar_business_goods_v1',JSON.stringify([
 {id:'raw-1',name:'ماده اولیه',kind:'goods',active:true,unit:'kg'},
 {id:'product-1',name:'محصول نهایی',kind:'goods',active:true,unit:'عدد'}
]));
persisted.set('hesabyar_business_warehouses_v1',JSON.stringify([{id:'warehouse-1',name:'انبار اصلی'}]));
persisted.set('hesabyar_business_stock_ledger_v1',JSON.stringify([{id:'opening-1',goodsId:'raw-1',warehouseId:'warehouse-1',quantity:10,unitCost:50,type:'opening'}]));
persisted.set('hesabyar_business_recipes_v1',JSON.stringify([{id:'recipe-1',name:'فرمول محصول',productId:'product-1',productName:'محصول نهایی',outputQty:1,components:[{goodsId:'raw-1',goodsName:'ماده اولیه',quantity:2}],active:true}]));
persisted.set('hesabyar_business_production_v1','[]');
global.localStorage={getItem(key){return persisted.has(key)?persisted.get(key):null},setItem(key,value){persisted.set(key,String(value))},removeItem(key){persisted.delete(key)}};
global.chartAccounts=[];global.journalEntries=[];global.syncAccountingSources=()=>{};
global.document={readyState:'loading',addEventListener(){}};
const core=require('../business-operations.js');

test('invoice totals include quantity, discount and VAT with integer money',()=>{
 const result=core.calculateInvoice([{goodsId:'g1',quantity:2,unitPrice:1000,discount:100,taxRate:10}]);
 assert.equal(result.net,1900);
 assert.equal(result.tax,190);
 assert.equal(result.total,2090);
});

test('invoice rejects discount above row value and unsafe amounts',()=>{
 assert.throws(()=>core.calculateInvoice([{quantity:1,unitPrice:100,discount:101,taxRate:0}]),/تخفیف/);
 assert.throws(()=>core.calculateInvoice([{quantity:1,unitPrice:Number.MAX_SAFE_INTEGER+1,discount:0,taxRate:0}]),/عدد صحیح/);
});

test('stock ledger adds and removes quantities and rejects negative inventory',()=>{
 const opening=[{id:'o',goodsId:'g1',warehouseId:'w1',quantity:5,unitCost:20}];
 assert.equal(core.stockBalance('g1','w1',opening),5);
 const after=core.applyStockMovement(opening,{goodsId:'g1',warehouseId:'w1',quantity:-3,unitCost:20});
 assert.equal(core.stockBalance('g1','w1',after),2);
 assert.throws(()=>core.applyStockMovement(after,{goodsId:'g1',warehouseId:'w1',quantity:-3,unitCost:20}),/کافی نیست/);
});

test('sale voucher balances cash, receivable, revenue, VAT and cost of goods',()=>{
 const lines=core.voucherLines('sale',990,400,'1001',900,90,200);
 const voucher=core.makeVoucher({voucherId:'v1',date:'2026-12-15',description:'sale',lines,sourceKey:'business:invoice:v1'});
 const debit=voucher.lines.reduce((n,x)=>n+x.debit,0);
 const credit=voucher.lines.reduce((n,x)=>n+x.credit,0);
 assert.equal(debit,1190);
 assert.equal(credit,1190);
 assert.equal(voucher.lines.find(x=>x.accountCode==='1001').debit,400);
 assert.equal(voucher.lines.find(x=>x.accountCode==='1101').debit,590);
});

test('purchase voucher balances inventory, input VAT, cash and payable',()=>{
 const lines=core.voucherLines('purchase',1100,300,'1002',1000,100,0);
 const debit=lines.reduce((n,x)=>n+x.debit,0);
 const credit=lines.reduce((n,x)=>n+x.credit,0);
 assert.equal(debit,1100);
 assert.equal(credit,1100);
 assert.equal(lines.find(x=>x.accountCode==='1301').debit,1000);
 assert.equal(lines.find(x=>x.accountCode==='2002').credit,800);
});

test('voucher creation rejects unbalanced journal entries',()=>{
 assert.throws(()=>core.makeVoucher({voucherId:'bad',date:'2026-12-15',description:'bad',sourceKey:'business:bad',lines:[{accountCode:'1001',debit:100},{accountCode:'4001',credit:90}]}),/توازن/);
});


test('moving weighted-average inventory cost uses current ledger balance',()=>{
 const ledger=[
  {goodsId:'g1',warehouseId:'w1',quantity:2,unitCost:100},
  {goodsId:'g1',warehouseId:'w1',quantity:3,unitCost:200},
  {goodsId:'g1',warehouseId:'w1',quantity:-1,unitCost:150}
 ];
 assert.equal(core.averageUnitCost('g1','w1',ledger),163);
});


test('VAT report nets sales and purchase returns against output and input VAT',()=>{
 const rows=[
  {status:'posted',type:'sale',date:'2026-12-01',net:1000,tax:100,total:1100,paid:0,due:1100},
  {status:'posted',type:'sale_return',date:'2026-12-02',net:200,tax:20,total:220,paid:0,due:220},
  {status:'posted',type:'purchase',date:'2026-12-03',net:500,tax:50,total:550,paid:0,due:550},
  {status:'posted',type:'purchase_return',date:'2026-12-04',net:100,tax:10,total:110,paid:0,due:110}
 ];
 const report=core.vatSummary(rows,'2026-12-01','2026-12-31');
 assert.equal(report.outputVat,80);
 assert.equal(report.inputVat,40);
 assert.equal(report.netVat,40);
 assert.equal(report.invoiceCount,4);
});

test('inventory valuation uses warehouse-specific quantity and weighted average cost',()=>{
 const goods=[{id:'g1',name:'کالا',kind:'goods',active:true}];
 const warehouses=[{id:'w1',name:'اصلی'},{id:'w2',name:'دوم'}];
 const ledger=[
  {goodsId:'g1',warehouseId:'w1',quantity:2,unitCost:100},
  {goodsId:'g1',warehouseId:'w1',quantity:3,unitCost:200},
  {goodsId:'g1',warehouseId:'w2',quantity:4,unitCost:50}
 ];
 const rows=core.inventoryValuation(goods,warehouses,ledger);
 assert.equal(rows.length,2);
 assert.equal(rows.find(x=>x.warehouseId==='w1').value,800);
 assert.equal(rows.find(x=>x.warehouseId==='w2').value,200);
});

test('receivables aging groups outstanding sales by age and ignores purchases',()=>{
 const invoices=[
  {id:'a',number:'S-1',status:'posted',type:'sale',date:'2026-12-15',due:100,partyId:'p1'},
  {id:'b',number:'S-2',status:'posted',type:'sale',date:'2026-11-20',due:200,partyId:'p1'},
  {id:'c',number:'P-1',status:'posted',type:'purchase',date:'2026-10-01',due:500,partyId:'p2'},
  {id:'d',number:'S-3',status:'posted',type:'sale',date:'2026-09-01',due:300,partyId:'p1'}
 ];
 const report=core.receivableAging(invoices,[{id:'p1',name:'مشتری'}],'2026-12-15');
 assert.equal(report.groups.current,100);
 assert.equal(report.groups['1-30'],200);
 assert.equal(report.groups['90+'],300);
 assert.equal(report.total,600);
 assert.equal(report.details[1].partyName,'مشتری');
});

test('invoice summary nets returns and supports date filters',()=>{
 const rows=[
  {status:'posted',type:'sale',date:'2026-12-01',total:1000,paid:400,due:600},
  {status:'posted',type:'sale_return',date:'2026-12-02',total:100,paid:0,due:100},
  {status:'posted',type:'purchase',date:'2026-11-30',total:700,paid:200,due:500}
 ];
 const report=core.invoiceSummary(rows,'2026-12-01','2026-12-31');
 assert.equal(report.netSales,900);
 assert.equal(report.purchases,0);
 assert.equal(report.count,2);
 assert.equal(report.paid,400);
});


test('business report aggregations reject unsafe financial totals instead of overflowing',()=>{
 assert.throws(()=>core.invoiceSummary([
  {status:'posted',type:'sale',date:'2026-12-01',total:Number.MAX_SAFE_INTEGER,paid:0,due:0},
  {status:'posted',type:'sale',date:'2026-12-02',total:1,paid:0,due:0}
 ]),/محدوده/);
 assert.throws(()=>core.vatSummary([
  {status:'posted',type:'sale',date:'2026-12-01',net:1,tax:Number.MAX_SAFE_INTEGER},
  {status:'posted',type:'sale',date:'2026-12-02',net:1,tax:1}
 ]),/محدوده/);
});

test('receivables aging ignores supplier and purchase invoices and groups customer sales by age',()=>{
 const result=core.receivableAging([
  {id:'a',status:'posted',type:'sale',date:'2026-12-15',due:100,partyId:'p1'},
  {id:'b',status:'posted',type:'sale',date:'2026-11-01',due:200,partyId:'p1'},
  {id:'c',status:'posted',type:'purchase',date:'2026-10-01',due:900,partyId:'p2'}
 ],[{id:'p1',name:'مشتری'}],'2026-12-15');
 assert.equal(result.groups.current,100);
 assert.equal(result.groups['31-60'],200);
 assert.equal(result.total,300);
 assert.equal(result.details.length,2);
});


test('DB11405 production consumes weighted-cost materials and posts a balanced production voucher',()=>{
 global.chartAccounts=[];
 global.journalEntries=[];
 const warehouse=core.createWarehouse({name:'کارگاه'});
 const raw=core.createGood({name:'ماده اولیه',kind:'goods',price:150,cost:100,initialQty:10});
 const finished=core.createGood({name:'محصول ساخته‌شده',kind:'goods',price:500,cost:0,initialQty:0});
 const recipe=core.createRecipe({name:'فرمول آزمایشی',productId:finished.id,outputQty:1,components:[{goodsId:raw.id,quantity:2}]});
 const result=core.postProduction({recipeId:recipe.id,warehouseId:warehouse.id,quantity:3,date:'2026-12-15',overhead:50,overheadAccount:'1001'});
 assert.equal(result.rawCost,600);
 assert.equal(result.totalCost,650);
 assert.equal(core.stockBalance(raw.id,warehouse.id),4);
 assert.equal(core.stockBalance(finished.id,warehouse.id),3);
 const voucher=global.journalEntries.find(x=>x.sourceKey==='business:production:'+result.id);
 assert.ok(voucher);
 assert.equal(voucher.lines.reduce((n,x)=>n+x.debit,0),650);
 assert.equal(voucher.lines.reduce((n,x)=>n+x.credit,0),650);
});

test('production refuses to consume more materials than available in the selected warehouse',()=>{
 const warehouse=core.createWarehouse({name:'انبار محدود'});
 const raw=core.createGood({name:'ماده محدود',kind:'goods',price:100,cost:20,initialQty:1});
 const finished=core.createGood({name:'محصول محدود',kind:'goods',price:200,cost:0,initialQty:0});
 const recipe=core.createRecipe({productId:finished.id,outputQty:1,components:[{goodsId:raw.id,quantity:2}]});
 assert.throws(()=>core.postProduction({recipeId:recipe.id,warehouseId:warehouse.id,quantity:1,date:'2026-12-15'}),/کافی نیست/);
});


test('production consumes warehouse materials, values finished goods and posts a balanced manufacturing voucher atomically',()=>{
 const order=core.postProduction({recipeId:'recipe-1',warehouseId:'warehouse-1',quantity:3,date:'2026-12-15',overhead:100,overheadAccount:'1001'});
 assert.equal(order.quantity,3);
 assert.equal(order.rawCost,300);
 assert.equal(order.totalCost,400);
 assert.equal(order.unitCost,133);
 const ledger=JSON.parse(persisted.get('hesabyar_business_stock_ledger_v1'));
 assert.equal(core.stockBalance('raw-1','warehouse-1',ledger),4);
 assert.equal(core.stockBalance('product-1','warehouse-1',ledger),3);
 const journals=JSON.parse(persisted.get('hesabyar_journal_entries_v1'));
 const voucher=journals.find(x=>x.sourceKey==='business:production:'+order.id);
 assert.ok(voucher);
 assert.equal(voucher.lines.reduce((n,x)=>n+x.debit,0),400);
 assert.equal(voucher.lines.reduce((n,x)=>n+x.credit,0),400);
 assert.equal(JSON.parse(persisted.get('hesabyar_business_production_v1')).length,1);
});

test('production rejects insufficient component stock without persisting partial movements',()=>{
 const before=persisted.get('hesabyar_business_stock_ledger_v1');
 assert.throws(()=>core.postProduction({recipeId:'recipe-1',warehouseId:'warehouse-1',quantity:99,date:'2026-12-15'}),/کافی نیست/);
 assert.equal(persisted.get('hesabyar_business_stock_ledger_v1'),before);
 assert.equal(JSON.parse(persisted.get('hesabyar_business_production_v1')).length,1);
});
