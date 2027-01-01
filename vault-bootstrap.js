/* Hesabyar encrypted local vault. All app data is encrypted at rest; plaintext exists only in the unlocked tab's memory. */
(()=>{'use strict';
const VAULT_KEY='__hesabyar_vault_v1', PIN_KEY='hesabyar_security_pin_v1', MARK='__hesabyar_vault_ready_once', RECOVERY_KEY='hesabyar_business_recovery_required_v1';
const ACCOUNT_USER_KEY='hesabyar_account_user_v1', ACTIVE_WORKSPACE_KEY='hesabyar_active_workspace_v1';
function selectedWorkspaceId(){try{const user=sessionStorage.getItem(ACCOUNT_USER_KEY)||'',id=sessionStorage.getItem(ACTIVE_WORKSPACE_KEY)||'';return user&&/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)?id:''}catch{return ''}}
function currentVaultKey(){const id=selectedWorkspaceId();return id?'workspace:'+id:'primary'}
function currentDeviceKey(){const id=selectedWorkspaceId();return id?'device-key:'+id:'device-key'}
const ITER=310000, enc=new TextEncoder(), dec=new TextDecoder();
const raw=window.localStorage, proto=Storage.prototype;
const native={get:proto.getItem,set:proto.setItem,remove:proto.removeItem,key:proto.key,clear:proto.clear,length:Object.getOwnPropertyDescriptor(proto,'length')};
const b64=a=>{let s='';for(let i=0;i<a.length;i+=0x8000)s+=String.fromCharCode(...a.subarray(i,Math.min(i+0x8000,a.length)));return btoa(s)}, unb64=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
const rand=n=>crypto.getRandomValues(new Uint8Array(n));
const copy=o=>JSON.parse(JSON.stringify(o));
let data=Object.create(null), cryptoKey=null, activeVaultKey=null, activeDeviceKey=null, lastPersistedEnvelope=null, revision=0, savedRevision=0, timer=0, chain=Promise.resolve(), active=false, busy=false, startupGrant=false;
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
    if(!confirm('اطلاعات رمزگذاری‌شده قدیمی این دستگاه هنوز به فضای مالی مشخصی متصل نیست. آیا آن را فقط به فضای مالی انتخاب‌شده منتقل کنیم؟ نسخه اصلی پس از انتقال موفق حذف می‌شود و سایر فضاها خالی و مستقل می‌مانند.'))return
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
 return {format:'hesabyar-vault',version:1,algorithm:'AES-256-GCM',kdf:'PBKDF2-SHA-256',iterations:ITER,salt:window.__hesabyarVaultSalt,iv:b64(iv),ciphertext:b64(new Uint8Array(cipher))};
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
/* اعلان بین‌تب: پس از هر ذخیره موفق، تب‌های دیگر با رویداد hesabyar:vault-external-change باخبر می‌شوند تا در صورت نداشتن تغییر ذخیره‌نشده، با refreshLatest تازه‌خوانی کنند (هیچ داده‌ای بازنویسی نمی‌شود). */
const TAB_ID=Math.random().toString(36).slice(2)+Date.now().toString(36);let channelInstance;
function vaultChannel(){if(channelInstance!==undefined)return channelInstance;try{channelInstance=typeof BroadcastChannel==='function'?new BroadcastChannel('hesabyar-vault'):null;if(channelInstance)channelInstance.onmessage=event=>{const m=event&&event.data;if(!m||m.type!=='vault-saved'||m.tab===TAB_ID)return;if(m.key&&m.key!==(activeVaultKey||currentVaultKey()))return;window.dispatchEvent(new CustomEvent('hesabyar:vault-external-change',{detail:{key:m.key,at:m.at}}))}}catch(_){channelInstance=null}return channelInstance}
// هر تب باید از زمان راه‌اندازی شنونده اعلان‌ها باشد؛ ساخت تنبل کانال فقط هنگام ذخیره، تبِ صرفاً خواننده را از اعلان محروم می‌کرد.
vaultChannel();
async function persistNow(){
 if(!active)return;
 const target=revision, snap=snapshot();
 chain=chain.catch(()=>{}).then(async()=>{
  const env=await seal({app:'hesabyar',version:1,updatedAt:new Date().toISOString(),storage:snap},cryptoKey);
  const key=activeVaultKey||currentVaultKey(),expected=lastPersistedEnvelope;
  if(!expected)throw Error('نسخه مبنای مخزن مشخص نیست؛ برای جلوگیری از بازنویسی ناخواسته ذخیره متوقف شد.');
  const stored=await vaultCompareAndSet(env,key,expected);
  if(!stored){window.dispatchEvent(new CustomEvent('hesabyar-vault-conflict',{detail:{key,message:'مخزن در تب یا دستگاه دیگری تغییر کرده است.'}}));throw Error('تعارض نوشتن هم‌زمان شناسایی شد؛ نسخه جدیدتر دست‌نخورده ماند. این تب را تازه‌سازی نکن تا تغییرات محلی را بررسی و پشتیبان‌گیری کنی.');}
  lastPersistedEnvelope=copy(env);savedRevision=target;window.dispatchEvent(new Event('hesabyar:data-changed'));
  try{vaultChannel()?.postMessage({type:'vault-saved',key,tab:TAB_ID,at:Date.now()})}catch(_){}
 });
 await chain;
 if(revision!==savedRevision)await persistNow();
}
function schedule(){revision++;clearTimeout(timer);timer=setTimeout(()=>persistNow().catch(e=>{console.error('Hesabyar vault save failed',e);window.dispatchEvent(new CustomEvent('hesabyar-vault-error',{detail:String(e.message||e)}))}),350)}
function keysForStorage(){
 const keys=Object.keys(data);
 for(const k of rawKeys()){if(k&&k!==VAULT_KEY&&!keys.includes(k))keys.push(k)}
 return keys;
}
function patchStorage(){
 if(proto.__hesabyarVaultPatched)return;
 Object.defineProperty(proto,'__hesabyarVaultPatched',{value:true});
 proto.getItem=function(k){if(this!==raw)return native.get.call(this,k);k=String(k);if(k===VAULT_KEY)return null;if(k.startsWith('hesabyar_')&&k!==PIN_KEY)return Object.prototype.hasOwnProperty.call(data,k)?data[k]:null;return native.get.call(this,k)};
 proto.setItem=function(k,v){if(this!==raw)return native.set.call(this,k,v);k=String(k);v=String(v);if(k.startsWith('hesabyar_')&&k!==PIN_KEY&&k!==VAULT_KEY){const rawHad=native.get.call(raw,k)!==null;if(!rawHad&&Object.prototype.hasOwnProperty.call(data,k)&&data[k]===v)return;data[k]=v;rawRemove(k);schedule();return}return native.set.call(this,k,v)};
 proto.removeItem=function(k){if(this!==raw)return native.remove.call(this,k);k=String(k);if(k.startsWith('hesabyar_')&&k!==PIN_KEY&&k!==VAULT_KEY){const rawHad=native.get.call(raw,k)!==null;if(!rawHad&&!Object.prototype.hasOwnProperty.call(data,k))return;delete data[k];rawRemove(k);schedule();return}return native.remove.call(this,k)};
 proto.key=function(i){if(this!==raw)return native.key.call(this,i);const ks=keysForStorage();return Number.isInteger(i)&&i>=0?ks[i]??null:null};
 const vaultLengthGetter=function(){if(this!==raw)return native.length&&native.length.get?native.length.get.call(this):0;return keysForStorage().length};try{Object.defineProperty(proto,'length',{configurable:true,get:vaultLengthGetter})}catch(e){try{Object.defineProperty(raw,'length',{configurable:true,get:vaultLengthGetter})}catch(e2){console.warn('Storage length wrapper unavailable',e2)}}
 proto.clear=function(){if(this!==raw)return native.clear.call(this);data=Object.create(null);for(const k of rawKeys().reverse()){if(k&&k!==VAULT_KEY&&k!==PIN_KEY)rawRemove(k)}schedule()};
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
 document.body.innerHTML='<main dir="rtl" style="max-width:560px;margin:8vh auto;padding:24px;color:#f4f6fb;background:#121722;border:1px solid #334155;border-radius:20px;font:15px/2 Tahoma,Arial;text-align:center"><h2>قفل امنیتی حساب‌یار</h2><p id="vaultBlockMessage"></p><button id="vaultRetry" style="padding:12px 22px;border:0;border-radius:12px;background:#d8b46a;font-weight:bold">تلاش دوباره</button><hr style="border-color:#334155;margin:22px 0"><h3>بازیابی از فایل پشتیبان رمزگذاری‌شده</h3><p>اگر گذرواژه مخزن را فراموش کرده‌ای، با فایل پشتیبان کامل و گذرواژه همان فایل می‌توانی مخزن تازه بسازی.</p><input id="vaultRecoveryFile" type="file" accept=".hesabyar,application/json" style="display:block;width:100%;margin:10px 0;padding:10px"><input id="vaultBackupPass" type="password" autocomplete="current-password" placeholder="گذرواژه فایل پشتیبان" style="display:block;width:100%;margin:10px 0;padding:12px"><input id="vaultNewPass" type="password" autocomplete="new-password" placeholder="گذرواژه جدید مخزن (حداقل ۱۲ نویسه)" style="display:block;width:100%;margin:10px 0;padding:12px"><input id="vaultNewPass2" type="password" autocomplete="new-password" placeholder="تکرار گذرواژه جدید" style="display:block;width:100%;margin:10px 0;padding:12px"><button id="vaultRecover" style="padding:12px 22px;border:0;border-radius:12px;background:#d8b46a;font-weight:bold">بازیابی و ساخت مخزن جدید</button><p id="vaultRecoveryStatus" role="status"></p></main>';
 document.getElementById('vaultBlockMessage').textContent=message;
 document.getElementById('vaultRetry').onclick=()=>location.reload();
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
   const recoveryRaw=storage[RECOVERY_KEY];
   if(recoveryRaw!==undefined){
    let recoveryMarker;try{recoveryMarker=JSON.parse(recoveryRaw)}catch{throw Error('نشانگر بازیابی در فایل پشتیبان ساختار معتبری ندارد؛ مخزن فعلی تغییری نکرد.')}
    if(!recoveryMarker||typeof recoveryMarker!=='object'||Array.isArray(recoveryMarker)||typeof recoveryMarker.required!=='boolean')throw Error('نشانگر بازیابی در فایل پشتیبان معتبر نیست؛ مخزن فعلی تغییری نکرد.');
    delete storage[RECOVERY_KEY];
   }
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
  data=opened.storage;cryptoKey=opened.key;lastPersistedEnvelope=copy(env);window.__hesabyarVaultSalt=env.salt;
  // Plaintext leftovers only change the vault when they add a key it does not already hold (the vault copy wins otherwise).
  // Re-sealing an unchanged vault would give every other open tab a newer envelope and make it fail closed as stale for nothing.
  const leftovers=collectPlain(),merged=[];for(const [k,val] of Object.entries(leftovers)){if(!Object.prototype.hasOwnProperty.call(data,k)){data[k]=val;merged.push(k)}}
  if(!window.HesabyarStartupDataGuard||typeof window.HesabyarStartupDataGuard.validateData!=='function')throw Error('اعتبارسنج ساختار داده‌ها بارگذاری نشده است؛ مخزن فعلی تغییر نکرد.');
  window.HesabyarStartupDataGuard.validateData(data);
  active=true;revision=merged.length?1:0;savedRevision=0;patchStorage();
  if(merged.length)await persistNow();
  for(const k of Object.keys(leftovers))rawRemove(k);
  rawRemove(PIN_KEY);startupGrant=true;return;
 }
 const plain=collectPlain();
 if(!window.HesabyarStartupDataGuard||typeof window.HesabyarStartupDataGuard.validateData!=='function')throw Error('اعتبارسنج ساختار داده‌ها بارگذاری نشده است؛ اطلاعات قبلی دست‌نخورده باقی ماندند.');
 window.HesabyarStartupDataGuard.validateData(plain);
 const pass=await askPass(true);
 const backupPass=await askBackupPass(pass);
 const salt=rand(16);window.__hesabyarVaultSalt=b64(salt);
 const key=await derive(pass,salt,ITER);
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

async function sealSharedOperation(record){
 const iv=rand(12),plain=enc.encode(JSON.stringify(record));
 if(plain.length>256*1024)throw Error('اطلاعات دفتر عملیات از سقف مجاز بیشتر است.');
 const cipher=await crypto.subtle.encrypt({name:'AES-GCM',iv,tagLength:128,additionalData:enc.encode('hesabyar-operation-v1')},cryptoKey,plain);
 return {format:'hesabyar-operation',version:1,algorithm:'AES-256-GCM',iv:b64(iv),ciphertext:b64(new Uint8Array(cipher))};
}
async function openSharedOperation(env){
 if(!env||env.format!=='hesabyar-operation'||env.version!==1||env.algorithm!=='AES-256-GCM'||typeof env.iv!=='string'||typeof env.ciphertext!=='string')throw Error('ساختار دفتر عملیات مشترک معتبر نیست.');
 const iv=unb64(env.iv),cipher=unb64(env.ciphertext);
 if(iv.length!==12||cipher.length<16||cipher.length>256*1024+16)throw Error('اندازه داده دفتر عملیات مشترک معتبر نیست.');
 let plain;try{plain=await crypto.subtle.decrypt({name:'AES-GCM',iv,tagLength:128,additionalData:enc.encode('hesabyar-operation-v1')},cryptoKey,cipher)}catch{throw Error('اعتبار رمزنگاری دفتر عملیات مشترک تأیید نشد.')}
 const record=JSON.parse(dec.decode(plain));
 if(!record||record.version!==1||typeof record.draftId!=='string'||typeof record.requestKey!=='string'||typeof record.payloadDigest!=='string'||!['processing','committed'].includes(record.status))throw Error('محتوای دفتر عملیات مشترک معتبر نیست.');
 return record;
}
async function sharedOperationRecordKey(key,draftId){
 const storageKey='operation:'+key+':'+draftId;
 return storageKey;
}
async function updateSharedOperationRecord(storageKey,update){
 for(let attempt=0;attempt<8;attempt++){
  const priorEnvelope=await vaultGet(storageKey),prior=priorEnvelope?await openSharedOperation(priorEnvelope):null;
  const next=update(prior),nextEnvelope=await sealSharedOperation(next);
  if(await vaultCompareAndSet(nextEnvelope,storageKey,priorEnvelope))return next;
 }
 throw Error('دفتر عملیات هم‌زمان تغییر کرد؛ ثبت متوقف شد تا از تکرار جلوگیری شود.');
}
function findStoredSharedOperation(storage,collectionKey,requestKey,requestHash){
 let rows;try{rows=JSON.parse(storage[collectionKey]||'[]')}catch{throw Error('مخزن اسناد برای بررسی نتیجه عملیات قابل خواندن نیست.')}
 if(!Array.isArray(rows))throw Error('ساختار مجموعه اسناد برای بررسی عملیات معتبر نیست.');
 const row=rows.find(item=>item&&item.requestKey===requestKey);
 if(!row)return null;
 if(row.requestHash!==requestHash)throw Error('شناسه عملیات قبلاً با اطلاعات متفاوت ثبت شده است؛ درخواست جدید رد شد.');
 return row;
}
async function withSharedBusinessOperation(options,work){
 if(!active||!cryptoKey)throw Error('مخزن امن حساب‌یار فعال نیست.');
 if(!options||typeof options!=='object'||typeof work!=='function')throw Error('پارامترهای عملیات مشترک معتبر نیستند.');
 const draftId=String(options.draftId||''),operation=String(options.operation||''),requestKey=String(options.requestKey||''),requestHash=String(options.requestHash||''),collectionKey=String(options.collectionKey||'');
 if(!/^[A-Za-z0-9_-]{8,128}$/.test(draftId)||!/^[a-z][a-z0-9-]{1,40}$/.test(operation)||requestKey.length<3||requestKey.length>180||requestHash.length<2||requestHash.length>200000||!/^hesabyar_[a-z0-9_]+$/.test(collectionKey))throw Error('شناسه یا مشخصات عملیات مشترک معتبر نیست.');
 if(!navigator.locks||typeof navigator.locks.request!=='function')throw Error('این مرورگر قفل بین‌تبّی امن را پشتیبانی نمی‌کند؛ عملیات مشترک برای جلوگیری از ثبت تکراری اجرا نشد.');
 const vaultKey=activeVaultKey||currentVaultKey(),recordKey=await sharedOperationRecordKey(vaultKey,draftId),lockName='hesabyar-business-operation:'+vaultKey+':shared-operations';
 const digest=b64(new Uint8Array(await crypto.subtle.digest('SHA-256',enc.encode(requestHash))));
 return navigator.locks.request(lockName,{mode:'exclusive'},async()=>{
  window.HesabyarAutoBackup?.flushPending?.();
  const priorEnvelope=await vaultGet(recordKey),prior=priorEnvelope?await openSharedOperation(priorEnvelope):null;
  if(prior&&(prior.draftId!==draftId||prior.operation!==operation||prior.requestKey!==requestKey||prior.payloadDigest!==digest||prior.collectionKey!==collectionKey))throw Error('این پیش‌نویس قبلاً به عملیات یا محتوای دیگری متصل شده است؛ شناسهٔ پیش‌نویس قابل استفادهٔ مجدد نیست.');
  let latestEnvelope=await vaultGet(vaultKey);
  if(!latestEnvelope)throw Error('مخزن پایدار برای عملیات مشترک پیدا نشد.');
  const stale=()=>Error('این تب از نسخه پایدار عقب‌تر است؛ ابتدا اطلاعات را تازه‌سازی کن و دوباره تلاش کن.');
  if(JSON.stringify(latestEnvelope)!==JSON.stringify(lastPersistedEnvelope)){
   const latestOpened=await openEnvelope(latestEnvelope,cryptoKey),persisted=findStoredSharedOperation(latestOpened.storage,collectionKey,requestKey,requestHash);
   if(persisted){
    await updateSharedOperationRecord(recordKey,old=>({version:1,draftId,operation,requestKey,payloadDigest:digest,collectionKey,status:'committed',resultId:String(persisted.id||''),updatedAt:new Date().toISOString()}));
    return {status:'committed',result:persisted,recovered:true};
   }
   if(prior&&prior.status==='committed')throw Error('دفتر عملیات ثبت نهایی را نشان می‌دهد اما سند متناظر در مخزن پیدا نشد؛ برای جلوگیری از ثبت دوباره، عملیات متوقف شد.');
   throw stale();
  }
  if(revision!==savedRevision)await persistNow();
  latestEnvelope=await vaultGet(vaultKey);
  if(!latestEnvelope||JSON.stringify(latestEnvelope)!==JSON.stringify(lastPersistedEnvelope)){
   if(latestEnvelope){
    const latestOpened=await openEnvelope(latestEnvelope,cryptoKey),persisted=findStoredSharedOperation(latestOpened.storage,collectionKey,requestKey,requestHash);
    if(persisted){
     await updateSharedOperationRecord(recordKey,old=>({version:1,draftId,operation,requestKey,payloadDigest:digest,collectionKey,status:'committed',resultId:String(persisted.id||''),updatedAt:new Date().toISOString()}));
     return {status:'committed',result:persisted,recovered:true};
    }
   }
   throw stale();
  }
  const latestOpened=await openEnvelope(latestEnvelope,cryptoKey),latestStorage=latestOpened.storage;
  const persisted=findStoredSharedOperation(latestStorage,collectionKey,requestKey,requestHash);
  if(persisted){
   await updateSharedOperationRecord(recordKey,old=>({version:1,draftId,operation,requestKey,payloadDigest:digest,collectionKey,status:'committed',resultId:String(persisted.id||''),updatedAt:new Date().toISOString()}));
   return {status:'committed',result:persisted,recovered:true};
  }
  if(prior&&prior.status==='committed')throw Error('دفتر عملیات ثبت نهایی را نشان می‌دهد اما سند متناظر در مخزن پیدا نشد؛ برای جلوگیری از ثبت دوباره، عملیات متوقف شد.');
  await updateSharedOperationRecord(recordKey,old=>({version:1,draftId,operation,requestKey,payloadDigest:digest,collectionKey,status:'processing',resultId:'',updatedAt:new Date().toISOString()}));
  const value=await work();
  await window.HesabyarVault.flush();
  const savedEnvelope=await vaultGet(vaultKey);
  if(!savedEnvelope)throw Error('پس از ثبت، مخزن پایدار پیدا نشد.');
  const savedOpened=await openEnvelope(savedEnvelope,cryptoKey),savedRow=findStoredSharedOperation(savedOpened.storage,collectionKey,requestKey,requestHash);
  if(!savedRow)throw Error('عملیات اجرا شد اما سند نهایی با شناسه و اثرانگشت مورد انتظار در مخزن پایدار تأیید نشد.');
  await updateSharedOperationRecord(recordKey,old=>({version:1,draftId,operation,requestKey,payloadDigest:digest,collectionKey,status:'committed',resultId:String(savedRow.id||''),updatedAt:new Date().toISOString()}));
  return {status:'committed',result:savedRow,value,recovered:false};
 });
}

window.HesabyarVault={
 get enabled(){return active},
 get dirty(){return active&&revision!==savedRevision},
 async flush(){if(active){window.HesabyarAutoBackup?.flushPending?.();clearTimeout(timer);await chain.catch(()=>{});if(revision!==savedRevision||!lastPersistedEnvelope)await persistNow()}},
 async assertCurrent(){if(!active||!lastPersistedEnvelope)throw Error('مخزن امن فعال نیست.');const latest=await vaultGet(activeVaultKey||currentVaultKey());if(JSON.stringify(latest)!==JSON.stringify(lastPersistedEnvelope))throw Error('این تب از نسخه پایدار عقب‌تر است؛ ابتدا صفحه را تازه‌سازی کن.');return true},
 /** فقط‌خواندنی: مقدار چند کلید را از آخرین نسخه پایدار مخزن (رمزگشایی و اعتبارسنجی‌شده) برمی‌گرداند، بدون تغییر داده محلی یا مبنای compare-and-set این تب. اگر نسخه پایدار همان نسخه این تب باشد null برمی‌گرداند. */
 async readLatestKeys(keys){
  if(!active||!cryptoKey)throw Error('مخزن امن فعال نیست.');
  await chain;
  const key=activeVaultKey||currentVaultKey(),latest=await vaultGet(key);
  if(!latest||JSON.stringify(latest)===JSON.stringify(lastPersistedEnvelope))return null;
  const opened=await openEnvelope(latest,cryptoKey);
  if(!opened||!opened.storage||!window.HesabyarStartupDataGuard||typeof window.HesabyarStartupDataGuard.validateData!=='function')throw Error('اعتبارسنجی نسخه تازه مخزن در دسترس نیست.');
  window.HesabyarStartupDataGuard.validateData(opened.storage);
  const out={};for(const k of Array.isArray(keys)?keys:[])out[k]=Object.prototype.hasOwnProperty.call(opened.storage,k)?opened.storage[k]:null;
  return out;
 },
 async refreshLatest(){
  if(!active||!cryptoKey)throw Error('مخزن امن فعال نیست.');
  await chain;
  // Persist pending local writes (including a debounced automatic backup) through compare-and-set first; a real conflict still throws and keeps local data.
  window.HesabyarAutoBackup?.flushPending?.();
  if(revision!==savedRevision){clearTimeout(timer);await persistNow();await chain}
  if(revision!==savedRevision)throw Error('این تب تغییرات ذخیره‌نشده دارد؛ برای جلوگیری از حذف آن‌ها تازه‌خوانی متوقف شد.');
  const key=activeVaultKey||currentVaultKey(),latest=await vaultGet(key);
  if(!latest)throw Error('نسخه پایدار مخزن پیدا نشد.');
  if(JSON.stringify(latest)===JSON.stringify(lastPersistedEnvelope))return false;
  const opened=await openEnvelope(latest,cryptoKey);
  if(!opened||!opened.storage||!window.HesabyarStartupDataGuard||typeof window.HesabyarStartupDataGuard.validateData!=='function')throw Error('اعتبارسنجی نسخه تازه مخزن در دسترس نیست.');
  window.HesabyarStartupDataGuard.validateData(opened.storage);
  data=opened.storage;lastPersistedEnvelope=copy(latest);revision=savedRevision=0;
  window.dispatchEvent(new Event('hesabyar:data-changed'));
  return true;
 },
 withSharedBusinessOperation,
 async lockAndReload(){if(!active)return; if(busy)return;busy=true;try{clearTimeout(timer);await persistNow();data=Object.create(null);cryptoKey=null;active=false;startupGrant=false;if(document.hidden){const reloadOnReturn=()=>{if(!document.hidden){document.removeEventListener('visibilitychange',reloadOnReturn);location.reload()}};document.addEventListener('visibilitychange',reloadOnReturn);return}location.reload()}catch(e){busy=false;alert('قفل امن انجام نشد؛ اطلاعات در حافظه فعال باقی ماند تا ذخیره موفق شود. '+(e.message||''))}},
 consumeStartupGrant(){if(startupGrant){startupGrant=false;return true}return false},
 clearStartupGrant(){startupGrant=false},
 async unlock(){if(active)return true;return false}
};
// A sign-out in account.html runs in another tab, so sessionStorage alone cannot revoke this app tab.
window.addEventListener('storage',event=>{
 if(event.key!=='hesabyar_account_logout_signal_v1'||!event.newValue)return;
 try{sessionStorage.removeItem(ACCOUNT_USER_KEY);sessionStorage.removeItem(ACTIVE_WORKSPACE_KEY);sessionStorage.removeItem('hesabyar_active_workspace_industry_v1');sessionStorage.removeItem('hesabyar_cloud_session_v1');localStorage.removeItem('hesabyar_active_workspace_role_v1')}catch{}
 if(active)window.HesabyarVault?.lockAndReload?.();else location.reload();
});
window.addEventListener('pageshow',event=>{if(event.persisted){const vault=window.HesabyarVault;Promise.resolve(vault?.flush?.()).catch(error=>{alert('ذخیره اطلاعات پیش از تغییر فضای مالی ناموفق بود. نسخه قبلی دست‌نخورده باقی مانده است. '+(error.message||''))}).finally(()=>location.reload())}});
(async()=>{try{await initialize();vaultChannel();await loadScript('./error-boundary.js');window.HesabyarErrorBoundary?.install();await loadScript('./domain/money.js');await loadScript('./csv-crypto.js');await loadScript('./csv-export-ui.js');await loadScript('./crypto-backup.js');await loadScript('./app-core.js');await loadScript('./app-security.js');await loadScript('./financial-reports.js');await loadScript('./financial-intelligence.js');await loadScript('./enhancements.js');await loadScript('./financial-reports-ui.js');window.HesabyarReportsUI?.install();await loadScript('./financial-calendar.js');await loadScript('./retail-shifts.js');await loadScript('./sales-commission.js');await loadScript('./hr-attendance.js');await loadScript('./crm-pipeline.js');await loadScript('./education-tuition.js');await loadScript('./contracting-progress.js');await loadScript('./service-workorders.js');await loadScript('./report-builder.js');await loadScript('./distribution-routes.js');await loadScript('./production-planning.js');await loadScript('./clinic-appointments.js');await loadScript('./restaurant-loyalty.js');await loadScript('./restaurant-core.js');await loadScript('./restaurant-ops.js');await loadScript('./restaurant-escpos.js');await loadScript('./restaurant-plus.js');await loadScript('./restaurant-dispatch.js');await loadScript('./restaurant-backoffice.js');await loadScript('./restaurant-plus-ui.js');await loadScript('./restaurant-backoffice-ui.js');await loadScript('./data-import.js');await loadScript('./data-import-ui.js');await loadScript('./cafe-core.js');await loadScript('./cafe-icons.js');await loadScript('./cafe-pos-core.js');await loadScript('./cafe-pos.js');await loadScript('./cafe-checkout-core.js');await loadScript('./cafe-checkout.js');await loadScript('./cafe-kds-core.js');await loadScript('./cafe-kds.js');await loadScript('./cafe-kiosk-core.js');await loadScript('./cafe-kiosk.js');await loadScript('./apparel-variants.js');await loadScript('./business-operations.js');await loadScript('./subscription-status.js');await loadScript('./financial-posting.js');await loadScript('./module-vouchers.js');await loadScript('./workflow-engine.js');await loadScript('./workflow-persistence.js');await loadScript('./role-access.js');await loadScript('./industry-profile.js');await loadScript('./industry-mode.js');await loadScript('./cafe-shell.js');await loadScript('./industry-workspaces.js');window.HesabyarAutoBackup?.flushPending();await window.HesabyarVault.flush();window.__hesabyarAppReady=true;if('serviceWorker'in navigator&&window.isSecureContext)navigator.serviceWorker.register('./sw.js',{scope:'./',updateViaCache:'none'}).catch(error=>console.warn('Hesabyar offline service worker registration failed; online app remains available.',error))}catch(e){blocked(e.message||'راه‌اندازی مخزن امن انجام نشد. اطلاعات قبلی حذف نشده‌اند.')}})();
function loadScript(src){return new Promise((resolve,reject)=>{const s=document.createElement('script');s.src=src;s.onload=resolve;s.onerror=()=>reject(Error('بارگذاری فایل برنامه ناموفق بود: '+src));document.body.appendChild(s)})}
})();