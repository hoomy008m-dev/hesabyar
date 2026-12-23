/* Durable workflow snapshots on the encrypted Hesabyar vault. */
(function(root,factory){
 'use strict';
 const api=factory(root);
 if(typeof module==='object'&&module.exports)module.exports=api;
 if(root)root.HesabyarWorkflowPersistence=api;
})(typeof globalThis!=='undefined'?globalThis:this,function(root){
 'use strict';
 const KEY='hesabyar_workflow_instances_v1',MAX_ROWS=5000;
 const clone=value=>JSON.parse(JSON.stringify(value));
 const plain=value=>!!value&&typeof value==='object'&&!Array.isArray(value);
 const stable=value=>{
  if(Array.isArray(value))return '['+value.map(stable).join(',')+']';
  if(plain(value))return '{'+Object.keys(value).sort().map(key=>JSON.stringify(key)+':'+stable(value[key])).join(',')+'}';
  const encoded=JSON.stringify(value);
  if(encoded===undefined)throw Error('محتوای گردش‌کار قابل اثرانگشت‌سازی نیست.');
  return encoded;
 };
 const validId=value=>typeof value==='string'&&/^[A-Za-z0-9][A-Za-z0-9._:-]{0,99}$/.test(value);
 function engine(){const value=root.HesabyarWorkflow;if(!value||typeof value.createInstance!=='function'||typeof value.decide!=='function'||typeof value.cancel!=='function')throw Error('موتور گردش‌کار بارگذاری نشده است.');return value}
 function vault(){const value=root.HesabyarVault;if(!value||typeof value.withSharedBusinessOperation!=='function'||typeof value.flush!=='function')throw Error('مخزن امن و قفل عملیات مشترک در دسترس نیست.');return value}
 function readRows(){
  const raw=root.localStorage?.getItem(KEY);
  if(raw===null||raw===undefined)return [];
  let rows;try{rows=JSON.parse(raw)}catch{throw Error('سوابق گردش‌کار آسیب دیده‌اند؛ ثبت و تغییر جدید متوقف شد.')}
  if(!Array.isArray(rows)||rows.length>MAX_ROWS)throw Error('ساختار یا تعداد سوابق گردش‌کار معتبر نیست.');
  const seen=new Set();
  for(const row of rows){
   if(!plain(row)||!validId(row.workflowId)||row.id!==row.workflowId||typeof row.requestKey!=='string'||typeof row.requestHash!=='string'||!plain(row.instance)||row.instance.id!==row.workflowId||!Array.isArray(row.instance.events)||!Number.isFinite(Date.parse(row.recordedAt)))throw Error('یکی از سوابق گردش‌کار ساختار معتبری ندارد.');
   if(seen.has(row.requestKey))throw Error('شناسه عملیات تکراری در سوابق گردش‌کار پیدا شد.');
   seen.add(row.requestKey);
  }
  return rows;
 }
 function latest(rows,id){for(let i=rows.length-1;i>=0;i--)if(rows[i].workflowId===id)return rows[i];return null}
 function assertAppendOnly(prior,next){
  if(!prior){if(next.events.length!==1||next.events[0].type!=='created')throw Error('گردش‌کار جدید باید فقط با رویداد ایجاد آغاز شود.');return}
  const before=prior.instance,immutable=['workflow','requesterId','workspaceId','branchId','amount','payload'];
  for(const key of immutable)if(stable(before[key])!==stable(next[key]))throw Error('اطلاعات پایه گردش‌کار پس از ایجاد قابل تغییر نیست.');
  if(next.events.length!==before.events.length+1||before.events.some((event,index)=>stable(event)!==stable(next.events[index])))throw Error('تاریخچه گردش‌کار فقط به‌صورت الحاقی قابل تغییر است.');
 }
 async function digest(value){
  const subtle=root.crypto?.subtle;
  if(!subtle||typeof subtle.digest!=='function')throw Error('رمزنگاری لازم برای شناسه امن عملیات در دسترس نیست.');
  const bytes=new TextEncoder().encode(value),hash=new Uint8Array(await subtle.digest('SHA-256',bytes));
  return Array.from(hash,x=>x.toString(16).padStart(2,'0')).join('');
 }
 async function runOperation(workflowId,action,idempotencyKey,payload,work){
  if(!validId(workflowId)||!validId(idempotencyKey))throw Error('شناسه گردش‌کار یا کلید جلوگیری از تکرار معتبر نیست.');
  const identity=await digest(stable([workflowId,action,idempotencyKey]));
  const requestKey='workflow:'+identity,requestHash=stable(payload),store=vault();
  const result=await store.withSharedBusinessOperation({
   draftId:identity,operation:'workflow',requestKey,requestHash,collectionKey:KEY
  },async()=>{
   const rows=readRows(),prior=latest(rows,workflowId);
   const instance=await work(prior?clone(prior.instance):null,rows);
   if(!plain(instance)||instance.id!==workflowId||!Array.isArray(instance.events))throw Error('نتیجه اجرای گردش‌کار ساختار معتبری ندارد.');
   assertAppendOnly(prior,instance);
   if(rows.length>=MAX_ROWS)throw Error('ظرفیت تاریخچه گردش‌کار تکمیل شده است؛ ابتدا سیاست بایگانی امن تعریف شود.');
   const row={id:workflowId,workflowId,requestKey,requestHash,instance:clone(instance),recordedAt:new Date().toISOString()};
   root.localStorage.setItem(KEY,JSON.stringify([...rows,row]));
   return row;
  });
  const row=result?.result||result?.value;
  if(!row||row.workflowId!==workflowId||!row.instance)throw Error('ذخیره یا بازیابی گردش‌کار قابل تأیید نیست.');
  return clone(row.instance);
 }
 function get(workflowId){
  if(!validId(workflowId))throw Error('شناسه گردش‌کار معتبر نیست.');
  const row=latest(readRows(),workflowId);return row?clone(row.instance):null;
 }
 function list(){
  const rows=readRows(),latestById=new Map();
  for(const row of rows)latestById.set(row.workflowId,row);
  return [...latestById.values()].map(row=>clone(row.instance));
 }
 function history(workflowId){
  if(!validId(workflowId))throw Error('شناسه گردش‌کار معتبر نیست.');
  return readRows().filter(row=>row.workflowId===workflowId).map(row=>clone(row));
 }
 async function create(workflowInput,request,options={}){
  const workflowId=String(options.id||''),idempotencyKey=String(options.idempotencyKey||'');
  const payload={action:'create',workflow:workflowInput,request,options:{id:workflowId,now:options.now||null}};
  return runOperation(workflowId,'create',idempotencyKey,payload,prior=>{
   if(prior)throw Error('این شناسه گردش‌کار قبلاً استفاده شده است.');
   return engine().createInstance(workflowInput,request,{id:workflowId,now:options.now});
  });
 }
 async function decide(workflowId,input){
  if(!plain(input))throw Error('اطلاعات تصمیم گردش‌کار معتبر نیست.');
  const key=String(input.idempotencyKey||''),payload={action:'decide',workflowId,input};
  return runOperation(workflowId,'decide',key,payload,prior=>{
   if(!prior)throw Error('گردش‌کار موردنظر پیدا نشد.');
   return engine().decide(prior,input).instance;
  });
 }
 async function cancel(workflowId,input){
  if(!plain(input))throw Error('اطلاعات لغو گردش‌کار معتبر نیست.');
  const key=String(input.idempotencyKey||''),payload={action:'cancel',workflowId,input};
  return runOperation(workflowId,'cancel',key,payload,prior=>{
   if(!prior)throw Error('گردش‌کار موردنظر پیدا نشد.');
   return engine().cancel(prior,input).instance;
  });
 }
 return Object.freeze({KEY,MAX_ROWS,create,get,list,history,decide,cancel,version:'1.0.0'});
});
