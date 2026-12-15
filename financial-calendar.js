/* Hesabyar Financial Calendar — read-only unified view of existing due dates. */
(()=>{'use strict';
const $=id=>document.getElementById(id);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fa=n=>new Intl.NumberFormat('fa-IR').format(Number(n)||0);
const pad=n=>String(n).padStart(2,'0');
const valid=s=>{if(typeof s!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(s))return false;const [y,m,d]=s.split('-').map(Number);const date=new Date(Date.UTC(y,m-1,d));return date.getUTCFullYear()===y&&date.getUTCMonth()===m-1&&date.getUTCDate()===d};
const jparts=s=>String(s).split('/').map(Number);
const toIso=(y,m,d)=>window.jalaliToIso(pad(y)+'/'+pad(m)+'/'+pad(d));
const dateFa=s=>valid(s)&&window.isoToJalali?window.isoToJalali(s):'';
const monthTitle=s=>new Intl.DateTimeFormat('fa-IR-u-ca-persian',{year:'numeric',month:'long'}).format(new Date(s+'T12:00:00'));
let year=0,month=0,selected='';
const css=`
#financialCalendarSection .cal-toolbar{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap}
#financialCalendarSection .cal-month{font-size:17px;font-weight:800;color:#f0d18c;text-align:center;flex:1}
#financialCalendarSection .cal-week,#financialCalendarSection .cal-days{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:5px}
#financialCalendarSection .cal-week span{text-align:center;color:#91a2b7;font-size:10px;padding:8px 0}
#financialCalendarSection .cal-day{position:relative;min-width:0;min-height:54px;padding:7px 2px;background:#111b29;border:1px solid #29384b;border-radius:12px;color:#e8eef6;display:flex;flex-direction:column;align-items:center;justify-content:flex-start;gap:4px}
#financialCalendarSection .cal-day.muted{opacity:.32}
#financialCalendarSection .cal-day.selected{border-color:#e2bd72;background:#29364a;box-shadow:inset 0 0 0 1px #e2bd72}
#financialCalendarSection .cal-day.today .cal-number{color:#f0d18c;font-weight:900}
#financialCalendarSection .cal-dots{display:flex;gap:3px;min-height:5px;flex-wrap:wrap;justify-content:center}
#financialCalendarSection .cal-dot{width:5px;height:5px;border-radius:50%;background:#e2bd72}
#financialCalendarSection .cal-dot.check{background:#ff8790}
#financialCalendarSection .cal-dot.reminder{background:#65dcb0}
#financialCalendarSection .cal-dot.debt{background:#82b8f2}
#financialCalendarSection .cal-dot.loan{background:#c5a5ff}
#financialCalendarSection .cal-dot.recurring{background:#e9a86f}
#financialCalendarSection .cal-legend{display:flex;gap:10px;flex-wrap:wrap;color:#9aabc0;font-size:10px;margin-top:12px}
#financialCalendarSection .cal-legend span{display:inline-flex;align-items:center;gap:5px}
#financialCalendarSection .cal-legend i{width:7px;height:7px;border-radius:50%;display:inline-block}
#financialCalendarSection .cal-summary{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;margin:12px 0}
#financialCalendarSection .cal-stat{background:#111b29;border:1px solid #29384b;border-radius:14px;padding:11px;min-width:0}
#financialCalendarSection .cal-stat small{display:block;color:#9aabc0;font-size:10px}
#financialCalendarSection .cal-stat strong{display:block;margin-top:6px;font-size:17px;font-variant-numeric:tabular-nums}
#financialCalendarSection .cal-event{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:12px 2px;border-bottom:1px solid #29384b}
#financialCalendarSection .cal-event:last-child{border-bottom:0}
#financialCalendarSection .cal-event-title{font-size:13px;font-weight:750}
#financialCalendarSection .cal-event-meta{font-size:10px;color:#9aabc0;margin-top:4px;line-height:1.8}
#financialCalendarSection .cal-event-amount{font-size:12px;font-weight:800;white-space:nowrap;text-align:left}
#financialCalendarSection .cal-empty{padding:20px 8px;text-align:center;color:#9aabc0;font-size:12px;line-height:1.9}
@media(max-width:390px){#financialCalendarSection .cal-day{min-height:47px;font-size:11px}#financialCalendarSection .cal-summary{gap:5px}#financialCalendarSection .cal-stat{padding:9px 7px}}
`;
function events(){
 const out=[],add=(date,type,title,amount,target,meta='')=>{const value=amount===undefined||amount===null||amount===''?0:Number(amount);if(valid(date)&&Number.isSafeInteger(value)&&value>=0)out.push({date,type,title:String(title||type),amount:value,target,meta})};
 const rows=key=>Array.isArray(window[key])?window[key]:[];
 rows('reminders').forEach(x=>add(x.date,'reminder',x.title,x.amount,'remindersSection',x.time||'یادآوری'));
 rows('checks').filter(x=>x&&x.status==='pending').forEach(x=>add(x.date,'check',(x.direction==='received'?'وصول چک ':'پرداخت چک ')+(x.person||'')+(x.number?' · '+x.number:''),x.amount,'assetsSection','چک در انتظار'));
 rows('debts').filter(x=>x&&Number.isSafeInteger(Number(x.amount))&&Number.isSafeInteger(Number(x.paid||0))&&Number(x.amount)>Number(x.paid||0)&&x.due).forEach(x=>add(x.due,'debt',(x.type==='receivable'?'دریافت از ':'پرداخت به ')+(x.person||'طرف حساب'),Number(x.amount)-Number(x.paid||0),'debtsSection','مانده طلب/بدهی'));
 const scheduleFn=window.loanSchedule;
 rows('loans').forEach(l=>{if(!l||l.settlement||!valid(l.startDate)||typeof scheduleFn!=='function')return;const schedule=scheduleFn(l);if(!Array.isArray(schedule))return;schedule.filter(p=>p&&!p.paid&&Number.isSafeInteger(p.remainingDue)&&p.remainingDue>0).forEach(p=>add(p.date,'loan',(l.direction==='borrowed'?'قسط وام دریافتی · ':'قسط وام پرداختی · ')+(l.title||''),p.remainingDue,'loansSection','قسط '+fa(p.number)))});
 rows('recurring').filter(x=>x&&x.active).forEach(x=>add(x.nextDate,'recurring',(x.type==='income'?'درآمد دوره‌ای · ':'هزینه دوره‌ای · ')+(x.title||''),x.amount,'recurringSection','موعد بعدی'));
 return out.sort((a,b)=>a.date.localeCompare(b.date)||a.type.localeCompare(b.type));
}
function init(){
 if($('financialCalendarSection'))return;
 const style=document.createElement('style');style.textContent=css;document.head.appendChild(style);
 const home=$('homePanel');if(!home||!home.parentNode)return;
 const page=document.createElement('section');page.id='financialCalendarSection';page.className='section menu-page';
 page.innerHTML='<div class="heading"><h2>تقویم مالی</h2><span class="hint">تقویم شمسی · متصل به اطلاعات ثبت‌شده</span></div><div class="panel"><div class="cal-toolbar"><button class="secondary" id="calPrev" type="button" aria-label="ماه قبل">‹</button><div class="cal-month" id="calMonthTitle"></div><button class="secondary" id="calNext" type="button" aria-label="ماه بعد">›</button><button class="secondary" id="calToday" type="button">امروز</button></div><div class="cal-week"><span>ش</span><span>ی</span><span>د</span><span>س</span><span>چ</span><span>پ</span><span>ج</span></div><div class="cal-days" id="calDays"></div><div class="cal-legend"><span><i style="background:#ff8790"></i>چک</span><span><i style="background:#65dcb0"></i>یادآوری</span><span><i style="background:#82b8f2"></i>طلب و بدهی</span><span><i style="background:#c5a5ff"></i>قسط</span><span><i style="background:#e9a86f"></i>تکرارشونده</span></div></div><div class="cal-summary" id="calSummary"></div><div class="heading"><h2 id="calSelectedTitle">رویدادهای روز</h2><span class="hint" id="calEventCount"></span></div><div class="panel" id="calEventList"></div><p class="foot">تقویم فقط اطلاعات موجود را نمایش می‌دهد و هیچ تراکنش، سررسید یا مانده‌ای را تغییر نمی‌دهد. رویدادهای تکرارشونده، موعد بعدی ثبت‌شده را نشان می‌دهند.</p>';
 home.parentNode.insertBefore(page,home.nextSibling);
 const now=window.todayJalali().split('/').map(Number);year=now[0];month=now[1];selected=window.todayIso();
 function render(){
  const all=events(),first=toIso(year,month,1),next=month===12?toIso(year+1,1,1):toIso(year,month+1,1);if(!first||!next)return;
  const count=Math.round((new Date(next+'T12:00:00')-new Date(first+'T12:00:00'))/86400000),offset=(new Date(first+'T12:00:00').getDay()+1)%7;
  $('calMonthTitle').textContent=monthTitle(first);
  const map=new Map();all.forEach(e=>{if(!map.has(e.date))map.set(e.date,[]);map.get(e.date).push(e)});
  let cells='';for(let i=0;i<offset;i++)cells+='<div aria-hidden="true"></div>';
  for(let d=1;d<=count;d++){const iso=toIso(year,month,d),items=map.get(iso)||[],isToday=iso===window.todayIso();cells+='<button type="button" class="cal-day'+(iso===selected?' selected':'')+(isToday?' today':'')+'" data-cal-date="'+iso+'" aria-label="'+dateFa(iso)+'، '+fa(items.length)+' رویداد"><span class="cal-number">'+fa(d)+'</span><span class="cal-dots">'+items.slice(0,5).map(e=>'<i class="cal-dot '+e.type+'"></i>').join('')+'</span></button>'}
  $('calDays').innerHTML=cells;
  $('calDays').querySelectorAll('[data-cal-date]').forEach(b=>b.onclick=()=>{selected=b.dataset.calDate;render()});
  const dayEvents=map.get(selected)||[],today=window.todayIso(),upcoming=all.filter(e=>e.date>=today),overdue=all.filter(e=>e.date<today);
  $('calSummary').innerHTML='<div class="cal-stat"><small>رویدادهای این روز</small><strong>'+fa(dayEvents.length)+'</strong></div><div class="cal-stat"><small>سررسیدهای عقب‌افتاده</small><strong style="color:#ff8790">'+fa(overdue.length)+'</strong></div><div class="cal-stat"><small>سررسیدهای پیش رو</small><strong style="color:#65dcb0">'+fa(upcoming.length)+'</strong></div>';
  $('calSelectedTitle').textContent='رویدادهای '+dateFa(selected);$('calEventCount').textContent=fa(dayEvents.length)+' مورد';
  $('calEventList').innerHTML=dayEvents.length?dayEvents.map(e=>'<div class="cal-event"><div style="min-width:0"><div class="cal-event-title">'+esc(e.title)+'</div><div class="cal-event-meta">'+esc(e.meta)+' · '+({check:'چک',reminder:'یادآوری',debt:'طلب و بدهی',loan:'قسط وام',recurring:'تراکنش دوره‌ای'}[e.type]||'')+'</div><button class="smallbtn" type="button" data-cal-open="'+e.target+'">رفتن به بخش مربوط</button></div><div class="cal-event-amount">'+(e.amount?fa(e.amount)+' تومان':'—')+'</div></div>').join(''):'<div class="cal-empty">برای این روز رویدادی ثبت نشده است.</div>';
  $('calEventList').querySelectorAll('[data-cal-open]').forEach(b=>b.onclick=()=>window.showPage?.(b.dataset.calOpen));
 }
 function move(delta){month+=delta;if(month<1){month=12;year--}if(month>12){month=1;year++}selected=toIso(year,month,1);render()}
 $('calPrev').onclick=()=>move(-1);$('calNext').onclick=()=>move(1);$('calToday').onclick=()=>{const p=window.todayJalali().split('/').map(Number);year=p[0];month=p[1];selected=window.todayIso();render()};
 let refreshTimer=0;window.addEventListener('hesabyar:data-changed',()=>{clearTimeout(refreshTimer);refreshTimer=setTimeout(render,120)});
  window.addEventListener('hesabyar:calendar-refresh',render);
 document.querySelectorAll('.nav-link[data-target="financialCalendarSection"],.mobile-nav-item[data-mobile-target="financialCalendarSection"]').forEach(btn=>btn.addEventListener('click',render));
 window.addEventListener('pageshow',render);
 render();
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})();