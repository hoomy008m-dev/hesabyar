'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const W=require('../workflow-engine.js');
const store=new Map();
global.localStorage={
 getItem(key){return store.has(key)?store.get(key):null},
 setItem(key,value){store.set(key,String(value))},
 removeItem(key){store.delete(key)}
};
let queue=Promise.resolve();
global.HesabyarVault={
 async flush(){},
 withSharedBusinessOperation(options,work){
  const task=queue.catch(()=>{}).then(async()=>{
   const rows=JSON.parse(global.localStorage.getItem(options.collectionKey)||'[]');
   const prior=rows.find(row=>row.requestKey===options.requestKey);
   if(prior){
    if(prior.requestHash!==options.requestHash)throw Error('شناسه عملیات قبلاً با اطلاعات متفاوت استفاده شده است.');
    return {result:prior,recovered:true};
   }
   const value=await work();
   await this.flush();
   const saved=JSON.parse(global.localStorage.getItem(options.collectionKey)||'[]').find(row=>row.requestKey===options.requestKey);
   if(!saved||saved.requestHash!==options.requestHash)throw Error('ذخیره عملیات تأیید نشد.');
   return {result:saved,value,recovered:false};
  });
  queue=task.catch(()=>{});
  return task;
 }
};
const P=require('../workflow-persistence.js');
const workflow={id:'purchase-approval',name:'تأیید خرید',version:1,businessType:'general',steps:[
 {id:'manager',label:'تأیید مدیر',permission:'purchase.approve',allowedRoles:['manager'],minAmount:0,maxAmount:10000000},
 {id:'finance',label:'تأیید مالی',permission:'finance.approve',allowedRoles:['finance'],minAmount:1000001,maxAmount:10000000}
]};
const request={requesterId:'user-maker',workspaceId:'workspace-1',branchId:'branch-1',amount:2500000,payload:{supplierId:'supplier-1',reference:'PO-1'}};
const manager={id:'user-manager',workspaceId:'workspace-1',branchId:'branch-1',roles:['manager'],permissions:['purchase.approve']};
const finance={id:'user-finance',workspaceId:'workspace-1',branchId:'branch-1',roles:['finance'],permissions:['finance.approve']};
const reset=()=>{store.clear();queue=Promise.resolve()};
test('persists creation and each decision as append-only encrypted-vault snapshots',async()=>{
 reset();
 const created=await P.create(workflow,request,{id:'wf-run-1',idempotencyKey:'create-once',now:'2026-12-18T10:00:00.000Z'});
 assert.equal(created.status,'pending');
 const first=await P.decide('wf-run-1',{actor:manager,decision:'approve',idempotencyKey:'manager-once',now:'2026-12-18T10:01:00.000Z'});
 assert.equal(first.status,'in_review');
 const second=await P.decide('wf-run-1',{actor:finance,decision:'approve',idempotencyKey:'finance-once',now:'2026-12-18T10:02:00.000Z'});
 assert.equal(second.status,'approved');
 assert.equal(P.history('wf-run-1').length,3);
 assert.deepEqual(P.history('wf-run-1').map(row=>row.instance.events.length),[1,2,3]);
 assert.equal(P.get('wf-run-1').status,'approved');
});
test('replays the same idempotency key without appending another snapshot',async()=>{
 reset();
 await P.create(workflow,request,{id:'wf-run-2',idempotencyKey:'create-once'});
 const input={actor:manager,decision:'approve',idempotencyKey:'manager-once'};
 const first=await P.decide('wf-run-2',input),again=await P.decide('wf-run-2',input);
 assert.deepEqual(again,first);
 assert.equal(P.history('wf-run-2').length,2);
});
test('rejects reuse of an idempotency key with changed content',async()=>{
 reset();
 await P.create(workflow,request,{id:'wf-run-3',idempotencyKey:'create-once'});
 const input={actor:manager,decision:'approve',idempotencyKey:'manager-once'};
 await P.decide('wf-run-3',input);
 await assert.rejects(P.decide('wf-run-3',{...input,note:'changed'}),/متفاوت/);
 assert.equal(P.history('wf-run-3').length,2);
});
test('rejects unauthorized decisions without appending history',async()=>{
 reset();
 await P.create(workflow,request,{id:'wf-run-4',idempotencyKey:'create-once'});
 await assert.rejects(P.decide('wf-run-4',{actor:{...manager,workspaceId:'other'},decision:'approve',idempotencyKey:'denied-once'}),/مجوز/);
 assert.equal(P.history('wf-run-4').length,1);
});
test('rejects duplicate workflow IDs and malformed persisted rows fail closed',async()=>{
 reset();
 await P.create(workflow,request,{id:'wf-run-5',idempotencyKey:'create-once'});
 await assert.rejects(P.create(workflow,request,{id:'wf-run-5',idempotencyKey:'create-again'}),/قبلاً استفاده/);
 store.set(P.KEY,'{broken');
 assert.throws(()=>P.list(),/آسیب/);
});
test('serializes simultaneous decisions and retains both audit events',async()=>{
 reset();
 await P.create(workflow,request,{id:'wf-run-6',idempotencyKey:'create-once'});
 const [first,second]=await Promise.all([
  P.decide('wf-run-6',{actor:manager,decision:'approve',idempotencyKey:'manager-once'}),
  P.decide('wf-run-6',{actor:finance,decision:'approve',idempotencyKey:'finance-once'})
 ]);
 assert.equal(P.history('wf-run-6').length,3);
 assert.equal(P.get('wf-run-6').status,'approved');
 assert.equal(P.get('wf-run-6').events.length,3);
});
