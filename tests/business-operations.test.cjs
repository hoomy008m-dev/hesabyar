'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
global.window={HesabyarVault:{flush:async()=>{}},alert:()=>{}};
const storage=new Map();
global.localStorage={getItem(k){return storage.has(k)?storage.get(k):null},setItem(k,v){storage.set(k,String(v))},removeItem(k){storage.delete(k)}};
global.document={readyState:'loading',addEventListener(){}};
global.chartAccounts=[{code:'1001',name:'صندوق',type:'asset'},{code:'1002',name:'بانک',type:'asset'},{code:'1101',name:'دریافتنی',type:'asset'},{code:'1301',name:'موجودی مواد اولیه',type:'asset',sourceKey:'business:db11405'},{code:'1302',name:'موجودی محصولات ساخته‌شده',type:'asset',sourceKey:'business:db11405'},{code:'2001',name:'پرداختنی عمومی',type:'liability'},{code:'2002',name:'پرداختنی تجاری',type:'liability'},{code:'2101',name:'تسهیلات و وام',type:'liability'},{code:'2201',name:'بدهی‌های بلندمدت',type:'liability'},{code:'3001',name:'سرمایه',type:'equity'},{code:'4001',name:'فروش',type:'revenue'},{code:'5001',name:'هزینه',type:'expense'}];
global.journalEntries=[];
global.syncAccountingSources=()=>true;
global.todayJalali=()=> '1405/09/24';
global.jalaliToIso=()=> '2026-12-15';
global.todayIso=()=> '2026-12-15';
global.fmt=n=>String(n);
global.alert=()=>{};
const core=require('../business-operations.js');

test('business chart migration assigns unique stable source keys and repairs legacy shared keys',()=>{
 const owned=global.chartAccounts.filter(row=>typeof row.sourceKey==='string'&&row.sourceKey.startsWith('business:db11405'));
 const keys=owned.map(row=>row.sourceKey);
 assert.equal(new Set(keys).size,keys.length);
 assert.equal(global.chartAccounts.find(row=>row.code==='1301').sourceKey,'business:db11405:1301');
 assert.equal(global.chartAccounts.find(row=>row.code==='1302').sourceKey,'business:db11405:1302');
 assert.equal(owned.some(row=>row.sourceKey==='business:db11405'),false);
});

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
