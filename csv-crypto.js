/* HESABYAR-CSV-V1: AES-256-GCM + PBKDF2-SHA-256. Browser and Node 20 compatible. */
(function(root){
 'use strict';
 const MAGIC='HESABYAR-CSV-V1',ITER=310000,MAX_BYTES=50*1024*1024,AAD='hesabyar-csv-v1';
 const enc=()=>new TextEncoder(),dec=()=>new TextDecoder('utf-8',{fatal:true,ignoreBOM:true});
 function bytesToB64(bytes){
  let binary='';for(let i=0;i<bytes.length;i+=0x8000)binary+=String.fromCharCode(...bytes.subarray(i,Math.min(i+0x8000,bytes.length)));
  if(typeof btoa==='function')return btoa(binary);
  if(typeof Buffer!=='undefined')return Buffer.from(bytes).toString('base64');
  throw Error('Base64 در این محیط پشتیبانی نمی‌شود.');
 }
 function b64ToBytes(s){
  if(typeof s!=='string'||!s.length||s.length%4!==0||!/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(s))throw Error('ساختار Base64 معتبر نیست.');
  let out;if(typeof atob==='function'){const bin=atob(s);out=Uint8Array.from(bin,c=>c.charCodeAt(0))}else if(typeof Buffer!=='undefined'){const b=Buffer.from(s,'base64');out=new Uint8Array(b)}else throw Error('Base64 در این محیط پشتیبانی نمی‌شود.');
  if(bytesToB64(out)!==s)throw Error('کد Base64 استاندارد نیست.');return out;
 }
 function cryptoApi(){const c=root.crypto||(typeof globalThis!=='undefined'?globalThis.crypto:null);if(!c?.subtle||!c.getRandomValues)throw Error('رمزنگاری امن در این مرورگر در دسترس نیست.');return c}
 function trigger(s){return /^[\s\uFEFF]*[=+\-@\t\r\n]/u.test(s)}
 function csvCell(v){
  const wasString=typeof v==='string',s=String(v??''),safe=wasString&&trigger(s)?"'"+s:s;
  return '"'+safe.replace(/"/g,'""')+'"';
 }
 function buildCsv(rows){
  if(!Array.isArray(rows))throw new TypeError('ردیف‌های CSV باید آرایه باشند.');
  const csv=rows.map(row=>{if(!Array.isArray(row))throw new TypeError('هر ردیف CSV باید آرایه باشد.');return row.map(csvCell).join(',')}).join('\r\n');
  const out='\uFEFF'+csv;if(enc().encode(out).length>MAX_BYTES)throw new RangeError('حجم CSV از سقف ۵۰ مگابایت بیشتر است.');return out;
 }
 async function derive(pass,salt,iterations=ITER){
  if(typeof pass!=='string'||pass.length<12)throw new TypeError('گذرواژه باید حداقل ۱۲ نویسه باشد.');
  const c=cryptoApi(),material=await c.subtle.importKey('raw',enc().encode(pass),'PBKDF2',false,['deriveKey']);
  return c.subtle.deriveKey({name:'PBKDF2',salt,iterations,hash:'SHA-256'},material,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);
 }
 async function encryptText(text,pass){
  if(typeof text!=='string')throw new TypeError('متن ورودی معتبر نیست.');
  const plain=enc().encode(text);if(plain.length>MAX_BYTES)throw new RangeError('حجم متن از سقف ۵۰ مگابایت بیشتر است.');
  const c=cryptoApi(),salt=c.getRandomValues(new Uint8Array(16)),iv=c.getRandomValues(new Uint8Array(12)),key=await derive(pass,salt);
  const cipher=new Uint8Array(await c.subtle.encrypt({name:'AES-GCM',iv,tagLength:128,additionalData:enc().encode(AAD)},key,plain));
  return [MAGIC,bytesToB64(salt),bytesToB64(iv),bytesToB64(cipher)].join('\n');
 }
 async function decryptText(envelope,pass){
  if(typeof envelope!=='string'||envelope.length>Math.ceil((MAX_BYTES+16)*4/3)+256)throw new RangeError('حجم فایل رمزگذاری‌شده معتبر نیست.');
  const parts=envelope.split('\n');if(parts.length!==4||parts[0]!==MAGIC)throw new Error('ساختار فایل رمزگذاری‌شده معتبر نیست.');
  const salt=b64ToBytes(parts[1]),iv=b64ToBytes(parts[2]),cipher=b64ToBytes(parts[3]);
  if(salt.length!==16||iv.length!==12||cipher.length<16||cipher.length>MAX_BYTES+16)throw new Error('طول داده‌های رمزگذاری‌شده معتبر نیست.');
  const key=await derive(pass,salt);let plain;
  try{plain=await cryptoApi().subtle.decrypt({name:'AES-GCM',iv,tagLength:128,additionalData:enc().encode(AAD)},key,cipher)}catch{throw new Error('گذرواژه اشتباه است یا فایل آسیب دیده است.')}
  if(plain.byteLength>MAX_BYTES)throw new RangeError('حجم متن رمزگشایی‌شده بیش از حد مجاز است.');
  try{return dec().decode(plain)}catch{throw new Error('متن فایل پس از رمزگشایی UTF-8 معتبر نیست.')}
 }
 function timestamp(){return new Date().toISOString().replace(/[:.]/g,'-')}
 function safeFilename(name){const base=String(name||'hesabyar-export').normalize('NFKC').replace(/[\\/:*?"<>|\u0000-\u001F]/g,'-').replace(/\s+/g,'-').replace(/-+/g,'-').replace(/^[-.]+|[-.]+$/g,'').slice(0,80);return base||'hesabyar-export'}
 function downloadText(text,name,mime='text/plain;charset=utf-8'){
  if(typeof Blob==='undefined'||!root.URL?.createObjectURL||!root.document?.createElement)throw Error('دانلود فایل در این محیط پشتیبانی نمی‌شود.');
  const blob=new Blob([text],{type:mime}),url=root.URL.createObjectURL(blob),a=root.document.createElement('a');
  try{a.href=url;a.download=safeFilename(name);a.style.display='none';root.document.body.appendChild(a);a.click()}
  finally{a.remove();setTimeout(()=>root.URL.revokeObjectURL(url),5000)}
 }
 const api=Object.freeze({MAGIC,ITERATIONS:ITER,MAX_BYTES,buildCsv,encryptText,decryptText,downloadText,timestamp,safeFilename});
 if(typeof module!=='undefined'&&module.exports)module.exports=api;
 root.HesabyarCsvCrypto=api;
})(typeof window!=='undefined'?window:globalThis);
