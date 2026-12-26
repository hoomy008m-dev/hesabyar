/* بسته آموزشی: دوره، ثبت‌نام، شهریه و اقساط. ماژول خالص و مستقل. تاریخ‌ها ISO میلادی. مبالغ عدد صحیح (تومان). */
(function(root){
'use strict';
const DATE=/^\d{4}-\d{2}-\d{2}$/;
const validDate=d=>DATE.test(d)&&new Date(d+'T00:00:00Z').toISOString().slice(0,10)===d;
const addDays=(d,n)=>new Date(Date.parse(d+'T00:00:00Z')+n*86400000).toISOString().slice(0,10);
let c=0;const makeId=p=>p+Date.now().toString(36)+(c++).toString(36)+Math.random().toString(36).slice(2,5);
const isMoney=v=>Number.isSafeInteger(v)&&v>=0;

function createCourse(courses,d){
  const list=Array.isArray(courses)?courses:[],name=String(d?.name||'').trim();
  if(name.length<2||name.length>120)throw Error('نام دوره باید بین ۲ تا ۱۲۰ نویسه باشد.');
  if(!isMoney(d.fee))throw Error('شهریه باید عدد صحیح نامنفی باشد.');
  if(!Number.isInteger(d.capacity)||d.capacity<1||d.capacity>10000)throw Error('ظرفیت دوره معتبر نیست.');
  if(list.some(x=>x.name===name&&x.active!==false))throw Error('دوره‌ی فعالی با همین نام وجود دارد.');
  const row={id:makeId('crs-'),name,fee:d.fee,capacity:d.capacity,active:true};
  return {courses:[...list,row],course:row};
}
function splitInstallments(total,count,firstDue,intervalDays=30){
  if(!isMoney(total)||total===0)throw Error('مبلغ قابل تقسیط معتبر نیست.');
  if(!Number.isInteger(count)||count<1||count>60||count>total)throw Error('تعداد اقساط معتبر نیست.');
  if(!validDate(firstDue))throw Error('تاریخ اولین قسط معتبر نیست.');
  if(!Number.isInteger(intervalDays)||intervalDays<1||intervalDays>365)throw Error('فاصله‌ی اقساط معتبر نیست.');
  const base=Math.floor(total/count),rest=total%count;
  return Array.from({length:count},(_,i)=>({sequence:i+1,dueDate:addDays(firstDue,i*intervalDays),amount:base+(i<rest?1:0),paid:0}));
}
function enroll(state,d){
  const {courses=[],enrollments=[]}=state||{},course=courses.find(x=>x.id===d?.courseId&&x.active!==false);
  if(!course)throw Error('دوره‌ی فعال پیدا نشد.');
  if(!d.studentId)throw Error('هنرجو مشخص نیست.');
  if(enrollments.some(x=>x.courseId===course.id&&x.studentId===d.studentId&&x.status!=='cancelled'))throw Error('این هنرجو قبلاً در این دوره ثبت‌نام شده است.');
  if(enrollments.filter(x=>x.courseId===course.id&&x.status!=='cancelled').length>=course.capacity)throw Error('ظرفیت دوره تکمیل است.');
  const discount=d.discount===undefined?0:d.discount;
  if(!isMoney(discount)||discount>course.fee)throw Error('تخفیف نمی‌تواند از شهریه بیشتر باشد.');
  const total=course.fee-discount;
  const installments=total>0?splitInstallments(total,d.installmentCount??1,d.firstDue,d.intervalDays??30):[];
  const row={id:makeId('enr-'),courseId:course.id,studentId:d.studentId,fee:course.fee,discount,total,installments,status:'active'};
  return {enrollments:[...enrollments,row],enrollment:row};
}
// پرداخت به قدیمی‌ترین قسط‌های باز تخصیص می‌یابد؛ پرداخت بیش از مانده رد می‌شود.
function recordPayment(enrollments,id,amount,paidOn){
  const e=enrollments.find(x=>x.id===id);
  if(!e||e.status!=='active')throw Error('ثبت‌نام فعال پیدا نشد.');
  if(!Number.isSafeInteger(amount)||amount<=0)throw Error('مبلغ پرداخت معتبر نیست.');
  const balance=e.installments.reduce((n,i)=>n+i.amount-i.paid,0);
  if(amount>balance)throw Error('مبلغ از مانده‌ی شهریه بیشتر است؛ مانده '+balance+'.');
  let left=amount;
  const installments=e.installments.map(i=>{const take=Math.min(left,i.amount-i.paid);left-=take;return take?{...i,paid:i.paid+take}:i});
  if(paidOn!==undefined&&!/^\d{4}-\d{2}-\d{2}$/.test(String(paidOn)))throw Error('تاریخ پرداخت معتبر نیست.');
  const next={...e,installments};
  if(paidOn)next.payments=[...(e.payments||[]),{amount,date:paidOn}];
  return {enrollments:enrollments.map(x=>x.id===id?next:x),enrollment:next};
}
function cancelEnrollment(enrollments,id){
  const e=enrollments.find(x=>x.id===id);
  if(!e||e.status!=='active')throw Error('ثبت‌نام فعال پیدا نشد.');
  const next={...e,status:'cancelled',refundDue:e.installments.reduce((n,i)=>n+i.paid,0)};
  return {enrollments:enrollments.map(x=>x.id===id?next:x),enrollment:next};
}
function tuitionStatus(enrollments,today){
  if(!validDate(today))throw Error('تاریخ امروز معتبر نیست.');
  let billed=0,paid=0,overdue=0;
  for(const e of enrollments.filter(x=>x.status==='active'))for(const i of e.installments){billed+=i.amount;paid+=i.paid;if(i.dueDate<today)overdue+=i.amount-i.paid}
  return {billed,paid,outstanding:billed-paid,overdue};
}
const api={createCourse,splitInstallments,enroll,recordPayment,cancelEnrollment,tuitionStatus};
root.HesabyarEducation=api;
if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
