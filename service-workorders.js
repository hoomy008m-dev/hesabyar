/* بسته خدماتی: سفارش کار، ثبت زمان، مواد مصرفی و صورت‌حساب. ماژول خالص و مستقل. مبالغ عدد صحیح (تومان). */
(function(root){
'use strict';
const FLOW={open:['in_progress','cancelled'],in_progress:['done','cancelled'],done:['invoiced','in_progress'],invoiced:[],cancelled:[]};
const isMoney=v=>Number.isSafeInteger(v)&&v>=0;
let c=0;const makeId=p=>p+Date.now().toString(36)+(c++).toString(36)+Math.random().toString(36).slice(2,5);
const find=(list,id)=>{const x=list.find(w=>w.id===id);if(!x)throw Error('سفارش کار پیدا نشد.');return x};
const put=(list,row)=>list.map(x=>x.id===row.id?row:x);

function createWorkOrder(orders,d){
  const list=Array.isArray(orders)?orders:[],title=String(d?.title||'').trim();
  if(title.length<2||title.length>160)throw Error('عنوان سفارش کار معتبر نیست.');
  if(!d.partyId)throw Error('مشتری مشخص نیست.');
  if(!isMoney(d.hourlyRate))throw Error('نرخ ساعتی باید عدد صحیح نامنفی باشد.');
  const row={id:makeId('wo-'),number:'WO-'+String(list.length+1).padStart(5,'0'),title,partyId:d.partyId,hourlyRate:d.hourlyRate,fixedFee:d.fixedFee===undefined?0:d.fixedFee,status:'open',time:[],materials:[]};
  if(!isMoney(row.fixedFee))throw Error('مبلغ ثابت معتبر نیست.');
  return {orders:[...list,row],order:row};
}
function setStatus(orders,id,status){
  const o=find(orders,id);
  if(!FLOW[o.status]?.includes(status))throw Error('انتقال از «'+o.status+'» به «'+status+'» مجاز نیست.');
  if(status==='done'&&!o.time.length&&!o.materials.length&&!o.fixedFee)throw Error('سفارش بدون زمان، مواد یا مبلغ ثابت را نمی‌توان تکمیل کرد.');
  const n={...o,status};return {orders:put(orders,n),order:n};
}
const editable=o=>{if(o.status!=='open'&&o.status!=='in_progress')throw Error('روی سفارش «'+o.status+'» نمی‌توان زمان یا مواد ثبت کرد.')};
function logTime(orders,id,d){
  const o=find(orders,id);editable(o);
  if(!Number.isInteger(d?.minutes)||d.minutes<=0||d.minutes>24*60)throw Error('دقایق کار باید بین ۱ تا ۱۴۴۰ باشد.');
  if(!d.resource)throw Error('منبع/کارشناس مشخص نیست.');
  if(d.rate!==undefined&&!isMoney(d.rate))throw Error('نرخ ساعتی ردیف معتبر نیست.');
  const n={...o,status:o.status==='open'?'in_progress':o.status,time:[...o.time,{resource:d.resource,minutes:d.minutes,date:d.date||null,rate:d.rate??o.hourlyRate,note:String(d.note||'').slice(0,200)}]};
  return {orders:put(orders,n),order:n};
}
function addMaterial(orders,id,d){
  const o=find(orders,id);editable(o);
  if(!d?.name||!Number.isInteger(d.quantity)||d.quantity<=0)throw Error('نام یا تعداد ماده‌ی مصرفی معتبر نیست.');
  if(!isMoney(d.unitPrice)||(d.unitCost!==undefined&&!isMoney(d.unitCost)))throw Error('قیمت ماده معتبر نیست.');
  const n={...o,materials:[...o.materials,{name:String(d.name).slice(0,120),quantity:d.quantity,unitPrice:d.unitPrice,unitCost:d.unitCost??0,goodsId:d.goodsId||null}]};
  return {orders:put(orders,n),order:n};
}
function billable(o){
  const labor=Math.round(o.time.reduce((n,t)=>n+t.minutes/60*t.rate,0)),materials=o.materials.reduce((n,m)=>n+m.quantity*m.unitPrice,0);
  const cost=o.materials.reduce((n,m)=>n+m.quantity*m.unitCost,0);
  return {labor,materials,fixedFee:o.fixedFee,total:labor+materials+o.fixedFee,materialCost:cost,minutes:o.time.reduce((n,t)=>n+t.minutes,0)};
}
// صدور صورت‌حساب: فقط سفارش «تکمیل‌شده»؛ خروجی خطوطی برای postInvoice هسته (فراخواننده اتصال را انجام می‌دهد).
function toInvoiceLines(orders,id){
  const o=find(orders,id);
  if(o.status!=='done')throw Error('فقط سفارش تکمیل‌شده قابل صدور صورت‌حساب است.');
  const b=billable(o),lines=[];
  if(b.labor>0)lines.push({description:'خدمات و دستمزد · '+o.number,quantity:1,unitPrice:b.labor});
  if(b.fixedFee>0)lines.push({description:'مبلغ ثابت · '+o.number,quantity:1,unitPrice:b.fixedFee});
  for(const m of o.materials)lines.push({description:m.name,goodsId:m.goodsId,quantity:m.quantity,unitPrice:m.unitPrice});
  const n={...o,status:'invoiced'};
  return {lines,total:b.total,orders:put(orders,n),order:n};
}
function profitability(orders){
  return orders.filter(o=>o.status==='invoiced'||o.status==='done').map(o=>{const b=billable(o);return {number:o.number,revenue:b.total,materialCost:b.materialCost,margin:b.total-b.materialCost}});
}
const api={createWorkOrder,setStatus,logTime,addMaterial,billable,toInvoiceLines,profitability};
root.HesabyarServiceOrders=api;
if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
