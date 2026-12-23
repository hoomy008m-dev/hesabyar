'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const storage=new Map();
let journal=[],accounts=[],flushImpl,recoveryRequired=false,costCenters=[],projects=[],branches=[];
const V=require('../module-vouchers.js');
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
global.HesabyarVault={enabled:true,async flush(){if(this.enabled===false)return;return flushImpl()}};
global.HesabyarBusiness={
 normalizeDimensions({branchId=null,costCenterId=null,projectId=null}={}){
  const branch=branchId&&branches.find(x=>x.id===branchId&&x.active!==false);
  const project=projectId&&projects.find(x=>x.id===projectId&&x.active!==false);
  if(branchId&&!branch)throw Error('شعبه انتخاب‌شده معتبر یا فعال نیست.');
  if(projectId&&!project)throw Error('پروژه انتخاب‌شده معتبر یا فعال نیست.');
  if(costCenterId&&!costCenters.some(x=>x.id===costCenterId&&x.active!==false))throw Error('مرکز هزینه انتخاب‌شده معتبر یا فعال نیست.');
  if(project?.costCenterId&&costCenterId&&project.costCenterId!==costCenterId)throw Error('مرکز هزینه با پروژه همخوانی ندارد.');
  const result={costCenterId:costCenterId||(project?.costCenterId||null),projectId:projectId||null};
  if(branchId)result.branchId=branchId;
  return result;
 },
 getRecoveryStatus(){return {required:recoveryRequired}},
 async commitExternalVoucher(voucher){
  if(recoveryRequired){const error=Error('بازیابی لازم است');error.code='HESABYAR_RECOVERY_REQUIRED';throw error}
  const previous=journal.slice();
  try{
   journal=[...previous,voucher];storage.set('journal',JSON.stringify(journal));
   if(typeof global.HesabyarVault.flush==='function')await global.HesabyarVault.flush();
   return {status:'posted',voucher};
  }catch(error){
   try{
    journal=previous;storage.set('journal',JSON.stringify(journal));
    if(typeof global.HesabyarVault.flush==='function')await global.HesabyarVault.flush();
   }catch(rollbackError){
    recoveryRequired=true;
    storage.set('hesabyar_business_recovery_required_v1',JSON.stringify({required:true,source:'test'}));
    const failure=Error('ثبت مالی یا بازگردانی پایدار ناموفق است');failure.code='HESABYAR_RECOVERY_REQUIRED';failure.cause=error;failure.rollbackError=rollbackError;throw failure;
   }
   throw error;
  }
 }
};
let api=require('../financial-posting.js');
function reset(){
 storage.clear();journal=[];recoveryRequired=false;costCenters=[];projects=[];branches=[];global.HesabyarVault.enabled=true;accounts=[
  {code:'1001',name:'صندوق',type:'asset'},
  {code:'1101',name:'دریافتنی',type:'asset'},
  {code:'1103',name:'حسن‌انجام‌کار دریافتنی',type:'asset'},
  {code:'2202',name:'مالیات بر ارزش افزوده فروش',type:'liability'},
  {code:'2301',name:'پیش‌دریافت از مشتریان',type:'liability'},
  {code:'4001',name:'فروش',type:'revenue'},
  {code:'5001',name:'هزینه',type:'expense'}
 ];
 flushImpl=async()=>{};
 delete require.cache[require.resolve('../financial-posting.js')];api=require('../financial-posting.js');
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

test('delegates writes to the atomic business API rather than replacing the ledger directly',async()=>{
 const original=global.HesabyarLedgerState.replaceJournalEntries;
 global.HesabyarLedgerState.replaceJournalEntries=()=>{throw Error('unsafe direct ledger replacement')};
 try{
  const result=await api.post(request());
  assert.equal(result.status,'posted');
  assert.equal(journal.length,1);
 }finally{global.HesabyarLedgerState.replaceJournalEntries=original}
});
test('supports posting when vault encryption is inactive and flush is a safe no-op',async()=>{
 global.HesabyarVault.enabled=false;
 const result=await api.post(request());
 assert.equal(result.status,'posted');
 assert.equal(journal.length,1);
});

test('validates active cost centers and projects and inherits dimensions onto each line',async()=>{
 const center={id:'cc-1',name:'مرکز یک',active:true};costCenters=[center];
 const project={id:'pr-1',name:'پروژه یک',costCenterId:center.id,active:true};projects=[project];
 const result=await api.post(request({dimensions:{projectId:project.id},lines:[
  {accountCode:'1001',debit:125000,credit:0},
  {accountCode:'4001',debit:0,credit:125000,costCenterId:center.id}
 ]}));
 assert.equal(result.status,'posted');
 assert.equal(journal[0].costCenterId,center.id);
 assert.equal(journal[0].projectId,project.id);
 assert.equal(journal[0].lines[0].costCenterId,center.id);
 assert.equal(journal[0].lines[0].projectId,project.id);
 assert.equal(journal[0].lines[1].costCenterId,center.id);
});
test('rejects inactive or unknown financial dimensions',async()=>{
 await assert.rejects(api.post(request({dimensions:{costCenterId:'missing'}})),/مرکز هزینه/);
 costCenters=[{id:'cc-off',active:false}];
 await assert.rejects(api.post(request({dimensions:{costCenterId:'cc-off'}})),/مرکز هزینه/);
});
test('honors the shared recovery-required marker and unlocks after verified recovery',async()=>{
 recoveryRequired=true;
 await assert.rejects(api.post(request()),/بازیابی مخزن/);
 assert.equal(journal.length,0);
 recoveryRequired=false;
 const result=await api.post(request());
 assert.equal(result.status,'posted');
 assert.equal(journal.length,1);
});

test('uses Web Locks to serialize financial posts across tabs when supported',async()=>{
 const previous=Object.getOwnPropertyDescriptor(global,'navigator');let calls=0;
 Object.defineProperty(global,'navigator',{configurable:true,value:{locks:{async request(name,options,callback){calls++;assert.equal(name,'hesabyar-financial-posting');assert.equal(options.mode,'exclusive');return callback()}}}});
 try{
  const result=await api.post(request());
  assert.equal(result.status,'posted');
  assert.equal(calls,1);
 }finally{
  if(previous)Object.defineProperty(global,'navigator',previous);else delete global.navigator;
 }
});
test('fails closed if both commit and rollback flush fail',async()=>{
 flushImpl=async()=>{throw Error('vault unavailable')};
 await assert.rejects(api.post(request()),/بازگردانی پایدار ناموفق/);
 assert.equal(api.blocked,true);
 await assert.rejects(api.post(request({operationId:'op-002'})),/متوقف شده/);
});


test('industry voucher adapters post balanced contracting vouchers through the central engine with a branch dimension',async()=>{
 branches=[{id:'branch-contract-1',name:'شعبه قرارداد',active:true}];
 const voucher=V.progressStatementVoucher({number:1,work:400000,tax:40000,advanceRecovery:40000,retention:20000,net:380000});
 const input=V.toPostingRequest(voucher,{operationId:'contract-statement-1',source:'contracting.progress-statement',sourceId:'contract-1/statement-1',occurredOn:'2026-12-22',dimensions:{branchId:'branch-contract-1'}});
 const result=await api.post(input);
 assert.equal(result.status,'posted');
 const saved=journal[0];
 assert.equal(saved.branchId,'branch-contract-1');
 assert.ok(saved.lines.every(line=>line.branchId==='branch-contract-1'));
 assert.equal(saved.lines.find(line=>line.accountCode==='2202').credit,40000);
 assert.equal(saved.lines.find(line=>line.accountCode==='2301').debit,40000);
 assert.equal(saved.lines.find(line=>line.accountCode==='1103').debit,20000);
 assert.equal(saved.lines.reduce((n,line)=>n+line.debit,0),saved.lines.reduce((n,line)=>n+line.credit,0));
});

test('central posting rejects inactive branch dimensions before writing a voucher',async()=>{
 branches=[{id:'branch-inactive',active:false}];
 const input=request({dimensions:{branchId:'branch-inactive'}});
 await assert.rejects(api.post(input),/شعبه/);
 assert.equal(journal.length,0);
});
