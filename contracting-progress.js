/* بسته پیمانکاری: صورت‌وضعیت بر پایه‌ی درصد پیشرفت تجمعی، پیش‌پرداخت و حسن‌انجام‌کار.
 * ماژول خالص و مستقل. مبالغ عدد صحیح (تومان)، درصدها اعشاری مجاز. */
(function(root){
'use strict';
const pct=(v,msg)=>{if(!Number.isFinite(v)||v<0||v>100)throw Error(msg);return v};
const isMoney=v=>Number.isSafeInteger(v)&&v>=0;
function createContract(d){
  const name=String(d?.name||'').trim();
  if(name.length<2||name.length>120)throw Error('عنوان قرارداد معتبر نیست.');
  if(!isMoney(d.amount)||d.amount===0)throw Error('مبلغ قرارداد باید عدد صحیح مثبت باشد.');
  return {id:'ctr-'+Date.now().toString(36)+Math.random().toString(36).slice(2,6),name,amount:d.amount,advancePct:pct(d.advancePct??0,'درصد پیش‌پرداخت معتبر نیست.'),retentionPct:pct(d.retentionPct??0,'درصد حسن‌انجام‌کار معتبر نیست.'),taxPct:pct(d.taxPct??0,'درصد مالیات معتبر نیست.')};
}
const last=s=>s.length?s[s.length-1]:null;
// صورت‌وضعیت تجمعی: کارکرد دوره = کارکرد تجمعی جدید − تجمعی قبلی. کسورات (پیش‌پرداخت مستهلک‌شده، حسن‌انجام‌کار) هم تجمعی محاسبه و تفاضل گرفته می‌شود تا گرد کردن جمع نشود.
function createStatement(statements,contract,d){
  const list=Array.isArray(statements)?statements.filter(x=>x.contractId===contract.id):[],prev=last(list);
  const cumPct=pct(d?.cumulativeProgressPct,'درصد پیشرفت تجمعی معتبر نیست.'),prevPct=prev?prev.cumulativeProgressPct:0;
  if(cumPct<=prevPct)throw Error('پیشرفت تجمعی باید از صورت‌وضعیت قبلی ('+prevPct+'٪) بیشتر باشد.');
  const cumWork=Math.round(contract.amount*cumPct/100),prevWork=prev?prev.cumulativeWork:0;
  const advanceTotal=Math.round(contract.amount*contract.advancePct/100);
  const cumAdvanceRecovered=Math.min(advanceTotal,Math.round(advanceTotal*cumPct/100)),prevRecovered=prev?prev.cumulativeAdvanceRecovered:0;
  const cumRetention=Math.round(cumWork*contract.retentionPct/100),prevRetention=prev?prev.cumulativeRetention:0;
  const work=cumWork-prevWork,advanceRecovery=cumAdvanceRecovered-prevRecovered,retention=cumRetention-prevRetention;
  const taxable=work,tax=Math.round(taxable*contract.taxPct/100);
  const final=Math.abs(cumPct-100)<1e-9;
  const net=work+tax-advanceRecovery-retention;
  if(net<0)throw Error('خالص قابل پرداخت منفی می‌شود؛ پیش‌پرداخت و کسورات را بررسی کنید.');
  const row={id:'stm-'+Date.now().toString(36)+Math.random().toString(36).slice(2,6),contractId:contract.id,number:list.length+1,date:d.date||null,cumulativeProgressPct:cumPct,cumulativeWork:cumWork,cumulativeAdvanceRecovered:cumAdvanceRecovered,cumulativeRetention:cumRetention,work,tax,advanceRecovery,retention,net,final};
  return {statements:[...statements,row],statement:row};
}
// آزادسازی حسن‌انجام‌کار فقط پس از صورت‌وضعیت نهایی.
function releaseRetention(statements,contract){
  const list=statements.filter(x=>x.contractId===contract.id),l=last(list);
  if(!l||!l.final)throw Error('حسن‌انجام‌کار فقط پس از صورت‌وضعیت نهایی (۱۰۰٪) آزاد می‌شود.');
  if(list.some(x=>x.retentionReleased))throw Error('حسن‌انجام‌کار قبلاً آزاد شده است.');
  return {amount:l.cumulativeRetention,statements:statements.map(x=>x.id===l.id?{...x,retentionReleased:true}:x)};
}
function contractSummary(statements,contract){
  const list=statements.filter(x=>x.contractId===contract.id),l=last(list);
  const paidNet=list.reduce((n,x)=>n+x.net,0),advanceTotal=Math.round(contract.amount*contract.advancePct/100);
  return {statements:list.length,progressPct:l?l.cumulativeProgressPct:0,certifiedWork:l?l.cumulativeWork:0,remainingWork:contract.amount-(l?l.cumulativeWork:0),retentionHeld:l&&!l.retentionReleased&&!list.some(x=>x.retentionReleased)?l.cumulativeRetention:0,advanceOutstanding:advanceTotal-(l?l.cumulativeAdvanceRecovered:0),netCertified:paidNet};
}
const api={createContract,createStatement,releaseRetention,contractSummary};
root.HesabyarContracting=api;
if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
