/* سازنده‌ی خطوط سند حسابداری برای ماژول‌های صنفی (شیفت صندوق، پورسانت، شهریه، صورت‌وضعیت).
 * ماژول خالص: فقط خطوط {accountCode,debit,credit} متوازن برمی‌گرداند؛ ثبت واقعی از مسیر makeVoucher هسته توسط فراخواننده انجام می‌شود.
 * کدها از نمودار حساب موجود گرفته شده‌اند؛ ۱۱۰۳ و ۲۳۰۱ در نمودار فعلی نیستند و باید پیش از استفاده اضافه شوند (missingAccounts). */
(function(root){
'use strict';
const DEFAULTS={cash:'1001',receivable:'1101',payable:'2002',refundPayable:'2001',revenue:'4001',salesReturns:'4010',otherIncome:'4101',generalExpense:'5001',commissionExpense:'5101',vatOutput:'2201',retentionReceivable:'1103',advanceReceived:'2301'};
const money=(v,msg)=>{if(!Number.isSafeInteger(v)||v<0)throw Error(msg||'مبلغ باید عدد صحیح نامنفی باشد.');return v};
function finish(lines,description){
  const clean=lines.filter(l=>(l.debit||0)||(l.credit||0));
  const d=clean.reduce((n,l)=>n+(l.debit||0),0),c=clean.reduce((n,l)=>n+(l.credit||0),0);
  if(d!==c)throw Error('سند متوازن نیست: بدهکار '+d+' و بستانکار '+c+'.');
  if(!clean.length)throw Error('سند بدون مبلغ ساخته نمی‌شود.');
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
const api={DEFAULTS,shiftVarianceVoucher,commissionVoucher,tuitionEnrollmentVoucher,tuitionPaymentVoucher,tuitionCancellationVoucher,progressStatementVoucher,retentionReleaseVoucher,missingAccounts};
root.HesabyarModuleVouchers=api;
if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
