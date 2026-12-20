/* Hesabyar encrypted portable backups: PBKDF2 + AES-256-GCM. */
(()=> {
 'use strict';
 const $=id=>document.getElementById(id);
 const enc=new TextEncoder(),dec=new TextDecoder();
 const b64=a=>{let s='';for(let i=0;i<a.length;i+=0x8000)s+=String.fromCharCode(...a.subarray(i,Math.min(i+0x8000,a.length)));return btoa(s)};
 const unb64=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
 const random=n=>crypto.getRandomValues(new Uint8Array(n));
 async function derive(pass,salt,iterations){
  const material=await crypto.subtle.importKey('raw',enc.encode(pass),'PBKDF2',false,['deriveKey']);
  return crypto.subtle.deriveKey({name:'PBKDF2',salt,iterations,hash:'SHA-256'},material,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);
 }
 function currentBackup(){
  const data={app:'hesabyar',version:14,createdAt:new Date().toISOString(),storage:{}};
  for(let i=0;i<localStorage.length;i++){const k=localStorage.key(i);if(k&&k.startsWith('hesabyar_')&&k!=='hesabyar_security_pin_v1'){const v=localStorage.getItem(k);if(v!==null)data.storage[k]=v}}
  return data;
 }
 async function exportEncrypted(){
  if(!crypto.subtle)throw Error('مرورگر از Web Crypto پشتیبانی نمی‌کند؛ برنامه را از HTTPS باز کن.');
  const p=prompt('گذرواژه پشتیبان رمزگذاری‌شده را وارد کن (حداقل ۱۲ نویسه؛ بهتر است عبارت طولانی و غیرقابل‌حدس باشد):');
  if(p===null)return;
  if(p.length<12)throw Error('گذرواژه باید حداقل ۱۲ نویسه داشته باشد.');
  const p2=prompt('گذرواژه را دوباره وارد کن:');if(p2===null)return;if(p!==p2)throw Error('گذرواژه‌ها یکسان نیستند.');
  const salt=random(16),iv=random(12),iterations=310000,key=await derive(p,salt,iterations);
  const plain=enc.encode(JSON.stringify(currentBackup()));
  if(plain.length+16>50*1024*1024)throw Error('حجم اطلاعات پشتیبان با سربار رمزگذاری از سقف امن ۵۰ مگابایت بیشتر است.');
  const cipher=await crypto.subtle.encrypt({name:'AES-GCM',iv,tagLength:128,additionalData:enc.encode('hesabyar-backup-v2')},key,plain);
  const envelope={format:'hesabyar-encrypted-backup',version:2,algorithm:'AES-256-GCM',kdf:'PBKDF2-SHA-256',iterations,salt:b64(salt),iv:b64(iv),ciphertext:b64(new Uint8Array(cipher))};
  const blob=new Blob([JSON.stringify(envelope)],{type:'application/vnd.hesabyar.encrypted+json'});
  const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='hesabyar-encrypted-backup.hesabyar';a.click();setTimeout(()=>URL.revokeObjectURL(url),1500);
  alert('فایل پشتیبان رمزگذاری‌شده ساخته شد. گذرواژه را جداگانه و امن نگه دار؛ بدون آن بازیابی ممکن نیست.');
 }
 const validateBackupStorage=storage=>{
  const validate=window.HesabyarBackupValidation&&window.HesabyarBackupValidation.validateStorage;
  if(typeof validate!=='function')throw Error('اعتبارسنج مشترک فایل پشتیبان بارگذاری نشده است؛ اطلاعات فعلی تغییری نکردند.');
  return validate(storage);
 };

 async function decryptFile(file){
  if(file.size>70*1024*1024)throw Error('حجم فایل بیش از ۷۰ مگابایت است.');
  const env=JSON.parse(await file.text());
  if(!env||env.format!=='hesabyar-encrypted-backup'||![1,2].includes(env.version)||env.algorithm!=='AES-256-GCM'||env.kdf!=='PBKDF2-SHA-256')throw Error('ساختار فایل رمزگذاری‌شده معتبر نیست.');
  if(!Number.isInteger(env.iterations)||env.iterations<200000||env.iterations>1000000)throw Error('تنظیمات مشتق‌سازی کلید نامعتبر است.');
  if(typeof env.salt!=='string'||typeof env.iv!=='string'||typeof env.ciphertext!=='string')throw Error('ساختار کلید رمزگذاری فایل معتبر نیست.');
  let salt,iv,ciphertext;try{salt=unb64(env.salt);iv=unb64(env.iv);ciphertext=unb64(env.ciphertext)}catch{throw Error('بخش‌های رمزگذاری فایل خراب یا نامعتبر هستند.')} 
  if(salt.length!==16||iv.length!==12||ciphertext.length<16||ciphertext.length>50*1024*1024+16)throw Error('طول داده‌های رمزگذاری‌شده معتبر نیست.');
  if(!crypto.subtle)throw Error('مرورگر از Web Crypto پشتیبانی نمی‌کند؛ برنامه را از HTTPS باز کن.');
  const pass=prompt('گذرواژه‌ای را که هنگام ساخت این فایل تعیین کردی وارد کن:');if(pass===null)return null;
  const key=await derive(pass,salt,env.iterations);
  let bytes;try{bytes=await crypto.subtle.decrypt({name:'AES-GCM',iv,tagLength:128,...(env.version===2?{additionalData:enc.encode('hesabyar-backup-v2')}: {})},key,ciphertext)}catch{throw Error('گذرواژه اشتباه است یا فایل دستکاری/خراب شده است.')}
  const data=JSON.parse(dec.decode(bytes));
  if(!data||data.app!=='hesabyar'||(env.version===2?(!data.storage||typeof data.storage!=='object'||Array.isArray(data.storage)):!Array.isArray(data.hesabyar_transactions_v1)))throw Error('محتوای پشتیبان پس از رمزگشایی معتبر نیست.');
  return data;
 }
 async function triggerExistingRestore(data){
  if(window.HesabyarVault?.conflicted)throw Error('این تب به علت تعارض نسخه مخزن قفل شده است. برای جلوگیری از حذف تغییرات محلی، ابتدا از پنجره تعارض پشتیبان بگیر و سپس نسخه جدید مخزن را بارگذاری کن.');

  if(data&&data.storage&&typeof data.storage==='object'){
   const entries=Object.entries(data.storage);
   if(!entries.length||entries.some(([k,v])=>typeof k!=='string'||!k.startsWith('hesabyar_')||k==='hesabyar_security_pin_v1'||typeof v!=='string'))throw Error('ساختار یکی از بخش‌های فایل پشتیبان معتبر نیست؛ اطلاعات فعلی تغییری نکردند.');
   if(entries.length>500)throw Error('تعداد بخش‌های فایل پشتیبان غیرعادی است؛ اطلاعات فعلی تغییری نکردند.');
   try{for(const [,value] of entries)JSON.parse(value)}catch{throw Error('یکی از بخش‌های اطلاعات فایل پشتیبان خراب است؛ اطلاعات فعلی تغییری نکردند.');}
   validateBackupStorage(data.storage);
   const accepted=typeof appConfirm==='function'?await appConfirm('تمام داده‌های فعلی با محتوای فایل رمزگذاری‌شده جایگزین شود؟ ابتدا یک نسخه داخلی از اطلاعات فعلی ساخته می‌شود.'):confirm('تمام داده‌های فعلی با محتوای فایل رمزگذاری‌شده جایگزین شود؟ ابتدا یک نسخه داخلی از اطلاعات فعلی ساخته می‌شود.');
   if(!accepted)return;
   if(window.HesabyarVault?.conflicted)throw Error('در زمان تأیید بازیابی، تعارض مخزن رخ داد؛ ابتدا پشتیبان تغییرات محلی را از پنجره تعارض دریافت کن.');
   const before={};
   for(let i=0;i<localStorage.length;i++){const k=localStorage.key(i);if(k&&k.startsWith('hesabyar_')&&k!=='hesabyar_security_pin_v1'){const v=localStorage.getItem(k);if(v!==null)before[k]=v}}
   try{
    if(typeof createInternalBackup==='function'&&createInternalBackup('پیش از بازیابی فایل رمزگذاری‌شده')===false)throw Error('ساخت نسخه پشتیبان داخلی پیش از بازیابی ناموفق بود؛ اطلاعات فعلی تغییری نکردند.');
    const preRestore=localStorage.getItem('hesabyar_internal_backups_v1');
    if(typeof window.HesabyarVault?.replaceStorage==='function'){
     const replacement=Object.fromEntries(entries);
     if(preRestore!==null)replacement.hesabyar_internal_backups_v1=preRestore;
     await window.HesabyarVault.replaceStorage(replacement);
    }else{
     for(let i=localStorage.length-1;i>=0;i--){const k=localStorage.key(i);if(k&&k.startsWith('hesabyar_')&&k!=='hesabyar_security_pin_v1')localStorage.removeItem(k)}
     for(const [k,v] of entries)localStorage.setItem(k,v);
     if(preRestore!==null)localStorage.setItem('hesabyar_internal_backups_v1',preRestore);
     await window.HesabyarVault?.flush?.();
    }
    alert('بازیابی اطلاعات رمزگذاری‌شده انجام شد. برنامه دوباره بارگذاری می‌شود.');location.reload();
   }catch(e){
    if(window.HesabyarVault?.conflicted){alert('تعارض هم‌زمان هنگام بازیابی شناسایی شد. تغییرات پیش از بازیابی این تب در حافظه حفظ شده‌اند؛ از پنجره تعارض پشتیبان رمزگذاری‌شده بگیر و صفحه را نبند. '+(e.message||''));return}
    if(typeof window.HesabyarVault?.replaceStorage==='function'&&window.HesabyarVault.enabled){
     // The Vault replacement is atomic and restores its own in-memory snapshot
     // when IndexedDB commit fails. Do not run the legacy key-by-key rollback:
     // it would create a second write sequence after the failed transaction.
     alert('بازیابی انجام نشد؛ مخزن قبلی دست‌نخورده باقی ماند. '+(e.message||'خطای ذخیره‌سازی'));
     return;
    }
    try{
     for(let i=localStorage.length-1;i>=0;i--){const k=localStorage.key(i);if(k&&k.startsWith('hesabyar_')&&k!=='hesabyar_security_pin_v1')localStorage.removeItem(k)}
     for(const [k,v] of Object.entries(before))localStorage.setItem(k,v);
     await window.HesabyarVault?.flush?.();
     alert('بازیابی ناموفق بود؛ اطلاعات قبلی با موفقیت بازگردانده شد و تغییری باقی نماند. '+(e.message||''));
    }catch(rollbackError){
     alert('بازیابی و بازگردانی خودکار هر دو با خطا روبه‌رو شدند. برنامه را نبند و فایل پشتیبان اصلی را نگه دار. خطای بازیابی: '+(e.message||'')+' · خطای بازگردانی: '+(rollbackError.message||''));
    }
   }
   return;
  }

  const plain={app:'hesabyar',version:13,createdAt:data.createdAt};
  const map={transactions:'hesabyar_transactions_v1',categories:'hesabyar_categories_v1',reminders:'hesabyar_reminders_v1',accounts:'hesabyar_accounts_v1',budgets:'hesabyar_budgets_v1',openingBalances:'hesabyar_opening_balances_v1',openingDates:'hesabyar_opening_dates_v1',transfers:'hesabyar_transfers_v1',debts:'hesabyar_debts_v1',loans:'hesabyar_loans_v1',assets:'hesabyar_assets_v1',liabilities:'hesabyar_liabilities_v1',checks:'hesabyar_checks_v1',goals:'hesabyar_goals_v1',recurring:'hesabyar_recurring_v1',chartAccounts:'hesabyar_chart_accounts_v1',journalEntries:'hesabyar_journal_entries_v1'};
  for(const [field,key] of Object.entries(map))if(data[key]!==undefined)plain[field]=data[key];
  const legacyStorage={};
  for(const key of Object.values(map))if(data[key]!==undefined)legacyStorage[key]=JSON.stringify(data[key]);
  validateBackupStorage(legacyStorage);
  const file=new File([JSON.stringify(plain)],'hesabyar-decrypted-restore.json',{type:'application/json'});
  const input=$('restore');
  try{const dt=new DataTransfer();dt.items.add(file);input.files=dt.files;input.dispatchEvent(new Event('change',{bubbles:true}));}
  catch{const blob=new Blob([JSON.stringify(plain,null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='hesabyar-decrypted-restore.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1500);alert('این مرورگر اجازه انتقال امن فایل به فرم بازیابی را نداد. فایل JSON رمزگشایی‌شده دانلود شد؛ آن را با گزینه «بازیابی پشتیبان» وارد کن و پس از بازیابی، فایل موقت را امن حذف کن.');}
 }
 function initEncryptedBackupUI(){
  const btn=$('backup'),restoreBtn=$('encryptedRestoreBtn'),file=$('encryptedRestoreFile');
  if(btn)btn.addEventListener('click',()=>exportEncrypted().catch(e=>alert(e.message||'ساخت فایل ناموفق بود.')));
  if(restoreBtn&&file)restoreBtn.addEventListener('click',()=>file.click());
  if(file)file.addEventListener('change',async()=>{try{if(!file.files[0])return;const data=await decryptFile(file.files[0]);if(data)await triggerExistingRestore(data)}catch(e){alert(e.message||'رمزگشایی فایل ناموفق بود.')}finally{file.value=''}});
 }
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',initEncryptedBackupUI,{once:true});else initEncryptedBackupUI();
})();