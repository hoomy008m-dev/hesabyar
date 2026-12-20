/* Shared HesabYar backup validator used by both restore paths. */
(()=>{'use strict';
function validateBackupStorage(storage){
  const arrayKeys=[
   'hesabyar_transactions_v1','hesabyar_transfers_v1','hesabyar_reminders_v1','hesabyar_budgets_v1','hesabyar_debts_v1','hesabyar_loans_v1','hesabyar_assets_v1','hesabyar_liabilities_v1','hesabyar_checks_v1','hesabyar_goals_v1','hesabyar_recurring_v1',
   'hesabyar_business_parties_v1','hesabyar_business_goods_v1','hesabyar_business_warehouses_v1',
   'hesabyar_business_invoices_v1','hesabyar_business_stock_ledger_v1','hesabyar_business_payments_v1',
   'hesabyar_business_transfers_v1','hesabyar_business_adjustments_v1','hesabyar_business_bank_accounts_v1',
   'hesabyar_business_cheques_v1','hesabyar_business_recipes_v1','hesabyar_business_productions_v1',
   'hesabyar_business_branches_v1','hesabyar_business_employees_v1','hesabyar_business_payroll_v1',
   'hesabyar_business_installments_v1','hesabyar_business_reconciliations_v1',
   'hesabyar_business_audit_events_v1','hesabyar_business_cost_centers_v1',
   'hesabyar_business_projects_v1','hesabyar_business_serials_v1',
   'hesabyar_restaurant_tables_v1','hesabyar_restaurant_orders_v1',
   'hesabyar_restaurant_kitchen_tickets_v1','hesabyar_restaurant_audit_v1',
   'hesabyar_chart_accounts_v1','hesabyar_journal_entries_v1'
  ];
  const data={};
  for(const key of arrayKeys){
   if(!Object.prototype.hasOwnProperty.call(storage,key))continue;
   let value;try{value=JSON.parse(storage[key])}catch{throw Error('ساختار '+key+' قابل خواندن نیست؛ اطلاعات فعلی تغییری نکردند.')}
   if(!Array.isArray(value))throw Error('بخش '+key+' باید فهرست باشد؛ اطلاعات فعلی تغییری نکردند.');
   if(value.some(row=>!row||typeof row!=='object'||Array.isArray(row)))throw Error('یکی از رکوردهای '+key+' ساختار معتبری ندارد؛ اطلاعات فعلی تغییری نکردند.');
   data[key]=value;
  }
  // Core string collections and opening-balance maps use different schemas
  // from the record arrays above, so validate them explicitly.
  for(const key of ['hesabyar_accounts_v1','hesabyar_categories_v1']){
   if(!Object.prototype.hasOwnProperty.call(storage,key))continue;
   let value;try{value=JSON.parse(storage[key])}catch{throw Error('ساختار '+key+' قابل خواندن نیست؛ اطلاعات فعلی تغییری نکردند.')}
   if(!Array.isArray(value)||value.some(x=>typeof x!=='string'||!x.trim())||new Set(value).size!==value.length)
    throw Error('فهرست '+key+' باید شامل متن‌های غیرخالی و بدون تکرار باشد؛ اطلاعات فعلی تغییری نکردند.');
  }
  for(const [key,kind] of [['hesabyar_opening_balances_v1','balance'],['hesabyar_opening_dates_v1','date']]){
   if(!Object.prototype.hasOwnProperty.call(storage,key))continue;
   let value;try{value=JSON.parse(storage[key])}catch{throw Error('ساختار '+key+' قابل خواندن نیست؛ اطلاعات فعلی تغییری نکردند.')}
   if(!value||typeof value!=='object'||Array.isArray(value))throw Error('ساختار '+key+' باید یک شیء معتبر باشد؛ اطلاعات فعلی تغییری نکردند.');
   for(const [name,entry] of Object.entries(value)){
    if(!name.trim()||(kind==='balance'&&((typeof entry!=='number'&&typeof entry!=='string')||(typeof entry==='string'&&!entry.trim())||!Number.isSafeInteger(Number(entry))))||(kind==='date'&&(typeof entry!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(entry)||(()=>{const d=new Date(entry+'T12:00:00');return !Number.isFinite(d.getTime())||d.toISOString().slice(0,10)!==entry})())))
     throw Error('یکی از مقادیر '+key+' معتبر نیست؛ اطلاعات فعلی تغییری نکردند.');
   }
  }
  if(Object.prototype.hasOwnProperty.call(data,'hesabyar_chart_accounts_v1')){
   const chart=data['hesabyar_chart_accounts_v1'],codes=new Set(),names=new Set(),sources=new Set();
   for(const [index,account] of chart.entries()){
    const code=account&&account.code!==undefined&&account.code!==null?String(account.code):'';
    const name=account&&typeof account.name==='string'?account.name.trim():'';
    const type=account&&account.type;
    const source=account&&account.sourceKey?String(account.sourceKey):'';
    if(!/^\\d{3,8}$/.test(code)||!name||!['asset','liability','equity','revenue','expense'].includes(type)||codes.has(code)||names.has(name)||(source&&sources.has(source)))
     throw Error('ساختار کدینگ حساب‌ها در ردیف '+(index+1)+' معتبر یا یکتا نیست؛ اطلاعات فعلی تغییری نکردند.');
    codes.add(code);names.add(name);if(source)sources.add(source);
   }
  }
  const get=(key)=>data[key]||[];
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
   ['hesabyar_restaurant_kitchen_tickets_v1','goodsId','hesabyar_business_goods_v1','کالای تیکت آشپزخانه']
  ];
  for(const [from,field,to,label] of links){
   if(!Object.prototype.hasOwnProperty.call(data,from))continue;
   for(const row of get(from)){
    if(row[field]!==undefined&&row[field]!==null&&row[field]!==''&&
       (!Object.prototype.hasOwnProperty.call(data,to)||!has(to,row[field])))
     throw Error('ارتباط '+label+' در فایل پشتیبان معتبر نیست؛ اطلاعات فعلی تغییری نکردند.');
   }
  }
  // Validate second-level business links that are stored inside invoice, payment and stock rows.
  if(Object.prototype.hasOwnProperty.call(data,'hesabyar_business_invoices_v1')){
   for(const [index,invoice] of get('hesabyar_business_invoices_v1').entries()){
    if(!Array.isArray(invoice.lines))throw Error('اقلام فاکتور شماره '+(index+1)+' در فایل پشتیبان معتبر نیست؛ اطلاعات فعلی تغییری نکردند.');
    for(const line of invoice.lines){
     if(line&&line.goodsId!==undefined&&line.goodsId!==null&&line.goodsId!==''&&
       (!Object.prototype.hasOwnProperty.call(data,'hesabyar_business_goods_v1')||!has('hesabyar_business_goods_v1',line.goodsId)))
      throw Error('کالای یکی از ردیف‌های فاکتور در فایل پشتیبان پیدا نشد؛ اطلاعات فعلی تغییری نکردند.');
    }
   }
  }
  if(Object.prototype.hasOwnProperty.call(data,'hesabyar_business_stock_ledger_v1')){
   for(const row of get('hesabyar_business_stock_ledger_v1')){
    if(row.invoiceId!==undefined&&row.invoiceId!==null&&row.invoiceId!==''&&
      (!Object.prototype.hasOwnProperty.call(data,'hesabyar_business_invoices_v1')||!has('hesabyar_business_invoices_v1',row.invoiceId)))
     throw Error('فاکتور مرتبط با گردش موجودی در فایل پشتیبان پیدا نشد؛ اطلاعات فعلی تغییری نکردند.');
    if(row.productionId!==undefined&&row.productionId!==null&&row.productionId!==''&&
      (!Object.prototype.hasOwnProperty.call(data,'hesabyar_business_productions_v1')||!has('hesabyar_business_productions_v1',row.productionId)))
     throw Error('دستور تولید مرتبط با گردش موجودی در فایل پشتیبان پیدا نشد؛ اطلاعات فعلی تغییری نکردند.');
   }
  }
  if(Object.prototype.hasOwnProperty.call(data,'hesabyar_business_payments_v1')){
   for(const row of get('hesabyar_business_payments_v1')){
    if(row.installmentId!==undefined&&row.installmentId!==null&&row.installmentId!==''&&
      (!Object.prototype.hasOwnProperty.call(data,'hesabyar_business_installments_v1')||!has('hesabyar_business_installments_v1',row.installmentId)))
     throw Error('قسط مرتبط با پرداخت در فایل پشتیبان پیدا نشد؛ اطلاعات فعلی تغییری نکردند.');
   }
  }
  if(Object.prototype.hasOwnProperty.call(data,'hesabyar_business_productions_v1')){
   for(const row of get('hesabyar_business_productions_v1')){
    if(row.outputGoodId!==undefined&&row.outputGoodId!==null&&row.outputGoodId!==''&&
      (!Object.prototype.hasOwnProperty.call(data,'hesabyar_business_goods_v1')||!has('hesabyar_business_goods_v1',row.outputGoodId)))
     throw Error('کالای خروجی دستور تولید در فایل پشتیبان پیدا نشد؛ اطلاعات فعلی تغییری نکردند.');
   }
  }
  if(Object.prototype.hasOwnProperty.call(data,'hesabyar_chart_accounts_v1')&&get('hesabyar_chart_accounts_v1').length===0)throw Error('کدینگ حساب‌ها در فایل پشتیبان خالی است؛ اطلاعات فعلی تغییری نکردند.');
  if(Object.prototype.hasOwnProperty.call(data,'hesabyar_journal_entries_v1')){
   const linkedCollections=[
    ['business:invoice:','hesabyar_business_invoices_v1','فاکتور'],
    ['business:settlement:','hesabyar_business_payments_v1','پرداخت فاکتور'],
    ['business:installment:','hesabyar_business_payments_v1','پرداخت قسط'],
    ['business:production:','hesabyar_business_productions_v1','تولید'],
    ['business:payroll:','hesabyar_business_payroll_v1','حقوق'],
    ['business:adjustment:','hesabyar_business_adjustments_v1','اصلاح موجودی'],
    ['business:reclass:','hesabyar_business_recipes_v1','فرمول تولید']
   ];
   for(const voucher of get('hesabyar_journal_entries_v1')){
    const source=String(voucher.sourceKey||'');
    let relation=null,linkedId='';
    if(source.startsWith('business:cheque:')){
     relation=['hesabyar_business_cheques_v1','چک'];
     linkedId=source.slice('business:cheque:'.length).split(':')[0];
    }else{
     const prefix=linkedCollections.find(([key])=>source.startsWith(key));
     if(prefix){relation=[prefix[1],prefix[2]];linkedId=source.slice(prefix[0].length);}
    }
    if(relation&&(!linkedId||!Object.prototype.hasOwnProperty.call(data,relation[0])||!has(relation[0],linkedId)))
     throw Error('سند دفتر روزنامه به '+relation[1]+' ناموجود در فایل پشتیبان متصل است؛ اطلاعات فعلی تغییری نکردند.');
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
  const uniqueIdKeys=arrayKeys.filter(key=>Object.prototype.hasOwnProperty.call(data,key));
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
    if(!Array.isArray(order.lines)||order.lines.length<1)throw Error('سفارش رستورانی شماره '+(index+1)+' فاقد اقلام معتبر است؛ اطلاعات فعلی تغییری نکردند.');
    for(const line of order.lines){
     if(!line||typeof line!=='object'||Array.isArray(line)||!line.goodsId||!has('hesabyar_business_goods_v1',line.goodsId)||!Object.prototype.hasOwnProperty.call(data,'hesabyar_business_goods_v1'))throw Error('کالای یکی از اقلام سفارش رستورانی معتبر نیست؛ اطلاعات فعلی تغییری نکردند.');
     if(!Number.isFinite(Number(line.quantity))||Number(line.quantity)<=0||!Number.isSafeInteger(Number(line.unitPrice))||Number(line.unitPrice)<0)throw Error('تعداد یا قیمت یکی از اقلام سفارش رستورانی معتبر نیست؛ اطلاعات فعلی تغییری نکردند.');
    }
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
   // Older valid backups may omit the chart key; mirror the app's built-in chart plus business-operation accounts.
   const fallbackCodes=['1001','1002','1101','1201','2001','2101','3001','3101','4001','4101','5001','5101','1102','1301','1302','1401','2002','2101','2201','4010','5102','2003'];
   if(chart.length){
    const seenCodes=new Set();
    for(const account of chart){
     const code=account&&account.code!==undefined&&account.code!==null?String(account.code).trim():'';
     if(!code||seenCodes.has(code))throw Error('کدینگ حساب‌ها در فایل پشتیبان دارای کد خالی یا تکراری است؛ اطلاعات فعلی تغییری نکردند.');
     seenCodes.add(code);
    }
   }
   const legacyCodes=new Set(fallbackCodes);
   for(const account of get('hesabyar_business_bank_accounts_v1'))if(account&&account.accountCode)legacyCodes.add(String(account.accountCode));
   for(const payment of get('hesabyar_business_payments_v1'))if(payment&&payment.cashCode)legacyCodes.add(String(payment.cashCode));
   for(const cheque of get('hesabyar_business_cheques_v1'))if(cheque&&cheque.accountCode)legacyCodes.add(String(cheque.accountCode));
   for(const row of get('hesabyar_business_reconciliations_v1'))if(row&&row.accountCode)legacyCodes.add(String(row.accountCode));
   const effectiveChart=chart.length?chart:Array.from(legacyCodes,code=>({code}));
   const codes=new Set(effectiveChart.map(x=>String(x.code)));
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
