
const ASSETKEY='hesabyar_assets_v1', LIABILITYKEY='hesabyar_liabilities_v1', CHECKKEY='hesabyar_checks_v1', GOALKEY='hesabyar_goals_v1', RECURKEY='hesabyar_recurring_v1';
const KEY='hesabyar_transactions_v1', CATKEY='hesabyar_categories_v1', REMKEY='hesabyar_reminders_v1', ACCKEY='hesabyar_accounts_v1', BUDKEY='hesabyar_budgets_v1', OPENKEY='hesabyar_opening_balances_v1', OPEN_DATE_KEY='hesabyar_opening_dates_v1', TRANSFERKEY='hesabyar_transfers_v1', DEBTKEY='hesabyar_debts_v1', LOANKEY='hesabyar_loans_v1';
const JOURNALKEY='hesabyar_journal_entries_v1', CHARTKEY='hesabyar_chart_accounts_v1', NET_WORTH_HISTORY_KEY='hesabyar_networth_history_v1';
const DEFAULT_CHART=[{code:'1001',name:'صندوق نقدی',type:'asset'},{code:'1002',name:'بانک',type:'asset'},{code:'1101',name:'حساب‌های دریافتنی',type:'asset'},{code:'1201',name:'دارایی ثابت',type:'asset'},{code:'2001',name:'حساب‌های پرداختنی',type:'liability'},{code:'2101',name:'تسهیلات و وام',type:'liability'},{code:'3001',name:'سرمایه',type:'equity'},{code:'3101',name:'سود و زیان انباشته',type:'equity'},{code:'4001',name:'درآمد فروش و خدمات',type:'revenue'},{code:'4101',name:'سایر درآمدها',type:'revenue'},{code:'5001',name:'هزینه‌های جاری',type:'expense'},{code:'5101',name:'هزینه حقوق و دستمزد',type:'expense'}];
let chartAccounts=[];try{chartAccounts=JSON.parse(localStorage.getItem(CHARTKEY)||'null');if(!Array.isArray(chartAccounts)||!chartAccounts.length)chartAccounts=DEFAULT_CHART.map(x=>({...x}))}catch(e){chartAccounts=DEFAULT_CHART.map(x=>({...x}))}
let journalEntries=[];try{journalEntries=JSON.parse(localStorage.getItem(JOURNALKEY)||'[]');if(!Array.isArray(journalEntries))journalEntries=[]}catch(e){journalEntries=[]}
const DEFAULT_CATEGORIES=['خوراک و خرید','قبض و خدمات','حمل‌ونقل','اجاره و مسکن','حقوق و درآمد','کافه و کسب‌وکار','تفریح','درمان','قسط و بدهی','سایر'];
let items=[];try{items=JSON.parse(localStorage.getItem(KEY)||'[]');if(!Array.isArray(items))items=[]}catch(e){items=[]}
let editingTransactionId=null;
const removingTransactionIds=new Set();
let categories=[];try{categories=JSON.parse(localStorage.getItem(CATKEY)||'null');if(!Array.isArray(categories)||!categories.length)categories=[...DEFAULT_CATEGORIES]}catch(e){categories=[...DEFAULT_CATEGORIES]}
let reminders=[];try{reminders=JSON.parse(localStorage.getItem(REMKEY)||'[]');if(!Array.isArray(reminders))reminders=[]}catch(e){reminders=[]}
let accounts=[];try{accounts=JSON.parse(localStorage.getItem(ACCKEY)||'null');if(!Array.isArray(accounts)||!accounts.length)accounts=['نقدی','حساب بانکی']}catch(e){accounts=['نقدی','حساب بانکی']}
let budgets=[];try{budgets=JSON.parse(localStorage.getItem(BUDKEY)||'[]');if(!Array.isArray(budgets))budgets=[]}catch(e){budgets=[]}
let openingBalances={};try{openingBalances=JSON.parse(localStorage.getItem(OPENKEY)||'{}');if(!openingBalances||typeof openingBalances!=='object'||Array.isArray(openingBalances))openingBalances={}}catch(e){openingBalances={}}
let openingDates={};try{openingDates=JSON.parse(localStorage.getItem(OPEN_DATE_KEY)||'{}');if(!openingDates||typeof openingDates!=='object'||Array.isArray(openingDates))openingDates={}}catch(e){openingDates={}}
let transfers=[];try{transfers=JSON.parse(localStorage.getItem(TRANSFERKEY)||'[]');if(!Array.isArray(transfers))transfers=[]}catch(e){transfers=[]}
let debts=[];try{debts=JSON.parse(localStorage.getItem(DEBTKEY)||'[]');if(!Array.isArray(debts))debts=[]}catch(e){debts=[]}
let loans=[];try{loans=JSON.parse(localStorage.getItem(LOANKEY)||'[]');if(!Array.isArray(loans))loans=[]}catch(e){loans=[]}
let assets=[];try{assets=JSON.parse(localStorage.getItem(ASSETKEY)||'[]');if(!Array.isArray(assets))assets=[]}catch(e){assets=[]}
let liabilities=[];try{liabilities=JSON.parse(localStorage.getItem(LIABILITYKEY)||'[]');if(!Array.isArray(liabilities))liabilities=[]}catch(e){liabilities=[]}
let checks=[];try{checks=JSON.parse(localStorage.getItem(CHECKKEY)||'[]');if(!Array.isArray(checks))checks=[]}catch(e){checks=[]}
let goals=[];try{goals=JSON.parse(localStorage.getItem(GOALKEY)||'[]');if(!Array.isArray(goals))goals=[]}catch(e){goals=[]}
window.HesabyarGoals=()=>goals;
let recurring=[];try{recurring=JSON.parse(localStorage.getItem(RECURKEY)||'[]');if(!Array.isArray(recurring))recurring=[]}catch(e){recurring=[]}

const $=id=>document.getElementById(id);

/* Millisecond timestamps are not unique IDs: allocate collision-free numeric IDs. */
function nextRecordId(rows,count=1){
 const used=new Set((Array.isArray(rows)?rows:[]).map(row=>Number(row&&row.id)).filter(Number.isFinite));
 const size=Number.isSafeInteger(Number(count))&&Number(count)>0?Number(count):1;
 let id=Date.now();
 while(!Number.isSafeInteger(id)||Array.from({length:size},(_,index)=>id+index).some(candidate=>used.has(candidate)))id++;
 return id;
}

function nextFinancialRecordId(count=1){
 const rows=[...(items||[]),...(loans||[])];
 (loans||[]).forEach(l=>rows.push(...(Array.isArray(l.payments)?l.payments:[]),...(Array.isArray(l.prepayments)?l.prepayments:[])));
 return nextRecordId(rows,count);
}


/* Promise-based branded text-entry dialog replacing native await appPrompt(). */
function appPromptNow(message,defaultValue='',options={}){
 return new Promise(resolve=>{
  let dialog=document.getElementById('hesabyarInputDialog');
  if(!dialog){
   dialog=document.createElement('dialog');dialog.id='hesabyarInputDialog';dialog.className='app-confirm-dialog app-input-dialog';
   dialog.innerHTML='<form class="app-confirm-card app-input-card"><div class="app-confirm-mark" aria-hidden="true">✎</div><h3 class="app-confirm-title">ورود اطلاعات</h3><label class="app-input-label"></label><input class="app-input-control" type="text" autocomplete="off"><div class="app-confirm-actions"><button type="button" class="secondary app-input-cancel">انصراف</button><button type="submit" class="primary app-input-accept">ثبت اطلاعات</button></div></form>';
   document.body.appendChild(dialog);
  }
  const form=dialog.querySelector('form'),label=dialog.querySelector('.app-input-label'),input=dialog.querySelector('.app-input-control'),yes=dialog.querySelector('.app-input-accept'),no=dialog.querySelector('.app-input-cancel');
  label.textContent=String(message??'');input.value=defaultValue==null?'':String(defaultValue);input.maxLength=options.maxLength||160;input.inputMode=options.inputMode||(/مبلغ|موجودی|ارزش|مانده|قسط|واریز|برداشت/.test(String(message))?'decimal':'text');input.placeholder=options.placeholder||'';
  yes.textContent=options.confirmText||'ثبت اطلاعات';no.textContent=options.cancelText||'انصراف';
  let settled=false;const finish=value=>{if(settled)return;settled=true;form.removeEventListener('submit',onSubmit);no.removeEventListener('click',onCancel);dialog.removeEventListener('cancel',onDialogCancel);if(dialog.open)dialog.close();resolve(value)};
  const onSubmit=e=>{e.preventDefault();finish(input.value)},onCancel=()=>finish(null),onDialogCancel=e=>{e.preventDefault();finish(null)};
  form.addEventListener('submit',onSubmit);no.addEventListener('click',onCancel);dialog.addEventListener('cancel',onDialogCancel);
  dialog.showModal();input.focus();input.select();
 });
}

/* Promise-based, accessible confirmation dialog (replaces blocking native confirms). */
function appConfirmNow(message,options={}){
 return new Promise(resolve=>{
  let dialog=document.getElementById('hesabyarConfirmDialog');
  if(!dialog){
   dialog=document.createElement('dialog');dialog.id='hesabyarConfirmDialog';dialog.className='app-confirm-dialog';
   dialog.innerHTML='<form method="dialog" class="app-confirm-card"><div class="app-confirm-mark" aria-hidden="true">؟</div><h3 class="app-confirm-title">تأیید عملیات</h3><p class="app-confirm-message"></p><div class="app-confirm-actions"><button type="button" class="secondary app-confirm-cancel">انصراف</button><button type="button" class="primary app-confirm-accept">تأیید و ادامه</button></div></form>';
   document.body.appendChild(dialog);
  }
  const msg=dialog.querySelector('.app-confirm-message'),title=dialog.querySelector('.app-confirm-title'),yes=dialog.querySelector('.app-confirm-accept'),no=dialog.querySelector('.app-confirm-cancel');
  msg.textContent=String(message??'');title.textContent=options.title||'تأیید عملیات';yes.textContent=options.confirmText||'تأیید و ادامه';no.textContent=options.cancelText||'انصراف';
  let settled=false;const finish=value=>{if(settled)return;settled=true;dialog.removeEventListener('cancel',onCancel);yes.removeEventListener('click',onYes);no.removeEventListener('click',onNo);if(dialog.open)dialog.close();resolve(value)};
  const onCancel=e=>{e.preventDefault();finish(false)},onYes=()=>finish(true),onNo=()=>finish(false);
  dialog.addEventListener('cancel',onCancel);yes.addEventListener('click',onYes);no.addEventListener('click',onNo);
  dialog.showModal();yes.focus();
 });
}

let appDialogQueue=Promise.resolve();
function enqueueAppDialog(task){const pending=appDialogQueue.then(task,task);appDialogQueue=pending.then(()=>undefined,()=>undefined);return pending}
function appPrompt(...args){return enqueueAppDialog(()=>appPromptNow(...args))}
function appConfirm(...args){return enqueueAppDialog(()=>appConfirmNow(...args))}

/* Replace blocking browser alerts with accessible, dismissible in-app notices. */
(function(){
 let region=null;
 const ensureRegion=()=>{if(region&&region.isConnected)return region;region=document.getElementById('appToastRegion');if(!region){region=document.createElement('div');region.id='appToastRegion';region.setAttribute('role','region');region.setAttribute('aria-label','پیام‌های حساب‌یار');region.setAttribute('aria-live','assertive');document.body.appendChild(region)}return region};
 window.alert=function(message){
  const host=ensureRegion(),toast=document.createElement('div'),mark=document.createElement('span'),body=document.createElement('div'),close=document.createElement('button');
  toast.className='app-toast';mark.className='app-toast-mark';mark.setAttribute('aria-hidden','true');
  body.className='app-toast-message';body.textContent=String(message??'');
  close.className='app-toast-close';close.type='button';close.textContent='×';close.setAttribute('aria-label','بستن پیام');
  const remove=()=>{if(toast.isConnected)toast.remove()};
  close.addEventListener('click',remove);toast.append(mark,body,close);host.appendChild(toast);
  while(host.children.length>4)host.firstElementChild.remove();
  window.setTimeout(remove,5200);
 };
})();

// A failed encrypted-vault write must never be silent: unsaved in-memory changes
// are still exportable, so tell the user not to close the app and to make a backup.
let lastVaultSaveWarningAt=0;
window.addEventListener('hesabyar-vault-error',event=>{
 const now=Date.now();if(now-lastVaultSaveWarningAt<10000)return;lastVaultSaveWarningAt=now;
 alert('ذخیره امن اطلاعات ناموفق بود؛ تغییرات اخیر هنوز در مخزن رمزگذاری‌شده ثبت نشده‌اند. از برنامه خارج نشو و فوراً یک فایل پشتیبان رمزگذاری‌شده بگیر. جزئیات: '+String(event.detail||'خطای نامشخص'));
});

/* Persian numeric entry: live grouping for every monetary/quantity field. */
const HesabyarNativeNumber=window.Number;
window.Number=new Proxy(HesabyarNativeNumber,{apply(target,thisArg,args){if(typeof args[0]==='string')args[0]=args[0].replace(/[۰-۹]/g,d=>'۰۱۲۳۴۵۶۷۸۹'.indexOf(d)).replace(/[٠-٩]/g,d=>'٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[٬,،\u00a0\u202f ]/g,'');return Reflect.apply(target,thisArg,args)},construct(target,args,newTarget){if(typeof args[0]==='string')args[0]=args[0].replace(/[۰-۹]/g,d=>'۰۱۲۳۴۵۶۷۸۹'.indexOf(d)).replace(/[٠-٩]/g,d=>'٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[٬,،\u00a0\u202f ]/g,'');return Reflect.construct(target,args,newTarget)}});
const formatPersianInteger=value=>{const digits=String(value??'').replace(/[۰-۹]/g,d=>'۰۱۲۳۴۵۶۷۸۹'.indexOf(d)).replace(/[٠-٩]/g,d=>'٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[^0-9-]/g,'');if(!digits||digits==='-')return digits;const n=HesabyarNativeNumber(digits);return Number.isFinite(n)?new Intl.NumberFormat('fa-IR',{maximumFractionDigits:0,useGrouping:true}).format(n):digits};
const faSmallWords=['صفر','یک','دو','سه','چهار','پنج','شش','هفت','هشت','نه','ده','یازده','دوازده','سیزده','چهارده','پانزده','شانزده','هفده','هجده','نوزده'];
const faTensWords=['','','بیست','سی','چهل','پنجاه','شصت','هفتاد','هشتاد','نود'];
const faHundredsWords=['','یکصد','دویست','سیصد','چهارصد','پانصد','ششصد','هفتصد','هشتصد','نهصد'];
function faThreeDigits(n){const p=[];const h=Math.floor(n/100),r=n%100;if(h)p.push(faHundredsWords[h]);if(r<20){if(r)p.push(faSmallWords[r])}else{p.push(faTensWords[Math.floor(r/10)]);if(r%10)p.push(faSmallWords[r%10])}return p.join(' و ')}
function amountToPersianWords(value){let raw=String(value??'').replace(/[۰-۹]/g,d=>'۰۱۲۳۴۵۶۷۸۹'.indexOf(d)).replace(/[٠-٩]/g,d=>'٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[٬,،\s]/g,'').replace(/[^0-9-]/g,'');if(!raw||raw==='-')return '';let n=HesabyarNativeNumber(raw);if(!HesabyarNativeNumber.isSafeInteger(n)||n<0)return '';if(n===0)return 'صفر';const units=['','هزار','میلیون','میلیارد','تریلیون','کوادریلیون'];const parts=[];let i=0;while(n>0&&i<units.length){const group=n%1000;if(group){const words=faThreeDigits(group);parts.unshift(units[i]?words+' '+units[i]:words)}n=Math.floor(n/1000);i++}if(n>0)return '';return parts.join(' و ')}
function updateAmountWords(el){if(!el||!el.matches('input[data-number-format]'))return;const field=el.closest('.field');const label=field?.querySelector('label')?.textContent||'';if(!/(مبلغ|موجودی|مانده|بدهکار|بستانکار|پرداخت|دریافت|سرمایه|قیمت|اصل وام|ارزش)/.test(label))return;let note=field.querySelector('.amount-in-words');if(!note){note=document.createElement('div');note.className='amount-in-words';note.setAttribute('aria-live','polite');el.insertAdjacentElement('afterend',note)}const words=amountToPersianWords(el.value);note.textContent=words?(words+' تومان'):'معادل نوشتاری مبلغ';}
function formatNumericField(el){if(!el||!el.matches('input[data-number-format]'))return;const before=el.value,position=el.selectionStart??before.length,digitsBefore=before.slice(0,position).replace(/[^0-9۰-۹٠-٩]/g,'').length,formatted=formatPersianInteger(before);if(formatted!==before){el.value=formatted;let pos=0,count=0;while(pos<formatted.length&&count<digitsBefore){if(/[0-9۰-۹٠-٩]/.test(formatted[pos]))count++;pos++}try{el.setSelectionRange(pos,pos)}catch(e){}}updateAmountWords(el)}
document.addEventListener('input',event=>{if(event.target.matches('input[data-number-format]'))formatNumericField(event.target)});
document.addEventListener('focusin',event=>{if(event.target.matches('input[data-number-format]'))formatNumericField(event.target)});


function moneyValue(value){const n=Number(value??0);return Number.isFinite(n)?n:0}
function safeIntegerSum(values){let total=0;for(const value of values){if(value===null||value===undefined||value==='')return null;const n=Number(value);if(!Number.isSafeInteger(n)||n<0||!Number.isSafeInteger(total+n))return null;total+=n}return total}
function safeSignedIntegerSum(values){let total=0;for(const value of values){if(value===null||value===undefined)return null;const n=Number(value);if(!Number.isSafeInteger(n)||!Number.isSafeInteger(total+n))return null;total+=n}return total}
function safeMoneyDisplay(value){return Number.isSafeInteger(value)?fmt(value):'—'}
function strictStoredBalanceTotal(rows){if(!Array.isArray(rows))return null;const values=[];for(const row of rows){if(!row||typeof row!=='object'||Array.isArray(row))return null;const raw=row.value;if(typeof raw!=='number'&&typeof raw!=='string'||typeof raw==='string'&&!raw.trim())return null;const value=Number(raw);if(!Number.isSafeInteger(value)||value<0)return null;values.push(value)}return safeIntegerSum(values)}
function sumTransactionAmounts(rows,type){return safeSignedIntegerSum(rows.filter(x=>x.type===type&&(x.debtId===undefined||x.debtId===null)).map(x=>moneyValue(x.amount)))}
function loanCashForAccount(a,asOf=todayIso(),fromDate='0000-01-01'){const movements=[];for(const l of loans){if(!l||l.account!==a||!l.startDate||l.startDate>asOf)continue;if(!['borrowed','lent'].includes(l.direction)||!Number.isSafeInteger(Number(l.principal))||Number(l.principal)<=0||loanOutstanding(l,asOf)===null)return null;const sign=l.direction==='borrowed'?1:-1,cutoff=l.settlement&&l.settlement.date<asOf?l.settlement.date:asOf;if(l.startDate>=fromDate)movements.push(sign*Number(l.principal));for(const p of l.payments||[])if(p.date>=fromDate&&p.date<=cutoff){if(!p||!Number.isSafeInteger(Number(p.principal))||Number(p.principal)<0)return null;const principal=Number(p.principal),interest=Number(p.interest||0),amount=p.amount===undefined?principal+interest:Number(p.amount);if(!Number.isSafeInteger(interest)||interest<0||!Number.isSafeInteger(amount)||amount<0||amount!==principal+interest)return null;movements.push(-sign*amount)}for(const p of l.prepayments||[])if(p.date>=fromDate&&p.date<=cutoff){if(!p||!Number.isSafeInteger(Number(p.amount))||Number(p.amount)<=0)return null;movements.push(-sign*Number(p.amount))}if(l.settlement&&l.settlement.date>=fromDate&&l.settlement.date<=asOf){if(!Number.isSafeInteger(Number(l.settlement.principal))||Number(l.settlement.principal)<=0)return null;movements.push(-sign*Number(l.settlement.principal))}}return safeSignedIntegerSum(movements)}
function accountBalance(a,asOf=todayIso()){if(typeof a!=='string'||!accounts.includes(a)||!Array.isArray(items)||!Array.isArray(transfers)||!Array.isArray(loans))return null;const fromDate=openingDates[a]||'0000-01-01',validDate=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&!Number.isNaN(Date.parse(v+'T12:00:00'))&&new Date(v+'T12:00:00').toISOString().slice(0,10)===v;if(!validDate(asOf)||fromDate!=='0000-01-01'&&!validDate(fromDate))return null;const base=fromDate<=asOf?Number(openingBalances[a]??0):0;if(!Number.isSafeInteger(base))return null;const txRows=items.filter(x=>!(x&&x.loanId&&!x.loanFee)&&(x.account||'نقدی')===a&&x.date>=fromDate&&x.date<=asOf);if(txRows.some(x=>!x||!['income','expense'].includes(x.type)||!Number.isSafeInteger(Number(x.amount))||Number(x.amount)<=0||!validDate(x.date)))return null;const tx=safeSignedIntegerSum(txRows.map(x=>(x.type==='income'?1:-1)*Number(x.amount)));const transferRows=transfers.filter(x=>(x.from===a||x.to===a)&&x.date>=fromDate&&x.date<=asOf);if(transferRows.some(x=>!x||!x.from||!x.to||x.from===x.to||!Number.isSafeInteger(Number(x.amount))||Number(x.amount)<=0||!validDate(x.date)))return null;const tr=safeSignedIntegerSum(transferRows.map(x=>(x.to===a?Number(x.amount):0)-(x.from===a?Number(x.amount):0)));const loan=loanCashForAccount(a,asOf,fromDate);return tx===null||tr===null||loan===null?null:safeSignedIntegerSum([base,tx,tr,loan])}
function renderAccounts(){
 const sel=$('account'),old=sel.value;
 sel.innerHTML=accounts.map(a=>'<option>'+esc(a)+'</option>').join('');
 if(accounts.includes(old))sel.value=old;
 $('accountList').innerHTML=accounts.map(a=>{
  const bal=accountBalance(a),opening=moneyValue(openingBalances[a]);
  return '<div class="metric"><small>'+esc(a)+'</small><strong>'+safeMoneyDisplay(bal)+'</strong><small>تومان · مانده فعلی</small><small style="display:block;margin-top:5px">موجودی اول دوره: '+fmt(opening)+' · تاریخ مؤثر: '+(openingDates[a]?isoToJalali(openingDates[a]):'ابتدای تاریخچه')+'</small><button class="smallbtn" data-opening="'+encodeURIComponent(a)+'">تنظیم موجودی اولیه</button><button class="smallbtn" data-rename-account="'+encodeURIComponent(a)+'">تغییر نام</button><button class="smallbtn danger" data-delete-account="'+encodeURIComponent(a)+'">حذف حساب</button></div>';
 }).join('');
 const st=$('statementAccount'),stOld=st.value;st.innerHTML=accounts.map(a=>'<option>'+esc(a)+'</option>').join('');if(accounts.includes(stOld))st.value=stOld;const reportAcc=$('reportAccount'),reportAccOld=reportAcc.value;reportAcc.innerHTML='<option value="">همه حساب‌ها</option>'+accounts.map(a=>'<option>'+esc(a)+'</option>').join('');if(accounts.includes(reportAccOld))reportAcc.value=reportAccOld;
 $('budgetCategory').innerHTML=categories.map(c=>'<option>'+esc(c)+'</option>').join('');
 ['transferFrom','transferTo','debtAccount','loanAccount','checkAccount','recAccount'].forEach(id=>{const el=$(id),prev=el.value;el.innerHTML=accounts.map(a=>'<option>'+esc(a)+'</option>').join('');if(accounts.includes(prev))el.value=prev});
 document.querySelectorAll('[data-opening]').forEach(btn=>btn.onclick=async()=>{
  const name=decodeURIComponent(btn.dataset.opening),raw=await appPrompt('موجودی اولیه حساب «'+name+'» به تومان (برای بدهی عدد منفی):',String(openingBalances[name]||0));
  if(raw===null)return;const value=Number(faDigits(raw).replace(/,/g,''));if(!Number.isSafeInteger(value))return alert('مبلغ باید عدد صحیح باشد.');
  const rawDate=await appPrompt('تاریخ مؤثر موجودی اولیه (شمسی):',isoToJalali(openingDates[name]||todayIso()));if(rawDate===null)return;
  const effectiveDate=jalaliToIso(rawDate);if(!effectiveDate)return alert('تاریخ افتتاحیه معتبر نیست؛ تاریخ شمسی را به شکل صحیح وارد کن.');
  const nextBalances={...openingBalances,[name]:value},nextDates={...openingDates,[name]:effectiveDate};
  try{persistJsonBatch([[OPENKEY,nextBalances],[OPEN_DATE_KEY,nextDates]])}catch(error){return alert('مانده افتتاحیه ذخیره نشد؛ مقدار قبلی حفظ شد.')}
  openingBalances=nextBalances;openingDates=nextDates;if(!save())return;
 });
 document.querySelectorAll('[data-rename-account]').forEach(btn=>btn.onclick=async()=>{
  const old=decodeURIComponent(btn.dataset.renameAccount),raw=await appPrompt('نام جدید حساب:',old);if(raw===null)return;
  const name=raw.trim().slice(0,35);if(!name||accounts.includes(name))return alert('نام خالی یا تکراری است.');
  const legacyCashCode=old==='نقدی'?'1001':old==='حساب بانکی'?'1002':'',newLegacyCashCode=name==='نقدی'?'1001':name==='حساب بانکی'?'1002':'';
  const oldCash=chartAccounts.find(a=>a.sourceKey==='cash:'+old)||chartAccounts.find(a=>!a.sourceKey&&legacyCashCode&&String(a.code)===legacyCashCode&&a.type==='asset'),newCash=chartAccounts.find(a=>a.sourceKey==='cash:'+name)||chartAccounts.find(a=>!a.sourceKey&&newLegacyCashCode&&String(a.code)===newLegacyCashCode&&a.type==='asset');
  if(oldCash&&newCash)return alert('برای نام جدید یک سرفصل نقد/بانک قدیمی وجود دارد؛ ابتدا سوابق آن را تعیین تکلیف کن تا دفتر کل دوپاره نشود.');
  const nextAccounts=accounts.map(a=>a===old?name:a),nextItems=items.map(t=>(t.account||'نقدی')===old?{...t,account:name}:t),
   nextTransfers=transfers.map(t=>({...t,from:t.from===old?name:t.from,to:t.to===old?name:t.to})),
   nextDebts=debts.map(d=>d.account===old?{...d,account:name}:d),nextLoans=loans.map(l=>l.account===old?{...l,account:name}:l),
   nextChecks=checks.map(c=>c.account===old?{...c,account:name}:c),nextRecurring=recurring.map(r=>r.account===old?{...r,account:name}:r),
   nextBalances={...openingBalances,[name]:Number(openingBalances[old]||0)},nextDates={...openingDates,[name]:openingDates[old]||todayIso()},
   nextChartAccounts=oldCash?chartAccounts.map(a=>a===oldCash?{...a,sourceKey:'cash:'+name,name:'نقد و بانک · '+name}:a):newCash?chartAccounts.map(a=>a===newCash?{...a,sourceKey:'cash:'+name,name:'نقد و بانک · '+name}:a):chartAccounts;
  delete nextBalances[old];delete nextDates[old];
  try{persistJsonBatch([[CHECKKEY,nextChecks],[LOANKEY,nextLoans],[RECURKEY,nextRecurring],[OPENKEY,nextBalances],[OPEN_DATE_KEY,nextDates],[TRANSFERKEY,nextTransfers],[DEBTKEY,nextDebts],[ACCKEY,nextAccounts],[KEY,nextItems],[CHARTKEY,nextChartAccounts]])}
  catch(error){return alert('تغییر نام حساب ذخیره نشد؛ همه اطلاعات قبلی حفظ شد.')}
  accounts=nextAccounts;items=nextItems;transfers=nextTransfers;debts=nextDebts;loans=nextLoans;checks=nextChecks;recurring=nextRecurring;
  openingBalances=nextBalances;openingDates=nextDates;chartAccounts=nextChartAccounts;
  if(!save())return;
 });
 document.querySelectorAll('[data-delete-account]').forEach(btn=>btn.onclick=async()=>{
  const name=decodeURIComponent(btn.dataset.deleteAccount);if(accounts.length<=1)return alert('حداقل یک حساب باید باقی بماند.');
  const legacyCashCode=name==='نقدی'?'1001':name==='حساب بانکی'?'1002':'';
  const cashCode=chartAccounts.find(a=>a.sourceKey==='cash:'+name)||chartAccounts.find(a=>!a.sourceKey&&legacyCashCode&&String(a.code)===legacyCashCode&&a.type==='asset');
  const cashCodes=new Set([cashCode&&String(cashCode.code),legacyCashCode].filter(Boolean));
  const usedInJournal=journalEntries.some(v=>(v.lines||[]).some(line=>cashCodes.has(String(line.accountCode))));
  const used=items.some(t=>(t.account||'نقدی')===name)||transfers.some(t=>t.from===name||t.to===name)||debts.some(d=>d.account===name)||
   loans.some(l=>l.account===name)||checks.some(c=>c.account===name)||recurring.some(r=>r.account===name)||usedInJournal;
  if(used||Number(openingBalances[name]||0)!==0)return alert('این حساب گردش مالی، سند حسابداری یا موجودی دارد؛ برای حفظ سوابق ابتدا وابستگی‌های آن را تعیین تکلیف کن.');
  if(!await appConfirm('حساب «'+name+'» حذف شود؟'))return;
  const nextAccounts=accounts.filter(a=>a!==name),nextBalances={...openingBalances},nextDates={...openingDates},
   nextChartAccounts=chartAccounts.filter(a=>a.sourceKey!=='cash:'+name&&!(cashCode&&!cashCode.sourceKey&&String(a.code)===String(cashCode.code)));
  delete nextBalances[name];delete nextDates[name];
  try{persistJsonBatch([[OPENKEY,nextBalances],[OPEN_DATE_KEY,nextDates],[ACCKEY,nextAccounts],[CHARTKEY,nextChartAccounts]])}
  catch(error){return alert('حذف حساب ذخیره نشد؛ اطلاعات قبلی حفظ شد.')}
  accounts=nextAccounts;openingBalances=nextBalances;openingDates=nextDates;chartAccounts=nextChartAccounts;
  if(!save())return;
 });
 renderStatement();
}
$('addAccount').onclick=async()=>{
 const n=await appPrompt('نام حساب جدید (مثلاً بانک ملت یا کیف پول):');if(!n||!n.trim())return;
 const v=n.trim().slice(0,35);if(accounts.includes(v))return alert('این حساب از قبل وجود دارد.');
 const raw=await appPrompt('موجودی اولیه حساب به تومان (اگر بدهکار است عدد منفی وارد کن):','0');if(raw===null)return;
 const opening=Number(faDigits(raw).replace(/,/g,''));if(!Number.isSafeInteger(opening))return alert('مبلغ باید عدد صحیح باشد.');
 const rawDate=await appPrompt('تاریخ مؤثر موجودی اولیه (شمسی):',todayJalali());if(rawDate===null)return;
 const effectiveDate=jalaliToIso(rawDate);if(!effectiveDate)return alert('تاریخ افتتاحیه معتبر نیست؛ تاریخ شمسی را به شکل صحیح وارد کن.');
 const nextAccounts=[...accounts,v],nextBalances={...openingBalances,[v]:opening},nextDates={...openingDates,[v]:effectiveDate};
 try{persistJsonBatch([[ACCKEY,nextAccounts],[OPENKEY,nextBalances],[OPEN_DATE_KEY,nextDates]])}catch(error){return alert('حساب جدید ذخیره نشد؛ اطلاعات قبلی حفظ شد.')}
 accounts=nextAccounts;openingBalances=nextBalances;openingDates=nextDates;if(!save())return;
};
function currentMonth(){return todayJalali().slice(0,7)}
const transactionMonthCache=new WeakMap();
function transactionMonthKey(transaction){
 if(!transaction||typeof transaction!=='object')return '';
 const date=transaction.date;
 const cached=transactionMonthCache.get(transaction);
 if(cached&&cached.date===date)return cached.key;
 const key=typeof date==='string'&&date.length>=10?isoToJalali(date).slice(0,7):'';
 transactionMonthCache.set(transaction,{date,key});
 return key;
}

function monthIsoPrefix(jm){const iso=jalaliToIso(jm+'/01');return iso?iso.slice(0,7):''}


function nextRecurringDate(date,frequency,anchorDate=date){if(frequency==='weekly'){const d=new Date(date+'T12:00:00');d.setDate(d.getDate()+7);return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')}if(frequency==='yearly')return addMonth(date,12,anchorDate);return addMonth(date,1,anchorDate)}
const RECURRING_CATCHUP_LIMIT=4000;
function processRecurring(){const today=todayIso(),nextItems=[...items],postedKeys=new Set();nextItems.forEach(x=>{if(x&&x.recurringId!==undefined&&x.recurringId!==null)postedKeys.add(Number(x.recurringId)+'|'+x.recurringDate)});let changed=false,stateChanged=false;const nextRecurring=recurring.map(source=>{const r={...source};if(!r.active)return r;let guard=0;while(r.nextDate<=today&&guard++<RECURRING_CATCHUP_LIMIT){const key=Number(r.id)+'|'+r.nextDate;if(!postedKeys.has(key)){nextItems.push({id:nextRecordId(nextItems),type:r.type,amount:r.amount,category:r.category,account:r.account,date:r.nextDate,note:r.title,recurringId:r.id,recurringDate:r.nextDate});postedKeys.add(key);changed=true}const following=nextRecurringDate(r.nextDate,r.frequency,r.startDate);if(typeof following!=='string'||following<=r.nextDate)break;r.lastDate=r.nextDate;r.nextDate=following;stateChanged=true}return r});if(!changed&&!stateChanged)return;try{persistJsonBatch([[KEY,nextItems],[RECURKEY,nextRecurring]])}catch(error){console.error('Recurring transaction batch failed; no in-memory records were advanced.',error);return}items=nextItems;recurring=nextRecurring;if(changed)save()}
function renderGoals(){const el=$('goalList');if(!el)return;el.innerHTML=goals.length?goals.map(g=>{const pct=Math.min(100,Math.round(Number(g.saved||0)/g.target*100));return '<div class="tx"><div style="width:100%"><div class="tx-title">'+esc(g.title)+'</div><div class="tx-meta">پس‌انداز: '+fmt(g.saved)+' از '+fmt(g.target)+' تومان · '+pct+'٪'+(g.date?' · هدف: '+esc(isoToJalali(g.date)):'')+'</div><div class="progress"><span style="width:'+pct+'%"></span></div><div class="actions"><button class="smallbtn" data-goal-add="'+esc(g.id)+'">ثبت واریز</button><button class="smallbtn" data-goal-take="'+esc(g.id)+'">اصلاح / برداشت</button><button class="smallbtn" data-goal-edit="'+esc(g.id)+'">ویرایش هدف</button><button class="smallbtn danger" data-goal-delete="'+esc(g.id)+'">حذف</button></div></div></div>'}).join(''):'<div class="empty">هنوز هدف پس‌اندازی تعریف نکرده‌ای.</div>';document.querySelectorAll('[data-goal-add]').forEach(b=>b.onclick=async()=>goalAdjust(Number(b.dataset.goalAdd),1));document.querySelectorAll('[data-goal-take]').forEach(b=>b.onclick=async()=>goalAdjust(Number(b.dataset.goalTake),-1));document.querySelectorAll('[data-goal-edit]').forEach(b=>b.onclick=async()=>{const g=goals.find(x=>x.id===Number(b.dataset.goalEdit));if(!g)return;const title=await appPrompt('عنوان هدف:',g.title);if(title===null)return;if(!title.trim())return alert('عنوان هدف نمی‌تواند خالی باشد.');const rawTarget=await appPrompt('مبلغ هدف (تومان):',String(g.target));if(rawTarget===null)return;const target=Number(faDigits(rawTarget).replace(/,/g,''));if(!Number.isSafeInteger(target)||target<=0||target<Number(g.saved||0))return alert('مبلغ هدف باید مثبت و حداقل برابر مبلغ پس‌اندازشده باشد.');const dateRaw=await appPrompt('تاریخ هدف شمسی (برای حذف خالی بگذار):',g.date?isoToJalali(g.date):'');if(dateRaw===null)return;const date=dateRaw.trim()?jalaliToIso(dateRaw.trim()):'';if(dateRaw.trim()&&!date)return alert('تاریخ هدف معتبر نیست.');const next=goals.map(x=>x.id===g.id?{...x,title:title.trim(),target,date}:x);try{persistJsonBatch([[GOALKEY,next]])}catch(error){return alert('ویرایش هدف ذخیره نشد؛ اطلاعات قبلی حفظ شد.')}goals=next;renderGoals()});
document.querySelectorAll('[data-goal-delete]').forEach(b=>b.onclick=async()=>{if(!await appConfirm('این هدف حذف شود؟'))return;const next=goals.filter(g=>g.id!==Number(b.dataset.goalDelete));try{persistJsonBatch([[GOALKEY,next]])}catch(error){return alert('حذف هدف ذخیره نشد؛ اطلاعات قبلی حفظ شد.')}goals=next;renderGoals()});window.dispatchEvent(new Event('hesabyar:goals-updated'))}
async function goalAdjust(id,sign){const g=goals.find(x=>x.id===id);if(!g)return;const raw=await appPrompt(sign>0?'مبلغ واریز به هدف (تومان):':'مبلغ برداشت / اصلاح کاهشی (تومان):','');if(raw===null)return;const amount=Number(faDigits(raw).replace(/,/g,''));if(!Number.isSafeInteger(amount)||amount<=0||sign<0&&amount>g.saved)return alert('مبلغ واردشده معتبر نیست.');const nextSaved=safeSignedIntegerSum([Number(g.saved),sign*amount]);if(nextSaved===null||nextSaved<0)return alert('مانده هدف از محدوده امن محاسبات خارج می‌شود.');const next=goals.map(x=>x.id===g.id?{...x,saved:nextSaved}:x);try{persistJsonBatch([[GOALKEY,next]])}catch(error){return alert('تغییر هدف ذخیره نشد؛ مقدار قبلی حفظ شد.')}goals=next;renderGoals()}
$('goalForm').addEventListener('submit',e=>{e.preventDefault();const title=$('goalTitle').value.trim(),target=Number($('goalTarget').value),saved=Number($('goalSaved').value),date=$('goalDate').value.trim()?jalaliToIso($('goalDate').value):'';if(!title||!Number.isSafeInteger(target)||target<=0||!Number.isSafeInteger(saved)||saved<0||saved>target||$('goalDate').value.trim()&&!date)return alert('اطلاعات هدف را بررسی کن.');const next=[...goals,{id:nextRecordId(goals),title,target,saved,date}];try{persistJsonBatch([[GOALKEY,next]])}catch(error){return alert('ثبت هدف ذخیره نشد؛ اطلاعات قبلی حفظ شد.')}goals=next;$('goalForm').reset();$('goalSaved').value='0';renderGoals()});
function renderRecurring(){const el=$('recurringList');if(!el)return;el.innerHTML=recurring.length?recurring.map(r=>'<div class="tx"><div><div class="tx-title">'+esc(r.title)+'</div><div class="tx-meta">'+(r.type==='income'?'درآمد':'هزینه')+' · '+fmt(r.amount)+' تومان · '+esc(r.category)+' · '+esc(r.account)+'</div><div class="tx-meta">تناوب: '+({monthly:'ماهانه',weekly:'هفتگی',yearly:'سالانه'}[r.frequency]||'ماهانه')+' · سررسید بعدی: '+esc(isoToJalali(r.nextDate))+'</div><div class="actions"><button class="smallbtn" data-rec-toggle="'+esc(r.id)+'">'+(r.active?'توقف':'فعال‌سازی')+'</button><button class="smallbtn" data-rec-edit="'+esc(r.id)+'">ویرایش</button><button class="smallbtn danger" data-rec-delete="'+esc(r.id)+'">حذف</button></div></div><div class="tx-right"><span class="pill">'+(r.active?'فعال':'متوقف')+'</span></div></div>').join(''):'<div class="empty">هنوز تراکنش دوره‌ای تعریف نکرده‌ای.</div>';document.querySelectorAll('[data-rec-toggle]').forEach(b=>b.onclick=async()=>{const r=recurring.find(x=>x.id===Number(b.dataset.recToggle));if(!r)return;const next=recurring.map(x=>x.id===r.id?{...x,active:!x.active}:x);try{persistJsonBatch([[RECURKEY,next]])}catch(error){return alert('تغییر وضعیت برنامه دوره‌ای ذخیره نشد.')}recurring=next;renderRecurring()});document.querySelectorAll('[data-rec-edit]').forEach(b=>b.onclick=async()=>{const r=recurring.find(x=>x.id===Number(b.dataset.recEdit));if(!r)return;const title=await appPrompt('عنوان برنامه دوره‌ای:',r.title);if(title===null)return;if(!title.trim())return alert('عنوان نمی‌تواند خالی باشد.');const typeRaw=await appPrompt('نوع: «درآمد» یا «هزینه»',r.type==='income'?'درآمد':'هزینه');if(typeRaw===null)return;const type=['income','درآمد'].includes(typeRaw.trim())?'income':['expense','هزینه'].includes(typeRaw.trim())?'expense':null;if(!type)return alert('نوع باید درآمد یا هزینه باشد.');const rawAmount=await appPrompt('مبلغ هر نوبت (تومان):',String(r.amount));if(rawAmount===null)return;const amount=Number(faDigits(rawAmount).replace(/,/g,''));if(!Number.isSafeInteger(amount)||amount<=0)return alert('مبلغ باید عدد صحیح مثبت باشد.');const category=await appPrompt('دسته‌بندی؛ یکی از موارد زیر را دقیق وارد کن:\n'+categories.join('، '),r.category);if(category===null)return;if(!categories.includes(category.trim()))return alert('دسته‌بندی معتبر نیست.');const account=await appPrompt('حساب؛ یکی از موارد زیر را دقیق وارد کن:\n'+accounts.join('، '),r.account);if(account===null)return;if(!accounts.includes(account.trim()))return alert('حساب معتبر نیست.');const freqRaw=await appPrompt('تناوب: «ماهانه»، «هفتگی» یا «سالانه»',({monthly:'ماهانه',weekly:'هفتگی',yearly:'سالانه'}[r.frequency]||'ماهانه'));if(freqRaw===null)return;const frequency=['monthly','ماهانه'].includes(freqRaw.trim())?'monthly':['weekly','هفتگی'].includes(freqRaw.trim())?'weekly':['yearly','سالانه'].includes(freqRaw.trim())?'yearly':null;if(!frequency)return alert('تناوب معتبر نیست.');const nextDate=r.lastDate?nextRecurringDate(r.lastDate,frequency,r.startDate):r.startDate,next=recurring.map(x=>x.id===r.id?{...x,title:title.trim(),type,amount,category:category.trim(),account:account.trim(),frequency,nextDate}:x);try{persistJsonBatch([[RECURKEY,next]])}catch(error){return alert('ویرایش برنامه دوره‌ای ذخیره نشد؛ اطلاعات قبلی حفظ شد.')}recurring=next;processRecurring();renderRecurring();render()});
document.querySelectorAll('[data-rec-delete]').forEach(b=>b.onclick=async()=>{if(!await appConfirm('این برنامه دوره‌ای حذف شود؟ تراکنش‌های قبلی باقی می‌مانند.'))return;const next=recurring.filter(x=>x.id!==Number(b.dataset.recDelete));try{persistJsonBatch([[RECURKEY,next]])}catch(error){return alert('حذف برنامه دوره‌ای ذخیره نشد.')}recurring=next;renderRecurring()})}
$('recurringForm').addEventListener('submit',e=>{e.preventDefault();const title=$('recTitle').value.trim(),amount=Number($('recAmount').value),date=jalaliToIso($('recStart').value),account=$('recAccount').value,category=$('recCategory').value;if(!title||!Number.isSafeInteger(amount)||amount<=0||!date||!accounts.includes(account)||!categories.includes(category))return alert('اطلاعات تراکنش دوره‌ای را بررسی کن.');const next=[...recurring,{id:nextRecordId(recurring),title,type:$('recType').value,amount,category,account,startDate:date,nextDate:date,frequency:$('recFrequency').value,active:true}];try{persistJsonBatch([[RECURKEY,next]])}catch(error){return alert('ثبت برنامه دوره‌ای ذخیره نشد.')}recurring=next;$('recurringForm').reset();$('recStart').value=todayJalali();processRecurring();renderRecurring();render()});

function renderBudgets(){
 const month=$('reportMonth').value||currentMonth(),jalaliMonth=month.replace('-','/');
 const monthItems=items.filter(x=>transactionMonthKey(x)===jalaliMonth&&x.type==='expense');
 const rows=budgets.filter(b=>b.month===month);
 $('budgetList').innerHTML=rows.length?rows.map(b=>{
  const used=safeSignedIntegerSum(monthItems.filter(x=>x.category===b.category).map(x=>moneyValue(x.amount)));
  const budgetAmount=moneyValue(b.amount),pct=used!==null&&budgetAmount>0?Math.min(100,Math.round(used/budgetAmount*100)):0;
  return '<div class="tx"><div style="width:100%"><div class="tx-title">'+esc(b.category)+'</div><div class="tx-meta">'+(used===null?'جمع هزینه‌ها خارج از محدوده امن است':'مصرف '+fmt(used)+' از '+fmt(b.amount)+' تومان · '+pct+'٪')+'</div><div class="progress"><span style="width:'+pct+'%"></span></div><button class="smallbtn danger" data-budget="'+encodeURIComponent(b.category)+'">حذف بودجه</button></div></div>';
 }).join(''):'<div class="empty">برای این ماه هنوز بودجه‌ای تعیین نشده.</div>';
 document.querySelectorAll('[data-budget]').forEach(btn=>btn.onclick=()=>{
  const cat=decodeURIComponent(btn.dataset.budget);
  const next=budgets.filter(b=>!(b.category===cat&&b.month===month));try{persistJsonBatch([[BUDKEY,next]])}catch(error){return alert('حذف بودجه ذخیره نشد.')}budgets=next;renderBudgets();
 });
}
$('budgetForm').addEventListener('submit',e=>{
 e.preventDefault();const amount=Number($('budgetAmount').value),category=$('budgetCategory').value,month=$('reportMonth').value||currentMonth();
 if(!Number.isSafeInteger(amount)||amount<=0)return alert('مبلغ بودجه باید عدد صحیح مثبت باشد.');
 const next=[...budgets.filter(b=>!(b.category===category&&b.month===month)),{category,amount,month}];try{persistJsonBatch([[BUDKEY,next]])}catch(error){return alert('ثبت بودجه ذخیره نشد؛ بودجه قبلی حفظ شد.')}budgets=next;$('budgetAmount').value='';renderBudgets();
});
function jalaliMonthShift(year,month,offset){const n=year*12+month-1+offset;return {year:Math.floor(n/12),month:n%12+1}}
function renderAnalytics(){
 const todayKey=todayJalali().slice(0,7),todayParts=todayKey.split('/').map(Number),jy=todayParts[0],jm=todayParts[1],months=[],monthTotals=new Map(),cats={};
 for(let i=-5;i<=0;i++){const p=jalaliMonthShift(jy,jm,i),key=p.year+'/'+String(p.month).padStart(2,'0');monthTotals.set(key,{income:0,expense:0,invalid:false});months.push({key,label:String(p.month).padStart(2,'0'),income:0,expense:0,net:0})}
 let analyticsTotalsInvalid=false;for(const x of items){if(x.debtId!==undefined&&x.debtId!==null)continue;const key=transactionMonthKey(x),bucket=monthTotals.get(key);if(bucket){if(x.type==='income')bucket.income=safeIntegerSum([bucket.income,moneyValue(x.amount)]);else if(x.type==='expense')bucket.expense=safeIntegerSum([bucket.expense,moneyValue(x.amount)]);if(bucket.income===null||bucket.expense===null){bucket.invalid=true;analyticsTotalsInvalid=true}}if(key===todayKey&&x.type==='expense'){const k=x.category||'بدون دسته‌بندی';cats[k]=safeIntegerSum([cats[k]||0,moneyValue(x.amount)]);if(cats[k]===null)analyticsTotalsInvalid=true}}
 months.forEach(m=>{const t=monthTotals.get(m.key);m.income=t.income;m.expense=t.expense;m.net=t.invalid?null:safeSignedIntegerSum([m.income,-m.expense]);if(m.net===null)analyticsTotalsInvalid=true});if(analyticsTotalsInvalid){const message='<div class="empty">جمع داده‌های تحلیل از محدوده امن محاسبات خارج شده است؛ اطلاعات تراکنش‌ها را بررسی کن.</div>';$('analyticsSummary').innerHTML=message;$('analyticsChart').innerHTML=message;$('analyticsMix').innerHTML=message;$('analyticsCategories').innerHTML=message;$('cashForecast').innerHTML=message;renderNetWorthTrend();return}
 const cur=months[5],prev=months[4],avgTotal=safeSignedIntegerSum(months.slice(0,5).map(x=>x.net)),avg=avgTotal===null?null:avgTotal/5,cash=safeSignedIntegerSum(accounts.map(x=>accountBalance(x))),forecast=cash===null||avg===null?null:cash+avg*6,pct=(v,t)=>t>0?Math.round(v/t*100):0,margin=cur.income?cur.net/cur.income*100:null,costRate=cur.income?cur.expense/cur.income*100:null;
 $('analyticsSummary').innerHTML='<div class="metric"><small>برآیند ماه جاری</small><strong class="'+(cur.net>=0?'income':'expense')+'">'+(cur.net>=0?'+':'−')+fmt(Math.abs(cur.net))+'</strong><small>درآمد منهای هزینه</small></div><div class="metric"><small>حاشیه خالص</small><strong class="'+(margin===null?'':margin>=0?'income':'expense')+'">'+(margin===null?'—':fmt(margin)+'٪')+'</strong><small>برآیند ÷ درآمد</small></div><div class="metric"><small>نسبت هزینه به درآمد</small><strong>'+(costRate===null?'—':fmt(costRate)+'٪')+'</strong></div><div class="metric"><small>تغییر برآیند با ماه قبل</small><strong class="'+(cur.net-prev.net>=0?'income':'expense')+'">'+(cur.net>=prev.net?'+':'−')+fmt(Math.abs(cur.net-prev.net))+'</strong></div><div class="metric"><small>میانگین برآیند ۵ ماه قبل</small><strong class="'+(avg===null?'':avg>=0?'income':'expense')+'">'+(avg===null?'—':fmt(avg))+'</strong></div><div class="metric"><small>برآورد ساده مانده ۶ ماه بعد</small><strong class="'+(forecast>=0?'income':'expense')+'">'+(forecast===null||!Number.isFinite(forecast)||Math.abs(forecast)>Number.MAX_SAFE_INTEGER?'—':fmt(forecast))+'</strong></div>';
 const max=Math.max(1,...months.flatMap(x=>[x.income,x.expense]));
 $('analyticsChart').innerHTML='<div style="display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:7px;align-items:end">'+months.map(m=>'<div style="text-align:center;min-width:0"><div style="height:112px;display:flex;align-items:end;justify-content:center;gap:3px;border-bottom:1px solid #334258"><span title="درآمد '+fmt(m.income)+'" style="width:44%;height:'+Math.max(m.income?2:0,m.income/max*100)+'%;background:#48d6a0;border-radius:4px 4px 0 0"></span><span title="هزینه '+fmt(m.expense)+'" style="width:44%;height:'+Math.max(m.expense?2:0,m.expense/max*100)+'%;background:#ff7180;border-radius:4px 4px 0 0"></span></div><div class="tx-meta">'+m.label+'</div><small style="color:#48d6a0">'+fmt(m.income)+'</small><br><small style="color:#ff7180">'+fmt(m.expense)+'</small><div style="font-size:10px;color:'+(m.net>=0?'#48d6a0':'#ff7180')+'">خالص '+(m.net>=0?'+':'−')+fmt(Math.abs(m.net))+'</div></div>').join('')+'</div><div class="hint">سبز: درآمد · قرمز: هزینه · برآیند هر ماه زیر ستون‌ها</div>';
 const flow=safeIntegerSum([cur.income,cur.expense]);if(flow===null){$('analyticsMix').innerHTML='<div class="empty">جمع جریان مالی معتبر نیست.</div>'}else $('analyticsMix').innerHTML='<div class="metric"><small>ترکیب جریان مالی ماه جاری</small><div style="height:14px;display:flex;overflow:hidden;border-radius:20px;background:#263244;margin-top:12px"><span style="width:'+pct(cur.income,flow)+'%;background:#48d6a0"></span><span style="width:'+pct(cur.expense,flow)+'%;background:#ff7180"></span></div><div class="tx-meta" style="display:flex;justify-content:space-between;margin-top:8px"><span style="color:#48d6a0">درآمد '+pct(cur.income,flow)+'٪</span><span style="color:#ff7180">هزینه '+pct(cur.expense,flow)+'٪</span></div></div>';
 const top=Object.entries(cats).filter(([,v])=>Number.isSafeInteger(v)).sort((a,b)=>b[1]-a[1]).slice(0,5),catTotal=safeIntegerSum(Object.values(cats));if(catTotal===null){$('analyticsCategories').innerHTML='<div class="empty">جمع دسته‌بندی‌های تحلیل معتبر نیست.</div>';return}
 $('analyticsCategories').innerHTML=top.length?top.map(([name,value])=>{const p=pct(value,catTotal);return '<div class="tx"><div style="width:100%"><div style="display:flex;justify-content:space-between"><span>'+esc(name)+'</span><b>'+fmt(value)+' · '+p+'٪</b></div><div class="progress"><span style="width:'+p+'%;background:#ff7180"></span></div></div></div>'}).join(''):'<div class="empty">برای ماه جاری هزینه‌ای ثبت نشده است.</div>';
 $('analyticsAccounts').innerHTML=accounts.map(a=>'<div class="metric"><small>'+esc(a)+'</small><strong>'+safeMoneyDisplay(accountBalance(a))+'</strong></div>').join('');
 const forecastRows=Array.from({length:6},(_,i)=>{const p=jalaliMonthShift(jy,jm,i+1),value=cash===null||avg===null?null:cash+avg*(i+1);return {label:p.year+'/'+String(p.month).padStart(2,'0'),value:Number.isFinite(value)&&Math.abs(value)<=Number.MAX_SAFE_INTEGER?value:null}}),fmax=Math.max(1,...forecastRows.map(x=>Math.abs(x.value||0)));
 $('cashForecast').innerHTML='<div class="metric"><small>میانگین برآیند ماهانه ۵ ماه کامل قبل</small><strong>'+(avg===null?'—':fmt(avg))+' تومان</strong></div><div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;margin-top:12px">'+forecastRows.map(x=>'<div class="metric"><small>'+esc(x.label)+'</small><strong style="font-size:13px" class="'+(x.value>=0?'income':'expense')+'">'+(x.value===null||!Number.isFinite(x.value)||Math.abs(x.value)>Number.MAX_SAFE_INTEGER?'—':fmt(x.value))+'</strong><div class="progress"><span style="width:'+Math.max(2,Math.min(100,Math.abs(x.value)/fmax*100))+'%"></span></div></div>').join('')+'</div>';
 renderNetWorthTrend();
}
function getFilteredReport(){const f=$('reportFrom').value.trim(),t=$('reportTo').value.trim(),from=f?jalaliToIso(f):'',to=t?jalaliToIso(t):'',mn=$('reportMin').value,mx=$('reportMax').value,q=$('reportSearch').value.trim().toLocaleLowerCase('fa');if((f&&!from)||(t&&!to))return {error:'تاریخ معتبر نیست.'};if(from&&to&&from>to)return {error:'بازه تاریخ نامعتبر است.'};if(mn!==''&&Number(mn)<0||mx!==''&&Number(mx)<0||mn!==''&&mx!==''&&Number(mn)>Number(mx))return {error:'محدوده مبلغ نامعتبر است.'};const rows=items.filter(x=>(!from||x.date>=from)&&(!to||x.date<=to)&&(!$('reportAccount').value||(x.account||'نقدی')===$('reportAccount').value)&&(!$('reportCategory').value||x.category===$('reportCategory').value)&&(!$('reportType').value||x.type===$('reportType').value)&&(mn===''||Number(x.amount)>=Number(mn))&&(mx===''||Number(x.amount)<=Number(mx))&&(!q||String(x.note||'').toLocaleLowerCase('fa').includes(q)));return {from,to,rows}}
function renderReport(){const ys=$('annualReportYear'),years=[...new Set(items.map(x=>isoToJalali(x.date).slice(0,4)))].sort((a,b)=>b.localeCompare(a)),old=ys.value;ys.innerHTML='<option value="">انتخاب سال</option>'+years.map(y=>'<option value="'+esc(y)+'">'+esc(y)+'</option>').join('');if(years.includes(old))ys.value=old;else if(years.length)ys.value=years[0];renderAnnualReport();renderIntegratedFinanceReport();const z=getFilteredReport();if(z.error){$('reportComparison').textContent=z.error;return}const r=z.rows,pnl=r.filter(x=>x.debtId===undefined||x.debtId===null),settledIn=safeIntegerSum(r.filter(x=>x.debtId!==undefined&&x.debtId!==null&&x.type==='income').map(x=>moneyValue(x.amount))),settledOut=safeIntegerSum(r.filter(x=>x.debtId!==undefined&&x.debtId!==null&&x.type==='expense').map(x=>moneyValue(x.amount))),I=safeIntegerSum(pnl.filter(x=>x.type==='income').map(x=>moneyValue(x.amount))),E=safeIntegerSum(pnl.filter(x=>x.type==='expense').map(x=>moneyValue(x.amount))),N=I===null||E===null?null:safeSignedIntegerSum([I,-E]),T=I===null||E===null?null:safeIntegerSum([I,E]),p=(v,t)=>t?Math.round(v/t*100):0;if([settledIn,settledOut,I,E,N,T].some(v=>!Number.isSafeInteger(v))){$('reportKpis').innerHTML='<div class="empty">جمع گزارش از محدوده امن محاسبات خارج شده است؛ اطلاعات مالی را بررسی کن.</div>';$('reportComposition').innerHTML='';$('reportCategories').innerHTML='';$('reportComparison').textContent='امکان مقایسه به دلیل ارقام نامعتبر وجود ندارد.';return}$('reportKpis').innerHTML='<div class="metric"><small>درآمد</small><strong class="income">'+fmt(I)+'</strong></div><div class="metric"><small>هزینه</small><strong class="expense">'+fmt(E)+'</strong></div><div class="metric"><small>خالص</small><strong class="'+(N>=0?'income':'expense')+'">'+fmt(N)+'</strong></div><div class="metric"><small>تراکنش</small><strong>'+fmt(r.length)+'</strong></div><div class="metric"><small>وصول طلب (غیرعملیاتی)</small><strong>'+fmt(settledIn)+'</strong></div><div class="metric"><small>تسویه بدهی (غیرعملیاتی)</small><strong>'+fmt(settledOut)+'</strong></div><div class="metric"><small>حاشیه خالص</small><strong>'+fmt(I?N/I*100:0)+'٪</strong></div><div class="metric"><small>هزینه به درآمد</small><strong>'+fmt(I?E/I*100:0)+'٪</strong></div>';$('reportComposition').innerHTML=T?'<div class="report-donut-wrap"><div class="report-donut" style="background:conic-gradient(#48d6a0 0 '+p(I,T)+'%,#ff7180 '+p(I,T)+'% 100%)"></div><div class="report-legend"><div>درآمد '+fmt(I)+' · '+p(I,T)+'٪</div><div>هزینه '+fmt(E)+' · '+p(E,T)+'٪</div><small>سهم از مجموع گردش</small></div></div>':'<div class="empty">داده‌ای نیست.</div>';const c={};let categoryTotalsInvalid=false;pnl.forEach(x=>{const k=x.category||'بدون دسته‌بندی';if(!c[k])c[k]={i:0,e:0};const key=x.type==='income'?'i':'e';c[k][key]=safeIntegerSum([c[k][key],moneyValue(x.amount)]);if(c[k][key]===null||safeIntegerSum([c[k].i,c[k].e])===null)categoryTotalsInvalid=true});if(categoryTotalsInvalid){$('reportCategories').innerHTML='<div class="empty">جمع دسته‌بندی‌ها از محدوده امن محاسبات خارج شده است.</div>';return}const cats=Object.entries(c).sort((a,b)=>(b[1].i/T+b[1].e/T)-(a[1].i/T+a[1].e/T));$('reportCategories').innerHTML=cats.map(([k,v])=>'<button class="report-cat-button" type="button" data-cat="'+esc(k)+'"><b>'+esc(k)+'</b> · '+fmt(safeIntegerSum([v.i,v.e]))+' · '+p(v.i+v.e,T)+'٪<div class="tx-meta">درآمد '+fmt(v.i)+' · هزینه '+fmt(v.e)+'</div></button>').join('')||'<div class="empty">دسته‌ای نیست.</div>';const show=L=>{$('reportTransactions').innerHTML=L.map(x=>'<div class="report-tx-row"><div><b>'+esc(x.note||x.category||'بدون شرح')+'</b><div class="tx-meta">'+esc(isoToJalali(x.date))+' · '+esc(x.category||'')+' · '+esc(x.account||'نقدی')+' · '+(x.debtId!==undefined&&x.debtId!==null?(x.type==='income'?'وصول طلب':'تسویه بدهی'):(x.type==='income'?'درآمد':'هزینه'))+'</div></div><b class="'+(x.type==='income'?'income':'expense')+'">'+(x.type==='income'?'+':'−')+fmt(x.amount)+'</b></div>').join('')||'<div class="empty">تراکنشی نیست.</div>';$('reportTransactionCount').textContent=fmt(L.length)+' مورد'};show(r);$('reportCategories').querySelectorAll('[data-cat]').forEach(b=>b.onclick=()=>show(r.filter(x=>x.category===b.dataset.cat)));if(z.from&&z.to){const days=Math.max(1,Math.round((new Date(z.to)-new Date(z.from))/86400000)+1),e=new Date(new Date(z.from).getTime()-86400000),s=new Date(e.getTime()-(days-1)*86400000),a=s.toISOString().slice(0,10),b=e.toISOString().slice(0,10),v=items.filter(x=>(x.debtId===undefined||x.debtId===null)&&x.date>=a&&x.date<=b&&(!$('reportAccount').value||(x.account||'نقدی')===$('reportAccount').value)&&(!$('reportCategory').value||x.category===$('reportCategory').value)&&(!$('reportType').value||x.type===$('reportType').value)&&($('reportMin').value===''||Number(x.amount)>=Number($('reportMin').value))&&($('reportMax').value===''||Number(x.amount)<=Number($('reportMax').value))&&(!$('reportSearch').value.trim()||String(x.note||'').toLocaleLowerCase('fa').includes($('reportSearch').value.trim().toLocaleLowerCase('fa')))),pi=safeIntegerSum(v.filter(x=>x.type==='income').map(x=>moneyValue(x.amount))),pe=safeIntegerSum(v.filter(x=>x.type==='expense').map(x=>moneyValue(x.amount))),priorNet=pi===null||pe===null?null:safeSignedIntegerSum([pi,-pe]),d=priorNet===null?null:safeSignedIntegerSum([N,-priorNet]);if(pi===null||pe===null||d===null){$('reportComparison').innerHTML='<div class="empty">جمع دوره مقایسه از محدوده امن محاسبات خارج شده است.</div>'}else $('reportComparison').innerHTML='<div class="hint">دوره قبل '+esc(isoToJalali(a))+' تا '+esc(isoToJalali(b))+'</div><div class="report-compare"><div class="metric"><small>درآمد قبل</small><strong>'+fmt(pi)+'</strong></div><div class="metric"><small>هزینه قبل</small><strong>'+fmt(pe)+'</strong></div><div class="metric"><small>تغییر خالص</small><strong class="'+(d>=0?'income':'expense')+'">'+(d>=0?'+':'−')+fmt(Math.abs(d))+'</strong></div></div>'}else $('reportComparison').innerHTML='<div class="empty">برای مقایسه، تاریخ شروع و پایان را تعیین کن.</div>'}
$('reportMonth').addEventListener('change',()=>{renderReport();renderBudgets()});['reportFrom','reportTo','reportAccount','reportCategory','reportType','reportMin','reportMax','reportSearch'].forEach(k=>$(k).addEventListener('change',renderReport));$('applyReportFilters').onclick=renderReport;$('clearReportFilters').onclick=()=>{['reportFrom','reportTo','reportMin','reportMax','reportSearch'].forEach(k=>$(k).value='');['reportAccount','reportCategory','reportType'].forEach(k=>$(k).value='');renderReport()};
function reportPresets(){try{return JSON.parse(localStorage.getItem('hesabyar_report_presets_v1')||'[]')}catch(e){return []}}function refreshReportPresets(){const s=$('savedReportSelect'),v=s.value,L=reportPresets();s.innerHTML='<option value="">انتخاب گزارش</option>'+L.map(x=>'<option value="'+esc(x.id)+'">'+esc(x.name)+'</option>').join('');s.value=v}
$('saveReportPreset').onclick=async()=>{const name=await appPrompt('نام گزارش:');if(!name||!name.trim())return;const filters={};['reportFrom','reportTo','reportAccount','reportCategory','reportType','reportMin','reportMax','reportSearch'].forEach(k=>filters[k]=$(k).value);const L=reportPresets();L.push({id:nextRecordId(L),name:name.trim(),filters});try{persistJsonBatch([['hesabyar_report_presets_v1',L.slice(-30)]])}catch(error){return alert('ذخیره الگوی گزارش انجام نشد.')}refreshReportPresets()};$('savedReportSelect').onchange=()=>{const x=reportPresets().find(p=>String(p.id)===$('savedReportSelect').value);if(x){Object.entries(x.filters).forEach(([k,v])=>$(k).value=v);renderReport()}};$('deleteReportPreset').onclick=()=>{const id=$('savedReportSelect').value;if(id){const next=reportPresets().filter(x=>String(x.id)!==id);try{persistJsonBatch([['hesabyar_report_presets_v1',next]])}catch(error){return alert('حذف الگوی گزارش انجام نشد.')}}refreshReportPresets()};
$('exportReportCsv').onclick=()=>{const z=getFilteredReport();if(z.error)return alert(z.error);const data=[['تاریخ','نوع','مبلغ','دسته‌بندی','حساب','شرح'],...z.rows.map(x=>[isoToJalali(x.date),x.debtId!==undefined&&x.debtId!==null?(x.type==='income'?'وصول طلب':'تسویه بدهی'):(x.type==='income'?'درآمد':'هزینه'),x.amount,x.category||'',x.account||'نقدی',x.note||''])];window.HesabyarCsvExport.exportRows(data,'hesabyar-report').catch(e=>alert(e.message||'خروجی CSV انجام نشد.'))};$('printReport').onclick=()=>{if(!$('reportsSection').classList.contains('menu-page-open'))showPage('reportsSection');window.print()};refreshReportPresets();function renderIntegratedFinanceReport(){
 if(!$('integratedBalanceSheet'))return;
 const cash=safeSignedIntegerSum(accounts.map(a=>accountBalance(a))),assetTotal=safeIntegerSum(assets.map(x=>moneyValue(x.value))),longDebt=safeIntegerSum(liabilities.map(x=>moneyValue(x.value))),receivable=debtOutstandingTotal('receivable'),payable=debtOutstandingTotal('payable'),loanReceivable=safeIntegerSum(loans.filter(x=>x.direction==='lent'&&x.startDate<=todayIso()).map(x=>loanOutstanding(x))),loanPayable=safeIntegerSum(loans.filter(x=>x.direction==='borrowed'&&x.startDate<=todayIso()).map(x=>loanOutstanding(x)));
 const receivableTotal=receivable===null||loanReceivable===null?null:safeIntegerSum([receivable,loanReceivable]),debtTotal=longDebt===null||payable===null||loanPayable===null?null:safeIntegerSum([longDebt,payable,loanPayable]),net=safeSignedIntegerSum([cash,assetTotal,receivable,loanReceivable,longDebt===null?null:-longDebt,payable===null?null:-payable,loanPayable===null?null:-loanPayable]);
 $('integratedBalanceSheet').innerHTML='<div class="metric"><small>موجودی حساب‌ها</small><strong>'+safeMoneyDisplay(cash)+'</strong></div><div class="metric"><small>دارایی غیرنقدی</small><strong>'+safeMoneyDisplay(assetTotal)+'</strong></div><div class="metric"><small>مطالبات</small><strong>'+safeMoneyDisplay(receivableTotal)+'</strong></div><div class="metric"><small>بدهی‌ها</small><strong>'+safeMoneyDisplay(debtTotal)+'</strong></div><div class="metric" style="grid-column:1/-1"><small>ارزش خالص دارایی</small><strong class="'+(net===null?'':net>=0?'income':'expense')+'">'+(net===null?'—':(net>=0?'+':'−')+fmt(Math.abs(net)))+'</strong></div>';
 $('integratedAccounts').innerHTML=accounts.map(a=>'<div class="metric"><small>'+esc(a)+'</small><strong>'+safeMoneyDisplay(accountBalance(a))+'</strong><small>تومان</small></div>').join('');
 const pending=checks.filter(x=>x.status==='pending'),received=safeIntegerSum(pending.filter(x=>x.direction==='received').map(x=>moneyValue(x.amount))),issued=safeIntegerSum(pending.filter(x=>x.direction==='issued').map(x=>moneyValue(x.amount)));
 $('integratedChecks').innerHTML='<div class="metric"><small>چک دریافتی در انتظار</small><strong class="income">'+safeMoneyDisplay(received)+'</strong><small>'+fmt(pending.filter(x=>x.direction==='received').length)+' فقره</small></div><div class="metric"><small>چک پرداختی در انتظار</small><strong class="expense">'+safeMoneyDisplay(issued)+'</strong><small>'+fmt(pending.filter(x=>x.direction==='issued').length)+' فقره</small></div>';
 const f=$('reportFrom').value.trim(),t=$('reportTo').value.trim(),from=f?jalaliToIso(f):'',to=t?jalaliToIso(t):'',acc=$('reportAccount').value,valid=(!f||from)&&(!t||to)&&(!from||!to||from<=to),trs=valid?transfers.filter(x=>(!from||x.date>=from)&&(!to||x.date<=to)&&(!acc||x.from===acc||x.to===acc)).sort((a,b)=>b.date.localeCompare(a.date)||b.id-a.id):[],transferTotal=safeIntegerSum(trs.map(x=>moneyValue(x.amount)));
 $('integratedTransferCount').textContent=fmt(trs.length)+' انتقال · '+safeMoneyDisplay(transferTotal)+' تومان';
 $('integratedTransfers').innerHTML=valid?(trs.map(x=>'<div class="report-tx-row"><div><b>'+esc(x.from)+' ← '+esc(x.to)+'</b><div class="tx-meta">'+esc(isoToJalali(x.date))+(x.note?' · '+esc(x.note):'')+'</div></div><b>'+fmt(x.amount)+'</b></div>').join('')||'<div class="empty">انتقالی در این بازه ثبت نشده است.</div>'):'<div class="empty">بازه تاریخ را بررسی کن.</div>';
}
$('exportTransfersReport').onclick=()=>{const f=$('reportFrom').value.trim(),t=$('reportTo').value.trim(),from=f?jalaliToIso(f):'',to=t?jalaliToIso(t):'',acc=$('reportAccount').value;if((f&&!from)||(t&&!to)||(from&&to&&from>to))return alert('بازه تاریخ را بررسی کن.');const rows=transfers.filter(x=>(!from||x.date>=from)&&(!to||x.date<=to)&&(!acc||x.from===acc||x.to===acc)),data=[['تاریخ','حساب مبدأ','حساب مقصد','مبلغ','شرح'],...rows.map(x=>[isoToJalali(x.date),x.from,x.to,x.amount,x.note||''])];window.HesabyarCsvExport.exportRows(data,'hesabyar-transfers-report').catch(e=>alert(e.message||'خروجی CSV انجام نشد.'))};
$('annualReportYear').addEventListener('change',renderAnnualReport);
function renderAnnualReport(){
 const year=$('annualReportYear').value,el=$('annualReportContent');if(!year){el.innerHTML='<div class="empty">برای مشاهده گزارش سالانه، سال را انتخاب کن.</div>';return}
 const rows=items.filter(x=>(x.debtId===undefined||x.debtId===null)&&isoToJalali(x.date).slice(0,4)===year),income=safeIntegerSum(rows.filter(x=>x.type==='income').map(x=>moneyValue(x.amount))),expense=safeIntegerSum(rows.filter(x=>x.type==='expense').map(x=>moneyValue(x.amount)));
 if(income===null||expense===null){el.innerHTML='<div class="empty">جمع مبالغ گزارش سالانه از محدوده امن محاسبات خارج شده است؛ اطلاعات تراکنش‌ها را بررسی کن.</div>';return}
 const net=safeSignedIntegerSum([income,-expense]),total=safeIntegerSum([income,expense]),pct=(v,t)=>t>0?Math.round(v/t*100):0,monthBuckets=new Map(Array.from({length:12},(_,i)=>{const key=year+'/'+String(i+1).padStart(2,'0');return [key,{key,inc:0,exp:0,count:0}]})),cats={};let invalidAggregate=false;
 rows.forEach(x=>{const amount=moneyValue(x.amount),bucket=monthBuckets.get(transactionMonthKey(x));if(bucket){if(x.type==='income')bucket.inc=safeIntegerSum([bucket.inc,amount]);else if(x.type==='expense')bucket.exp=safeIntegerSum([bucket.exp,amount]);if(bucket.inc===null||bucket.exp===null)invalidAggregate=true;bucket.count++}const k=x.category||'بدون دسته‌بندی';cats[k]=safeSignedIntegerSum([cats[k]||0,x.type==='income'?amount:-amount]);if(cats[k]===null)invalidAggregate=true});
 if(total===null||net===null||invalidAggregate){el.innerHTML='<div class="empty">جمع یکی از بخش‌های گزارش سالانه از محدوده امن محاسبات خارج شده است؛ اطلاعات مالی را بررسی کن.</div>';return}
 const months=Array.from(monthBuckets.values()).map(m=>({...m,net:safeSignedIntegerSum([m.inc,-m.exp]),total:safeIntegerSum([m.inc,m.exp])}));if(months.some(m=>m.net===null||m.total===null)){el.innerHTML='<div class="empty">محاسبه عملکرد ماهانه به دلیل بزرگی ارقام ممکن نیست.</div>';return}const max=Math.max(1,...months.flatMap(m=>[m.inc,m.exp]));
 el.innerHTML='<div class="metric-grid"><div class="metric"><small>درآمد سال · '+pct(income,total)+'٪</small><strong class="income">'+fmt(income)+'</strong></div><div class="metric"><small>هزینه سال · '+pct(expense,total)+'٪</small><strong class="expense">'+fmt(expense)+'</strong></div><div class="metric"><small>برآیند سال</small><strong class="'+(net>=0?'income':'expense')+'">'+(net>=0?'+':'−')+fmt(Math.abs(net))+'</strong><small>حاشیه خالص '+fmt(income?net/income*100:0)+'٪</small></div><div class="metric"><small>تعداد تراکنش</small><strong>'+fmt(rows.length)+'</strong></div></div><h4>نمودار عملکرد ماهانه</h4><div style="display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:8px;align-items:end">'+months.map(m=>'<div style="text-align:center;min-width:0"><div style="height:100px;display:flex;align-items:end;justify-content:center;gap:3px;border-bottom:1px solid #334258"><span title="درآمد '+fmt(m.inc)+'" style="width:44%;height:'+Math.max(m.inc?2:0,m.inc/max*100)+'%;background:#48d6a0"></span><span title="هزینه '+fmt(m.exp)+'" style="width:44%;height:'+Math.max(m.exp?2:0,m.exp/max*100)+'%;background:#ff7180"></span></div><div class="tx-meta">'+m.key.split('/')[1]+'</div><small style="color:'+(m.net>=0?'#48d6a0':'#ff7180')+'">'+(m.net>=0?'+':'−')+fmt(Math.abs(m.net))+'</small></div>').join('')+'</div><h4>ترکیب درآمد و هزینه سال</h4><div style="height:14px;display:flex;overflow:hidden;border-radius:20px;background:#263244"><span style="width:'+pct(income,total)+'%;background:#48d6a0"></span><span style="width:'+pct(expense,total)+'%;background:#ff7180"></span></div><div class="tx-meta">درآمد '+pct(income,total)+'٪ · هزینه '+pct(expense,total)+'٪</div><h4>عملکرد ماهانه و برآیند</h4>'+months.map(m=>'<div class="tx"><div style="width:100%"><div>'+m.key.split('/')[1]+'</div><div class="tx-meta">درآمد '+fmt(m.inc)+' · هزینه '+fmt(m.exp)+' · '+fmt(m.count)+' تراکنش · سهم '+pct(m.total,total)+'٪</div><div class="progress"><span style="width:'+pct(m.total,total)+'%"></span></div></div><b class="'+(m.net>=0?'income':'expense')+'">'+(m.net>=0?'+':'−')+fmt(Math.abs(m.net))+'</b></div>').join('')+'<h4>برآیند بر اساس دسته‌بندی</h4>'+Object.entries(cats).sort((a,b)=>Math.abs(b[1])-Math.abs(a[1])).map(([k,v])=>'<div class="tx"><span>'+esc(k)+'</span><b class="'+(v>=0?'income':'expense')+'">'+(v>=0?'+':'−')+fmt(Math.abs(v))+'</b></div>').join('');
}



const drawer=$('appDrawer'),backdrop=$('drawerBackdrop'),menuToggle=$('menuToggle');
let drawerReturnFocus=null;
function openDrawer(){
 drawerReturnFocus=document.activeElement;
 drawer.classList.add('open');backdrop.classList.add('open');
 drawer.removeAttribute('inert');drawer.setAttribute('aria-hidden','false');
 document.body.classList.add('drawer-open');menuToggle.setAttribute('aria-expanded','true');
 $('drawerClose').focus({preventScroll:true});
}
function closeDrawer(restoreFocus=true){
 drawer.classList.remove('open');backdrop.classList.remove('open');
 drawer.setAttribute('inert','');drawer.setAttribute('aria-hidden','true');
 document.body.classList.remove('drawer-open');menuToggle.setAttribute('aria-expanded','false');
 if(restoreFocus&&drawerReturnFocus&&typeof drawerReturnFocus.focus==='function')drawerReturnFocus.focus({preventScroll:true});
}
menuToggle.onclick=openDrawer;
$('drawerClose').onclick=()=>closeDrawer();
backdrop.onclick=()=>closeDrawer();
document.addEventListener('keydown',event=>{
 if(!drawer.classList.contains('open'))return;
 if(event.key==='Escape'){event.preventDefault();closeDrawer();return}
 if(event.key==='Tab'){
  const focusable=[...drawer.querySelectorAll('button:not([disabled]),a[href],input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])')];
  if(!focusable.length){event.preventDefault();return}
  const first=focusable[0],last=focusable[focusable.length-1];
  if(event.shiftKey&&document.activeElement===first){event.preventDefault();last.focus()}
  else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first.focus()}
 }
});
function showPage(id){
 const home=id==='dashboard';
 $('dashboard').classList.toggle('dashboard-hidden',!home);
 $('homePanel').classList.toggle('dashboard-hidden',!home);
 document.querySelectorAll('.section').forEach(x=>x.classList.toggle('page-hidden',home||x.id!==id));
 document.querySelectorAll('.menu-page').forEach(x=>x.classList.toggle('menu-page-open',x.id===id));
 document.querySelectorAll('.nav-link').forEach(x=>{
  const active=x.dataset.target===id;
  x.classList.toggle('active',active);
  if(active)x.setAttribute('aria-current','page');else x.removeAttribute('aria-current');
 });
 $('homeBack').classList.toggle('visible',!home);
 document.querySelectorAll('.mobile-nav-item[data-mobile-target]').forEach(btn=>{
  const active=btn.dataset.mobileTarget===id;
  btn.classList.toggle('active',active);
  if(active)btn.setAttribute('aria-current','page');else btn.removeAttribute('aria-current');
 });
 $('mobileMore')?.classList.toggle('active',!['dashboard','addTransaction','reportsSection'].includes(id));
 const reduceMotion=window.matchMedia?.('(prefers-reduced-motion: reduce)').matches===true;if(window.scrollY>0)window.scrollTo({top:0,behavior:reduceMotion?'auto':'smooth'});
 closeDrawer(false);
 menuToggle.focus({preventScroll:true});
}
document.querySelectorAll('.nav-link').forEach(btn=>btn.addEventListener('click',()=>showPage(btn.dataset.target)));
document.querySelectorAll('.mobile-nav-item[data-mobile-target]').forEach(btn=>btn.addEventListener('click',()=>showPage(btn.dataset.mobileTarget)));
$('mobileMore')?.addEventListener('click',openDrawer);
$('homeBack').onclick=()=>showPage('dashboard');$('quickAdd').onclick=()=>showPage('addTransaction');$('quickAdd').disabled=false;$('quickAdd').removeAttribute('aria-busy');$('openHistory').onclick=()=>showPage('transactionsSection');

const fmt=n=>new Intl.NumberFormat('fa-IR').format(Math.round(n||0));
const faDigits=s=>String(s).replace(/[۰-۹]/g,d=>'۰۱۲۳۴۵۶۷۸۹'.indexOf(d)).replace(/[٠-٩]/g,d=>'٠١٢٣٤٥٦٧٨٩'.indexOf(d));
function decimalNumber(value){const raw=faDigits(value).trim().replace(/٫/g,'.');if(!/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(raw))return NaN;return Number(raw)}
const persianDateFmt=new Intl.DateTimeFormat('en-u-ca-persian',{year:'numeric',month:'numeric',day:'numeric'});
function isoToJalali(iso){const [y,m,d]=iso.split('-').map(Number);const parts=persianDateFmt.formatToParts(new Date(y,m-1,d));const o={};parts.forEach(p=>{if(p.type!=='literal')o[p.type]=Number(p.value)});return String(o.year).padStart(4,'0')+'/'+String(o.month).padStart(2,'0')+'/'+String(o.day).padStart(2,'0')}
function jalaliToIso(value){let raw=faDigits(value).trim().replace(/[-.]/g,'/');let a;if(/^\d{8}$/.test(raw))a=[raw.slice(0,4),raw.slice(4,6),raw.slice(6,8)].map(Number);else a=raw.split('/').map(Number);if(a.length!==3||!a.every(Number.isInteger))return null;const [jy,jm,jd]=a;if(jy<1300||jy>1500||jm<1||jm>12||jd<1||jd>31)return null;const target=[jy,jm,jd];const jalaliMatch=dt=>{const p={};persianDateFmt.formatToParts(dt).forEach(x=>{if(x.type!=='literal')p[x.type]=Number(x.value)});return p.year===target[0]&&p.month===target[1]&&p.day===target[2]},isoOf=dt=>`${dt.getFullYear()}-${String(dt.getMonth()+1).padStart(2,'0')}-${String(dt.getDate()).padStart(2,'0')}`,estimate=new Date(jy+621,2,21);estimate.setDate(estimate.getDate()+(jm<=6?(jm-1)*31:186+(jm-7)*30)+jd-1);for(let i=-4;i<=4;i++){const dt=new Date(estimate);dt.setDate(dt.getDate()+i);if(jalaliMatch(dt))return isoOf(dt)}const start=new Date(jy+621,0,1);for(let i=-5;i<460;i++){const dt=new Date(start);dt.setDate(dt.getDate()+i);const p={};persianDateFmt.formatToParts(dt).forEach(x=>{if(x.type!=='literal')p[x.type]=Number(x.value)});if(p.year===target[0]&&p.month===target[1]&&p.day===target[2])return `${dt.getFullYear()}-${String(dt.getMonth()+1).padStart(2,'0')}-${String(dt.getDate()).padStart(2,'0')}`}return null}
const jalaliDateFieldIds=new Set(['date','remDate','transferDate','debtDate','loanStart','checkDate','goalDate','recStart','reportFrom','reportTo','journalDate','fsFrom','fsTo','fsAsOf','upgradeTxFrom','upgradeTxTo']);
function isJalaliDateField(el){return !!el&&el.tagName==='INPUT'&&(jalaliDateFieldIds.has(el.id)||el.hasAttribute('data-jalali-date'))}
function formatJalaliDateInput(el){if(!isJalaliDateField(el))return;const before=el.value,caret=el.selectionStart??before.length,digitsBefore=faDigits(before.slice(0,caret)).replace(/\D/g,'').length,digits=faDigits(before).replace(/\D/g,'').slice(0,8);let formatted=digits;if(digits.length>4)formatted=digits.slice(0,4)+'/'+digits.slice(4,6)+(digits.length>6?'/'+digits.slice(6,8):'');if(formatted!==before){el.value=formatted;let pos=0,count=0;while(pos<formatted.length&&count<digitsBefore){if(/[0-9]/.test(formatted[pos]))count++;pos++}try{el.setSelectionRange(pos,pos)}catch(e){}}el.inputMode='numeric';el.maxLength=10;el.autocomplete='off';el.dir='ltr';el.placeholder=el.placeholder||'۱۴۰۵/۰۹/۲۱';}
function validateJalaliDateInput(el){if(!isJalaliDateField(el))return;const value=el.value.trim(),valid=!value||!!jalaliToIso(value);if(valid)el.removeAttribute('aria-invalid');else el.setAttribute('aria-invalid','true');}
jalaliDateFieldIds.forEach(id=>{const el=$(id);if(el){el.dataset.jalaliDate='true';formatJalaliDateInput(el)}});
document.addEventListener('input',e=>{if(isJalaliDateField(e.target)){formatJalaliDateInput(e.target);e.target.removeAttribute('aria-invalid')}});
document.addEventListener('blur',e=>{if(isJalaliDateField(e.target))validateJalaliDateInput(e.target)},true);
function formatJalaliMonthInput(el){if(!el||el.id!=='statementMonth')return;const before=el.value,caret=el.selectionStart??before.length,digitsBefore=faDigits(before.slice(0,caret)).replace(/\D/g,'').length,digits=faDigits(before).replace(/\D/g,'').slice(0,6),formatted=digits.length>4?digits.slice(0,4)+'/'+digits.slice(4,6):digits;if(formatted!==before){el.value=formatted;let pos=0,count=0;while(pos<formatted.length&&count<digitsBefore){if(/[0-9]/.test(formatted[pos]))count++;pos++}try{el.setSelectionRange(pos,pos)}catch(e){}}el.inputMode='numeric';el.maxLength=7;el.autocomplete='off';el.dir='ltr';}
const monthInput=$('statementMonth');if(monthInput)formatJalaliMonthInput(monthInput);
document.addEventListener('input',e=>{if(e.target&&e.target.id==='statementMonth')formatJalaliMonthInput(e.target)});
function todayJalali(){const d=new Date();return isoToJalali(`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`)}
$('date').value=todayJalali();$('remDate').value=todayJalali();$('reportMonth').value='';
function validCategoryName(value){const name=String(value??'').trim();return name.length>0&&name.length<=30&&/\p{L}/u.test(name)}
function renderCategories(){const sel=$('category'),old=sel.value;sel.innerHTML=categories.map(c=>'<option>'+esc(c)+'</option>').join('');if(categories.includes(old))sel.value=old;const bs=$('budgetCategory');if(bs){const bo=bs.value;bs.innerHTML=categories.map(c=>'<option>'+esc(c)+'</option>').join('');if(categories.includes(bo))bs.value=bo}const rs=$('recCategory');if(rs){const ro=rs.value;rs.innerHTML=categories.map(c=>'<option>'+esc(c)+'</option>').join('');if(categories.includes(ro))rs.value=ro}const reportCat=$('reportCategory'),reportCatOld=reportCat.value;reportCat.innerHTML='<option value="">همه دسته‌ها</option>'+categories.map(c=>'<option>'+esc(c)+'</option>').join('');if(categories.includes(reportCatOld))reportCat.value=reportCatOld;const list=$('categoryList');list.innerHTML=categories.map((c,i)=>'<div class="category-manage-item" data-category-row="'+encodeURIComponent(c).replace(/'/g,'%27')+'"><button type="button" class="category-drag-handle" aria-label="جابجایی '+esc(c)+'" title="برای جابه‌جایی بکش">⠿</button><span>'+esc(c)+'</span><span class="actions"><button type="button" class="smallbtn" data-edit-category="'+encodeURIComponent(c).replace(/'/g,'%27')+'">ویرایش</button><button type="button" class="smallbtn danger" data-delete-category="'+encodeURIComponent(c).replace(/'/g,'%27')+'">حذف</button></span></div>').join('');}
$('addCategory').onclick=async()=>{const name=await appPrompt('نام دسته‌بندی جدید (فقط حروف؛ حداکثر ۳۰ نویسه):');if(name===null)return;const clean=name.trim();if(!validCategoryName(clean))return alert('نام دسته‌بندی باید حداقل یک حرف داشته باشد؛ عددِ تنها پذیرفته نیست.');if(categories.some(c=>c.toLocaleLowerCase()===clean.toLocaleLowerCase()))return alert('این دسته‌بندی وجود دارد.');const next=[...categories,clean];try{persistJsonBatch([[CATKEY,next]])}catch(error){return alert('ثبت دسته‌بندی ذخیره نشد؛ اطلاعات قبلی حفظ شد.')}categories=next;renderCategories()};
$('categoryList').addEventListener('click',async e=>{const edit=e.target.closest('[data-edit-category]'),del=e.target.closest('[data-delete-category]');if(!edit&&!del)return;const old=decodeURIComponent((edit||del).dataset[edit?'editCategory':'deleteCategory']);if(!categories.includes(old))return;if(edit){const raw=await appPrompt('نام جدید دسته‌بندی:',old);if(raw===null)return;const name=raw.trim();if(!validCategoryName(name))return alert('نام دسته‌بندی باید حداقل یک حرف داشته باشد؛ عددِ تنها پذیرفته نیست.');if(categories.some(c=>c!==old&&c.toLocaleLowerCase()===name.toLocaleLowerCase()))return alert('این دسته‌بندی وجود دارد.');const nextCategories=categories.map(c=>c===old?name:c),nextItems=items.map(x=>x.category===old?{...x,category:name}:x),nextBudgets=budgets.map(x=>x.category===old?{...x,category:name}:x),nextRecurring=recurring.map(x=>x.category===old?{...x,category:name}:x);try{persistJsonBatch([[CATKEY,nextCategories],[KEY,nextItems],[BUDKEY,nextBudgets],[RECURKEY,nextRecurring]])}catch(error){return alert('تغییر نام دسته‌بندی ذخیره نشد؛ اطلاعات قبلی حفظ شد.')}categories=nextCategories;items=nextItems;budgets=nextBudgets;recurring=nextRecurring;renderCategories();if(typeof save==='function')save();return}const used=items.some(x=>x.category===old)||budgets.some(x=>x.category===old)||recurring.some(x=>x.category===old);if(used)return alert('این دسته‌بندی در تراکنش، بودجه یا برنامه دوره‌ای استفاده شده است؛ برای حفظ سوابق ابتدا وابستگی‌های آن را تغییر بده.');if(categories.length<=1)return alert('حداقل یک دسته‌بندی باید باقی بماند.');if(!await appConfirm('دسته‌بندی «'+old+'» حذف شود؟'))return;const next=categories.filter(x=>x!==old);try{persistJsonBatch([[CATKEY,next]])}catch(error){return alert('حذف دسته‌بندی ذخیره نشد؛ اطلاعات قبلی حفظ شد.')}categories=next;renderCategories()});
let categoryDragState=null;
function finishCategoryDrag(commit=true){
 const state=categoryDragState;if(!state)return;
 categoryDragState=null;
 state.row.classList.remove('is-dragging');
 $('categoryList').querySelectorAll('.is-drop-target').forEach(el=>el.classList.remove('is-drop-target'));
 if(commit&&Number.isInteger(state.targetIndex)){
  const from=categories.indexOf(state.value);let to=state.targetIndex;
  if(from>=0){if(to>from)to--;to=Math.max(0,Math.min(to,categories.length-1));if(from!==to){const next=[...categories];next.splice(from,1);next.splice(to,0,state.value);try{persistJsonBatch([[CATKEY,next]])}catch(error){alert('ترتیب دسته‌بندی ذخیره نشد؛ ترتیب قبلی حفظ شد.');return}categories=next;renderCategories()}}
 }
}
$('categoryList').addEventListener('pointerdown',e=>{
 const handle=e.target.closest('.category-drag-handle');if(!handle||e.button!==0)return;
 const row=handle.closest('[data-category-row]');if(!row)return;
 const value=decodeURIComponent(row.dataset.categoryRow);if(!categories.includes(value))return;
 e.preventDefault();categoryDragState={value,row,targetIndex:null,pointerId:e.pointerId};
 row.classList.add('is-dragging');
 try{handle.setPointerCapture(e.pointerId)}catch(_){}
});
document.addEventListener('pointermove',e=>{
 const state=categoryDragState;if(!state||e.pointerId!==state.pointerId)return;
 const hit=document.elementFromPoint(e.clientX,e.clientY),targetRow=hit&&hit.closest('[data-category-row]');
 $('categoryList').querySelectorAll('.is-drop-target').forEach(el=>el.classList.remove('is-drop-target'));
 if(!targetRow||!$('categoryList').contains(targetRow)){state.targetIndex=null;return;}
 const target=decodeURIComponent(targetRow.dataset.categoryRow);if(!categories.includes(target))return;
 const rect=targetRow.getBoundingClientRect();state.targetIndex=categories.indexOf(target)+(e.clientY>rect.top+rect.height/2?1:0);if(targetRow!==state.row)targetRow.classList.add('is-drop-target');
});
document.addEventListener('pointerup',e=>{if(categoryDragState&&e.pointerId===categoryDragState.pointerId)finishCategoryDrag(true)});
document.addEventListener('pointercancel',e=>{if(categoryDragState&&e.pointerId===categoryDragState.pointerId)finishCategoryDrag(false)});
$('categoryList').addEventListener('keydown',e=>{
 const handle=e.target.closest('.category-drag-handle');if(!handle||!['ArrowUp','ArrowDown'].includes(e.key))return;
 e.preventDefault();const row=handle.closest('[data-category-row]');if(!row)return;
 const value=decodeURIComponent(row.dataset.categoryRow),from=categories.indexOf(value),to=from+(e.key==='ArrowUp'?-1:1);
 if(from<0||to<0||to>=categories.length)return;
 const reordered=[...categories];reordered.splice(from,1);reordered.splice(to,0,value);try{persistJsonBatch([[CATKEY,reordered]])}catch(error){return alert('ترتیب دسته‌بندی ذخیره نشد؛ ترتیب قبلی حفظ شد.')}categories=reordered;renderCategories();
 const next=$('categoryList').querySelector('[data-category-row="'+encodeURIComponent(value).replace(/'/g,'%27')+'"] .category-drag-handle');if(next)next.focus();
});
renderCategories();renderAccounts();
let saveRefreshQueued=false;
function queueSecondaryRefresh(){
 if(saveRefreshQueued)return;
 saveRefreshQueued=true;
 const flush=()=>{
  saveRefreshQueued=false;
  const jobs=[renderAccounts,renderStatement,renderBudgets,renderReport,renderDebts,renderLoans,typeof renderAccounting==='function'?renderAccounting:null,typeof createInternalBackup==='function'?()=>createInternalBackup('ذخیره تراکنش'):null];
  for(const job of jobs){if(typeof job!=='function')continue;try{job()}catch(error){console.warn('Hesabyar refresh task failed',error)}}
 };
 if(typeof requestAnimationFrame==='function')requestAnimationFrame(flush);else setTimeout(flush,0);
}
let pendingAccountingBatch=null,accountingSaveInProgress=false,accountingSyncSuppressed=false;
function cloneFinancialValue(value){return value===undefined?undefined:JSON.parse(JSON.stringify(value))}
function captureFinancialMemory(){
 return {
  items:cloneFinancialValue(items),categories:cloneFinancialValue(categories),reminders:cloneFinancialValue(reminders),
  budgets:cloneFinancialValue(budgets),goals:cloneFinancialValue(goals),checks:cloneFinancialValue(checks),loans:cloneFinancialValue(loans),
  accounts:cloneFinancialValue(accounts),transfers:cloneFinancialValue(transfers),debts:cloneFinancialValue(debts),
  recurring:cloneFinancialValue(recurring),assets:cloneFinancialValue(assets),liabilities:cloneFinancialValue(liabilities),
  chartAccounts:cloneFinancialValue(chartAccounts),journalEntries:cloneFinancialValue(journalEntries),
  openingBalances:cloneFinancialValue(openingBalances),openingDates:cloneFinancialValue(openingDates)
 };
}
function restoreFinancialMemory(keys,values,memoryBefore){
 if(memoryBefore){
  try{
   items=cloneFinancialValue(memoryBefore.items);categories=cloneFinancialValue(memoryBefore.categories);reminders=cloneFinancialValue(memoryBefore.reminders);
   budgets=cloneFinancialValue(memoryBefore.budgets);goals=cloneFinancialValue(memoryBefore.goals);checks=cloneFinancialValue(memoryBefore.checks);loans=cloneFinancialValue(memoryBefore.loans);
   accounts=cloneFinancialValue(memoryBefore.accounts);transfers=cloneFinancialValue(memoryBefore.transfers);debts=cloneFinancialValue(memoryBefore.debts);
   recurring=cloneFinancialValue(memoryBefore.recurring);assets=cloneFinancialValue(memoryBefore.assets);liabilities=cloneFinancialValue(memoryBefore.liabilities);
   chartAccounts=cloneFinancialValue(memoryBefore.chartAccounts);journalEntries=cloneFinancialValue(memoryBefore.journalEntries);
   openingBalances=cloneFinancialValue(memoryBefore.openingBalances);openingDates=cloneFinancialValue(memoryBefore.openingDates);
   return true;
  }catch(error){console.error('Financial in-memory rollback failed',error);return false}
 }
 const restored=new Map(keys.map((key,index)=>[key,values[index]]));
 const restore=(key,fallback)=>{if(!restored.has(key))return fallback;const value=restored.get(key);return value===null?fallback:JSON.parse(value)};
 try{
  items=restore(KEY,[]);categories=restore(CATKEY,categories);reminders=restore(REMKEY,reminders);budgets=restore(BUDKEY,budgets);
  goals=restore(GOALKEY,goals);checks=restore(CHECKKEY,checks);loans=restore(LOANKEY,loans);accounts=restore(ACCKEY,accounts);
  transfers=restore(TRANSFERKEY,transfers);debts=restore(DEBTKEY,debts);recurring=restore(RECURKEY,recurring);
  assets=restore(ASSETKEY,assets);liabilities=restore(LIABILITYKEY,liabilities);chartAccounts=restore(CHARTKEY,chartAccounts);
  journalEntries=restore(JOURNALKEY,journalEntries);openingBalances=restore(OPENKEY,openingBalances);openingDates=restore(OPEN_DATE_KEY,openingDates);
 }catch(error){console.error('Financial in-memory rollback failed',error);return false}
 return true;
}
function rollbackPendingAccountingBatch(){
 const batch=pendingAccountingBatch;if(!batch)return true;
 let restored=true;
 for(let i=batch.keys.length-1;i>=0;i--){
  try{if(batch.before[i]===null)localStorage.removeItem(batch.keys[i]);else localStorage.setItem(batch.keys[i],batch.before[i])}
  catch(error){restored=false;console.error('Financial storage rollback failed for '+batch.keys[i],error)}
 }
 if(!restoreFinancialMemory(batch.keys,batch.before,batch.memoryBefore))restored=false;
 pendingAccountingBatch=null;
 if(!restored)alert('بازگردانی عملیات مالی کامل نشد. برنامه را نبند و فوراً از فایل پشتیبان استفاده کن.');
 return restored;
}
function persistJsonBatch(entries){
 pendingAccountingBatch=null;
 const before=entries.map(([key])=>localStorage.getItem(key)),memoryBefore=captureFinancialMemory();
 try{
  entries.forEach(([key,value])=>localStorage.setItem(key,JSON.stringify(value)));
  const batch={keys:entries.map(([key])=>key),before,memoryBefore};
  pendingAccountingBatch=batch;
  setTimeout(()=>{if(pendingAccountingBatch===batch)pendingAccountingBatch=null},0);
  return true;
 }catch(error){
  for(let i=entries.length-1;i>=0;i--){try{if(before[i]===null)localStorage.removeItem(entries[i][0]);else localStorage.setItem(entries[i][0],before[i])}catch(rollbackError){console.error('Financial storage rollback failed',rollbackError)}}
  restoreFinancialMemory(entries.map(([key])=>key),before,memoryBefore);
  throw error;
 }
}
function save(extraEntries=[]){
 let persisted=true;
 const writes=[[KEY,items],...extraEntries],previous=writes.map(([key])=>localStorage.getItem(key));
 try{
  writes.forEach(([key,value])=>localStorage.setItem(key,JSON.stringify(value)));
  accountingSaveInProgress=true;
  if(typeof syncAccountingSources==='function')syncAccountingSources();
  accountingSaveInProgress=false;
 }catch(error){
  accountingSaveInProgress=false;persisted=false;console.error('Hesabyar transaction/accounting commit failed',error);
  const pending=pendingAccountingBatch,rollback=new Map(writes.map(([key],index)=>[key,previous[index]]));
  if(pending)pending.keys.forEach((key,index)=>rollback.set(key,pending.before[index]));
  const rollbackKeys=[...rollback.keys()],rollbackValues=[...rollback.values()];
  for(let i=rollbackKeys.length-1;i>=0;i--){
   try{if(rollbackValues[i]===null)localStorage.removeItem(rollbackKeys[i]);else localStorage.setItem(rollbackKeys[i],rollbackValues[i])}
   catch(rollbackError){console.error('Financial storage rollback failed for '+rollbackKeys[i],rollbackError);alert('ثبت مالی و بازگردانی خودکار هر دو با خطا روبه‌رو شدند. برنامه را نبند و فوراً از فایل پشتیبان استفاده کن.')}
  }
  if(!restoreFinancialMemory(rollbackKeys,rollbackValues,pending&&pending.memoryBefore))alert('وضعیت قبلی مالی بازیابی نشد؛ برنامه را نبند و فوراً از فایل پشتیبان استفاده کن.');
  pendingAccountingBatch=null;
 }
 accountingSyncSuppressed=true;
 try{render();renderSmartTxSuggestions()}catch(error){console.error('Hesabyar primary render failed',error)}
 finally{accountingSyncSuppressed=false}
 queueSecondaryRefresh();
 if(!persisted)alert('ثبت تراکنش یا همگام‌سازی دفتر حسابداری ناموفق بود؛ عملیات به وضعیت ذخیره‌شده قبلی بازگردانده شد. گزارش‌ها را تا رفع خطا مبنای تصمیم قرار نده.');
 return persisted;
}
function saveReminders(){
 const previous=localStorage.getItem(REMKEY);
 try{localStorage.setItem(REMKEY,JSON.stringify(reminders))}
 catch(error){
  console.error('Reminder persistence failed',error);
  try{reminders=previous===null?[]:JSON.parse(previous)}catch(rollbackError){console.error('Reminder rollback failed',rollbackError)}
  alert('ذخیره یادآوری انجام نشد؛ فهرست به آخرین وضعیت ذخیره‌شده بازگشت.');
 }
 renderReminders();
}
function dateLabel(iso){return isoToJalali(iso)}
function renderMissedReminderBanner(today){
 const home=$('homePanel');if(!home)return;let banner=$('missedReminderBanner');
 if(!banner){banner=document.createElement('div');banner.id='missedReminderBanner';banner.setAttribute('role','status');banner.style.cssText='margin:10px 0;padding:12px 14px;border:1px solid #8b6940;border-radius:13px;background:#302719;color:#f1d9a7;font-size:12px;line-height:1.9';const heading=home.querySelector('.heading');if(heading)heading.insertAdjacentElement('afterend',banner);else home.prepend(banner)}
 const missed=reminders.filter(r=>r&&typeof r.date==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(r.date)&&r.date<today);
 banner.hidden=!missed.length;if(!missed.length)return;
 const titles=missed.slice(0,2).map(r=>String(r.title||'یادآوری بدون عنوان')).join('، '),count=new Intl.NumberFormat('fa-IR').format(missed.length);
 banner.textContent='یادآوری از دست‌رفته: '+count+' مورد · '+titles+(missed.length>2?' و موارد دیگر':'')+' · برای پیگیری، بخش یادآوری‌ها را باز کن.';
}
function jalaliMonthLength(jy,jm){return jm<=6?31:jm<=11?30:(jalaliToIso(jy+'/12/30')?30:29)}
function addMonth(iso,months=1,anchorDate=iso){const j=isoToJalali(iso).split('/').map(Number),a=isoToJalali(anchorDate).split('/').map(Number),shifted=jalaliMonthShift(j[0],j[1],months),day=Math.min(a[2],jalaliMonthLength(shifted.year,shifted.month)),result=jalaliToIso(shifted.year+'/'+shifted.month+'/'+day);return result||addMonthGregorian(iso,months,anchorDate)}
function addMonthGregorian(iso,months=1,anchorDate=iso){const d=new Date(iso+'T12:00:00'),anchor=new Date(anchorDate+'T12:00:00'),day=anchor.getDate();d.setDate(1);d.setMonth(d.getMonth()+months);const last=new Date(d.getFullYear(),d.getMonth()+1,0).getDate();d.setDate(Math.min(day,last));return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`}
function renderReminders(){
 const now=new Date(),today=`${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}-${String(now.getDate()).padStart(2,'0')}`;
 const rows=[...reminders].sort((a,b)=>(a.date+a.time).localeCompare(b.date+b.time));
 $('reminderCount').textContent=fmt(rows.length)+' یادآوری';
 renderMissedReminderBanner(today);
 $('reminderList').innerHTML=rows.length?rows.map(r=>{
  const overdue=r.date<today, due=r.date===today, status=overdue?'عقب‌افتاده':due?'موعد امروز':'در انتظار';
  return `<div class="tx"><div style="min-width:0"><div class="tx-title">${esc(r.title)}</div><div class="tx-meta">${dateLabel(r.date)} · ${esc(r.time)} · ${r.repeat==='monthly'?'تکرار ماهانه':'یک‌بار'} · ${status}</div>${r.amount?'<div class="tx-meta">'+fmt(r.amount)+' تومان</div>':''}<div class="actions"><button class="smallbtn" data-reminder-complete="${esc(r.id)}">انجام شد</button><button class="smallbtn" data-reminder-edit="${esc(r.id)}">ویرایش</button><button class="smallbtn danger" data-reminder-delete="${esc(r.id)}">حذف</button></div></div><div class="tx-right"><span class="pill">${overdue?'گذشته':due?'امروز':'موعد'}</span></div></div>`
 }).join(''):'<div class="empty">هنوز یادآوری ثبت نشده است.</div>';
 $('reminderList').querySelectorAll('[data-reminder-complete]').forEach(b=>b.addEventListener('click',()=>window.completeReminder(Number(b.dataset.reminderComplete))));
 $('reminderList').querySelectorAll('[data-reminder-delete]').forEach(b=>b.addEventListener('click',()=>window.deleteReminder(Number(b.dataset.reminderDelete))));
 $('reminderList').querySelectorAll('[data-reminder-edit]').forEach(b=>b.addEventListener('click',()=>window.editReminder(Number(b.dataset.reminderEdit))));
}
window.editReminder=async id=>{const r=reminders.find(x=>Number(x.id)===Number(id));if(!r)return;const title=await appPrompt('عنوان یادآوری:',r.title);if(title===null)return;if(!title.trim())return alert('عنوان یادآوری نمی‌تواند خالی باشد.');const rawAmount=await appPrompt('مبلغ (تومان؛ در صورت نداشتن صفر):',String(r.amount||0));if(rawAmount===null)return;const amount=Number(faDigits(rawAmount).replace(/,/g,''));if(!Number.isSafeInteger(amount)||amount<0)return alert('مبلغ باید عدد صحیح غیرمنفی باشد.');const dateRaw=await appPrompt('تاریخ شمسی:',isoToJalali(r.date));if(dateRaw===null)return;const date=jalaliToIso(dateRaw);if(!date)return alert('تاریخ یادآوری معتبر نیست.');const time=await appPrompt('ساعت (مثلاً 09:30):',r.time||'09:00');if(time===null)return;if(!/^([01]\d|2[0-3]):[0-5]\d$/.test(time))return alert('ساعت معتبر نیست.');const repeatRaw=await appPrompt('تکرار: «هیچ‌کدام» یا «ماهانه»',r.repeat==='monthly'?'ماهانه':'هیچ‌کدام');if(repeatRaw===null)return;const repeat=['monthly','ماهانه'].includes(repeatRaw.trim())?'monthly':['none','هیچ‌کدام','هیچکدام'].includes(repeatRaw.trim())?'none':null;if(!repeat)return alert('نوع تکرار معتبر نیست.');const next=reminders.map(x=>Number(x.id)===Number(r.id)?{...x,title:title.trim(),amount,date,anchorDate:date,time,repeat,notified:''}:x);try{persistJsonBatch([[REMKEY,next]])}catch(error){return alert('ویرایش یادآوری ذخیره نشد؛ اطلاعات قبلی حفظ شد.')}reminders=next;renderReminders()};
window.deleteReminder=async id=>{if(await appConfirm('این یادآوری حذف شود؟')){reminders=reminders.filter(r=>r.id!==id);saveReminders()}};
window.completeReminder=id=>{const r=reminders.find(x=>x.id===id);if(!r)return;if(r.repeat==='monthly'){r.anchorDate=r.anchorDate||r.date;r.date=addMonth(r.date,1,r.anchorDate);r.notified='';}else reminders=reminders.filter(x=>x.id!==id);saveReminders()};
$('reminderForm').addEventListener('submit',e=>{e.preventDefault();const date=jalaliToIso($('remDate').value);if(!date)return alert('تاریخ شمسی معتبر وارد کن.');const amount=Number($('remAmount').value||0);if(!Number.isSafeInteger(amount)||amount<0)return alert('مبلغ باید عدد صحیح و غیرمنفی باشد.');const title=$('remTitle').value.trim(),time=$('remTime').value,repeat=$('remRepeat').value;if(!title||!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)||!['none','monthly'].includes(repeat))return alert('عنوان، ساعت یا نوع تکرار یادآوری معتبر نیست.');const next=[...reminders,{id:nextRecordId(reminders),title,amount,date,anchorDate:date,time,repeat,notified:''}];try{persistJsonBatch([[REMKEY,next]])}catch(error){return alert('ثبت یادآوری ذخیره نشد؛ اطلاعات قبلی حفظ شد.')}reminders=next;$('remTitle').value='';$('remAmount').value='';$('remDate').value=todayJalali();$('remTime').value='09:00';$('remRepeat').value='none';renderReminders()});
$('enableNotifications').onclick=async()=>{if(!('Notification'in window))return alert('اعلان در این مرورگر پشتیبانی نمی‌شود.');const p=await Notification.requestPermission();alert(p==='granted'?'اعلان‌ها فعال شدند.':'اجازه اعلان داده نشد.')};
function checkReminders(){if(!('Notification'in window)||Notification.permission!=='granted')return;const now=new Date(),today=`${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}-${String(now.getDate()).padStart(2,'0')}`,time=String(now.getHours()).padStart(2,'0')+':'+String(now.getMinutes()).padStart(2,'0');let changed=false;reminders.forEach(r=>{const key=today+' '+r.time;if(r.date===today&&r.time<=time&&r.notified!==key){try{new Notification('یادآوری حساب‌یار',{body:r.title+(r.amount?' · '+fmt(r.amount)+' تومان':'')}) ;r.notified=key;changed=true}catch(e){}}});if(changed){try{persistJsonBatch([[REMKEY,reminders]])}catch(error){console.warn('Reminder notification state could not be persisted; a notification may repeat.',error)}}}
renderReminders();checkReminders();setInterval(checkReminders,30000);renderBudgets();renderReport();
let homeTrendRange='30',homeTrendSelected=-1;
const DASH_PREF_KEY='hesabyar_dashboard_view_v1';
function applyDashboardPreferences(){
 let prefs={};try{prefs=JSON.parse(localStorage.getItem(DASH_PREF_KEY)||'{}')||{}}catch(e){}
 const nodes={income:document.querySelector('.income-card'),expense:document.querySelector('.expense-card'),networth:document.querySelector('.networth-card'),trend:document.querySelector('.home-trend'),recent:document.querySelector('.home-recent'),period:document.querySelector('.dashboard-period-insight')};
 Object.entries(nodes).forEach(([key,node])=>{if(node)node.hidden=prefs[key]===false});
 document.querySelectorAll('[data-dashboard-widget]').forEach(input=>input.checked=prefs[input.dataset.dashboardWidget]!==false);
}
$('dashboardCustomize')?.addEventListener('click',()=>{const p=$('dashboardCustomizePanel'),open=p.hidden;p.hidden=!open;$('dashboardCustomize').setAttribute('aria-expanded',String(open))});
$('dashboardCustomizePanel')?.querySelectorAll('[data-dashboard-widget]').forEach(input=>input.addEventListener('change',()=>{let p={};try{p=JSON.parse(localStorage.getItem(DASH_PREF_KEY)||'{}')||{}}catch(e){}p[input.dataset.dashboardWidget]=input.checked;try{persistJsonBatch([[DASH_PREF_KEY,p]])}catch(error){return alert('تنظیم داشبورد ذخیره نشد؛ وضعیت قبلی حفظ شد.')}applyDashboardPreferences()}));
document.querySelectorAll('[data-amount-shortcut]').forEach(button=>button.addEventListener('click',()=>{$('amount').value=fmt(Number(button.dataset.amountShortcut));$('amount').dispatchEvent(new Event('input',{bubbles:true}));$('amount').focus()}));
$('closeTransactionDetail')?.addEventListener('click',()=>$('transactionDetailDialog').close());
function showTransactionDetail(id){
 const x=items.find(t=>Number(t.id)===Number(id));if(!x)return;
 const rows=[['نوع',x.type==='income'?'درآمد':'هزینه'],['مبلغ',fmt(x.amount)+' تومان'],['دسته‌بندی',x.category||'—'],['حساب',x.account||'نقدی'],['تاریخ',isoToJalali(x.date)],['شرح',x.note||'بدون شرح'],...(x.splitGroupId?[['نوع ثبت','تراکنش چندبخشی'],['شناسه گروه',String(x.splitGroupId)]]:[])];
 $('transactionDetailContent').innerHTML=rows.map(([k,v])=>'<div class="transaction-detail-row"><span>'+esc(k)+'</span><strong>'+esc(v)+'</strong></div>').join('');
 $('transactionDetailDialog').showModal();
}
function renderHomeTrend(){
 const host=$('homeTrendChart'),detail=$('homeTrendDetail');if(!host||!detail)return;
 const now=new Date(),todayIso=`${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}-${String(now.getDate()).padStart(2,'0')}`;
 let points=[];
 if(homeTrendRange==='6m'){
  const parts=todayJalali().split('/').map(Number),totals=new Map(),labels=[];
  for(let i=-5;i<=0;i++){const p=jalaliMonthShift(parts[0],parts[1],i),key=p.year+'/'+String(p.month).padStart(2,'0');totals.set(key,{income:0,expense:0,invalid:false});labels.push({key,label:String(p.month).padStart(2,'0')+'/'+String(p.year).slice(-2)})}
  items.forEach(x=>{if(!x.date)return;const key=transactionMonthKey(x),t=totals.get(key);if(!t)return;const amount=Number(x.amount);if(!Number.isSafeInteger(amount)||amount<0){t.invalid=true;return}if(x.type==='income')t.income=safeIntegerSum([t.income,amount]);else if(x.type==='expense')t.expense=safeIntegerSum([t.expense,amount]);if(t.income===null||t.expense===null)t.invalid=true});
  points=labels.map(x=>{const t=totals.get(x.key);return {...t,net:t.invalid?null:safeSignedIntegerSum([t.income,-t.expense]),label:x.label,full:x.key}});
 }else{
  const days=Number(homeTrendRange),start=new Date(now);start.setHours(12,0,0,0);start.setDate(start.getDate()-(days-1));
  const totals=new Map();
  for(let i=0;i<days;i++){const d=new Date(start);d.setDate(start.getDate()+i);const key=`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;totals.set(key,{income:0,expense:0,invalid:false,label:isoToJalali(key).slice(5)})}
  items.forEach(x=>{const t=totals.get(x.date);if(!t)return;const amount=Number(x.amount);if(!Number.isSafeInteger(amount)||amount<0){t.invalid=true;return}if(x.type==='income')t.income=safeIntegerSum([t.income,amount]);else if(x.type==='expense')t.expense=safeIntegerSum([t.expense,amount]);if(t.income===null||t.expense===null)t.invalid=true});
  points=[...totals.entries()].map(([full,t])=>({...t,net:t.invalid?null:safeSignedIntegerSum([t.income,-t.expense]),full}));
 }
 if(points.some(p=>p.net===null)){host.innerHTML='<div class="home-trend-empty">جمع داده‌های نمودار از محدوده امن محاسبات خارج شده است.</div>';detail.textContent='مبالغ تراکنش‌ها را بررسی کن.';return}document.querySelectorAll('[data-home-trend-range]').forEach(b=>{const active=b.dataset.homeTrendRange===homeTrendRange;b.classList.toggle('active',active);b.setAttribute('aria-pressed',String(active))});
 if(!points.length||!items.length){host.innerHTML='<div class="home-trend-empty">برای نمایش روند، هنوز تراکنشی ثبت نشده است.</div>';detail.textContent='پس از ثبت درآمد یا هزینه، نمودار به‌صورت خودکار به‌روز می‌شود.';return}
 const W=640,H=220,L=48,R=14,T=16,B=35,plotW=W-L-R,plotH=H-T-B;
 const values=points.flatMap(p=>[p.income,p.expense,p.net]),min=Math.min(0,...values),max=Math.max(0,...values),span=Math.max(1,max-min),y=v=>T+(max-v)/span*plotH,x=i=>L+(points.length===1?plotW/2:i/(points.length-1)*plotW);
 const path=key=>points.map((p,i)=>(i?'L':'M')+x(i).toFixed(1)+' '+y(p[key]).toFixed(1)).join(' ');
 const grid=[0,1,2,3].map(i=>{const val=max-(span*i/3),yy=y(val);return '<line x1="'+L+'" y1="'+yy+'" x2="'+(W-R)+'" y2="'+yy+'" stroke="#344256" stroke-width="1" stroke-dasharray="3 5"/><text x="'+(L-8)+'" y="'+(yy+4)+'" text-anchor="end" fill="#8494a9" font-size="10">'+esc(fmt(val))+'</text>'}).join('');
 const labels=points.map((p,i)=>{if(points.length>12&&i%Math.ceil(points.length/6)!==0&&i!==points.length-1)return '';return '<text x="'+x(i)+'" y="'+(H-9)+'" text-anchor="middle" fill="#91a2b7" font-size="10">'+esc(p.label)+'</text>'}).join('');
 const series=[['income','#48d6a0'],['expense','#ff7180'],['net','#e2bd72']];
 const areaPath=path('net')+' L'+x(points.length-1).toFixed(1)+' '+y(0).toFixed(1)+' L'+x(0).toFixed(1)+' '+y(0).toFixed(1)+' Z';
 const lines=series.map(([k,color])=>'<path class="trend-line trend-'+k+'" d="'+path(k)+'" fill="none" stroke="'+color+'" stroke-width="'+(k==='net'?3.5:2.7)+'" stroke-linecap="round" stroke-linejoin="round"/>').join('');
 const circles=points.map((p,i)=>'<g class="trend-point'+(i===homeTrendSelected?' selected':'')+'" data-trend-point="'+i+'" tabindex="0" role="button" aria-label="'+esc(p.full)+'؛ درآمد '+esc(fmt(p.income))+'؛ هزینه '+esc(fmt(p.expense))+'؛ برآیند '+esc(fmt(p.net))+'"><circle cx="'+x(i)+'" cy="'+y(p.income)+'" r="4" fill="#48d6a0" stroke="#101925" stroke-width="1.5"/><circle cx="'+x(i)+'" cy="'+y(p.expense)+'" r="4" fill="#ff7180" stroke="#101925" stroke-width="1.5"/><circle cx="'+x(i)+'" cy="'+y(p.net)+'" r="4" fill="#e2bd72" stroke="#101925" stroke-width="1.5"/><title>'+esc(p.full)+' | درآمد '+esc(fmt(p.income))+' | هزینه '+esc(fmt(p.expense))+' | خالص '+esc(fmt(p.net))+'</title></g>').join('');
 host.innerHTML='<svg viewBox="0 0 '+W+' '+H+'" xmlns="http://www.w3.org/2000/svg" role="group" aria-label="نمودار روند درآمد، هزینه و برآیند"><defs><linearGradient id="trendNetFill" x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stop-color="#e2bd72" stop-opacity=".2"/><stop offset="100%" stop-color="#e2bd72" stop-opacity="0"/></linearGradient></defs>'+grid+'<path class="trend-net-area" d="'+areaPath+'" fill="url(#trendNetFill)" stroke="none"/>'+lines+circles+labels+'</svg>';
 const show=i=>{if(i<0||i>=points.length)return;homeTrendSelected=i;const p=points[i];detail.innerHTML='<strong>'+esc(p.full)+'</strong> · <span class="income">درآمد '+fmt(p.income)+'</span> · <span class="expense">هزینه '+fmt(p.expense)+'</span> · <strong class="'+(p.net>=0?'income':'expense')+'">برآیند '+(p.net>=0?'+':'−')+fmt(Math.abs(p.net))+'</strong>';host.querySelectorAll('[data-trend-point]').forEach(el=>{el.classList.toggle('selected',Number(el.dataset.trendPoint)===i);const selected=Number(el.dataset.trendPoint)===i;el.setAttribute('aria-pressed',String(selected));el.setAttribute('tabindex',selected?'0':'-1')})};
 host.querySelectorAll('[data-trend-point]').forEach(el=>{const i=Number(el.dataset.trendPoint);el.addEventListener('click',()=>show(i));el.addEventListener('keydown',e=>{let next=i;if(e.key==='Enter'||e.key===' '){e.preventDefault();show(i);return}if(e.key==='ArrowLeft')next=Math.max(0,i-1);else if(e.key==='ArrowRight')next=Math.min(points.length-1,i+1);else if(e.key==='Home')next=0;else if(e.key==='End')next=points.length-1;else return;e.preventDefault();show(next);host.querySelector('[data-trend-point="'+next+'"]')?.focus()})});
 show(homeTrendSelected>=0&&homeTrendSelected<points.length?homeTrendSelected:points.length-1);
}
document.querySelectorAll('[data-home-trend-range]').forEach(b=>b.addEventListener('click',()=>{homeTrendRange=b.dataset.homeTrendRange;homeTrendSelected=-1;renderHomeTrend()}));
document.addEventListener('click',event=>{
 const target=event.target instanceof Element?event.target:null;
 const button=target?.closest('[data-detail-tx],[data-edit-tx],[data-remove-tx]');
 if(!button)return;
 event.preventDefault();
 if(button.hasAttribute('data-detail-tx'))showTransactionDetail(Number(button.dataset.detailTx));
 else if(button.hasAttribute('data-edit-tx'))window.editTx(Number(button.dataset.editTx));
 else if(button.hasAttribute('data-remove-tx'))window.removeTx(Number(button.dataset.removeTx));
},true);
function renderDashboardPeriodInsight(){
 const host=$('dashboardPeriodInsight');if(!host)return;
 const parts=todayJalali().slice(0,7).split('/').map(Number);
 const currentKey=parts[0]+'/'+String(parts[1]).padStart(2,'0');
 const previous=jalaliMonthShift(parts[0],parts[1],-1);
 const previousKey=previous.year+'/'+String(previous.month).padStart(2,'0');
 const totals={[currentKey]:{income:0,expense:0},[previousKey]:{income:0,expense:0}};let invalid=false;
 for(const tx of items){
  if(tx.debtId!==undefined&&tx.debtId!==null)continue;
  const key=transactionMonthKey(tx),bucket=totals[key];
  if(!bucket)continue;
  if(tx.type==='income')bucket.income=safeIntegerSum([bucket.income,moneyValue(tx.amount)]);
  else if(tx.type==='expense')bucket.expense=safeIntegerSum([bucket.expense,moneyValue(tx.amount)]);if(bucket.income===null||bucket.expense===null)invalid=true;
 }
 const current=totals[currentKey],prior=totals[previousKey],net=safeSignedIntegerSum([current.income,-current.expense]);if(invalid||net===null){host.innerHTML='<div class="empty">جمع دوره از محدوده امن محاسبات خارج شده است؛ اطلاعات تراکنش‌ها را بررسی کن.</div>';return}
 const compare=(value,base,inverse=false)=>{
  if(base===0)return value===0?'<span class="period-neutral">بدون تغییر</span>':'<span class="period-neutral">شروع ثبت</span>';
  const pct=Math.round((value-base)/Math.abs(base)*100);
  const favorable=inverse?-pct:pct;const cls=favorable>0?'period-up':favorable<0?'period-down':'period-neutral';
  const sign=pct>0?'+':'';
  return '<span class="'+cls+'">'+sign+fmt(pct)+'٪ نسبت به ماه قبل</span>';
 };
 const money=v=>fmt(Math.round(v))+' <small>تومان</small>';
 host.innerHTML='<div class="period-insight-head"><div><strong>عملکرد این ماه</strong><span>مقایسه با ماه قبل</span></div><span class="period-month">'+esc(currentKey.replace('/',' / '))+'</span></div>'+
  '<div class="period-insight-grid">'+
  '<div class="period-metric"><span class="period-metric-label">درآمد این ماه</span><strong class="income">'+money(current.income)+'</strong>'+compare(current.income,prior.income)+'</div>'+
  '<div class="period-metric"><span class="period-metric-label">هزینه این ماه</span><strong class="expense">'+money(current.expense)+'</strong>'+compare(current.expense,prior.expense,true)+'</div>'+
  '<div class="period-metric period-net"><span class="period-metric-label">برآیند این ماه</span><strong class="'+(net>=0?'income':'expense')+'">'+(net>0?'+':'')+money(net)+'</strong><span class="period-neutral">درآمد منهای هزینه</span></div>'+
  '</div>';
}
function render(){
 applyDashboardPreferences();
 renderDashboardPeriodInsight();
 const inc=sumTransactionAmounts(items,'income'),exp=sumTransactionAmounts(items,'expense'),cash=safeSignedIntegerSum(accounts.map(a=>accountBalance(a)));
 $('income').textContent=safeMoneyDisplay(inc);$('expense').textContent=safeMoneyDisplay(exp);$('balance').textContent=safeMoneyDisplay(cash);
 renderAssets();
 let q=$('search').value.trim().toLowerCase(),f=$('filter').value;
 const sortedItems=[...items].sort((a,b)=>b.date.localeCompare(a.date)||b.id-a.id);
 let rows=sortedItems.filter(x=>(f==='all'||x.type===f)&&(!q||(x.note+' '+x.category+' '+(x.account||'نقدی')).toLowerCase().includes(q)));
 $('count').textContent=fmt(rows.length)+' مورد';
 const txHtml=x=>`<div class="tx"><div><div class="tx-title">${esc(x.note||x.category)}</div><div class="tx-meta">${esc(x.category)} · ${esc(isoToJalali(x.date))}${x.splitGroupId?' · تراکنش چندبخشی':''}</div><span class="account-chip">${esc(x.account||'نقدی')}</span><div><button class="smallbtn tx-detail" aria-label="جزئیات تراکنش: ${esc(x.note||x.category)} · ${esc(isoToJalali(x.date))}" data-detail-tx="${esc(x.id)}">جزئیات</button><button class="smallbtn" ${x.splitGroupId?"disabled":""} aria-label="ویرایش تراکنش: ${esc(x.note||x.category)} · ${esc(isoToJalali(x.date))}" data-edit-tx="${esc(x.id)}">ویرایش</button><button class="smallbtn danger" aria-label="حذف${x.splitGroupId?' گروه':''} تراکنش: ${esc(x.note||x.category)} · ${esc(isoToJalali(x.date))}" data-remove-tx="${esc(x.id)}">حذف${x.splitGroupId?" گروه":""}</button></div></div><div class="tx-right"><div class="amount ${x.type==='income'?'income':'expense'}">${x.type==='income'?'+':'−'} ${fmt(x.amount)}</div><div class="tx-meta">${x.type==='income'?'درآمد':'هزینه'}</div></div></div>`;
 const empty='<div class="empty">موردی برای نمایش وجود ندارد.</div>';
 $('list').innerHTML=rows.length?rows.map(txHtml).join(''):empty;
 const registrationRows=sortedItems.slice(0,20);if($('registrationTxList'))$('registrationTxList').innerHTML=registrationRows.length?registrationRows.map(txHtml).join(''):empty;
 const recent=sortedItems.slice(0,5);
 $('recentList').innerHTML=recent.length?recent.map(txHtml).join(''):empty;

 renderAnalytics();renderHomeTrend();
}
function esc(s){return String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
function refreshLinkedDebt(d,sourceItems=items){const linked=sourceItems.filter(t=>Number(t.debtId)===Number(d.id)),sum=values=>{let total=0;for(const value of values){const n=Number(value);if(!Number.isSafeInteger(n)||n<0||!Number.isSafeInteger(total+n))return null;total+=n}return total};if(linked.length||d.basePaid!==undefined){const linkedTotal=sum(linked.map(t=>moneyValue(t.amount))),paid=linkedTotal===null?null:sum([Number(d.basePaid||0),linkedTotal]);if(paid===null)return false;d.paid=paid}return true}
window.editTx=async id=>{const x=items.find(t=>Number(t.id)===Number(id));if(!x)return;if(x.splitGroupId)return alert('ویرایش تراکنش چندبخشی برای حفظ یکپارچگی گروه، فعلاً پشتیبانی نمی‌شود.');if(x.loanId||x.debtId||x.checkId)return alert('این تراکنش به وام، تسویه بدهی یا چک متصل است؛ برای جلوگیری از ناهماهنگی، از اینجا ویرایش نمی‌شود.');
editingTransactionId=Number(x.id);$('type').value=x.type;$('amount').value=String(x.amount);$('amount').dispatchEvent(new Event('input',{bubbles:true}));$('category').value=x.category;$('account').value=x.account||accounts[0]||'نقدی';$('date').value=isoToJalali(x.date);$('note').value=x.note||'';$('splitToggle').checked=false;$('splitPanel').hidden=true;$('splitRows').innerHTML='';$('category').closest('.field').hidden=false;$('amount').readOnly=false;$('txForm').querySelector('button[type="submit"]').textContent='ذخیره تغییرات';const form=$('txForm');if(!form.querySelector('[data-cancel-tx-edit]')){const b=document.createElement('button');b.type='button';b.className='secondary';b.dataset.cancelTxEdit='1';b.textContent='انصراف از ویرایش';b.addEventListener('click',cancelTransactionEdit);form.lastElementChild.appendChild(b)}const h=$('addTransaction').querySelector('.heading h2');if(h)h.textContent='ویرایش تراکنش';showPage('addTransaction');$('amount').focus();};
window.removeTx=async id=>{
 const numericId=Number(id);
 if(!Number.isSafeInteger(numericId)||removingTransactionIds.has(numericId))return;
 removingTransactionIds.add(numericId);
 try{
  const x=items.find(t=>Number(t.id)===numericId);
  if(!x)return;
  if(x.splitGroupId){
   if(!await appConfirm('تمام بخش‌های این تراکنش چندبخشی حذف شوند؟'))return;
   items=items.filter(t=>t.splitGroupId!==x.splitGroupId);save();return;
  }
  if(x.loanId||x.checkId)return alert('این تراکنش به وام یا چک متصل است؛ برای حفظ سوابق، از اینجا حذف نمی‌شود.');
  if(!await appConfirm('این تراکنش حذف شود؟ مانده حساب و گزارش‌ها نیز اصلاح می‌شوند.'))return;
  const nextItems=items.filter(t=>Number(t.id)!==numericId);let nextDebts=debts;
  if(x.debtId){
   const d=debts.find(z=>Number(z.id)===Number(x.debtId));
   if(d){
    const nextDebt={...d};
    if(!refreshLinkedDebt(nextDebt,nextItems))return alert('جمع مبالغ تسویه از محدوده امن محاسبات خارج است؛ برای جلوگیری از تغییر ناقص اطلاعات، حذف انجام نشد.');
    nextDebts=debts.map(z=>Number(z.id)===Number(d.id)?nextDebt:z);
   }
  }
  const previousDebts=debts;
  if(nextDebts!==previousDebts)persistJsonBatch([[DEBTKEY,nextDebts]]);
  items=nextItems;debts=nextDebts;
  if(save()===false){
   debts=previousDebts;
   try{render();renderSmartTxSuggestions();queueSecondaryRefresh()}
   catch(error){console.error('Hesabyar rollback render failed',error);alert('اطلاعات قبلی بازگردانده شد، اما به‌روزرسانی صفحه با خطا روبه‌رو شد؛ صفحه را بازخوانی کن.')}
  }
 }finally{
  removingTransactionIds.delete(numericId);
 }
};
function addSplitRow(){const wrap=$('splitRows'),row=document.createElement('div');row.className='split-row';row.innerHTML='<select class="split-category" aria-label="دسته‌بندی بخش">'+categories.map(c=>'<option>'+esc(c)+'</option>').join('')+'</select><input class="split-amount" type="text" data-number-format autocomplete="off" min="1" step="1" inputmode="numeric" placeholder="مبلغ" aria-label="مبلغ بخش"><button type="button" class="smallbtn danger split-remove">×</button>';wrap.appendChild(row);row.querySelector('.split-amount').addEventListener('input',updateSplitSum);row.querySelector('.split-remove').onclick=()=>{row.remove();updateSplitSum()};updateSplitSum()}
function updateSplitSum(){const vals=[...document.querySelectorAll('.split-amount')].map(x=>x.value.trim()===''?0:Number(faDigits(x.value).replace(/,/g,''))),sum=safeIntegerSum(vals);$('splitSum').textContent=sum===null?'جمع مبالغ از محدوده امن خارج است.':'جمع بخش‌ها: '+fmt(sum)+' تومان';$('splitSum').classList.toggle('split-total-ok',sum!==null&&sum===Number($('amount').value)&&sum>0);if($('splitToggle').checked&&sum!==null)$('amount').value=sum||''}
$('splitToggle').addEventListener('change',()=>{const on=$('splitToggle').checked;$('splitPanel').hidden=!on;$('category').closest('.field').hidden=on;$('amount').readOnly=on;if(on){$('splitRows').innerHTML='';addSplitRow();addSplitRow()}else{$('splitRows').innerHTML='';$('amount').readOnly=false;$('amount').value='';updateSplitSum()}});
$('addSplitRow').addEventListener('click',addSplitRow);
$('amount').addEventListener('input',()=>{if($('splitToggle').checked)updateSplitSum()});
function renderSmartTxSuggestions(){
 const host=$('smartTxSuggestions');if(!host)return;
 const type=$('type').value,cutoff=new Date(todayIso()+'T12:00:00');cutoff.setDate(cutoff.getDate()-180);
 let source=items.filter(x=>x&&x.type===type&&Number.isSafeInteger(Number(x.amount))&&Number(x.amount)>0&&typeof x.date==='string'&&x.date.length===10&&new Date(x.date+'T12:00:00')>=cutoff);
 if(!source.length)source=items.filter(x=>x&&x.type===type&&Number.isSafeInteger(Number(x.amount))&&Number(x.amount)>0);
 const groups=new Map();source.forEach(x=>{const category=String(x.category||'سایر'),note=String(x.note||'').trim(),key=category+'|#|'+note;if(!groups.has(key))groups.set(key,{category,note,rows:[]});groups.get(key).rows.push(x)});
 const ranked=[...groups.values()].map(g=>({...g,total:safeIntegerSum(g.rows.map(x=>moneyValue(x.amount)))})).filter(g=>g.total!==null).sort((a,b)=>b.rows.length-a.rows.length||b.total-a.total).slice(0,3);
 const label=type==='expense'?'هزینه‌های پرتکرار تو':'درآمدهای پرتکرار تو';
 if(!ranked.length){host.innerHTML='<div class="smart-tx-head"><strong>پیشنهاد هوشمند ثبت</strong><span>با ثبت چند تراکنش، پیشنهادهای شخصی‌سازی‌شده نمایش داده می‌شود.</span></div>';return}
 host.innerHTML='<div class="smart-tx-head"><strong>پیشنهاد هوشمند ثبت</strong><span>'+label+' · بر اساس سوابق خودت</span></div><div class="smart-tx-list">'+ranked.map((g,i)=>{const a=g.rows.map(x=>Number(x.amount)).sort((x,y)=>x-y),m=Math.floor(a.length/2),v=a.length%2?a[m]:Math.round((a[m-1]+a[m])/2);return '<button type="button" class="smart-tx-item" data-smart-tx="'+i+'"><span class="smart-tx-copy"><strong>'+esc(g.note||g.category)+'</strong><small>'+esc(g.category)+' · '+fmt(g.rows.length)+' بار تکرار</small></span><span class="smart-tx-amount"><strong>'+fmt(v)+'</strong><small>مبلغ معمول</small></span></button>'}).join('')+'</div><div class="smart-tx-foot">با انتخاب پیشنهاد، فیلدها پر می‌شوند؛ ثبت نهایی همچنان با خودت است.</div>';
 host.querySelectorAll('[data-smart-tx]').forEach(btn=>btn.addEventListener('click',()=>{const g=ranked[Number(btn.dataset.smartTx)];if(!g)return;const a=g.rows.map(x=>Number(x.amount)).sort((x,y)=>x-y),m=Math.floor(a.length/2),v=a.length%2?a[m]:Math.round((a[m-1]+a[m])/2);$('category').value=g.category;$('amount').value=String(v);const last=[...g.rows].sort((x,y)=>y.date.localeCompare(x.date))[0];if(last.account&&[...$('account').options].some(o=>o.value===last.account))$('account').value=last.account;$('note').value=g.note;$('splitToggle').checked=false;$('splitPanel').hidden=true;$('category').closest('.field').hidden=false;$('amount').readOnly=false;$('amount').dispatchEvent(new Event('input',{bubbles:true}))}));
}
$('type').addEventListener('change',renderSmartTxSuggestions);
renderSmartTxSuggestions();
$('txForm').addEventListener('submit',async e=>{e.preventDefault();const iso=jalaliToIso($('date').value);if(!iso)return alert('تاریخ شمسی معتبر وارد کن؛ نمونه: ۱۴۰۵/۰۹/۲۱');const type=$('type').value,account=$('account').value||'نقدی',note=$('note').value.trim();
if(editingTransactionId!==null){const x=items.find(t=>Number(t.id)===Number(editingTransactionId));if(!x){cancelTransactionEdit();return alert('تراکنش موردنظر پیدا نشد.')}if($('splitToggle').checked)return alert('برای ویرایش، ثبت چندبخشی را خاموش کن.');const amount=Number(faDigits($('amount').value).replace(/,/g,'')),category=$('category').value;if(!Number.isSafeInteger(amount)||amount<=0)return alert('مبلغ معتبر وارد کنید.');if(!category)return alert('دسته‌بندی را انتخاب کن.');if(items.some(t=>Number(t.id)!==Number(x.id)&&t.type===type&&t.amount===amount&&t.category===category&&(t.account||'نقدی')===account&&t.date===iso&&(t.note||'')===note)&&!await appConfirm('تراکنشی مشابه از قبل وجود دارد. با این حال ویرایش شود؟'))return;
const updated={...x,type,amount,category,account,date:iso,note};items=items.map(t=>t===x?updated:t);if(!save())return;editingTransactionId=null;resetTransactionForm();showPage('transactionsSection');return}
let records=[];
if($('splitToggle').checked){const rows=[...document.querySelectorAll('.split-row')].map(row=>({category:row.querySelector('.split-category').value,amount:Number(faDigits(row.querySelector('.split-amount').value).replace(/,/g,''))}));if(rows.length<2||rows.some(x=>!categories.includes(x.category)||!Number.isSafeInteger(x.amount)||x.amount<=0))return alert('حداقل دو بخش با مبلغ معتبر وارد کن.');const sum=safeIntegerSum(rows.map(x=>x.amount));if(sum===null||sum<=0)return alert('جمع مبالغ معتبر نیست.');const group=0;records=rows.map((x,i)=>({id:0,type,amount:x.amount,category:x.category,account,date:iso,note,splitGroupId:group,splitIndex:i+1,splitCount:rows.length}))}
else{const amount=Number(faDigits($('amount').value).replace(/,/g,'')),category=$('category').value;if(!Number.isSafeInteger(amount)||amount<=0)return alert('مبلغ معتبر وارد کنید.');records=[{id:0,type,amount,category,account,date:iso,note}]}
if(records.some(r=>items.some(x=>x.type===r.type&&x.amount===r.amount&&x.category===r.category&&(x.account||'نقدی')===r.account&&x.date===r.date&&(x.note||'')===r.note))&&!await appConfirm('تراکنشی مشابه از قبل وجود دارد. با این حال ثبت شود؟'))return;
if(records.length>1&&records.every(r=>r.splitGroupId!==undefined)){const group=nextRecordId(items,records.length);records.forEach((r,index)=>{r.id=group+index;r.splitGroupId=group})}else records[0].id=nextRecordId(items);
items.push(...records);if(!save())return;resetTransactionForm()});
function resetTransactionForm(){editingTransactionId=null;$('txForm').reset();$('date').value=todayJalali();$('splitToggle').checked=false;$('splitPanel').hidden=true;$('splitRows').innerHTML='';$('category').closest('.field').hidden=false;$('amount').readOnly=false;$('amount').value='';$('note').value='';$('txForm').querySelector('button[type="submit"]').textContent='＋ ثبت تراکنش';$('txForm').querySelector('[data-cancel-tx-edit]')?.remove();const h=$('addTransaction').querySelector('.heading h2');if(h)h.textContent='ثبت تراکنش جدید';renderSmartTxSuggestions()}
function cancelTransactionEdit(){resetTransactionForm();showPage('transactionsSection')}
let searchRenderFrame=0;
$('search').addEventListener('input',()=>{
 if(searchRenderFrame)return;
 const run=()=>{searchRenderFrame=0;render()};
 if(typeof requestAnimationFrame==='function')searchRenderFrame=requestAnimationFrame(run);
 else setTimeout(run,0);
});
$('filter').addEventListener('change',render);
async function download(name,content,type){if(/\.csv$/i.test(name)&&!await appConfirm('این فایل CSV بدون رمزگذاری ذخیره می‌شود و ممکن است شامل اطلاعات مالی باشد. فقط در محل امن نگهش دار. ادامه می‌دهی؟'))return;let blob=new Blob([content],{type}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}
$('backup').onclick=null;
$('csv').onclick=()=>{const lines=[['بخش','نوع / عنوان','مبلغ یا اصل (تومان)','مانده (تومان)','تاریخ','حساب','وضعیت','شرح']];
items.forEach(x=>lines.push(['تراکنش',x.type==='income'?'درآمد':'هزینه',x.amount,'',x.date,x.account||'نقدی','ثبت‌شده',(x.category||'')+' · '+(x.note||'')]));
transfers.forEach(x=>lines.push(['انتقال وجه','انتقال بین حساب‌ها',x.amount,'',x.date,x.from+' ← '+x.to,'ثبت‌شده',x.note||'']));
debts.forEach(x=>lines.push(['بدهکار/بستانکار',x.type==='payable'?'من بدهکارم':'من بستانکارم',x.amount,Math.max(0,x.amount-x.paid),x.due||'',x.account||'',x.amount<=x.paid?'تسویه کامل':'باز',x.person+' · '+(x.note||'')]));
loans.forEach(l=>{lines.push(['وام',l.direction==='borrowed'?'وام دریافتی':'وام پرداختی',l.principal,l.startDate<=todayIso()?loanOutstanding(l):0,l.startDate,l.account,l.settlement?'تسویه‌شده':l.startDate>todayIso()?'شروع نشده':'در جریان',l.title]);(l.payments||[]).forEach(p=>lines.push(['قسط وام','قسط '+p.number,(Number(p.principal)||0)+(Number(p.interest)||0),'',p.date,l.account,'پرداخت‌شده',l.title]));(l.prepayments||[]).forEach(p=>lines.push(['پرداخت اضافه اصل وام','پرداخت اضافه',p.amount,'',p.date,l.account,'ثبت‌شده',l.title]))});
assets.forEach(x=>lines.push(['دارایی','دارایی غیرنقدی',x.value,'','','','ثبت‌شده',x.title+' · '+(x.note||'')]));
liabilities.forEach(x=>lines.push(['بدهی بلندمدت','بدهی',x.value,x.value,'','','ثبت‌شده',x.title]));
checks.forEach(x=>lines.push(['چک',x.direction==='received'?'دریافتی':'پرداختی',x.amount,'',x.date,x.account,x.status==='pending'?'در انتظار':x.status==='cleared'?'وصول/پرداخت‌شده':'برگشتی',x.number+' · '+x.person]));
budgets.forEach(x=>lines.push(['بودجه','بودجه دسته',x.amount,'',x.month,'','تعریف‌شده',x.category]));
reminders.forEach(x=>lines.push(['یادآوری','یادآوری',x.amount||'','',x.date,'',x.repeat==='monthly'?'ماهانه':'یک‌بار',x.title]));
goals.forEach(x=>lines.push(['هدف پس‌انداز',x.title,x.target,x.saved,'','','فعال',x.date||'']));
recurring.forEach(x=>lines.push(['تراکنش دوره‌ای',x.type==='income'?'درآمد':'هزینه',x.amount,'',x.nextDate,x.account,x.active?'فعال':'متوقف',x.title]));
window.HesabyarCsvExport.exportRows(lines,'hesabyar-full-export').catch(e=>alert(e.message||'خروجی پشتیبان CSV انجام نشد.'))};
$('csvImportFile').accept='.csv,.ofx,.qfx,.enc';$('csvImportBtn').onclick=()=>$('csvImportFile').click();
function importDateToIso(raw){
 const s=faDigits(String(raw||'').trim()).replace(/[.]/g,'/');if(!s)return null;
 if(/^\d{4}-\d{2}-\d{2}$/.test(s)){const d=new Date(s+'T12:00:00');return !Number.isNaN(d.getTime())&&d.toISOString().slice(0,10)===s?s:null}
 const p=s.split(/[\/-]/).map(Number);if(p.length!==3||!p.every(Number.isFinite))return null;
 if(p[0]>=1300&&p[0]<=1500)return jalaliToIso(p.join('/'));
 let y,m,d;if(p[0]>=1900){[y,m,d]=p}else if(p[2]>=1900){[d,m,y]=p}else return null;
 const iso=String(y).padStart(4,'0')+'-'+String(m).padStart(2,'0')+'-'+String(d).padStart(2,'0'),dt=new Date(iso+'T12:00:00');
 return dt.getFullYear()===y&&dt.getMonth()+1===m&&dt.getDate()===d?iso:null;
}
function parseDelimited(text){
 const first=(text.split(/\r?\n/).find(x=>x.trim())||''),counts=[',',';','\t'].map(ch=>({ch,n:(first.match(new RegExp(ch==='\t'?'\\t':ch===';'?';':',','g'))||[]).length})).sort((a,b)=>b.n-a.n),sep=counts[0].ch;
 const rows=[];let row=[],cell='',quoted=false;
 for(let i=0;i<text.length;i++){const ch=text[i];if(quoted){if(ch==='"'&&text[i+1]==='"'){cell+='"';i++}else if(ch==='"')quoted=false;else cell+=ch}else if(ch==='"')quoted=true;else if(ch===sep){row.push(cell);cell=''}else if(ch==='\n'){row.push(cell);rows.push(row);row=[];cell=''}else if(ch!=='\r')cell+=ch}
 if(quoted)throw Error('ساختار نقل‌قول در CSV ناقص است.');if(cell.length||row.length){row.push(cell);rows.push(row)}
 return rows.filter(r=>r.some(x=>String(x).trim()));
}
function parseOfx(text){
 const currency=((text.match(/<CURDEF>([^<\r\n]+)/i)||[])[1]||'').trim().toUpperCase();
 if(currency&&!['IRR','IRT','TOMAN'].includes(currency))throw Error('واحد ارز فایل بانکی ('+currency+') پشتیبانی نمی‌شود؛ حساب‌یار فقط مبالغ تومانی را ثبت می‌کند.');
 const divisor=currency==='IRR'?10:1;
 const blocks=[...text.matchAll(new RegExp('<STMTTRN>([\\s\\S]*?)(?=<STMTTRN>|</BANKTRANLIST>|</STMTRS>|$)','gi'))],out=[];
 const val=(b,k)=>{const m=b.match(new RegExp('<'+k+'>([^<\\r\\n]+)','i'));return m?m[1].trim():''};
 blocks.forEach(m=>{const b=m[1],raw=val(b,'TRNAMT'),n=Number(raw.replace(/,/g,'')),date=val(b,'DTPOSTED').slice(0,8),iso=date.length===8?date.slice(0,4)+'-'+date.slice(4,6)+'-'+date.slice(6,8):'',name=val(b,'NAME'),memo=val(b,'MEMO'),type=raw.startsWith('-')?'expense':'income',amount=Math.round(Math.abs(n)/divisor);if(Number.isFinite(n)&&n!==0&&Number.isSafeInteger(amount)&&amount>0&&importDateToIso(iso))out.push({type,amount,date:importDateToIso(iso),category:'واردات بانکی',account:accounts[0]||'نقدی',note:[name,memo].filter(Boolean).join(' · ')});});
 return out;
}
$('csvImportFile').onchange=async e=>{
 const file=e.target.files[0];if(!file)return;
 try{
  const encrypted=/\.enc$/i.test(file.name);if(file.size>(encrypted?70:15)*1024*1024)throw Error('حجم فایل بیش از حد مجاز است.');
  let raw=await file.text();if(encrypted){const password=prompt('گذرواژه فایل خروجی رمزگذاری‌شده را وارد کن:');if(password===null)return;raw=await window.HesabyarCsvCrypto.decryptText(raw,password)}raw=raw.replace(/^\uFEFF/,'');let imported=[];
  if(/\.ofx$|\.qfx$/i.test(file.name)||/<OFX>/i.test(raw)){
   imported=parseOfx(raw);
  }else{
   const rows=parseDelimited(raw);if(rows.length<2)throw Error('فایل ردیف داده ندارد.');
   const norm=x=>String(x||'').trim().toLocaleLowerCase('fa').replace(/[\s_\-()（）]/g,'');
   const headers=rows.shift().map(norm),find=names=>headers.findIndex(h=>names.some(n=>h===norm(n)||h.includes(norm(n))));
   const section=find(['بخش','section']),typeCol=find(['نوع / عنوان','نوع','type','transaction type','دبیت/کردیت']),amountCol=find(['مبلغ یا اصل (تومان)','مبلغ','amount','value','transaction amount']),dateCol=find(['تاریخ','date','posted date']),accountCol=find(['حساب','account','account name']),categoryCol=find(['دسته‌بندی','دسته','category']),noteCol=find(['شرح','توضیحات','یادداشت','description','memo','payee','نام طرف حساب']);
   if(amountCol<0||dateCol<0)throw Error('ستون مبلغ و تاریخ شناسایی نشد. عنوان ستون‌ها باید شامل Amount/مبلغ و Date/تاریخ باشد.');
   rows.forEach(r=>{
    if(section>=0&&String(r[section]||'').trim()!=='تراکنش')return;
    const amountText=String(r[amountCol]||'');
    const cellHasUnit=/(تومان|ریال|TOMAN|IRR)/i.test(amountText);
    const rialUnit=cellHasUnit?/(ریال|IRR)/i.test(amountText):/(ریال|IRR)/i.test(headers[amountCol]);
    if(/(USD|EUR|GBP|AED|TRY|CNY)/i.test(headers[amountCol])||/(USD|EUR|GBP|AED|TRY|CNY)/i.test(amountText))throw Error('واحد ارز خارجی پشتیبانی نمی‌شود؛ مبلغ را به تومان تبدیل کن.');
    const rawAmount=faDigits(amountText.replace(/[٬،]/g,'').replace(/(تومان|ریال|IRR|TOMAN)/gi,'').trim()).replace(/,/g,'');
    const amountNum=Number(rawAmount),normalizedAmount=Math.round(Math.abs(amountNum)/(rialUnit?10:1));if(!Number.isFinite(amountNum)||amountNum===0||!Number.isSafeInteger(normalizedAmount)||normalizedAmount<=0)return;
    const typeRaw=typeCol>=0?String(r[typeCol]||'').trim().toLocaleLowerCase('fa'):'';
    let type=/هزینه|پرداخت|برداشت|debit|expense|withdrawal|payment|خرید/.test(typeRaw)?'expense':/درآمد|دریافت|واریز|credit|income|deposit|refund/.test(typeRaw)?'income':amountNum<0?'expense':'income';
    const date=importDateToIso(r[dateCol]);if(!date)return;
    let note=noteCol>=0?String(r[noteCol]||'').trim():'';
    let category=categoryCol>=0?String(r[categoryCol]||'').trim():'';
    if(section>=0&&!category&&note){const parts=note.split(' · ');category=(parts.shift()||'').trim();note=parts.join(' · ').trim()}
    const account=accountCol>=0?String(r[accountCol]||'').trim():(accounts[0]||'نقدی');
    imported.push({type,amount:normalizedAmount,date,account:account||accounts[0]||'نقدی',category:category||'واردات بانکی',note});
   });
  }
  if(!imported.length)throw Error('هیچ تراکنش معتبری پیدا نشد. ستون تاریخ و مبلغ و قالب فایل را بررسی کن.');
  const signature=x=>[x.type,x.amount,x.date,x.account||'نقدی',x.category||'سایر',x.note||''].join('|');
  const seen=new Set(items.map(signature)),fresh=[];let duplicate=0;
  imported.forEach(x=>{const k=signature(x);if(seen.has(k))duplicate++;else{seen.add(k);fresh.push(x)}});
  if(!fresh.length)return alert('تمام '+fmt(imported.length)+' ردیف واردشده تکراری هستند؛ داده‌ای اضافه نشد.');
  if(!await appConfirm('پیش‌نمایش ورود اطلاعات\\nتراکنش شناسایی‌شده: '+fmt(imported.length)+'\\nتراکنش جدید: '+fmt(fresh.length)+'\\nتکراری: '+fmt(duplicate)+'\\n\\nاطلاعات جدید به حساب‌یار اضافه شوند؟'))return;
  const ids=new Set(items.map(x=>Number(x.id)));let id=Date.now();const nextItems=[...items],nextCategories=[...categories],nextAccounts=[...accounts];
  fresh.forEach(x=>{while(ids.has(id))id++;x.id=id++;ids.add(x.id);nextItems.push(x);if(!nextCategories.includes(x.category))nextCategories.push(x.category);if(!nextAccounts.includes(x.account))nextAccounts.push(x.account)});
  try{persistJsonBatch([[KEY,nextItems],[CATKEY,nextCategories],[ACCKEY,nextAccounts]])}catch(storageError){throw Error('ذخیره گروهی تراکنش‌ها، دسته‌بندی‌ها و حساب‌ها ناموفق بود؛ هیچ بخشی از اطلاعات تغییر نکرد.')}
  items=nextItems;categories=nextCategories;accounts=nextAccounts;if(!save())return;renderCategories();renderAccounts();alert(fmt(fresh.length)+' تراکنش اضافه شد. '+(duplicate?fmt(duplicate)+' مورد تکراری نادیده گرفته شد.':''));
 }catch(err){alert('ورود فایل انجام نشد: '+err.message)}finally{e.target.value=''}
};
function financialRecordIntegrityIssues(loanRows,journalRows){
 const issues=[],nestedIds=new Set(),sourceKeys=new Set(),journalIds=new Set();
 (Array.isArray(loanRows)?loanRows:[]).forEach((loan,index)=>{
  if(!loan||typeof loan!=='object')return;
  const title=loan.title||('وام '+(index+1));
  for(const [kind,rows] of [['قسط',loan.payments],['پیش‌پرداخت',loan.prepayments]]){
   (Array.isArray(rows)?rows:[]).forEach((row,rowIndex)=>{
    if(!row||typeof row!=='object')return;
    if(row.id!==undefined&&row.id!==null){const id=String(row.id);if(nestedIds.has(id))issues.push('شناسه تکراری در پرداخت‌های داخلی وام: '+id);nestedIds.add(id)}
   });
  }
 });
 (Array.isArray(journalRows)?journalRows:[]).forEach((voucher,index)=>{
  if(!voucher||voucher.id===undefined||voucher.id===null||String(voucher.id).trim()===''||!Number.isSafeInteger(Number(voucher.id)))issues.push('شناسه سند حسابداری نامعتبر در ردیف '+(index+1));
  else{const id=String(Number(voucher.id));if(!voucher.sourceKey&&Number(voucher.id)<=0)issues.push('شناسه سند دستی باید مثبت باشد: '+id);if(journalIds.has(id))issues.push('شناسه سند حسابداری تکراری: '+id);journalIds.add(id)}
  if(!voucher||voucher.sourceKey===undefined||voucher.sourceKey===null||voucher.sourceKey==='')return;
  const key=String(voucher.sourceKey);
  if(sourceKeys.has(key))issues.push('سند خودکار تکراری برای مرجع مالی: '+key);
  sourceKeys.add(key);
 });
 return issues;
}
function runDataAudit(){
 const issues=[],warn=[],counts={transactions:items.length,transfers:transfers.length,debts:debts.length,loans:loans.length,assets:assets.length,liabilities:liabilities.length,checks:checks.length,goals:goals.length,recurring:recurring.length,budgets:budgets.length,reminders:reminders.length,chartAccounts:chartAccounts.length,journals:journalEntries.length};
 const validDate=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&!Number.isNaN(Date.parse(v+'T12:00:00'))&&new Date(v+'T12:00:00').toISOString().slice(0,10)===v;
 const money=(v,min=0)=>v!==null&&v!==''&&Number.isSafeInteger(Number(v))&&Number(v)>=min;
 const idCheck=(list,label)=>{const seen=new Set();list.forEach((x,i)=>{if(!x||typeof x!=='object'){issues.push(label+' نامعتبر در ردیف '+(i+1));return}if(x.id===undefined||x.id===null||String(x.id).trim()===''||!Number.isSafeInteger(Number(x.id))){issues.push('شناسه مفقود یا نامعتبر '+label+' در ردیف '+(i+1));return}const id=String(Number(x.id));if(seen.has(id))issues.push('شناسه تکراری '+label+': '+id);seen.add(id)})};
 const accountSet=new Set(accounts),categorySet=new Set(categories);
 if(!accounts.length)issues.push('هیچ حسابی تعریف نشده است.');
 if(accounts.some(a=>typeof a!=='string'||!a.trim())||accountSet.size!==accounts.length)issues.push('نام حساب خالی یا تکراری وجود دارد.');
 if(categories.some(c=>typeof c!=='string'||!c.trim())||categorySet.size!==categories.length)issues.push('دسته‌بندی خالی یا تکراری وجود دارد.');
 Object.entries(openingBalances).forEach(([a,v])=>{if(!accountSet.has(a))issues.push('موجودی اولیه برای حساب حذف‌شده: '+a);if(!Number.isSafeInteger(Number(v)))issues.push('موجودی اولیه نامعتبر: '+a)});
 Object.entries(openingDates).forEach(([a,d])=>{if(!accountSet.has(a))issues.push('تاریخ موجودی اولیه برای حساب حذف‌شده: '+a);if(!validDate(d))issues.push('تاریخ موجودی اولیه نامعتبر: '+a)});
 const collections=[[items,'تراکنش'],[transfers,'انتقال'],[debts,'بدهی/طلب'],[loans,'وام'],[assets,'دارایی'],[liabilities,'بدهی بلندمدت'],[checks,'چک'],[goals,'هدف'],[recurring,'تراکنش دوره‌ای'],[reminders,'یادآوری']];
 collections.forEach(([a,n])=>idCheck(a,n));
 const signatures=new Set();
 items.forEach((x,i)=>{if(!x||!['income','expense'].includes(x.type)||!money(x.amount,1)||!validDate(x.date))issues.push('تراکنش نامعتبر در ردیف '+(i+1));if(x&&x.account&&!accountSet.has(x.account))issues.push('حساب تعریف‌نشده در تراکنش: '+x.account);if(x&&x.category&&!categorySet.has(x.category))warn.push('دسته‌بندی حذف‌شده در تراکنش: '+x.category);if(x){const k=[x.type,x.amount,x.date,x.account||'نقدی',x.category||'',x.note||''].join('|');if(signatures.has(k))warn.push('تراکنش مشابه: '+(x.note||x.category||x.id));signatures.add(k)}});
 const debtIds=new Set(debts.map(x=>String(x&&x.id))),loanIds=new Set(loans.map(x=>String(x&&x.id))),checkIds=new Set(checks.map(x=>String(x&&x.id)));
 items.forEach((x,i)=>{if(!x)return;const row=i+1;if(x.debtId!==undefined&&x.debtId!==null&&!debtIds.has(String(x.debtId)))issues.push('تراکنش به طلب/بدهی ناموجود متصل است؛ ردیف '+row);if(x.loanId!==undefined&&x.loanId!==null&&!loanIds.has(String(x.loanId)))issues.push('تراکنش به وام ناموجود متصل است؛ ردیف '+row);if(x.checkId!==undefined&&x.checkId!==null&&!checkIds.has(String(x.checkId)))issues.push('تراکنش به چک ناموجود متصل است؛ ردیف '+row);if(x.reversalOfCheckId!==undefined&&x.reversalOfCheckId!==null&&!checkIds.has(String(x.reversalOfCheckId)))issues.push('اصلاح برگشت به چک ناموجود متصل است؛ ردیف '+row)});
 transfers.forEach((x,i)=>{if(!x||!accountSet.has(x.from)||!accountSet.has(x.to)||x.from===x.to||!money(x.amount,1)||!validDate(x.date))issues.push('انتقال نامعتبر در ردیف '+(i+1))});
 debts.forEach((x,i)=>{if(!x||!['receivable','payable'].includes(x.type)||!money(x.amount,1)||!money(x.paid??0)||Number(x.paid||0)>Number(x.amount)||!accountSet.has(x.account)||x.due&&!validDate(x.due)||x.createdAt&&!validDate(x.createdAt)||x.basePaid!==undefined&&(!money(x.basePaid)||Number(x.basePaid)>Number(x.amount)))issues.push('طلب/بدهی نامعتبر در ردیف '+(i+1));if(x){const linked=items.filter(t=>Number(t.debtId)===Number(x.id));if(linked.some(t=>!money(t.amount,1)||!accountSet.has(t.account||'نقدی')||(x.type==='payable'&&t.type!=='expense'||x.type==='receivable'&&t.type!=='income')))issues.push('تراکنش متصل به طلب/بدهی ناسازگار است: '+(x.person||i+1));if(linked.length||x.basePaid!==undefined){const linkedTotal=safeIntegerSum(linked.map(t=>moneyValue(t.amount))),expected=linkedTotal===null?null:safeIntegerSum([Number(x.basePaid||0),linkedTotal]);if(expected===null)issues.push('جمع تسویه‌های متصل از محدوده امن محاسبات خارج شده است: '+(x.person||i+1));else if(expected!==Number(x.paid||0))issues.push('مانده تسویه با تراکنش‌های متصل همخوانی ندارد: '+(x.person||i+1))}}});
 loans.forEach((x,i)=>{if(!x||!['borrowed','lent'].includes(x.direction)||!money(x.principal,1)||!Number.isFinite(Number(x.annualRate))||Number(x.annualRate)<0||Number(x.annualRate)>100||!Number.isInteger(Number(x.months))||Number(x.months)<1||Number(x.months)>600||!validDate(x.startDate)||!accountSet.has(x.account)||x.fee!==undefined&&!money(x.fee))issues.push('اطلاعات پایه وام نامعتبر در ردیف '+(i+1));(Array.isArray(x&&x.payments)?x.payments:[]).forEach((p,j)=>{if(!p||!Number.isInteger(Number(p.number))||Number(p.number)<1||!validDate(p.date)||p.date<x.startDate||!money(p.principal)||!money(p.interest)||!money(p.amount)||Number(p.principal)+Number(p.interest)!==Number(p.amount)||Number(p.number)>Number(x&&x.months))issues.push('پرداخت قسط نامعتبر در وام '+(x&&x.title||i+1)+'، ردیف '+(j+1))});(Array.isArray(x&&x.prepayments)?x.prepayments:[]).forEach((p,j)=>{if(!p||!validDate(p.date)||p.date<x.startDate||!money(p.amount,1)||!Number.isInteger(Number(p.afterNumber))||Number(p.afterNumber)<0||Number(p.afterNumber)>=Number(x&&x.months))issues.push('پرداخت اضافه وام نامعتبر در ردیف '+(j+1))});if(x&&x.settlement&&(!validDate(x.settlement.date)||x.settlement.date<x.startDate||!money(x.settlement.principal,1)))issues.push('اطلاعات تسویه وام نامعتبر: '+(x.title||i+1));if(x&&x.settlement&&validDate(x.settlement.date)&&money(x.principal,1)&&money(x.settlement.principal,1)){const paidBefore=safeIntegerSum((Array.isArray(x.payments)?x.payments:[]).filter(p=>p&&validDate(p.date)&&p.date<=x.settlement.date).map(p=>Number(p.principal||0))),prepaidBefore=safeIntegerSum((Array.isArray(x.prepayments)?x.prepayments:[]).filter(p=>p&&validDate(p.date)&&p.date<=x.settlement.date).map(p=>Number(p.amount||0))),expectedSettlement=paidBefore===null||prepaidBefore===null?null:safeSignedIntegerSum([Number(x.principal),-paidBefore,-prepaidBefore]);if(expectedSettlement===null||expectedSettlement!==Number(x.settlement.principal))issues.push('مبلغ تسویه با مانده اصل وام در تاریخ تسویه همخوانی ندارد: '+(x.title||i+1));if((Array.isArray(x.payments)?x.payments:[]).some(p=>p&&validDate(p.date)&&p.date>x.settlement.date)||(Array.isArray(x.prepayments)?x.prepayments:[]).some(p=>p&&validDate(p.date)&&p.date>x.settlement.date))issues.push('برای وام تسویه‌شده، پرداختی پس از تاریخ تسویه ثبت شده است: '+(x.title||i+1))}if(x&&money(x.principal,1)){const paidPrincipal=safeIntegerSum((Array.isArray(x.payments)?x.payments:[]).map(p=>Number(p&&p.principal||0))),prepaid=safeIntegerSum((Array.isArray(x.prepayments)?x.prepayments:[]).map(p=>Number(p&&p.amount||0))),settled=x.settlement?Number(x.settlement.principal||0):0,paidTotal=paidPrincipal===null||prepaid===null?null:safeIntegerSum([paidPrincipal,prepaid,settled]);if(paidTotal===null)issues.push('جمع بازپرداخت اصل وام از محدوده امن محاسبات خارج شده است: '+(x.title||i+1));else if(paidTotal>Number(x.principal))issues.push('مجموع بازپرداخت اصل از اصل وام بیشتر است: '+(x.title||i+1));if(x&&validDate(x.startDate)&&x.startDate<=todayIso()&&!x.settlement){const outstanding=loanOutstanding(x),schedule=loanSchedule(x);if(outstanding===null||outstanding>0&&!schedule.length)issues.push('برنامه اقساط با پرداخت‌ها یا پیش‌پرداخت‌های ثبت‌شده سازگار نیست: '+(x.title||i+1))}}});
 [assets,liabilities].forEach((list,idx)=>{const label=idx?'بدهی بلندمدت':'دارایی';list.forEach((x,i)=>{if(!x||typeof x.title!=='string'||!x.title.trim()||!money(x.value,1)||x.createdAt&&!validDate(x.createdAt))issues.push(label+' نامعتبر در ردیف '+(i+1));(Array.isArray(x&&x.history)?x.history:[]).forEach((h,j)=>{if(!h||!validDate(h.date)||!money(h.value,1))issues.push('تاریخچه '+label+' نامعتبر در ردیف '+(j+1))})})});
 checks.forEach((x,i)=>{if(!x||!['received','issued'].includes(x.direction)||!['pending','cleared','bounced'].includes(x.status)||!x.number||!x.person||!money(x.amount,1)||!validDate(x.date)||!accountSet.has(x.account)||x.status==='cleared'&&!validDate(x.clearedAt)||x.status==='bounced'&&!validDate(x.bouncedAt))issues.push('چک نامعتبر در ردیف '+(i+1));if(x&&x.clearedAt&&!validDate(x.clearedAt)||x&&x.bouncedAt&&!validDate(x.bouncedAt))issues.push('تاریخ وضعیت چک نامعتبر در ردیف '+(i+1));if(x){const linked=items.filter(t=>Number(t.checkId)===Number(x.id)&&t.reversalOfCheckId==null),reversals=items.filter(t=>Number(t.reversalOfCheckId)===Number(x.id)),expectedType=x.direction==='received'?'income':'expense';if(x.status==='pending'&&(linked.length||reversals.length)||x.status==='cleared'&&(linked.length!==1||reversals.length)||x.status==='bounced'&&(x.clearedAt?(linked.length!==1||reversals.length!==1):(linked.length||reversals.length)))issues.push('وضعیت چک با تراکنش‌های متصل همخوانی ندارد: '+x.number);if(linked.some(t=>t.type!==expectedType||Number(t.amount)!==Number(x.amount)||t.account!==x.account))issues.push('تراکنش وصول/پرداخت با مشخصات چک همخوانی ندارد: '+x.number);if(reversals.some(t=>t.type===(expectedType)||Number(t.amount)!==Number(x.amount)||t.account!==x.account))issues.push('تراکنش اصلاح برگشت چک نامعتبر است: '+x.number)}});
 goals.forEach((x,i)=>{if(!x||!x.title||!money(x.target,1)||!money(x.saved)||Number(x.saved)>Number(x.target)||x.date&&!validDate(x.date))issues.push('هدف پس‌انداز نامعتبر در ردیف '+(i+1))});
 recurring.forEach((x,i)=>{if(!x||!x.title||!['income','expense'].includes(x.type)||!money(x.amount,1)||!categorySet.has(x.category)||!accountSet.has(x.account)||!validDate(x.startDate)||!validDate(x.nextDate)||!['weekly','monthly','yearly'].includes(x.frequency)||typeof x.active!=='boolean')issues.push('تراکنش دوره‌ای نامعتبر در ردیف '+(i+1))});
 const budgetKeys=new Set();budgets.forEach((x,i)=>{const key=x&&x.month+'|'+x.category;if(!x||!categorySet.has(x.category)||!money(x.amount,1)||!/^[0-9]{4}-(0[1-9]|1[0-2])$/.test(String(x.month||'')))issues.push('بودجه نامعتبر در ردیف '+(i+1));if(x&&budgetKeys.has(key))issues.push('بودجه تکراری برای دسته و ماه: '+key);if(x)budgetKeys.add(key)});
 reminders.forEach((x,i)=>{if(!x||!x.title||!validDate(x.date)||!/^([01]\d|2[0-3]):[0-5]\d$/.test(String(x.time||''))||!['none','monthly'].includes(x.repeat))issues.push('یادآوری نامعتبر در ردیف '+(i+1));if(x&&x.amount!==undefined&&!money(x.amount))issues.push('مبلغ یادآوری نامعتبر در ردیف '+(i+1))});
 const codes=new Set(),chartSourceKeys=new Set();chartAccounts.forEach((a,i)=>{if(!a||!a.code||codes.has(String(a.code))||!['asset','liability','equity','revenue','expense'].includes(a.type))issues.push('کدینگ حساب نامعتبر یا تکراری در ردیف '+(i+1));if(a){codes.add(String(a.code));if(a.sourceKey){const key=String(a.sourceKey);if(chartSourceKeys.has(key))issues.push('مرجع حساب خودکار تکراری است: '+key);chartSourceKeys.add(key)}}});
 journalEntries.forEach((v,i)=>{const lines=v&&Array.isArray(v.lines)?v.lines:[],d=safeIntegerSum(lines.map(l=>Number(l&&l.debit||0))),cr=safeIntegerSum(lines.map(l=>Number(l&&l.credit||0)));if(!v||!validDate(v.date)||lines.length<2||d===null||cr===null||d!==cr||lines.some(l=>!l||!codes.has(String(l.accountCode))||!money(l.debit)||!money(l.credit)||(Number(l.debit)===0&&Number(l.credit)===0)||Number(l.debit)>0&&Number(l.credit)>0))issues.push('سند حسابداری نامتوازن یا ناقص در ردیف '+(i+1))});
 financialRecordIntegrityIssues(loans,journalEntries).forEach(x=>issues.push(x));
 const el=$('dataAuditResult');if(!el)return;
 const total=Object.values(counts).reduce((a,b)=>a+b,0);
 el.innerHTML='<div class="metric-grid"><div class="metric"><small>مجموع رکوردهای بررسی‌شده</small><strong>'+fmt(total)+'</strong></div><div class="metric"><small>ایراد قطعی</small><strong class="'+(issues.length?'expense':'income')+'">'+fmt(issues.length)+'</strong></div><div class="metric"><small>هشدارها</small><strong>'+fmt(warn.length)+'</strong></div><div class="metric"><small>اسناد حسابداری</small><strong>'+fmt(journalEntries.length)+'</strong></div></div><div class="tx-meta" style="margin-top:10px">تراکنش: '+fmt(counts.transactions)+' · انتقال: '+fmt(counts.transfers)+' · طلب/بدهی: '+fmt(counts.debts)+' · وام: '+fmt(counts.loans)+' · دارایی/بدهی: '+fmt(counts.assets+counts.liabilities)+' · چک: '+fmt(counts.checks)+' · هدف: '+fmt(counts.goals)+' · دوره‌ای: '+fmt(counts.recurring)+' · بودجه: '+fmt(counts.budgets)+' · یادآوری: '+fmt(counts.reminders)+' · کدینگ حساب: '+fmt(counts.chartAccounts)+'</div>'+(issues.length?'<div class="expense" style="margin-top:10px">موارد نیازمند اصلاح یا بررسی</div>'+issues.slice(0,50).map(x=>'<div class="tx-meta">• '+esc(x)+'</div>').join('')+(issues.length>50?'<div class="hint">و '+fmt(issues.length-50)+' مورد دیگر…</div>':''):'<div class="income" style="margin-top:10px">تمام بخش‌های داده بررسی‌شده از نظر ساختار و سازگاری مشکلی نشان ندادند.</div>')+(warn.length?'<div class="hint" style="margin-top:8px">هشدارها: '+warn.slice(0,20).map(esc).join('، ')+'</div>':'');
}
$('dataAuditBtn').onclick=runDataAudit;
$('restoreBtn').onclick=()=>$('restore').click();
$('restore').onchange=async e=>{const f=e.target.files[0];if(!f)return;try{if(f.size>10*1024*1024)throw Error('حجم فایل بیش از ۱۰ مگابایت است.');const data=JSON.parse(await f.text());if(!Array.isArray(data)&&(!data||data.app!=='hesabyar'))throw Error('این فایل پشتیبان حساب‌یار نیست.');const tx=Array.isArray(data)?data:data.transactions;if(!Array.isArray(tx)||!tx.every(x=>x&&['income','expense'].includes(x.type)&&Number.isSafeInteger(Number(x.amount))&&Number(x.amount)>0&&typeof x.date==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(x.date)&&typeof x.category==='string'&&typeof (x.account||'نقدی')==='string'))throw Error('تراکنش‌ها معتبر نیستند.');const next={items:tx,categories:Array.isArray(data.categories)?data.categories:categories,reminders:Array.isArray(data.reminders)?data.reminders:reminders,accounts:Array.isArray(data.accounts)?data.accounts:accounts,budgets:Array.isArray(data.budgets)?data.budgets:budgets,openingBalances:data.openingBalances&&typeof data.openingBalances==='object'&&!Array.isArray(data.openingBalances)?data.openingBalances:openingBalances,openingDates:data.openingDates&&typeof data.openingDates==='object'&&!Array.isArray(data.openingDates)?data.openingDates:{},transfers:Array.isArray(data.transfers)?data.transfers:transfers,debts:Array.isArray(data.debts)?data.debts:debts,loans:Array.isArray(data.loans)?data.loans:[],assets:Array.isArray(data.assets)?data.assets:[],liabilities:Array.isArray(data.liabilities)?data.liabilities:[],checks:Array.isArray(data.checks)?data.checks:[],goals:Array.isArray(data.goals)?data.goals:[],recurring:Array.isArray(data.recurring)?data.recurring:[],chartAccounts:Array.isArray(data.chartAccounts)?data.chartAccounts:chartAccounts,journalEntries:Array.isArray(data.journalEntries)?data.journalEntries:[]};
const restoreDateOk=value=>typeof value==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(value)&&!Number.isNaN(Date.parse(value+'T12:00:00'))&&new Date(value+'T12:00:00').toISOString().slice(0,10)===value;
const restoreIdsOk=(rows,label)=>{const ids=new Set();return rows.every((row,index)=>{if(!row||row.id===undefined||row.id===null||String(row.id).trim()===''||!Number.isSafeInteger(Number(row.id)))throw Error('شناسه '+label+' در ردیف '+(index+1)+' معتبر نیست.');const id=String(Number(row.id));if(ids.has(id))throw Error('شناسه '+label+' تکراری است: '+id);ids.add(id);return true})};
if(new Set(next.accounts).size!==next.accounts.length||new Set(next.categories).size!==next.categories.length)throw Error('نام حساب‌ها یا دسته‌بندی‌ها تکراری است.');
for(const [account,value] of Object.entries(next.openingBalances)){if(!next.accounts.includes(account)||!Number.isSafeInteger(Number(value)))throw Error('مانده افتتاحیه حساب نامعتبر است: '+account)}
for(const [account,date] of Object.entries(next.openingDates)){if(!next.accounts.includes(account)||!restoreDateOk(date))throw Error('تاریخ مانده افتتاحیه نامعتبر است: '+account)}
if(!next.budgets.every(x=>x&&next.categories.includes(x.category)&&Number.isSafeInteger(Number(x.amount))&&Number(x.amount)>0&&/^\d{4}-(0[1-9]|1[0-2])$/.test(String(x.month||''))))throw Error('اطلاعات بودجه‌ها معتبر نیست.');
const budgetKeys=next.budgets.map(x=>x.month+'|'+x.category);if(new Set(budgetKeys).size!==budgetKeys.length)throw Error('برای یک دسته‌بندی و ماه بیش از یک بودجه ثبت شده است.');
if(!next.debts.every(x=>x&&['payable','receivable'].includes(x.type)&&typeof x.person==='string'&&x.person.trim()&&next.accounts.includes(x.account)&&Number.isSafeInteger(Number(x.amount))&&Number(x.amount)>0&&Number.isSafeInteger(Number(x.paid||0))&&Number(x.paid||0)>=0&&Number(x.paid||0)<=Number(x.amount)&&(!x.due||restoreDateOk(x.due))&&(!x.createdAt||restoreDateOk(x.createdAt))&&(x.basePaid===undefined||Number.isSafeInteger(Number(x.basePaid))&&Number(x.basePaid)>=0&&Number(x.basePaid)<=Number(x.amount))))throw Error('اطلاعات طلب‌ها و بدهی‌ها معتبر نیست.');
if(!next.loans.every(x=>{if(!x||!['borrowed','lent'].includes(x.direction)||!next.accounts.includes(x.account)||!Number.isSafeInteger(Number(x.principal))||Number(x.principal)<=0||!Number.isFinite(Number(x.annualRate))||Number(x.annualRate)<0||Number(x.annualRate)>100||!Number.isInteger(Number(x.months))||Number(x.months)<1||Number(x.months)>600||!restoreDateOk(x.startDate))return false;if(!(x.payments||[]).every(p=>p&&Number.isInteger(Number(p.number))&&Number(p.number)>=1&&Number(p.number)<=Number(x.months)&&restoreDateOk(p.date)&&p.date>=x.startDate&&Number.isSafeInteger(Number(p.principal))&&Number(p.principal)>=0&&Number.isSafeInteger(Number(p.interest))&&Number(p.interest)>=0&&Number.isSafeInteger(Number(p.amount))&&Number(p.amount)===Number(p.principal)+Number(p.interest)))return false;if(!(x.prepayments||[]).every(p=>p&&restoreDateOk(p.date)&&p.date>=x.startDate&&Number.isSafeInteger(Number(p.amount))&&Number(p.amount)>0&&Number.isInteger(Number(p.afterNumber))&&Number(p.afterNumber)>=0&&Number(p.afterNumber)<Number(x.months)))return false;if(x.settlement&&(!restoreDateOk(x.settlement.date)||x.settlement.date<x.startDate||!Number.isSafeInteger(Number(x.settlement.principal))||Number(x.settlement.principal)<=0))return false;const paidPrincipal=safeIntegerSum((x.payments||[]).map(p=>Number(p.principal))),prepaidPrincipal=safeIntegerSum((x.prepayments||[]).map(p=>Number(p.amount)));if(paidPrincipal===null||prepaidPrincipal===null)return false;const totalReduced=safeIntegerSum([paidPrincipal,prepaidPrincipal,x.settlement?Number(x.settlement.principal):0]);if(totalReduced===null||totalReduced>Number(x.principal))return false;if(x.settlement){const paidBefore=safeIntegerSum((x.payments||[]).filter(p=>p.date<=x.settlement.date).map(p=>Number(p.principal))),prepaidBefore=safeIntegerSum((x.prepayments||[]).filter(p=>p.date<=x.settlement.date).map(p=>Number(p.amount))),expected=paidBefore===null||prepaidBefore===null?null:safeSignedIntegerSum([Number(x.principal),-paidBefore,-prepaidBefore]);if(expected===null||expected!==Number(x.settlement.principal)||(x.payments||[]).some(p=>p.date>x.settlement.date)||(x.prepayments||[]).some(p=>p.date>x.settlement.date))return false}return true}))throw Error('جزئیات اقساط، پیش‌پرداخت یا تسویه وام معتبر نیست.');
if(!next.items.every(x=>x&&restoreDateOk(x.date)&&Number.isSafeInteger(Number(x.amount))&&Number(x.amount)>0&&['income','expense'].includes(x.type)&&next.accounts.includes(x.account||'نقدی')))throw Error('تاریخ، مبلغ یا حساب یکی از تراکنش‌ها معتبر نیست.');
if(!next.transfers.every(x=>x&&restoreDateOk(x.date)))throw Error('تاریخ یکی از انتقال‌ها معتبر نیست.');
if(!next.checks.every(x=>x&&restoreDateOk(x.date)&&(!x.clearedAt||restoreDateOk(x.clearedAt))&&(!x.bouncedAt||restoreDateOk(x.bouncedAt))))throw Error('تاریخ یکی از چک‌ها یا وضعیت آن معتبر نیست.');
if(!next.reminders.every(x=>x&&restoreDateOk(x.date)&&/^([01]\d|2[0-3]):[0-5]\d$/.test(String(x.time||''))&&['none','monthly'].includes(x.repeat)))throw Error('تاریخ یا زمان یکی از یادآوری‌ها معتبر نیست.');
if(!next.assets.every(x=>x&&(!x.createdAt||restoreDateOk(x.createdAt))&&(!x.history||Array.isArray(x.history)&&x.history.every(h=>h&&restoreDateOk(h.date)&&Number.isSafeInteger(Number(h.value))&&Number(h.value)>=0))))throw Error('تاریخچه یکی از دارایی‌ها معتبر نیست.');
if(!next.liabilities.every(x=>x&&(!x.createdAt||restoreDateOk(x.createdAt))&&(!x.history||Array.isArray(x.history)&&x.history.every(h=>h&&restoreDateOk(h.date)&&Number.isSafeInteger(Number(h.value))&&Number(h.value)>=0))))throw Error('تاریخچه یکی از بدهی‌ها معتبر نیست.');
for(const [rows,label] of [[next.items,'تراکنش'],[next.transfers,'انتقال'],[next.debts,'طلب/بدهی'],[next.loans,'وام'],[next.assets,'دارایی'],[next.liabilities,'بدهی بلندمدت'],[next.checks,'چک'],[next.goals,'هدف'],[next.recurring,'تراکنش دوره‌ای'],[next.reminders,'یادآوری'],[next.journalEntries,'سند حسابداری']])restoreIdsOk(rows,label);
const nestedLoanIds=new Set();for(const loan of next.loans)for(const row of [...(loan.payments||[]),...(loan.prepayments||[])])if(row.id!==undefined&&row.id!==null){if(!Number.isSafeInteger(Number(row.id))||nestedLoanIds.has(String(Number(row.id))))throw Error('شناسه پرداخت داخلی وام نامعتبر یا تکراری است.');nestedLoanIds.add(String(Number(row.id)))}
const debtIds=new Set(next.debts.map(x=>Number(x.id))),loanIds=new Set(next.loans.map(x=>Number(x.id))),checkIds=new Set(next.checks.map(x=>Number(x.id)));
if(!next.items.every(x=>(x.debtId===undefined||x.debtId===null||debtIds.has(Number(x.debtId)))&&(x.loanId===undefined||x.loanId===null||loanIds.has(Number(x.loanId)))&&(x.checkId===undefined||x.checkId===null||checkIds.has(Number(x.checkId)))&&(x.reversalOfCheckId===undefined||x.reversalOfCheckId===null||checkIds.has(Number(x.reversalOfCheckId)))))throw Error('یکی از تراکنش‌ها به طلب، وام یا چک ناموجود متصل است.');
for(const check of next.checks){const linked=next.items.filter(t=>Number(t.checkId)===Number(check.id)&&t.reversalOfCheckId==null),reversals=next.items.filter(t=>Number(t.reversalOfCheckId)===Number(check.id)),expectedType=check.direction==='received'?'income':'expense';if(check.status==='pending'&&(linked.length||reversals.length)||check.status==='cleared'&&(linked.length!==1||reversals.length)||check.status==='bounced'&&(check.clearedAt?(linked.length!==1||reversals.length!==1):(linked.length||reversals.length)))throw Error('وضعیت چک با تراکنش‌های متصل در نسخه پشتیبان همخوانی ندارد: '+check.number);if(linked.some(t=>t.type!==expectedType||Number(t.amount)!==Number(check.amount)||t.account!==check.account)||reversals.some(t=>t.type===expectedType||Number(t.amount)!==Number(check.amount)||t.account!==check.account))throw Error('تراکنش وصول یا اصلاح برگشت چک در نسخه پشتیبان نامعتبر است: '+check.number)}


if(!next.assets.every(x=>x&&typeof x.title==='string'&&Number.isSafeInteger(Number(x.value))&&Number(x.value)>=0))throw Error('اطلاعات دارایی‌ها معتبر نیست.');
if(!next.liabilities.every(x=>x&&typeof x.title==='string'&&Number.isSafeInteger(Number(x.value))&&Number(x.value)>=0))throw Error('اطلاعات بدهی‌ها معتبر نیست.');
if(!next.goals.every(x=>x&&typeof x.title==='string'&&Number.isSafeInteger(Number(x.target))&&Number(x.target)>0&&Number.isSafeInteger(Number(x.saved))&&Number(x.saved)>=0&&Number(x.saved)<=Number(x.target)&&(!x.date||restoreDateOk(x.date))))throw Error('اطلاعات اهداف پس‌انداز معتبر نیست.');
if(!next.recurring.every(x=>x&&typeof x.title==='string'&&['income','expense'].includes(x.type)&&Number.isSafeInteger(Number(x.amount))&&Number(x.amount)>0&&next.accounts.includes(x.account)&&next.categories.includes(x.category)&&['monthly','weekly','yearly'].includes(x.frequency)&&typeof x.active==='boolean'&&restoreDateOk(x.startDate)&&restoreDateOk(x.nextDate)))throw Error('اطلاعات تراکنش‌های دوره‌ای معتبر نیست.');
if(!next.checks.every(x=>x&&['received','issued'].includes(x.direction)&&typeof x.number==='string'&&typeof x.person==='string'&&Number.isSafeInteger(Number(x.amount))&&Number(x.amount)>0&&next.accounts.includes(x.account)&&['pending','cleared','bounced'].includes(x.status)&&/^\d{4}-\d{2}-\d{2}$/.test(x.date)))throw Error('اطلاعات چک‌ها معتبر نیست.');
if(!next.accounts.length||!next.accounts.every(x=>typeof x==='string'&&x.trim()))throw Error('فهرست حساب‌ها معتبر نیست.');if(!next.chartAccounts.length||!next.chartAccounts.every(x=>x&&/^\d{3,8}$/.test(String(x.code))&&typeof x.name==='string'&&x.name.trim()&&['asset','liability','equity','revenue','expense'].includes(x.type))||new Set(next.chartAccounts.map(x=>x.code)).size!==next.chartAccounts.length||new Set(next.chartAccounts.map(x=>x.name)).size!==next.chartAccounts.length)throw Error('کدینگ حساب‌ها معتبر نیست.');const chartSourceKeys=next.chartAccounts.filter(x=>x.sourceKey).map(x=>String(x.sourceKey));if(new Set(chartSourceKeys).size!==chartSourceKeys.length)throw Error('مرجع حساب‌های خودکار در کدینگ تکراری است.');if(!next.journalEntries.every(v=>v&&Number.isSafeInteger(Number(v.id))&&(v.sourceKey||Number(v.id)>0)&&/^\d{4}-\d{2}-\d{2}$/.test(v.date)&&typeof v.description==='string'&&Array.isArray(v.lines)&&v.lines.length>=2&&v.lines.every(l=>l&&next.chartAccounts.some(a=>a.code===l.accountCode)&&Number.isSafeInteger(Number(l.debit))&&Number(l.debit)>=0&&Number.isSafeInteger(Number(l.credit))&&Number(l.credit)>=0&&((Number(l.debit)>0&&Number(l.credit)===0)||(Number(l.credit)>0&&Number(l.debit)===0)))&&safeIntegerSum(v.lines.map(l=>Number(l.debit)))!==null&&safeIntegerSum(v.lines.map(l=>Number(l.credit)))!==null&&safeIntegerSum(v.lines.map(l=>Number(l.debit)))===safeIntegerSum(v.lines.map(l=>Number(l.credit)))))throw Error('اسناد حسابداری نامتوازن یا نامعتبر هستند.');if(new Set(next.journalEntries.map(v=>Number(v.id))).size!==next.journalEntries.length)throw Error('شناسه اسناد حسابداری در فایل پشتیبان تکراری است.');if(!next.categories.every(x=>typeof x==='string'&&x.trim()))throw Error('دسته‌بندی‌ها معتبر نیستند.');if(!next.transfers.every(x=>x&&typeof x.from==='string'&&typeof x.to==='string'&&x.from!==x.to&&next.accounts.includes(x.from)&&next.accounts.includes(x.to)&&Number.isSafeInteger(Number(x.amount))&&Number(x.amount)>0&&/^\d{4}-\d{2}-\d{2}$/.test(x.date)))throw Error('اطلاعات انتقال وجه معتبر نیست.');if(!next.debts.every(x=>x&&['payable','receivable'].includes(x.type)&&typeof x.person==='string'&&Number.isFinite(Number(x.amount))&&Number(x.amount)>0&&Number.isFinite(Number(x.paid||0))&&Number(x.paid||0)>=0&&Number(x.paid||0)<=Number(x.amount)))throw Error('اطلاعات بدهکاران و بستانکاران معتبر نیست.');if(!next.loans.every(x=>x&&['borrowed','lent'].includes(x.direction)&&typeof x.title==='string'&&next.accounts.includes(x.account)&&Number.isSafeInteger(Number(x.principal))&&Number(x.principal)>0&&Number.isFinite(Number(x.annualRate))&&Number(x.annualRate)>=0&&Number.isInteger(Number(x.months))&&Number(x.months)>0&&/^\d{4}-\d{2}-\d{2}$/.test(x.startDate)&&Array.isArray(x.payments||[])))throw Error('اطلاعات وام‌ها معتبر نیست.');if(!await appConfirm('نسخه پشتیبان جایگزین اطلاعات فعلی شود؟ ابتدا همه بخش‌ها اعتبارسنجی می‌شوند.'))return;const backupEntries=[[KEY,next.items],[CATKEY,next.categories],[REMKEY,next.reminders],[ACCKEY,next.accounts],[BUDKEY,next.budgets],[OPENKEY,next.openingBalances],[OPEN_DATE_KEY,next.openingDates],[TRANSFERKEY,next.transfers],[DEBTKEY,next.debts],[LOANKEY,next.loans],[ASSETKEY,next.assets],[LIABILITYKEY,next.liabilities],[CHECKKEY,next.checks],[GOALKEY,next.goals],[RECURKEY,next.recurring],[CHARTKEY,next.chartAccounts],[JOURNALKEY,next.journalEntries]];let backupCommitted=false;try{persistJsonBatch(backupEntries);items=next.items;categories=next.categories;reminders=next.reminders;accounts=next.accounts;budgets=next.budgets;openingBalances=next.openingBalances;openingDates=next.openingDates;transfers=next.transfers;debts=next.debts;loans=next.loans;assets=next.assets;liabilities=next.liabilities;checks=next.checks;goals=next.goals;recurring=next.recurring;chartAccounts=next.chartAccounts;journalEntries=next.journalEntries;syncAccountingSources();backupCommitted=true;renderAccounting(true);renderCategories();renderAccounts();renderReminders();renderBudgets();renderReport();renderTransfers();renderStatement();renderDebts(true);renderLoans(true);renderAssets(true);renderGoals();renderRecurring();accountingSyncSuppressed=true;try{render();renderSmartTxSuggestions()}finally{accountingSyncSuppressed=false}queueSecondaryRefresh();alert('بازیابی با موفقیت انجام شد.')}catch(writeError){if(backupCommitted){console.error('Backup restored but view refresh failed',writeError);location.reload();return alert('اطلاعات بازیابی شد؛ صفحه برای نمایش دوباره بارگذاری می‌شود.')}location.reload();throw writeError}}catch(err){alert('بازیابی انجام نشد: '+(err.message||'فایل پشتیبان معتبر نیست.'))}finally{e.target.value=''}};
$('clear').onclick=async()=>{if(await appConfirm('همه تراکنش‌ها برای همیشه از این مرورگر حذف شوند؟')){items=[];save()}};
$('updateApp').onclick=async()=>{
 const b=$('updateApp');if(b.disabled)return;
 const original='↻ بروزرسانی';let reloading=false,controllerChanged=false,reg=null;
 const setStatus=s=>{b.textContent=s};
 const onControllerChange=()=>{controllerChanged=true};
 const waitForWorker=worker=>new Promise((resolve,reject)=>{
  if(!worker)return resolve();
  if(['installed','activated'].includes(worker.state))return resolve();
  if(worker.state==='redundant')return reject(new Error('نصب نسخه جدید ناموفق شد؛ فایل‌های برنامه کامل دریافت نشدند.'));
  const timer=setTimeout(()=>{worker.removeEventListener('statechange',changed);reject(new Error('زمان دریافت نسخه جدید بیش از حد طول کشید.'))},45000);
  const changed=()=>{if(['installed','activated'].includes(worker.state)){clearTimeout(timer);worker.removeEventListener('statechange',changed);resolve()}else if(worker.state==='redundant'){clearTimeout(timer);worker.removeEventListener('statechange',changed);reject(new Error('مرورگر نصب نسخه جدید را رد کرد.'))}};
  worker.addEventListener('statechange',changed);
  changed();
 });
 const waitForController=()=>new Promise(resolve=>{
  if(controllerChanged)return resolve(true);
  const done=value=>{clearTimeout(timer);navigator.serviceWorker.removeEventListener('controllerchange',changed);resolve(value)};
  const changed=()=>{controllerChanged=true;done(true)};
  const timer=setTimeout(()=>done(false),25000);
  navigator.serviceWorker.addEventListener('controllerchange',changed);
 });
 try{
  b.disabled=true;b.setAttribute('aria-busy','true');setStatus('در حال بررسی…');
  if(!('serviceWorker'in navigator))throw new Error('این مرورگر از بروزرسانی خودکار پشتیبانی نمی‌کند.');
  navigator.serviceWorker.addEventListener('controllerchange',onControllerChange);
  const hadController=!!navigator.serviceWorker.controller;
  setStatus('در حال اتصال…');
  reg=await navigator.serviceWorker.register('./sw.js',{scope:'./',updateViaCache:'none'});
  await navigator.serviceWorker.ready;
  setStatus('در حال بررسی نسخه…');
  let candidate=reg.installing||reg.waiting;
  let found=false;
  const onFound=()=>{found=true;candidate=reg.installing||reg.waiting};
  reg.addEventListener('updatefound',onFound);
  try{await reg.update()}finally{reg.removeEventListener('updatefound',onFound)}
  candidate=reg.installing||reg.waiting||candidate;
  if(candidate&&candidate.state==='redundant')throw new Error('نصب نسخه جدید ناموفق شد؛ دریافت فایل‌های برنامه کامل نشد.');
  if(candidate){
   setStatus('در حال دریافت نسخه جدید…');
   await waitForWorker(candidate);
  }
  candidate=reg.waiting||reg.installing||candidate;
  if(reg.waiting){
   setStatus('در حال فعال‌سازی نسخه جدید…');
   reg.waiting.postMessage({type:'SKIP_WAITING'});
  }
  if(candidate&&candidate.state==='installed'&&reg.waiting){
   setStatus('در حال فعال‌سازی نسخه جدید…');
   reg.waiting.postMessage({type:'SKIP_WAITING'});
  }
  if(candidate||found||controllerChanged){
   if(hadController){
    setStatus('در حال نهایی‌سازی…');
    const changed=await waitForController();
    if(!changed&&candidate&&candidate.state!=='activated')throw new Error('نسخه دریافت شد اما فعال‌سازی آن تأیید نشد. صفحه را نبند و دوباره تلاش کن.');
    if(candidate&&candidate.state==='activated'||controllerChanged){reloading=true;setStatus('نسخه جدید فعال شد؛ در حال بارگذاری…');location.reload();return}
   }else if(candidate&&candidate.state==='activated'){
    reloading=true;setStatus('نسخه آماده شد؛ در حال بارگذاری…');location.reload();return;
   }
   if(reg.active&&reg.active.state==='activated'&&(candidate?.state==='activated'||controllerChanged)){
    reloading=true;location.reload();return;
   }
   alert('نسخه جدید دریافت شد. برای تکمیل، صفحه را یک‌بار تازه‌سازی کن.');
   return;
  }
  setStatus('نسخه به‌روز است');
  alert('بررسی کامل شد؛ نسخه جدیدی برای دریافت وجود ندارد.');
 }catch(e){
  alert('بروزرسانی انجام نشد: '+(e&&e.message?e.message:'خطای ارتباط با سرور. اتصال اینترنت را بررسی کن.'));
 }finally{
  navigator.serviceWorker?.removeEventListener('controllerchange',onControllerChange);
  if(!reloading){b.disabled=false;b.removeAttribute('aria-busy');setStatus(original)}
 }
};

function todayIso(){const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')}
$('transferDate').value=todayJalali();$('loanStart').value=todayJalali();
function renderTransfers(skipSync=false){
 if(!skipSync&&typeof syncAccountingSources==='function')syncAccountingSources();
 const rows=[...transfers].sort((a,b)=>b.date.localeCompare(a.date)||b.id-a.id);
 $('transferList').innerHTML=rows.length?rows.map(t=>'<div class="tx"><div><div class="tx-title">'+esc(t.from)+' ← '+esc(t.to)+'</div><div class="tx-meta">'+esc(isoToJalali(t.date))+(t.note?' · '+esc(t.note):'')+'</div></div><div class="tx-right"><b>'+fmt(t.amount)+' تومان</b><div><button class="smallbtn" data-transfer-edit="'+esc(t.id)+'">ویرایش</button><button class="smallbtn danger" data-transfer-delete="'+esc(t.id)+'">حذف</button></div></div></div>').join(''):'<div class="empty">هنوز انتقالی ثبت نشده است.</div>';
 document.querySelectorAll('[data-transfer-edit]').forEach(button=>button.onclick=async()=>editTransfer(Number(button.dataset.transferEdit)));
 document.querySelectorAll('[data-transfer-delete]').forEach(button=>button.onclick=async()=>{
  if(!await appConfirm('این انتقال حذف شود؟'))return;
  const next=transfers.filter(t=>t.id!==Number(button.dataset.transferDelete));
  try{persistJsonBatch([[TRANSFERKEY,next]]);transfers=next;syncAccountingSources()}
  catch(error){rollbackPendingAccountingBatch();return alert('حذف یا همگام‌سازی انتقال ناموفق بود؛ اطلاعات قبلی حفظ شد.')}
  accountingSyncSuppressed=true;
  try{renderAccounts();renderTransfers(true);renderStatement();renderIntegratedFinanceReport();render()}
  finally{accountingSyncSuppressed=false}
 });
}
async function editTransfer(id){
 const t=transfers.find(x=>Number(x.id)===id);if(!t)return;
 const from=await appPrompt('حساب مبدأ:\n'+accounts.join('، '),t.from);if(from===null)return;
 if(!accounts.includes(from.trim()))return alert('حساب مبدأ معتبر نیست.');
 const to=await appPrompt('حساب مقصد:\n'+accounts.join('، '),t.to);if(to===null)return;
 if(!accounts.includes(to.trim())||to.trim()===from.trim())return alert('حساب مقصد باید معتبر و متفاوت باشد.');
 const raw=await appPrompt('مبلغ انتقال (تومان):',String(t.amount));if(raw===null)return;
 const amount=Number(faDigits(raw).replace(/,/g,''));if(!Number.isSafeInteger(amount)||amount<=0)return alert('مبلغ باید عدد صحیح مثبت باشد.');
 const dateRaw=await appPrompt('تاریخ شمسی:',isoToJalali(t.date));if(dateRaw===null)return;
 const date=jalaliToIso(dateRaw);if(!date)return alert('تاریخ شمسی معتبر نیست.');
 const note=await appPrompt('شرح انتقال:',t.note||'');if(note===null)return;
 const duplicate=transfers.some(x=>x.id!==t.id&&x.from===from.trim()&&x.to===to.trim()&&x.amount===amount&&x.date===date&&x.note===note.trim());
 if(duplicate&&!await appConfirm('انتقال مشابهی وجود دارد؛ با این حال ذخیره شود؟'))return;
 const currentBalance=accountBalance(from.trim());if(currentBalance===null)return alert('مانده حساب مبدأ به دلیل نامعتبر بودن یا بزرگی ارقام قابل محاسبه نیست. ابتدا اطلاعات مالی را بررسی کن.');
 const available=currentBalance+(from.trim()===t.from&&t.date<=todayIso()?t.amount:0);
 if(!Number.isSafeInteger(available)||available<amount)return alert('موجودی حساب مبدأ کافی نیست یا از محدوده امن محاسبات خارج شده است.');
 const next=transfers.map(x=>x.id===t.id?{...x,from:from.trim(),to:to.trim(),amount,date,note:note.trim()}:x);
 try{persistJsonBatch([[TRANSFERKEY,next]]);transfers=next;syncAccountingSources()}
 catch(error){rollbackPendingAccountingBatch();return alert('ویرایش یا همگام‌سازی انتقال ناموفق بود؛ اطلاعات قبلی حفظ شد.')}
 accountingSyncSuppressed=true;
 try{renderAccounts();renderTransfers(true);renderStatement();renderIntegratedFinanceReport();render()}
 finally{accountingSyncSuppressed=false}
}
$('transferForm').addEventListener('submit',async e=>{
 e.preventDefault();
 const amount=Number($('transferAmount').value),from=$('transferFrom').value,to=$('transferTo').value,date=jalaliToIso($('transferDate').value);
 if(!date)return alert('تاریخ معتبر وارد کن.');
 if(!Number.isSafeInteger(amount)||amount<=0)return alert('مبلغ انتقال باید عدد صحیح مثبت باشد.');
 if(!from||!to||from===to)return alert('حساب مبدأ و مقصد باید متفاوت باشند.');
 const sourceBalance=accountBalance(from);
 if(sourceBalance===null)return alert('مانده حساب مبدأ به دلیل نامعتبر بودن یا بزرگی ارقام قابل محاسبه نیست. ابتدا اطلاعات مالی را بررسی کن.');
 if(sourceBalance<amount)return alert('موجودی حساب مبدأ کافی نیست.');
 const note=$('transferNote').value.trim();
 if(transfers.some(t=>t.from===from&&t.to===to&&t.amount===amount&&t.date===date&&t.note===note)&&!await appConfirm('انتقالی کاملاً مشابه قبلاً ثبت شده است. دوباره ثبت شود؟'))return;
 const next=[...transfers,{id:nextRecordId(transfers),from,to,amount,date,note}];
 try{persistJsonBatch([[TRANSFERKEY,next]]);transfers=next;syncAccountingSources()}
 catch(error){rollbackPendingAccountingBatch();return alert('ثبت یا همگام‌سازی انتقال ناموفق بود؛ انتقال ثبت نشد و اطلاعات قبلی حفظ شدند.')}
 $('transferAmount').value='';$('transferNote').value='';$('transferDate').value=todayJalali();
 accountingSyncSuppressed=true;try{renderAccounts();renderTransfers(true);renderIntegratedFinanceReport();render()}finally{accountingSyncSuppressed=false}
});
function renderDebts(skipSync=false){if(!skipSync&&typeof syncAccountingSources==='function')syncAccountingSources();const rec=debtOutstandingTotal('receivable'),pay=debtOutstandingTotal('payable');$('debtSummary').innerHTML='<div class="metric"><small>مانده بدهکاران</small><strong class="income">'+safeMoneyDisplay(rec)+'</strong></div><div class="metric"><small>مانده بستانکاران</small><strong class="expense">'+safeMoneyDisplay(pay)+'</strong></div>';$('debtList').innerHTML=debts.length?[...debts].sort((a,b)=>b.id-a.id).map(d=>{const amount=Number(d.amount),paid=Number(d.paid),valid=Number.isSafeInteger(amount)&&amount>0&&Number.isSafeInteger(paid)&&paid>=0&&paid<=amount,rem=valid?amount-paid:null,pct=valid?Math.min(100,Math.round(paid/amount*100)):0;return '<div class="tx"><div style="width:100%"><div class="tx-title">'+esc(d.person)+' · '+(d.type==='payable'?'بستانکار':'بدهکار')+'</div><div class="tx-meta">کل: '+fmt(d.amount)+' · تسویه‌شده: '+fmt(d.paid)+' · مانده: '+safeMoneyDisplay(rem)+' تومان</div>'+(d.due?'<div class="tx-meta">سررسید: '+esc(isoToJalali(d.due))+'</div>':'')+'<div class="progress"><span style="width:'+pct+'%"></span></div>'+(valid?(rem>0?'<button class="smallbtn" data-debt-pay="'+esc(d.id)+'">ثبت تسویه</button>':'<span class="tx-meta">تسویه کامل</span>'):'<span class="expense">اطلاعات مبلغ یا تسویه نامعتبر است؛ عملیات مسدود شد.</span>')+'<button class="smallbtn" data-debt-edit="'+esc(d.id)+'">ویرایش</button><button class="smallbtn danger" data-debt-delete="'+esc(d.id)+'">حذف</button></div></div>'}).join(''):'<div class="empty">هنوز بدهکار یا بستانکاری ثبت نشده است.</div>';document.querySelectorAll('[data-debt-pay]').forEach(b=>b.onclick=async()=>{const d=debts.find(x=>x.id===Number(b.dataset.debtPay));if(!d)return;const raw=await appPrompt('مبلغ تسویه (مانده: '+(d.amount-d.paid)+' تومان):',String(d.amount-d.paid));if(raw===null)return;const amount=Number(faDigits(raw).replace(/,/g,''));if(!Number.isSafeInteger(amount)||amount<=0||amount>d.amount-d.paid)return alert('مبلغ تسویه باید عدد صحیح مثبت و حداکثر برابر مانده باشد.');const account=await appPrompt('نام حساب برای ثبت تراکنش؛ دقیقاً مطابق نام حساب‌ها وارد کن:\n'+accounts.join('، '),d.account||accounts[0]);if(account===null)return;if(!accounts.includes(account.trim()))return alert('حساب انتخاب‌شده معتبر نیست.');if(d.type==='payable'){const available=accountBalance(account.trim());if(available===null||available<amount)return alert('موجودی حساب برای تسویه بدهی کافی نیست یا قابل محاسبه نیست.')}const linkedItems=items.filter(t=>Number(t.debtId)===Number(d.id)),basePaid=linkedItems.length?Number(d.basePaid||0):Number(d.paid||0),linkedTotal=safeIntegerSum([...linkedItems.map(t=>moneyValue(t.amount)),amount]),nextPaid=linkedTotal===null?null:safeIntegerSum([basePaid,linkedTotal]);if(nextPaid===null||nextPaid>d.amount)return alert('جمع تسویه از محدوده امن محاسبات خارج می‌شود؛ هیچ تغییری ثبت نشد.');const transaction={id:nextRecordId(items),type:d.type==='payable'?'expense':'income',amount,category:d.type==='payable'?'قسط و بدهی':'سایر',account:account.trim(),date:todayIso(),note:'تسویه '+(d.type==='payable'?'بدهی ':'طلب ')+d.person,debtId:d.id},nextItems=[...items,transaction],nextDebts=debts.map(x=>x.id===d.id?{...x,basePaid:basePaid,paid:nextPaid,account:account.trim()}:x);try{persistJsonBatch([[DEBTKEY,nextDebts],[KEY,nextItems]])}catch(error){return alert('تسویه ذخیره نشد؛ اطلاعات قبلی حفظ شد.')}debts=nextDebts;items=nextItems;if(!save())return});document.querySelectorAll('[data-debt-delete]').forEach(b=>b.onclick=async()=>{if(!await appConfirm('این شخص و تراکنش‌های تسویه متصل به آن حذف شوند؟'))return;const id=Number(b.dataset.debtDelete),nextItems=items.filter(t=>Number(t.debtId)!==id),nextDebts=debts.filter(d=>Number(d.id)!==id);try{persistJsonBatch([[DEBTKEY,nextDebts],[KEY,nextItems]])}catch(error){return alert('حذف طلب/بدهی ذخیره نشد؛ اطلاعات قبلی حفظ شد.')}items=nextItems;debts=nextDebts;if(!save())return});document.querySelectorAll('[data-debt-edit]').forEach(b=>b.onclick=async()=>{
 const d=debts.find(x=>Number(x.id)===Number(b.dataset.debtEdit));if(!d)return;
 if(items.some(t=>Number(t.debtId)===Number(d.id)))return alert('این طلب یا بدهی تراکنش تسویه متصل دارد؛ برای حفظ سوابق، ابتدا از مسیر تسویه‌ها اقدام کن.');
 const person=await appPrompt('نام شخص:',d.person||'');if(person===null)return;
 const amountRaw=await appPrompt('مبلغ کل:',String(d.amount));if(amountRaw===null)return;
 const amount=Number(faDigits(amountRaw).replace(/,/g,'')),paid=Number(d.paid||0);
 if(!person.trim()||!Number.isSafeInteger(amount)||amount<=0||!Number.isSafeInteger(paid)||paid<0||paid>amount)return alert('نام یا مبلغ معتبر نیست؛ مبلغ کل نباید کمتر از تسویه قبلی باشد.');
 const account=await appPrompt('حساب مرتبط؛ یکی از این نام‌ها را دقیق وارد کن:\n'+accounts.join('، '),d.account||accounts[0]);if(account===null)return;
 if(!accounts.includes(account.trim()))return alert('حساب انتخاب‌شده معتبر نیست.');
 const dueRaw=await appPrompt('سررسید شمسی (مثلاً ۱۴۰۵/۰۹/۲۵)؛ برای حذف سررسید خالی بگذار:',d.due?isoToJalali(d.due):'');if(dueRaw===null)return;
 const due=dueRaw.trim()?jalaliToIso(dueRaw.trim()):'';if(dueRaw.trim()&&!due)return alert('تاریخ سررسید معتبر نیست.');
 const note=await appPrompt('شرح:',d.note||'');if(note===null)return;
 const next=debts.map(x=>Number(x.id)===Number(d.id)?{...x,person:person.trim(),amount,account:account.trim(),due,note:note.trim()}:x);
 try{persistJsonBatch([[DEBTKEY,next]]);debts=next;syncAccountingSources()}
 catch(error){rollbackPendingAccountingBatch();return alert('ویرایش طلب/بدهی یا همگام‌سازی دفتر کل ناموفق بود؛ اطلاعات قبلی حفظ شد.')}
 renderDebts(true);renderAssets(true);renderIntegratedFinanceReport();
});
}
$('debtForm').onsubmit=e=>{
 e.preventDefault();const amount=Number($('debtAmount').value),raw=$('debtDate').value.trim(),due=raw?jalaliToIso(raw):'',person=$('debtPerson').value.trim(),account=$('debtAccount').value,type=$('debtType').value;
 if(!Number.isSafeInteger(amount)||amount<=0)return alert('مبلغ باید عدد صحیح مثبت باشد.');
 if(raw&&!due)return alert('تاریخ سررسید معتبر نیست.');
 if(!person||!accounts.includes(account)||!['payable','receivable'].includes(type))return alert('شخص، حساب یا نوع طلب/بدهی معتبر نیست.');
 const nextDebts=[...debts,{id:nextRecordId(debts),type,person,amount,paid:0,due,createdAt:todayIso(),account,note:$('debtNote').value.trim()}];
 try{persistJsonBatch([[DEBTKEY,nextDebts]]);debts=nextDebts;syncAccountingSources()}
 catch(error){rollbackPendingAccountingBatch();return alert('ثبت طلب/بدهی یا همگام‌سازی دفتر کل ناموفق بود؛ اطلاعات قبلی حفظ شد.')}
 $('debtPerson').value='';$('debtAmount').value='';$('debtDate').value='';$('debtNote').value='';
 renderDebts(true);renderAssets(true);
};



function loanRateMonthly(l){return Number(l.annualRate)/1200}
function loanInstallment(l){const r=loanRateMonthly(l),p=Number(l.principal),n=Number(l.months);if(l.interestMethod==='flat')return p/n+p*r;return r===0?p/n:p*r/(1-Math.pow(1+r,-n))}
function loanSchedule(l,asOf=todayIso()){
 if(!l||loanOutstanding(l,asOf)===null)return [];
 let balance=Number(l.principal);
 const scheduleAsOf=l.settlement&&l.settlement.date<=asOf?l.settlement.date:asOf;
 const rate=loanRateMonthly(l),rows=[],prepayments=(Array.isArray(l.prepayments)?l.prepayments:[]).filter(p=>p.date<=scheduleAsOf);
 const prepaymentTotals=new Map(),paymentsByNumber=new Map();
 let firstPrepaymentAfter=Infinity,hasUnpaidPartialPayment=false;
 for(const p of prepayments){
  const after=Number(p.afterNumber||0);
  const amount=Number(p.amount||0);
  const nextTotal=safeIntegerSum([prepaymentTotals.get(after)||0,amount]);if(nextTotal===null)return [];
  prepaymentTotals.set(after,nextTotal);
  if(!Number.isNaN(after)&&after<firstPrepaymentAfter)firstPrepaymentAfter=after;
 }
 for(const p of (Array.isArray(l.payments)?l.payments:[]).filter(p=>p.date<=scheduleAsOf)){
  if(p.extraPrincipal)continue;
  const number=Number(p.number);
  if(!paymentsByNumber.has(number))paymentsByNumber.set(number,[]);
  paymentsByNumber.get(number).push(p);
 }
 for(let i=1;i<=l.months&&balance>0;i++){
  const extra=prepaymentTotals.get(i-1)||0;
  if(!Number.isSafeInteger(extra)||extra<0||extra>balance)return [];
  balance-=extra;
  if(balance<=0)break;
  const date=addMonth(l.startDate,i,l.startDate),remainingPeriods=l.months-i+1;
  if(l.settlement&&l.settlement.date<=asOf&&date>l.settlement.date)break;
  const recast=firstPrepaymentAfter<i||hasUnpaidPartialPayment,flat=l.interestMethod==='flat';
  let interest,principal;
  if(flat){
   interest=Math.round((recast?balance:Number(l.principal))*rate);
   const base=recast?balance/remainingPeriods:Number(l.principal)/Number(l.months);
   principal=Math.min(balance,i===l.months?balance:Math.round(base));
  }else{
   interest=Math.round(balance*rate);
   const payment=recast?(rate===0?balance/remainingPeriods:balance*rate/(1-Math.pow(1+rate,-remainingPeriods))):loanInstallment(l);
   principal=Math.min(balance,i===l.months?balance:Math.max(0,Math.round(payment)-interest));
  }
  const total=principal+interest;if(!Number.isSafeInteger(principal)||!Number.isSafeInteger(interest)||!Number.isSafeInteger(total))return [];
  const pays=paymentsByNumber.get(i)||[];
  const paidAmount=safeIntegerSum(pays.map(p=>Number(p.amount||0)));
  const paidPrincipal=safeIntegerSum(pays.map(p=>Number(p.principal||0)));
  const paidInterest=safeIntegerSum(pays.map(p=>Number(p.interest||0)));
  if(paidAmount===null||paidPrincipal===null||paidInterest===null||paidPrincipal>principal||paidInterest>interest||paidAmount>total||paidAmount!==paidPrincipal+paidInterest)return [];
  const appliedPrincipal=paidAmount>0?paidPrincipal:principal;
  const paid=paidAmount>=total;
  rows.push({number:i,date,opening:balance,interest,principal,total,paidAmount,paidPrincipal,paidInterest,extraPrincipal:extra,appliedPrincipal,remainingDue:Math.max(0,total-paidAmount),closing:Math.max(0,balance-appliedPrincipal),paid});
  if(paidAmount>0&&!paid)hasUnpaidPartialPayment=true;
  balance=Math.max(0,balance-appliedPrincipal);
 }
 return rows;
}
function loanOutstanding(l,asOf=todayIso()){
 const principal=Number(l&&l.principal),months=Number(l&&l.months),hasMonths=!!(l&&l.months!==undefined&&l.months!==null&&l.months!=='');
 const payments=Array.isArray(l&&l.payments)?l.payments:[],prepayments=Array.isArray(l&&l.prepayments)?l.prepayments:[];
 const validDate=value=>typeof value==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(value)&&!Number.isNaN(Date.parse(value+'T12:00:00'))&&new Date(value+'T12:00:00').toISOString().slice(0,10)===value;
 if(!Number.isSafeInteger(principal)||principal<=0||(hasMonths&&(!Number.isInteger(months)||months<1||months>600))||l&&l.startDate!==undefined&&!validDate(l.startDate)||!validDate(asOf)||l&&l.payments!==undefined&&!Array.isArray(l.payments)||l&&l.prepayments!==undefined&&!Array.isArray(l.prepayments))return null;
 if(payments.some(p=>{
  if(!p||!validDate(p.date)||l.startDate&&p.date<l.startDate)return true;
  const hasNumber=p.number!==undefined&&p.number!==null&&p.number!=='';
  const number=hasNumber?Number(p.number):null,paidPrincipal=Number(p.principal),interest=p.interest===undefined?0:Number(p.interest),amount=p.amount===undefined?paidPrincipal+interest:Number(p.amount);
  return (hasNumber&&(!Number.isInteger(number)||number<1||(hasMonths&&number>months)))||!Number.isSafeInteger(amount)||amount<=0||!Number.isSafeInteger(paidPrincipal)||paidPrincipal<0||!Number.isSafeInteger(interest)||interest<0||amount!==paidPrincipal+interest||!Number.isSafeInteger(paidPrincipal+interest);
 }))return null;
 if(prepayments.some(p=>{
  if(!p||!validDate(p.date)||l.startDate&&p.date<l.startDate)return true;
  const amount=Number(p.amount),hasAfter=p.afterNumber!==undefined&&p.afterNumber!==null&&p.afterNumber!=='',after=hasAfter?Number(p.afterNumber):null;
  return !Number.isSafeInteger(amount)||amount<=0||(hasAfter&&(!Number.isInteger(after)||after<0||(hasMonths&&after>=months)));
 }))return null;
 if(l.settlement){
  const date=l.settlement.date,amount=Number(l.settlement.principal);
  if(!validDate(date)||l.startDate&&date<l.startDate||!Number.isSafeInteger(amount)||amount<=0)return null;
  if(date<=asOf){
   const paidBefore=safeIntegerSum(payments.filter(p=>p.date<=date).map(p=>Number(p.principal)));
   const prepaidBefore=safeIntegerSum(prepayments.filter(p=>p.date<=date).map(p=>Number(p.amount)));
   const expected=paidBefore===null||prepaidBefore===null?null:safeSignedIntegerSum([principal,-paidBefore,-prepaidBefore]);
   if(expected===null||expected!==amount)return null;
  }
 }
 const effectiveAsOf=l.settlement&&l.settlement.date<=asOf?l.settlement.date:asOf;
 const prepaid=safeIntegerSum(prepayments.filter(p=>p.date<=effectiveAsOf).map(p=>Number(p.amount)));
 const paid=safeIntegerSum(payments.filter(p=>p.date<=effectiveAsOf).map(p=>Number(p.principal)));
 const settled=l.settlement&&l.settlement.date<=asOf?Number(l.settlement.principal):0;
 if(prepaid===null||paid===null||!Number.isSafeInteger(settled)||settled<0)return null;
 const reductions=safeSignedIntegerSum([prepaid,paid,settled]);
 if(reductions===null||reductions>principal)return null;
 return principal-reductions;
}
function renderLoans(skipSync=false){
 if(!skipSync&&typeof syncAccountingSources==='function')syncAccountingSources();
 const today=todayIso(),loanViews=new Map();
 const borrowedRows=[],lentRows=[];
 for(const l of loans){
  const rows=loanSchedule(l),started=l.startDate<=today,settled=!!(l.settlement&&l.settlement.date<=today),remaining=started?loanOutstanding(l):0,invalid=started&&(remaining===null||!settled&&!rows.length&&remaining>0);
  let paidCount=0,next=null;
  for(const row of rows){if(row.paid)paidCount++;else if(!next)next=row}
  loanViews.set(l.id,{rows,started,settled,remaining,paidCount,next,invalid});
  if(started&&!settled){if(l.direction==='borrowed')borrowedRows.push(remaining);else if(l.direction==='lent')lentRows.push(remaining)}
 }
 const borrowed=safeSignedIntegerSum(borrowedRows),lent=safeSignedIntegerSum(lentRows);
 $('loanSummary').innerHTML='<div class="metric"><small>مانده وام‌های دریافتی</small><strong class="expense">'+safeMoneyDisplay(borrowed)+'</strong><small>تومان</small></div><div class="metric"><small>مانده وام‌های پرداختی</small><strong class="income">'+safeMoneyDisplay(lent)+'</strong><small>تومان</small></div>';
 $('loanList').innerHTML=loans.length?[...loans].sort((a,b)=>b.id-a.id).map(l=>{
  const view=loanViews.get(l.id),rows=view.rows,started=view.started,settled=view.settled,remaining=view.remaining,paidCount=view.paidCount,next=view.next,status=view.invalid?'نیازمند بررسی داده‌ها':!started?'شروع نشده':settled?'تسویه‌شده':remaining<=0.01?'تسویه کامل':'در جریان';
  return '<div style="border:1px solid #334258;border-radius:16px;padding:14px;margin-top:12px"><div class="tx-title">'+esc(l.title)+' · '+(l.direction==='borrowed'?'وام دریافتی':'وام پرداختی')+'</div><div class="tx-meta">اصل: '+fmt(l.principal)+' · سود سالانه: '+new Intl.NumberFormat('fa-IR',{maximumFractionDigits:2}).format(Number(l.annualRate))+'٪ · '+(l.interestMethod==='flat'?'سود ثابت':'مانده‌کاه')+' · کارمزد: '+fmt(l.fee||0)+' · '+fmt(l.months)+' قسط · '+status+'</div><div class="metric-grid" style="margin-top:10px"><div class="metric"><small>مبلغ هر قسط</small><strong>'+fmt(next?next.total:loanInstallment(l))+'</strong></div><div class="metric"><small>مانده اصل</small><strong>'+safeMoneyDisplay(remaining)+'</strong></div></div><div class="tx-meta" style="margin-top:8px">'+(view.invalid?'جمع پرداخت‌ها یا مانده اصل خارج از محدوده امن است؛ عملیات وام غیرفعال شد.':'اقساط پرداخت‌شده: '+fmt(paidCount)+' از '+fmt(l.months)+(next?' · قسط بعدی: '+isoToJalali(next.date):''))+'</div>'+(l.note?'<div class="tx-meta">'+esc(l.note)+'</div>':'')+'<div class="actions">'+(!view.invalid&&next&&started&&!settled?'<button class="secondary" data-loan-pay="'+esc(l.id)+'">ثبت پرداخت قسط '+next.number+'</button>':'')+(!view.invalid&&started&&remaining>0.01&&!settled&&(!next||!next.paidAmount)?'<button class="secondary" data-loan-prepay="'+esc(l.id)+'">پرداخت اضافه از اصل</button><button class="secondary" data-loan-settle="'+esc(l.id)+'">تسویه زودتر از موعد</button>':'')+(!(l.payments||[]).length&&!(l.prepayments||[]).length&&!l.settlement?'<button class="smallbtn" data-loan-edit="'+esc(l.id)+'">ویرایش وام</button>':'')+'<button class="smallbtn" data-loan-schedule="'+esc(l.id)+'">مشاهده جدول اقساط</button><button class="smallbtn danger" data-loan-delete="'+esc(l.id)+'">حذف وام</button></div><div id="loanSchedule-'+esc(l.id)+'" style="display:none;margin-top:10px"></div></div>'
 }).join(''):'<div class="empty">هنوز وامی ثبت نشده است.</div>';
document.querySelectorAll('[data-loan-edit]').forEach(b=>b.onclick=async()=>{const l=loans.find(x=>x.id===Number(b.dataset.loanEdit));if(!l)return;if((l.payments||[]).length||(l.prepayments||[]).length||l.settlement)return alert('وام دارای گردش مالی قابل ویرایش نیست؛ برای حفظ سوابق، وام جدید ثبت کن.');const title=await appPrompt('عنوان وام:',l.title);if(title===null)return;if(!title.trim())return alert('عنوان وام نمی‌تواند خالی باشد.');const rawPrincipal=await appPrompt('اصل وام (تومان):',String(l.principal));if(rawPrincipal===null)return;const principal=Number(faDigits(rawPrincipal).replace(/,/g,''));if(!Number.isSafeInteger(principal)||principal<=0)return alert('اصل وام باید عدد صحیح مثبت باشد.');const rawRate=await appPrompt('نرخ سود سالانه (درصد):',String(l.annualRate));if(rawRate===null)return;const annualRate=decimalNumber(rawRate);if(!Number.isFinite(annualRate)||annualRate<0||annualRate>100)return alert('نرخ سود باید بین صفر تا ۱۰۰ درصد باشد.');const rawMonths=await appPrompt('تعداد اقساط ماهانه:',String(l.months));if(rawMonths===null)return;const months=Number(faDigits(rawMonths));if(!Number.isInteger(months)||months<1||months>600)return alert('تعداد اقساط باید بین ۱ تا ۶۰۰ باشد.');const dateRaw=await appPrompt('تاریخ شروع شمسی:',isoToJalali(l.startDate));if(dateRaw===null)return;const startDate=jalaliToIso(dateRaw);if(!startDate)return alert('تاریخ شروع وام معتبر نیست.');const account=await appPrompt('حساب مرتبط؛ دقیقاً مطابق نام حساب‌ها وارد کن:\n'+accounts.join('، '),l.account);if(account===null)return;if(!accounts.includes(account.trim()))return alert('حساب انتخاب‌شده معتبر نیست.');const directionRaw=await appPrompt('نوع وام: «دریافتی» یا «پرداختی»',l.direction==='borrowed'?'دریافتی':'پرداختی');if(directionRaw===null)return;const directionValue=directionRaw.trim().toLowerCase(),direction=['borrowed','دریافتی'].includes(directionValue)?'borrowed':['lent','پرداختی'].includes(directionValue)?'lent':null;if(!direction)return alert('نوع وام را «دریافتی» یا «پرداختی» وارد کن.');const methodRaw=await appPrompt('روش محاسبه سود: «مانده‌کاه» یا «ثابت»',l.interestMethod==='flat'?'ثابت':'مانده‌کاه');if(methodRaw===null)return;const methodValue=methodRaw.trim().toLowerCase(),interestMethod=['flat','ثابت'].includes(methodValue)?'flat':['reducing','مانده‌کاه','کاهشی'].includes(methodValue)?'reducing':null;if(!interestMethod)return alert('روش سود را «مانده‌کاه» یا «ثابت» وارد کن.');const rawFee=await appPrompt('کارمزد اولیه (تومان):',String(l.fee||0));if(rawFee===null)return;const fee=Number(faDigits(rawFee).replace(/,/g,''));if(!Number.isSafeInteger(fee)||fee<0)return alert('کارمزد باید عدد صحیح غیرمنفی باشد.');const note=await appPrompt('توضیحات:',l.note||'');if(note===null)return;const availableNow=accountBalance(account.trim());if(availableNow===null)return alert('مانده حساب برای بررسی وام قابل محاسبه نیست.');let available=availableNow;if(account.trim()===l.account&&l.startDate<=(todayIso())){const openingDate=openingDates[l.account]||'0000-01-01';if(l.startDate>=openingDate){const oldFeeRows=items.filter(t=>Number(t.loanId)===Number(l.id)&&t.loanFee&&t.account===l.account&&t.date>=openingDate&&t.date<=todayIso()),oldFee=safeIntegerSum(oldFeeRows.map(t=>Number(t.amount)));if(oldFee===null)return alert('کارمزد قبلی وام نامعتبر است؛ ابتدا اطلاعات مالی را اصلاح کن.');const oldSign=l.direction==='borrowed'?1:-1;available=safeSignedIntegerSum([availableNow,-oldSign*Number(l.principal),oldFee]);if(available===null)return alert('موجودی قابل تعدیل نیست؛ اطلاعات وام و کارمزد را بررسی کن.')}}const required=direction==='lent'?safeSignedIntegerSum([principal,fee]):fee,afterBorrow=direction==='borrowed'?safeSignedIntegerSum([available,principal]):available;if(required===null||afterBorrow===null||afterBorrow<required)return alert(direction==='lent'?'موجودی حساب برای وام پرداختی و کارمزد کافی نیست.':'موجودی حساب پس از دریافت وام برای کارمزد کافی نیست.');const nextLoans=loans.map(x=>x.id===l.id?{...x,title:title.trim(),principal,annualRate,months,startDate,account:account.trim(),direction,interestMethod,fee,note:note.trim()}:x),nextItems=items.filter(t=>!(Number(t.loanId)===Number(l.id)&&t.loanFee));if(fee>0)nextItems.push({id:nextRecordId(nextItems),type:'expense',amount:fee,category:'کارمزد وام',account:account.trim(),date:startDate,note:'کارمزد اولیه · '+title.trim(),loanId:l.id,loanFee:true});try{persistJsonBatch([[LOANKEY,nextLoans],[KEY,nextItems]])}catch(error){return alert('ویرایش وام ذخیره نشد؛ اطلاعات قبلی حفظ شد.')}loans=nextLoans;items=nextItems;if(!save())return;renderLoans(true);accountingSyncSuppressed=true;try{renderAccounts();renderStatement();render()}finally{accountingSyncSuppressed=false}});
document.querySelectorAll('[data-loan-schedule]').forEach(b=>b.onclick=()=>{const l=loans.find(x=>x.id===Number(b.dataset.loanSchedule));if(!l)return;const box=$('loanSchedule-'+l.id),rows=loanSchedule(l);box.style.display=box.style.display==='none'?'block':'none';box.innerHTML='<div class="tx-meta">مبالغ به تومان · محاسبه بر مبنای نرخ ماهانه و اقساط مساوی</div>'+rows.map(r=>'<div class="tx"><div><div class="tx-title">قسط '+r.number+' · '+isoToJalali(r.date)+'</div><div class="tx-meta">اصل: '+fmt(r.principal)+' · سود: '+fmt(r.interest)+'</div>'+(r.extraPrincipal?'<div class="tx-meta income">پرداخت اضافه اصل پیش از این قسط: '+fmt(r.extraPrincipal)+'</div>':'')+'<div class="tx-meta">پرداخت‌شده: '+fmt(r.paidAmount)+' · مانده قسط: '+fmt(r.remainingDue)+'</div></div><div class="tx-right"><b>'+fmt(r.total)+'</b><div class="tx-meta">'+(r.paid?'پرداخت‌شده':r.paidAmount>0?'پرداخت جزئی':'باقی‌مانده')+'</div></div></div>').join('')});
document.querySelectorAll('[data-loan-pay]').forEach(b=>b.onclick=async()=>{const l=loans.find(x=>x.id===Number(b.dataset.loanPay));if(!l||l.settlement)return;const row=loanSchedule(l).find(r=>!r.paid);if(!row)return;const due=Math.round(row.remainingDue),raw=await appPrompt('مبلغ پرداختی قسط '+row.number+'؛ مانده قسط '+fmt(due)+' تومان. می‌توانی بخشی از آن را پرداخت کنی.',String(due));if(raw===null)return;const paid=Number(faDigits(raw).replace(/,/g,''));if(!Number.isSafeInteger(paid)||paid<=0||paid>due)return alert('مبلغ باید عدد صحیح مثبت و حداکثر '+fmt(due)+' تومان باشد.');if(l.direction==='borrowed'){const available=accountBalance(l.account);if(available===null||available<paid)return alert('موجودی حساب برای پرداخت این قسط کافی نیست یا قابل محاسبه نیست.')}const interestDue=Math.max(0,row.interest-row.paidInterest),interest=Math.min(paid,Math.round(interestDue)),principal=Math.min(row.principal-row.paidPrincipal,Math.max(0,paid-interest)),allocatedId=nextFinancialRecordId(interest>0?2:1),payment={id:allocatedId,number:row.number,date:todayIso(),principal,interest,amount:paid},additions=[];if(interest>0)additions.push({id:allocatedId+1,type:l.direction==='borrowed'?'expense':'income',amount:interest,category:l.direction==='borrowed'?'سود وام':'درآمد سود وام',account:l.account,date:todayIso(),note:'سود قسط '+row.number+' · '+l.title,loanId:l.id});const nextItems=[...items,...additions],nextLoans=loans.map(x=>x.id===l.id?{...x,payments:[...(x.payments||[]),payment]}:x);try{persistJsonBatch([[LOANKEY,nextLoans],[KEY,nextItems]])}catch(error){return alert('پرداخت قسط ذخیره نشد؛ اطلاعات قبلی حفظ شد.')}loans=nextLoans;items=nextItems;if(!save())return;alert(paid<due?'پرداخت جزئی ثبت شد؛ مانده قسط در برنامه باقی ماند.':'قسط تسویه شد.')});
document.querySelectorAll('[data-loan-prepay]').forEach(b=>b.onclick=async()=>{const l=loans.find(x=>x.id===Number(b.dataset.loanPrepay));if(!l||l.settlement)return;const next=loanSchedule(l).find(r=>!r.paid);if(!next)return alert('قسط باقی‌مانده‌ای برای این وام وجود ندارد.');if(next.paidAmount>0)return alert('ابتدا قسط نیمه‌پرداخت‌شده را کامل کن؛ سپس پرداخت اضافه اصل را ثبت کن.');const outstanding=loanOutstanding(l),raw=await appPrompt('مبلغ پرداخت اضافه از اصل وام را وارد کن. مانده اصل فعلی: '+fmt(outstanding)+' تومان. این مبلغ از مانده اصل کم می‌شود و اقساط آینده دوباره محاسبه می‌شوند.',String(Math.min(Math.round(outstanding),1000000)));if(raw===null)return;const amount=Number(faDigits(raw).replace(/,/g,''));if(!Number.isSafeInteger(amount)||amount<=0||amount>outstanding)return alert('مبلغ باید عدد صحیح مثبت و حداکثر '+fmt(Math.round(outstanding))+' تومان باشد.');if(l.direction==='borrowed'){const available=accountBalance(l.account);if(available===null||available<amount)return alert('موجودی حساب برای پرداخت اضافه اصل کافی نیست یا قابل محاسبه نیست.')}if(!await appConfirm('پرداخت اضافه '+fmt(amount)+' تومان از حساب «'+l.account+'» ثبت شود؟ مانده اصل و مبلغ اقساط آینده محاسبه مجدد می‌شود.'))return;const nextLoans=loans.map(x=>x.id===l.id?{...x,prepayments:[...(x.prepayments||[]),{id:nextFinancialRecordId(),date:todayIso(),amount,afterNumber:next.number-1}]}:x);try{persistJsonBatch([[LOANKEY,nextLoans]])}catch(error){return alert('پرداخت اضافه ذخیره نشد؛ اطلاعات قبلی حفظ شد.')}loans=nextLoans;try{syncAccountingSources()}catch(error){rollbackPendingAccountingBatch();return alert('پرداخت اضافه اصل یا همگام‌سازی دفتر کل ناموفق بود؛ وام به وضعیت قبلی بازگشت.')}renderLoans(true);accountingSyncSuppressed=true;try{renderAccounts();renderStatement();render()}finally{accountingSyncSuppressed=false}});
document.querySelectorAll('[data-loan-settle]').forEach(b=>b.onclick=async()=>{const l=loans.find(x=>x.id===Number(b.dataset.loanSettle));if(!l||l.settlement)return;const outstanding=loanOutstanding(l),raw=await appPrompt('مبلغ اصل باقی‌مانده برای تسویه زودهنگام (بدون جریمه یا سود آتی):',String(Math.round(outstanding)));if(raw===null)return;const amount=Number(faDigits(raw).replace(/,/g,''));if(!Number.isSafeInteger(amount)||Math.abs(amount-outstanding)>1)return alert('برای تسویه کامل باید اصل باقی‌مانده ('+fmt(Math.round(outstanding))+') وارد شود.');if(l.direction==='borrowed'){const available=accountBalance(l.account);if(available===null||available<outstanding)return alert('موجودی حساب برای تسویه کامل وام کافی نیست یا قابل محاسبه نیست.')}if(!await appConfirm('با ثبت تسویه، وام بسته می‌شود و اصل باقی‌مانده از حساب کسر/به حساب اضافه می‌شود. ادامه؟'))return;const nextLoans=loans.map(x=>x.id===l.id?{...x,settlement:{date:todayIso(),principal:Math.round(outstanding)}}:x);try{persistJsonBatch([[LOANKEY,nextLoans]])}catch(error){return alert('تسویه وام ذخیره نشد؛ اطلاعات قبلی حفظ شد.')}loans=nextLoans;try{syncAccountingSources()}catch(error){rollbackPendingAccountingBatch();return alert('تسویه زودهنگام یا همگام‌سازی دفتر کل ناموفق بود؛ وام به وضعیت قبلی بازگشت.')}renderLoans(true);accountingSyncSuppressed=true;try{renderAccounts();renderStatement();render()}finally{accountingSyncSuppressed=false}});
document.querySelectorAll('[data-loan-delete]').forEach(b=>b.onclick=async()=>{const l=loans.find(x=>x.id===Number(b.dataset.loanDelete));if(!l)return;if((l.payments||[]).length||(l.prepayments||[]).length||l.settlement)return alert('وامی که قسط، پرداخت اضافه یا تسویه دارد قابل حذف نیست.');if(!await appConfirm('وام حذف شود؟ اصل و کارمزد اولیه متصل به آن نیز از سوابق حذف می‌شوند.'))return;const nextLoans=loans.filter(x=>x.id!==l.id),nextItems=items.filter(t=>!(Number(t.loanId)===Number(l.id)&&t.loanFee));try{persistJsonBatch([[LOANKEY,nextLoans],[KEY,nextItems]])}catch(error){return alert('حذف وام ذخیره نشد؛ اطلاعات قبلی حفظ شد.')}loans=nextLoans;items=nextItems;save()});
$('loanForm').addEventListener('submit',async e=>{e.preventDefault();const principal=Number($('loanPrincipal').value),annualRate=decimalNumber($('loanRate').value),months=Number($('loanMonths').value),startDate=jalaliToIso($('loanStart').value),title=$('loanTitle').value.trim(),account=$('loanAccount').value,direction=$('loanDirection').value;if(!title||!Number.isSafeInteger(principal)||principal<=0||!Number.isFinite(annualRate)||annualRate<0||annualRate>100||!Number.isInteger(months)||months<1||months>600||!startDate||!accounts.includes(account)||!['borrowed','lent'].includes(direction))return alert('اطلاعات وام را بررسی کن.');if(loans.some(l=>l.title===title&&l.principal===principal&&l.startDate===startDate)&&!await appConfirm('وام مشابهی ثبت شده؛ با این حال ادامه می‌دهی؟'))return;const interestMethod=$('loanMethod').value,fee=Number($('loanFee').value||0);if(!['flat','reducing'].includes(interestMethod)||!Number.isSafeInteger(fee)||fee<0)return alert('روش سود یا کارمزد معتبر نیست.');const available=accountBalance(account),required=direction==='lent'?safeSignedIntegerSum([principal,fee]):fee,availableAfterBorrow=direction==='borrowed'&&available!==null?safeSignedIntegerSum([available,principal]):available;if(available===null||required===null||availableAfterBorrow===null||availableAfterBorrow<required)return alert(direction==='lent'?'موجودی حساب برای پرداخت اصل و کارمزد وام کافی نیست یا قابل محاسبه نیست.':'موجودی حساب پس از دریافت وام برای پرداخت کارمزد کافی نیست یا قابل محاسبه نیست.');const loanId=nextRecordId(loans),loan={id:loanId,direction,title,principal,annualRate,months,startDate,account,note:$('loanNote').value.trim(),interestMethod,fee,payments:[],prepayments:[],settlement:null},nextLoans=[...loans,loan],additions=fee>0?[{id:nextRecordId(items),type:'expense',amount:fee,category:'کارمزد وام',account,date:startDate,note:'کارمزد اولیه · '+title,loanId,loanFee:true}]:[],nextItems=[...items,...additions];try{persistJsonBatch([[LOANKEY,nextLoans],[KEY,nextItems]])}catch(error){return alert('ثبت وام ذخیره نشد؛ اطلاعات قبلی حفظ شد.')}loans=nextLoans;items=nextItems;try{syncAccountingSources()}catch(error){rollbackPendingAccountingBatch();return alert('ثبت وام یا همگام‌سازی دفتر کل ناموفق بود؛ اطلاعات قبلی حفظ شد و فرم باز ماند.')}renderLoans(true); $('loanTitle').value='';$('loanPrincipal').value='';$('loanRate').value='0';$('loanMonths').value='';$('loanMethod').value='reducing';$('loanFee').value='0';$('loanNote').value='';$('loanStart').value=todayJalali();accountingSyncSuppressed=true;try{renderAccounts();renderStatement();render()}finally{accountingSyncSuppressed=false}});
}


function renderNetWorthTrend(){
 const node=$('netWorthTrend');if(!node)return;
 const today=todayIso(),netWorth=calculateNetWorth();if(!Number.isSafeInteger(netWorth)){node.innerHTML='<div class="empty">به دلیل نامعتبر بودن یا بزرگی ارقام، روند ارزش خالص فعلاً قابل محاسبه نیست.</div>';return}const value=netWorth;
 let history=[];
 try{const parsed=JSON.parse(localStorage.getItem(NET_WORTH_HISTORY_KEY)||'[]');if(Array.isArray(parsed))history=parsed.filter(x=>x&&/^\d{4}-\d{2}-\d{2}$/.test(x.date)&&Number.isFinite(Number(x.value))).map(x=>({date:x.date,value:Number(x.value)}))}catch(e){}
 const existing=history.findIndex(x=>x.date===today);let shouldSave=false;
 if(existing>=0){if(history[existing].value!==value){history[existing].value=value;shouldSave=true}}
 else{history.push({date:today,value});shouldSave=true}
 history.sort((a,b)=>a.date.localeCompare(b.date));
 const cutoff=new Date(today+'T12:00:00');cutoff.setDate(cutoff.getDate()-365);
 const cutoffIso=cutoff.toISOString().slice(0,10),beforeTrim=history.length;
 history=history.filter(x=>x.date>=cutoffIso).slice(-370);
 if(history.length!==beforeTrim)shouldSave=true;
 try{if(shouldSave)localStorage.setItem(NET_WORTH_HISTORY_KEY,JSON.stringify(history))}catch(e){}
 if(!history.length){node.innerHTML='<div class="empty">هنوز داده‌ای برای نمایش روند ارزش خالص ثبت نشده است.</div>';return}
 const width=720,height=210,left=62,right=18,top=18,bottom=38,values=history.map(x=>x.value);
 const min=Math.min(...values),max=Math.max(...values),range=Math.max(1,max-min),low=min-range*.12,high=max+range*.12;
 const xAt=i=>history.length===1?(left+width-right)/2:left+i*(width-left-right)/(history.length-1);
 const yAt=v=>top+(high-v)*(height-top-bottom)/(high-low);
 const coords=history.map((item,i)=>({x:xAt(i),y:yAt(item.value),item}));
 const linePath=coords.map((p,i)=>(i?'L':'M')+p.x.toFixed(1)+' '+p.y.toFixed(1)).join(' ');
 const areaPath=linePath+' L '+coords[coords.length-1].x.toFixed(1)+' '+(height-bottom)+' L '+coords[0].x.toFixed(1)+' '+(height-bottom)+' Z';
 const grid=[0,1,2,3].map(i=>{const y=top+i*(height-top-bottom)/3,v=high-i*(high-low)/3;return '<line x1="'+left+'" y1="'+y.toFixed(1)+'" x2="'+(width-right)+'" y2="'+y.toFixed(1)+'" stroke="currentColor" opacity=".12" stroke-dasharray="3 5"/><text x="'+(left-9)+'" y="'+(y+4).toFixed(1)+'" fill="currentColor" opacity=".62" font-size="10" text-anchor="end">'+esc(fmt(v))+'</text>'}).join('');
 const dots=coords.map((p,i)=>'<circle cx="'+p.x.toFixed(1)+'" cy="'+p.y.toFixed(1)+'" r="'+(i===coords.length-1?5:2.5)+'" fill="'+(i===coords.length-1?'#e7c47b':'#8ca5c5')+'" stroke="#0d1728" stroke-width="2"><title>'+esc(isoToJalali(p.item.date)+' · '+fmt(p.item.value)+' تومان')+'</title></circle>').join('');
 const labels=[0,Math.floor((history.length-1)/2),history.length-1].filter((v,i,a)=>a.indexOf(v)===i).map(i=>'<text x="'+xAt(i).toFixed(1)+'" y="'+(height-10)+'" fill="currentColor" opacity=".68" font-size="11" text-anchor="'+(i===0?'start':i===history.length-1?'end':'middle')+'">'+esc(isoToJalali(history[i].date))+'</text>').join('');
 const first=history[0],last=history[history.length-1],delta=last.value-first.value,changeClass=delta>=0?'income':'expense';
 node.innerHTML='<div class="metric-grid" style="margin-bottom:12px"><div class="metric"><small>اولین ثبت این بازه</small><strong>'+fmt(first.value)+'</strong></div><div class="metric"><small>آخرین ارزش خالص</small><strong>'+fmt(last.value)+'</strong></div><div class="metric"><small>تغییر بازه</small><strong class="'+changeClass+'">'+(delta>0?'+':'')+fmt(delta)+'</strong></div></div><div class="panel" style="padding:10px 8px;overflow:hidden"><svg viewBox="0 0 '+width+' '+height+'" role="img" aria-label="نمودار روند ارزش خالص دارایی در ۱۲ ماه اخیر" style="display:block;width:100%;height:auto;max-height:230px"><defs><linearGradient id="hyNetWorthFill" x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stop-color="#d8b66d" stop-opacity=".3"/><stop offset="100%" stop-color="#d8b66d" stop-opacity="0"/></linearGradient></defs>'+grid+'<path d="'+areaPath+'" fill="url(#hyNetWorthFill)"/><path d="'+linePath+'" fill="none" stroke="#d8b66d" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>'+dots+labels+'</svg></div>'+(history.length===1?'<div class="hint" style="margin-top:8px">تاریخچه از امروز ثبت می‌شود؛ با گذشت روزها نمودار تغییرات کامل‌تر خواهد شد.</div>':'');
}
function debtOutstandingTotal(type){const rows=debts.filter(x=>x.type===type),remaining=[];for(const debt of rows){const amount=Number(debt.amount),paid=Number(debt.paid??0);if(!Number.isSafeInteger(amount)||amount<=0||!Number.isSafeInteger(paid)||paid<0||paid>amount)return null;remaining.push(amount-paid)}return safeIntegerSum(remaining)}
function calculateNetWorth(){const cash=safeSignedIntegerSum(accounts.map(a=>accountBalance(a)));if(cash===null)return null;const a=strictStoredBalanceTotal(assets.filter(x=>!x.disposal)),l=strictStoredBalanceTotal(liabilities),dp=debtOutstandingTotal('payable'),dr=debtOutstandingTotal('receivable'),lp=safeSignedIntegerSum(loans.filter(x=>x.direction==='borrowed'&&x.startDate<=todayIso()).map(x=>loanOutstanding(x))),lr=safeSignedIntegerSum(loans.filter(x=>x.direction==='lent'&&x.startDate<=todayIso()).map(x=>loanOutstanding(x)));if([a,l,dp,dr,lp,lr].some(x=>x===null))return null;return safeSignedIntegerSum([cash,a,dr,lr,-l,-dp,-lp])}
function renderFinanceCalendar(){const today=todayIso(),end=new Date(today+'T12:00:00');end.setDate(end.getDate()+45);const endIso=end.toISOString().slice(0,10),events=[];for(const c of checks){if(c.status==='pending'&&c.date<=endIso)events.push({date:c.date,title:(c.direction==='received'?'وصول چک ':'پرداخت چک ')+c.number,amount:c.amount,overdue:c.date<today,account:c.account})}for(const l of loans){if(l.settlement||l.startDate>endIso)continue;const schedule=loanSchedule(l,endIso);for(const r of schedule){if(!r.paid&&r.date<=endIso)events.push({date:r.date,title:'قسط '+r.number+' · '+l.title,amount:Math.round(r.remainingDue),overdue:r.date<today,account:l.account})}}events.sort((a,b)=>a.date.localeCompare(b.date));$('financeCalendar').innerHTML=events.length?events.map(e=>'<div class="tx"><div><div class="tx-title">'+esc(e.title)+'</div><div class="tx-meta">'+isoToJalali(e.date)+' · '+esc(e.account||'')+' · '+(e.overdue?'سررسید گذشته':e.date===today?'موعد امروز':'پیش رو')+'</div></div><div class="tx-right"><b>'+fmt(e.amount)+'</b><div class="tx-meta">تومان</div></div></div>').join(''):'<div class="empty">تا ۴۵ روز آینده سررسید ثبت‌شده‌ای وجود ندارد.</div>'}
function checkHasLinkedTransactions(checkId,transactions=items){return transactions.some(t=>Number(t.checkId)===Number(checkId)||Number(t.reversalOfCheckId)===Number(checkId))}
function assetDepreciationDisplay(asset){
 const life=Number(asset.depreciationMonths)||0;
 const history=Array.isArray(asset.history)?asset.history:[];
 const cost=Number(asset.depreciationCost!==undefined?asset.depreciationCost:(history[0]?history[0].value:asset.value))||0;
 const salvage=Number(asset.salvageValue)||0;
 let elapsed=0;
 if(life>0&&asset.createdAt){
  const now=new Date((asset.disposal?.date||todayIso())+'T12:00:00'),start=new Date(asset.createdAt+'T12:00:00');
  const monthEnd=new Date(now.getFullYear(),now.getMonth()+1,0).getDate();
  elapsed=Math.max(0,Math.min(life,(now.getFullYear()-start.getFullYear())*12+now.getMonth()-start.getMonth()+(now.getDate()===monthEnd?1:0)));
 }
 const base=Math.max(0,cost-salvage),monthly=life>0?Math.floor(base/life):0,remainder=life>0?base%life:0;
 const accumulated=life>0?Math.min(base,monthly*elapsed+Math.min(elapsed,remainder)):0;
 return {cost,salvage,accumulated,bookValue:Math.max(salvage,cost-accumulated),life};
}
function renderAssets(skipSync=false){
 if(!skipSync&&typeof syncAccountingSources==='function')syncAccountingSources();
 const netWorth=calculateNetWorth();
 $('netWorth').textContent=safeMoneyDisplay(netWorth);
 const at=strictStoredBalanceTotal(assets.filter(x=>!x.disposal)),lt=strictStoredBalanceTotal(liabilities),dp=debtOutstandingTotal('payable'),dr=debtOutstandingTotal('receivable'),lp=safeIntegerSum(loans.filter(x=>x.direction==='borrowed'&&x.startDate<=todayIso()).map(x=>loanOutstanding(x))),lr=safeIntegerSum(loans.filter(x=>x.direction==='lent'&&x.startDate<=todayIso()).map(x=>loanOutstanding(x))),receivableTotal=dr===null||lr===null?null:safeIntegerSum([dr,lr]),debtTotal=lt===null||dp===null||lp===null?null:safeIntegerSum([lt,dp,lp]);
 $('netWorthBreakdown').innerHTML='<div class="metric"><small>موجودی حساب‌ها</small><strong>'+safeMoneyDisplay(safeSignedIntegerSum(accounts.map(a=>accountBalance(a))))+'</strong></div><div class="metric"><small>دارایی‌ها</small><strong>'+safeMoneyDisplay(at)+'</strong></div><div class="metric"><small>مطالبات</small><strong class="income">'+safeMoneyDisplay(receivableTotal)+'</strong></div><div class="metric"><small>بدهی‌ها</small><strong class="expense">'+safeMoneyDisplay(debtTotal)+'</strong></div><div class="metric" style="grid-column:1/-1"><small>ارزش خالص دارایی</small><strong>'+safeMoneyDisplay(netWorth)+'</strong></div>';
 $('assetList').innerHTML=assets.length?assets.map(x=>{const d=assetDepreciationDisplay(x),disposed=!!x.disposal;return '<div class="tx"><div><div class="tx-title">'+esc(x.title)+(x.assetCode?' · '+esc(x.assetCode):'')+(disposed?' · واگذار شده':'')+'</div><div class="tx-meta">بهای اولیه: '+fmt(d.cost)+' · استهلاک انباشته: '+fmt(d.accumulated)+' · ارزش دفتری: '+fmt(disposed?0:d.bookValue)+' تومان · '+(d.life>0?'عمر مفید '+fmt(d.life)+' ماه':'بدون استهلاک')+(disposed?' · تاریخ خروج: '+isoToJalali(x.disposal.date):'')+'</div><div class="tx-meta">'+esc(x.serialNumber?'سریال: '+x.serialNumber+' · ':'')+esc(x.location?'محل: '+x.location+' · ':'')+esc(x.custodian?'مسئول: '+x.custodian+' · ':'')+esc(x.category||'')+'</div><div class="tx-meta">'+esc(x.note||'')+'</div></div><div>'+(disposed?'':'<button class="smallbtn" data-aedit="'+esc(x.id)+'">ویرایش ارزش</button><button class="smallbtn" data-amove="'+esc(x.id)+'">تحویل / جابه‌جایی</button><button class="smallbtn" data-adispose="'+esc(x.id)+'">واگذاری / فروش</button>')+'<button class="smallbtn" data-ahistory="'+esc(x.id)+'">تاریخچه</button></div></div>'}).join(''):'<div class="empty">دارایی‌ای ثبت نشده است.</div>';
 $('liabilityList').innerHTML=liabilities.length?liabilities.map(x=>'<div class="tx"><div><div class="tx-title">'+esc(x.title)+'</div><div class="tx-meta">'+fmt(x.value)+' تومان</div></div><div><button class="smallbtn" data-ledit="'+esc(x.id)+'">ویرایش</button><button class="smallbtn" data-lhistory="'+esc(x.id)+'">تاریخچه</button></div></div>').join(''):'<div class="empty">بدهی بلندمدتی ثبت نشده است.</div>';
 $('checkList').innerHTML=checks.length?[...checks].sort((a,b)=>b.date.localeCompare(a.date)).map(x=>{const hasLinked=checkHasLinkedTransactions(x.id),overdue=x.status==='pending'&&x.date<todayIso(),status=x.status==='pending'?(overdue?'سررسید گذشته':'در انتظار'):x.status==='cleared'?'وصول/پرداخت‌شده':'برگشتی';return '<div class="tx"><div><div class="tx-title">'+(x.direction==='received'?'چک دریافتی':'چک پرداختی')+' · '+esc(x.person)+'</div><div class="tx-meta">شماره '+esc(x.number)+' · '+fmt(x.amount)+' تومان · سررسید '+esc(isoToJalali(x.date))+' · '+status+'</div><div class="tx-meta">'+esc([x.bank,x.branch,x.note].filter(Boolean).join(' · '))+(x.clearedAt?' · ثبت وصول/پرداخت: '+isoToJalali(x.clearedAt):'')+(x.bouncedAt?' · برگشت: '+isoToJalali(x.bouncedAt):'')+'</div></div><div>'+(x.status==='pending'?'<button class="smallbtn" data-cedit="'+esc(x.id)+'">ویرایش</button><button class="smallbtn" data-cclear="'+esc(x.id)+'">'+(x.direction==='received'?'وصول شد':'پرداخت شد')+'</button><button class="smallbtn danger" data-cbounce="'+esc(x.id)+'">برگشت خورد</button>':x.status==='cleared'?'<button class="smallbtn danger" data-cbounce="'+esc(x.id)+'">ثبت برگشت و اصلاح حساب</button>':'')+(x.status!=='cleared'&&!hasLinked?'<button class="smallbtn danger" data-cdel="'+esc(x.id)+'">حذف</button>':'')+'</div></div>'}).join(''):'<div class="empty">چکی ثبت نشده است.</div>';
 document.querySelectorAll('[data-aedit]').forEach(b=>b.onclick=async()=>{
  const x=assets.find(y=>y.id===Number(b.dataset.aedit));if(!x)return;if(x.disposal)return alert('دارایی واگذار شده قابل ویرایش نیست.');
  const t=await appPrompt('عنوان دارایی:',x.title);if(t===null)return;
  const valueRaw=await appPrompt('ارزش فعلی (برای ثبت مانده صفر، ۰ وارد کن):',String(x.value));if(valueRaw===null)return;
  const v=Number(faDigits(valueRaw));if(!t.trim()||!Number.isSafeInteger(v)||v<0)return alert('مقدار باید عدد صحیح نامنفی باشد.');
  const oldValue=Number(x.value),history=Array.isArray(x.history)?[...x.history]:[];
  if(!history.length)history.push({date:x.createdAt||todayIso(),value:oldValue,note:'ثبت اولیه'});
  if(Number(history[history.length-1].value)!==v)history.push({date:todayIso(),value:v,note:v===0?'ثبت مانده صفر؛ فروش یا جریان نقدی ثبت نشده':'به‌روزرسانی ارزش'});
  const next=assets.map(y=>y.id===x.id?{...y,title:t.trim(),value:v,history}:y);
  try{persistJsonBatch([[ASSETKEY,next]]);assets=next;syncAccountingSources()}
  catch(error){rollbackPendingAccountingBatch();return alert('ویرایش دارایی یا همگام‌سازی دفتر کل ناموفق بود؛ اطلاعات قبلی حفظ شد.')}
  renderAssets(true);
 });
 document.querySelectorAll('[data-amove]').forEach(b=>b.onclick=async()=>{
  const x=assets.find(y=>y.id===Number(b.dataset.amove));if(!x)return;if(x.disposal)return alert('دارایی واگذار شده قابل جابه‌جایی نیست.');
  const location=await appPrompt('محل جدید دارایی:',x.location||'');if(location===null)return;
  if(location.trim().length>100)return alert('محل استقرار حداکثر ۱۰۰ نویسه است.');
  const custodian=await appPrompt('تحویل‌گیرنده / مسئول جدید:',x.custodian||'');if(custodian===null)return;
  if(custodian.trim().length>100)return alert('نام تحویل‌گیرنده حداکثر ۱۰۰ نویسه است.');
  const nextLocation=location.trim(),nextCustodian=custodian.trim();
  if(nextLocation===(x.location||'')&&nextCustodian===(x.custodian||''))return;
  const history=[...(Array.isArray(x.history)?x.history:[]),{date:todayIso(),value:Number(x.value)||0,note:'ثبت تحویل یا جابه‌جایی دارایی',fromLocation:x.location||'',toLocation:nextLocation,fromCustodian:x.custodian||'',toCustodian:nextCustodian,type:'custody'}];
  const next=assets.map(y=>y.id===x.id?{...y,location:nextLocation,custodian:nextCustodian,history}:y);
  try{persistJsonBatch([[ASSETKEY,next]]);assets=next;syncAccountingSources()}
  catch(error){rollbackPendingAccountingBatch();return alert('ثبت تحویل یا جابه‌جایی ناموفق بود؛ اطلاعات قبلی حفظ شد.')}
  renderAssets(true);
 });
 document.querySelectorAll('[data-adispose]').forEach(b=>b.onclick=async()=>{
  const x=assets.find(y=>y.id===Number(b.dataset.adispose));if(!x||x.disposal)return;
  const raw=await appPrompt('مبلغ دریافتی فروش / واگذاری (تومان؛ واگذاری رایگان = ۰):','0');if(raw===null)return;
  const proceeds=Number(faDigits(raw).replace(/,/g,''));
  if(!Number.isSafeInteger(proceeds)||proceeds<0)return alert('مبلغ دریافتی باید عدد صحیح نامنفی باشد.');
  const accountRaw=await appPrompt('حساب دریافت وجه:', 'نقدی');if(accountRaw===null)return;
  const account=accountRaw.trim();if(!account||!accounts.includes(account))return alert('حساب دریافت وجه در فهرست حساب‌ها وجود ندارد.');
  if(!await appConfirm('دارایی «'+x.title+'» با مبلغ دریافتی '+fmt(proceeds)+' تومان در تاریخ امروز از دفاتر خارج شود؟ این عملیات پس از ثبت قابل ویرایش نیست.'))return;
  const disposal={date:todayIso(),proceeds,account,kind:proceeds>0?'sale':'write-off'};
  const next=assets.map(y=>y.id===x.id?{...y,disposal,history:[...(Array.isArray(y.history)?y.history:[]),{date:disposal.date,value:Number(y.value)||0,note:proceeds>0?'فروش / واگذاری دارایی':'اسقاط / خروج بدون دریافت وجه',type:'disposal',proceeds,account}]}:y);
  try{persistJsonBatch([[ASSETKEY,next]]);assets=next;syncAccountingSources()}
  catch(error){rollbackPendingAccountingBatch();return alert('ثبت خروج دارایی یا سند حسابداری ناموفق بود؛ اطلاعات قبلی حفظ شد.')}
  renderAssets(true);
 });
 document.querySelectorAll('[data-ahistory]').forEach(b=>b.onclick=()=>{const x=assets.find(y=>y.id===Number(b.dataset.ahistory));if(!x)return;const h=Array.isArray(x.history)?x.history:[];alert(h.length?h.map(v=>isoToJalali(v.date)+' · '+fmt(v.value)+' تومان · '+(v.note||'')).join('\n'):'برای این دارایی هنوز تاریخچه‌ای ثبت نشده است.')});
 document.querySelectorAll('[data-adel]').forEach(b=>b.onclick=()=>alert('دارایی دارای سابقه حسابداری است و حذف فیزیکی آن مجاز نیست؛ برای ثبت خروج یا صفرشدن مانده، تاریخچه را از مسیر ویرایش به‌روزرسانی کن.'));
 document.querySelectorAll('[data-ledit]').forEach(b=>b.onclick=async()=>{
  const x=liabilities.find(y=>y.id===Number(b.dataset.ledit));if(!x)return;
  const t=await appPrompt('عنوان بدهی:',x.title);if(t===null)return;
  const valueRaw=await appPrompt('مانده بدهی (برای ثبت تسویه کامل، ۰ وارد کن):',String(x.value));if(valueRaw===null)return;
  const v=Number(faDigits(valueRaw));if(!t.trim()||!Number.isSafeInteger(v)||v<0)return alert('مقدار باید عدد صحیح نامنفی باشد.');
  const oldValue=Number(x.value),history=Array.isArray(x.history)?[...x.history]:[];
  if(!history.length)history.push({date:x.createdAt||todayIso(),value:oldValue,note:'ثبت اولیه'});
  if(Number(history[history.length-1].value)!==v)history.push({date:todayIso(),value:v,note:v===0?'ثبت مانده صفر؛ جریان نقدی تسویه در این فرم ثبت نشده':'به‌روزرسانی مانده'});
  const next=liabilities.map(y=>y.id===x.id?{...y,title:t.trim(),value:v,history}:y);
  try{persistJsonBatch([[LIABILITYKEY,next]]);liabilities=next;syncAccountingSources()}
  catch(error){rollbackPendingAccountingBatch();return alert('ویرایش بدهی یا همگام‌سازی دفتر کل ناموفق بود؛ اطلاعات قبلی حفظ شد.')}
  renderAssets(true);
 });
 document.querySelectorAll('[data-lhistory]').forEach(b=>b.onclick=()=>{
  const x=liabilities.find(y=>y.id===Number(b.dataset.lhistory));if(!x)return;
  const history=Array.isArray(x.history)?x.history:[];
  alert(history.length?history.map(v=>isoToJalali(v.date)+' · '+fmt(v.value)+' تومان · '+(v.note||'')).join('\n'):'برای این بدهی هنوز تاریخچه‌ای ثبت نشده است.');
 });
 document.querySelectorAll('[data-ldel]').forEach(b=>b.onclick=()=>alert('بدهی دارای سابقه حسابداری است و حذف فیزیکی آن مجاز نیست؛ برای ثبت تسویه کامل، مانده را صفر کن تا تاریخچه حفظ شود.'));renderFinanceCalendar();renderIntegratedFinanceReport();
 document.querySelectorAll('[data-cedit]').forEach(b=>b.onclick=async()=>{const x=checks.find(y=>y.id===Number(b.dataset.cedit));if(!x||x.status!=='pending'||checkHasLinkedTransactions(x.id))return alert('فقط چک در انتظار و بدون تراکنش متصل قابل ویرایش است.');const number=await appPrompt('شماره چک:',x.number);if(number===null)return;if(!number.trim()||number.trim().length>40)return alert('شماره چک باید بین ۱ تا ۴۰ نویسه باشد.');const person=await appPrompt('نام شخص:',x.person);if(person===null)return;if(!person.trim()||person.trim().length>70)return alert('نام شخص باید بین ۱ تا ۷۰ نویسه باشد.');const raw=await appPrompt('مبلغ چک (تومان):',String(x.amount));if(raw===null)return;const amount=Number(faDigits(raw).replace(/,/g,''));if(!Number.isSafeInteger(amount)||amount<=0)return alert('مبلغ چک باید عدد صحیح مثبت باشد.');const dateRaw=await appPrompt('تاریخ سررسید شمسی:',isoToJalali(x.date));if(dateRaw===null)return;const date=jalaliToIso(dateRaw);if(!date)return alert('تاریخ چک معتبر نیست.');const account=await appPrompt('حساب مرتبط:\n'+accounts.join('، '),x.account);if(account===null)return;if(!accounts.includes(account.trim()))return alert('حساب انتخاب‌شده معتبر نیست.');const bank=await appPrompt('نام بانک:',x.bank||'');if(bank===null)return;const branch=await appPrompt('شعبه:',x.branch||'');if(branch===null)return;const note=await appPrompt('توضیحات:',x.note||'');if(note===null)return;if(checks.some(y=>y.id!==x.id&&y.number===number.trim()&&y.direction===x.direction)&&!await appConfirm('چکی با این شماره و نوع وجود دارد؛ با این حال ذخیره شود؟'))return;const next=checks.map(y=>y.id===x.id?{...y,number:number.trim(),person:person.trim(),amount,date,account:account.trim(),bank:bank.trim(),branch:branch.trim(),note:note.trim()}:y);try{persistJsonBatch([[CHECKKEY,next]])}catch(error){return alert('ویرایش چک ذخیره نشد؛ اطلاعات قبلی حفظ شد.')}checks=next;try{syncAccountingSources()}catch(error){rollbackPendingAccountingBatch();return alert('ویرایش چک یا همگام‌سازی دفتر کل ناموفق بود؛ اطلاعات قبلی حفظ شد.')}renderAssets(true)});
document.querySelectorAll('[data-cclear]').forEach(b=>b.onclick=async()=>{const x=checks.find(y=>y.id===Number(b.dataset.cclear));if(!x||x.status!=='pending')return;if(!await appConfirm('تراکنش '+(x.direction==='received'?'درآمد':'هزینه')+' در حساب '+x.account+' ثبت شود؟'))return;const transaction={id:nextRecordId(items),type:x.direction==='received'?'income':'expense',amount:x.amount,category:x.direction==='received'?'وصول چک':'پرداخت چک',account:x.account,date:todayIso(),note:'چک شماره '+x.number+' · '+x.person,checkId:x.id},nextItems=[...items,transaction],nextChecks=checks.map(y=>y.id===x.id?{...y,status:'cleared',clearedAt:todayIso()}:y);try{persistJsonBatch([[CHECKKEY,nextChecks],[KEY,nextItems]])}catch(error){return alert('وصول/پرداخت چک ذخیره نشد؛ اطلاعات قبلی حفظ شد.')}checks=nextChecks;items=nextItems;if(!save())return;renderAssets(true)});
 document.querySelectorAll('[data-cbounce]').forEach(b=>b.onclick=async()=>{const x=checks.find(y=>y.id===Number(b.dataset.cbounce));if(!x||x.status==='bounced')return;const wasCleared=x.status==='cleared';if(!await appConfirm(wasCleared?'چک پس از وصول/پرداخت برگشت خورده است؟ یک تراکنش معکوس برای اصلاح موجودی حساب ثبت می‌شود.':'چک برگشتی علامت‌گذاری شود؟ چون هنوز وصول/پرداخت نشده، اثر نقدی ندارد.'))return;let nextItems=items;if(wasCleared){const original=items.find(t=>Number(t.checkId)===Number(x.id)&&!t.reversalOfCheckId);if(!original)return alert('تراکنش وصول/پرداخت اولیه پیدا نشد؛ برای جلوگیری از مغایرت، برگشت ثبت نشد.');if(items.some(t=>Number(t.reversalOfCheckId)===Number(x.id)))return alert('اصلاح برگشت این چک قبلاً ثبت شده است.');nextItems=[...items,{id:nextRecordId(items),type:original.type==='income'?'expense':'income',amount:original.amount,category:'اصلاح برگشت چک',account:original.account,date:todayIso(),note:'اصلاح تراکنش چک شماره '+x.number,checkId:x.id,reversalOfCheckId:x.id}]}const nextChecks=checks.map(y=>y.id===x.id?{...y,status:'bounced',bouncedAt:todayIso()}:y);try{persistJsonBatch([[CHECKKEY,nextChecks],[KEY,nextItems]])}catch(error){return alert('ثبت برگشت چک ذخیره نشد؛ اطلاعات قبلی حفظ شد.')}checks=nextChecks;items=nextItems;if(!save())return;renderAssets(true)});
 document.querySelectorAll('[data-cdel]').forEach(b=>b.onclick=async()=>{const x=checks.find(y=>y.id===Number(b.dataset.cdel));if(!x)return;if(x.status==='cleared')return alert('چک وصول/پرداخت‌شده را حذف نکن؛ اگر برگشت خورده، از گزینه اصلاح برگشت استفاده کن.');if(checkHasLinkedTransactions(x.id))return alert('این چک تراکنش حسابداری متصل دارد و برای حفظ سوابق مالی قابل حذف نیست.');if(!await appConfirm('چک حذف شود؟'))return;const next=checks.filter(y=>y.id!==x.id);try{persistJsonBatch([[CHECKKEY,next]])}catch(error){return alert('حذف چک ذخیره نشد؛ اطلاعات قبلی حفظ شد.')}checks=next;try{syncAccountingSources()}catch(error){rollbackPendingAccountingBatch();return alert('حذف چک یا همگام‌سازی دفتر کل ناموفق بود؛ اطلاعات قبلی حفظ شد.')}renderAssets(true)});
}
$('assetForm').addEventListener('submit',e=>{
 e.preventDefault();const title=$('assetTitle').value.trim(),assetCode=$('assetCode').value.trim(),serialNumber=$('assetSerial').value.trim(),category=$('assetCategory').value,location=$('assetLocation').value.trim(),custodian=$('assetCustodian').value.trim(),value=Number(faDigits($('assetValue').value).replace(/,/g,'')),life=Number($('assetLifeMonths').value),salvage=Number(faDigits($('assetSalvageValue').value).replace(/,/g,''));
 const norm=v=>String(v||'').trim().toLocaleLowerCase();
 if(assetCode.length>40||serialNumber.length>80||location.length>100||custodian.length>100||!['equipment','vehicle','machinery','furniture','it','building','other'].includes(category))return alert('کد اموال، سریال، گروه، محل یا تحویل‌گیرنده معتبر نیست.');
 if(assetCode&&assets.some(x=>norm(x.assetCode)===norm(assetCode)))return alert('کد اموال قبلاً ثبت شده است.');
 if(serialNumber&&assets.some(x=>norm(x.serialNumber)===norm(serialNumber)))return alert('شماره سریال قبلاً برای دارایی دیگری ثبت شده است.');
 if(!title||!Number.isSafeInteger(value)||value<=0||!Number.isInteger(life)||life<0||life>600||!Number.isSafeInteger(salvage)||salvage<0||salvage>value||(life>0&&salvage===value))return alert('عنوان، بهای اولیه، عمر مفید و ارزش اسقاط را بررسی کن؛ ارزش اسقاط باید کمتر از بهای اولیه باشد.');
 const createdAt=todayIso(),next=[...assets,{id:nextRecordId(assets),title,assetCode,serialNumber,category,location,custodian,value,depreciationCost:value,depreciationMonths:life,salvageValue:salvage,note:$('assetNote').value.trim(),createdAt,history:[{date:createdAt,value,note:'ثبت اولیه',location,custodian}]}];
 try{persistJsonBatch([[ASSETKEY,next]]);assets=next;syncAccountingSources()}
 catch(error){rollbackPendingAccountingBatch();return alert('ثبت دارایی یا همگام‌سازی دفتر کل ناموفق بود؛ اطلاعات قبلی حفظ شد.')}
 $('assetForm').reset();$('assetLifeMonths').value='0';$('assetSalvageValue').value='0';renderAssets(true);
});
$('liabilityForm').addEventListener('submit',e=>{
 e.preventDefault();const title=$('liabilityTitle').value.trim(),value=Number($('liabilityValue').value);
 if(!title||!Number.isSafeInteger(value)||value<0)return alert('عنوان و مبلغ اولیه معتبر و نامنفی وارد کن.');
 const next=[...liabilities,{id:nextRecordId(liabilities),title,value,createdAt:todayIso(),history:[{date:todayIso(),value,note:'ثبت اولیه'}]}];
 try{persistJsonBatch([[LIABILITYKEY,next]]);liabilities=next;syncAccountingSources()}
 catch(error){rollbackPendingAccountingBatch();return alert('ثبت بدهی یا همگام‌سازی دفتر کل ناموفق بود؛ اطلاعات قبلی حفظ شد.')}
 $('liabilityForm').reset();renderAssets(true);
});
$('checkForm').addEventListener('submit',async e=>{e.preventDefault();const direction=$('checkDirection').value,number=$('checkNumber').value.trim(),person=$('checkPerson').value.trim(),amount=Number(faDigits($('checkAmount').value).replace(/,/g,'')),date=jalaliToIso($('checkDate').value),account=$('checkAccount').value;if(!['received','issued'].includes(direction)||!number||number.length>40||!person||person.length>70||!Number.isSafeInteger(amount)||amount<=0||!date||!accounts.includes(account))return alert('نوع چک، شماره، طرف حساب، مبلغ، تاریخ و حساب را بررسی کن.');if(checks.some(x=>x.number===number&&x.direction===$('checkDirection').value)&&!await appConfirm('چکی با این شماره و نوع وجود دارد؛ دوباره ثبت شود؟'))return;const next=[...checks,{id:nextRecordId(checks),direction,number,person,amount,date,account,bank:$('checkBank').value.trim(),branch:$('checkBranch').value.trim(),note:$('checkNote').value.trim(),status:'pending'}];try{persistJsonBatch([[CHECKKEY,next]]);checks=next;syncAccountingSources()}catch(error){rollbackPendingAccountingBatch();return alert('ثبت چک یا همگام‌سازی دفتر کل ناموفق بود؛ اطلاعات قبلی حفظ شد.')} $('checkForm').reset();renderAssets(true)});

function renderStatement(){
 const account=$('statementAccount').value,month=faDigits($('statementMonth').value.trim()).replace('-','/'),events=[];
 const money=value=>{const n=Number(value??0);return Number.isSafeInteger(n)?n:null};
 const validStatementDate=value=>typeof value==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(value)&&!Number.isNaN(Date.parse(value+'T12:00:00'))&&new Date(value+'T12:00:00').toISOString().slice(0,10)===value;
 if(!account){$('statementList').innerHTML='<div class="empty">ابتدا یک حساب انتخاب کن.</div>';return}
 let monthStart='',asOf=todayIso();
 if(month){
  if(!/^1[34][0-9]{2}\/(0[1-9]|1[0-2])$/.test(month)){$('statementList').innerHTML='<div class="empty">قالب ماه را مانند ۱۴۰۵/۰۹ وارد کن.</div>';return}
  const [jy,jm]=month.split('/').map(Number),ny=jm===12?jy+1:jy,nm=jm===12?1:jm+1;
  monthStart=jalaliToIso(month+'/01');const nextStart=jalaliToIso(ny+'/'+String(nm).padStart(2,'0')+'/01');
  if(!monthStart||!nextStart){$('statementList').innerHTML='<div class="empty">ماه انتخاب‌شده معتبر نیست.</div>';return}
  const last=new Date(nextStart+'T12:00:00');last.setDate(last.getDate()-1);const monthEnd=last.toISOString().slice(0,10);asOf=monthEnd<todayIso()?monthEnd:todayIso();
 }
 const opening=money(openingBalances[account]);if(opening===null){$('statementList').innerHTML='<div class="danger">موجودی اول دوره نامعتبر یا خارج از محدوده امن است.</div>';return}
 const openingDate=openingDates[account]||'0000-00-00';if(openingDate<=asOf)events.push({date:openingDate,id:0,label:'موجودی اول دوره',amount:opening,kind:'opening',note:''});
 const accountLoans=loans.filter(l=>l&&l.account===account);if(accountLoans.some(l=>!['borrowed','lent'].includes(l.direction)||money(l.principal)===null||!validStatementDate(l.startDate)||(l.payments||[]).some(p=>!p||money(p.principal)===null||!validStatementDate(p.date))||(l.prepayments||[]).some(p=>!p||money(p.amount)===null||!validStatementDate(p.date))||l.settlement&&(money(l.settlement.principal)===null||!validStatementDate(l.settlement.date)))){$('statementList').innerHTML='<div class="danger">اطلاعات وام این حساب نامعتبر است؛ ابتدا ممیزی اطلاعات مالی را اجرا کن.</div>';return}
 accountLoans.forEach(l=>{const sign=l.direction==='borrowed'?1:-1,cutoff=l.settlement&&l.settlement.date<asOf?l.settlement.date:asOf;if(l.startDate>=openingDate&&l.startDate<=asOf)events.push({date:l.startDate,id:Number(l.id)+0.01,label:l.direction==='borrowed'?'دریافت اصل وام':'پرداخت اصل وام',amount:sign*money(l.principal),kind:'loan',note:l.title});(l.payments||[]).filter(p=>p.date>=openingDate&&p.date<=cutoff).forEach(p=>events.push({date:p.date,id:Number(l.id)+Number(p.number)/1000,label:l.direction==='borrowed'?'بازپرداخت اصل وام':'دریافت اصل طلب',amount:-sign*money(p.principal),kind:'loan',note:l.title+' · قسط '+p.number}));(l.prepayments||[]).filter(p=>p.date>=openingDate&&p.date<=cutoff).forEach(p=>events.push({date:p.date,id:Number(l.id)+Number(p.afterNumber||0)/1000+0.5,label:l.direction==='borrowed'?'پرداخت اضافه اصل وام':'افزایش اصل طلب',amount:-sign*money(p.amount),kind:'loan',note:l.title+' · پرداخت اضافه اصل'}));if(l.settlement&&l.settlement.date>=openingDate&&l.settlement.date<=asOf)events.push({date:l.settlement.date,id:Number(l.id)+0.9,label:'تسویه زودتر از موعد',amount:-sign*money(l.settlement.principal),kind:'loan',note:l.title})});
 const accountTransactions=items.filter(x=>(x.account||'نقدی')===account&&x.date>=openingDate&&x.date<=asOf);if(accountTransactions.some(x=>!x||!['income','expense'].includes(x.type)||money(x.amount)===null||money(x.amount)<=0||!validStatementDate(x.date))){$('statementList').innerHTML='<div class="danger">تراکنش نامعتبر در گردش این حساب وجود دارد.</div>';return}accountTransactions.forEach(x=>events.push({date:x.date,id:x.id,label:x.type==='income'?'درآمد':'هزینه',amount:(x.type==='income'?1:-1)*money(x.amount),kind:'tx',note:x.note||x.category}));
 const accountTransfers=transfers.filter(t=>t.date>=openingDate&&t.date<=asOf&&(t.from===account||t.to===account));if(accountTransfers.some(t=>!t||!t.from||!t.to||t.from===t.to||money(t.amount)===null||money(t.amount)<=0||!validStatementDate(t.date))){$('statementList').innerHTML='<div class="danger">انتقال نامعتبر در گردش این حساب وجود دارد.</div>';return}accountTransfers.forEach(t=>{const amount=money(t.amount);if(t.from===account)events.push({date:t.date,id:t.id+0.1,label:'انتقال به '+t.to,amount:-amount,kind:'transfer',note:t.note||''});if(t.to===account)events.push({date:t.date,id:t.id+0.2,label:'انتقال از '+t.from,amount,kind:'transfer',note:t.note||''})});
 events.sort((a,b)=>a.date.localeCompare(b.date)||a.id-b.id);
 let running=0;for(const event of events){running=safeSignedIntegerSum([running,event.amount]);if(running===null){$('statementList').innerHTML='<div class="danger">مانده گردش حساب به‌دلیل مبلغ نامعتبر یا سرریز عددی قابل محاسبه نیست. داده‌های این حساب را بررسی کن.</div>';return}event.balance=running}
 const periodOpening=month?safeSignedIntegerSum(events.filter(e=>e.date<monthStart).map(e=>e.amount)):(openingDate<=asOf?opening:0);if(periodOpening===null){$('statementList').innerHTML='<div class="danger">مانده ابتدای دوره خارج از محدوده محاسبات امن است.</div>';return}
 const filtered=events.filter(e=>e.kind!=='opening'&&(!month||e.date>=monthStart)).reverse();
 const rows=filtered.map(e=>'<div class="tx"><div style="min-width:0"><div class="tx-title">'+esc(e.label)+'</div><div class="tx-meta">'+esc(isoToJalali(e.date))+(e.note?' · '+esc(e.note):'')+'</div></div><div class="tx-right"><div class="amount '+(e.amount>=0?'income':'expense')+'">'+(e.amount>=0?'+':'−')+fmt(Math.abs(e.amount))+'</div><div class="tx-meta">مانده: '+fmt(e.balance)+'</div></div></div>').join('');
 $('statementList').innerHTML='<div class="metric-grid" style="margin:10px 0"><div class="metric"><small>'+(month?'موجودی ابتدای ماه':'موجودی اول دوره')+'</small><strong>'+fmt(periodOpening)+'</strong></div><div class="metric"><small>'+(month?'مانده پایان دوره':'مانده فعلی')+'</small><strong>'+fmt(running)+'</strong></div></div>'+(rows||'<div class="empty">برای این حساب در این بازه گردش ثبت نشده است.</div>');
}
$('statementAccount').addEventListener('change',renderStatement);
$('statementMonth').addEventListener('input',renderStatement);

$('recStart').value=todayJalali();$('recCategory').innerHTML=categories.map(c=>'<option>'+esc(c)+'</option>').join('');$('recAccount').innerHTML=accounts.map(a=>'<option>'+esc(a)+'</option>').join('');render();renderReminders();renderAccounts();renderStatement();renderBudgets();renderReport();renderTransfers();renderDebts();renderLoans();renderAssets();renderGoals();processRecurring();renderRecurring();

/* Narrow public adapter for Data IO; accounting state remains private to this closure. */
window.HesabyarCore=Object.freeze({
 getTransactions(){return cloneFinancialValue(items)},
 getCategories(){return categories.slice()},
 getAccounts(){return accounts.slice()},
 parseDate(value){const s=String(value??'').trim();if(/^\d{4}-\d{2}-\d{2}$/.test(s)){const d=new Date(s+'T12:00:00Z');return !Number.isNaN(d.getTime())&&d.toISOString().slice(0,10)===s?s:null}return jalaliToIso(s)},
 async applyTransactionImport(rows){
  if(!Array.isArray(rows)||!rows.length||rows.length>50000)throw Error('تعداد تراکنش‌های ورودی معتبر نیست.');
  if(window.HesabyarVault?.enabled&&typeof window.HesabyarVault.flush!=='function')throw Error('ذخیره‌سازی امن در دسترس نیست.');
  if(rows.some(r=>!r||typeof r!=='object'||Array.isArray(r)))throw Error('ساختار یکی از تراکنش‌های ورودی معتبر نیست.');
  const before=captureFinancialMemory(),startId=nextRecordId(items,rows.length),added=rows.map((r,i)=>({id:startId+i,type:r.type,amount:r.amount,date:r.date,category:String(r.category??'').trim(),account:String(r.account??'نقدی').trim(),note:String(r.note??'').trim()}));
  if(added.some(x=>{const d=typeof x.date==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(x.date)?new Date(x.date+'T12:00:00Z'):null;return !Number.isSafeInteger(x.id)||!['income','expense'].includes(x.type)||!Number.isSafeInteger(x.amount)||x.amount<=0||!d||Number.isNaN(d.getTime())||d.toISOString().slice(0,10)!==x.date||!x.category||x.category.length>100||!x.account||x.account.length>100||x.note.length>500}))throw Error('ساختار یکی از تراکنش‌های ورودی معتبر نیست.');
  const nextCategories=categories.slice(),nextAccounts=accounts.slice();added.forEach(x=>{if(!nextCategories.includes(x.category))nextCategories.push(x.category);if(!nextAccounts.includes(x.account))nextAccounts.push(x.account)});if(nextCategories.length>500||nextAccounts.length>100)throw Error('تعداد دسته‌بندی‌ها یا حساب‌های واردشده از سقف مجاز بیشتر است.');categories=nextCategories;accounts=nextAccounts;items=items.concat(added);if(!save([[CATKEY,categories],[ACCKEY,accounts]])){restoreFinancialMemory([],[],before);throw Error('ثبت تراکنش یا همگام‌سازی حسابداری ناموفق بود.')}
  try{if(window.HesabyarVault?.enabled)await window.HesabyarVault.flush()}catch(error){items=before.items;categories=before.categories;accounts=before.accounts;try{if(!save([[CATKEY,categories],[ACCKEY,accounts]]))throw Error('بازگردانی حافظه ناموفق بود.');if(window.HesabyarVault?.enabled)await window.HesabyarVault.flush()}catch(rollback){throw Error('ذخیره امن و بازگردانی هر دو ناموفق شدند؛ برنامه را نبند. '+(rollback.message||''))}throw Error('ذخیره پایدار انجام نشد و تراکنش‌های ورودی بازگردانده شدند. '+(error.message||''))}
  try{renderCategories();renderAccounts()}catch(renderError){console.warn('Data IO selectors refresh failed',renderError)}
  return {imported:added.length}
 }
});
