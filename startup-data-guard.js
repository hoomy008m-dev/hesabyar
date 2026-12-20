/* Prevent app-core fallbacks from silently replacing malformed financial datasets with defaults. */
(function(root){
 'use strict';
 const ARRAY_KEYS={
  'hesabyar_transactions_v1':'تراکنش‌ها',
  'hesabyar_categories_v1':'دسته‌بندی‌ها',
  'hesabyar_reminders_v1':'یادآورها',
  'hesabyar_accounts_v1':'حساب‌ها',
  'hesabyar_budgets_v1':'بودجه‌ها',
  'hesabyar_transfers_v1':'انتقال وجه',
  'hesabyar_debts_v1':'طلب و بدهی',
  'hesabyar_loans_v1':'وام‌ها',
  'hesabyar_assets_v1':'دارایی‌ها',
  'hesabyar_liabilities_v1':'بدهی‌های بلندمدت',
  'hesabyar_checks_v1':'چک‌ها',
  'hesabyar_goals_v1':'هدف‌های مالی',
  'hesabyar_recurring_v1':'تراکنش‌های دوره‌ای',
  'hesabyar_journal_entries_v1':'دفتر روزنامه',
  'hesabyar_chart_accounts_v1':'کدینگ حساب‌ها'
 };
 const OBJECT_KEYS={
  'hesabyar_opening_balances_v1':'مانده‌های افتتاحیه',
  'hesabyar_opening_dates_v1':'تاریخ‌های افتتاحیه'
 };
 function validateStorage(storage){
  if(!storage||typeof storage.getItem!=='function')throw Error('فضای ذخیره‌سازی حساب‌یار در دسترس نیست؛ اطلاعات مالی دست‌نخورده باقی ماندند.');
  const parsed=Object.create(null);
  for(const [key,label] of Object.entries(ARRAY_KEYS)){
   let raw;try{raw=storage.getItem(key)}catch(error){throw Error('خواندن '+label+' ناموفق بود؛ برای جلوگیری از بازنویسی اطلاعات، برنامه متوقف شد.')}
   if(raw===null)continue;
   let value;try{value=JSON.parse(raw)}catch(error){throw Error('ساختار ذخیره‌شده '+label+' خراب یا غیرقابل‌خواندن است؛ برنامه برای حفظ اطلاعات متوقف شد.')}
   if(!Array.isArray(value))throw Error('ساختار '+label+' معتبر نیست؛ انتظار فهرست می‌رفت. اطلاعات قبلی بازنویسی نشدند.');
   parsed[key]=value;
  }
  for(const [key,label] of Object.entries(OBJECT_KEYS)){
   let raw;try{raw=storage.getItem(key)}catch(error){throw Error('خواندن '+label+' ناموفق بود؛ برنامه برای حفظ اطلاعات متوقف شد.')}
   if(raw===null)continue;
   let value;try{value=JSON.parse(raw)}catch(error){throw Error('ساختار ذخیره‌شده '+label+' خراب یا غیرقابل‌خواندن است؛ برنامه برای حفظ اطلاعات متوقف شد.')}
   if(!value||typeof value!=='object'||Array.isArray(value))throw Error('ساختار '+label+' معتبر نیست؛ انتظار یک شیء بود. اطلاعات قبلی بازنویسی نشدند.');
   parsed[key]=value;
  }
  return parsed;
 }
 function validateData(data){
  if(!data||typeof data!=='object'||Array.isArray(data))throw Error('ساختار داده‌های مالی معتبر نیست؛ اطلاعات قبلی دست‌نخورده باقی ماندند.');
  return validateStorage({getItem(key){return Object.prototype.hasOwnProperty.call(data,key)?data[key]:null}});
 }
 const api=Object.freeze({validateStorage,validateData,ARRAY_KEYS:Object.freeze({...ARRAY_KEYS}),OBJECT_KEYS:Object.freeze({...OBJECT_KEYS})});
 root.HesabyarStartupDataGuard=api;
 if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
