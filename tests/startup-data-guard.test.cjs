'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const Guard=require('../startup-data-guard.js');
const key='hesabyar_transactions_v1';
function storage(values={},failKey=null){return {getItem(k){if(k===failKey)throw Error('unavailable');return Object.prototype.hasOwnProperty.call(values,k)?values[k]:null}}}
test('allows absent keys and valid empty financial datasets',()=>{
 const result=Guard.validateStorage(storage({[key]:'[]','hesabyar_opening_balances_v1':'{}'}));
 assert.deepEqual(Array.from(result[key]),[]);
});
test('rejects malformed financial JSON before app-core can apply empty fallbacks',()=>{
 assert.throws(()=>Guard.validateStorage(storage({[key]:'{broken'})),/تراکنش‌ها.*خراب/);
});
test('rejects a valid JSON value with the wrong dataset shape',()=>{
 assert.throws(()=>Guard.validateStorage(storage({[key]:'{"amount":100}'})),/ساختار تراکنش‌ها معتبر نیست/);
});
test('rejects malformed opening-balance objects',()=>{
 assert.throws(()=>Guard.validateStorage(storage({'hesabyar_opening_balances_v1':'[]'})),/ساختار مانده‌های افتتاحیه معتبر نیست/);
});
test('surfaces storage read failures without changing stored data',()=>{
 assert.throws(()=>Guard.validateStorage(storage({},key)),/خواندن تراکنش‌ها ناموفق بود/);
});
test('accepts Persian category strings and account names as arrays',()=>{
 assert.deepEqual(Array.from(Guard.validateStorage(storage({'hesabyar_categories_v1':'["خوراک","سایر"]'}))['hesabyar_categories_v1']),['خوراک','سایر']);
});

test('validates business collections before business modules can replace corrupt data with empty arrays',()=>{
 assert.throws(()=>Guard.validateStorage(storage({'hesabyar_business_invoices_v1':'{broken'})),/فاکتورهای کسب‌وکار.*خراب/);
 assert.throws(()=>Guard.validateStorage(storage({'hesabyar_business_goods_v1':'{}'})),/ساختار کالاهای کسب‌وکار معتبر نیست/);
 assert.throws(()=>Guard.validateStorage(storage({'hesabyar_business_parties_v1':'[null]'})),/رکوردهای طرف‌حساب‌های کسب‌وکار ساختار معتبری ندارد/);
});
test('validates restaurant collections and records during startup',()=>{
 assert.throws(()=>Guard.validateStorage(storage({'hesabyar_restaurant_orders_v1':'[]','hesabyar_restaurant_tables_v1':'{}'})),/ساختار میزهای رستوران معتبر نیست/);
 assert.throws(()=>Guard.validateStorage(storage({'hesabyar_restaurant_kitchen_tickets_v1':'[null]'})),/رکوردهای تیکت‌های آشپزخانه ساختار معتبری ندارد/);
});
test('validates business and restaurant arrays inside decrypted vault data',()=>{
 assert.throws(()=>Guard.validateData({'hesabyar_business_stock_ledger_v1':'{"id":1}'}),/ساختار گردش موجودی کسب‌وکار معتبر نیست/);
 assert.throws(()=>Guard.validateData({'hesabyar_restaurant_audit_v1':'{broken'}),/رویدادهای حسابرسی رستوران.*خراب/);
});
test('requires a valid recovery marker object when the financial recovery lock exists',()=>{
 assert.throws(()=>Guard.validateStorage(storage({'hesabyar_business_recovery_required_v1':'[]'})),/ساختار وضعیت بازیابی عملیات مالی معتبر نیست/);
 assert.deepEqual(Guard.validateStorage(storage({'hesabyar_business_recovery_required_v1':'{"required":true}'}))['hesabyar_business_recovery_required_v1'],{required:true});
});

test('rejects non-text values in core category and account arrays',()=>{
 assert.throws(()=>Guard.validateStorage(storage({'hesabyar_categories_v1':'["خوراک",{"name":"سایر"}]'})),/مقادیر دسته‌بندی‌ها باید متن معتبر باشند/);
 assert.throws(()=>Guard.validateData({'hesabyar_accounts_v1':'["نقدی",null]'}),/مقادیر حساب‌ها باید متن معتبر باشند/);
});

test('validates workflow snapshots and rejects duplicate operation identities',()=>{
 const valid={id:'wf-1',workflowId:'wf-1',requestKey:'workflow:abc',requestHash:'{}',recordedAt:'2026-12-22T10:00:00.000Z',instance:{id:'wf-1',events:[{type:'created'}]}};
 assert.doesNotThrow(()=>Guard.validateData({'hesabyar_workflow_instances_v1':JSON.stringify([valid])}));
 assert.throws(()=>Guard.validateData({'hesabyar_workflow_instances_v1':JSON.stringify([{...valid,instance:{id:'other',events:[]}}])}),/سوابق گردش‌کار ساختار معتبری ندارد/);
 assert.throws(()=>Guard.validateData({'hesabyar_workflow_instances_v1':JSON.stringify([valid,{...valid}])}),/شناسه عملیات تکراری/);
});
