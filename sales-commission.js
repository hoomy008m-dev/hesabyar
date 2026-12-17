/* بسته بازرگانی و پخش: پورسانت فروشنده/ویزیتور.
 * ماژول خالص روی فاکتورهای هسته‌ی مشترک؛ فاکتور دارای salespersonId و برگشت‌های وابسته (originalInvoiceId) را می‌خواند. */
(function(root){
'use strict';
const intOrThrow=(v,msg)=>{if(!Number.isSafeInteger(v)||v<0)throw Error(msg);return v};
function normalizeRule(rule){
  if(!rule||typeof rule!=='object')throw Error('قاعده‌ی پورسانت معتبر نیست.');
  const basis=rule.basis==='collected'?'collected':'net';
  if(Array.isArray(rule.tiers)&&rule.tiers.length){
    const tiers=rule.tiers.map(t=>({from:intOrThrow(Number(t.from),'آستانه‌ی پله باید عدد صحیح نامنفی باشد.'),rate:Number(t.rate)}));
    if(tiers.some(t=>!Number.isFinite(t.rate)||t.rate<0||t.rate>100))throw Error('نرخ پورسانت باید بین ۰ تا ۱۰۰ باشد.');
    tiers.sort((a,b)=>a.from-b.from);
    if(tiers[0].from!==0)throw Error('اولین پله باید از صفر شروع شود.');
    if(new Set(tiers.map(t=>t.from)).size!==tiers.length)throw Error('آستانه‌ی پله‌ها تکراری است.');
    return {basis,tiers};
  }
  const rate=Number(rule.rate);
  if(!Number.isFinite(rate)||rate<0||rate>100)throw Error('نرخ پورسانت باید بین ۰ تا ۱۰۰ باشد.');
  return {basis,tiers:[{from:0,rate}]};
}
// پله‌ای حاشیه‌ای: هر بخش از مبنا با نرخ پله‌ی خودش حساب می‌شود.
function applyTiers(base,tiers){
  if(base<=0)return 0;
  let total=0;
  for(let i=0;i<tiers.length;i++){
    const lo=tiers[i].from,hi=i+1<tiers.length?tiers[i+1].from:Infinity;
    if(base>lo)total+=(Math.min(base,hi)-lo)*tiers[i].rate/100;
  }
  return Math.round(total);
}
function commissionReport(invoices,rulesBySalesperson,{from,to}={}){
  if(from&&to&&from>to)throw Error('بازه‌ی گزارش نامعتبر است.');
  const posted=(Array.isArray(invoices)?invoices:[]).filter(x=>x&&x.status==='posted');
  const sales=new Map(posted.filter(x=>x.type==='sale').map(x=>[x.id,x]));
  const inRange=x=>(!from||x.date>=from)&&(!to||x.date<=to);
  const stats=new Map();
  const row=id=>{if(!stats.has(id))stats.set(id,{salespersonId:id,salesNet:0,returnsNet:0,collected:0,invoices:0,returns:0});return stats.get(id)};
  for(const x of posted){
    if(x.type==='sale'&&x.salespersonId&&inRange(x)){
      const r=row(x.salespersonId);r.invoices++;r.salesNet+=x.net;
      // سهم وصول‌شده‌ی خالص (بدون مالیات) متناسب با paid/total.
      r.collected+=x.total>0?Math.round(x.net*Math.min(1,(x.paid||0)/x.total)):0;
    }else if(x.type==='sale_return'&&x.originalInvoiceId&&inRange(x)){
      const original=sales.get(x.originalInvoiceId);
      if(original&&original.salespersonId){const r=row(original.salespersonId);r.returns++;r.returnsNet+=x.net}
    }
  }
  const out=[];
  for(const [id,r] of stats){
    const rule=rulesBySalesperson?.[id];
    if(!rule)continue;
    const norm=normalizeRule(rule);
    const base=Math.max(0,(norm.basis==='collected'?r.collected:r.salesNet)-(norm.basis==='collected'?Math.min(r.collected,r.returnsNet):r.returnsNet));
    out.push({...r,basis:norm.basis,base,commission:applyTiers(base,norm.tiers)});
  }
  return out.sort((a,b)=>b.commission-a.commission||String(a.salespersonId).localeCompare(String(b.salespersonId)));
}
const api={normalizeRule,applyTiers,commissionReport};
root.HesabyarSalesCommission=api;
if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
