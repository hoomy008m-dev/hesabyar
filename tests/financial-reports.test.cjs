'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
require('../domain/money.js');
const R=require('../financial-reports.js');
test('cash flow groups validated income and expenses by month',()=>{const rows=R.buildCashFlow([{date:'2026-12-01',type:'income',amount:100},{date:'2026-12-02',type:'expense',amount:40},{date:'2027-01-01',type:'income',amount:50}]);assert.deepEqual(rows.map(x=>[x.month,x.income,x.expense,x.net]),[['2026-12',100,40,60],['2027-01',50,0,50]])});
test('cash flow can exclude debt-linked operational entries',()=>{const rows=R.buildCashFlow([{date:'2026-12-01',type:'income',amount:100},{date:'2026-12-02',type:'income',amount:50,debtId:2}],{operationalOnly:true});assert.equal(rows[0].income,100)});
test('debt aging uses outstanding balance and never invents a due date',()=>{const r=R.buildDebtAging([{id:1,type:'receivable',amount:100,paid:30,due:'2026-11-01'},{id:2,amount:50,paid:0}],{asOf:'2026-12-17'});assert.equal(r.rows[0].amount,70);assert.equal(r.rows[0].bucket,'due31to60');assert.equal(r.buckets.missingDueDate,50)});
test('budget forecast includes unbudgeted expense categories and projects to month end',()=>{const rows=R.buildBudgetForecast([{date:'2026-12-01',type:'expense',category:'اجاره',amount:100},{date:'2026-12-02',type:'expense',category:'حمل',amount:30}],[{month:'2026-12',category:'اجاره',amount:200}],{month:'2026-12',day:10,asOf:'2026-12-10'});assert.equal(rows.length,2);assert.equal(rows.find(x=>x.category==='حمل').unbudgeted,true);assert.equal(rows.find(x=>x.category==='اجاره').projected,310)});
test('Jalali Esfand length follows leap years',()=>{assert.equal(R.jalaliMonthLength('1403/12'),30);assert.equal(R.jalaliMonthLength('1404/12'),29)});
test('rejects invalid date ranges, negative amounts and invalid month strings',()=>{assert.throws(()=>R.buildCashFlow([{date:'2026-02-30',type:'income',amount:1}]));assert.throws(()=>R.buildCashFlow([{date:'2026-12-01',type:'income',amount:-1}]));assert.throws(()=>R.buildBudgetForecast([],[],{month:'2026-99'}));assert.throws(()=>R.buildBudgetForecast([{date:'2026-12-01',type:'expense',amount:-1}],[],{month:'2026-12',day:2}))});

test('cash flow and budget forecast respect the app Jalali month keys',()=>{
 const oldIso=global.isoToJalali,oldToday=global.todayJalali;
 global.isoToJalali=(iso)=>iso==='2026-11-25'?'1405/09/04':iso==='2026-11-10'?'1405/08/19':'1405/09/01';
 global.todayJalali=()=> '1405/09/04';
 try{
  const cash=R.buildCashFlow([{date:'2026-11-25',type:'income',amount:90}]);
  assert.equal(cash[0].month,'1405/09');
  const rows=R.buildBudgetForecast([{date:'2026-11-25',type:'expense',category:'اجاره',amount:100}],[{month:'1405/09',category:'اجاره',amount:500}],{month:'1405/09',asOf:'2026-11-25'});
  assert.equal(rows[0].spent,100);
  assert.equal(rows[0].projected,750);
  const hyphenated=R.buildBudgetForecast([{date:'2026-11-25',type:'expense',category:'اجاره',amount:100}],[{month:'1405-09',category:'اجاره',amount:500}],{month:'1405-09',asOf:'2026-11-25'});
  assert.equal(hyphenated[0].spent,100);
  const excludesFuture=R.buildBudgetForecast([
   {date:'2026-11-25',type:'expense',category:'اجاره',amount:100},
   {date:'2026-11-26',type:'expense',category:'اجاره',amount:900}
  ],[{month:'1405/09',category:'اجاره',amount:500}],{month:'1405/09',asOf:'2026-11-25'});
  assert.equal(excludesFuture[0].spent,100);
 } finally {
  if(oldIso===undefined)delete global.isoToJalali;else global.isoToJalali=oldIso;
  if(oldToday===undefined)delete global.todayJalali;else global.todayJalali=oldToday;
 }
});

test('Gregorian budget forecasts remain Gregorian when a Jalali converter is installed',()=>{
 const oldIso=global.isoToJalali,oldToday=global.todayJalali;
 global.isoToJalali=()=> '1405/09/20';
 global.todayJalali=()=> '1405/09/20';
 try{
  const rows=R.buildBudgetForecast([
   {date:'2026-12-01',type:'expense',category:'اجاره',amount:100},
   {date:'2026-12-11',type:'expense',category:'اجاره',amount:900},
   {date:'2027-01-01',type:'expense',category:'اجاره',amount:700}
  ],[{month:'2026-12',category:'اجاره',amount:500}],{month:'2026-12',asOf:'2026-12-10'});
  assert.equal(rows.length,1);
  assert.equal(rows[0].spent,100);
  assert.equal(rows[0].projected,310);
 } finally {
  if(oldIso===undefined)delete global.isoToJalali;else global.isoToJalali=oldIso;
  if(oldToday===undefined)delete global.todayJalali;else global.todayJalali=oldToday;
 }
});
