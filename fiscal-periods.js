/* Hesabyar fiscal-period control.
 * ISO bounds are authoritative; yearCode is the Jalali display label.
 * All persisted data uses the encrypted HesabYar storage namespace.
 */
(function(root){
'use strict';
const KEY='hesabyar_fiscal_periods_v1';
const DATE=/^\d{4}-\d{2}-\d{2}$/;
const storage=()=>root.localStorage||globalThis.localStorage;
const validDate=value=>{
 if(typeof value!=='string'||!DATE.test(value))return false;
 const [y,m,d]=value.split('-').map(Number),x=new Date(Date.UTC(y,m-1,d));
 return x.getUTCFullYear()===y&&x.getUTCMonth()===m-1&&x.getUTCDate()===d;
};
const read=()=>{
 try{const value=JSON.parse(storage().getItem(KEY)||'[]');return Array.isArray(value)?value:[]}
 catch{return []}
};
const write=rows=>storage().setItem(KEY,JSON.stringify(rows));
const flush=async()=>{if(root.HesabyarVault?.enabled)await root.HesabyarVault.flush()};
const persistRows=async(next,previous)=>{
 write(next);
 try{await flush();return next}
 catch(error){
  try{write(previous);await flush()}
  catch(rollbackError){throw Error('ذخیره دوره مالی ناموفق بود و بازیابی مخزن نیز نیازمند بررسی است: '+(rollbackError.message||rollbackError))}
  throw error;
 }
};
const codeOf=value=>String(value||'');
const assertInput=(yearCode,startDate,endDate)=>{
 if(!/^\d{4}$/.test(codeOf(yearCode))||!validDate(startDate)||!validDate(endDate)||startDate>endDate)
  throw Error('شناسه یا بازه سال مالی معتبر نیست.');
};
const byDate=date=>read().find(p=>p.status==='closed'&&date>=p.startDate&&date<=p.endDate)||null;
const snapshot=()=>root.HesabyarBusinessCore?.getLedgerSnapshot?.()||null;
const voucherFor=yearCode=>{
 const snap=snapshot();
 return snap?.journalEntries?.filter(x=>x?.sourceKey==='closing:'+codeOf(yearCode)&&x.systemType==='year-end-closing')||[];
};
const stable=(row,omit=[])=>{
 const excluded=new Set(omit),out={};
 Object.keys(row||{}).sort().forEach(k=>{if(!excluded.has(k))out[k]=row[k]});
 return JSON.stringify(out);
};
const assertDateOpen=(date,description)=>{
 const closed=read().filter(p=>p.status==='closed');
 if(!closed.length)return;
 if(!validDate(date))throw Error('تاریخ '+description+' قابل تطبیق با دوره مالی بسته نیست؛ عملیات متوقف شد.');
 const period=closed.find(p=>date>=p.startDate&&date<=p.endDate);
 if(period)throw Error('دوره مالی '+period.yearCode+' بسته است؛ '+description+' در این بازه مجاز نیست.');
 return true;
};
function rowsWithoutIds(rows){
 return (Array.isArray(rows)?rows:[]).filter(x=>!x||x.id===undefined||x.id===null||x.id==='').map(x=>stable(x)).sort();
}
function assertIdlessRowsUnchanged(name,nextRows,oldRows){
 if(!read().some(period=>period.status==='closed'))return;
 const before=rowsWithoutIds(oldRows),after=rowsWithoutIds(nextRows);
 if(JSON.stringify(before)!==JSON.stringify(after))
  throw Error('رکوردهای '+name+' فاقد شناسه یکتا هستند؛ برای جلوگیری از دور زدن قفل دوره مالی، تغییر این رکوردها تا زمان اصلاح شناسه‌ها متوقف شد.');
}
function assertCollection(name,nextRows,oldRows){
 assertIdlessRowsUnchanged(name,nextRows,oldRows);
 const oldById=new Map((Array.isArray(oldRows)?oldRows:[]).filter(x=>x&&x.id!==undefined&&x.id!==null&&x.id!=='').map(x=>[String(x.id),x]));
 const nextById=new Map((Array.isArray(nextRows)?nextRows:[]).filter(x=>x&&x.id!==undefined&&x.id!==null&&x.id!=='').map(x=>[String(x.id),x]));
 const dateField=name==='cheques'?'date':name==='installments'?'dueDate':name==='transactions'||name==='transfers'||name==='checks'?'date':'date';
 const allowedFields={
  invoices:['paid','due'],
  installments:['paid','status','paidAt'],
  cheques:['status','history','accountCode','invoiceSettlementActive','invoiceInstallmentAllocations']
 };
 for(const [id,oldRow] of oldById){
  const nextRow=nextById.get(id);
  if(!nextRow){assertDateOpen(oldRow[dateField],'حذف رکورد '+name);continue}
  if(stable(oldRow)===stable(nextRow))continue;
  if(name==='invoices'&&stable(oldRow,allowedFields.invoices)===stable(nextRow,allowedFields.invoices))continue;
  if(name==='installments'&&stable(oldRow,allowedFields.installments)===stable(nextRow,allowedFields.installments))continue;
  if(name==='cheques'&&stable(oldRow,allowedFields.cheques)===stable(nextRow,allowedFields.cheques)){
   const before=Array.isArray(oldRow.history)?oldRow.history:[];
   const after=Array.isArray(nextRow.history)?nextRow.history:[];
   if(after.length<before.length||before.some((item,index)=>stable(item)!==stable(after[index])))throw Error('تاریخچه چک قابل بازنویسی یا حذف نیست.');
   if(after.length===before.length)throw Error('تغییر وضعیت چک باید دارای رویداد تاریخ‌دار باشد.');
   for(const event of after.slice(before.length))assertDateOpen(event?.date,'تغییر وضعیت چک');
   continue;
  }
  assertDateOpen(oldRow[dateField],'ویرایش رکورد '+name);
  assertDateOpen(nextRow[dateField],'انتقال رکورد '+name);
 }
 for(const [id,row] of nextById)if(!oldById.has(id))assertDateOpen(row[dateField],'ثبت رکورد '+name);
}
function assertJournalMutation(next,current){
 if(Array.isArray(next.journalEntries)){
  const oldRows=Array.isArray(current.journalEntries)?current.journalEntries:[];
  const nextRows=next.journalEntries;
  assertIdlessRowsUnchanged('اسناد دفتر روزنامه',nextRows,oldRows);
  const oldById=new Map(oldRows.filter(x=>x&&x.id!==undefined&&x.id!==null&&x.id!=='').map(x=>[String(x.id),x]));
  const nextById=new Map(nextRows.filter(x=>x&&x.id!==undefined&&x.id!==null&&x.id!=='').map(x=>[String(x.id),x]));
  for(const [id,oldRow] of oldById){
   const row=nextById.get(id);
   if(row&&stable(row)===stable(oldRow))continue;
   if(oldRow.systemType==='year-end-closing'&&(!row||row.systemType==='year-end-closing'))continue;
   assertDateOpen(oldRow.date,'ویرایش یا حذف سند دفتر روزنامه');
  }
  for(const [id,row] of nextById){
   if(oldById.has(id))continue;
   if(row.systemType==='year-end-closing')continue;
   assertDateOpen(row.date,'ثبت سند دفتر روزنامه');
  }
  for(const row of nextRows)if(row&& (row.id===undefined||row.id===null||row.id===''))assertDateOpen(row.date,'ثبت سند دفتر روزنامه');
 }
 if(next.voucher){
  if(next.voucher.systemType==='year-end-closing'&&/^closing:\d{4}$/.test(String(next.voucher.sourceKey||'')))return;
  assertDateOpen(next.voucher.date,'ثبت سند حسابداری');
 }
}
function assertMutation(next,current={}){
 if(!next||typeof next!=='object')return true;
 const collections=['transactions','transfers','businessTransfers','checks','invoices','stock','payments','adjustments','productions','payroll','installments','cheques'];
 for(const name of collections)if(Array.isArray(next[name]))assertCollection(name,next[name],current[name]);
 assertJournalMutation(next,current);
 return true;
}
function getAll(){return read().map(x=>({...x}))}
function get(yearCode){const row=read().find(x=>x.yearCode===codeOf(yearCode));return row?{...row}:null}
async function create(yearCode,startDate,endDate){
 assertInput(yearCode,startDate,endDate);
 const rows=read();
 if(rows.some(x=>x.yearCode===codeOf(yearCode)))throw Error('این سال مالی قبلاً تعریف شده است.');
 if(rows.some(x=>startDate<=x.endDate&&endDate>=x.startDate))throw Error('بازه سال مالی با یک دوره دیگر هم‌پوشانی دارد.');
 const row={yearCode:codeOf(yearCode),startDate,endDate,status:'open',createdAt:new Date().toISOString(),closedAt:null,closingSourceKey:null,closingVoucherId:null};
 await persistRows([...rows,row],rows);return {...row};
}
async function ensure(yearCode,startDate,endDate){
 assertInput(yearCode,startDate,endDate);
 const existing=get(yearCode);
 if(existing){
  if(existing.startDate!==startDate||existing.endDate!==endDate)throw Error('بازه سال مالی با تعریف ذخیره‌شده آن یکسان نیست.');
  if(existing.status==='closed')throw Error('این سال مالی قبلاً بسته شده است.');
  return existing;
 }
 return create(yearCode,startDate,endDate);
}
async function markClosed(yearCode,startDate,endDate){
 assertInput(yearCode,startDate,endDate);
 let rows=read(),index=rows.findIndex(x=>x.yearCode===codeOf(yearCode));
 if(index<0){await ensure(yearCode,startDate,endDate);rows=read();index=rows.findIndex(x=>x.yearCode===codeOf(yearCode))}
 const period=rows[index];
 if(period.startDate!==startDate||period.endDate!==endDate)throw Error('بازه سند اختتامیه با دوره مالی تعریف‌شده مطابقت ندارد.');
 if(period.status==='closed')throw Error('دوره مالی قبلاً بسته شده است.');
 const matches=voucherFor(yearCode);
 if(matches.length!==1||matches[0].date<startDate||matches[0].date>endDate)throw Error('برای بستن دوره، سند اختتامیه معتبر در دفتر روزنامه پیدا نشد.');
 const next=rows.slice();
 next[index]={...period,status:'closed',closedAt:new Date().toISOString(),closingSourceKey:matches[0].sourceKey,closingVoucherId:String(matches[0].id)};
 await persistRows(next,rows);return {...next[index]};
}
async function markOpen(yearCode){
 const code=codeOf(yearCode),rows=read(),index=rows.findIndex(x=>x.yearCode===code);
 if(index<0)return {opened:false,period:null};
 if(voucherFor(code).length)throw Error('تا زمانی که سند اختتامیه در دفتر روزنامه وجود دارد، بازگشایی دوره مجاز نیست.');
 const next=rows.slice();
 next[index]={...rows[index],status:'open',closedAt:null,closingSourceKey:null,closingVoucherId:null,reopenedAt:new Date().toISOString()};
 await persistRows(next,rows);return {opened:true,period:{...next[index]}};
}
function assertRestaurantOrderMutation(nextRows,currentRows){
 if(!Array.isArray(nextRows)||!Array.isArray(currentRows))throw Error('ساختار سفارش‌های رستوران برای کنترل دوره مالی معتبر نیست.');
 assertIdlessRowsUnchanged('سفارش‌های رستوران',nextRows,currentRows);
 const financialShape=row=>{
  const value={...(row||{})};
  ['status','updatedAt','settledAt','invoiceId','cancelReason'].forEach(key=>delete value[key]);
  if(Array.isArray(value.lines))value.lines=value.lines.map(line=>{const item={...(line||{})};delete item.status;return item});
  return stable(value);
 };
 const dateOf=row=>String(row?.createdAt||row?.date||'').slice(0,10);
 const oldById=new Map(currentRows.filter(x=>x&&x.id!==undefined&&x.id!==null&&x.id!=='').map(x=>[String(x.id),x]));
 const nextById=new Map(nextRows.filter(x=>x&&x.id!==undefined&&x.id!==null&&x.id!=='').map(x=>[String(x.id),x]));
 for(const [id,oldRow] of oldById){
  const nextRow=nextById.get(id);
  if(!nextRow){assertDateOpen(dateOf(oldRow),'حذف سفارش رستوران');continue}
  if(financialShape(oldRow)!==financialShape(nextRow)){
   assertDateOpen(dateOf(oldRow),'ویرایش مالی سفارش رستوران');
   assertDateOpen(dateOf(nextRow),'انتقال سفارش رستوران');
  }
 }
 for(const [id,row] of nextById)if(!oldById.has(id))assertDateOpen(dateOf(row),'ثبت سفارش رستوران');
 return true;
}
function validateRestoreStorage(incoming){
 if(!incoming||typeof incoming!=='object'||Array.isArray(incoming))throw Error('ساختار اطلاعات بازیابی معتبر نیست.');
 const map={
  hesabyar_transactions_v1:'transactions',hesabyar_transfers_v1:'transfers',hesabyar_checks_v1:'checks',
  hesabyar_business_invoices_v1:'invoices',hesabyar_business_stock_ledger_v1:'stock',
  hesabyar_business_payments_v1:'payments',hesabyar_business_transfers_v1:'businessTransfers',
  hesabyar_business_adjustments_v1:'adjustments',hesabyar_business_productions_v1:'productions',
  hesabyar_business_payroll_v1:'payroll',hesabyar_business_installments_v1:'installments',
  hesabyar_business_cheques_v1:'cheques',hesabyar_journal_entries_v1:'journalEntries'
 };
 const next={},current={};
 for(const [key,name] of Object.entries(map)){
  let rows=[];
  if(Object.prototype.hasOwnProperty.call(incoming,key)){
   try{rows=JSON.parse(incoming[key])}catch{throw Error('اطلاعات '+key+' در فایل بازیابی قابل خواندن نیست.')}
   if(!Array.isArray(rows))throw Error('ساختار '+key+' در فایل بازیابی معتبر نیست.');
  }
  let old=[];
  try{const raw=storage().getItem(key);old=raw===null?[]:JSON.parse(raw);if(!Array.isArray(old))throw Error('invalid')}
  catch{throw Error('اطلاعات فعلی '+key+' برای کنترل دوره مالی قابل خواندن نیست؛ بازیابی متوقف شد.')}
  next[name]=rows;current[name]=old;
 }
 assertMutation(next,current);
 const orderKey='hesabyar_restaurant_orders_v1';
 let rows=[];
 if(Object.prototype.hasOwnProperty.call(incoming,orderKey)){
  try{rows=JSON.parse(incoming[orderKey])}catch{throw Error('سفارش‌های رستوران در فایل بازیابی قابل خواندن نیستند.')}
  if(!Array.isArray(rows))throw Error('ساختار سفارش‌های رستوران معتبر نیست.');
 }
 let currentRows;try{currentRows=JSON.parse(storage().getItem(orderKey)||'[]')}catch{throw Error('سفارش‌های فعلی رستوران قابل خواندن نیستند.')}
 if(!Array.isArray(currentRows))throw Error('سفارش‌های فعلی رستوران ساختار معتبری ندارند.');
 assertRestaurantOrderMutation(rows,currentRows);
 return true;
}
const api={getAll,get,findClosedPeriod:byDate,isDateClosed:date=>!!byDate(date),assertDateOpen,validateRestoreStorage,assertRestaurantOrderMutation,create,ensure,markClosed,markOpen,assertMutation};
root.HesabyarFiscalPeriods=api;
if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
