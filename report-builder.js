/* گزارش‌ساز (BI): فیلتر، گروه‌بندی و تجمیع روی هر فهرست از رکوردها (فاکتور، تراکنش، گردش انبار و ...).
 * ماژول خالص، فقط‌خواندنی و مستقل؛ هیچ داده‌ای را تغییر نمی‌دهد. تاریخ‌ها ISO میلادی. */
(function(root){
'use strict';
const OPS={eq:(a,b)=>a===b,ne:(a,b)=>a!==b,gt:(a,b)=>a>b,gte:(a,b)=>a>=b,lt:(a,b)=>a<b,lte:(a,b)=>a<=b,in:(a,b)=>Array.isArray(b)&&b.includes(a),contains:(a,b)=>String(a??'').includes(String(b))};
const AGGS=['sum','count','avg','min','max'];
const get=(row,path)=>String(path).split('.').reduce((o,k)=>o==null?o:o[k],row);
const bucket=(value,by)=>{
  if(by==='month')return String(value).slice(0,7);
  if(by==='year')return String(value).slice(0,4);
  if(by==='day')return String(value).slice(0,10);
  return value;
};
function validate(q){
  if(!q||typeof q!=='object')throw Error('پرس‌وجوی گزارش معتبر نیست.');
  for(const f of q.filters||[]){if(!OPS[f.op])throw Error('عملگر فیلتر معتبر نیست: '+f.op);if(!f.field)throw Error('فیلد فیلتر مشخص نیست.')}
  for(const m of q.measures||[]){if(!AGGS.includes(m.agg))throw Error('تابع تجمیع معتبر نیست: '+m.agg);if(m.agg!=='count'&&!m.field)throw Error('فیلد اندازه مشخص نیست.')}
  if(q.limit!==undefined&&(!Number.isInteger(q.limit)||q.limit<1||q.limit>10000))throw Error('سقف ردیف‌ها معتبر نیست.');
  if(q.dateBucket&&!['day','month','year'].includes(q.dateBucket))throw Error('بازه‌ی زمانی گروه‌بندی معتبر نیست.');
}
function runReport(rows,q){
  validate(q);
  const filtered=(Array.isArray(rows)?rows:[]).filter(r=>r&&(q.filters||[]).every(f=>OPS[f.op](get(r,f.field),f.value)));
  const measures=q.measures&&q.measures.length?q.measures:[{agg:'count',as:'count'}];
  const groups=new Map();
  for(const r of filtered){
    const keyParts=(q.groupBy||[]).map(g=>{const v=get(r,g);return q.dateBucket&&g===q.dateField?bucket(v,q.dateBucket):v});
    const key=JSON.stringify(keyParts);
    let g=groups.get(key);
    if(!g){g={key:keyParts,acc:measures.map(()=>({n:0,sum:0,min:Infinity,max:-Infinity}))};groups.set(key,g)}
    measures.forEach((m,i)=>{const a=g.acc[i];if(m.agg==='count'){a.n++;return}const v=Number(get(r,m.field));if(!Number.isFinite(v))return;a.n++;a.sum+=v;a.min=Math.min(a.min,v);a.max=Math.max(a.max,v)});
  }
  let out=[...groups.values()].map(g=>{
    const row={};(q.groupBy||[]).forEach((name,i)=>row[name]=g.key[i]);
    measures.forEach((m,i)=>{const a=g.acc[i],name=m.as||m.agg+(m.field?'_'+m.field:'');row[name]=m.agg==='count'?a.n:m.agg==='sum'?a.sum:m.agg==='avg'?(a.n?Math.round(a.sum/a.n*100)/100:null):m.agg==='min'?(a.n?a.min:null):(a.n?a.max:null)});
    return row;
  });
  if(q.sortBy){const dir=q.sortDir==='asc'?1:-1;out.sort((a,b)=>{const x=a[q.sortBy],y=b[q.sortBy];return x===y?0:(x>y?1:-1)*dir})}
  else if((q.groupBy||[]).length)out.sort((a,b)=>String(a[q.groupBy[0]]).localeCompare(String(b[q.groupBy[0]])));
  const total=out.length;
  if(q.limit)out=out.slice(0,q.limit);
  return {rows:out,totalGroups:total,matched:filtered.length};
}
const api={runReport,validate};
root.HesabyarReportBuilder=api;
if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
