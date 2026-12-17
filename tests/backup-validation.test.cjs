'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const source=fs.readFileSync(require.resolve('../crypto-backup.js'),'utf8');
function validator(){
 const window={};
 const document={readyState:'loading',addEventListener(){}};
 vm.runInNewContext(source,{window,document,TextEncoder,TextDecoder,Uint8Array,Array,Object,Set,Map,Error,JSON,Number,String,Date,Math,Promise,console});
 return window.HesabyarBackupValidation.validateStorage;
}
const encode=value=>JSON.stringify(value);
test('accepts legacy backups without optional business modules',()=>{assert.equal(validator()({hesabyar_transactions_v1:encode([])}),true)});
test('rejects non-array business storage before restore',()=>{assert.throws(()=>validator()({hesabyar_business_goods_v1:encode({})}),/باید فهرست باشد/)});
test('rejects malformed business records',()=>{assert.throws(()=>validator()({hesabyar_business_goods_v1:encode([null])}),/ساختار معتبری ندارد/)});
test('rejects invoices with missing party or warehouse references',()=>{const v=validator();const storage={hesabyar_business_invoices_v1:encode([{id:'i1',partyId:'p1',warehouseId:'w1'}]),hesabyar_business_parties_v1:encode([]),hesabyar_business_warehouses_v1:encode([])};assert.throws(()=>v(storage),/طرف حساب فاکتور/)});
test('rejects stock ledger rows linked to missing goods',()=>{const v=validator();const storage={hesabyar_business_stock_ledger_v1:encode([{goodsId:'g1',warehouseId:'w1'}]),hesabyar_business_goods_v1:encode([]),hesabyar_business_warehouses_v1:encode([{id:'w1'}])};assert.throws(()=>v(storage),/کالای گردش موجودی/)});
test('rejects payroll linked to a missing employee',()=>{const v=validator();const storage={hesabyar_business_payroll_v1:encode([{employeeId:'e1'}]),hesabyar_business_employees_v1:encode([])};assert.throws(()=>v(storage),/کارمند حقوق/)});
test('rejects unbalanced journal entries before restore',()=>{const v=validator();const storage={hesabyar_chart_accounts_v1:encode([{code:'1001'}]),hesabyar_journal_entries_v1:encode([{date:'2026-01-01',lines:[{accountCode:'1001',debit:100,credit:0},{accountCode:'1001',debit:0,credit:90}]}])};assert.throws(()=>v(storage),/تراز نیست/)});
test('accepts balanced journal entries with known accounts',()=>{const v=validator();const storage={hesabyar_chart_accounts_v1:encode([{code:'1001'},{code:'4001'}]),hesabyar_journal_entries_v1:encode([{date:'2026-01-01',lines:[{accountCode:'1001',debit:100,credit:0},{accountCode:'4001',debit:0,credit:100}]}])};assert.equal(v(storage),true)});
