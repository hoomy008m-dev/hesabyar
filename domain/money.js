/* HesabYar money primitives. Amounts stay in the app's existing base unit (currently Toman); no implicit Rial/Toman conversion. */
(function(root){
 'use strict';
 const MAX=Number.MAX_SAFE_INTEGER, MIN=Number.MIN_SAFE_INTEGER;
 function safe(n,label='مبلغ'){if(!Number.isSafeInteger(n))throw new TypeError(label+' باید عدد صحیح امن باشد.');return n}
 function parse(value){
  if(typeof value==='number')return safe(value);
  if(typeof value!=='string')throw new TypeError('مبلغ باید عدد یا رشته باشد.');
  const s=value.trim().replace(/[۰-۹]/g,c=>String(c.charCodeAt(0)-1776)).replace(/[٠-٩]/g,c=>String(c.charCodeAt(0)-1632)).replace(/[٬،]/g,',').replace(/\u066B/g,'.').replace(/\s+/g,'');
  if(!/^[+-]?(?:\d{1,3}(?:,\d{3})+|\d+)$/.test(s))throw new TypeError('قالب مبلغ معتبر نیست.');
  const n=Number(s.replace(/,/g,''));return safe(n);
 }
 function add(a,b){return safe(safe(a)+safe(b),'حاصل جمع')}
 function sub(a,b){return safe(safe(a)-safe(b),'حاصل تفریق')}
 function sum(values){if(!Array.isArray(values))throw new TypeError('ورودی جمع باید آرایه باشد.');let n=0;for(const v of values)n=add(n,v);return n}
 function mulRatio(value,numerator,denominator,mode='round'){
  safe(value);safe(numerator);safe(denominator);
  if(denominator===0)throw new RangeError('مخرج کسر نمی‌تواند صفر باشد.');
  if(!['round','floor','ceil','trunc'].includes(mode))throw new TypeError('روش گرد کردن معتبر نیست.');
  if(typeof BigInt==='function'){
   const p=BigInt(value)*BigInt(numerator),d=BigInt(denominator),q=p/d,r=p%d;let out=q;
   if(r!==0n){if(mode==='floor'&&((p<0n)!==(d<0n)))out=q-1n;else if(mode==='ceil'&&((p<0n)===(d<0n)))out=q+1n;else if(mode==='round'&&(r<0n?-r:r)*2n>=(d<0n?-d:d))out=q+((p<0n)!==(d<0n)?-1n:1n)}
   const n=Number(out);return safe(n,'حاصل محاسبه');
  }
  const n=value*(numerator/denominator)+(value*(numerator%denominator))/denominator;
  const rounded=mode==='floor'?Math.floor(n):mode==='ceil'?Math.ceil(n):mode==='trunc'?Math.trunc(n):Math.round(n);return safe(rounded,'حاصل محاسبه');
 }
 function allocate(total,weights){
  safe(total);if(!Array.isArray(weights)||!weights.length)throw new TypeError('وزن‌ها باید آرایه غیرخالی باشند.');
  const ws=weights.map(w=>{safe(w,'وزن');if(w<0)throw new RangeError('وزن منفی مجاز نیست.');return w});
  const totalWeight=ws.reduce((a,b)=>a+BigInt(b),0n);if(totalWeight===0n){if(total===0)return ws.map(()=>0);throw new RangeError('مجموع وزن‌ها صفر است.')}
  const abs=BigInt(total<0?-total:total),sign=total<0?-1n:1n;
  const parts=ws.map((w,i)=>{const p=abs*BigInt(w),q=p/totalWeight,r=p%totalWeight;return {i,v:q,r}});
  let used=parts.reduce((a,x)=>a+x.v,0n),left=abs-used;
  parts.sort((a,b)=>a.r===b.r?a.i-b.i:(a.r>b.r?-1:1));
  for(let i=0n;i<left;i++)parts[Number(i)].v++;
  const out=new Array(ws.length);for(const p of parts)out[p.i]=Number(p.v*sign);
  if(out.some(v=>!Number.isSafeInteger(v))||sum(out)!==total)throw new RangeError('تخصیص از محدوده امن خارج شد.');
  return out;
 }
 const api=Object.freeze({MAX,MIN,assertSafe:safe,parse,add,sub,sum,mulRatio,allocate});
 if(typeof module!=='undefined'&&module.exports)module.exports=api;
 root.HesabyarMoney=api;
})(typeof window!=='undefined'?window:globalThis);
