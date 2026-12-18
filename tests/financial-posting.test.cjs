'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const storage=new Map();
let journal=[],accounts=[],flushImpl;
global.window=global;
global.localStorage={
 getItem(k){return storage.has(k)?storage.get(k):null},
 setItem(k,v){storage.set(k,String(v))},
 removeItem(k){storage.delete(k)}
};
global.HesabyarMoney=require('../domain/money.js');
global.HesabyarLedgerState={
 getChartAccounts(){return accounts},
 getJournalEntries(){return journal},
 replaceJournalEntries(next){journal=next;storage.set('hesabyar_journal_entries_v1',JSON.stringify(next))}
};
global.HesabyarVault={enabled:true,async flush(){return flushImpl()}};
const api=require('../financial-posting.js');
function reset(){
 storage.clear();journal=[];accounts=[
  {code:'1001',name:'صندوق',type:'asset'},
  {code:'1101',name:'دریافتنی',type:'asset'},
  {code:'4001',name:'فروش',type:'revenue'},
  {code:'5001',name:'هزینه',type:'expense'}
 ];
 flushImpl=async()=>{};
}
function request(overrides={}){
 return {operationId:'op-001',source:'test.sale',sourceId:'invoice-001',occurredOn:'2026-12-19',description:'ثبت فروش آزمایشی',lines:[
  {accountCode:'1001',debit:125000,credit:0},
  {accountCode:'4001',debit:0,credit:125000}
 ],...overrides};
}
test.beforeEach(reset);

test('posts a balanced voucher and waits for durable vault flush',async()=>{
 let flushed=0;flushImpl=async()=>{flushed++};
 const result=await api.post(request());
 assert.equal(result.status,'posted');assert.equal(flushed,1);
 assert.equal(journal.length,1);assert.equal(journal[0].status,'posted');
 assert.equal(journal[0].lines[0].debit,125000);
});

test('same idempotency key and same canonical payload returns existing voucher',async()=>{
 const first=await api.post(request());
 const second=await api.post({...request(),lines:[{credit:0,debit:125000,accountCode:'1001'},{credit:125000,debit:0,accountCode:'4001'}]});
 assert.equal(second.status,'already_posted');assert.equal(second.voucherId,first.voucherId);
 assert.equal(journal.length,1);
});

test('same idempotency key with changed payload returns conflict without overwrite',async()=>{
 await api.post(request());
 const before=JSON.stringify(journal);
 const result=await api.post(request({description:'شرح متفاوت'}));
 assert.equal(result.status,'conflict');assert.equal(JSON.stringify(journal),before);
});

test('rejects unbalanced, zero, unsafe and two-sided lines',async()=>{
 await assert.rejects(api.post(request({lines:[{accountCode:'1001',debit:100,credit:0},{accountCode:'4001',debit:0,credit:99}]})),/برابر/);
 await assert.rejects(api.post(request({lines:[{accountCode:'1001',debit:0,credit:0},{accountCode:'4001',debit:0,credit:0}]})),/فقط یک مبلغ/);
 await assert.rejects(api.post(request({lines:[{accountCode:'1001',debit:Number.MAX_SAFE_INTEGER+1,credit:0},{accountCode:'4001',debit:0,credit:Number.MAX_SAFE_INTEGER+1}]})),/صحیح و امن/);
 await assert.rejects(api.post(request({lines:[{accountCode:'1001',debit:100,credit:10},{accountCode:'4001',debit:0,credit:90}]})),/فقط یک مبلغ/);
});

test('rejects unknown and inactive chart accounts and invalid dates',async()=>{
 await assert.rejects(api.post(request({lines:[{accountCode:'9999',debit:10,credit:0},{accountCode:'4001',debit:0,credit:10}]})),/وجود ندارد/);
 accounts[0].active=false;
 await assert.rejects(api.post(request()),/وجود ندارد/);
 accounts[0].active=true;
 await assert.rejects(api.post(request({occurredOn:'2026-02-30'})),/تاریخ ثبت/);
});

test('restores previous ledger if vault flush fails and rollback flush succeeds',async()=>{
 let calls=0;flushImpl=async()=>{calls++;if(calls===1)throw Error('temporary vault failure')};
 await assert.rejects(api.post(request()),/temporary vault failure/);
 assert.equal(calls,2);assert.equal(journal.length,0);
 assert.equal(JSON.parse(storage.get('hesabyar_journal_entries_v1')||'[]').length,0);
});

test('concurrent identical calls are serialized until the first durable commit',async()=>{
 let release,flushes=0;
 flushImpl=()=>{flushes++;return new Promise(resolve=>{release=resolve})};
 const first=api.post(request()),second=api.post(request());
 await new Promise(resolve=>setImmediate(resolve));
 assert.equal(journal.length,1);assert.equal(flushes,1);
 release();
 const results=await Promise.all([first,second]);
 assert.equal(results[0].status,'posted');
 assert.equal(results[1].status,'already_posted');
 assert.equal(journal.length,1);assert.equal(flushes,1);
});

test('refuses to post when encrypted vault is inactive',async()=>{
 global.HesabyarVault.enabled=false;
 await assert.rejects(api.post(request()),/مخزن رمزگذاری‌شده فعال نیست/);
 assert.equal(journal.length,0);
 global.HesabyarVault.enabled=true;
});

test('fails closed if both commit and rollback flush fail',async()=>{
 flushImpl=async()=>{throw Error('vault unavailable')};
 await assert.rejects(api.post(request()),/بازگردانی پایدار ناموفق/);
 assert.equal(api.blocked,true);
 await assert.rejects(api.post(request({operationId:'op-002'})),/متوقف شده/);
});

