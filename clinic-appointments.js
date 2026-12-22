/* بسته درمانی (فقط نوبت‌دهی و صورتحساب خدمت): ارائه‌دهنده، نوبت، لغو، غیبت و خطوط صورتحساب.
 * حریم خصوصی: این ماژول عمداً هیچ داده‌ی بالینی (تشخیص، شرح حال، دارو، نتیجه‌ی آزمایش، یادداشت پزشکی) نمی‌پذیرد یا نگه نمی‌دارد.
 * بیمار فقط با شناسه‌ی طرف‌حساب ارجاع می‌شود. ماژول خالص؛ ذخیره‌سازی، رمزگذاری و کنترل دسترسی به‌عهده‌ی فراخواننده است.
 * تاریخ‌ها ISO میلادی؛ ساعت‌ها HH:MM. */
(function(root){
'use strict';
const DATE=/^\d{4}-\d{2}-\d{2}$/,TIME=/^([01]\d|2[0-3]):([0-5]\d)$/;
const validDate=d=>DATE.test(d)&&new Date(d+'T00:00:00Z').toISOString().slice(0,10)===d;
const mins=t=>{const m=TIME.exec(String(t));if(!m)throw Error('ساعت معتبر نیست: '+t);return Number(m[1])*60+Number(m[2])};
const FORBIDDEN=['diagnosis','notes','medication','medications','symptoms','labResult','labResults','prescription','history','clinicalNotes'];
let c=0;const makeId=p=>p+Date.now().toString(36)+(c++).toString(36)+Math.random().toString(36).slice(2,5);
const isMoney=v=>Number.isSafeInteger(v)&&v>=0;
function rejectClinical(d){for(const k of FORBIDDEN)if(d&&Object.prototype.hasOwnProperty.call(d,k))throw Error('این ماژول داده‌ی بالینی («'+k+'») نگه نمی‌دارد.')}

function createProvider(providers,d){
  const list=Array.isArray(providers)?providers:[],name=String(d?.name||'').trim();
  rejectClinical(d);
  if(name.length<2||name.length>100)throw Error('نام ارائه‌دهنده معتبر نیست.');
  if(!Number.isInteger(d.slotMinutes)||d.slotMinutes<5||d.slotMinutes>240)throw Error('طول هر نوبت باید بین ۵ تا ۲۴۰ دقیقه باشد.');
  if(!Array.isArray(d.weekdays)||!d.weekdays.length||d.weekdays.some(x=>!Number.isInteger(x)||x<0||x>6))throw Error('روزهای کاری معتبر نیستند.');
  if(mins(d.startTime)>=mins(d.endTime))throw Error('ساعت شروع باید پیش از پایان باشد.');
  if(!isMoney(d.visitFee))throw Error('ویزیت‌فی باید عدد صحیح نامنفی باشد.');
  const row={id:makeId('pv-'),name,specialty:String(d.specialty||'').trim().slice(0,60),slotMinutes:d.slotMinutes,weekdays:[...d.weekdays].sort(),startTime:d.startTime,endTime:d.endTime,visitFee:d.visitFee,active:true};
  return {providers:[...list,row],provider:row};
}
const slotValid=(p,date,time)=>{
  if(!p.weekdays.includes(new Date(date+'T00:00:00Z').getUTCDay()))return false;
  const t=mins(time),s=mins(p.startTime),e=mins(p.endTime);
  return t>=s&&t+p.slotMinutes<=e&&(t-s)%p.slotMinutes===0;
};
function freeSlots(providers,appointments,providerId,date){
  const p=providers.find(x=>x.id===providerId&&x.active);
  if(!p)throw Error('ارائه‌دهنده‌ی فعال پیدا نشد.');
  if(!validDate(date))throw Error('تاریخ معتبر نیست.');
  const taken=new Set(appointments.filter(a=>a.providerId===providerId&&a.date===date&&a.status!=='cancelled').map(a=>a.time)),out=[];
  for(let t=mins(p.startTime);t+p.slotMinutes<=mins(p.endTime);t+=p.slotMinutes){const hh=String(Math.floor(t/60)).padStart(2,'0')+':'+String(t%60).padStart(2,'0');if(slotValid(p,date,hh)&&!taken.has(hh))out.push(hh)}
  return out;
}
function book(appointments,providers,d){
  const list=Array.isArray(appointments)?appointments:[];
  rejectClinical(d);
  const p=providers.find(x=>x.id===d?.providerId&&x.active);
  if(!p)throw Error('ارائه‌دهنده‌ی فعال پیدا نشد.');
  if(!d.patientPartyId)throw Error('بیمار (طرف‌حساب) مشخص نیست.');
  if(!validDate(d.date))throw Error('تاریخ نوبت معتبر نیست.');
  if(!slotValid(p,d.date,d.time))throw Error('این ساعت در برنامه‌ی ارائه‌دهنده نیست.');
  if(list.some(a=>a.providerId===p.id&&a.date===d.date&&a.time===d.time&&a.status!=='cancelled'))throw Error('این نوبت قبلاً رزرو شده است.');
  if(list.some(a=>a.patientPartyId===d.patientPartyId&&a.date===d.date&&a.time===d.time&&a.status!=='cancelled'))throw Error('بیمار در همین ساعت نوبت دیگری دارد.');
  const row={id:makeId('ap-'),providerId:p.id,patientPartyId:d.patientPartyId,date:d.date,time:d.time,fee:d.fee===undefined?p.visitFee:d.fee,status:'booked'};
  if(!isMoney(row.fee))throw Error('مبلغ ویزیت معتبر نیست.');
  return {appointments:[...list,row],appointment:row};
}
const FLOW={booked:['completed','no_show','cancelled'],completed:[],no_show:[],cancelled:[]};
function setStatus(appointments,id,status){
  const a=appointments.find(x=>x.id===id);
  if(!a)throw Error('نوبت پیدا نشد.');
  if(!FLOW[a.status]?.includes(status))throw Error('انتقال از «'+a.status+'» به «'+status+'» مجاز نیست.');
  const n={...a,status};return {appointments:appointments.map(x=>x.id===id?n:x),appointment:n};
}
// صورتحساب فقط برای نوبت انجام‌شده و فقط یک‌بار؛ خروجی خطوط آماده‌ی postInvoice هسته (بدون هیچ شرح بالینی).
function toInvoiceLine(appointments,providers,id){
  const a=appointments.find(x=>x.id===id);
  if(!a)throw Error('نوبت پیدا نشد.');
  if(a.status!=='completed')throw Error('فقط نوبت انجام‌شده قابل صدور صورتحساب است.');
  if(a.invoiced)throw Error('برای این نوبت قبلاً صورتحساب صادر شده است.');
  const p=providers.find(x=>x.id===a.providerId);
  const n={...a,invoiced:true};
  return {line:{description:'ویزیت · '+(p?p.name:''),quantity:1,unitPrice:a.fee},partyId:a.patientPartyId,appointments:appointments.map(x=>x.id===id?n:x)};
}
function providerStats(appointments,providerId,from,to){
  if(!validDate(from)||!validDate(to)||from>to)throw Error('بازه‌ی گزارش معتبر نیست.');
  const rows=appointments.filter(a=>a.providerId===providerId&&a.date>=from&&a.date<=to);
  const by=s=>rows.filter(a=>a.status===s).length,closed=by('completed')+by('no_show');
  return {total:rows.length,booked:by('booked'),completed:by('completed'),noShow:by('no_show'),cancelled:by('cancelled'),noShowPct:closed?Math.round(by('no_show')/closed*1000)/10:null,revenue:rows.filter(a=>a.status==='completed').reduce((n,a)=>n+a.fee,0)};
}
const api={createProvider,freeSlots,book,setStatus,toInvoiceLine,providerStats};
root.HesabyarClinic=api;
if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
