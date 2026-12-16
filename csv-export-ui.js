/* Encrypted-first export UI; the existing application calls exportRows(rows, baseName). */
(function(root){
 'use strict';
 let queue=Promise.resolve();
 function ask(baseName){
  const C=root.HesabyarCsvCrypto;if(!C) return Promise.reject(Error('ماژول رمزگذاری خروجی بارگذاری نشده است.'));
  if(!root.document?.body)return Promise.reject(Error('رابط دانلود در دسترس نیست.'));
  return new Promise((resolve,reject)=>{
   const d=root.document.createElement('dialog');d.dir='rtl';d.className='hesabyar-export-dialog';
   d.innerHTML='<form method="dialog" style="min-width:min(90vw,360px);padding:20px;background:#151d2b;color:#f5f5f5;border:1px solid #596579;border-radius:16px;font:14px/2 Tahoma"><h3>خروجی امن اطلاعات</h3><p>فایل به‌صورت پیش‌فرض رمزگذاری می‌شود. گذرواژه را در جای امن نگه دار؛ بدون آن بازیابی فایل ممکن نیست.</p><label>گذرواژه (حداقل ۱۲ نویسه)<input name="pass" type="password" minlength="12" autocomplete="new-password" required style="display:block;width:100%;padding:10px;margin:6px 0 12px"></label><label>تکرار گذرواژه<input name="confirm" type="password" minlength="12" autocomplete="new-password" required style="display:block;width:100%;padding:10px;margin:6px 0 12px"></label><p role="status" aria-live="polite" data-status></p><div style="display:flex;gap:8px;justify-content:flex-end"><button type="button" data-cancel>انصراف</button><button type="submit">رمزگذاری و دانلود</button></div></form>';
   const form=d.querySelector('form'),status=d.querySelector('[data-status]');
   let settled=false;const finish=(err,value)=>{if(settled)return;settled=true;form.elements.pass.value='';form.elements.confirm.value='';d.remove();if(err)reject(err);else resolve(value)};d.addEventListener('cancel',e=>{e.preventDefault();finish(Error('خروجی لغو شد.'))});d.addEventListener('close',()=>finish(Error('خروجی لغو شد.')));
   d.querySelector('[data-cancel]').onclick=()=>finish(Error('خروجی لغو شد.'));
   form.addEventListener('submit',e=>{e.preventDefault();const p=form.elements.pass.value,q=form.elements.confirm.value;if(p.length<12||p!==q){status.textContent=p.length<12?'گذرواژه باید حداقل ۱۲ نویسه باشد.':'دو گذرواژه یکسان نیستند.';return}finish(null,p)});
   root.document.body.appendChild(d);try{d.showModal()}catch(e){finish(e)}
  });
 }
 function exportRows(rows,baseName='hesabyar-export'){
  const task=async()=>{const C=root.HesabyarCsvCrypto;if(!C)throw Error('ماژول رمزگذاری خروجی بارگذاری نشده است.');const csv=C.buildCsv(rows),pass=await ask(baseName);try{const encrypted=await C.encryptText(csv,pass);C.downloadText(encrypted,C.safeFilename(baseName)+'-'+C.timestamp()+'.hesabyar.csv.enc','application/vnd.hesabyar.encrypted+csv')}finally{/* password reference leaves scope immediately */}}
  const run=queue.then(task,task);queue=run.catch(()=>{});return run;
 }
 root.HesabyarCsvExport=Object.freeze({exportRows});
})(typeof window!=='undefined'?window:globalThis);
