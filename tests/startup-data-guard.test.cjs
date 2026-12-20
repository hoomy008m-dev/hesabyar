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
