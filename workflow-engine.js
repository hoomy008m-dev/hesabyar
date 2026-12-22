/* Hesabyar generic workflow domain engine — phase A (pure domain logic).
 * No storage, UI, network, or accounting side effects. Integration is a later phase.
 */
(function(root,factory){
 'use strict';
 const api=factory();
 if(typeof module==='object'&&module.exports)module.exports=api;
 if(root)root.HesabyarWorkflow=api;
})(typeof globalThis!=='undefined'?globalThis:this,function(){
 'use strict';
 const STATUSES=Object.freeze(['pending','in_review','approved','rejected','cancelled','failed']);
 const DECISIONS=Object.freeze(['approve','reject']);
 const clone=value=>JSON.parse(JSON.stringify(value));
 const text=(value,max=160)=>typeof value==='string'?value.trim().slice(0,max):'';
 const fail=message=>{throw new Error(message)};
 const validId=value=>typeof value==='string'&&/^[A-Za-z0-9][A-Za-z0-9._:-]{0,99}$/.test(value);
 const validMoney=value=>Number.isSafeInteger(value)&&value>=0;
 function normalizeWorkflow(input){
  if(!input||typeof input!=='object'||Array.isArray(input))fail('تعریف گردش کار معتبر نیست.');
  const id=text(input.id,100),name=text(input.name,120),businessType=text(input.businessType,60)||'general';
  const version=input.version;
  if(!validId(id)||!name||!Number.isSafeInteger(version)||version<1)fail('شناسه، نام یا نسخه گردش کار معتبر نیست.');
  if(!Array.isArray(input.steps)||input.steps.length<1||input.steps.length>50)fail('گردش کار باید بین ۱ تا ۵۰ مرحله داشته باشد.');
  const seen=new Set();
  const steps=input.steps.map((raw,index)=>{
   if(!raw||typeof raw!=='object'||Array.isArray(raw))fail('ساختار مرحله گردش کار معتبر نیست.');
   const stepId=text(raw.id,100),label=text(raw.label,120),permission=text(raw.permission,100);
   if(!validId(stepId)||seen.has(stepId)||!label)fail('شناسه یا عنوان مرحله نامعتبر یا تکراری است.');
   seen.add(stepId);
   const roles=Array.isArray(raw.allowedRoles)?[...new Set(raw.allowedRoles.map(x=>text(x,60)).filter(Boolean))]:[];
   const minAmount=raw.minAmount===undefined?0:raw.minAmount,maxAmount=raw.maxAmount===undefined?Number.MAX_SAFE_INTEGER:raw.maxAmount;
   if(!validMoney(minAmount)||!validMoney(maxAmount)||maxAmount<minAmount)fail('حد نصاب مبلغ مرحله معتبر نیست.');
   return {id:stepId,label,permission,allowedRoles:roles,minAmount,maxAmount,allowRequester:raw.allowRequester===true};
  });
  return {id,name,version,businessType,trigger:text(input.trigger,100)||'manual',active:input.active!==false,steps};
 }
 function createInstance(workflowInput,request,options={}){
  const workflow=normalizeWorkflow(workflowInput);
  if(!workflow.active)fail('نسخه گردش کار غیرفعال است.');
  if(!request||typeof request!=='object')fail('درخواست گردش کار معتبر نیست.');
  const id=text(options.id,100),requesterId=text(request.requesterId,100),workspaceId=text(request.workspaceId,100),branchId=request.branchId?text(request.branchId,100):null;
  if(!validId(id)||!validId(requesterId)||!validId(workspaceId)||(branchId&&!validId(branchId)))fail('شناسه درخواست‌کننده یا فضای کاری معتبر نیست.');
  const amount=request.amount;
  if(!validMoney(amount))fail('مبلغ درخواست باید عدد صحیح امن و غیرمنفی باشد.');
  const now=options.now||new Date().toISOString();
  if(!Number.isFinite(Date.parse(now)))fail('زمان ایجاد درخواست معتبر نیست.');
  const payload=request.payload===undefined?{}:request.payload;
  if(!payload||typeof payload!=='object'||Array.isArray(payload))fail('اطلاعات درخواست باید یک شیء معتبر باشد.');
  const event={id:id+':event:0',type:'created',actorId:requesterId,at:now,stepId:null,details:{workflowId:workflow.id,workflowVersion:workflow.version},idempotencyKey:null};
  return {id,workflow:{id:workflow.id,name:workflow.name,version:workflow.version,businessType:workflow.businessType,steps:workflow.steps},requesterId,workspaceId,branchId,amount,payload:clone(payload),status:'pending',currentStepIndex:0,createdAt:now,updatedAt:now,events:[event],completedAt:null};
 }
 function actorCanAct(actor,step,instance){
  if(!actor||!validId(text(actor.id,100)))return false;
  if(String(actor.workspaceId||'')!==instance.workspaceId)return false;
  if((actor.branchId||null)!==(instance.branchId||null))return false;
  if(step.permission&&(!Array.isArray(actor.permissions)||!actor.permissions.includes(step.permission)))return false;
  if(step.allowedRoles.length&&(!Array.isArray(actor.roles)||!step.allowedRoles.some(role=>actor.roles.includes(role))))return false;
  return instance.amount>=step.minAmount&&instance.amount<=step.maxAmount;
 }
 function decide(instanceInput,input){
  if(!instanceInput||!input||typeof input!=='object')fail('اطلاعات تصمیم معتبر نیست.');
  const instance=clone(instanceInput);
  if(!STATUSES.includes(instance.status)||!Array.isArray(instance.events)||!Array.isArray(instance.workflow?.steps))fail('ساختار اجرای گردش کار نامعتبر است.');
  const actor=input.actor,decision=input.decision,now=input.now||new Date().toISOString(),key=text(input.idempotencyKey,120);
  if(!validId(key))fail('کلید جلوگیری از اجرای تکراری معتبر نیست.');
  if(instance.events.some(e=>e.idempotencyKey===key))return {instance:instanceInput,replayed:true};
  if(instance.status!=='pending'&&instance.status!=='in_review')fail('این درخواست دیگر قابل تصمیم‌گیری نیست.');
  if(!Number.isFinite(Date.parse(now)))fail('زمان تصمیم معتبر نیست.');
  if(!DECISIONS.includes(decision))fail('نوع تصمیم معتبر نیست.');
  const step=instance.workflow.steps[instance.currentStepIndex];
  if(!step)fail('مرحله فعال گردش کار پیدا نشد.');
  if(!actorCanAct(actor,step,instance))fail('کاربر مجوز یا محدوده دسترسی لازم برای این مرحله را ندارد.');
  if(actor.id===instance.requesterId&&!step.allowRequester)fail('درخواست‌کننده مجاز به تأیید درخواست خودش نیست.');
  const note=text(input.note,500),event={id:instance.id+':event:'+instance.events.length,type:decision,actorId:actor.id,at:now,stepId:step.id,details:{note},idempotencyKey:key};
  instance.events.push(event);instance.updatedAt=now;
  if(decision==='reject'){instance.status='rejected';instance.completedAt=now}
  else if(instance.currentStepIndex===instance.workflow.steps.length-1){instance.status='approved';instance.completedAt=now}
  else{instance.currentStepIndex++;instance.status='in_review'}
  return {instance,replayed:false};
 }
 function cancel(instanceInput,input){
  if(!instanceInput||!input||!input.actor)fail('درخواست لغو معتبر نیست.');
  const instance=clone(instanceInput),actor=input.actor,now=input.now||new Date().toISOString(),key=text(input.idempotencyKey,120);
  if(instance.events.some(e=>e.idempotencyKey===key&&key))return {instance:instanceInput,replayed:true};
  if(!validId(key)||!Number.isFinite(Date.parse(now)))fail('کلید یا زمان لغو معتبر نیست.');
  if(!['pending','in_review'].includes(instance.status))fail('فقط درخواست باز قابل لغو است.');
  if(actor.id!==instance.requesterId&&!(Array.isArray(actor.permissions)&&actor.permissions.includes('workflow.cancel')))fail('مجوز لغو این درخواست را ندارید.');
  if(actor.workspaceId!==instance.workspaceId||(actor.branchId||null)!==(instance.branchId||null))fail('فضای کاری یا شعبه کاربر با درخواست همخوانی ندارد.');
  instance.events.push({id:instance.id+':event:'+instance.events.length,type:'cancelled',actorId:actor.id,at:now,stepId:null,details:{note:text(input.note,500)},idempotencyKey:key});
  instance.status='cancelled';instance.updatedAt=now;instance.completedAt=now;
  return {instance,replayed:false};
 }
 function findByIdempotency(records,key){
  if(!Array.isArray(records)||!validId(key))fail('فهرست اجراها یا کلید جلوگیری از تکرار معتبر نیست.');
  return records.find(x=>x&&x.idempotencyKey===key)||null;
 }
 return Object.freeze({STATUSES,normalizeWorkflow,createInstance,decide,cancel,findByIdempotency});
});
