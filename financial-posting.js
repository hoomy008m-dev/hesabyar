/* HesabYar unified financial posting service.
 * Loaded after app-core.js and business-operations.js.
 * Amounts remain in the application's stored base unit; no implicit conversion.
 */
(function(root){
 'use strict';
 const MAX_LINES=500,MAX_TEXT=240;
 let blocked=false,queue=Promise.resolve();
 const plain=o=>!!o&&typeof o==='object'&&!Array.isArray(o)&&(Object.getPrototypeOf(o)===Object.prototype||Object.getPrototypeOf(o)===null);
 const text=(v,max,label)=>{if(typeof v!=='string')throw Error(label+' باید متن باشد.');const s=v.trim();if(!s||s.length>max)throw Error(label+' خالی یا بیش از حد مجاز است.');return s};
 const isoDate=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v+'T12:00:00Z'))&&new Date(v+'T12:00:00Z').toISOString().slice(0,10)===v;
 function stable(value){
  if(Array.isArray(value))return '['+value.map(stable).join(',')+']';
  if(value&&typeof value==='object')return '{'+Object.keys(value).sort().map(k=>JSON.stringify(k)+':'+stable(value[k])).join(',')+'}';
  return JSON.stringify(value);
 }
 function normalize(request){
  if(!plain(request))throw Error('درخواست ثبت مالی باید یک شیء معتبر باشد.');
  const allowed=['operationId','source','sourceId','occurredOn','description','lines','dimensions'];
  if(Object.keys(request).some(k=>!allowed.includes(k)||['__proto__','prototype','constructor'].includes(k)))throw Error('درخواست شامل فیلد ناشناخته است.');
  const operationId=text(request.operationId,100,'شناسه عملیات');
  const source=text(request.source,80,'منشأ عملیات');
  const sourceId=text(request.sourceId,120,'شناسه رکورد مبدأ');
  const occurredOn=request.occurredOn;
  if(!isoDate(occurredOn))throw Error('تاریخ ثبت باید تاریخ میلادی معتبر با قالب YYYY-MM-DD باشد.');
  const description=text(request.description,MAX_TEXT,'شرح سند');
  if(!Array.isArray(request.lines)||request.lines.length<2||request.lines.length>MAX_LINES)throw Error('سند باید بین ۲ تا ۵۰۰ ردیف معتبر داشته باشد.');
  const business=root.HesabyarBusiness;
  if(!business||typeof business.normalizeDimensions!=='function')throw Error('اعتبارسنجی شعبه، مرکز هزینه و پروژه در دسترس نیست.');
  const dimensions=request.dimensions===undefined?{}:request.dimensions;
  if(!plain(dimensions)||Object.keys(dimensions).some(k=>!['branchId','costCenterId','projectId'].includes(k)))throw Error('ابعاد مالی ساختار معتبری ندارند.');
  const cleanDimensions=business.normalizeDimensions({branchId:dimensions.branchId??null,costCenterId:dimensions.costCenterId??null,projectId:dimensions.projectId??null});
  const lines=request.lines.map((line,index)=>{
   if(!plain(line)||Object.keys(line).some(k=>!['accountCode','debit','credit','branchId','costCenterId','projectId'].includes(k)))throw Error('ساختار ردیف '+(index+1)+' معتبر نیست.');
   const accountCode=text(line.accountCode,20,'کد حساب');
   if(!/^\d{3,12}$/.test(accountCode))throw Error('کد حساب ردیف '+(index+1)+' معتبر نیست.');
   const debit=line.debit===undefined?0:line.debit,credit=line.credit===undefined?0:line.credit;
   if(!Number.isSafeInteger(debit)||debit<0||!Number.isSafeInteger(credit)||credit<0||((debit>0)===(credit>0)))throw Error('هر ردیف باید فقط یک مبلغ بدهکار یا بستانکار صحیح و امن داشته باشد.');
   const row={accountCode,debit,credit};
   const lineDimensions=business.normalizeDimensions({branchId:line.branchId??cleanDimensions.branchId,costCenterId:line.costCenterId??cleanDimensions.costCenterId,projectId:line.projectId??cleanDimensions.projectId});
   if(lineDimensions.branchId)row.branchId=lineDimensions.branchId;
   if(lineDimensions.costCenterId)row.costCenterId=lineDimensions.costCenterId;
   if(lineDimensions.projectId)row.projectId=lineDimensions.projectId;
   return row;
  });
  const accounts=root.HesabyarLedgerState?.getChartAccounts?.();
  if(!Array.isArray(accounts))throw Error('کدینگ حساب‌ها در هسته حساب‌یار در دسترس نیست.');
  for(const line of lines){const account=accounts.find(a=>a&&String(a.code)===line.accountCode&&a.active!==false);if(!account)throw Error('کد حساب '+line.accountCode+' وجود ندارد یا غیرفعال است.');}
  const money=root.HesabyarMoney;
  if(!money||typeof money.sum!=='function')throw Error('موتور محاسبات امن مبلغ بارگذاری نشده است.');
  const debit=money.sum(lines.map(x=>x.debit)),credit=money.sum(lines.map(x=>x.credit));
  if(debit<=0||debit!==credit)throw Error('جمع بدهکار و بستانکار سند باید برابر و بزرگ‌تر از صفر باشد.');
  return {operationId,source,sourceId,occurredOn,description,dimensions:cleanDimensions,lines,debit,credit};
 }
 function nextId(rows){
  const used=new Set(rows.map(x=>Number(x&&x.id)).filter(Number.isSafeInteger));
  let id=Math.max(Date.now(),1);
  while(used.has(id)){id++;if(!Number.isSafeInteger(id))throw Error('تولید شناسه سند ممکن نیست.');}
  return id;
 }
 async function postNow(request){
  const business=root.HesabyarBusiness,ledger=root.HesabyarLedgerState;
  if(!business||typeof business.commitExternalVoucher!=='function'||typeof business.getRecoveryStatus!=='function'||!ledger||typeof ledger.getJournalEntries!=='function')throw Error('مسیر ثبت اتمیک سند یا سرویس دفتر کل آماده نیست.');
  const recovery=business.getRecoveryStatus();
  if(recovery.required){blocked=true;throw Error('ثبت مالی به‌دلیل نیاز به بازیابی مخزن متوقف شده است.')}
  if(blocked)blocked=false;
  const normalized=normalize(request);
  const key=stable([normalized.source,normalized.sourceId,normalized.operationId]);
  const sourceKey='financial-posting:'+key;
  const fingerprint=stable(normalized);
  const current=ledger.getJournalEntries();
  if(!Array.isArray(current))throw Error('دفتر کل ساختار معتبر ندارد.');
  const existing=current.find(v=>v&&(v.posting?.key===key||v.sourceKey===sourceKey));
  if(existing){
   if(existing.posting?.version===1&&existing.posting.fingerprint===fingerprint)return {status:'already_posted',voucherId:existing.id,sourceKey};
   return {status:'conflict',voucherId:existing.id,sourceKey};
  }
  const id=nextId(current),voucher={
   id,date:normalized.occurredOn,ref:'GL-'+String(id),description:normalized.description,
   lines:normalized.lines.map(x=>({...x})),branchId:normalized.dimensions.branchId||null,costCenterId:normalized.dimensions.costCenterId||null,projectId:normalized.dimensions.projectId||null,sourceKey,status:'posted',
   posting:{version:1,key,fingerprint,operationId:normalized.operationId,source:normalized.source,sourceId:normalized.sourceId},
   createdAt:new Date().toISOString()
  };
  try{
   const result=await business.commitExternalVoucher(voucher);
   if(business.getRecoveryStatus().required)blocked=true;
   const committed=result&&result.voucher;
   return {status:result?.status==='already_posted'?'already_posted':'posted',voucherId:committed?.id??id,sourceKey};
  }catch(error){
   if(error?.code==='HESABYAR_RECOVERY_REQUIRED'||business.getRecoveryStatus().required)blocked=true;
   throw error;
  }
 }
 function post(request){const task=queue.catch(()=>{}).then(()=>{const locks=root.navigator?.locks;if(locks&&typeof locks.request==='function')return locks.request('hesabyar-financial-posting',{mode:'exclusive'},()=>postNow(request));return postNow(request)});queue=task.catch(()=>{});return task;}
 const api=Object.freeze({post,get blocked(){return blocked},version:'1.0.0'});
 root.HesabyarFinancialPosting=api;
 if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
