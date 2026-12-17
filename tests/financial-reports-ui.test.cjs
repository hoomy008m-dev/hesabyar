'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const UI=require('../financial-reports-ui.js');

const originalStorage=globalThis.localStorage;
const originalReports=globalThis.HesabyarReports;
function setup(values={}){
 globalThis.localStorage={getItem(key){return Object.prototype.hasOwnProperty.call(values,key)?values[key]:null}};
 globalThis.HesabyarReports={buildCashFlow(rows){assert.ok(Array.isArray(rows));return []},buildDebtAging(rows){assert.ok(Array.isArray(rows));return {buckets:{}}},buildBudgetForecast(rows,budgets){assert.ok(Array.isArray(rows));assert.ok(Array.isArray(budgets));return []}};
}
test('missing report datasets are treated as empty only when storage key is absent',()=>{
 setup();
 assert.match(UI.showCashFlow(),/ماه/);
 assert.match(UI.showAging(),/گروه سررسید/);
 assert.match(UI.showBudget(),/دسته/);
});
test('malformed JSON stops report generation with a visible data-integrity error',()=>{
 setup({'hesabyar_transactions_v1':'{broken'});
 assert.throws(()=>UI.showCashFlow(),/تراکنش‌ها.*خراب یا غیرقابل‌خواندن/);
});
test('non-array report data is rejected instead of silently becoming an empty report',()=>{
 setup({'hesabyar_debts_v1':'{"amount":100}'});
 assert.throws(()=>UI.showAging(),/ساختار داده‌های بدهی‌ها معتبر نیست/);
});
test('storage read failures are surfaced and do not produce zero reports',()=>{
 setup();
 globalThis.localStorage.getItem=()=>{throw new Error('storage unavailable')};
 assert.throws(()=>UI.showBudget(),/خواندن تراکنش‌ها ناموفق بود/);
});
test.after(()=>{if(originalStorage===undefined)delete globalThis.localStorage;else globalThis.localStorage=originalStorage;if(originalReports===undefined)delete globalThis.HesabyarReports;else globalThis.HesabyarReports=originalReports});
