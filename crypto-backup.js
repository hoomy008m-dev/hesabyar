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
 function validateBackupStorage(storage){
  const arrayKeys=[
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
    if(!Array.isArray(order.lines)||order.lines.length<1)throw Error('سفارش رستورانی شماره '+(index+1)+' فاقد اقلام معتبر است؛ اطلاعات فعلی تغییری نکردند.');
    for(const line of order.lines){
     if(!line||typeof line!=='object'||Array.isArray(line)||!has('hesabyar_business_goods_v1',line.goodsId)||!Object.prototype.hasOwnProperty.call(data,'hesabyar_business_goods_v1'))throw Error('کالای یکی از اقلام سفارش رستورانی معتبر نیست؛ اطلاعات فعلی تغییری نکردند.');
     if(!Number.isFinite(Number(line.quantity))||Number(line.quantity)<=0||!Number.isSafeInteger(Number(line.unitPrice))||Number(line.unitPrice)<0)throw Error('تعداد یا قیمت یکی از اقلام سفارش رستورانی معتبر نیست؛ اطلاعات فعلی تغییری نکردند.');
    }
   }
  }
  if(Object.prototype.hasOwnProperty.call(data,'hesabyar_restaurant_kitchen_tickets_v1')){
   for(const [index,ticket] of get('hesabyar_restaurant_kitchen_tickets_v1').entries()){
    if(!Number.isInteger(ticket.lineIndex)||ticket.lineIndex<0||!Number.isFinite(Number(ticket.quantity))||Number(ticket.quantity)<=0)throw Error('ساختار تیکت آشپزخانه شماره '+(index+1)+' معتبر نیست؛ اطلاعات فعلی تغییری نکردند.');
   }
  }
  if(Object.prototype.hasOwnProperty.call(data,'hesabyar_journal_entries_v1')){
   const chart=get('hesabyar_chart_accounts_v1'),codes=new Set(chart.map(x=>String(x.code)));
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
  if(data&&data.storage&&typeof data.storage==='object'){
   const entries=Object.entries(data.storage);
   if(!entries.length||entries.some(([k,v])=>typeof k!=='string'||!k.startsWith('hesabyar_')||k==='hesabyar_security_pin_v1'||typeof v!=='string'))throw Error('ساختار یکی از بخش‌های فایل پشتیبان معتبر نیست؛ اطلاعات فعلی تغییری نکردند.');
   if(entries.length>500)throw Error('تعداد بخش‌های فایل پشتیبان غیرعادی است؛ اطلاعات فعلی تغییری نکردند.');
   try{for(const [,value] of entries)JSON.parse(value)}catch{throw Error('یکی از بخش‌های اطلاعات فایل پشتیبان خراب است؛ اطلاعات فعلی تغییری نکردند.');}
   validateBackupStorage(data.storage);
   const accepted=typeof appConfirm==='function'?await appConfirm('تمام داده‌های فعلی با محتوای فایل رمزگذاری‌شده جایگزین شود؟ ابتدا یک نسخه داخلی از اطلاعات فعلی ساخته می‌شود.'):confirm('تمام داده‌های فعلی با محتوای فایل رمزگذاری‌شده جایگزین شود؟ ابتدا یک نسخه داخلی از اطلاعات فعلی ساخته می‌شود.');
   if(!accepted)return;
   const before={};
   for(let i=0;i<localStorage.length;i++){const k=localStorage.key(i);if(k&&k.startsWith('hesabyar_')&&k!=='hesabyar_security_pin_v1'){const v=localStorage.getItem(k);if(v!==null)before[k]=v}}
   try{
    if(typeof createInternalBackup==='function'&&createInternalBackup('پیش از بازیابی فایل رمزگذاری‌شده')===false)throw Error('ساخت نسخه پشتیبان داخلی پیش از بازیابی ناموفق بود؛ اطلاعات فعلی تغییری نکردند.');
    const preRestore=localStorage.getItem('hesabyar_internal_backups_v1');
    for(let i=localStorage.length-1;i>=0;i--){const k=localStorage.key(i);if(k&&k.startsWith('hesabyar_')&&k!=='hesabyar_security_pin_v1')localStorage.removeItem(k)}
    for(const [k,v] of entries)localStorage.setItem(k,v);
    if(preRestore!==null)localStorage.setItem('hesabyar_internal_backups_v1',preRestore);
    await window.HesabyarVault?.flush?.();
    alert('بازیابی اطلاعات رمزگذاری‌شده انجام شد. برنامه دوباره بارگذاری می‌شود.');location.reload();
   }catch(e){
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