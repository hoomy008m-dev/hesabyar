if(window.top!==window.self){try{window.top.location=window.location.href}catch(e){document.documentElement.hidden=true}}
if ("serviceWorker" in navigator) { const registerHesabyarSW=()=>navigator.serviceWorker.register("./sw.js",{updateViaCache:"none"}).catch(()=>{}); if(document.readyState==="complete")registerHesabyarSW();else addEventListener("load",registerHesabyarSW,{once:true}); }
const PINKEY='hesabyar_security_pin_v1', INTERNALBACKUPKEY='hesabyar_internal_backups_v1';
let idleLockTimer=null;
const NETWORTH_HISTORY_KEY='hesabyar_networth_history_v1';
function captureNetWorthSnapshot(){try{if(typeof calculateNetWorth!=='function')return;const rawValue=calculateNetWorth();if(!Number.isSafeInteger(rawValue))return;const date=todayIso(),value=rawValue;let rows=[];try{rows=JSON.parse(localStorage.getItem(NETWORTH_HISTORY_KEY)||'[]');if(!Array.isArray(rows))rows=[]}catch(e){}const idx=rows.findIndex(x=>x.date===date),entry={date,value};if(idx>=0)rows[idx]=entry;else rows.push(entry);rows.sort((a,b)=>a.date.localeCompare(b.date));rows=rows.slice(-730);localStorage.setItem(NETWORTH_HISTORY_KEY,JSON.stringify(rows))}catch(e){console.warn('Net worth snapshot unavailable',e)}}
function renderNetWorthTrend(){const el=$('netWorthTrend');if(!el)return;let rows=[];try{rows=JSON.parse(localStorage.getItem(NETWORTH_HISTORY_KEY)||'[]')}catch(e){}if(!Array.isArray(rows)||!rows.length){el.innerHTML='<div class="empty">با ثبت snapshotهای روزانه، روند ارزش خالص دارایی در این بخش شکل می‌گیرد.</div>';return}const grouped={};rows.forEach(x=>{const k=x.date.slice(0,7);grouped[k]=x});const data=Object.values(grouped).slice(-12),min=Math.min(0,...data.map(x=>x.value)),max=Math.max(1,...data.map(x=>x.value)),range=max-min||1;el.innerHTML='<div style="display:grid;grid-template-columns:repeat('+data.length+',minmax(0,1fr));gap:6px;align-items:end">'+data.map(x=>'<div style="text-align:center;min-width:0"><div style="height:105px;display:flex;align-items:end;border-bottom:1px solid #334258"><div title="'+fmt(x.value)+' تومان" style="width:100%;height:'+Math.max(3,(x.value-min)/range*100)+'%;background:#d8b46a;border-radius:5px 5px 0 0"></div></div><div class="tx-meta" style="font-size:9px;margin-top:6px">'+esc(isoToJalali(x.date).slice(5))+'</div><div style="font-size:9px">'+fmt(x.value)+'</div></div>').join('')+'</div>'}
function readPinConfig(){try{return JSON.parse(localStorage.getItem(PINKEY)||'null')}catch(e){return null}}
async function pinDigest(pin,salt,iterations=150000){const enc=new TextEncoder(),key=await crypto.subtle.importKey('raw',enc.encode(pin),'PBKDF2',false,['deriveBits']);const bits=await crypto.subtle.deriveBits({name:'PBKDF2',salt:Uint8Array.from(atob(salt),c=>c.charCodeAt(0)),iterations,hash:'SHA-256'},key,256);return Array.from(new Uint8Array(bits)).map(x=>x.toString(16).padStart(2,'0')).join('')}
function randomSalt(){const a=crypto.getRandomValues(new Uint8Array(16));return btoa(String.fromCharCode(...a))}
function showLock(){if(window.HesabyarVault?.enabled)return;const el=$('securityLock');if(!el)return;const app=document.querySelector('body > .wrap');if(app){app.setAttribute('inert','');app.setAttribute('aria-hidden','true')}el.hidden=false;$('unlockPin').value='';$('lockError').textContent='';setTimeout(()=>$('unlockPin').focus(),80)}
function hideLock(){const el=$('securityLock');if(el)el.hidden=true;const app=document.querySelector('body > .wrap');if(app){app.removeAttribute('inert');app.removeAttribute('aria-hidden')}window.HesabyarVault?.clearStartupGrant?.();resetIdleLock()}
document.addEventListener('keydown',event=>{const el=$('securityLock');if(!el||el.hidden||event.key!=='Tab')return;const focusable=[...el.querySelectorAll('input:not([disabled]),button:not([disabled])')];if(!focusable.length)return;const first=focusable[0],last=focusable[focusable.length-1];if(event.shiftKey&&document.activeElement===first){event.preventDefault();last.focus()}else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first.focus()}});
function resetIdleLock(){clearTimeout(idleLockTimer);if(readPinConfig())idleLockTimer=setTimeout(showLock,5*60*1000)}
const PIN_ATTEMPT_KEY='hesabyar_pin_attempts_v1';
function pinAttemptState(){try{const x=JSON.parse(sessionStorage.getItem(PIN_ATTEMPT_KEY)||'null');return x&&Number.isSafeInteger(x.count)&&Number.isFinite(x.blockedUntil)?x:{count:0,blockedUntil:0}}catch(e){return {count:0,blockedUntil:0}}}
function pinLockRemaining(){return Math.max(0,pinAttemptState().blockedUntil-Date.now())}
function recordPinFailure(){const s=pinAttemptState();s.count++;s.blockedUntil=s.count>=5?Date.now()+Math.min(300000,1000*Math.pow(2,s.count-5)):0;try{sessionStorage.setItem(PIN_ATTEMPT_KEY,JSON.stringify(s))}catch(e){}return s}
function clearPinFailures(){try{sessionStorage.removeItem(PIN_ATTEMPT_KEY)}catch(e){}}
async function verifyPin(pin){const cfg=readPinConfig();if(!cfg||!crypto.subtle)return false;const rounds=Number.isSafeInteger(cfg.iterations)&&cfg.iterations>=100000&&cfg.iterations<=1000000?cfg.iterations:150000;const digest=await pinDigest(pin,cfg.salt,rounds);return digest===cfg.hash}
$('unlockForm').addEventListener('submit',async e=>{e.preventDefault();const remaining=pinLockRemaining();if(remaining>0){$('lockError').textContent='برای تلاش دوباره '+Math.ceil(remaining/1000)+' ثانیه صبر کن.';return}const pin=$('unlockPin').value;if(!/^\d{4,12}$/.test(pin)){$('lockError').textContent='رمز باید ۴ تا ۱۲ رقم باشد.';return}try{if(await verifyPin(pin)){clearPinFailures();hideLock()}else{const state=recordPinFailure(),wait=Math.ceil(Math.max(0,state.blockedUntil-Date.now())/1000);$('lockError').textContent=wait?'تلاش ناموفق زیاد است؛ '+wait+' ثانیه دیگر امتحان کن.':'رمز اشتباه است.';$('unlockPin').value='';$('unlockPin').focus()}}catch(err){$('lockError').textContent='امکان بررسی رمز وجود ندارد؛ مرورگر را به‌روز کن.'}});
$('setPinBtn').onclick=async()=>{if(!crypto.subtle)return alert('برای ذخیره امن رمز، مرورگر باید از Web Crypto در بستر HTTPS پشتیبانی کند.');const old=readPinConfig();if(old){const current=prompt('رمز فعلی را وارد کن:');if(current===null)return;if(!(await verifyPin(current)))return alert('رمز فعلی درست نیست.')}const pin=prompt('رمز جدید ۶ تا ۱۲ رقمی را وارد کن:');if(pin===null)return;if(!/^\d{6,12}$/.test(pin))return alert('برای امنیت بیشتر، رمز جدید باید حداقل ۶ رقم و حداکثر ۱۲ رقم باشد.');const confirmPin=prompt('رمز را دوباره وارد کن:');if(confirmPin!==pin)return alert('تکرار رمز مطابقت ندارد.');try{const salt=randomSalt(),iterations=310000,hash=await pinDigest(pin,salt,iterations);localStorage.setItem(PINKEY,JSON.stringify({salt,hash,iterations,updatedAt:new Date().toISOString()}));renderSecurity();resetIdleLock();alert('رمز برنامه فعال شد. از این پس پس از ۵ دقیقه بی‌کاری یا خروج از برنامه قفل می‌شود.')}catch(err){alert('ذخیره رمز انجام نشد: '+err.message)}};
$('lockNowBtn').onclick=()=>{if(!readPinConfig())return alert('ابتدا رمز برنامه را فعال کن.');showLock()};
function collectLocalSnapshot(){const data={};for(let i=0;i<localStorage.length;i++){const k=localStorage.key(i);if(k&&k.startsWith('hesabyar_')&&k!==PINKEY&&k!==INTERNALBACKUPKEY)data[k]=localStorage.getItem(k)}return data}
function createInternalBackup(reason='ذخیره خودکار'){try{const data=collectLocalSnapshot();if(!Object.keys(data).length)return true;let list=[];try{list=JSON.parse(localStorage.getItem(INTERNALBACKUPKEY)||'[]');if(!Array.isArray(list))list=[]}catch(e){}if(list[0]&&JSON.stringify(list[0].keys)===JSON.stringify(data))return true;list.unshift({id:nextRecordId(list),createdAt:new Date().toISOString(),reason,keys:data});list=list.slice(0,10);localStorage.setItem(INTERNALBACKUPKEY,JSON.stringify(list));renderInternalBackups();return true}catch(e){console.warn('Internal backup unavailable',e);return false}}
async function restoreInternalBackup(id){
 let list=[];try{list=JSON.parse(localStorage.getItem(INTERNALBACKUPKEY)||'[]')}catch(e){}
 if(!Array.isArray(list))return alert('فهرست نسخه‌های داخلی خراب است؛ اطلاعات فعلی تغییری نکردند.');
 const item=list.find(x=>Number(x.id)===Number(id));
 if(!item||!item.keys||typeof item.keys!=='object'||Array.isArray(item.keys))return alert('نسخه داخلی انتخاب‌شده معتبر نیست.');
 const target=item.keys,entries=Object.entries(target);
 if(!entries.length||entries.length>500||entries.some(([k,v])=>typeof k!=='string'||!k.startsWith('hesabyar_')||k===PINKEY||k===INTERNALBACKUPKEY||typeof v!=='string'))return alert('ساختار نسخه داخلی معتبر نیست.');
 try{for(const [,v] of entries)JSON.parse(v)}catch(e){return alert('یکی از بخش‌های نسخه داخلی ناقص یا خراب است؛ اطلاعات فعلی دست‌نخورده باقی ماند.')}
 if(!confirm('این نسخه جایگزین اطلاعات فعلی شود؟ ابتدا یک نسخه داخلی از وضعیت فعلی نگه‌داری می‌شود.'))return;
 const before=collectLocalSnapshot();
 try{
  if(createInternalBackup('پیش از بازیابی')===false)throw Error('ساخت نسخه پشتیبان پیش از بازیابی ناموفق بود؛ اطلاعات فعلی تغییری نکردند.');
  for(const k of Object.keys(before))if(!Object.prototype.hasOwnProperty.call(target,k))localStorage.removeItem(k);
  for(const [k,v] of entries)localStorage.setItem(k,v);
  await window.HesabyarVault?.flush?.();
  alert('نسخه داخلی با موفقیت بازیابی شد؛ برنامه دوباره بارگذاری می‌شود.');
  location.reload();
 }catch(e){
  try{
   const current=collectLocalSnapshot();
   for(const k of Object.keys(current))if(!Object.prototype.hasOwnProperty.call(before,k))localStorage.removeItem(k);
   for(const [k,v] of Object.entries(before))localStorage.setItem(k,v);
   await window.HesabyarVault?.flush?.();
  }catch(rollbackError){console.error('Internal backup rollback failed',rollbackError);return alert('بازیابی و بازگردانی خودکار هر دو ناموفق بودند. برنامه را نبند و از نسخه پشتیبان مستقل استفاده کن. خطای بازیابی: '+(e.message||'')+' · خطای بازگردانی: '+(rollbackError.message||''))}
  alert('بازیابی انجام نشد؛ وضعیت قبلی با موفقیت بازگردانده شد: '+(e.message||'خطای ذخیره‌سازی'));
 }
}
function renderInternalBackups(){const el=$('internalBackupList');if(!el)return;let list=[];try{list=JSON.parse(localStorage.getItem(INTERNALBACKUPKEY)||'[]')}catch(e){}el.innerHTML=list.length?list.map(x=>'<div class="tx"><div><div class="tx-title">'+esc(x.reason||'پشتیبان')+'</div><div class="tx-meta">'+esc(new Date(x.createdAt).toLocaleString('fa-IR'))+' · '+Object.keys(x.keys||{}).length+' بخش داده</div></div><button class="smallbtn" type="button" data-restore-internal="'+esc(x.id)+'">بازیابی</button></div>').join(''):'<div class="empty">هنوز نسخه داخلی ساخته نشده است.</div>';el.querySelectorAll('[data-restore-internal]').forEach(b=>b.onclick=()=>restoreInternalBackup(Number(b.dataset.restoreInternal)))}
function renderSecurity(){const cfg=readPinConfig();const deviceMode=!!window.HesabyarVault?.enabled;$('pinStatus').textContent=deviceMode?'ورود بدون رمز فعال است؛ کلید رمزگشایی فقط در حافظه امن همین مرورگر ذخیره شده. قفل آیفون را فعال نگه دار.':(cfg?'رمز برنامه فعال است.':'رمز برنامه غیرفعال است.');['setPinBtn','lockNowBtn','disablePinBtn'].forEach(id=>{const el=$(id);if(el){el.hidden=deviceMode;el.disabled=deviceMode||(!cfg&&id==='disablePinBtn')}});renderInternalBackups()}
$('disablePinBtn').onclick=async()=>{const cfg=readPinConfig();if(!cfg)return alert('رمز برنامه فعال نیست.');const current=prompt('برای غیرفعال‌سازی، رمز فعلی را وارد کن:');if(current===null)return;try{if(!(await verifyPin(current)))return alert('رمز فعلی درست نیست.');if(!confirm('قفل برنامه غیرفعال شود؟ اطلاعات مالی همچنان روی همین دستگاه ذخیره می‌ماند.'))return;localStorage.removeItem(PINKEY);clearTimeout(idleLockTimer);$('securityLock').hidden=true;renderSecurity();alert('قفل برنامه غیرفعال شد.')}catch(e){alert('بررسی رمز ناموفق بود.')}};
$('backupNowBtn').onclick=()=>{createInternalBackup('پشتیبان دستی');renderInternalBackups();alert('نسخه داخلی ذخیره شد. برای انتقال به دستگاه دیگر، فایل پشتیبان را هم دریافت کن.')};
// هر تغییر در کلیدهای داده حساب‌یار، پس از پایان موج ذخیره‌سازی یک snapshot می‌سازد.
if(!window.__hesabyarBackupHook){window.__hesabyarBackupHook=true;const originalSetItem=Storage.prototype.setItem;Storage.prototype.setItem=function(key,value){const watched=this===localStorage&&typeof key==='string'&&key.startsWith('hesabyar_');const previous=watched?this.getItem(key):null;const result=originalSetItem.call(this,key,value);if(watched&&previous!==String(value)&&typeof key==='string'&&key.startsWith('hesabyar_')&&key!==PINKEY&&key!==INTERNALBACKUPKEY&&key!==NETWORTH_HISTORY_KEY){clearTimeout(window.__hesabyarBackupTimer);window.__hesabyarBackupTimer=setTimeout(runPendingAutoBackup,1200)}return result}}
function runPendingAutoBackup(){clearTimeout(window.__hesabyarBackupTimer);window.__hesabyarBackupTimer=null;captureNetWorthSnapshot();createInternalBackup('پشتیبان خودکار پس از تغییر اطلاعات');if(typeof renderAnalytics==='function')renderAnalytics()}
// Startup writes schedule a delayed automatic backup; run it before the app reports ready so an idle tab is never left with unsaved derived data.
window.HesabyarAutoBackup=Object.freeze({flushPending(){if(window.__hesabyarBackupTimer)runPendingAutoBackup()}});
['pointerdown','keydown','touchstart','scroll'].forEach(ev=>document.addEventListener(ev,resetIdleLock,{passive:true}));
document.addEventListener('visibilitychange',()=>{if(document.hidden&&readPinConfig())showLock();else resetIdleLock()});
window.addEventListener('pagehide',()=>{createInternalBackup('پیش از خروج');window.HesabyarVault?.flush?.().catch(()=>{})});
setInterval(()=>createInternalBackup('پشتیبان دوره‌ای'),15*60*1000);
renderSecurity();captureNetWorthSnapshot();createInternalBackup('شروع نشست');if(readPinConfig()&&!window.HesabyarVault?.enabled)showLock();else{window.HesabyarVault?.clearStartupGrant?.();resetIdleLock()}


/* Double-entry accounting: standalone, balanced vouchers */
const ACCOUNT_TYPE_LABEL={asset:'دارایی',liability:'بدهی',equity:'حقوق مالکانه',revenue:'درآمد',expense:'هزینه'};
function journalMoney(n){return Number.isSafeInteger(Number(n))&&Number(n)>=0?Number(n):0}
function journalTotal(rows,key){let total=0;for(const row of rows){const amount=Number(row&&row[key]);if(!Number.isSafeInteger(amount)||amount<0||!Number.isSafeInteger(total+amount))return null;total+=amount}return total}
function journalSignedTotal(values){let total=0;for(const value of values){const amount=Number(value);if(!Number.isSafeInteger(amount)||!Number.isSafeInteger(total+amount))return null;total+=amount}return total}
function isOperationalCashAccount(account){return !!account&&(String(account.sourceKey||'').startsWith('cash:')||(['1001','1002'].includes(String(account.code))&&account.type==='asset'))}
function journalAccountOptions(selected,manual=false){return chartAccounts.map(a=>{const cash=manual&&isOperationalCashAccount(a),disabled=cash&&String(a.code)!==String(selected);return '<option value="'+esc(a.code)+'" '+(a.code===selected?'selected':'')+' '+(disabled?'disabled':'')+'>'+esc(a.code+' · '+a.name+(cash?' · ثبت از مسیر تراکنش/انتقال':''))+'</option>'}).join('')}
function journalDimensionOptions(key,selected){let choices=[];try{const rows=JSON.parse(localStorage.getItem(key)||'[]');if(Array.isArray(rows))choices=rows.filter(x=>x&&x.active!==false)}catch(error){choices=[]}return '<option value="">بدون تخصیص</option>'+choices.map(x=>'<option value="'+esc(String(x.id))+'" '+(String(x.id)===String(selected||'')?'selected':'')+'>'+esc((x.code?x.code+' · ':'')+x.name)+'</option>').join('')}
function addJournalLine(accountCode,dimensions={}){const host=$('journalLines'),row=document.createElement('div'),defaultAccount=chartAccounts.find(a=>!isOperationalCashAccount(a))||chartAccounts[0];row.className='journal-line';row.innerHTML='<select class="j-account" aria-label="حساب">'+journalAccountOptions(accountCode||defaultAccount.code,true)+'</select><input class="j-debit" type="text" data-number-format autocomplete="off" min="0" step="1" inputmode="numeric" placeholder="بدهکار"><input class="j-credit" type="text" data-number-format autocomplete="off" min="0" step="1" inputmode="numeric" placeholder="بستانکار"><button class="smallbtn danger j-remove" type="button" aria-label="حذف ردیف">✕</button><div class="j-dimensions" style="grid-column:1/-1;display:grid;grid-template-columns:1fr 1fr;gap:6px"><select class="j-cost-center" aria-label="مرکز هزینه">'+journalDimensionOptions('hesabyar_business_cost_centers_v1',dimensions.costCenterId)+'</select><select class="j-project" aria-label="پروژه">'+journalDimensionOptions('hesabyar_business_projects_v1',dimensions.projectId)+'</select></div>';host.appendChild(row);row.querySelectorAll('input,select').forEach(x=>x.addEventListener('input',updateJournalTotals));row.querySelector('.j-remove').onclick=()=>{if(host.children.length<=2)return alert('سند باید حداقل دو ردیف داشته باشد.');row.remove();updateJournalTotals()};updateJournalTotals()}
function updateJournalTotals(){const rows=[...document.querySelectorAll('.journal-line')].map(r=>({debit:r.querySelector('.j-debit').value||0,credit:r.querySelector('.j-credit').value||0})),d=journalTotal(rows,'debit'),c=journalTotal(rows,'credit'),valid=d!==null&&c!==null;$('journalTotals').textContent=valid?'بدهکار: '+fmt(d)+' · بستانکار: '+fmt(c)+(d===c&&d>0?' · متوازن':' · نامتوازن'):'مبلغ یا جمع ردیف‌ها از محدوده عدد صحیح امن خارج است.';$('journalTotals').className=valid&&d===c&&d>0?'split-total-ok':'danger'}
function journalBalances(){const map={};chartAccounts.forEach(a=>map[a.code]={account:a,debits:[],credits:[]});journalEntries.forEach(v=>(v.lines||[]).forEach(l=>{if(!map[l.accountCode])return;map[l.accountCode].debits.push(Number(l.debit||0));map[l.accountCode].credits.push(Number(l.credit||0))}));return Object.values(map).map(x=>({...x,debit:journalTotal(x.debits.map(amount=>({amount})),'amount'),credit:journalTotal(x.credits.map(amount=>({amount})),'amount')}))}

/* Build journal vouchers from existing financial records. Generated vouchers are rebuilt idempotently. */
function accountingEnsureAccount(sourceKey,name,type,rangeStart){
 let found=chartAccounts.find(a=>a.sourceKey===sourceKey);
 if(found){if(found.name!==name||found.type!==type){found.name=name;found.type=type}return found.code}
 const preferred=chartAccounts.find(a=>String(a.code)===String(rangeStart)&&a.type===type&&!a.sourceKey),defaultNames={'cash:نقدی':'صندوق نقدی','system:equity':'سرمایه','system:receivable':'حساب‌های دریافتنی','system:payable':'حساب‌های پرداختنی','system:loan-payable':'تسهیلات و وام','system:fixed-assets':'دارایی ثابت'};if(preferred&&(preferred.name===name||preferred.name===defaultNames[sourceKey]||(String(rangeStart)==='1002'&&preferred.name==='بانک'&&String(sourceKey).startsWith('cash:')))){preferred.name=name;preferred.sourceKey=sourceKey;return preferred.code}
 const codeSet=new Set(chartAccounts.map(a=>String(a.code)));let code=rangeStart;while(codeSet.has(String(code)))code++;
 chartAccounts.push({code:String(code),name,type,sourceKey});return String(code)
}
function accountingCashCode(name){const base=name==='نقدی'?1001:(/بانک/.test(name)?1002:1010);return accountingEnsureAccount('cash:'+name,'نقد و بانک · '+name,'asset',base)}
function accountingCategoryCode(type,category){const income=type==='income';return accountingEnsureAccount('category:'+(income?'income':'expense')+':'+category,(income?'درآمد · ':'هزینه · ')+category,income?'revenue':'expense',income?4200:5200)}
function accountingSystemCode(key,name,type,base){return accountingEnsureAccount(key,name,type,base)}
function accountingValidIsoDate(value){if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value))return false;const date=new Date(value+'T12:00:00');return Number.isFinite(date.getTime())&&date.toISOString().slice(0,10)===value}
function accountingEffectiveHistory(history,asOf=todayIso()){
 return (Array.isArray(history)?history:[]).filter(x=>x&&accountingValidIsoDate(x.date)&&x.date<=asOf&&Number.isFinite(Number(x.value))).sort((a,b)=>a.date.localeCompare(b.date));
}
function accountingCurrentValue(currentValue,history,asOf=todayIso()){
 const rows=Array.isArray(history)?history:[];
 const hasFuture=rows.some(x=>x&&/^\d{4}-\d{2}-\d{2}$/.test(x.date)&&x.date>asOf&&Number.isFinite(Number(x.value)));
 const effective=accountingEffectiveHistory(rows,asOf);
 return hasFuture&&effective.length?Math.round(Number(effective[effective.length-1].value)||0):Math.round(Number(currentValue)||0);
}
function accountingNormalizeHistory(history,fallbackDate,fallbackValue,label='سابقه مالی'){
 if(!Number.isSafeInteger(Number(fallbackValue))||Number(fallbackValue)<0)throw Error(label+' دارای مبلغ فعلی نامعتبر است؛ سابقه قبلی حفظ شد.');
 if(!Array.isArray(history)||!history.length){if(!accountingValidIsoDate(fallbackDate))throw Error(label+' دارای تاریخ اولیه نامعتبر است؛ سابقه قبلی حفظ شد.');return [{date:fallbackDate,value:Number(fallbackValue),note:'ثبت اولیه'}]}
 if(history.some(row=>!row||!accountingValidIsoDate(row.date)||!Number.isSafeInteger(Number(row.value))||Number(row.value)<0))throw Error(label+' دارای ردیف تاریخ یا مبلغ نامعتبر است؛ برای جلوگیری از حذف سابقه، همگام‌سازی متوقف شد.');
 return history.map(row=>({...row,value:Number(row.value)})).sort((a,b)=>a.date.localeCompare(b.date));
}
function accountingGeneratedVoucherId(index){return Number.isSafeInteger(index)&&index>=0&&index<Number.MAX_SAFE_INTEGER?-(index+1):null}

function accountingValidateBalanceRecords(rows,label){
 if(!Array.isArray(rows))throw Error('فهرست '+label+' معتبر نیست؛ همگام‌سازی دفتر کل متوقف شد.');
 const ids=new Set();
 for(const row of rows){
  if(!row||typeof row!=='object'||Array.isArray(row)||!Number.isSafeInteger(row.id)||ids.has(row.id)||typeof row.title!=='string'||!row.title.trim())throw Error('شناسه یا عنوان یکی از رکوردهای '+label+' نامعتبر یا تکراری است؛ سابقه مالی حفظ شد.');
  ids.add(row.id);
  if((typeof row.value!=='number'&&typeof row.value!=='string')||typeof row.value==='string'&&!row.value.trim()||!Number.isSafeInteger(Number(row.value))||Number(row.value)<0)throw Error('مبلغ یکی از رکوردهای '+label+' معتبر نیست؛ سابقه مالی حفظ شد.');
  if(row.createdAt!==undefined&&!accountingValidIsoDate(row.createdAt))throw Error('تاریخ ثبت یکی از رکوردهای '+label+' معتبر نیست؛ سابقه مالی حفظ شد.');
  if(row.disposal!==undefined&&(!row.disposal||typeof row.disposal!=='object'||Array.isArray(row.disposal)||!accountingValidIsoDate(row.disposal.date)||!Number.isSafeInteger(Number(row.disposal.proceeds))||Number(row.disposal.proceeds)<0||typeof row.disposal.account!=='string'||!row.disposal.account.trim()))throw Error('اطلاعات خروج یکی از دارایی‌ها نامعتبر است؛ سند حسابداری ساخته نشد.');
  if(row.history!==undefined){
   if(!Array.isArray(row.history))throw Error('ساختار تاریخچه یکی از رکوردهای '+label+' معتبر نیست؛ سابقه مالی حفظ شد.');
   for(const entry of row.history){
    if(!entry||typeof entry!=='object'||Array.isArray(entry)||!accountingValidIsoDate(entry.date)||(typeof entry.value!=='number'&&typeof entry.value!=='string')||typeof entry.value==='string'&&!entry.value.trim()||!Number.isSafeInteger(Number(entry.value))||Number(entry.value)<0)throw Error('تاریخچه یکی از رکوردهای '+label+' دارای تاریخ یا مبلغ نامعتبر است؛ سابقه مالی حفظ شد.');
   }
  }
 }
 return true;
}

function syncAccountingSourcesInternal(){
 if(typeof chartAccounts==='undefined'||typeof journalEntries==='undefined')return;
 const asOf=todayIso();
 const validDate=value=>typeof value==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(value)&&(()=>{const d=new Date(value+'T12:00:00');return Number.isFinite(d.getTime())&&d.toISOString().slice(0,10)===value})();
 if(!Array.isArray(items)||items.some(t=>!t||!['income','expense'].includes(t.type)||!Number.isSafeInteger(Number(t.amount))||Number(t.amount)<=0||!validDate(t.date)))throw Error('تراکنش نامعتبر در اطلاعات پایه وجود دارد؛ ابتدا تاریخ، نوع و مبلغ تراکنش را اصلاح کن.');
 if(!Array.isArray(transfers)||transfers.some(t=>!t||!t.from||!t.to||t.from===t.to||!Number.isSafeInteger(Number(t.amount))||Number(t.amount)<=0||!validDate(t.date)))throw Error('انتقال وجه نامعتبر در اطلاعات پایه وجود دارد؛ همگام‌سازی دفتر کل متوقف شد.');
 if(!openingBalances||typeof openingBalances!=='object'||Array.isArray(openingBalances)||Object.values(openingBalances).some(v=>!Number.isSafeInteger(Number(v))))throw Error('یکی از مانده‌های افتتاحیه عدد صحیح امن نیست؛ همگام‌سازی متوقف شد.');
 if(!Array.isArray(debts)||debts.some(d=>!d||!['receivable','payable'].includes(d.type)||!Number.isSafeInteger(Number(d.amount))||Number(d.amount)<=0||!Number.isSafeInteger(Number(d.paid||0))||Number(d.paid||0)<0||Number(d.paid||0)>Number(d.amount)))throw Error('پرونده طلب یا بدهی نامعتبر است؛ مبلغ اصل و پرداخت‌شده را اصلاح کن.');
 if(!Array.isArray(accounts)||!accounts.length||accounts.some(a=>typeof a!=='string'||!a.trim())||new Set(accounts).size!==accounts.length)throw Error('فهرست حساب‌ها نامعتبر است؛ همگام‌سازی حسابداری متوقف شد.');
 if(items.some(t=>!accounts.includes(t.account||'نقدی')))throw Error('تراکنشی به حساب ناموجود متصل است؛ ابتدا حساب مرتبط را اصلاح کن.');
 if(transfers.some(t=>!accounts.includes(t.from)||!accounts.includes(t.to)))throw Error('انتقالی به حساب ناموجود متصل است؛ ابتدا حساب مبدأ و مقصد را اصلاح کن.');
 if(debts.some(d=>d.account!==undefined&&d.account!==null&&!accounts.includes(d.account)||d.createdAt&&!validDate(d.createdAt)))throw Error('طلب یا بدهی به حساب ناموجود یا تاریخ نامعتبر متصل است.');
 if(!Array.isArray(loans)||loans.some(l=>{if(!l||!['borrowed','lent'].includes(l.direction)||!accounts.includes(l.account)||!Number.isSafeInteger(Number(l.principal))||Number(l.principal)<=0||!Number.isFinite(Number(l.annualRate))||Number(l.annualRate)<0||Number(l.annualRate)>100||!Number.isInteger(Number(l.months))||Number(l.months)<1||Number(l.months)>600||!validDate(l.startDate)||!Array.isArray(l.payments||[])||!Array.isArray(l.prepayments||[])||l.fee!==undefined&&(!Number.isSafeInteger(Number(l.fee))||Number(l.fee)<0))return true;const payments=l.payments||[],prepayments=l.prepayments||[];if(payments.some(p=>!p||!Number.isInteger(Number(p.number))||Number(p.number)<1||Number(p.number)>Number(l.months)||!validDate(p.date)||p.date<l.startDate||!Number.isSafeInteger(Number(p.principal))||Number(p.principal)<0||!Number.isSafeInteger(Number(p.interest))||Number(p.interest)<0||!Number.isSafeInteger(Number(p.amount))||Number(p.amount)<=0||Number(p.amount)!==Number(p.principal)+Number(p.interest)))return true;if(prepayments.some(p=>!p||!validDate(p.date)||p.date<l.startDate||!Number.isSafeInteger(Number(p.amount))||Number(p.amount)<=0||!Number.isInteger(Number(p.afterNumber))||Number(p.afterNumber)<0||Number(p.afterNumber)>=Number(l.months)))return true;return typeof loanOutstanding==='function'&&loanOutstanding(l,asOf)===null}))throw Error('جزئیات وام، پرداخت قسط، پیش‌پرداخت یا تسویه نامعتبر است؛ سند حسابداری ساخته نشد.');
 accountingValidateBalanceRecords(assets,'دارایی‌ها');
 if(assets.some(a=>a.disposal&&(a.disposal.date<(a.createdAt||'0000-01-01')||a.disposal.date>asOf||!accounts.includes(a.disposal.account)||(a.history||[]).some(h=>h.date>a.disposal.date&&h.type!=='custody'))))throw Error('تاریخ، حساب یا تاریخچهٔ خروج یکی از دارایی‌ها نامعتبر است؛ سند حسابداری ساخته نشد.');
 accountingValidateBalanceRecords(liabilities,'بدهی‌های بلندمدت');

 const generated=[];
 const add=(key,date,description,lines,reference)=>{
  if(typeof key!=='string'||!key||typeof date!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(date)||!accountingValidIsoDate(date)||!Array.isArray(lines)||lines.length<2)throw Error('ساخت سند خودکار نامعتبر است: '+String(key||'بدون شناسه'));
  const normalized=lines.map(x=>{
   const debit= x&&x.debit!==undefined ? Number(x.debit) : 0;
   const credit= x&&x.credit!==undefined ? Number(x.credit) : 0;
   const accountCode=String(x&&x.accountCode);
   const accountExists=chartAccounts.some(a=>String(a.code)===accountCode);
   if(!accountExists||!Number.isSafeInteger(debit)||!Number.isSafeInteger(credit)||debit<0||credit<0||(debit>0&&credit>0)){
    const detail={accountCode,debit,credit,accountExists,knownCodes:chartAccounts.map(a=>String(a.code))};
    console.error('Hesabyar invalid generated journal line',key,detail);
    throw Error('ردیف نامعتبر در سند خودکار '+key+'؛ حساب یا مبلغ نیازمند اصلاح است.');
   }
   return {accountCode,debit,credit};
  });
  const balancedLines=normalized.filter(line=>line.debit!==0||line.credit!==0);
  const debit=journalTotal(balancedLines,'debit'),credit=journalTotal(balancedLines,'credit');
  if(debit===null||credit===null||debit<=0||debit!==credit)throw Error('سند خودکار '+key+' متوازن نیست یا مبلغ آن از محدوده امن خارج شده است؛ همگام‌سازی متوقف شد.');
  generated.push({id:accountingGeneratedVoucherId(generated.length),date,description,reference:reference||'',sourceKey:key,lines:balancedLines});
 };
 const cash=name=>accountingCashCode(name||'نقدی');
 const equity=accountingSystemCode('system:equity','سرمایه و مانده افتتاحیه','equity',3001);
 const receivable=accountingSystemCode('system:receivable','مطالبات اشخاص','asset',1101);
 const payable=accountingSystemCode('system:payable','بدهی به اشخاص','liability',2001);
 const loanReceivable=accountingSystemCode('system:loan-receivable','وام‌های پرداختی','asset',1110);
 const loanPayable=accountingSystemCode('system:loan-payable','وام‌های دریافتی','liability',2101);
 const fixedAsset=accountingSystemCode('system:fixed-assets','دارایی‌های غیرنقدی','asset',1201);
 const longLiability=accountingSystemCode('system:long-liabilities','بدهی‌های بلندمدت','liability',2201);
 const interestExpense=accountingSystemCode('system:loan-interest-expense','هزینه سود تسهیلات','expense',5300);
 const interestIncome=accountingSystemCode('system:loan-interest-income','درآمد سود تسهیلات','revenue',4300);
 const accumulatedDepreciation=accountingSystemCode('system:accumulated-depreciation','استهلاک انباشته دارایی ثابت','asset',1291);
 const depreciationExpense=accountingSystemCode('system:depreciation-expense','هزینه استهلاک','expense',5201);
 let openingDatesChanged=false;Object.entries(openingBalances||{}).forEach(([name,value])=>{if(!openingDates[name]){openingDates[name]=todayIso();openingDatesChanged=true}const amount=Math.round(Number(value)||0);if(!amount)return;const c=cash(name);add('opening:'+name,openingDates[name],'مانده افتتاحیه · '+name,amount>0?[{accountCode:c,debit:amount},{accountCode:equity,credit:amount}]:[{accountCode:equity,debit:-amount},{accountCode:c,credit:-amount}])});
 (items||[]).forEach(t=>{
  if(t.debtId!==undefined&&t.debtId!==null)return;
  if(t.loanId&&!t.loanFee)return;
  const amount=Math.round(Number(t.amount)||0);if(amount<=0)return;
  const c=cash(t.account||'نقدی'),category=accountingCategoryCode(t.type,t.category||'سایر');
  if(t.type==='income')add('tx:'+t.id,t.date,'درآمد · '+(t.category||'سایر'),[{accountCode:c,debit:amount},{accountCode:category,credit:amount}],String(t.id));
  else if(t.type==='expense')add('tx:'+t.id,t.date,'هزینه · '+(t.category||'سایر'),[{accountCode:category,debit:amount},{accountCode:c,credit:amount}],String(t.id));
 });
 (transfers||[]).forEach(t=>{const amount=Math.round(Number(t.amount)||0);if(amount>0)add('transfer:'+t.id,t.date,'انتقال وجه · '+t.from+' ← '+t.to,[{accountCode:cash(t.to),debit:amount},{accountCode:cash(t.from),credit:amount}],String(t.id))});
 (debts||[]).forEach(d=>{
  if(!d.createdAt){const stamp=Number(d.id),dt=Number.isFinite(stamp)&&stamp>100000000000?new Date(stamp):new Date();d.createdAt=dt.getFullYear()+'-'+String(dt.getMonth()+1).padStart(2,'0')+'-'+String(dt.getDate()).padStart(2,'0')}
  const historical=Number(d.basePaid!==undefined?d.basePaid:(!items.some(t=>Number(t.debtId)===Number(d.id))?d.paid||0:0));
  const opening=Math.max(0,Math.round(Number(d.amount||0)-historical));
  if(opening>0)add('debt-open:'+d.id,d.createdAt,'مانده اولیه '+(d.type==='payable'?'بدهی ':'طلب ')+d.person,d.type==='payable'?[{accountCode:equity,debit:opening},{accountCode:payable,credit:opening}]:[{accountCode:receivable,debit:opening},{accountCode:equity,credit:opening}]);
  (items||[]).filter(t=>Number(t.debtId)===Number(d.id)).forEach(t=>{const amount=Math.round(Number(t.amount)||0);if(amount<=0)return;const c=cash(t.account||d.account||'نقدی');if(d.type==='payable')add('debt-settle:'+t.id,t.date,'تسویه بدهی · '+d.person,[{accountCode:payable,debit:amount},{accountCode:c,credit:amount}],String(t.id));else add('debt-settle:'+t.id,t.date,'وصول طلب · '+d.person,[{accountCode:c,debit:amount},{accountCode:receivable,credit:amount}],String(t.id))});
 });
 (loans||[]).forEach(l=>{
  const amount=Math.round(Number(l.principal)||0);if(amount<=0)return;const c=cash(l.account||'نقدی'),borrowed=l.direction==='borrowed';
  add('loan-open:'+l.id,l.startDate,'اصل '+(borrowed?'وام دریافتی ':'وام پرداختی ')+l.title,borrowed?[{accountCode:c,debit:amount},{accountCode:loanPayable,credit:amount}]:[{accountCode:loanReceivable,debit:amount},{accountCode:c,credit:amount}],String(l.id));
  (l.payments||[]).forEach((p,index)=>{const paid=Math.round(Number(p.amount)||((Number(p.principal)||0)+(Number(p.interest)||0))),interest=Math.min(paid,Math.max(0,Math.round(Number(p.interest)||0))),principal=Math.max(0,paid-interest);if(paid<=0)return;const lines=borrowed?[{accountCode:loanPayable,debit:principal},{accountCode:interestExpense,debit:interest},{accountCode:c,credit:paid}]:[{accountCode:c,debit:paid},{accountCode:loanReceivable,credit:principal},{accountCode:interestIncome,credit:interest}];add('loan-payment:'+esc(l.id)+':'+esc(p.id==null?index:p.id),p.date,'پرداخت قسط '+p.number+' · '+l.title,lines,String(l.id)+' / '+String(p.number))});
  (l.prepayments||[]).forEach((p,index)=>{const n=Math.round(Number(p.amount)||0);if(n>0)add('loan-prepay:'+esc(l.id)+':'+(p.id==null?index:p.id),p.date,'پرداخت اضافه اصل · '+l.title,borrowed?[{accountCode:loanPayable,debit:n},{accountCode:c,credit:n}]:[{accountCode:c,debit:n},{accountCode:loanReceivable,credit:n}])});
  if(l.settlement){const n=Math.round(Number(l.settlement.principal)||0);if(n>0)add('loan-settlement:'+l.id,l.settlement.date,'تسویه اصل وام · '+l.title,borrowed?[{accountCode:loanPayable,debit:n},{accountCode:c,credit:n}]:[{accountCode:c,debit:n},{accountCode:loanReceivable,credit:n}])}
 });
 (accounts||[]).forEach(name=>{
  const openingDate=openingDates[name]||'0000-01-01',accountCode=String(cash(name));
  if(!accountingValidIsoDate(openingDate))throw Error('تاریخ افتتاحیه حساب '+name+' معتبر نیست؛ همگام‌سازی دفتر کل متوقف شد.');
  const priorLines=generated.filter(v=>v.date<openingDate).flatMap(v=>v.lines||[]).filter(line=>String(line.accountCode)===accountCode);
  const priorBalance=journalSignedTotal(priorLines.map(line=>Number(line.debit||0)-Number(line.credit||0)));
  if(priorBalance===null)throw Error('گردش پیش از تاریخ افتتاحیه حساب '+name+' از محدوده امن خارج است؛ همگام‌سازی متوقف شد.');
  const adjustment=-priorBalance;
  if(!adjustment)return;
  add('opening-history:'+name,openingDate,'تعدیل گردش پیش از افتتاحیه · '+name,adjustment>0?[{accountCode,debit:adjustment},{accountCode:equity,credit:adjustment}]:[{accountCode:equity,debit:-adjustment},{accountCode,credit:-adjustment}]);
 });
 let assetsChanged=false;
 (assets||[]).forEach(a=>{
  if(!a.createdAt){a.createdAt=(a.history&&a.history[0]&&accountingValidIsoDate(a.history[0].date)?a.history[0].date:asOf);assetsChanged=true}
  const oldHistory=JSON.stringify(a.history);a.history=accountingNormalizeHistory(a.history,a.createdAt,a.value,'دارایی '+String(a.title||a.id));if(JSON.stringify(a.history)!==oldHistory)assetsChanged=true
  const assetAsOf=a.disposal?a.disposal.date:asOf;
  const effectiveHistory=accountingEffectiveHistory(a.history,assetAsOf);if(!effectiveHistory.length)return;
  const effectiveAssetHistory=a.disposal?accountingEffectiveHistory(a.history,a.disposal.date):effectiveHistory;if(!effectiveAssetHistory.length)return;
  let previous=Math.round(Number(effectiveAssetHistory[0].value)||0);
  if(previous>0)add('asset:'+a.id,effectiveAssetHistory[0].date,'ثبت دارایی · '+a.title,[{accountCode:fixedAsset,debit:previous},{accountCode:equity,credit:previous}]);
  effectiveAssetHistory.slice(1).forEach((h,index)=>{const nextValue=Math.round(Number(h.value)||0),delta=nextValue-previous;if(delta>0)add('asset-adjust:'+esc(a.id)+':'+(index+1),h.date,'افزایش ارزش دارایی · '+a.title,[{accountCode:fixedAsset,debit:delta},{accountCode:equity,credit:delta}]);else if(delta<0)add('asset-adjust:'+esc(a.id)+':'+(index+1),h.date,'کاهش ارزش دارایی · '+a.title,[{accountCode:equity,debit:-delta},{accountCode:fixedAsset,credit:-delta}]);previous=nextValue});
  const current=accountingCurrentValue(a.value,a.history,assetAsOf),currentAtAssetDate=a.disposal?accountingCurrentValue(a.value,a.history,a.disposal.date):current,delta=currentAtAssetDate-previous;
  if(!a.disposal&&delta!==0){add('asset-current:'+a.id,asOf,'تعدیل ارزش دارایی · '+a.title,delta>0?[{accountCode:fixedAsset,debit:delta},{accountCode:equity,credit:delta}]:[{accountCode:equity,debit:-delta},{accountCode:fixedAsset,credit:-delta}]);a.history.push({date:asOf,value:current,note:'تعدیل خودکار ارزش'});a.history.sort((x,y)=>x.date.localeCompare(y.date));assetsChanged=true}
  const life=Number(a.depreciationMonths)||0,cost=Number(a.depreciationCost!==undefined?a.depreciationCost:(a.history&&a.history[0]?a.history[0].value:0)),salvage=Number(a.salvageValue)||0;
  if(life>0){
   if(!Number.isInteger(life)||life<1||life>600||!Number.isSafeInteger(cost)||cost<=0||!Number.isSafeInteger(salvage)||salvage<0||salvage>=cost)throw Error('پارامترهای استهلاک دارایی '+String(a.title||a.id)+' نامعتبر است؛ ثبت سند متوقف شد.');
   const start=a.createdAt||effectiveAssetHistory[0].date,parts=start.split('-').map(Number),startDate=new Date(Date.UTC(parts[0],parts[1]-1,parts[2]));
   const asOfDate=new Date(assetAsOf+'T12:00:00'),monthEnd=new Date(asOfDate.getFullYear(),asOfDate.getMonth()+1,0).getDate(),elapsed=Math.max(0,Math.min(life,(asOfDate.getFullYear()-startDate.getUTCFullYear())*12+asOfDate.getMonth()-startDate.getUTCMonth()+(asOfDate.getDate()===monthEnd?1:0)));
   const base=cost-salvage,monthly=Math.floor(base/life),remainder=base%life;
   for(let period=1;period<=elapsed;period++){
    const monthIndex=startDate.getUTCMonth()+period-1,year=startDate.getUTCFullYear()+Math.floor(monthIndex/12),month=monthIndex%12,day=new Date(Date.UTC(year,month+1,0)).getUTCDate(),date=year+'-'+String(month+1).padStart(2,'0')+'-'+String(day).padStart(2,'0');
    const amount=monthly+(period<=remainder?1:0);if(amount>0)add('asset-depreciation:'+a.id+':'+period,date,'استهلاک ماهانه · '+a.title,[{accountCode:depreciationExpense,debit:amount},{accountCode:accumulatedDepreciation,credit:amount}],String(a.id));
   }
  }
  if(a.disposal){
   const gross=accountingCurrentValue(a.value,a.history,a.disposal.date);
   const elapsedLife=life>0?Math.max(0,Math.min(life,(new Date(a.disposal.date+'T12:00:00').getFullYear()-new Date((a.createdAt||effectiveHistory[0].date)+'T12:00:00').getFullYear())*12+new Date(a.disposal.date+'T12:00:00').getMonth()-new Date((a.createdAt||effectiveHistory[0].date)+'T12:00:00').getMonth()+(new Date(a.disposal.date+'T12:00:00').getDate()===new Date(new Date(a.disposal.date+'T12:00:00').getFullYear(),new Date(a.disposal.date+'T12:00:00').getMonth()+1,0).getDate()?1:0))):0;
   const base=life>0?cost-salvage:0,monthly=life>0?Math.floor(base/life):0,remainder=life>0?base%life:0,accumulated=life>0?Math.min(base,monthly*elapsedLife+Math.min(elapsedLife,remainder)):0,book=gross-accumulated,proceeds=Number(a.disposal.proceeds);
   if(!Number.isSafeInteger(gross)||gross<=0||!Number.isSafeInteger(accumulated)||book<0)throw Error('ارزش دفتری دارایی '+a.title+' برای خروج معتبر نیست؛ ابتدا ارزش‌گذاری را اصلاح کن.');
   const gain=proceeds>book?proceeds-book:0,loss=book>proceeds?book-proceeds:0;
   const gainAccount=gain?accountingSystemCode('system:asset-disposal-gain','سود فروش دارایی ثابت','revenue',4201):null;
   const lossAccount=loss?accountingSystemCode('system:asset-disposal-loss','زیان فروش و اسقاط دارایی ثابت','expense',5301):null;
   const lines=[];
   if(proceeds)lines.push({accountCode:cash(a.disposal.account),debit:proceeds});
   if(accumulated)lines.push({accountCode:accumulatedDepreciation,debit:accumulated});
   if(loss)lines.push({accountCode:lossAccount,debit:loss});
   lines.push({accountCode:fixedAsset,credit:gross});
   if(gain)lines.push({accountCode:gainAccount,credit:gain});
   add('asset-disposal:'+a.id,a.disposal.date,(proceeds?'فروش / واگذاری دارایی · ':'اسقاط و خروج دارایی · ')+a.title,lines,String(a.id));
  }
 });
 if(assetsChanged)localStorage.setItem(ASSETKEY,JSON.stringify(assets));
 let liabilitiesChanged=false;
 (liabilities||[]).forEach(l=>{
  if(!l.createdAt){const stamp=Number(l.id),d=Number.isFinite(stamp)&&stamp>100000000000?new Date(stamp):new Date();l.createdAt=d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');liabilitiesChanged=true}
  const oldHistory=JSON.stringify(l.history);l.history=accountingNormalizeHistory(l.history,l.createdAt,l.value,'بدهی بلندمدت '+String(l.title||l.id));if(JSON.stringify(l.history)!==oldHistory)liabilitiesChanged=true
  const effectiveHistory=accountingEffectiveHistory(l.history,asOf);if(!effectiveHistory.length)return;
  let previous=Math.round(Number(effectiveHistory[0].value)||0);
  if(previous>0)add('liability:'+l.id,effectiveHistory[0].date,'ثبت بدهی بلندمدت · '+l.title,[{accountCode:equity,debit:previous},{accountCode:longLiability,credit:previous}]);
  effectiveHistory.slice(1).forEach((h,index)=>{const nextValue=Math.round(Number(h.value)||0),delta=nextValue-previous;if(delta>0)add('liability-adjust:'+esc(l.id)+':'+(index+1),h.date,'افزایش بدهی بلندمدت · '+l.title,[{accountCode:equity,debit:delta},{accountCode:longLiability,credit:delta}]);else if(delta<0)add('liability-adjust:'+esc(l.id)+':'+(index+1),h.date,'کاهش بدهی بلندمدت · '+l.title,[{accountCode:longLiability,debit:-delta},{accountCode:equity,credit:-delta}]);previous=nextValue});
  const current=accountingCurrentValue(l.value,l.history,asOf),delta=current-previous;
  if(delta!==0){add('liability-current:'+l.id,asOf,'تعدیل مانده بدهی بلندمدت · '+l.title,delta>0?[{accountCode:equity,debit:delta},{accountCode:longLiability,credit:delta}]:[{accountCode:longLiability,debit:-delta},{accountCode:equity,credit:-delta}]);l.history.push({date:asOf,value:current,note:'تعدیل خودکار مانده'});l.history.sort((x,y)=>x.date.localeCompare(y.date));liabilitiesChanged=true}
 });
 if(liabilitiesChanged)localStorage.setItem(LIABILITYKEY,JSON.stringify(liabilities));
 if(openingDatesChanged)localStorage.setItem(OPEN_DATE_KEY,JSON.stringify(openingDates));
 if((debts||[]).some(d=>d.createdAt))localStorage.setItem(DEBTKEY,JSON.stringify(debts));
 const previousGenerated=journalEntries.filter(v=>v&&typeof v.sourceKey==='string'&&!v.sourceKey.startsWith('closing:')&&!v.sourceKey.startsWith('business:')&&!v.sourceKey.startsWith('financial-posting:'));
 accountingAssertGeneratedPeriodsOpen(previousGenerated,generated);
 const manual=journalEntries.filter(v=>!v.sourceKey||String(v.sourceKey).startsWith('closing:')||String(v.sourceKey).startsWith('business:')||String(v.sourceKey).startsWith('financial-posting:')),next=[...manual,...generated];
 if(JSON.stringify(next)!==JSON.stringify(journalEntries)){localStorage.setItem(JOURNALKEY,JSON.stringify(next));journalEntries=next}
 if(JSON.stringify(chartAccounts)!==localStorage.getItem(CHARTKEY))localStorage.setItem(CHARTKEY,JSON.stringify(chartAccounts));
}

function syncAccountingSources(){
 if(typeof accountingSyncSuppressed!=='undefined'&&accountingSyncSuppressed)return false;
 const clone=value=>value===undefined?undefined:JSON.parse(JSON.stringify(value));
 const state={chartAccounts:clone(chartAccounts),journalEntries:clone(journalEntries),assets:clone(assets),liabilities:clone(liabilities),debts:clone(debts),openingDates:clone(openingDates)};
 const keys=[CHARTKEY,JOURNALKEY,ASSETKEY,LIABILITYKEY,DEBTKEY,OPEN_DATE_KEY],before=keys.map(key=>localStorage.getItem(key));
 try{const result=syncAccountingSourcesInternal();if(typeof pendingAccountingBatch!=='undefined')pendingAccountingBatch=null;return result}catch(error){
  if(state.chartAccounts!==undefined)chartAccounts=state.chartAccounts;
  if(state.journalEntries!==undefined)journalEntries=state.journalEntries;
  if(state.assets!==undefined)assets=state.assets;
  if(state.liabilities!==undefined)liabilities=state.liabilities;
  if(state.debts!==undefined)debts=state.debts;
  if(state.openingDates!==undefined)openingDates=state.openingDates;
  const rollbackFailures=[];
  for(let i=keys.length-1;i>=0;i--){try{if(before[i]===null)localStorage.removeItem(keys[i]);else localStorage.setItem(keys[i],before[i])}catch(rollbackError){rollbackFailures.push(keys[i]);console.error('Accounting reconciliation rollback failed for '+keys[i],rollbackError)}}
  if(typeof accountingSaveInProgress!=='undefined'&&!accountingSaveInProgress&&typeof rollbackPendingAccountingBatch==='function'){try{rollbackPendingAccountingBatch()}catch(batchError){rollbackFailures.push('pendingAccountingBatch');console.error('Accounting pending batch rollback failed',batchError)}}
  if(rollbackFailures.length){const marker={version:1,required:true,source:'accounting-sync',createdAt:new Date().toISOString(),message:String(error&&error.message||error).slice(0,300),failedKeys:rollbackFailures};try{localStorage.setItem('hesabyar_business_recovery_required_v1',JSON.stringify(marker))}catch(markerError){console.error('Could not persist accounting recovery marker',markerError)}try{window.__hesabyarRecoveryRequired=true}catch(_){}const recoveryError=new Error('بازیابی همگام‌سازی دفتر کل ناموفق بود؛ عملیات مالی تا بازیابی نسخه پشتیبان و تأیید سلامت حساب‌یار متوقف شد.');recoveryError.code='HESABYAR_RECOVERY_REQUIRED';recoveryError.cause=error;throw recoveryError}
  throw error;
 }
}



function fsYearRange(year){
 const from=jalaliToIso(String(year)+'/01/01');
 const to=jalaliToIso(String(year)+'/12/30')||jalaliToIso(String(year)+'/12/29');
 return from&&to?{from,to}:null;
}
function fsAccountMovements(from,to,includeClosing){
 const map={};
 journalEntries.filter(v=>v.date>=from&&v.date<=to&&(includeClosing||!String(v.sourceKey||'').startsWith('closing:'))).forEach(v=>(v.lines||[]).forEach(l=>{
  const a=chartAccounts.find(x=>x.code===l.accountCode);if(!a)return;
  if(!map[a.code])map[a.code]={account:a,debits:[],credits:[]};
  map[a.code].debits.push(Number(l.debit||0));map[a.code].credits.push(Number(l.credit||0));
 }));
 return Object.values(map).map(x=>({account:x.account,debit:journalSignedTotal(x.debits),credit:journalSignedTotal(x.credits)}));
}
function fsClosingData(year){
 const range=fsYearRange(year);if(!range)return null;
 const movements=fsAccountMovements(range.from,range.to,false),lines=[],revenues=[],expenses=[];
 if(movements.some(x=>x.debit===null||x.credit===null))return null;
 let revenue=0,expense=0,invalidNet=false;
 movements.forEach(x=>{
  const net=x.debit-x.credit;
  if(!Number.isSafeInteger(net)){invalidNet=true;return}
  if(x.account.type==='revenue'){
   revenues.push(-net);
   if(net<0)lines.push({accountCode:x.account.code,debit:Math.round(-net),credit:0});
   else if(net>0)lines.push({accountCode:x.account.code,debit:0,credit:Math.round(net)});
  }else if(x.account.type==='expense'){
   expenses.push(net);
   if(net>0)lines.push({accountCode:x.account.code,debit:0,credit:Math.round(net)});
   else if(net<0)lines.push({accountCode:x.account.code,debit:Math.round(-net),credit:0});
  }
 });
 if(invalidNet)return null;
 revenue=journalSignedTotal(revenues);expense=journalSignedTotal(expenses);if(revenue===null||expense===null)return null;
 const profit=revenue-expense;if(!Number.isSafeInteger(profit))return null;
 const retained=accountingEnsureAccount('system:retained-earnings','سود و زیان انباشته','equity',3101);
 if(profit>0)lines.push({accountCode:retained,debit:0,credit:profit});
 else if(profit<0)lines.push({accountCode:retained,debit:-profit,credit:0});
 const debit=journalTotal(lines,'debit'),credit=journalTotal(lines,'credit');if(debit===null||credit===null)return null;
 return {range,lines,revenue:Math.round(revenue),expense:Math.round(expense),profit,debit,credit};
}
function fsExistingClose(year){return journalEntries.find(v=>v.sourceKey==='closing:'+year)||null}
function fsPriorYearIssues(year){
 const range=fsYearRange(year);if(!range)return [];
 const years={};
 journalEntries.forEach(v=>{
  if(!v.date||v.date>=range.from)return;
  const jy=Number(faDigits(String(isoToJalali(v.date)||'')).split(/[\\/. -]/)[0]);
  if(!jy||jy>=year)return;
  (v.lines||[]).forEach(l=>{
   const a=chartAccounts.find(x=>x.code===l.accountCode);
   if(!a||(a.type!=='revenue'&&a.type!=='expense'))return;
   if(!years[jy])years[jy]={};
   if(!years[jy][a.code])years[jy][a.code]={debits:[],credits:[]};
   years[jy][a.code].debits.push(Number(l.debit||0));
   years[jy][a.code].credits.push(Number(l.credit||0));
  });
 });
 return Object.keys(years).map(Number).sort((a,b)=>a-b).filter(y=>{
  const hasOpenBalance=Object.values(years[y]).some(x=>{const debit=journalSignedTotal(x.debits),credit=journalSignedTotal(x.credits);return debit===null||credit===null||Math.abs(debit-credit)>=1});
  if(!hasOpenBalance)return false;
  const close=fsExistingClose(y);
  return !close||!fsCloseIsConsistent(y);
 });
}
function fsCloseIsConsistent(year){
 const range=fsYearRange(year),matches=journalEntries.filter(v=>v.sourceKey==='closing:'+year);
 if(!range||matches.length!==1||matches[0].date!==range.to)return false;
 const existing=matches[0],expected=fsClosingData(year);if(!expected||expected.debit!==expected.credit)return false;
 const norm=arr=>arr.map(x=>[String(x.accountCode),Number(x.debit||0),Number(x.credit||0)]).sort((a,b)=>a[0].localeCompare(b[0]));
 return JSON.stringify(norm(existing.lines||[]))===JSON.stringify(norm(expected.lines));
}
function fsNextIso(date){const p=date.split('-').map(Number),d=new Date(p[0],p[1]-1,p[2]+1);return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')}
function fsValidIsoDate(date){
 if(typeof date!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(date))return false;
 const [year,month,day]=date.split('-').map(Number),parsed=new Date(Date.UTC(year,month-1,day));
 return parsed.getUTCFullYear()===year&&parsed.getUTCMonth()===month-1&&parsed.getUTCDate()===day;
}
function accountingAssertPeriodOpen(date,operation='ثبت عملیات مالی'){
 if(!fsValidIsoDate(date))throw Error('تاریخ عملیات مالی معتبر نیست؛ '+operation+' انجام نشد.');
 const jalali=isoToJalali(date),year=Number(faDigits(String(jalali||'')).split(/[\\/. -]/)[0]);
 if(!Number.isInteger(year)||year<1)throw Error('سال مالی تاریخ عملیات قابل تشخیص نیست؛ '+operation+' انجام نشد.');
 if(journalEntries.some(v=>v&&v.sourceKey==='closing:'+year))throw Error('دوره مالی '+year+' بسته است؛ '+operation+' در این تاریخ مجاز نیست. ابتدا سال مالی را از بخش اختتامیه بازگشایی کن.');
 return true;
}
function accountingAssertGeneratedPeriodsOpen(previousEntries,nextEntries){
 const oldMap=new Map((previousEntries||[]).filter(v=>v&&typeof v.sourceKey==='string').map(v=>[v.sourceKey,v]));
 const nextMap=new Map((nextEntries||[]).filter(v=>v&&typeof v.sourceKey==='string').map(v=>[v.sourceKey,v]));
 const keys=new Set([...oldMap.keys(),...nextMap.keys()]);
 for(const key of keys){
  const before=oldMap.get(key)||null,after=nextMap.get(key)||null;
  if(JSON.stringify(before)===JSON.stringify(after))continue;
  if(before)accountingAssertPeriodOpen(before.date,'تغییر یا حذف سابقه مالی');
  if(after)accountingAssertPeriodOpen(after.date,'ثبت یا اصلاح سابقه مالی');
 }
 return true;
}
window.HesabyarAccountingPeriods=Object.freeze({assertOpen:accountingAssertPeriodOpen});

function fsReconciliation(asOf){
 const voucherIssues=[],trialDebits=[],trialCredits=[],cash=[],knownCodes=new Set(chartAccounts.map(a=>String(a.code)));
 journalEntries.forEach(v=>{
  if(!fsValidIsoDate(v&&v.date)){voucherIssues.push({id:v&&v.id,date:v&&v.date,description:(v&&v.description||'سند بدون شرح')+' · تاریخ سند نامعتبر',difference:null});return}
  if(v.date>asOf)return;
  const lines=Array.isArray(v.lines)?v.lines:[];
  const unknownCodes=[...new Set(lines.filter(line=>!knownCodes.has(String(line&&line.accountCode))).map(line=>String(line&&line.accountCode)))];
  if(unknownCodes.length)voucherIssues.push({id:v.id,date:v.date,description:(v.description||'سند بدون شرح')+' · کد حساب ناموجود: '+unknownCodes.join('، '),difference:null,unknownAccounts:unknownCodes});
  const debit=journalTotal(lines,'debit'),credit=journalTotal(lines,'credit');
  if(debit===null||credit===null){voucherIssues.push({id:v.id,date:v.date,description:(v.description||'سند بدون شرح')+' · مبلغ نامعتبر یا سرریز',difference:null});return}
  trialDebits.push(debit);trialCredits.push(credit);
  if(debit!==credit)voucherIssues.push({id:v.id,date:v.date,description:v.description||'سند بدون شرح',difference:debit-credit});
 });
 const trialDebit=journalSignedTotal(trialDebits),trialCredit=journalSignedTotal(trialCredits),trialInvalid=trialDebit===null||trialCredit===null;
 accounts.forEach(name=>{
  const code=chartAccounts.find(a=>a.sourceKey==='cash:'+name);
  if(!code)return;
  const ledger=fsAccountMovements('0000-01-01',asOf,true).find(x=>x.account.code===code.code);
  const ledgerBalance=ledger?(Number.isSafeInteger(ledger.debit)&&Number.isSafeInteger(ledger.credit)?ledger.debit-ledger.credit:null):0;
  const operational=accountBalance(name,asOf);
  const difference=Number.isSafeInteger(operational)&&Number.isSafeInteger(ledgerBalance)?Math.round(ledgerBalance-operational):null;
  if(difference===null||Math.abs(difference)>=1)cash.push({name,ledger:Number.isSafeInteger(ledgerBalance)?Math.round(ledgerBalance):null,operational:Number.isSafeInteger(operational)?Math.round(operational):null,difference});
 });
 const openingIssues=[];
 Object.entries(openingBalances||{}).forEach(([name,value])=>{
  const date=openingDates[name];
  if(!Number.isSafeInteger(Number(value)))openingIssues.push('مبلغ افتتاحیه حساب '+name+' عدد صحیح نیست.');
  if(!fsValidIsoDate(date))openingIssues.push('تاریخ افتتاحیه حساب '+name+' معتبر نیست.');
  if(!accounts.includes(name))openingIssues.push('حساب افتتاحیه '+name+' در فهرست حساب‌ها وجود ندارد.');
 });
 const all=fsAccountMovements('0000-01-01',asOf,true),balanceSheet={difference:null,invalid:true};
 if(!all.some(x=>x.debit===null||x.credit===null)){
  const totals={asset:[],liability:[],equity:[]};
  all.forEach(x=>{const type=x.account.type;if(Object.prototype.hasOwnProperty.call(totals,type))totals[type].push(type==='asset'?x.debit-x.credit:x.credit-x.debit)});
  const lastClose=journalEntries.filter(v=>String(v.sourceKey||'').startsWith('closing:')&&v.date<=asOf).sort((a,b)=>b.date.localeCompare(a.date))[0];
  const pnlFrom=lastClose?fsNextIso(lastClose.date):'0000-01-01';
  const current=fsAccountMovements(pnlFrom,asOf,false).filter(x=>x.account.type==='revenue'||x.account.type==='expense');
  if(!current.some(x=>x.debit===null||x.credit===null)){
   const currentIncome=journalSignedTotal(current.map(x=>x.credit-x.debit));
   const assetTotal=journalSignedTotal(totals.asset),liabilityTotal=journalSignedTotal(totals.liability),equityTotal=journalSignedTotal(totals.equity);
   if([currentIncome,assetTotal,liabilityTotal,equityTotal].every(Number.isSafeInteger)){
    const difference=assetTotal-liabilityTotal-(equityTotal+currentIncome);
    if(Number.isSafeInteger(difference)){balanceSheet.difference=difference;balanceSheet.invalid=false}
   }
  }
 }
 return {trial:{debit:trialDebit,credit:trialCredit,difference:trialInvalid?null:trialDebit-trialCredit,invalid:trialInvalid},voucherIssues,cash,openingIssues,balanceSheet};
}
function fsRender(){
 const from=jalaliToIso($('fsFrom').value),to=jalaliToIso($('fsTo').value),asOf=jalaliToIso($('fsAsOf').value);
 if(!from||!to||from>to||!asOf){$('fsProfitLoss').innerHTML='<div class="empty">تاریخ‌ها را به‌درستی وارد کن.</div>';$('fsBalanceSheet').innerHTML='';$('fsCloseStatus').textContent='';return}
 const movement=fsAccountMovements(from,to,false);
 if(movement.some(x=>x.debit===null||x.credit===null)){$('fsProfitLoss').innerHTML='<div class="danger">گردش حساب‌ها دارای مبلغ نامعتبر یا سرریز عددی است؛ صورت‌های مالی قابل تأیید نیستند.</div>';$('fsBalanceSheet').innerHTML='';$('fsCloseStatus').textContent='ابتدا داده‌های دفتر کل را اصلاح کن.';return}
 const rev=movement.filter(x=>x.account.type==='revenue'),exp=movement.filter(x=>x.account.type==='expense');
 const revenueRaw=journalSignedTotal(rev.map(x=>x.credit-x.debit)),expenseRaw=journalSignedTotal(exp.map(x=>x.debit-x.credit));if(revenueRaw===null||expenseRaw===null){$('fsProfitLoss').innerHTML='<div class="danger">جمع درآمد یا هزینه از محدوده امن خارج شده است.</div>';$('fsBalanceSheet').innerHTML='';return}const revenue=revenueRaw,expense=expenseRaw,profit=revenue-expense;if(!Number.isSafeInteger(profit)){$('fsProfitLoss').innerHTML='<div class="danger">سود یا زیان دوره قابل محاسبه امن نیست.</div>';$('fsBalanceSheet').innerHTML='';return}
 const rows=(arr,kind)=>arr.filter(x=>x.debit!==x.credit).map(x=>{
  const n=kind==='revenue'?x.credit-x.debit:x.debit-x.credit;
  return '<div class="tx"><div><div class="tx-title">'+esc(x.account.code+' · '+x.account.name)+'</div><div class="tx-meta">'+(kind==='revenue'?'درآمد':'هزینه')+'</div></div><div class="tx-right"><b>'+fmt(n)+' تومان</b></div></div>';
 }).join('');
 $('fsProfitLoss').innerHTML='<div class="metric-grid"><div class="metric"><small>جمع درآمد</small><strong class="income">'+fmt(revenue)+'</strong></div><div class="metric"><small>جمع هزینه</small><strong class="expense">'+fmt(expense)+'</strong></div><div class="metric"><small>'+(profit>=0?'سود خالص':'زیان خالص')+'</small><strong class="'+(profit>=0?'income':'expense')+'">'+fmt(Math.abs(profit))+'</strong></div></div><div style="margin-top:12px"><div class="tx-title">جزئیات درآمد</div>'+(rows(rev,'revenue')||'<div class="empty">درآمدی در این بازه ثبت نشده است.</div>')+'<div class="tx-title" style="margin-top:16px">جزئیات هزینه</div>'+(rows(exp,'expense')||'<div class="empty">هزینه‌ای در این بازه ثبت نشده است.</div>')+'</div>';
 const all=fsAccountMovements('0000-01-01',asOf,true);
 if(all.some(x=>x.debit===null||x.credit===null)){$('fsBalanceSheet').innerHTML='<div class="danger">ترازنامه به‌دلیل سرریز یا مبلغ نامعتبر قابل محاسبه نیست.</div>';return}
 const totals={asset:[],liability:[],equity:[]},detail={asset:[],liability:[],equity:[]};
 all.forEach(x=>{
  const type=x.account.type;if(!Object.prototype.hasOwnProperty.call(totals,type))return;
  const bal=type==='asset'?x.debit-x.credit:x.credit-x.debit;
  if(Math.abs(bal)<0.5)return;totals[type].push(bal);detail[type].push({account:x.account,balance:Math.round(bal)});
 });
 const lastClose=journalEntries.filter(v=>String(v.sourceKey||'').startsWith('closing:')&&v.date<=asOf).sort((a,b)=>b.date.localeCompare(a.date))[0];
 const pnlFrom=lastClose?fsNextIso(lastClose.date):'0000-01-01';
 const current=fsAccountMovements(pnlFrom,asOf,false).filter(x=>x.account.type==='revenue'||x.account.type==='expense');if(current.some(x=>x.debit===null||x.credit===null)){$('fsBalanceSheet').innerHTML='<div class="danger">سود دوره قابل محاسبه نیست؛ گردش حساب نامعتبر است.</div>';return}
 const currentIncome=journalSignedTotal(current.map(x=>x.account.type==='revenue'?x.credit-x.debit:x.debit-x.credit));
 const assetTotal=journalSignedTotal(totals.asset),liabilityTotal=journalSignedTotal(totals.liability),equityTotal=journalSignedTotal(totals.equity);if([currentIncome,assetTotal,liabilityTotal,equityTotal].some(x=>x===null)){$('fsBalanceSheet').innerHTML='<div class="danger">جمع ترازنامه از محدوده محاسبات امن خارج شده است.</div>';return}
 const equity=equityTotal+currentIncome,assets=assetTotal,liabilities=liabilityTotal,difference=assets-liabilities-equity;if(![equity,difference].every(Number.isSafeInteger)){$('fsBalanceSheet').innerHTML='<div class="danger">معادله ترازنامه خارج از محدوده محاسبات امن است.</div>';return}
 const section=(key,title)=>'<div class="tx-title" style="margin-top:12px">'+title+'</div>'+(detail[key].map(x=>'<div class="tx"><div class="tx-title">'+esc(x.account.code+' · '+x.account.name)+'</div><div class="tx-right"><b>'+fmt(Math.abs(x.balance))+'</b><div class="tx-meta">'+(x.balance<0?'مانده منفی':'مانده')+'</div></div></div>').join('')||'<div class="hint">بدون مانده</div>');
 const recon=fsReconciliation(asOf),cashRows=recon.cash.map(x=>'<div class="tx"><div><div class="tx-title">'+esc(x.name)+'</div><div class="tx-meta">دفتر کل: '+fmt(x.ledger)+' · گردش عملیاتی: '+fmt(x.operational)+'</div></div><div class="tx-right"><b class="expense">'+fmt(x.difference)+'</b><div class="tx-meta">اختلاف دفتر کل − عملیاتی</div></div></div>').join('');
 const reconOK=!recon.trial.invalid&&recon.trial.difference===0&&!recon.voucherIssues.length&&!recon.cash.length&&!recon.openingIssues.length&&!recon.balanceSheet.invalid&&recon.balanceSheet.difference===0&&Math.abs(difference)<1;
 $('fsBalanceSheet').innerHTML='<div class="metric-grid"><div class="metric"><small>جمع دارایی‌ها</small><strong>'+fmt(assets)+'</strong></div><div class="metric"><small>جمع بدهی‌ها</small><strong>'+fmt(liabilities)+'</strong></div><div class="metric"><small>حقوق مالکانه با سود دوره</small><strong>'+fmt(equity)+'</strong></div><div class="metric"><small>سود/زیان پس از آخرین بستن</small><strong class="'+(currentIncome>=0?'income':'expense')+'">'+fmt(currentIncome)+'</strong></div></div>'+section('asset','دارایی‌ها')+section('liability','بدهی‌ها')+section('equity','حقوق مالکانه')+'<div class="metric" style="margin-top:12px"><small>کنترل معادله حسابداری: دارایی − بدهی − حقوق مالکانه</small><strong class="'+(Math.abs(difference)<1?'income':'expense')+'">'+fmt(difference)+'</strong><small>'+(Math.abs(difference)<1?'تراز است.':'اختلاف وجود دارد؛ اسناد و مانده‌های افتتاحیه را بررسی کن.')+'</small></div><div class="heading" style="margin-top:18px"><h3>کنترل و تطبیق حسابداری</h3><span class="hint">'+(reconOK?'همه کنترل‌ها موفق':'نیازمند بررسی')+'</span></div><div class="metric-grid"><div class="metric"><small>جمع بدهکار دفتر کل</small><strong>'+(recon.trial.invalid?'—':fmt(recon.trial.debit))+'</strong></div><div class="metric"><small>جمع بستانکار دفتر کل</small><strong>'+(recon.trial.invalid?'—':fmt(recon.trial.credit))+'</strong></div><div class="metric"><small>اختلاف تراز آزمایشی</small><strong class="'+(recon.trial.difference===0?'income':'expense')+'">'+(recon.trial.invalid?'—':fmt(recon.trial.difference))+'</strong></div></div>'+(recon.voucherIssues.length?'<div class="tx-title" style="margin-top:12px">اسناد نامتوازن ('+recon.voucherIssues.length+')</div>'+recon.voucherIssues.map(x=>'<div class="tx"><div class="tx-title">'+esc(isoToJalali(x.date)+' · '+x.description)+'</div><div class="tx-right"><b class="expense">'+fmt(x.difference)+'</b></div></div>').join(''):'<div class="hint" style="margin-top:8px">همه اسناد ثبت‌شده تا این تاریخ متوازن هستند.</div>')+(cashRows?'<div class="tx-title" style="margin-top:12px">اختلاف مانده صندوق و بانک با دفتر کل</div>'+cashRows:'<div class="hint" style="margin-top:8px">مانده عملیاتی صندوق‌ها و بانک‌ها با دفتر کل منطبق است.</div>')+(recon.openingIssues.length?'<div class="tx-title" style="margin-top:12px">ایراد مانده افتتاحیه</div>'+recon.openingIssues.map(x=>'<div class="hint">'+esc(x)+'</div>').join(''):'<div class="hint" style="margin-top:8px">تاریخ و مبالغ افتتاحیه معتبر هستند.</div>');
 const jYear=Number(faDigits($('fsFrom').value).split(/[\/. -]/)[0]),range=fsYearRange(jYear),isFull=range&&from===range.from&&to===range.to,close=fsExistingClose(jYear);
 const future=range&&range.to>todayIso(),consistent=close&&fsCloseIsConsistent(jYear),priorIssues=fsPriorYearIssues(jYear),closeRecon=range?fsReconciliation(range.to):null;
 const closeReconOK=!!closeRecon&&!closeRecon.trial.invalid&&closeRecon.trial.difference===0&&!closeRecon.voucherIssues.length&&!closeRecon.cash.length&&!closeRecon.openingIssues.length&&!closeRecon.balanceSheet.invalid&&closeRecon.balanceSheet.difference===0;
 $('fsCloseYear').disabled=!(isFull&&!future&&!close&&!priorIssues.length&&closeReconOK);
 $('fsReopenYear').disabled=!close;
 let closeStatus=close?(consistent?'سال مالی '+jYear+' بسته شده و سند اختتامیه با گردش فعلی حساب‌ها مطابقت دارد.':'هشدار: گردش حساب‌های این سال پس از بستن تغییر کرده است. گزارش را بررسی کن یا سال را بازگشایی و دوباره ببند.'):(isFull?(future?'سال مالی انتخاب‌شده هنوز به پایان نرسیده است.':(priorIssues.length?'ابتدا سال‌های مالی قبل را ببند یا اصلاح کن.':(!closeReconOK?'کنترل‌های حسابداری یا معادله ترازنامه اختلاف دارند؛ تا رفع مغایرت امکان بستن سال وجود ندارد.':'سال مالی کامل انتخاب شده و امکان بستن آن وجود دارد.'))):'برای بستن سال، بازه گزارش را دقیقاً از ۱ فروردین تا آخر اسفند یک سال تنظیم کن.');
 if(priorIssues.length)closeStatus+=' سال‌های نیازمند رسیدگی: '+priorIssues.join('، ')+'.';
 $('fsCloseStatus').textContent=closeStatus;
}
function fsClosingPreflight(range,asOf,existingClose,priorIssues,reconciliation,data){
 if(!range)return 'بازه سال مالی معتبر نیست.';
 if(range.to>asOf)return 'سال مالی هنوز به پایان نرسیده است.';
 if(existingClose)return 'برای این سال سند بستن قبلاً ثبت شده است.';
 if(priorIssues.length)return 'ابتدا سال‌های مالی قبل را ببند یا اصلاح کن: '+priorIssues.join('، ');
 if(!reconciliation||reconciliation.trial.difference!==0||reconciliation.voucherIssues.length)return 'پیش از بستن سال، اسناد نامتوازن، کد حساب نامعتبر و اختلاف تراز آزمایشی را اصلاح کن.';
 if(reconciliation.cash.length||reconciliation.openingIssues.length)return 'پیش از بستن سال، مغایرت صندوق و بانک و ایراد مانده‌های افتتاحیه را برطرف کن.';
 if(!reconciliation.balanceSheet||reconciliation.balanceSheet.invalid||reconciliation.balanceSheet.difference!==0)return 'معادله ترازنامه متوازن نیست؛ پیش از بستن سال، اختلاف دارایی، بدهی و حقوق مالکانه را اصلاح کن.';
 if(!data||data.debit!==data.credit)return 'سند اختتامیه متوازن نیست؛ عملیات متوقف شد.';
 if(!data.lines.length)return 'در این سال گردش درآمد یا هزینه‌ای برای بستن وجود ندارد.';
 return '';
}
function fsCloseYear(){
 const year=Number(faDigits($('fsFrom').value).split(/[\/. -]/)[0]),range=fsYearRange(year);
 if(!range||jalaliToIso($('fsFrom').value)!==range.from||jalaliToIso($('fsTo').value)!==range.to)return alert('برای بستن سال، بازه را از ۱ فروردین تا آخر اسفند همان سال انتخاب کن.');
 const asOf=todayIso(),existing=fsExistingClose(year),priorIssues=fsPriorYearIssues(year),reconciliation=fsReconciliation(range.to),data=fsClosingData(year);
 const issue=fsClosingPreflight(range,asOf,existing,priorIssues,reconciliation,data);
 if(issue)return alert(issue);
 const message='سال مالی '+year+' بسته شود؟\nجمع درآمد: '+fmt(data.revenue)+'\nجمع هزینه: '+fmt(data.expense)+'\n'+(data.profit>=0?'سود خالص: ':'زیان خالص: ')+fmt(Math.abs(data.profit))+' تومان\n\nاین عملیات یک سند اختتامیه متوازن ثبت می‌کند.';
 if(!confirm(message))return;
 const id=nextRecordId(journalEntries);
 const next=[...journalEntries,{id,date:range.to,description:'سند اختتامیه سال مالی '+year,reference:'اختتامیه '+year,sourceKey:'closing:'+year,lines:data.lines}];
 accountingSaveInProgress=true;
 try{persistJsonBatch([[JOURNALKEY,next]]);journalEntries=next;syncAccountingSources();accountingSaveInProgress=false}
 catch(error){accountingSaveInProgress=false;rollbackPendingAccountingBatch();return alert('ثبت یا همگام‌سازی سند اختتامیه ناموفق بود؛ سال مالی باز ماند و وضعیت قبلی بازگردانده شد.')}
 renderAccounting(true);alert('سند اختتامیه سال '+year+' ثبت شد.');
}
function fsReopenYear(){
 const year=Number(faDigits($('fsFrom').value).split(/[\\/. -]/)[0]),closings=journalEntries.filter(v=>v.sourceKey==='closing:'+year);
 if(!closings.length)return alert('برای این سال سند اختتامیه‌ای پیدا نشد.');
 const laterCloses=journalEntries.filter(x=>String(x.sourceKey||'').startsWith('closing:')&&Number(String(x.sourceKey).split(':')[1])>year);
 if(laterCloses.length)return alert('برای حفظ پیوستگی سال‌های مالی، ابتدا سال‌های بعد را به ترتیب معکوس بازگشایی کن: '+laterCloses.map(x=>String(x.sourceKey).split(':')[1]).sort((a,b)=>Number(b)-Number(a)).join('، '));
 if(!confirm('سند اختتامیه سال '+year+' حذف و سال بازگشایی شود؟ این کار فقط سند بستن را حذف می‌کند و اسناد اصلی را تغییر نمی‌دهد.'))return;
 const next=journalEntries.filter(x=>x.sourceKey!=='closing:'+year);
 accountingSaveInProgress=true;
 try{persistJsonBatch([[JOURNALKEY,next]]);journalEntries=next;syncAccountingSources();accountingSaveInProgress=false}
 catch(error){accountingSaveInProgress=false;rollbackPendingAccountingBatch();return alert('بازگشایی یا همگام‌سازی ناموفق بود؛ سند اختتامیه حفظ شد و سال بسته ماند.')}
 renderAccounting(true);alert('سال مالی بازگشایی شد.');
}

let editingJournalId=null;
function cancelJournalEdit(){editingJournalId=null;$('journalForm').reset();$('journalDate').value=todayJalali();$('journalLines').innerHTML='';addJournalLine();addJournalLine();$('journalSubmitBtn').textContent='ثبت سند متوازن';$('journalCancelEdit').hidden=true}
function beginJournalEdit(id){const voucher=journalEntries.find(x=>Number(x.id)===Number(id));if(!voucher||voucher.sourceKey)return;editingJournalId=Number(voucher.id);$('journalDate').value=isoToJalali(voucher.date);$('journalDescription').value=voucher.description||'';$('journalRef').value=voucher.reference||'';$('journalLines').innerHTML='';(voucher.lines||[]).forEach(line=>{addJournalLine(line.accountCode,{costCenterId:line.costCenterId||voucher.costCenterId||'',projectId:line.projectId||voucher.projectId||''});const row=$('journalLines').lastElementChild;row.querySelector('.j-debit').value=String(line.debit||0);row.querySelector('.j-credit').value=String(line.credit||0)});if(voucher.lines.length<2){while($('journalLines').children.length<2)addJournalLine()}$('journalSubmitBtn').textContent='ذخیره تغییرات سند';$('journalCancelEdit').hidden=false;updateJournalTotals();$('journalDate').scrollIntoView({behavior:'smooth',block:'center'})}
function renderAccounting(skipSync=false){if(!skipSync)syncAccountingSources();if(!$('journalLines'))return;const old=$('ledgerAccount').value;$('ledgerAccount').innerHTML='<option value="">همه حساب‌ها</option>'+journalAccountOptions(old);if(chartAccounts.some(a=>a.code===old))$('ledgerAccount').value=old;
fsRender();
$('chartOfAccounts').innerHTML=chartAccounts.map(a=>'<div class="tx"><div><div class="tx-title">'+esc(a.code)+' · '+esc(a.name)+'</div><div class="tx-meta">'+ACCOUNT_TYPE_LABEL[a.type]+'</div></div><span class="hint">کدینگ</span></div>').join('');
const all=journalTotal(journalEntries.flatMap(v=>(v.lines||[]).map(l=>({amount:Number(l.debit||0)}))),'amount');$('journalKpis').innerHTML='<div class="metric"><small>تعداد اسناد</small><strong>'+fmt(journalEntries.length)+'</strong></div><div class="metric"><small>گردش بدهکار</small><strong>'+(all===null?'خارج از محدوده امن':fmt(all))+'</strong></div><div class="metric"><small>حساب‌های تعریف‌شده</small><strong>'+fmt(chartAccounts.length)+'</strong></div>';
const balances=journalBalances(),invalidBalances=balances.some(x=>x.debit===null||x.credit===null),td=invalidBalances?null:journalTotal(balances.map(x=>({amount:Math.max(0,x.debit-x.credit)})),'amount'),tc=invalidBalances?null:journalTotal(balances.map(x=>({amount:Math.max(0,x.credit-x.debit)})),'amount'),invalidTrial=invalidBalances||td===null||tc===null,tb=invalidTrial?'':balances.filter(x=>x.debit!==x.credit).map(x=>{const net=x.debit-x.credit;return '<div class="tx"><div><div class="tx-title">'+esc(x.account.code+' · '+x.account.name)+'</div><div class="tx-meta">'+ACCOUNT_TYPE_LABEL[x.account.type]+'</div></div><div class="tx-right"><div class="amount">'+(net>0?'بدهکار':'بستانکار')+'</div><b>'+fmt(Math.abs(net))+'</b></div></div>'}).join('');
$('trialBalance').innerHTML=invalidTrial?'<div class="danger">جمع مانده‌ها از محدوده عدد صحیح امن خارج است یا داده نامعتبر دارد؛ تراز آزمایشی قابل تأیید نیست.</div>':(tb||'<div class="empty">هنوز سندی ثبت نشده است.</div>')+'<div class="metric-grid" style="margin-top:12px"><div class="metric"><small>جمع مانده بدهکار</small><strong>'+fmt(td)+'</strong></div><div class="metric"><small>جمع مانده بستانکار</small><strong>'+fmt(tc)+'</strong></div></div><div class="hint" style="margin-top:8px">'+(td===tc?'تراز است.':'اختلاف تراز: '+fmt(Math.abs(td-tc))+' تومان')+'</div>';
const selected=$('ledgerAccount').value,lines=[];journalEntries.forEach(v=>v.lines.forEach(l=>{if(!selected||l.accountCode===selected)lines.push({v,l})}));lines.sort((a,b)=>a.v.date.localeCompare(b.v.date)||a.v.id-b.v.id);const runningByAccount={};const ledgerRows=lines.map(x=>{const prior=Object.prototype.hasOwnProperty.call(runningByAccount,x.l.accountCode)?runningByAccount[x.l.accountCode]:0,run=prior===null?null:journalSignedTotal([prior,Number(x.l.debit||0),-Number(x.l.credit||0)]);runningByAccount[x.l.accountCode]=run;const acc=chartAccounts.find(a=>a.code===x.l.accountCode);return '<div class="tx"><div style="min-width:0"><div class="tx-title">'+esc(x.v.description)+'</div><div class="tx-meta">'+esc(isoToJalali(x.v.date))+' · '+esc(acc?acc.code+' · '+acc.name:'')+(x.v.reference?' · '+esc(x.v.reference):'')+'</div></div><div class="tx-right"><div class="amount">'+(x.l.debit?'بدهکار '+fmt(x.l.debit):'بستانکار '+fmt(x.l.credit))+'</div><div class="tx-meta">مانده تجمعی این حساب: '+(run===null?'غیرقابل محاسبه':fmt(Math.abs(run))+' '+(run>=0?'بدهکار':'بستانکار'))+'</div></div></div>'}).join('');
const ledgerDebit=journalTotal(lines.map(x=>({amount:Number(x.l.debit||0)})),'amount'),ledgerCredit=journalTotal(lines.map(x=>({amount:Number(x.l.credit||0)})),'amount');$('ledgerSummary').innerHTML='<div class="metric"><small>گردش بدهکار</small><strong>'+(ledgerDebit===null?'خارج از محدوده امن':fmt(ledgerDebit))+'</strong></div><div class="metric"><small>گردش بستانکار</small><strong>'+(ledgerCredit===null?'خارج از محدوده امن':fmt(ledgerCredit))+'</strong></div>'; $('ledgerRows').innerHTML=ledgerRows||'<div class="empty">برای این حساب سندی ثبت نشده است.</div>';
const sorted=[...journalEntries].sort((a,b)=>b.date.localeCompare(a.date)||b.id-a.id);$('journalCount').textContent=fmt(sorted.length)+' سند';$('journalList').innerHTML=sorted.map(v=>'<div class="tx"><div style="min-width:0"><div class="tx-title">'+esc(v.description)+'</div><div class="tx-meta">'+esc(isoToJalali(v.date))+' · '+esc(v.reference||'بدون شماره')+' · '+v.lines.length+' ردیف · '+(v.sourceKey?'سند خودکار':'سند دستی')+'</div></div><div class="tx-right"><b>'+(journalTotal(v.lines.map(l=>({amount:Number(l.debit)})),'amount')===null?'مبلغ خارج از محدوده امن':fmt(journalTotal(v.lines.map(l=>({amount:Number(l.debit)})),'amount')))+' تومان</b><div><button class="smallbtn" data-journal-view="'+esc(v.id)+'">جزئیات</button>'+(v.sourceKey?'':'<button class="smallbtn" data-journal-edit="'+esc(v.id)+'">ویرایش</button><button class="smallbtn danger" data-journal-delete="'+esc(v.id)+'">حذف</button>')+'</div></div></div>').join('')||'<div class="empty">سندی ثبت نشده است.</div>';
document.querySelectorAll('[data-journal-edit]').forEach(b=>b.onclick=()=>beginJournalEdit(Number(b.dataset.journalEdit)));
document.querySelectorAll('[data-journal-view]').forEach(b=>b.onclick=()=>{const v=journalEntries.find(x=>x.id===Number(b.dataset.journalView));if(v)alert(v.description+'\n'+isoToJalali(v.date)+'\n'+v.lines.map(l=>{const a=chartAccounts.find(x=>x.code===l.accountCode);return (a?a.name:l.accountCode)+' | بدهکار: '+fmt(l.debit)+' | بستانکار: '+fmt(l.credit)}).join('\n'))});
document.querySelectorAll('[data-journal-delete]').forEach(b=>b.onclick=()=>{
 const id=Number(b.dataset.journalDelete),target=journalEntries.find(x=>x.id===id);if(!target||target.sourceKey)return;
 try{accountingAssertPeriodOpen(target.date,'حذف سند دستی')}catch(error){return alert(error.message)}
 if(!confirm('این سند حسابداری حذف شود؟'))return;
 const previous=journalEntries,next=journalEntries.filter(x=>x.id!==id);
 accountingSaveInProgress=true;
 try{persistJsonBatch([[JOURNALKEY,next]]);journalEntries=next;syncAccountingSources();accountingSaveInProgress=false}
 catch(error){accountingSaveInProgress=false;rollbackPendingAccountingBatch();journalEntries=previous;return alert('حذف یا همگام‌سازی سند انجام نشد؛ سند قبلی حفظ شد.')}
 try{renderAccounting(true)}catch(error){console.error('Manual journal deleted but accounting view refresh failed',error)}
});
}
$('fsRefresh').onclick=fsRender;
$('fsCloseYear').onclick=fsCloseYear;
$('fsReopenYear').onclick=fsReopenYear;
$('fsFrom').value=String(Number(todayJalali().split('/')[0]))+'/01/01';
$('fsTo').value=todayJalali();
$('fsAsOf').value=todayJalali();
$('addJournalLine').onclick=()=>addJournalLine();
$('ledgerAccount').addEventListener('change',renderAccounting);
$('addLedgerAccount').onclick=()=>{const code=prompt('کد حساب (۳ تا ۸ رقم):');if(code===null)return;const c=faDigits(code).trim();if(!/^\d{3,8}$/.test(c)||chartAccounts.some(a=>a.code===c))return alert('کد حساب نامعتبر یا تکراری است.');const name=prompt('عنوان حساب:');if(name===null)return;const n=name.trim();if(!n||chartAccounts.some(a=>a.name===n))return alert('عنوان خالی یا تکراری است.');const type=prompt('ماهیت حساب را وارد کن: دارایی، بدهی، حقوق مالکانه، درآمد یا هزینه','دارایی');if(type===null)return;const types={'دارایی':'asset','بدهی':'liability','حقوق مالکانه':'equity','درآمد':'revenue','هزینه':'expense'},t=types[type.trim()];if(!t)return alert('ماهیت حساب معتبر نیست.');const next=[...chartAccounts,{code:c,name:n,type:t}];try{localStorage.setItem(CHARTKEY,JSON.stringify(next));chartAccounts=next}catch(error){return alert('حساب جدید ذخیره نشد؛ کدینگ قبلی حفظ شد.')}renderAccounting()};
$('journalForm').addEventListener('submit',e=>{
 e.preventDefault();
 const date=jalaliToIso($('journalDate').value),description=$('journalDescription').value.trim(),reference=$('journalRef').value.trim(),rows=[...document.querySelectorAll('.journal-line')];
 if(!date||!description)return alert('تاریخ و شرح سند را درست وارد کن.');
 if(rows.length<2)return alert('هر سند حداقل دو ردیف دارد.');
 const lines=[];
 for(const row of rows){
  const accountCode=row.querySelector('.j-account').value,debit=Number(faDigits(row.querySelector('.j-debit').value||'0')),credit=Number(faDigits(row.querySelector('.j-credit').value||'0'));
  if(!chartAccounts.some(a=>a.code===accountCode)||!Number.isSafeInteger(debit)||!Number.isSafeInteger(credit)||debit<0||credit<0||((debit>0)===(credit>0)))return alert('هر ردیف باید یک حساب و فقط یکی از مبلغ بدهکار یا بستانکار معتبر داشته باشد.');
  const dimensionApi=window.HesabyarBusiness;if(!dimensionApi||typeof dimensionApi.normalizeDimensions!=='function')return alert('ماژول ابعاد تحلیلی هنوز آماده نیست؛ دوباره تلاش کن.');let dimensions;try{dimensions=dimensionApi.normalizeDimensions({costCenterId:row.querySelector('.j-cost-center').value,projectId:row.querySelector('.j-project').value})}catch(error){return alert(error.message||'ابعاد تحلیلی ردیف معتبر نیست.')}lines.push({accountCode,debit,credit,...dimensions});
 }
 if(lines.some(line=>isOperationalCashAccount(chartAccounts.find(a=>String(a.code)===String(line.accountCode)))))return alert('ثبت مستقیم سند دستی روی صندوق یا بانک مجاز نیست؛ برای تغییر مانده نقدی از ثبت تراکنش یا انتقال وجه استفاده کن.');
 const d=journalTotal(lines,'debit'),c=journalTotal(lines,'credit');
 if(d===null||c===null)return alert('جمع بدهکار یا بستانکار از محدوده عدد صحیح امن خارج است. مبلغ‌ها را کاهش بده.');
 if(d<=0||d!==c)return alert('سند متوازن نیست؛ جمع بدهکار و بستانکار باید برابر و بیشتر از صفر باشد.');
 const editing=editingJournalId!==null,target=editing?journalEntries.find(v=>Number(v.id)===editingJournalId):null;
 if(editing&&(!target||target.sourceKey))return alert('سند دستی برای ویرایش در دسترس نیست.');
 try{accountingAssertPeriodOpen(date,editing?'ویرایش سند دستی':'ثبت سند دستی');if(editing)accountingAssertPeriodOpen(target.date,'ویرایش سند دستی')}catch(error){return alert(error.message)}
 const next=editing?journalEntries.map(v=>Number(v.id)===editingJournalId?{...v,date,description,reference,lines}:v):[...journalEntries,{id:nextRecordId(journalEntries),date,description,reference,lines}];
 accountingSaveInProgress=true;
 try{persistJsonBatch([[JOURNALKEY,next]]);journalEntries=next;syncAccountingSources();accountingSaveInProgress=false}
 catch(error){accountingSaveInProgress=false;rollbackPendingAccountingBatch();return alert('ثبت یا همگام‌سازی سند انجام نشد؛ فرم و اطلاعات قبلی حفظ شدند. خطا را برطرف کن و دوباره تلاش کن.')}
 cancelJournalEdit();
 try{renderAccounting(true)}catch(error){console.error('Manual journal saved but accounting view refresh failed',error)}
 alert(editing?'تغییرات سند حسابداری ذخیره شد.':'سند حسابداری متوازن ثبت شد.');
});
$('journalCancelEdit').onclick=cancelJournalEdit;
$('journalDate').value=todayJalali();addJournalLine();addJournalLine();renderAccounting();

