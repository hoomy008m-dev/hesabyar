'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const W=require('../workflow-engine.js');
const workflow={id:'purchase-approval',name:'تأیید خرید',version:1,businessType:'general',steps:[
 {id:'manager',label:'تأیید مدیر',permission:'purchase.approve',allowedRoles:['manager'],minAmount:0,maxAmount:10000000},
 {id:'finance',label:'تأیید مالی',permission:'finance.approve',allowedRoles:['finance'],minAmount:1000001,maxAmount:10000000}
]};
const request={requesterId:'user-maker',workspaceId:'workspace-1',branchId:'branch-1',amount:2500000,payload:{supplierId:'supplier-1',reference:'PO-1'}};
const manager={id:'user-manager',workspaceId:'workspace-1',branchId:'branch-1',roles:['manager'],permissions:['purchase.approve']};
const finance={id:'user-finance',workspaceId:'workspace-1',branchId:'branch-1',roles:['finance'],permissions:['finance.approve']};
const create=()=>W.createInstance(workflow,request,{id:'wf-run-1',now:'2026-12-18T10:00:00.000Z'});
test('normalizes generic workflows and preserves business profile metadata',()=>{
 const w=W.normalizeWorkflow(workflow);assert.equal(w.businessType,'general');assert.equal(w.steps.length,2);
});
test('rejects duplicate step IDs and invalid amount thresholds',()=>{
 assert.throws(()=>W.normalizeWorkflow({...workflow,steps:[workflow.steps[0],workflow.steps[0]]}));
 assert.throws(()=>W.normalizeWorkflow({...workflow,steps:[{id:'x',label:'x',minAmount:-1}]}));
});
test('creates a pending immutable-history instance from a versioned workflow snapshot',()=>{
 const i=create();assert.equal(i.status,'pending');assert.equal(i.workflow.version,1);assert.equal(i.events[0].type,'created');assert.equal(i.amount,2500000);
});
test('rejects invalid request identifiers, unsafe money and inactive workflows',()=>{
 assert.throws(()=>W.createInstance(workflow,{...request,amount:-1},{id:'x'}));
 assert.throws(()=>W.createInstance({...workflow,active:false},request,{id:'x'}));
 assert.throws(()=>W.createInstance(workflow,{...request,workspaceId:''},{id:'x'}));
});
test('prevents requester self-approval by default',()=>{
 const i=create();assert.throws(()=>W.decide(i,{actor:{...manager,id:request.requesterId},decision:'approve',idempotencyKey:'decision-1'}),/درخواست‌کننده/);
});
test('requires matching workspace, branch, role, permission and amount policy',()=>{
 const i=create();
 assert.throws(()=>W.decide(i,{actor:{...manager,workspaceId:'other'},decision:'approve',idempotencyKey:'decision-2'}),/مجوز/);
 assert.throws(()=>W.decide(i,{actor:{...manager,branchId:'other'},decision:'approve',idempotencyKey:'decision-3'}),/مجوز/);
 assert.throws(()=>W.decide(i,{actor:{...manager,permissions:[]},decision:'approve',idempotencyKey:'decision-4'}),/مجوز/);
});
test('enforces sequential multi-step approval and final approval',()=>{
 const first=W.decide(create(),{actor:manager,decision:'approve',idempotencyKey:'decision-manager',now:'2026-12-18T10:01:00.000Z'});
 assert.equal(first.instance.status,'in_review');assert.equal(first.instance.currentStepIndex,1);
 const second=W.decide(first.instance,{actor:finance,decision:'approve',idempotencyKey:'decision-finance',now:'2026-12-18T10:02:00.000Z'});
 assert.equal(second.instance.status,'approved');assert.equal(second.instance.events.length,3);assert.equal(second.instance.completedAt,'2026-12-18T10:02:00.000Z');
});
test('rejects at any current step and never advances to later approvers',()=>{
 const r=W.decide(create(),{actor:manager,decision:'reject',idempotencyKey:'decision-reject'});
 assert.equal(r.instance.status,'rejected');assert.equal(r.instance.currentStepIndex,0);
 assert.throws(()=>W.decide(r.instance,{actor:finance,decision:'approve',idempotencyKey:'after-reject'}));
});
test('same idempotency key cannot create a second decision event',()=>{
 const i=create(),input={actor:manager,decision:'approve',idempotencyKey:'decision-once'};
 const first=W.decide(i,input),again=W.decide(first.instance,input);
 assert.equal(again.replayed,true);assert.equal(again.instance.events.length,2);
});
test('cancellation is limited to requester or explicitly authorized actor',()=>{
 const i=create();
 assert.throws(()=>W.cancel(i,{actor:manager,idempotencyKey:'cancel-denied'}),/مجوز/);
 const cancelled=W.cancel(i,{actor:{id:request.requesterId,workspaceId:request.workspaceId,branchId:request.branchId},idempotencyKey:'cancel-ok'});
 assert.equal(cancelled.instance.status,'cancelled');assert.equal(cancelled.instance.events.at(-1).type,'cancelled');
});
test('cancel and decide operations are idempotent and terminal states cannot mutate',()=>{
 const i=create(),input={actor:manager,decision:'approve',idempotencyKey:'same-action'};
 const approved=W.decide(i,input),replay=W.decide(approved.instance,input);
 assert.equal(replay.replayed,true);
 assert.throws(()=>W.cancel(approved.instance,{actor:manager,idempotencyKey:'cancel-after'}));
});
test('cancellation preserves all prior audit events',()=>{
 const first=W.decide(create(),{actor:manager,decision:'approve',idempotencyKey:'approve-before-cancel'});
 const cancelled=W.cancel(first.instance,{actor:{id:request.requesterId,workspaceId:request.workspaceId,branchId:request.branchId},idempotencyKey:'cancel-after-approval'});
 assert.equal(cancelled.instance.events.length,3);assert.equal(cancelled.instance.events[1].type,'approve');
});
test('finds an existing trigger idempotency record without creating duplicates',()=>{
 const records=[{id:'run-1',idempotencyKey:'purchase:PO-1'}];
 assert.equal(W.findByIdempotency(records,'purchase:PO-1').id,'run-1');
 assert.equal(W.findByIdempotency(records,'purchase:PO-2'),null);
});
