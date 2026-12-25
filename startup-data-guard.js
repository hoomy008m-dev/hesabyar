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
  'hesabyar_workflow_instances_v1':'سوابق گردش‌کار',
  'hesabyar_business_parties_v1':'طرف‌حساب‌های کسب‌وکار',
  'hesabyar_business_goods_v1':'کالاهای کسب‌وکار',
  'hesabyar_business_warehouses_v1':'انبارهای کسب‌وکار',
  'hesabyar_business_invoices_v1':'فاکتورهای کسب‌وکار',
  'hesabyar_business_stock_ledger_v1':'گردش موجودی کسب‌وکار',
  'hesabyar_business_payments_v1':'پرداخت‌های کسب‌وکار',
  'hesabyar_business_transfers_v1':'انتقال‌های انبار',
  'hesabyar_business_adjustments_v1':'اصلاحات موجودی',
  'hesabyar_business_bank_accounts_v1':'حساب‌های بانکی کسب‌وکار',
  'hesabyar_business_cheques_v1':'چک‌های کسب‌وکار',
  'hesabyar_business_recipes_v1':'فرمول‌های تولید',
  'hesabyar_business_productions_v1':'دستورهای تولید',
  'hesabyar_business_branches_v1':'شعب کسب‌وکار',
  'hesabyar_business_employees_v1':'کارکنان کسب‌وکار',
  'hesabyar_business_payroll_v1':'حقوق و دستمزد',
  'hesabyar_business_installments_v1':'اقساط کسب‌وکار',
  'hesabyar_business_reconciliations_v1':'مغایرت‌گیری بانکی',
  'hesabyar_business_audit_events_v1':'رویدادهای حسابرسی کسب‌وکار',
  'hesabyar_business_cost_centers_v1':'مراکز هزینه',
  'hesabyar_business_projects_v1':'پروژه‌های کسب‌وکار',
  'hesabyar_business_serials_v1':'سریال کالاها',
  'hesabyar_restaurant_tables_v1':'میزهای رستوران',
  'hesabyar_restaurant_orders_v1':'سفارش‌های رستوران',
  'hesabyar_restaurant_kitchen_tickets_v1':'تیکت‌های آشپزخانه',
  'hesabyar_restaurant_audit_v1':'رویدادهای حسابرسی رستوران',
  'hesabyar_restaurant_menu_v1':'منوی رستوران',
  'hesabyar_restaurant_reservations_v1':'رزروهای رستوران',
  'hesabyar_restaurant_waste_v1':'ضایعات رستوران',
  'hesabyar_restaurant_tips_v1':'انعام‌های رستوران',
  'hesabyar_restaurant_zones_v1':'بخش‌های سالن رستوران',
  'hesabyar_restaurant_stations_v1':'ایستگاه‌های آشپزخانه',
  'hesabyar_restaurant_promos_v1':'قواعد قیمت و کدهای تخفیف رستوران',
  'hesabyar_restaurant_loyalty_v1':'دفتر امتیاز باشگاه مشتریان',
  'hesabyar_restaurant_loyalty_rules_v1':'قواعد باشگاه مشتریان رستوران',
  'hesabyar_restaurant_par_v1':'سطح نگهداری مواد اولیه',
  'hesabyar_restaurant_staff_v1':'کاربران و نقش‌های رستوران',
  'hesabyar_restaurant_settings_v1':'تنظیمات رستوران',
  'hesabyar_restaurant_dispatches_v1':'ارسال و پیک رستوران',
  'hesabyar_restaurant_combos_v1':'منوی ست رستوران',
  'hesabyar_restaurant_stock_counts_v1':'انبارگردانی رستوران',
  'hesabyar_restaurant_gift_cards_v1':'کارت‌های هدیه رستوران',
  'hesabyar_restaurant_deposits_v1':'بیعانه رزرو رستوران',
  'hesabyar_restaurant_self_orders_v1':'سفارش‌های QR مهمان',
  'hesabyar_restaurant_eod_v1':'چک‌لیست پایان روز رستوران',
  'hesabyar_chart_accounts_v1':'کدینگ حساب‌ها'
 };
 const OBJECT_KEYS={
  'hesabyar_opening_balances_v1':'مانده‌های افتتاحیه',
  'hesabyar_opening_dates_v1':'تاریخ‌های افتتاحیه',
  'hesabyar_business_recovery_required_v1':'وضعیت بازیابی عملیات مالی',
  'hesabyar_restaurant_printer_v1':'تنظیم چاپگر حرارتی رستوران'
 };
 const TEXT_ARRAY_KEYS=new Set(['hesabyar_categories_v1','hesabyar_accounts_v1']);
 function validateStorage(storage){
  if(!storage||typeof storage.getItem!=='function')throw Error('فضای ذخیره‌سازی حساب‌یار در دسترس نیست؛ اطلاعات مالی دست‌نخورده باقی ماندند.');
  const parsed=Object.create(null);
  for(const [key,label] of Object.entries(ARRAY_KEYS)){
   let raw;try{raw=storage.getItem(key)}catch(error){throw Error('خواندن '+label+' ناموفق بود؛ برای جلوگیری از بازنویسی اطلاعات، برنامه متوقف شد.')}
   if(raw===null)continue;
   let value;try{value=JSON.parse(raw)}catch(error){throw Error('ساختار ذخیره‌شده '+label+' خراب یا غیرقابل‌خواندن است؛ برنامه برای حفظ اطلاعات متوقف شد.')}
   if(!Array.isArray(value))throw Error('ساختار '+label+' معتبر نیست؛ انتظار فهرست می‌رفت. اطلاعات قبلی بازنویسی نشدند.');
   if(TEXT_ARRAY_KEYS.has(key)&&value.some(row=>typeof row!=='string'))throw Error('مقادیر '+label+' باید متن معتبر باشند؛ اطلاعات قبلی بازنویسی نشدند.');
   if(!TEXT_ARRAY_KEYS.has(key)&&value.some(row=>!row||typeof row!=='object'||Array.isArray(row)))throw Error('یکی از رکوردهای '+label+' ساختار معتبری ندارد؛ اطلاعات قبلی بازنویسی نشدند.');
   parsed[key]=value;
  }
  const workflowRows=parsed['hesabyar_workflow_instances_v1']||[];
  if(workflowRows.length>5000)throw Error('تعداد سوابق گردش‌کار از سقف امن بیشتر است.');
  const workflowRequestKeys=new Set();
  for(const row of workflowRows){
   if(!row||typeof row.workflowId!=='string'||row.id!==row.workflowId||typeof row.requestKey!=='string'||typeof row.requestHash!=='string'||!row.instance||typeof row.instance!=='object'||Array.isArray(row.instance)||row.instance.id!==row.workflowId||!Array.isArray(row.instance.events)||typeof row.recordedAt!=='string'||!Number.isFinite(Date.parse(row.recordedAt)))throw Error('یکی از سوابق گردش‌کار ساختار معتبری ندارد؛ مخزن امن بازنویسی نشد.');
   if(workflowRequestKeys.has(row.requestKey))throw Error('شناسه عملیات تکراری در سوابق گردش‌کار وجود دارد؛ مخزن امن بازنویسی نشد.');
   workflowRequestKeys.add(row.requestKey);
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
