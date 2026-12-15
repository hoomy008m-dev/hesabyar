'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
global.window={};
global.localStorage={getItem(){return null},setItem(){},removeItem(){}};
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


test('sales return creates customer refund liability and restores inventory cost',()=>{
 const lines=core.voucherLines('sale_return',990,300,'1001',900,90,200);
 const debit=lines.reduce((n,x)=>n+x.debit,0),credit=lines.reduce((n,x)=>n+x.credit,0);
 assert.equal(debit,1190);
 assert.equal(credit,1190);
 assert.equal(lines.find(x=>x.accountCode==='2002').credit,690);
 assert.equal(lines.find(x=>x.accountCode==='1301').debit,200);
});

test('purchase return creates supplier receivable and reduces inventory',()=>{
 const lines=core.voucherLines('purchase_return',990,300,'1001',900,90,0);
 const debit=lines.reduce((n,x)=>n+x.debit,0),credit=lines.reduce((n,x)=>n+x.credit,0);
 assert.equal(debit,990);
 assert.equal(credit,990);
 assert.equal(lines.find(x=>x.accountCode==='1101').debit,690);
 assert.equal(lines.find(x=>x.accountCode==='1301').credit,900);
});
