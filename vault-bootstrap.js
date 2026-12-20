/* Hesabyar encrypted local vault. All app data is encrypted at rest; plaintext exists only in the unlocked tab's memory. */
(()=>{'use strict';
const VAULT_KEY='__hesabyar_vault_v1', PIN_KEY='hesabyar_security_pin_v1', MARK='__hesabyar_vault_ready_once';
const ACCOUNT_USER_KEY='hesabyar_account_user_v1', ACTIVE_WORKSPACE_KEY='hesabyar_active_workspace_v1';
function selectedWorkspaceId(){try{const user=sessionStorage.getItem(ACCOUNT_USER_KEY)||'',id=sessionStorage.getItem(ACTIVE_WORKSPACE_KEY)||'';return user&&/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)?id:''}catch{return ''}}
function currentVaultKey(){const id=selectedWorkspaceId();return id?'workspace:'+id:'primary'}
function currentDeviceKey(){const id=selectedWorkspaceId();return id?'device-key:'+id:'device-key'}
function assertVaultIdentity(){
 const selected=currentVaultKey(),device=currentDeviceKey();
 if(!activeVaultKey||selected!==activeVaultKey||device!==activeDeviceKey){
  const reason='حساب یا فضای مالی این تب پس از بازشدن مخزن تغییر کرده است؛ ذخیره متوقف شد تا اطلاعات به فضای اشتباه نوشته نشوند.';
  enterVaultConflict(activeVaultKey||selected,reason);
  throw Error(reason);
 }
}
const ITER=310000, enc=new TextEncoder(), dec=new TextDecoder();
const raw=window.localStorage, proto=Storage.prototype;
const native={get:proto.getItem,set:proto.setItem,remove:proto.removeItem,key:proto.key,clear:proto.clear,length:Object.getOwnPropertyDescriptor(proto,'length')};
const b64=a=>{let s='';for(let i=0;i<a.length;i+=0x8000)s+=String.fromCharCode(...a.subarray(i,Math.min(i+0x8000,a.length)));return btoa(s)}, unb64=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
const rand=n=>crypto.getRandomValues(new Uint8Array(n));
const copy=o=>JSON.parse(JSON.stringify(o));
let data=Object.create(null), cryptoKey=null, activeVaultKey=null, activeDeviceKey=null, activeIterations=ITER, lastPersistedEnvelope=null, revision=0, savedRevision=0, timer=0, chain=Promise.resolve(), active=false, conflicted=false, busy=false, replacing=false, startupGrant=false;
function rawGet(k){return native.get.call(raw,k)}
function rawSet(k,v){return native.set.call(raw,k,v)}
function rawRemove(k){return native.remove.call(raw,k)}
function rawKeys(){const out=[],limit=native.length&&native.length.get?native.length.get.call(raw):10000;for(let i=0;i<limit;i++){const k=native.key.call(raw,i);if(k===null)break;if(k!==undefined)out.push(k)}return out}
function vaultDb(){return new Promise((resolve,reject)=>{if(!('indexedDB'in window))return reject(Error('این مرورگر از IndexedDB پشتیبانی نمی‌کند.'));const req=indexedDB.open('hesabyar-secure-vault',1);req.onupgradeneeded=()=>{if(!req.result.objectStoreNames.contains('vault'))req.result.createObjectStore('vault')};req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error||Error('بازکردن مخزن امن ناموفق بود.'))})}
async function vaultGet(key=currentVaultKey()){const db=await vaultDb();return new Promise((resolve,reject)=>{const tx=db.transaction('vault','readonly'),req=tx.objectStore('vault').get(key);req.onsuccess=()=>resolve(req.result||null);req.onerror=()=>reject(req.error||Error('خواندن مخزن امن ناموفق بود.'));tx.oncomplete=()=>db.close();tx.onerror=()=>{db.close();reject(tx.error||Error('خواندن مخزن امن ناموفق بود.'))}})}
async function vaultGetDeviceKey(key=currentDeviceKey()){const db=await vaultDb();return new Promise((resolve,reject)=>{const tx=db.transaction('vault','readonly'),req=tx.objectStore('vault').get(key);req.onsuccess=()=>resolve(req.result||null);req.onerror=()=>reject(req.error||Error('خواندن کلید دستگاه ناموفق بود.'));tx.oncomplete=()=>db.close();tx.onerror=()=>{db.close();reject(tx.error||Error('خواندن کلید دستگاه ناموفق بود.'))}})}
async function vaultSetDeviceKey(value,key=currentDeviceKey()){const db=await vaultDb();return new Promise((resolve,reject)=>{const tx=db.transaction('vault','readwrite');tx.objectStore('vault').put(value,key);tx.oncomplete=()=>{db.close();resolve()};tx.onerror=()=>{db.close();reject(tx.error||Error('ذخیره کلید دستگاه ناموفق بود.'))};tx.onabort=()=>{db.close();reject(tx.error||Error('ذخیره کلید دستگاه لغو شد.'))}})}
async function vaultDeleteDeviceKey(key=currentDeviceKey()){const db=await vaultDb();return new Promise((resolve,reject)=>{const tx=db.transaction('vault','readwrite');tx.objectStore('vault').delete(key);tx.oncomplete=()=>{db.close();resolve()};tx.onerror=()=>{db.close();reject(tx.error||Error('حذف کلید دستگاه ناموفق بود.'))}})}
async function vaultSet(value,key=currentVaultKey()){const db=await vaultDb();return new Promise((resolve,reject)=>{const tx=db.transaction('vault','readwrite');tx.objectStore('vault').put(value,key);tx.oncomplete=()=>{db.close();resolve()};tx.onerror=()=>{db.close();reject(tx.error||Error('ذخیره مخزن امن ناموفق بود.'))};tx.onabort=()=>{db.close();reject(tx.error||Error('ذخیره مخزن امن لغو شد.'))}})}
async function vaultCompareAndSet(value,key,expected){
 const db=await vaultDb();
 return new Promise((resolve,reject)=>{
  const tx=db.transaction('vault','readwrite'),store=tx.objectStore('vault');let conflict=false,settled=false;
  const finish=(fn,result)=>{if(settled)return;settled=true;db.close();fn(result)};
  const req=store.get(key);
  req.onsuccess=()=>{
   const current=req.result||null;
   if(JSON.stringify(current)!==JSON.stringify(expected)){conflict=true;tx.abort();return}
   store.put(value,key);
  };
  req.onerror=()=>{try{tx.abort()}catch{}};
  tx.oncomplete=()=>finish(resolve,true);
  tx.onabort=()=>conflict?finish(resolve,false):finish(reject,tx.error||Error('ذخیره امن به علت خطای تراکنش لغو شد.'));
 });
}
async function vaultDelete(key=currentVaultKey()){const db=await vaultDb();return new Promise((resolve,reject)=>{const tx=db.transaction('vault','readwrite');tx.objectStore('vault').delete(key);tx.oncomplete=()=>{db.close();resolve()};tx.onerror=()=>{db.close();reject(tx.error)}})}
async function migrateLegacyVaultToWorkspace(){
 const target=currentVaultKey();if(target==='primary')return null;
 const db=await vaultDb();return new Promise((resolve,reject)=>{
  const tx=db.transaction('vault','readwrite'),store=tx.objectStore('vault');let moved=null;
  const targetReq=store.get(target);targetReq.onsuccess=()=>{
   if(targetReq.result){moved=targetReq.result;return}
   const legacyReq=store.get('primary');legacyReq.onsuccess=()=>{
    if(!legacyReq.result)return;
    if(!confirm('اطلاعات رمزگذاری‌شده قدیمی این دستگاه هنوز به فضای مالی مشخصی متصل نیست. آیا آن را فقط به فضای مالی انتخاب‌شده منتقل کنیم؟ نسخه اصلی پس از انتقال موفق حذف می‌شود و سایر فضاها خالی و مستقل می‌مانند.')){moved={__hesabyarMigrationDeclined:true};return}
    moved=legacyReq.result;store.put(moved,target);
    const deviceReq=store.get('device-key');deviceReq.onsuccess=()=>{if(deviceReq.result)store.put(deviceReq.result,currentDeviceKey());store.delete('primary');store.delete('device-key')};
   };
  };
  tx.oncomplete=()=>{db.close();resolve(moved)};
  tx.onerror=()=>{db.close();reject(tx.error||Error('انتقال امن مخزن قدیمی ناموفق بود.'))};
  tx.onabort=()=>{db.close();reject(tx.error||Error('انتقال مخزن قدیمی لغو شد؛ اطلاعات اصلی دست‌نخورده باقی ماند.'))};
 });
}
async function derive(pass,salt,iterations=ITER){
 const material=await crypto.subtle.importKey('raw',enc.encode(pass),'PBKDF2',false,['deriveKey']);
 return crypto.subtle.deriveKey({name:'PBKDF2',salt,iterations,hash:'SHA-256'},material,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);
}
async function seal(obj,key){
 const iv=rand(12),plain=enc.encode(JSON.stringify(obj));
 // AES-GCM appends a 16-byte authentication tag to the plaintext.
 if(plain.length+16>50*1024*1024)throw Error('حجم اطلاعات مخزن از سقف امن ۵۰ مگابایت بیشتر است؛ داده‌های قبلی دست‌نخورده باقی ماندند.');
 const cipher=await crypto.subtle.encrypt({name:'AES-GCM',iv,tagLength:128,additionalData:enc.encode('hesabyar-vault-v1')},key,plain);
 return {format:'hesabyar-vault',version:1,algorithm:'AES-256-GCM',kdf:'PBKDF2-SHA-256',iterations:activeIterations,salt:window.__hesabyarVaultSalt,iv:b64(iv),ciphertext:b64(new Uint8Array(cipher))};
}
async function openEnvelope(env,pass){
 if(!env||env.format!=='hesabyar-vault'||env.version!==1||env.algorithm!=='AES-256-GCM'||env.kdf!=='PBKDF2-SHA-256'||!Number.isInteger(env.iterations)||env.iterations<200000||env.iterations>1000000)throw Error('ساختار مخزن رمزگذاری‌شده معتبر نیست.');
 const salt=unb64(env.salt),iv=unb64(env.iv),cipher=unb64(env.ciphertext);
 if(salt.length!==16||iv.length!==12||cipher.length<16||cipher.length>50*1024*1024+16)throw Error('داده رمزگذاری‌شده ناقص یا نامعتبر است.');
 const key=(pass&&typeof pass==='object'&&pass.type==='secret'&&pass.algorithm?.name==='AES-GCM')?pass:await derive(pass,salt,env.iterations);
 let plain;try{plain=await crypto.subtle.decrypt({name:'AES-GCM',iv,tagLength:128,additionalData:enc.encode('hesabyar-vault-v1')},key,cipher)}catch{throw Error('گذرواژه اشتباه است یا اطلاعات رمزگذاری‌شده آسیب دیده است.')}
 const obj=JSON.parse(dec.decode(plain));
 if(!obj||obj.app!=='hesabyar'||obj.version!==1||!obj.storage||typeof obj.storage!=='object'||Array.isArray(obj.storage))throw Error('ساختار اطلاعات پس از رمزگشایی معتبر نیست.');
 for(const [k,v] of Object.entries(obj.storage)){if(!k.startsWith('hesabyar_')||k===PIN_KEY||typeof v!=='string')throw Error('ساختار یکی از بخش‌های اطلاعات معتبر نیست.')}
 return {key,storage:obj.storage};
}
function snapshot(){return Object.fromEntries(Object.entries(data))}
function showVaultConflict(){
 if(document.getElementById('hesabyarVaultConflict'))return;
 const overlay=document.createElement('section');overlay.id='hesabyarVaultConflict';overlay.dir='rtl';overlay.setAttribute('role','alertdialog');overlay.setAttribute('aria-modal','true');overlay.setAttribute('aria-labelledby','hesabyarVaultConflictTitle');
 overlay.style.cssText='position:fixed;inset:0;z-index:2147483000;background:#080d16f5;color:#f7f8fb;display:grid;place-items:center;padding:20px;font:15px/2 Tahoma,Arial';
 overlay.innerHTML='<div style="width:min(560px,100%);max-height:90vh;overflow:auto;background:#151d2a;border:1px solid #c49b55;border-radius:18px;padding:22px;box-shadow:0 20px 80px #000"><h2 id="hesabyarVaultConflictTitle" style="color:#e8c477;margin:0 0 10px">تعارض اطلاعات بین دو تب</h2><p>نسخه مخزن، حساب یا فضای مالی این تب تغییر کرده است. حساب‌یار ذخیره را متوقف کرده تا اطلاعات به فضای اشتباه نوشته نشوند.</p><p><strong>تغییرات محلی این تب هنوز در حافظه همین صفحه هستند، اما در مخزن امن ذخیره نشده‌اند.</strong> صفحه را نبند، تازه‌سازی نکن و از فضای مالی خارج نشو تا از تغییرات محلی نسخه پشتیبان بگیری.</p><button id="hesabyarConflictBackup" type="button" style="width:100%;padding:13px;border:0;border-radius:10px;background:#d8b46a;color:#111;font-weight:bold">دریافت پشتیبان رمزگذاری‌شده از تغییرات این تب</button><p id="hesabyarConflictStatus" role="status" style="min-height:2em"></p><button id="hesabyarConflictReload" type="button" hidden style="width:100%;padding:12px;border:1px solid #8793a5;border-radius:10px;background:transparent;color:#fff">بارگذاری نسخه جدید مخزن</button></div>';
 document.body.appendChild(overlay);
 const status=overlay.querySelector('#hesabyarConflictStatus'),backup=overlay.querySelector('#hesabyarConflictBackup'),reload=overlay.querySelector('#hesabyarConflictReload');
 backup.addEventListener('click',async()=>{const pass=prompt('برای پشتیبان رمزگذاری‌شده یک گذرواژه جداگانه و حداقل ۱۲ نویسه‌ای وارد کن:');if(pass===null)return;if(pass.length<12){status.textContent='گذرواژه باید حداقل ۱۲ نویسه داشته باشد.';return}backup.disabled=true;try{await makeBackup(snapshot(),pass);status.textContent='درخواست ساخت پشتیبان انجام شد. فایل دانلودشده را در محل امن نگه دار.';reload.hidden=false}catch(error){status.textContent=error.message||'ساخت پشتیبان ناموفق بود.'}finally{backup.disabled=false}});
 reload.addEventListener('click',()=>{if(confirm('آیا فایل پشتیبان تغییرات محلی را دریافت و در محل امن نگهداری کرده‌ای؟ پس از ادامه، این تب با نسخه جدید مخزن بارگذاری می‌شود.'))location.reload()});
}
function enterVaultConflict(key,message='مخزن در تب یا دستگاه دیگری تغییر کرده است.'){
 if(conflicted)return;
 conflicted=true;clearTimeout(timer);
 const detail={key,message};
 window.dispatchEvent(new CustomEvent('hesabyar-vault-conflict',{detail}));
 showVaultConflict();
}
async function persistNow(){
 if(!active)return;
 if(conflicted)throw Error('این تب به علت تعارض نسخه مخزن قفل شده است؛ ابتدا پشتیبان تغییرات محلی را دریافت کن.');
 assertVaultIdentity();
 const target=revision, snap=snapshot();
 chain=chain.catch(()=>{}).then(async()=>{
  if(conflicted)throw Error('ذخیره از تب قدیمی پس از تعارض مسدود شد.');
  const env=await seal({app:'hesabyar',version:1,updatedAt:new Date().toISOString(),storage:snap},cryptoKey);
  assertVaultIdentity();
  const key=activeVaultKey,expected=lastPersistedEnvelope;
  if(!expected)throw Error('نسخه مبنای مخزن مشخص نیست؛ برای جلوگیری از بازنویسی ناخواسته ذخیره متوقف شد.');
  const stored=await vaultCompareAndSet(env,key,expected);
  if(!stored){enterVaultConflict(key);throw Error('تعارض نوشتن هم‌زمان شناسایی شد؛ نسخه جدیدتر دست‌نخورده ماند. تغییرات محلی این تب فقط تا زمان بسته‌شدن صفحه در حافظه باقی می‌مانند.');}
  lastPersistedEnvelope=copy(env);savedRevision=target;window.dispatchEvent(new Event('hesabyar:data-changed'));
 });
 await chain;
 if(revision!==savedRevision)await persistNow();
}
function schedule(){if(conflicted)return;revision++;clearTimeout(timer);timer=setTimeout(()=>persistNow().catch(e=>{console.error('Hesabyar vault save failed',e);window.dispatchEvent(new CustomEvent('hesabyar-vault-error',{detail:String(e.message||e)}))}),350)}
function keysForStorage(){
 const keys=Object.keys(data);
 for(const k of rawKeys()){if(k&&k!==VAULT_KEY&&!keys.includes(k))keys.push(k)}
 return keys;
}
function patchStorage(){
 if(proto.__hesabyarVaultPatched)return;
 Object.defineProperty(proto,'__hesabyarVaultPatched',{value:true});
 proto.getItem=function(k){if(this!==raw)return native.get.call(this,k);k=String(k);if(k===VAULT_KEY)return null;if(k.startsWith('hesabyar_')&&k!==PIN_KEY)return Object.prototype.hasOwnProperty.call(data,k)?data[k]:null;return native.get.call(this,k)};
 proto.setItem=function(k,v){if(this!==raw)return native.set.call(this,k,v);k=String(k);v=String(v);if(k.startsWith('hesabyar_')&&k!==PIN_KEY&&k!==VAULT_KEY){if(conflicted)throw Error('این تب به علت تعارض مخزن قفل شده است؛ ابتدا پشتیبان تغییرات محلی را دریافت کن.');if(replacing)throw Error('بازیابی اطلاعات در حال انجام است؛ پس از پایان بازیابی دوباره تلاش کن.');data[k]=v;rawRemove(k);schedule();return}return native.set.call(this,k,v)};
 proto.removeItem=function(k){if(this!==raw)return native.remove.call(this,k);k=String(k);if(k.startsWith('hesabyar_')&&k!==PIN_KEY&&k!==VAULT_KEY){if(conflicted)throw Error('این تب به علت تعارض مخزن قفل شده است؛ ابتدا پشتیبان تغییرات محلی را دریافت کن.');if(replacing)throw Error('بازیابی اطلاعات در حال انجام است؛ پس از پایان بازیابی دوباره تلاش کن.');delete data[k];rawRemove(k);schedule();return}return native.remove.call(this,k)};
 proto.key=function(i){if(this!==raw)return native.key.call(this,i);const ks=keysForStorage();return Number.isInteger(i)&&i>=0?ks[i]??null:null};
 const vaultLengthGetter=function(){if(this!==raw)return native.length&&native.length.get?native.length.get.call(this):0;return keysForStorage().length};try{Object.defineProperty(proto,'length',{configurable:true,get:vaultLengthGetter})}catch(e){try{Object.defineProperty(raw,'length',{configurable:true,get:vaultLengthGetter})}catch(e2){console.warn('Storage length wrapper unavailable',e2)}}
 proto.clear=function(){if(this!==raw)return native.clear.call(this);if(conflicted)throw Error('این تب به علت تعارض مخزن قفل شده است؛ ابتدا پشتیبان تغییرات محلی را دریافت کن.');if(replacing)throw Error('بازیابی اطلاعات در حال انجام است؛ پس از پایان بازیابی دوباره تلاش کن.');data=Object.create(null);for(const k of rawKeys().reverse()){if(k&&k!==VAULT_KEY&&k!==PIN_KEY)rawRemove(k)}schedule()};
}
function collectPlain(){
 const out=Object.create(null);
 for(const k of rawKeys()){if(k&&k.startsWith('hesabyar_')&&k!==PIN_KEY&&k!==VAULT_KEY){const v=rawGet(k);if(v!==null)out[k]=v}}
 return out;
}
async function makeBackup(storage,pass){
 const salt=rand(16),iv=rand(12),key=await derive(pass,salt,ITER);
 const payload={app:'hesabyar',version:2,createdAt:new Date().toISOString(),storage},plain=enc.encode(JSON.stringify(payload));
 if(plain.length+16>50*1024*1024)throw Error('حجم اطلاعات برای ساخت فایل پشتیبان از ۵۰ مگابایت بیشتر است؛ داده‌های قبلی دست‌نخورده باقی ماندند.');
 const cipher=await crypto.subtle.encrypt({name:'AES-GCM',iv,tagLength:128,additionalData:enc.encode('hesabyar-backup-v2')},key,plain);
 const envelope={format:'hesabyar-encrypted-backup',version:2,algorithm:'AES-256-GCM',kdf:'PBKDF2-SHA-256',iterations:ITER,salt:b64(salt),iv:b64(iv),ciphertext:b64(new Uint8Array(cipher))};
 const blob=new Blob([JSON.stringify(envelope)],{type:'application/vnd.hesabyar.encrypted+json'});
 const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='hesabyar-full-encrypted-backup.hesabyar';document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),5000);
}
function blocked(message){
 document.body.innerHTML='<main dir="rtl" style="max-width:560px;margin:8vh auto;padding:24px;color:#f4f6fb;background:#121722;border:1px solid #334155;border-radius:20px;font:15px/2 Tahoma,Arial;text-align:center"><h2>قفل امنیتی حساب‌یار</h2><p id="vaultBlockMessage"></p><button id="vaultRetry" style="padding:12px 22px;border:0;border-radius:12px;background:#d8b46a;font-weight:bold">تلاش دوباره</button><hr style="border-color:#334155;margin:22px 0"><h3>حفظ داده‌های محلیِ بازیابی‌نشده</h3><p>اگر داده قدیمی خارج از فضای مالی شناسایی شده، می‌توانی قبل از هر اقدام دیگری از همان داده‌ها یک فایل پشتیبان رمزگذاری‌شده مستقل بسازی. این کار داده فعلی فضای مالی را تغییر نمی‌دهد.</p><button id="vaultOrphanBackup" style="padding:12px 22px;border:1px solid #d8b46a;border-radius:10px;background:transparent;color:#f4f6fb;font-weight:bold">ساخت پشتیبان رمزگذاری‌شده از داده‌های باقی‌مانده</button><p id="vaultOrphanStatus" role="status"></p><hr style="border-color:#334155;margin:22px 0"><h3>بازیابی از فایل پشتیبان رمزگذاری‌شده</h3><p>اگر گذرواژه مخزن را فراموش کرده‌ای، با فایل پشتیبان کامل و گذرواژه همان فایل می‌توانی مخزن تازه بسازی.</p><input id="vaultRecoveryFile" type="file" accept=".hesabyar,application/json" style="display:block;width:100%;margin:10px 0;padding:10px"><input id="vaultBackupPass" type="password" autocomplete="current-password" placeholder="گذرواژه فایل پشتیبان" style="display:block;width:100%;margin:10px 0;padding:12px"><input id="vaultNewPass" type="password" autocomplete="new-password" placeholder="گذرواژه جدید مخزن (حداقل ۱۲ نویسه)" style="display:block;width:100%;margin:10px 0;padding:12px"><input id="vaultNewPass2" type="password" autocomplete="new-password" placeholder="تکرار گذرواژه جدید" style="display:block;width:100%;margin:10px 0;padding:12px"><button id="vaultRecover" style="padding:12px 22px;border:0;border-radius:12px;background:#d8b46a;font-weight:bold">بازیابی و ساخت مخزن جدید</button><p id="vaultRecoveryStatus" role="status"></p></main>';
 document.getElementById('vaultBlockMessage').textContent=message;
 document.getElementById('vaultRetry').onclick=()=>location.reload();
 document.getElementById('vaultOrphanBackup').onclick=async()=>{const status=document.getElementById('vaultOrphanStatus');try{const residue=collectPlain(),keys=Object.keys(residue);if(!keys.length)throw Error('داده محلیِ باقی‌مانده‌ای برای پشتیبان‌گیری پیدا نشد.');const pass=prompt('برای فایل پشتیبان داده‌های باقی‌مانده، یک گذرواژه مستقل حداقل ۱۲ نویسه‌ای تعیین کن:');if(pass===null)return;if(pass.length<12)throw Error('گذرواژه باید حداقل ۱۲ نویسه داشته باشد.');const again=prompt('گذرواژه فایل پشتیبان را دوباره وارد کن:');if(again===null)return;if(pass!==again)throw Error('دو گذرواژه یکسان نیستند.');await makeBackup(residue,pass);status.textContent='فایل پشتیبان رمزگذاری‌شده از '+keys.length+' بخش داده باقی‌مانده ساخته شد. فضای مالی فعلی تغییر نکرد.'}catch(error){status.textContent=error.message||'ساخت پشتیبان داده‌های باقی‌مانده ناموفق بود.'}};
 document.getElementById('vaultRecover').onclick=async()=>{
  const status=document.getElementById('vaultRecoveryStatus');
  try{
   const file=document.getElementById('vaultRecoveryFile').files[0],backupPass=document.getElementById('vaultBackupPass').value,newPass=document.getElementById('vaultNewPass').value,newPass2=document.getElementById('vaultNewPass2').value;
   if(!file)throw Error('ابتدا فایل پشتیبان را انتخاب کن.');
   if(file.size>70*1024*1024)throw Error('حجم فایل بیش از ۷۰ مگابایت است.');
   if(newPass.length<12)throw Error('گذرواژه جدید باید حداقل ۱۲ نویسه داشته باشد.');
   if(newPass!==newPass2)throw Error('تکرار گذرواژه جدید یکسان نیست.');
   const env=JSON.parse(await file.text());
   if(!env||env.format!=='hesabyar-encrypted-backup'||env.version!==2||env.algorithm!=='AES-256-GCM'||env.kdf!=='PBKDF2-SHA-256')throw Error('این نسخه پشتیبان کامل و رمزگذاری‌شده حساب‌یار نیست.');
   if(!Number.isInteger(env.iterations)||env.iterations<200000||env.iterations>1000000)throw Error('تنظیمات رمزگذاری فایل نامعتبر است.');
    const saltBytes=unb64(env.salt),ivBytes=unb64(env.iv),cipherBytes=unb64(env.ciphertext);
    if(saltBytes.length!==16||ivBytes.length!==12||cipherBytes.length<16||cipherBytes.length>50*1024*1024+16)throw Error('طول داده‌های رمزگذاری‌شده فایل معتبر نیست.');
   const backupKey=await derive(backupPass,unb64(env.salt),env.iterations);
   let bytes;try{bytes=await crypto.subtle.decrypt({name:'AES-GCM',iv:unb64(env.iv),tagLength:128,additionalData:enc.encode('hesabyar-backup-v2')},backupKey,unb64(env.ciphertext))}catch{throw Error('گذرواژه فایل اشتباه است یا فایل آسیب دیده است.')}
   const payload=JSON.parse(dec.decode(bytes)),storage=payload&&payload.storage;
   if(!payload||payload.app!=='hesabyar'||payload.version!==2||!storage||typeof storage!=='object'||Array.isArray(storage))throw Error('اطلاعات فایل پشتیبان معتبر نیست.');
   const storageEntries=Object.entries(storage);
   if(!storageEntries.length||storageEntries.length>500)throw Error('تعداد بخش‌های فایل پشتیبان معتبر نیست.');
   for(const [k,val] of storageEntries){if(typeof k!=='string'||!k.startsWith('hesabyar_')||k===PIN_KEY||typeof val!=='string')throw Error('یکی از بخش‌های فایل پشتیبان ساختار معتبری ندارد.');try{JSON.parse(val)}catch{throw Error('محتوای یکی از بخش‌های فایل پشتیبان خراب است؛ مخزن فعلی تغییری نکرد.')}}
    if(!window.HesabyarBackupValidation||typeof window.HesabyarBackupValidation.validateStorage!=='function')throw Error('اعتبارسنج مشترک فایل پشتیبان بارگذاری نشده است؛ مخزن فعلی تغییری نکرد.');
    window.HesabyarBackupValidation.validateStorage(storage);
   const salt=rand(16),iv=rand(12),key=await derive(newPass,salt,ITER);
   const cipher=await crypto.subtle.encrypt({name:'AES-GCM',iv,tagLength:128,additionalData:enc.encode('hesabyar-vault-v1')},key,enc.encode(JSON.stringify({app:'hesabyar',version:1,restoredAt:new Date().toISOString(),storage})));
   const vaultEnv={format:'hesabyar-vault',version:1,algorithm:'AES-256-GCM',kdf:'PBKDF2-SHA-256',iterations:ITER,salt:b64(salt),iv:b64(iv),ciphertext:b64(new Uint8Array(cipher))};
   const verify=await openEnvelope(vaultEnv,newPass);if(JSON.stringify(verify.storage)!==JSON.stringify(storage))throw Error('آزمون صحت بازیابی ناموفق بود.');
   const targetKey=activeVaultKey||currentVaultKey(),existingVault=await vaultGet(targetKey),legacyVault=rawGet(VAULT_KEY),hasExisting=!!existingVault||legacyVault!==null;
   if(hasExisting&&!confirm('در این فضای مالی از قبل یک مخزن رمزگذاری‌شده وجود دارد. آیا مطمئنی نسخه فعلی با اطلاعات فایل پشتیبان جایگزین شود؟ نسخه قبلی ابتدا به‌عنوان پشتیبان داخلی نگهداری می‌شود.'))throw Error('بازیابی لغو شد؛ مخزن فعلی دست‌نخورده باقی ماند.');
   if(existingVault)await vaultSet(existingVault,'pre-recovery:'+targetKey+':'+Date.now());else if(legacyVault!==null)await vaultSet(legacyVault,'pre-recovery:'+targetKey+':'+Date.now());
   const replaced=await vaultCompareAndSet(vaultEnv,targetKey,existingVault||null);if(!replaced)throw Error('مخزن در تب دیگری تغییر کرده است؛ بازیابی بدون جایگزینی متوقف شد. صفحه را تازه‌سازی و وضعیت را دوباره بررسی کن.');lastPersistedEnvelope=copy(vaultEnv);const saved=await vaultGet(targetKey),savedCheck=await openEnvelope(saved,newPass);if(JSON.stringify(savedCheck.storage)!==JSON.stringify(storage))throw Error('بررسی ذخیره مخزن بازیابی‌شده ناموفق بود.');
   for(const k of rawKeys().reverse()){if(k&&k.startsWith('hesabyar_')&&k!==PIN_KEY)rawRemove(k)}rawRemove(VAULT_KEY);
   status.textContent='بازیابی موفق بود؛ برنامه دوباره بارگذاری می‌شود.';
   setTimeout(()=>location.reload(),500);
  }catch(e){status.textContent=e.message||'بازیابی انجام نشد.'}
 };
}
async function askBackupPass(vaultPass){
 while(true){
  const p=prompt('برای فایل پشتیبان یک گذرواژه جداگانه و حداقل ۱۲ کاراکتری تعیین کن. این گذرواژه را جدا از گذرواژه مخزن نگه دار:');
  if(p===null)throw Error('ساخت فایل پشتیبان لغو شد.');
  if(p.length<12){alert('گذرواژه فایل پشتیبان باید حداقل ۱۲ نویسه داشته باشد.');continue}
  if(p===vaultPass){alert('برای اینکه فایل پشتیبان راه بازیابی مستقل باشد، گذرواژه آن باید با گذرواژه مخزن متفاوت باشد.');continue}
  const p2=prompt('گذرواژه فایل پشتیبان را دوباره وارد کن:');
  if(p2===null)throw Error('ساخت فایل پشتیبان لغو شد.');
  if(p!==p2){alert('دو گذرواژه فایل پشتیبان یکسان نیستند.');continue}
  return p;
 }
}
async function askPass(first){
 while(true){
  const p=prompt(first?'برای فعال‌سازی رمزگذاری اطلاعات، یک گذرواژه مستقل حداقل ۱۲ کاراکتری بساز. آن را در جای امن نگه دار؛ فراموشی آن یعنی از دست رفتن امکان بازیابی.':'گذرواژه مخزن رمزگذاری‌شده حساب‌یار را وارد کن:');
  if(p===null)throw Error('ورود گذرواژه لغو شد.');
  if(p.length<12){alert('گذرواژه باید حداقل ۱۲ نویسه داشته باشد.');continue}
  if(first){const p2=prompt('گذرواژه را دوباره وارد کن:');if(p2===null)throw Error('راه‌اندازی لغو شد.');if(p!==p2){alert('دو گذرواژه یکسان نیستند.');continue}}
  return p;
 }
}
async function initialize(){
 if(!crypto.subtle||!window.isSecureContext)throw Error('رمزگذاری فقط در مرورگر امن و HTTPS در دسترس است. برنامه را از نشانی رسمی HTTPS باز کن.');
 activeVaultKey=currentVaultKey();activeDeviceKey=currentDeviceKey();
 let existing=await migrateLegacyVaultToWorkspace();
 if(existing?.__hesabyarMigrationDeclined)throw Error('انتقال مخزن قدیمی به فضای مالی جدید رد شد؛ برای جلوگیری از ساخت فضای مالی با داده‌های نامشخص، راه‌اندازی متوقف شد. فضای قدیمی دست‌نخورده باقی مانده است.');
 if(!existing)existing=await vaultGet();
 if(!existing&&rawGet(VAULT_KEY)){existing=JSON.parse(rawGet(VAULT_KEY));await vaultSet(existing);rawRemove(VAULT_KEY)}
 if(existing){
  const env=existing;
  let opened=null;
  const deviceKey=await vaultGetDeviceKey(activeDeviceKey);
  if(deviceKey){try{opened=await openEnvelope(env,deviceKey)}catch(e){console.warn('Device key unavailable; emergency passphrase required.',e)}}
  if(!opened){
   while(true){try{const pass=await askPass(false);opened=await openEnvelope(env,pass);break}catch(e){if(e.message==='ورود گذرواژه لغو شد.')throw e;alert(e.message||'بازکردن مخزن ناموفق بود.')}}
   await vaultSetDeviceKey(opened.key,activeDeviceKey);
   const savedDeviceKey=await vaultGetDeviceKey(activeDeviceKey);
   if(!savedDeviceKey)throw Error('مرورگر نتوانست کلید ورود بی‌رمز را روی این دستگاه ذخیره کند؛ اطلاعات تغییری نکرده‌اند.');
   const deviceCheck=await openEnvelope(env,savedDeviceKey);
   if(!deviceCheck||!deviceCheck.storage)throw Error('آزمون کلید دستگاه ناموفق بود؛ گذرواژه اضطراری همچنان قابل استفاده است.');
  }
  data=opened.storage;cryptoKey=opened.key;activeIterations=env.iterations;lastPersistedEnvelope=copy(env);window.__hesabyarVaultSalt=env.salt;
  const leftovers=collectPlain();
  // localStorage residue is origin-wide, not workspace-scoped. Never merge it
  // into an already-existing workspace: it may belong to another account or
  // workspace and cannot be attributed safely after a session/workspace switch.
  if(activeVaultKey&&activeVaultKey.startsWith('workspace:')&&Object.keys(leftovers).length)throw Error('داده‌های قدیمیِ خارج از فضای مالی شناسایی شد. برای جلوگیری از انتقال اطلاعات بین فضاها، این داده‌ها به فضای فعلی وارد نشدند و دست‌نخورده باقی ماندند. ابتدا از مسیر بازیابی امن، مالکیت این داده‌ها را مشخص کن.');
  for(const [k,val] of Object.entries(leftovers)){if(!Object.prototype.hasOwnProperty.call(data,k))data[k]=val}
  active=true;revision=Object.keys(leftovers).length?1:0;savedRevision=0;patchStorage();
  if(Object.keys(leftovers).length){await persistNow();for(const k of Object.keys(leftovers))rawRemove(k)}
  rawRemove(PIN_KEY);startupGrant=true;return;
 }
 const plain=collectPlain();
 const pass=await askPass(true);
 const backupPass=await askBackupPass(pass);
 const salt=rand(16);window.__hesabyarVaultSalt=b64(salt);
 activeIterations=ITER;const key=await derive(pass,salt,activeIterations);
 const env=await seal({app:'hesabyar',version:1,createdAt:new Date().toISOString(),storage:plain},key);
 const check=await openEnvelope(env,pass);
 if(JSON.stringify(check.storage)!==JSON.stringify(plain))throw Error('آزمون صحت رمزگذاری ناموفق بود؛ اطلاعات قبلی دست‌نخورده باقی ماند.');
 await makeBackup(plain,backupPass);
 if(!confirm('فایل پشتیبان رمزگذاری‌شده دانلود شد؟ گذرواژه فایل پشتیبان با گذرواژه مخزن متفاوت است؛ هر دو را جداگانه و امن نگه دار. تا وقتی فایل را در محل امنی نگه نداشته‌ای، تأیید نکن.'))throw Error('مهاجرت انجام نشد؛ اطلاعات قبلی حذف نشده‌اند.');
 const created=await vaultCompareAndSet(env,activeVaultKey,null);if(!created)throw Error('هم‌زمان در تب دیگری مخزن حساب‌یار ساخته شده است؛ هیچ داده‌ای جایگزین نشد. صفحه را تازه‌سازی کن و با مخزن موجود ادامه بده.');lastPersistedEnvelope=copy(env);
 const persisted=await vaultGet();
 const verify=await openEnvelope(persisted,pass);
 if(JSON.stringify(verify.storage)!==JSON.stringify(plain))throw Error('بررسی مخزن ذخیره‌شده ناموفق بود؛ داده‌های اصلی هنوز حذف نشده‌اند.');
 try{await vaultSetDeviceKey(verify.key,activeDeviceKey);const storedDeviceKey=await vaultGetDeviceKey(activeDeviceKey);const deviceVerify=await openEnvelope(persisted,storedDeviceKey);if(!deviceVerify||JSON.stringify(deviceVerify.storage)!==JSON.stringify(plain))throw Error('کلید ذخیره‌شده قابل تأیید نیست.')}catch(deviceError){await vaultDeleteDeviceKey(activeDeviceKey);throw Error('ورود بدون رمز روی این مرورگر قابل فعال‌سازی نیست؛ مخزن رمزگذاری‌شده حفظ شد. صفحه را تازه‌سازی کن و با گذرواژه اصلی وارد شو. '+(deviceError.message||''))}
 for(const k of Object.keys(plain))rawRemove(k);
 rawRemove(PIN_KEY);
 rawRemove(VAULT_KEY);
 data=verify.storage;cryptoKey=verify.key;active=true;revision=savedRevision=0;patchStorage();startupGrant=true;
}
async function replaceVaultStorage(storage){
 if(!active)throw Error('مخزن امن هنوز باز نشده است؛ بازیابی متوقف شد.');
 if(conflicted)throw Error('این تب با نسخه جدیدتری از مخزن تعارض دارد؛ ابتدا پشتیبان تغییرات محلی را از پنجره تعارض دریافت کن.');
 if(!storage||typeof storage!=='object'||Array.isArray(storage))throw Error('ساختار داده‌های جایگزین معتبر نیست.');
 const next=Object.create(null);
 for(const [key,value] of Object.entries(storage)){
  if(!key.startsWith('hesabyar_')||key===PIN_KEY||typeof value!=='string')throw Error('یکی از بخش‌های داده جایگزین ساختار معتبری ندارد.');
  next[key]=value;
 }
 const previous=data,previousRevision=revision;
 clearTimeout(timer);
 replacing=true;
 data=next;
 revision=previousRevision+1;
 try{
  await persistNow();
  return true;
 }catch(error){
  data=previous;
  revision=previousRevision;
  // Clearing the debounce timer must not silently discard writes that were
  // already pending before the failed replacement attempt.
  if(!conflicted&&revision!==savedRevision){
   clearTimeout(timer);
   timer=setTimeout(()=>persistNow().catch(e=>{
    console.error('Hesabyar vault retry after failed replacement failed',e);
    window.dispatchEvent(new CustomEvent('hesabyar-vault-error',{detail:String(e.message||e)}));
   }),350);
  }
  throw error;
 }finally{
  replacing=false;
 }
}
window.HesabyarVault={
 get enabled(){return active},
 get conflicted(){return conflicted},
 async flush(){if(active){clearTimeout(timer);await persistNow()}},
 async replaceStorage(storage){return replaceVaultStorage(storage)},
 async lockAndReload(){if(!active)return; if(busy)return;busy=true;try{clearTimeout(timer);await persistNow();data=Object.create(null);cryptoKey=null;active=false;startupGrant=false;if(document.hidden){const reloadOnReturn=()=>{if(!document.hidden){document.removeEventListener('visibilitychange',reloadOnReturn);location.reload()}};document.addEventListener('visibilitychange',reloadOnReturn);return}location.reload()}catch(e){busy=false;alert('قفل امن انجام نشد؛ اطلاعات در حافظه فعال باقی ماند تا ذخیره موفق شود. '+(e.message||''))}},
 consumeStartupGrant(){if(startupGrant){startupGrant=false;return true}return false},
 clearStartupGrant(){startupGrant=false},
 async unlock(){if(active)return true;return false}
};
window.addEventListener('pageshow',event=>{if(event.persisted){const vault=window.HesabyarVault;Promise.resolve(vault?.flush?.()).catch(error=>{alert('ذخیره اطلاعات پیش از تغییر فضای مالی ناموفق بود. نسخه قبلی دست‌نخورده باقی مانده است. '+(error.message||''))}).finally(()=>location.reload())}});
(async()=>{try{await initialize();await loadScript('./error-boundary.js');window.HesabyarErrorBoundary?.install();await loadScript('./domain/money.js');await loadScript('./csv-crypto.js');await loadScript('./csv-export-ui.js');await loadScript('./crypto-backup.js');await loadScript('./app-core.js');await loadScript('./app-security.js');await loadScript('./financial-reports.js');await loadScript('./financial-intelligence.js');await loadScript('./enhancements.js');await loadScript('./financial-reports-ui.js');window.HesabyarReportsUI?.install();await loadScript('./financial-calendar.js');await loadScript('./business-operations.js');document.documentElement.dataset.hesabyarAppReady='true';window.dispatchEvent(new Event('hesabyar:app-ready'))}catch(e){blocked(e.message||'راه‌اندازی مخزن امن انجام نشد. اطلاعات قبلی حذف نشده‌اند.')}})();
function loadScript(src){return new Promise((resolve,reject)=>{const s=document.createElement('script');s.src=src;s.onload=resolve;s.onerror=()=>reject(Error('بارگذاری فایل برنامه ناموفق بود: '+src));document.body.appendChild(s)})}
})();