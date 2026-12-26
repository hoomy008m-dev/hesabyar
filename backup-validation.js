/* Shared HesabYar backup validator used by both restore paths. */
(()=>{'use strict';
function validateBackupStorage(storage){
  const arrayKeys=[
   'hesabyar_transactions_v1','hesabyar_business_parties_v1','hesabyar_business_goods_v1','hesabyar_business_warehouses_v1',
   'hesabyar_business_invoices_v1','hesabyar_business_stock_ledger_v1','hesabyar_business_payments_v1',
   'hesabyar_business_transfers_v1','hesabyar_business_adjustments_v1','hesabyar_business_bank_accounts_v1',
   'hesabyar_business_cheques_v1','hesabyar_business_recipes_v1','hesabyar_business_productions_v1',
   'hesabyar_business_branches_v1','hesabyar_business_employees_v1','hesabyar_business_payroll_v1',
   'hesabyar_business_installments_v1','hesabyar_business_reconciliations_v1',
   'hesabyar_business_audit_events_v1','hesabyar_business_cost_centers_v1',
   'hesabyar_business_projects_v1','hesabyar_business_serials_v1','hesabyar_business_shifts_v1','hesabyar_business_crm_leads_v1','hesabyar_business_attendance_v1','hesabyar_business_leaves_v1','hesabyar_business_edu_courses_v1','hesabyar_business_edu_enrollments_v1','hesabyar_business_work_orders_v1','hesabyar_business_contracts_v1','hesabyar_business_contract_statements_v1','hesabyar_business_routes_v1','hesabyar_business_visits_v1','hesabyar_business_work_centers_v1','hesabyar_business_prod_orders_v1','hesabyar_business_inspections_v1','hesabyar_business_clinic_providers_v1','hesabyar_business_clinic_appointments_v1',
   'hesabyar_restaurant_tables_v1','hesabyar_restaurant_orders_v1',
   'hesabyar_restaurant_kitchen_tickets_v1','hesabyar_restaurant_audit_v1','hesabyar_restaurant_menu_v1',
   'hesabyar_restaurant_reservations_v1','hesabyar_restaurant_waste_v1','hesabyar_restaurant_tips_v1',
   'hesabyar_restaurant_zones_v1','hesabyar_restaurant_stations_v1','hesabyar_restaurant_promos_v1','hesabyar_restaurant_loyalty_v1','hesabyar_restaurant_loyalty_rules_v1',
   'hesabyar_restaurant_par_v1','hesabyar_restaurant_staff_v1','hesabyar_restaurant_dispatches_v1','hesabyar_restaurant_settings_v1',
   'hesabyar_restaurant_combos_v1','hesabyar_restaurant_stock_counts_v1','hesabyar_restaurant_gift_cards_v1','hesabyar_restaurant_deposits_v1','hesabyar_restaurant_self_orders_v1','hesabyar_restaurant_eod_v1',
   'hesabyar_chart_accounts_v1','hesabyar_journal_entries_v1','hesabyar_workflow_instances_v1',
   'hesabyar_reminders_v1','hesabyar_budgets_v1',
   'hesabyar_transfers_v1','hesabyar_debts_v1','hesabyar_loans_v1',
   'hesabyar_assets_v1','hesabyar_liabilities_v1','hesabyar_checks_v1',
   'hesabyar_goals_v1','hesabyar_recurring_v1'
  ];
  const stringArrayKeys=['hesabyar_categories_v1','hesabyar_accounts_v1'];
  const objectKeys=['hesabyar_opening_balances_v1','hesabyar_opening_dates_v1','hesabyar_restaurant_printer_v1'];
  const data={};
  for(const key of stringArrayKeys){
   if(!Object.prototype.hasOwnProperty.call(storage,key))continue;
   let value;try{value=JSON.parse(storage[key])}catch{throw Error('ساختار '+key+' قابل خواندن نیست؛ اطلاعات فعلی تغییری نکردند.')}
   if(!Array.isArray(value)||value.some(item=>typeof item!=='string'))throw Error('بخش '+key+' باید فهرست متنی باشد؛ اطلاعات فعلی تغییری نکردند.');
   data[key]=value;
  }
  for(const key of objectKeys){
   if(!Object.prototype.hasOwnProperty.call(storage,key))continue;
   let value;try{value=JSON.parse(storage[key])}catch{throw Error('ساختار '+key+' قابل خواندن نیست؛ اطلاعات فعلی تغییری نکردند.')}
   if(!value||typeof value!=='object'||Array.isArray(value))throw Error('بخش '+key+' باید یک شیء معتبر باشد؛ اطلاعات فعلی تغییری نکردند.');
  }
  for(const key of arrayKeys){
   if(!Object.prototype.hasOwnProperty.call(storage,key))continue;
   let value;try{value=JSON.parse(storage[key])}catch{throw Error('ساختار '+key+' قابل خواندن نیست؛ اطلاعات فعلی تغییری نکردند.')}
   if(!Array.isArray(value))throw Error('بخش '+key+' باید فهرست باشد؛ اطلاعات فعلی تغییری نکردند.');
   if(!stringArrayKeys.includes(key)&&value.some(row=>!row||typeof row!=='object'||Array.isArray(row)))throw Error('یکی از رکوردهای '+key+' ساختار معتبری ندارد؛ اطلاعات فعلی تغییری نکردند.');
   data[key]=value;
  }
  const get=(key)=>data[key]||[];
  if(Object.prototype.hasOwnProperty.call(data,'hesabyar_workflow_instances_v1')){
   if(get('hesabyar_workflow_instances_v1').length>5000)throw Error('تعداد سوابق گردش‌کار در فایل پشتیبان از سقف امن بیشتر است؛ اطلاعات فعلی تغییری نکردند.');
   const requestKeys=new Set();
   for(const row of get('hesabyar_workflow_instances_v1')){
    if(!row||typeof row.workflowId!=='string'||row.id!==row.workflowId||typeof row.requestKey!=='string'||typeof row.requestHash!=='string'||!row.instance||typeof row.instance!=='object'||Array.isArray(row.instance)||row.instance.id!==row.workflowId||!Array.isArray(row.instance.events)||typeof row.recordedAt!=='string'||!Number.isFinite(Date.parse(row.recordedAt)))throw Error('یکی از سوابق گردش‌کار در فایل پشتیبان معتبر نیست؛ اطلاعات فعلی تغییری نکردند.');
    if(requestKeys.has(row.requestKey))throw Error('شناسه عملیات تکراری در سوابق گردش‌کار فایل پشتیبان وجود دارد؛ اطلاعات فعلی تغییری نکردند.');
    requestKeys.add(row.requestKey);
   }
  }
  const validIsoDate=value=>typeof value==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(value)&&(()=>{const d=new Date(value+'T12:00:00');return Number.isFinite(d.getTime())&&d.toISOString().slice(0,10)===value})();
  const validPositiveAmount=value=>(typeof value==='number'||(typeof value==='string'&&/^\d+$/.test(value)))&&Number.isSafeInteger(Number(value))&&Number(value)>0;
  if(Object.prototype.hasOwnProperty.call(data,'hesabyar_transactions_v1')){
   const accounts=Object.prototype.hasOwnProperty.call(data,'hesabyar_accounts_v1')?new Set(get('hesabyar_accounts_v1')):null;
   for(const [index,row] of get('hesabyar_transactions_v1').entries()){
    const account=row&&row.account;
    const accountName=typeof account==='string'&&account.trim()?account:'نقدی';
    if(!row||!['income','expense'].includes(row.type)||!validPositiveAmount(row.amount)||!validIsoDate(row.date)||typeof row.category!=='string'||!row.category.trim()||(account!==undefined&&account!==null&&typeof account!=='string')||(accounts&&!accounts.has(accountName)))
     throw Error('تراکنش شماره '+(index+1)+' در فایل پشتیبان معتبر نیست؛ اطلاعات فعلی تغییری نکردند.');
   }
  }

  const ids=(key)=>new Set(get(key).filter(x=>x.id!==undefined&&x.id!==null).map(x=>String(x.id)));
  const has=(key,id)=>id===undefined||id===null||id===''||ids(key).has(String(id));
  const links=[
   ['hesabyar_business_invoices_v1','partyId','hesabyar_business_parties_v1','طرف حساب فاکتور'],
   ['hesabyar_business_invoices_v1','warehouseId','hesabyar_business_warehouses_v1','انبار فاکتور'],
   ['hesabyar_business_stock_ledger_v1','goodsId','hesabyar_business_goods_v1','کالای گردش موجودی'],
   ['hesabyar_business_stock_ledger_v1','warehouseId','hesabyar_business_warehouses_v1','انبار گردش موجودی'],
   ['hesabyar_business_payroll_v1','employeeId','hesabyar_business_employees_v1','کارمند حقوق'],
   ['hesabyar_business_installments_v1','invoiceId','hesabyar_business_invoices_v1','فاکتور قسط'],
   ['hesabyar_business_payments_v1','invoiceId','hesabyar_business_invoices_v1','فاکتور پرداخت'],
   ['hesabyar_business_cheques_v1','partyId','hesabyar_business_parties_v1','طرف حساب چک'],
   ['hesabyar_business_cheques_v1','invoiceId','hesabyar_business_invoices_v1','فاکتور چک'],
   ['hesabyar_business_recipes_v1','outputGoodId','hesabyar_business_goods_v1','محصول فرمول تولید'],
   ['hesabyar_restaurant_orders_v1','tableId','hesabyar_restaurant_tables_v1','میز سفارش'],
   ['hesabyar_restaurant_orders_v1','partyId','hesabyar_business_parties_v1','مشتری سفارش'],
   ['hesabyar_restaurant_orders_v1','warehouseId','hesabyar_business_warehouses_v1','انبار سفارش'],
   ['hesabyar_restaurant_orders_v1','invoiceId','hesabyar_business_invoices_v1','فاکتور سفارش'],
   ['hesabyar_restaurant_kitchen_tickets_v1','orderId','hesabyar_restaurant_orders_v1','سفارش تیکت آشپزخانه'],
   ['hesabyar_restaurant_kitchen_tickets_v1','goodsId','hesabyar_business_goods_v1','کالای تیکت آشپزخانه'],
   ['hesabyar_restaurant_menu_v1','goodsId','hesabyar_business_goods_v1','کالای منوی رستوران'],
   ['hesabyar_restaurant_menu_v1','recipeId','hesabyar_business_recipes_v1','دستور تهیه منوی رستوران'],
   ['hesabyar_restaurant_orders_v1','waiterId','hesabyar_business_employees_v1','پیشخدمت سفارش'],
   ['hesabyar_restaurant_orders_v1','reservationId','hesabyar_restaurant_reservations_v1','رزرو سفارش'],
   ['hesabyar_restaurant_reservations_v1','tableId','hesabyar_restaurant_tables_v1','میز رزرو'],
   ['hesabyar_restaurant_reservations_v1','orderId','hesabyar_restaurant_orders_v1','سفارش رزرو'],
   ['hesabyar_restaurant_tips_v1','orderId','hesabyar_restaurant_orders_v1','سفارش انعام'],
   ['hesabyar_restaurant_tips_v1','waiterId','hesabyar_business_employees_v1','پیشخدمت انعام'],
   ['hesabyar_restaurant_waste_v1','orderId','hesabyar_restaurant_orders_v1','سفارش ضایعات'],
   ['hesabyar_restaurant_waste_v1','warehouseId','hesabyar_business_warehouses_v1','انبار ضایعات'],
   ['hesabyar_restaurant_kitchen_tickets_v1','stationId','hesabyar_restaurant_stations_v1','ایستگاه تیکت آشپزخانه'],
   ['hesabyar_restaurant_loyalty_v1','partyId','hesabyar_business_parties_v1','مشتری امتیاز باشگاه'],
   ['hesabyar_restaurant_loyalty_v1','orderId','hesabyar_restaurant_orders_v1','سفارش امتیاز باشگاه'],
   ['hesabyar_restaurant_dispatches_v1','orderId','hesabyar_restaurant_orders_v1','سفارش ارسال و پیک'],
   ['hesabyar_restaurant_deposits_v1','reservationId','hesabyar_restaurant_reservations_v1','رزرو بیعانه'],
   ['hesabyar_restaurant_stock_counts_v1','warehouseId','hesabyar_business_warehouses_v1','انبار شمارش'],
   ['hesabyar_restaurant_self_orders_v1','tableId','hesabyar_restaurant_tables_v1','میز سفارش QR'],
   ['hesabyar_restaurant_loyalty_v1','invoiceId','hesabyar_business_invoices_v1','فاکتور امتیاز باشگاه'],
   ['hesabyar_restaurant_par_v1','goodsId','hesabyar_business_goods_v1','کالای سطح نگهداری'],
   ['hesabyar_restaurant_par_v1','warehouseId','hesabyar_business_warehouses_v1','انبار سطح نگهداری'],
   ['hesabyar_restaurant_par_v1','supplierId','hesabyar_business_parties_v1','تأمین‌کننده سطح نگهداری'],
   ['hesabyar_restaurant_staff_v1','employeeId','hesabyar_business_employees_v1','کارمند کاربر رستوران']
  ];
  for(const [from,field,to,label] of links){
   if(!Object.prototype.hasOwnProperty.call(data,from))continue;
   for(const row of get(from)){
    if(row[field]!==undefined&&row[field]!==null&&row[field]!==''&&
       (!Object.prototype.hasOwnProperty.call(data,to)||!has(to,row[field])))
     throw Error('ارتباط '+label+' در فایل پشتیبان معتبر نیست؛ اطلاعات فعلی تغییری نکردند.');
   }
  }
  if(Object.prototype.hasOwnProperty.call(data,'hesabyar_business_recipes_v1')&&Object.prototype.hasOwnProperty.call(data,'hesabyar_business_goods_v1')){
   const goodIds=ids('hesabyar_business_goods_v1');
   for(const recipe of get('hesabyar_business_recipes_v1'))for(const input of (Array.isArray(recipe.inputs)?recipe.inputs:[]))
    if(input&&input.goodsId!==undefined&&!goodIds.has(String(input.goodsId)))throw Error('یکی از مواد اولیه فرمول تولید در فایل پشتیبان وجود ندارد؛ اطلاعات فعلی تغییری نکردند.');
  }
  if(Object.prototype.hasOwnProperty.call(data,'hesabyar_business_productions_v1')){
   for(const row of get('hesabyar_business_productions_v1')){
    if(row.recipeId!==undefined&&(!Object.prototype.hasOwnProperty.call(data,'hesabyar_business_recipes_v1')||!has('hesabyar_business_recipes_v1',row.recipeId)))throw Error('فرمول تولید مرتبط با یک دستور تولید پیدا نشد؛ اطلاعات فعلی تغییری نکردند.');
    if(row.warehouseId!==undefined&&(!Object.prototype.hasOwnProperty.call(data,'hesabyar_business_warehouses_v1')||!has('hesabyar_business_warehouses_v1',row.warehouseId)))throw Error('انبار مرتبط با دستور تولید پیدا نشد؛ اطلاعات فعلی تغییری نکردند.');
   }
  }
  const uniqueIdKeys=arrayKeys.filter(key=>key!=='hesabyar_workflow_instances_v1'&&Object.prototype.hasOwnProperty.call(data,key));
  for(const key of uniqueIdKeys){
   const seen=new Set();
   for(const row of get(key)){
    if(row.id===undefined||row.id===null||row.id==='')continue;
    const id=String(row.id);
    if(seen.has(id))throw Error('شناسه تکراری در بخش '+key+' وجود دارد؛ اطلاعات فعلی تغییری نکردند.');
    seen.add(id);
   }
  }
  if(Object.prototype.hasOwnProperty.call(data,'hesabyar_restaurant_orders_v1')){
   const goods=ids('hesabyar_business_goods_v1');
   for(const [index,order] of get('hesabyar_restaurant_orders_v1').entries()){
    if(!order.partyId||!order.warehouseId||(order.serviceType==='dine_in'&&!order.tableId))throw Error('مشتری، انبار یا میز سفارش رستورانی شماره '+(index+1)+' معتبر نیست؛ اطلاعات فعلی تغییری نکردند.');
    // سفارش باز یا لغوشده بدون فاکتور می‌تواند بدون قلم باشد (نشاندن رزرو پیش از ثبت اقلام).
    if(!Array.isArray(order.lines)||(order.lines.length<1&&!(!order.invoiceId&&['open','cancelled'].includes(order.status))))throw Error('سفارش رستورانی شماره '+(index+1)+' فاقد اقلام معتبر است؛ اطلاعات فعلی تغییری نکردند.');
    for(const line of order.lines){
     if(!line||typeof line!=='object'||Array.isArray(line)||!line.goodsId||!has('hesabyar_business_goods_v1',line.goodsId)||!Object.prototype.hasOwnProperty.call(data,'hesabyar_business_goods_v1'))throw Error('کالای یکی از اقلام سفارش رستورانی معتبر نیست؛ اطلاعات فعلی تغییری نکردند.');
     if(!Number.isFinite(Number(line.quantity))||Number(line.quantity)<=0||!Number.isSafeInteger(Number(line.unitPrice))||Number(line.unitPrice)<0)throw Error('تعداد یا قیمت یکی از اقلام سفارش رستورانی معتبر نیست؛ اطلاعات فعلی تغییری نکردند.');
    }
   }
  }
  for(const key of ['hesabyar_restaurant_tips_v1','hesabyar_restaurant_waste_v1']){
   if(!Object.prototype.hasOwnProperty.call(data,key))continue;
   for(const [index,row] of get(key).entries()){
    const amount=key==='hesabyar_restaurant_tips_v1'?row.amount:row.total;
    if(!Number.isSafeInteger(Number(amount))||Number(amount)<0)throw Error('مبلغ ردیف '+(index+1)+' در بخش '+key+' معتبر نیست؛ اطلاعات فعلی تغییری نکردند.');
    if(key==='hesabyar_restaurant_tips_v1'&&!['tip','payout','pool_in','pool_out'].includes(row.kind))throw Error('نوع ردیف انعام شماره '+(index+1)+' معتبر نیست؛ اطلاعات فعلی تغییری نکردند.');
   }
  }
  if(Object.prototype.hasOwnProperty.call(data,'hesabyar_restaurant_loyalty_v1')){
   for(const [index,row] of get('hesabyar_restaurant_loyalty_v1').entries()){
    const points=Number(row.points),value=Number(row.value??0);
    if(!['earn','redeem','reverse','restore','expire'].includes(row.kind)||!row.partyId||!Number.isSafeInteger(points)||points===0||!Number.isSafeInteger(value)||(row.kind==='earn'||row.kind==='restore'?points<0||value<0:points>0||value>0))throw Error('ردیف امتیاز باشگاه شماره '+(index+1)+' معتبر نیست؛ اطلاعات فعلی تغییری نکردند.');
   }
  }
  if(Object.prototype.hasOwnProperty.call(data,'hesabyar_restaurant_dispatches_v1')){
   for(const [index,row] of get('hesabyar_restaurant_dispatches_v1').entries()){
    if(!row||!row.id||!row.orderId||!['assigned','out_for_delivery','delivered','failed','cancelled'].includes(row.status)||String(row.courier||'').trim().length<2||!Array.isArray(row.events))throw Error('ردیف ارسال و پیک شماره '+(index+1)+' معتبر نیست؛ اطلاعات فعلی تغییری نکردند.');
   }
  }
  if(Object.prototype.hasOwnProperty.call(data,'hesabyar_restaurant_gift_cards_v1')){
   for(const [index,row] of get('hesabyar_restaurant_gift_cards_v1').entries()){
    if(!row||!row.id||!/^[A-Z0-9]{6,20}$/.test(String(row.code||''))||!['active','expired','refunded'].includes(row.status)||!Array.isArray(row.events)||!row.events.length||row.events.some(e=>!e||!['issue','reload','redeem','expire','refund'].includes(e.kind)||!Number.isSafeInteger(Number(e.amount))||Number(e.amount)<0||(e.breakage!==undefined&&!Number.isSafeInteger(Number(e.breakage)))))throw Error('ردیف کارت هدیه شماره '+(index+1)+' معتبر نیست؛ اطلاعات فعلی تغییری نکردند.');
   }
  }
  if(Object.prototype.hasOwnProperty.call(data,'hesabyar_restaurant_deposits_v1')){
   for(const [index,row] of get('hesabyar_restaurant_deposits_v1').entries()){
    const a=Number(row&&row.amount),r=Number(row&&row.remaining);
    if(!row||!row.id||!['held','applied','refunded','forfeited'].includes(row.status)||!Number.isSafeInteger(a)||a<=0||!Number.isSafeInteger(r)||r<0||r>a||!Array.isArray(row.events))throw Error('ردیف بیعانه رزرو شماره '+(index+1)+' معتبر نیست؛ اطلاعات فعلی تغییری نکردند.');
   }
  }
  if(Object.prototype.hasOwnProperty.call(data,'hesabyar_restaurant_combos_v1')){
   for(const [index,row] of get('hesabyar_restaurant_combos_v1').entries()){
    if(!row||!row.id||String(row.name||'').trim().length<2||!Number.isSafeInteger(Number(row.price))||Number(row.price)<=0||!Array.isArray(row.components)||row.components.length<2||row.components.some(c=>!c||!c.goodsId||!(Number(c.quantity)>0)))throw Error('منوی ست شماره '+(index+1)+' معتبر نیست؛ اطلاعات فعلی تغییری نکردند.');
   }
  }
  if(Object.prototype.hasOwnProperty.call(data,'hesabyar_restaurant_stock_counts_v1')){
   for(const [index,row] of get('hesabyar_restaurant_stock_counts_v1').entries()){
    if(!row||!row.id||!['open','posted','cancelled'].includes(row.status)||!Array.isArray(row.lines))throw Error('انبارگردانی شماره '+(index+1)+' معتبر نیست؛ اطلاعات فعلی تغییری نکردند.');
   }
  }
  if(Object.prototype.hasOwnProperty.call(data,'hesabyar_restaurant_self_orders_v1')){
   for(const [index,row] of get('hesabyar_restaurant_self_orders_v1').entries()){
    if(!row||!row.id||!['pending','accepted','rejected'].includes(row.status)||!Array.isArray(row.items)||!row.items.length)throw Error('سفارش QR شماره '+(index+1)+' معتبر نیست؛ اطلاعات فعلی تغییری نکردند.');
   }
  }
  if(Object.prototype.hasOwnProperty.call(data,'hesabyar_restaurant_settings_v1')){
   for(const [index,row] of get('hesabyar_restaurant_settings_v1').entries()){
    const m=row&&row.pinSessionMinutes;
    if(!row||typeof row.id!=='string'||(m!==undefined&&(!Number.isSafeInteger(m)||m<1||m>60)))throw Error('تنظیمات رستوران ردیف '+(index+1)+' معتبر نیست؛ اطلاعات فعلی تغییری نکردند.');
   }
  }
  if(Object.prototype.hasOwnProperty.call(data,'hesabyar_restaurant_promos_v1')){
   for(const [index,row] of get('hesabyar_restaurant_promos_v1').entries()){
    if(!['rule','promo'].includes(row.kind)||!['percent','amount'].includes(row.type)||!(Number(row.value)>0)||(row.kind==='promo'&&!/^[A-Z0-9_-]{3,20}$/.test(String(row.code||'')))||(row.type==='amount'&&!Number.isSafeInteger(Number(row.value)))||(row.type==='percent'&&Number(row.value)>100))throw Error('قاعده قیمت یا کد تخفیف شماره '+(index+1)+' معتبر نیست؛ اطلاعات فعلی تغییری نکردند.');
   }
  }
  if(Object.prototype.hasOwnProperty.call(data,'hesabyar_restaurant_staff_v1')){
   for(const [index,row] of get('hesabyar_restaurant_staff_v1').entries()){
    if(!row.employeeId||typeof row.employeeId!=='string'||(row.pinHash!==undefined&&row.pinHash!==null&&!/^[0-9a-f]{64}$/.test(String(row.pinHash))))throw Error('کاربر رستوران شماره '+(index+1)+' معتبر نیست؛ اطلاعات فعلی تغییری نکردند.');
   }
  }
  if(Object.prototype.hasOwnProperty.call(data,'hesabyar_restaurant_par_v1')){
   for(const [index,row] of get('hesabyar_restaurant_par_v1').entries()){
    if(!(Number(row.par)>0)||!row.goodsId||!row.warehouseId)throw Error('سطح نگهداری شماره '+(index+1)+' معتبر نیست؛ اطلاعات فعلی تغییری نکردند.');
   }
  }
  if(Object.prototype.hasOwnProperty.call(data,'hesabyar_restaurant_reservations_v1')){
   for(const [index,r] of get('hesabyar_restaurant_reservations_v1').entries()){
    if(!/^\d{4}-\d{2}-\d{2}$/.test(String(r.date||''))||!/^\d{2}:\d{2}$/.test(String(r.time||''))||!['booked','confirmed','seated','cancelled','no_show'].includes(r.status)||!Number.isInteger(Number(r.partySize))||Number(r.partySize)<1)throw Error('ساختار رزرو رستوران شماره '+(index+1)+' معتبر نیست؛ اطلاعات فعلی تغییری نکردند.');
   }
  }
  if(Object.prototype.hasOwnProperty.call(data,'hesabyar_restaurant_kitchen_tickets_v1')){
   for(const [index,ticket] of get('hesabyar_restaurant_kitchen_tickets_v1').entries()){
    const order=get('hesabyar_restaurant_orders_v1').find(x=>x.id===ticket.orderId);
    if(!ticket.orderId||!ticket.goodsId||!order||!Number.isInteger(ticket.lineIndex)||ticket.lineIndex<0||ticket.lineIndex>=order.lines.length||order.lines[ticket.lineIndex].goodsId!==ticket.goodsId||!Number.isFinite(Number(ticket.quantity))||Number(ticket.quantity)<=0)throw Error('ساختار یا ارجاع تیکت آشپزخانه شماره '+(index+1)+' معتبر نیست؛ اطلاعات فعلی تغییری نکردند.');
   }
  }
  if(Object.prototype.hasOwnProperty.call(data,'hesabyar_journal_entries_v1')){
   const chart=get('hesabyar_chart_accounts_v1');
   // app-core.js uses DEFAULT_CHART when the chart is absent or empty.
   const fallbackCodes=['1001','1002','1101','1102','1103','1201','1301','1302','1401','2001','2002','2003','2101','2102','2202','2301','3001','3101','4001','4010','4101','5001','5101','5102','5103'];
   const codes=new Set((chart.length?chart.map(x=>String(x.code)):fallbackCodes));
   const seenSourceKeys=new Set();
   for(const voucher of get('hesabyar_journal_entries_v1')){const key=typeof voucher.sourceKey==='string'?voucher.sourceKey.trim():'';if(!key)continue;if(seenSourceKeys.has(key))throw Error('شناسه منبع تکراری در اسناد حسابداری وجود دارد؛ اطلاعات فعلی تغییری نکردند.');seenSourceKeys.add(key);}
   for(const [index,v] of get('hesabyar_journal_entries_v1').entries()){
    if(!Array.isArray(v.lines)||v.lines.length<2)throw Error('سند حسابداری شماره '+(index+1)+' ناقص است؛ اطلاعات فعلی تغییری نکردند.');
    let debit=0,credit=0;
    for(const line of v.lines){
     const d=Number(line&&line.debit||0),c=Number(line&&line.credit||0);
     if(!line||!Number.isSafeInteger(d)||!Number.isSafeInteger(c)||d<0||c<0||(d>0&&c>0)||(!d&&!c)||!codes.has(String(line.accountCode)))throw Error('ردیف سند حسابداری شماره '+(index+1)+' معتبر نیست؛ اطلاعات فعلی تغییری نکردند.');
     debit+=d;credit+=c;
     if(!Number.isSafeInteger(debit)||!Number.isSafeInteger(credit))throw Error('جمع سند حسابداری از محدوده امن خارج است؛ اطلاعات فعلی تغییری نکردند.');
    }
    if(debit<=0||debit!==credit)throw Error('سند حسابداری شماره '+(index+1)+' تراز نیست؛ اطلاعات فعلی تغییری نکردند.');
   }
  }
  return true;
 }
window.HesabyarBackupValidation={validateStorage:validateBackupStorage};
})();
