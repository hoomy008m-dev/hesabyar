/* Hesabyar year-end closing engine.
 * Calculates closing balances from posted general-ledger entries only.
 * Fiscal-year boundaries are explicit ISO dates; the year code is the Jalali label.
 */
(function(root){
'use strict';
const DATE=/^\d{4}-\d{2}-\d{2}$/;
const validDate=value=>{
 if(typeof value!=='string'||!DATE.test(value))return false;
 const [y,m,d]=value.split('-').map(Number),x=new Date(Date.UTC(y,m-1,d));
 return x.getUTCFullYear()===y&&x.getUTCMonth()===m-1&&x.getUTCDate()===d;
};
const safeAdd=(a,b)=>{
 const n=a+b;
 if(!Number.isSafeInteger(n))throw Error('جمع مانده حساب از محدوده عدد صحیح امن خارج شد.');
 return n;
};
const api=()=> {
 const core=root.HesabyarBusinessCore;
 if(!core||typeof core.getLedgerSnapshot!=='function'||typeof core.persistSystemVoucher!=='function'||typeof core.removeSystemVoucher!=='function')
  throw Error('هسته عملیات حسابداری برای اختتامیه آماده نیست.');
 return core;
};
function calculate(yearCode,startDate,endDate){
 const code=String(yearCode||'');
 if(!/^\d{4}$/.test(code)||!validDate(startDate)||!validDate(endDate)||startDate>endDate)
  throw Error('شناسه سال مالی یا بازه تاریخ معتبر نیست.');
 const snapshot=api().getLedgerSnapshot();
 if(!Array.isArray(snapshot.journalEntries)||!Array.isArray(snapshot.chartAccounts))throw Error('اطلاعات دفتر کل معتبر نیست.');
 const accounts=new Map(snapshot.chartAccounts.map(a=>[String(a.code),a]));
 const retained=snapshot.chartAccounts.find(a=>String(a.code)==='3002'&&a.type==='equity');
 if(!retained)throw Error('حساب سود و زیان انباشته با کد ۳۰۰۲ در کدینگ وجود ندارد.');
 const totals=new Map(),used=[];
 for(const entry of snapshot.journalEntries){
  if(!entry||entry.systemType==='year-end-closing')continue;
  if(!validDate(entry.date))throw Error('تاریخ سند دفتر روزنامه معتبر یا استاندارد ISO نیست: '+String(entry.id||'بدون شناسه'));
  if(entry.date<startDate||entry.date>endDate)continue;
  if(!Array.isArray(entry.lines)||entry.lines.length<2)throw Error('یکی از اسناد دفتر روزنامه ساختار سطرهای معتبر ندارد: '+String(entry.id||'بدون شناسه'));
  let entryDebit=0,entryCredit=0;
  for(const line of entry.lines){
   const account=accounts.get(String(line.accountCode));
   if(!account)throw Error('سند '+String(entry.id||'')+' به حساب تعریف‌نشده '+String(line.accountCode)+' ارجاع می‌دهد.');
   const debit=Number(line.debit||0),credit=Number(line.credit||0);
   if(!Number.isSafeInteger(debit)||!Number.isSafeInteger(credit)||debit<0||credit<0||(debit>0&&credit>0))
    throw Error('مبلغ یکی از سطرهای دفتر روزنامه معتبر نیست.');
   entryDebit=safeAdd(entryDebit,debit);entryCredit=safeAdd(entryCredit,credit);
   if(account.type!=='revenue'&&account.type!=='income'&&account.type!=='expense')continue;
   const prior=totals.get(String(account.code))||{accountCode:String(account.code),name:String(account.name||account.code),type:account.type,debit:0,credit:0};
   prior.debit=safeAdd(prior.debit,debit);prior.credit=safeAdd(prior.credit,credit);totals.set(prior.accountCode,prior);
  }
  if(entryDebit<=0||entryDebit!==entryCredit)throw Error('سند '+String(entry.id||entry.ref||'')+' در دفتر روزنامه تراز نیست؛ بستن سال متوقف شد.');
  used.push(String(entry.id||entry.ref||''));
 }
 const lines=[],details=[];let revenue=0,expense=0;
 for(const row of totals.values()){
  const isRevenue=row.type==='revenue'||row.type==='income';
  const balance=isRevenue?row.credit-row.debit:row.debit-row.credit;
  if(isRevenue)revenue=safeAdd(revenue,balance);else expense=safeAdd(expense,balance);
  const debit=isRevenue?(balance>0?balance:0):(balance<0?-balance:0);
  const credit=isRevenue?(balance<0?-balance:0):(balance>0?balance:0);
  if(debit||credit){lines.push({accountCode:row.accountCode,debit,credit,costCenterId:null,projectId:null});details.push({...row,balance,closingDebit:debit,closingCredit:credit});}
 }
 const profit=safeAdd(revenue,-expense);
 if(profit>0)lines.push({accountCode:'3002',debit:0,credit:profit,costCenterId:null,projectId:null});
 else if(profit<0)lines.push({accountCode:'3002',debit:-profit,credit:0,costCenterId:null,projectId:null});
 const debitTotal=lines.reduce((n,x)=>safeAdd(n,x.debit),0),creditTotal=lines.reduce((n,x)=>safeAdd(n,x.credit),0);
 if(!lines.length)return {yearCode:code,startDate,endDate,revenue,expense,profit,lines:[],details,sourceEntryIds:used,debitTotal,creditTotal,alreadyClosed:false};
 if(debitTotal!==creditTotal||debitTotal<=0)throw Error('سند اختتامیه محاسبه‌شده تراز نیست.');
 return {yearCode:code,startDate,endDate,revenue,expense,profit,lines,details,sourceEntryIds:used,debitTotal,creditTotal,alreadyClosed:false};
}
function preview(yearCode,startDate,endDate){
 const result=calculate(yearCode,startDate,endDate);
 const snapshot=api().getLedgerSnapshot();
 result.alreadyClosed=snapshot.journalEntries.some(x=>x&&x.sourceKey==='closing:'+result.yearCode);
 if(result.alreadyClosed)throw Error('برای این سال مالی قبلاً سند اختتامیه ثبت شده است.');
 return result;
}
async function close(yearCode,startDate,endDate){
 const result=preview(yearCode,startDate,endDate);
 if(!result.lines.length)return {...result,closed:false,reason:'no-revenue-or-expense-balance'};
 const voucher={id:Date.now(),date:endDate,description:'سند اختتامیه سال مالی '+result.yearCode,sourceKey:'closing:'+result.yearCode,lines:result.lines};
 const fiscal=root.HesabyarFiscalPeriods;
 if(!fiscal||typeof fiscal.ensure!=='function'||typeof fiscal.markClosed!=='function')throw Error('مدیریت دوره‌های مالی بارگذاری نشده است.');
 await fiscal.ensure(result.yearCode,result.startDate,result.endDate);
 const saved=await api().persistSystemVoucher(voucher);
 try{await fiscal.markClosed(result.yearCode,result.startDate,result.endDate)}
 catch(error){try{await api().removeSystemVoucher(result.yearCode)}catch(rollbackError){throw Error('ثبت وضعیت دوره ناموفق بود و حذف سند اختتامیه نیز شکست خورد: '+(rollbackError.message||rollbackError))}throw error}
 return {...result,closed:true,voucher:saved,period:fiscal.get(result.yearCode)};
}
async function reopen(yearCode){
 if(!/^\d{4}$/.test(String(yearCode||'')))throw Error('شناسه سال مالی معتبر نیست.');
 const fiscal=root.HesabyarFiscalPeriods;
 if(!fiscal||typeof fiscal.markOpen!=='function')throw Error('مدیریت دوره‌های مالی بارگذاری نشده است.');
 const removed=await api().removeSystemVoucher(String(yearCode));
 try{const opened=await fiscal.markOpen(String(yearCode));return {...removed,period:opened.period}}
 catch(error){if(removed.removed&&removed.entry){try{await api().persistSystemVoucher(removed.entry)}catch(rollbackError){throw Error('بازگشایی دوره و بازیابی سند اختتامیه هر دو ناموفق بودند: '+(rollbackError.message||rollbackError))}}throw error}
}
const engine={preview,close,reopen};
root.HesabyarYearEnd=engine;
if(typeof module!=='undefined'&&module.exports)module.exports=engine;
})(typeof window!=='undefined'?window:globalThis);
