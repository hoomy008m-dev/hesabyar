/* سازنده‌ی خطوط سند حسابداری برای ماژول‌های صنفی (شیفت صندوق، پورسانت، شهریه، صورت‌وضعیت).
 * ماژول خالص: فقط خطوط {accountCode,debit,credit} متوازن برمی‌گرداند؛ ثبت واقعی از مسیر makeVoucher هسته توسط فراخواننده انجام می‌شود.
 * کدهای ۱۱۰۳ و ۲۳۰۱ در کدینگ کسب‌وکار PR #143 با کنترل تداخل تعریف می‌شوند؛ VAT خروجی از حساب ۲۲۰۲ استفاده می‌کند. */
(function(root){
'use strict';
const DEFAULTS={cash:'1001',receivable:'1101',payable:'2002',refundPayable:'2001',revenue:'4001',salesReturns:'4010',otherIncome:'4101',generalExpense:'5001',commissionExpense:'5101',vatOutput:'2202',retentionReceivable:'1103',advanceReceived:'2301'};
const money=(v,msg)=>{if(!Number.isSafeInteger(v)||v<0)throw Error(msg||'مبلغ باید عدد صحیح نامنفی باشد.');return v};
function finish(lines,description){
  const clean=lines.filter(l=>(l.debit||0)||(l.credit||0));
  if(!clean.length)throw Error('سند بدون مبلغ ساخته نمی‌شود.');
  if(clean.length<2||clean.length>500)throw Error('سند باید بین ۲ تا ۵۰۰ ردیف معتبر داشته باشد.');
  let d=0,c=0;
  for(const line of clean){
    const debit=line.debit||0,credit=line.credit||0;
    if(!Number.isSafeInteger(debit)||debit<0||!Number.isSafeInteger(credit)||credit<0||(debit>0)===(credit>0))throw Error('هر ردیف باید فقط یک مبلغ بدهکار یا بستانکار صحیح و امن داشته باشد.');
    d+=debit;c+=credit;
    if(!Number.isSafeInteger(d)||!Number.isSafeInteger(c))throw Error('جمع سند از محدوده عدد صحیح امن خارج است.');
  }
  if(d<=0||d!==c)throw Error('سند متوازن نیست: بدهکار '+d+' و بستانکار '+c+'.');
  return {description,lines:clean};
}
const acc=a=>({...DEFAULTS,...(a||{})});

// اختلاف شمارش صندوق: کسری هزینه، اضافه درآمد متفرقه.
function shiftVarianceVoucher(variance,accounts){
  if(!Number.isSafeInteger(variance))throw Error('اختلاف صندوق معتبر نیست.');
  const a=acc(accounts),n=Math.abs(variance);
  if(n===0)throw Error('اختلاف صفر سند ندارد.');
  return variance<0?finish([{accountCode:a.generalExpense,debit:n},{accountCode:a.cash,credit:n}],'کسری صندوق'):finish([{accountCode:a.cash,debit:n},{accountCode:a.otherIncome,credit:n}],'اضافه صندوق');
}
function commissionVoucher(amount,accounts){
  money(amount);const a=acc(accounts);
  return finish([{accountCode:a.commissionExpense,debit:amount},{accountCode:a.payable,credit:amount}],'پورسانت فروش');
}
// شناسایی درآمد شهریه هنگام ثبت‌نام (تعهدی)؛ پرداخت بعدی مانده‌ی دریافتنی را کم می‌کند.
function tuitionEnrollmentVoucher(total,accounts){money(total);const a=acc(accounts);return finish([{accountCode:a.receivable,debit:total},{accountCode:a.revenue,credit:total}],'شهریه ثبت‌نام');}
function tuitionPaymentVoucher(amount,cashCode,accounts){money(amount);const a=acc(accounts);return finish([{accountCode:cashCode||a.cash,debit:amount},{accountCode:a.receivable,credit:amount}],'دریافت شهریه');}
// لغو: درآمد برگشت می‌خورد؛ بخش دریافت‌شده بدهی استرداد و بخش دریافت‌نشده از مطالبات حذف می‌شود.
function tuitionCancellationVoucher(total,paid,accounts){
  money(total);money(paid);if(paid>total)throw Error('پرداخت‌شده از کل شهریه بیشتر است.');
  const a=acc(accounts);
  return finish([{accountCode:a.salesReturns,debit:total},{accountCode:a.receivable,credit:total-paid},{accountCode:a.refundPayable,credit:paid}],'لغو ثبت‌نام و استرداد');
}
// صورت‌وضعیت (دید پیمانکار): درآمد کارکرد و مالیات، به‌اضافه‌ی کسر پیش‌پرداخت و حسن‌انجام‌کار؛ مطالبه = خالص.
function progressStatementVoucher(s,accounts){
  money(s.work);money(s.tax);money(s.advanceRecovery);money(s.retention);money(s.net);
  const a=acc(accounts);
  return finish([{accountCode:a.receivable,debit:s.net},{accountCode:a.advanceReceived,debit:s.advanceRecovery},{accountCode:a.retentionReceivable,debit:s.retention},{accountCode:a.revenue,credit:s.work},{accountCode:a.vatOutput,credit:s.tax}],'صورت‌وضعیت '+(s.number??''));
}
function retentionReleaseVoucher(amount,accounts){money(amount);const a=acc(accounts);return finish([{accountCode:a.receivable,debit:amount},{accountCode:a.retentionReceivable,credit:amount}],'آزادسازی حسن‌انجام‌کار');}
function missingAccounts(chart,voucher){
  const have=new Set((Array.isArray(chart)?chart:[]).map(x=>String(x.code)));
  return [...new Set(voucher.lines.map(l=>String(l.accountCode)).filter(c=>!have.has(c)))];
}
// تبدیل به درخواست «قرارداد واحد ثبت مالی» (HesabyarFinancialPosting.post، PR #117/#118).
// کلید idempotency از source + sourceId + operationId ساخته می‌شود؛ تکرار با همان مقدار و payload دوباره ثبت نمی‌شود.
function toPostingRequest(voucher,meta){
  if(!voucher||!Array.isArray(voucher.lines)||voucher.lines.length<2)throw Error('سند باید دست‌کم دو ردیف داشته باشد.');
  for(const k of ['operationId','source','sourceId','occurredOn'])if(!meta||typeof meta[k]!=='string'||!meta[k].trim())throw Error('فیلد '+k+' الزامی است.');
  if(!/^\d{4}-\d{2}-\d{2}$/.test(meta.occurredOn)||new Date(meta.occurredOn+'T12:00:00Z').toISOString().slice(0,10)!==meta.occurredOn)throw Error('تاریخ ثبت باید میلادی با قالب YYYY-MM-DD باشد.');
  const description=String(voucher.description||'').trim().slice(0,240);
  if(!description)throw Error('شرح سند خالی است.');
  const lines=voucher.lines.map(l=>{const debit=l.debit||0,credit=l.credit||0;if(!Number.isSafeInteger(debit)||debit<0||!Number.isSafeInteger(credit)||credit<0||(debit>0)===(credit>0))throw Error('هر ردیف باید فقط بدهکار یا بستانکار صحیح و امن باشد.');return debit>0?{accountCode:String(l.accountCode),debit}:{accountCode:String(l.accountCode),credit}});
  const out={operationId:meta.operationId.trim(),source:meta.source.trim(),sourceId:meta.sourceId.trim(),occurredOn:meta.occurredOn,description,lines};
  if(meta.dimensions!==undefined){
    if(!meta.dimensions||typeof meta.dimensions!=='object'||Array.isArray(meta.dimensions)||Object.keys(meta.dimensions).some(k=>!['branchId','costCenterId','projectId'].includes(k)))throw Error('ابعاد مالی معتبر نیستند.');
    const dimensions={};for(const key of ['branchId','costCenterId','projectId'])if(meta.dimensions[key]!==undefined&&meta.dimensions[key]!==null){if(typeof meta.dimensions[key]!=='string'||!meta.dimensions[key].trim())throw Error('شناسه '+key+' معتبر نیست.');dimensions[key]=meta.dimensions[key].trim()}
    if(Object.keys(dimensions).length)out.dimensions=dimensions;
  }
  return out;
}
const api={toPostingRequest,DEFAULTS,shiftVarianceVoucher,commissionVoucher,tuitionEnrollmentVoucher,tuitionPaymentVoucher,tuitionCancellationVoucher,progressStatementVoucher,retentionReleaseVoucher,missingAccounts};
root.HesabyarModuleVouchers=api;
if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
