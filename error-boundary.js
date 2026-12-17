/* Local-only diagnostics. Never transmits errors or application records. */
(function(root){
 'use strict';
 const MAX=50,entries=[],seen=new Set();
 function scrub(value){
  let s=String(value??'').slice(0,2000);
  s=s.replace(/Bearer\s+[A-Za-z0-9._~+\/-]+=*/gi,'Bearer [REDACTED]')
   .replace(/(password|passwd|token|secret|authorization|api[_-]?key)(\s*[:=]\s*)[^\s,;]+/gi,'$1$2[REDACTED]')
   .replace(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi,'[EMAIL]')
   .replace(/\b(?:\+?98|0)?9\d{9}\b/g,'[PHONE]')
   .replace(/\b\d{7,}\b/g,'[NUMBER]');
  return s;
 }
 function record(kind,message,stack){
  const item={time:new Date().toISOString(),kind:scrub(kind).slice(0,40),message:scrub(message),stack:scrub(stack).slice(0,3000)};
  const key=item.kind+'|'+item.message+'|'+item.stack;if(seen.has(key))return;
  seen.add(key);entries.push(item);
  while(entries.length>MAX){const old=entries.shift();seen.delete(old.kind+'|'+old.message+'|'+old.stack)}
 }
 function install(){
  if(root.__hesabyarErrorDiagnosticsInstalled)return false;root.__hesabyarErrorDiagnosticsInstalled=true;
  root.addEventListener?.('error',e=>record('error',e.message||'خطای منابع یا اسکریپت',e.error?.stack||''));
  root.addEventListener?.('unhandledrejection',e=>record('unhandledrejection',e.reason?.message||e.reason||'وعده ردشده',e.reason?.stack||''));
  return true;
 }
 function list(){return entries.map(x=>({...x}))}
 function clear(){entries.length=0;seen.clear()}
 function flush(){return {sent:0,localOnly:true,count:entries.length}}
 const api=Object.freeze({install,record,list,clear,flush,maxEntries:MAX});
 if(typeof module!=='undefined'&&module.exports)module.exports=api;
 root.HesabyarErrorBoundary=api;
})(typeof window!=='undefined'?window:globalThis);
