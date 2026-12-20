/* Ledger-based financial statements. Reports fail closed on invalid or unbalanced posted vouchers. */
(function(root){
 'use strict';
 const TYPES=new Set(['asset','liability','equity','revenue','expense']);
 const SKIP=new Set(['void','cancelled','canceled','draft','deleted']);
 const safe=(n,label)=>{if(!Number.isSafeInteger(n)||n<0)throw new TypeError(label+' باید عدد صحیح و غیرمنفی باشد.');return n};
 const addSafe=(a,b,label)=>{const value=a+b;if(!Number.isSafeInteger(value))throw new RangeError(label+' از محدوده عدد صحیح امن خارج شد.');return value};
 function isoDate(value,label='تاریخ سند'){
  if(typeof value!=='string'||!value.trim())throw new TypeError(label+' سند الزامی است.');
  const raw=value.trim();
  if(/^\d{4}-\d{2}-\d{2}$/.test(raw)){
   const d=new Date(raw+'T12:00:00Z');if(Number.isNaN(d.getTime())||d.toISOString().slice(0,10)!==raw)throw new TypeError(label+' معتبر نیست.');return raw;
  }
  if(typeof root.jalaliToIso==='function'){
   const converted=root.jalaliToIso(raw);
   if(typeof converted==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(converted)){
    const d=new Date(converted+'T12:00:00Z');if(!Number.isNaN(d.getTime())&&d.toISOString().slice(0,10)===converted)return converted;
   }
  }
  throw new TypeError(label+' باید تاریخ معتبر شمسی یا ISO باشد.');
 }
 function normalize(accounts,vouchers){
  if(!Array.isArray(accounts)||!Array.isArray(vouchers))throw new TypeError('کدینگ حساب‌ها و اسناد دفتر کل باید آرایه باشند.');
  const map=new Map();
  for(const a of accounts){
   if(!a||a.code==null||!String(a.code).trim()||!TYPES.has(a.type)||typeof a.name!=='string'||!a.name.trim())throw new TypeError('یکی از سرفصل‌های حسابداری ساختار معتبر ندارد.');
   const code=String(a.code);if(map.has(code))throw new Error('کد حساب تکراری است: '+code);map.set(code,{code,name:a.name,type:a.type});
  }
  const posted=[];
  for(const v of vouchers){
   if(!v||SKIP.has(String(v.status||'').toLowerCase()))continue;
   const date=isoDate(v.date);
   if(!Array.isArray(v.lines)||v.lines.length<2)throw new Error('سند '+(v.ref||v.id||'بدون شماره')+' حداقل دو ردیف معتبر ندارد.');
   let debit=0,credit=0;
   const lines=v.lines.map((line,index)=>{
    if(!line||line.accountCode==null)throw new Error('کد حساب در ردیف '+(index+1)+' سند معتبر نیست.');
    const code=String(line.accountCode),account=map.get(code);if(!account)throw new Error('سند '+(v.ref||v.id||'')+' به حساب تعریف‌نشده '+code+' ارجاع می‌دهد.');
    const d=safe(Number(line.debit||0),'بدهکار'),c=safe(Number(line.credit||0),'بستانکار');
    if((d&&c)||(!d&&!c))throw new Error('ردیف '+(index+1)+' سند '+(v.ref||v.id||'')+' باید فقط یک طرف بدهکار یا بستانکار داشته باشد.');
    debit=addSafe(debit,d,'جمع بدهکار سند');credit=addSafe(credit,c,'جمع بستانکار سند');
    return {accountCode:code,debit:d,credit:c,account};
   });
   if(debit<=0||debit!==credit)throw new Error('سند '+(v.ref||v.id||'بدون شماره')+' تراز نیست؛ گزارش متوقف شد.');
   posted.push({id:String(v.id||v.voucherId||''),ref:String(v.ref||v.voucherId||v.id||'—'),date,description:String(v.description||''),sourceKey:String(v.sourceKey||''),debit,credit,lines});
  }
  return {accounts:[...map.values()],vouchers:posted};
 }
 function calculate(accounts,vouchers,options={}){
  const data=normalize(accounts,vouchers),from=options.from?isoDate(options.from,'از تاریخ'):null,to=options.to?isoDate(options.to,'تا تاریخ'):null,asOf=options.asOf?isoDate(options.asOf,'تاریخ ترازنامه'):to;
  if(from&&to&&from>to)throw new RangeError('بازه گزارش معکوس است.');
  const inRange=v=>v.date>= (from||'0000-01-01')&&(!to||v.date<=to),atDate=v=>!asOf||v.date<=asOf;
  const totals=new Map(data.accounts.map(a=>[a.code,{account:a,debit:0,credit:0}]));
  for(const v of data.vouchers)if(atDate(v))for(const l of v.lines){const row=totals.get(l.accountCode);row.debit=addSafe(row.debit,l.debit,'جمع بدهکار حساب');row.credit=addSafe(row.credit,l.credit,'جمع بستانکار حساب');}
  const balance=(row)=>row.account.type==='asset'||row.account.type==='expense'?row.debit-row.credit:row.credit-row.debit;
  const trial=[...totals.values()].map(row=>({...row,balance:balance(row)})).filter(x=>x.debit||x.credit).sort((a,b)=>a.account.code.localeCompare(b.account.code,'en'));
  const tbDebit=trial.reduce((n,x)=>addSafe(n,x.debit,'جمع بدهکار تراز آزمایشی'),0),tbCredit=trial.reduce((n,x)=>addSafe(n,x.credit,'جمع بستانکار تراز آزمایشی'),0);
  const plRows=data.accounts.filter(a=>['revenue','expense'].includes(a.type)).map(account=>{let debit=0,credit=0;for(const v of data.vouchers)if(inRange(v))for(const l of v.lines)if(l.accountCode===account.code){debit=addSafe(debit,l.debit,'بدهکار صورت سود و زیان');credit=addSafe(credit,l.credit,'بستانکار صورت سود و زیان')}return {account,debit,credit,balance:account.type==='revenue'?credit-debit:debit-credit}}).filter(x=>x.debit||x.credit).sort((a,b)=>a.account.code.localeCompare(b.account.code,'en'));
  const periodNet=data.accounts.reduce((n,a)=>{
   if(!['revenue','expense'].includes(a.type))return n;
   let d=0,c=0;for(const v of data.vouchers)if(inRange(v))for(const l of v.lines)if(l.accountCode===a.code){d+=l.debit;c+=l.credit}
   const value=a.type==='revenue'?c-d:d-c;return addSafe(n,a.type==='revenue'?value:-value,'سود و زیان دوره');
  },0);
  const bsRows=trial.filter(x=>['asset','liability','equity'].includes(x.account.type)&&data.vouchers.some(v=>atDate(v)&&v.lines.some(l=>l.accountCode===x.account.code)));
  const balances={asset:0,liability:0,equity:0};
  for(const row of bsRows){let d=0,c=0;for(const v of data.vouchers)if(atDate(v))for(const l of v.lines)if(l.accountCode===row.account.code){d+=l.debit;c+=l.credit}const val=row.account.type==='asset'?d-c:c-d;balances[row.account.type]=addSafe(balances[row.account.type],val,'جمع ترازنامه');row.asOfBalance=val;}
  let cumulativeNet=0;
  for(const a of data.accounts.filter(x=>['revenue','expense'].includes(x.type))){
   let d=0,c=0;for(const v of data.vouchers)if(atDate(v))for(const l of v.lines)if(l.accountCode===a.code){d+=l.debit;c+=l.credit}
   cumulativeNet=addSafe(cumulativeNet,a.type==='revenue'?c-d:d-c,'سود و زیان انباشته');
  }
  const reportedEquity=addSafe(balances.equity,cumulativeNet,'حقوق مالکانه ترازنامه'),liabilitiesAndEquity=addSafe(balances.liability,reportedEquity,'جمع بدهی و حقوق مالکانه');
  const balanceSheet={assets:balances.asset,liabilities:balances.liability,equity:reportedEquity,currentEarnings:cumulativeNet,liabilitiesAndEquity};
  const ledgerCode=options.accountCode?String(options.accountCode):null;
  if(ledgerCode&&!totals.has(ledgerCode))throw new Error('حساب انتخاب‌شده در کدینگ وجود ندارد.');
  const ledger=[];let running=0;
  if(ledgerCode){for(const v of data.vouchers.filter(atDate).sort((a,b)=>a.date.localeCompare(b.date)||a.ref.localeCompare(b.ref)))for(const l of v.lines.filter(x=>x.accountCode===ledgerCode)){const row=totals.get(ledgerCode),normal=row.account.type==='asset'||row.account.type==='expense';running=addSafe(running,normal?l.debit-l.credit:l.credit-l.debit,'مانده دفتر کل');ledger.push({date:v.date,ref:v.ref,description:v.description,debit:l.debit,credit:l.credit,balance:running});}}
  return {from,to,asOf,trialBalance:{rows:trial,debit:tbDebit,credit:tbCredit,balanced:tbDebit===tbCredit},profitLoss:{rows:plRows,net:periodNet},balanceSheet,ledger:{account:ledgerCode?totals.get(ledgerCode).account:null,rows:ledger,endingBalance:running},accounts:data.accounts,journals:data.vouchers};
 }
 function readStored(){
  const storage=root.localStorage;if(!storage)throw new Error('فضای ذخیره‌سازی در دسترس نیست.');
  const read=(key,label)=>{let raw;try{raw=storage.getItem(key)}catch(e){throw new Error('خواندن '+label+' ناموفق بود.')}if(raw===null)return [];let value;try{value=JSON.parse(raw)}catch(e){throw new Error('داده‌های '+label+' خراب است؛ گزارش متوقف شد.')}if(!Array.isArray(value))throw new Error('ساختار '+label+' معتبر نیست.');return value};
  const liveAccounts=typeof chartAccounts!=='undefined'&&Array.isArray(chartAccounts)?chartAccounts:null;
  const liveVouchers=typeof journalEntries!=='undefined'&&Array.isArray(journalEntries)?journalEntries:null;
  return {
   accounts:liveAccounts||read('hesabyar_chart_accounts_v1','کدینگ حساب‌ها'),
   vouchers:liveVouchers||read('hesabyar_journal_entries_v1','اسناد دفتر کل')
  };
 }
 const api=Object.freeze({calculate,normalize,readStored,install});
 function esc(v){return String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
 function money(v){return new Intl.NumberFormat('fa-IR',{maximumFractionDigits:0}).format(v)+' تومان'}
 function table(rows,cols){return '<div class="table-wrap"><table><thead><tr>'+cols.map(c=>'<th>'+c.label+'</th>').join('')+'</tr></thead><tbody>'+rows.map(r=>'<tr>'+cols.map(c=>'<td>'+esc(c.value(r))+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>'}
 function install(){
  const $=id=>root.document?.getElementById(id);if(!$('fsRefresh')||$('fsRefresh').dataset.ledgerReady==='1')return false;
  const today=typeof root.todayJalali==='function'?root.todayJalali():new Date().toISOString().slice(0,10);
  for(const id of ['fsCloseYear','fsReopenYear']){const button=$(id);if(button){button.disabled=true;button.title='بستن و بازگشایی سال مالی هنوز در گردش حسابداری پیاده‌سازی نشده است.'}}
  const closeStatus=$('fsCloseStatus');if(closeStatus)closeStatus.textContent='بستن و بازگشایی سال مالی تا زمان تکمیل گردش بستن حساب‌ها غیرفعال است؛ گزارش‌ها صرفاً از اسناد ثبت‌شده محاسبه می‌شوند.';
  if(!$('fsFrom').value)$('fsFrom').value=today.slice(0,4)+'/01/01';
  if(!$('fsTo').value)$('fsTo').value=today;
  if(!$('fsAsOf').value)$('fsAsOf').value=today;
  const render=()=>{
   const result=calculate(...(()=>{const d=readStored();return [d.accounts,d.vouchers]})(),{from:$('fsFrom').value,to:$('fsTo').value,asOf:$('fsAsOf').value,accountCode:$('ledgerAccount').value||null});
   $('fsProfitLoss').innerHTML=table(result.profitLoss.rows,[{label:'کد',value:r=>r.account.code},{label:'حساب',value:r=>r.account.name},{label:'بدهکار',value:r=>money(r.debit)},{label:'بستانکار',value:r=>money(r.credit)}])+'<p><b>سود / زیان خالص دوره: '+esc(money(result.profitLoss.net))+'</b></p>';
   $('fsBalanceSheet').innerHTML=table([{label:'دارایی‌ها',value:result.balanceSheet.assets},{label:'بدهی‌ها',value:result.balanceSheet.liabilities},{label:'حقوق مالکانه با سود/زیان دوره‌های قبل',value:result.balanceSheet.equity},{label:'سود/زیان انباشته محاسبه‌شده',value:result.balanceSheet.currentEarnings},{label:'جمع بدهی و حقوق مالکانه',value:result.balanceSheet.liabilitiesAndEquity}],[{label:'شرح',value:r=>r.label},{label:'مبلغ',value:r=>money(r.value)}])+'<p><b>اختلاف تراز: '+esc(money(result.balanceSheet.assets-result.balanceSheet.liabilitiesAndEquity))+'</b></p>';
   $('trialBalance').innerHTML=table(result.trialBalance.rows,[{label:'کد',value:r=>r.account.code},{label:'حساب',value:r=>r.account.name},{label:'بدهکار',value:r=>money(r.debit)},{label:'بستانکار',value:r=>money(r.credit)},{label:'مانده',value:r=>money(r.balance)}])+'<p><b>جمع بدهکار: '+esc(money(result.trialBalance.debit))+' · جمع بستانکار: '+esc(money(result.trialBalance.credit))+'</b></p>';
   const select=$('ledgerAccount');const selected=select.value;select.innerHTML='<option value="">انتخاب حساب</option>'+result.accounts.map(a=>'<option value="'+esc(a.code)+'">'+esc(a.code+' · '+a.name)+'</option>').join('');if(result.accounts.some(a=>a.code===selected))select.value=selected;
   const ledgerResult=result.ledger.account?calculate(...(()=>{const d=readStored();return [d.accounts,d.vouchers]})(),{from:$('fsFrom').value,to:$('fsTo').value,asOf:$('fsAsOf').value,accountCode:select.value}):null;
   $('ledgerSummary').innerHTML=ledgerResult?'<div class="metric"><span>مانده حساب</span><strong>'+esc(money(ledgerResult.ledger.endingBalance))+'</strong></div>':'';
   $('ledgerRows').innerHTML=ledgerResult?table(ledgerResult.ledger.rows,[{label:'تاریخ',value:r=>r.date},{label:'سند',value:r=>r.ref},{label:'شرح',value:r=>r.description},{label:'بدهکار',value:r=>money(r.debit)},{label:'بستانکار',value:r=>money(r.credit)},{label:'مانده',value:r=>money(r.balance)}]):'';
   $('chartOfAccounts').innerHTML=table(result.accounts,[{label:'کد',value:r=>r.code},{label:'نام حساب',value:r=>r.name},{label:'نوع',value:r=>r.type}]);
   $('journalCount').textContent='تعداد اسناد معتبر: '+new Intl.NumberFormat('fa-IR').format(result.journals.length);
   $('journalList').innerHTML=table(result.journals.slice().sort((a,b)=>b.date.localeCompare(a.date)).slice(0,100),[{label:'تاریخ',value:r=>r.date},{label:'شماره',value:r=>r.ref},{label:'شرح',value:r=>r.description},{label:'جمع سند',value:r=>money(r.debit)}]);
  };
  const showError=error=>{for(const id of ['fsProfitLoss','fsBalanceSheet','trialBalance','ledgerSummary','ledgerRows','chartOfAccounts','journalList'])$(id).textContent='گزارش متوقف شد: '+(error.message||'خطای نامشخص');};
  $('fsRefresh').addEventListener('click',()=>{try{render()}catch(e){showError(e)}});
  $('ledgerAccount').addEventListener('change',()=>{try{render()}catch(e){showError(e)}});
  $('fsRefresh').dataset.ledgerReady='1';try{render()}catch(e){showError(e)}
  return true;
 }
 if(typeof module!=='undefined'&&module.exports)module.exports=api;
 root.HesabyarFinancialStatements=api;
})(typeof window!=='undefined'?window:globalThis);
