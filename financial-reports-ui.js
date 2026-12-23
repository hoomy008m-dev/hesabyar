/* Adds report actions inside the existing reports section; never creates a floating overlay. */
(function(root){
 'use strict';
 function esc(v){return String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
 function readAppData(){
  let storage;
  try{storage=root.localStorage}catch(error){throw new Error('دسترسی به فضای ذخیره‌سازی گزارش‌ها ممکن نیست. داده‌های مالی تغییر نکرده‌اند.')}
  const read=(key,label)=>{
   let raw;
   try{raw=storage.getItem(key)}catch(error){throw new Error('خواندن '+label+' ناموفق بود. گزارش برای جلوگیری از نمایش اطلاعات ناقص متوقف شد.')}
   if(raw===null)return [];
   let value;
   try{value=JSON.parse(raw)}catch(error){throw new Error('داده‌های '+label+' خراب یا غیرقابل‌خواندن است. ابتدا پشتیبان‌گیری و سلامت داده‌ها را بررسی کن.')}
   if(!Array.isArray(value))throw new TypeError('ساختار داده‌های '+label+' معتبر نیست؛ گزارش با اطلاعات ناقص ساخته نشد.');
   return value;
  };
  return {
   transactions:read('hesabyar_transactions_v1','تراکنش‌ها'),
   debts:read('hesabyar_debts_v1','بدهی‌ها'),
   budgets:read('hesabyar_budgets_v1','بودجه‌ها')
  };
 }
 function moneyLabel(value){return new Intl.NumberFormat('fa-IR',{maximumFractionDigits:0}).format(value)+' تومان'}
 const AGING_LABELS={current:'جاری / سررسیدنشده',due1to30:'۱ تا ۳۰ روز گذشته از سررسید',due31to60:'۳۱ تا ۶۰ روز گذشته از سررسید',due61to90:'۶۱ تا ۹۰ روز گذشته از سررسید',dueOver90:'بیش از ۹۰ روز گذشته از سررسید',missingDueDate:'بدون تاریخ سررسید'};
 function renderRows(rows,columns){
  return '<div class="table-wrap"><table><thead><tr>'+columns.map(c=>'<th>'+esc(c.label)+'</th>').join('')+'</tr></thead><tbody>'+rows.map(r=>'<tr>'+columns.map(c=>'<td>'+esc(c.value(r))+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>';
 }
 function showCashFlow(options={}){
  const data=readAppData(),rows=root.HesabyarReports.buildCashFlow(data.transactions,options);
  return renderRows(rows,[{label:'ماه',value:r=>r.month},{label:'درآمد',value:r=>moneyLabel(r.income)},{label:'هزینه',value:r=>moneyLabel(r.expense)},{label:'برآیند',value:r=>moneyLabel(r.net)}]);
 }
 function showAging(options={}){
  const result=root.HesabyarReports.buildDebtAging(readAppData().debts,options);
  return renderRows(Object.entries(result.buckets).map(([bucket,amount])=>({bucket:AGING_LABELS[bucket]||bucket,amount})),[{label:'گروه سررسید',value:r=>r.bucket},{label:'مانده',value:r=>moneyLabel(r.amount)}]);
 }
 function showBudget(options={}){
  const data=readAppData(),rows=root.HesabyarReports.buildBudgetForecast(data.transactions,data.budgets,options);
  return renderRows(rows,[{label:'دسته',value:r=>r.category},{label:'بودجه',value:r=>moneyLabel(r.budget)},{label:'هزینه',value:r=>moneyLabel(r.spent)},{label:'پیش‌بینی',value:r=>moneyLabel(r.projected)},{label:'وضعیت',value:r=>r.unbudgeted?'بدون بودجه':r.overBudget?'بیش‌ازبودجه':'در محدوده'}]);
 }
 function install(){
  const section=root.document?.getElementById('reportsSection');if(!section||section.dataset.hesabyarExtendedReports==='1')return false;
  const host=section.querySelector('.panel')||section;const wrap=root.document.createElement('section');wrap.className='panel';wrap.id='hesabyarExtendedReports';
  const heading=root.document.createElement('h3');heading.textContent='گزارش‌های تکمیلی مالی';wrap.appendChild(heading);
  const nav=root.document.createElement('div');nav.className='actions';
  for(const [key,label] of [['cash','جریان نقدی'],['aging','سن بدهی‌ها'],['budget','پیش‌بینی بودجه']]){const b=root.document.createElement('button');b.type='button';b.className='secondary';b.textContent=label;b.dataset.report=key;nav.appendChild(b)}
  const output=root.document.createElement('div');output.id='hesabyarExtendedReportOutput';output.setAttribute('aria-live','polite');wrap.append(nav,output);host.appendChild(wrap);
  nav.addEventListener('click',e=>{const b=e.target.closest('button[data-report]');if(!b)return;try{const html=b.dataset.report==='cash'?showCashFlow():b.dataset.report==='aging'?showAging():showBudget();output.innerHTML=html}catch(err){output.textContent=err.message||'ساخت گزارش ناموفق بود.'}});
  section.dataset.hesabyarExtendedReports='1';return true;
 }
 const api=Object.freeze({install,showCashFlow,showAging,showBudget});
 if(typeof module!=='undefined'&&module.exports)module.exports=api;
 root.HesabyarReportsUI=api;
})(typeof window!=='undefined'?window:globalThis);
