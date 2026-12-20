'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const original=global.jalaliToIso;
global.jalaliToIso=value=>{
 const m=String(value).match(/^(\d{4})[\\/](\d{2})[\\/](\d{2})$/);if(!m)return null;
 const map={'1405/01/01':'2026-03-21','1405/01/02':'2026-03-22','1405/02/01':'2026-04-21'};
 return map[value]||null;
};
const R=require('../financial-statements.js');
const accounts=[
 {code:'1001',name:'صندوق',type:'asset'},
 {code:'2001',name:'پرداختنی',type:'liability'},
 {code:'3001',name:'سرمایه',type:'equity'},
 {code:'4001',name:'فروش',type:'revenue'},
 {code:'5001',name:'هزینه',type:'expense'}
];
const vouchers=[
 {id:'1',date:'2026-03-21',ref:'JV-1',lines:[{accountCode:'1001',debit:1000,credit:0},{accountCode:'3001',debit:0,credit:1000}]},
 {id:'2',date:'2026-03-22',ref:'JV-2',lines:[{accountCode:'1001',debit:500,credit:0},{accountCode:'4001',debit:0,credit:500}]},
 {id:'3',date:'2026-04-21',ref:'JV-3',lines:[{accountCode:'5001',debit:100,credit:0},{accountCode:'1001',debit:0,credit:100}]}
];
test('ledger reports calculate balanced trial balance and balance sheet as of date',()=>{
 const r=R.calculate(accounts,vouchers,{asOf:'2026-03-22'});
 assert.equal(r.trialBalance.balanced,true);
 assert.equal(r.trialBalance.debit,1500);
 assert.equal(r.trialBalance.credit,1500);
 assert.equal(r.balanceSheet.assets,1500);
 assert.equal(r.balanceSheet.liabilitiesAndEquity,1500);
});
test('profit and loss uses only vouchers inside the requested date range',()=>{
 const r=R.calculate(accounts,vouchers,{from:'2026-03-21',to:'2026-03-22',asOf:'2026-04-21'});
 assert.equal(r.profitLoss.net,500);
 assert.equal(r.profitLoss.rows.find(x=>x.account.code==='4001').credit,500);
 assert.equal(r.profitLoss.rows.some(x=>x.account.code==='5001'),false);
});
test('ledger running balance is calculated only through the balance-sheet date',()=>{
 const r=R.calculate(accounts,vouchers,{asOf:'2026-03-22',accountCode:'1001'});
 assert.equal(r.ledger.endingBalance,1500);
 assert.equal(r.ledger.rows.length,2);
});
test('invalid and unbalanced vouchers stop reports instead of hiding errors',()=>{
 assert.throws(()=>R.calculate(accounts,[...vouchers,{id:'bad',date:'2026-03-22',lines:[{accountCode:'1001',debit:1,credit:0},{accountCode:'3001',debit:0,credit:2}]}]),/تراز نیست/);
 assert.throws(()=>R.calculate(accounts,[{date:'2026-03-22',lines:[{accountCode:'9999',debit:1,credit:0},{accountCode:'3001',debit:0,credit:1}]}]),/تعریف‌نشده/);
});
test('void and draft vouchers are excluded from financial statements',()=>{
 const r=R.calculate(accounts,[...vouchers,{date:'2026-03-22',status:'void',lines:[{accountCode:'1001',debit:999,credit:0},{accountCode:'3001',debit:0,credit:999}]}],{asOf:'2026-03-22'});
 assert.equal(r.balanceSheet.assets,1500);
});
test('Jalali report dates are normalized through the application calendar',()=>{
 const r=R.calculate(accounts,vouchers,{from:'1405/01/01',to:'1405/01/02',asOf:'1405/02/01'});
 assert.equal(r.profitLoss.net,500);
 assert.equal(r.balanceSheet.assets,1400);
});
test('financial report aggregation rejects unsafe integer overflow',()=>{
 const huge=[{id:'max',date:'2026-03-21',lines:[{accountCode:'1001',debit:Number.MAX_SAFE_INTEGER,credit:0},{accountCode:'3001',debit:0,credit:Number.MAX_SAFE_INTEGER}]},{id:'extra',date:'2026-03-22',lines:[{accountCode:'1001',debit:1,credit:0},{accountCode:'3001',debit:0,credit:1}]}];
 assert.throws(()=>R.calculate(accounts,huge,{asOf:'2026-03-22'}),/محدوده عدد صحیح امن/);
});
test('duplicate account codes and malformed dates are rejected',()=>{
 assert.throws(()=>R.calculate([...accounts,accounts[0]],vouchers),/کد حساب تکراری/);
 assert.throws(()=>R.calculate(accounts,[{date:'2026-02-30',lines:[{accountCode:'1001',debit:1,credit:0},{accountCode:'3001',debit:0,credit:1}]}]),/تاریخ سند معتبر نیست/);
});
test.after(()=>{if(original===undefined)delete global.jalaliToIso;else global.jalaliToIso=original});
