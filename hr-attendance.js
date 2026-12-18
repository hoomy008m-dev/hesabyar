/* منابع انسانی: حضور و غیاب، اضافه‌کار و مرخصی.
 * ماژول خالص و مستقل؛ ذخیره‌سازی و اتصال به UI با فراخواننده است. تاریخ‌ها ISO میلادی (YYYY-MM-DD) و ساعت‌ها HH:MM. */
(function(root){
'use strict';
const DATE=/^\d{4}-\d{2}-\d{2}$/,TIME=/^([01]\d|2[0-3]):([0-5]\d)$/;
const dayNumber=iso=>{if(!DATE.test(iso))throw Error('تاریخ معتبر نیست: '+iso);const t=Date.parse(iso+'T00:00:00Z');if(!Number.isFinite(t)||new Date(t).toISOString().slice(0,10)!==iso)throw Error('تاریخ معتبر نیست: '+iso);return Math.round(t/86400000)};
const minutesOf=t=>{const m=TIME.exec(String(t));if(!m)throw Error('ساعت معتبر نیست: '+t);return Number(m[1])*60+Number(m[2])};
const normalizePolicy=p=>{const x={dailyMinutes:480,overtimeMultiplier:1.4,...(p||{})};if(!Number.isInteger(x.dailyMinutes)||x.dailyMinutes<=0||x.dailyMinutes>1440)throw Error('ساعت کار روزانه معتبر نیست.');if(!Number.isFinite(x.overtimeMultiplier)||x.overtimeMultiplier<1||x.overtimeMultiplier>5)throw Error('ضریب اضافه‌کار باید بین ۱ تا ۵ باشد.');return x};

// ورود/خروج؛ اگر خروج کوچک‌تر یا مساوی ورود باشد، شیفت شب (روز بعد) حساب می‌شود.
function workedMinutes(entry){const a=minutesOf(entry.in),b=minutesOf(entry.out);dayNumber(entry.date);if(a===b)throw Error('ساعت ورود و خروج یکسان است.');return b>a?b-a:b+1440-a}

function attendanceSummary(entries,policy,range={}){
  const p=normalizePolicy(policy),{from,to}=range;
  if(from&&to&&dayNumber(from)>dayNumber(to))throw Error('بازه‌ی گزارش نامعتبر است.');
  const byDay=new Map(),spans=new Map();
  for(const e of Array.isArray(entries)?entries:[]){
    if(!e||(from&&e.date<from)||(to&&e.date>to)){if(e)workedMinutes(e);continue}
    const worked=workedMinutes(e),start=dayNumber(e.date)*1440+minutesOf(e.in),end=start+worked;
    const list=spans.get(e.employeeId||'')||[];
    if(list.some(s=>start<s[1]&&end>s[0]))throw Error('ورود و خروج‌های یک کارکن هم‌پوشانی دارند: '+e.date);
    list.push([start,end]);spans.set(e.employeeId||'',list);
    const key=(e.employeeId||'')+'|'+e.date;
    byDay.set(key,(byDay.get(key)||0)+worked);
  }
  const people=new Map();
  for(const [key,worked] of byDay){
    const id=key.slice(0,key.indexOf('|')),r=people.get(id)||{employeeId:id||null,days:0,workedMinutes:0,overtimeMinutes:0,shortfallMinutes:0};
    r.days++;r.workedMinutes+=worked;r.overtimeMinutes+=Math.max(0,worked-p.dailyMinutes);r.shortfallMinutes+=Math.max(0,p.dailyMinutes-worked);people.set(id,r);
  }
  return [...people.values()].sort((a,b)=>String(a.employeeId).localeCompare(String(b.employeeId)));
}
function overtimePay(overtimeMinutes,hourlyRate,multiplier=1.4){
  if(!Number.isSafeInteger(overtimeMinutes)||overtimeMinutes<0)throw Error('دقایق اضافه‌کار معتبر نیست.');
  if(!Number.isSafeInteger(hourlyRate)||hourlyRate<0)throw Error('نرخ ساعتی باید عدد صحیح نامنفی باشد.');
  return Math.round(overtimeMinutes/60*hourlyRate*normalizePolicy({overtimeMultiplier:multiplier}).overtimeMultiplier);
}

// مرخصی‌ها: {employeeId,type,from,to}؛ هر دو سر بازه شمرده می‌شوند.
const leaveDays=l=>{const d=dayNumber(l.to)-dayNumber(l.from)+1;if(d<1)throw Error('بازه‌ی مرخصی نامعتبر است.');return d};
function leaveBalance(leaves,employeeId,allowanceDays,year){
  if(!Number.isInteger(allowanceDays)||allowanceDays<0)throw Error('سهمیه‌ی مرخصی معتبر نیست.');
  const used=(Array.isArray(leaves)?leaves:[]).filter(l=>l.employeeId===employeeId&&l.type==='annual'&&l.status!=='cancelled'&&(!year||String(l.from).startsWith(String(year)))).reduce((n,l)=>n+leaveDays(l),0);
  return {allowanceDays,usedDays:used,remainingDays:allowanceDays-used};
}
function requestLeave(leaves,req,allowanceDays){
  const list=Array.isArray(leaves)?leaves:[];
  if(!req||!req.employeeId)throw Error('کارکن مرخصی مشخص نیست.');
  if(!['annual','sick','unpaid'].includes(req.type))throw Error('نوع مرخصی معتبر نیست.');
  const days=leaveDays(req),a=dayNumber(req.from),b=dayNumber(req.to);
  if(list.some(l=>l.employeeId===req.employeeId&&l.status!=='cancelled'&&a<=dayNumber(l.to)&&b>=dayNumber(l.from)))throw Error('این بازه با مرخصی ثبت‌شده‌ی دیگری هم‌پوشانی دارد.');
  if(req.type==='annual'){const bal=leaveBalance(list,req.employeeId,allowanceDays,String(req.from).slice(0,4));if(days>bal.remainingDays)throw Error('مانده‌ی مرخصی کافی نیست؛ مانده '+bal.remainingDays+' روز.')}
  const row={id:'lv-'+Date.now().toString(36)+Math.random().toString(36).slice(2,6),employeeId:req.employeeId,type:req.type,from:req.from,to:req.to,days,status:'approved'};
  return {leaves:[...list,row],leave:row};
}
const api={workedMinutes,attendanceSummary,overtimePay,leaveBalance,requestLeave};
root.HesabyarHrAttendance=api;
if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
