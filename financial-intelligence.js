/* Hesabyar offline financial intelligence: deterministic, private, read-only analysis. */
(()=>{'use strict';
const $=id=>document.getElementById(id);
const faDigits=s=>String(s??'').replace(/[۰-۹]/g,d=>'۰۱۲۳۴۵۶۷۸۹'.indexOf(d)).replace(/[٠-٩]/g,d=>'٠١٢٣٤٥٦٧٨٩'.indexOf(d));
const safe=n=>Number.isFinite(Number(n))?Number(n):0;
const fmt=n=>typeof window.fmt==='function'?window.fmt(Math.round(n)):new Intl.NumberFormat('fa-IR').format(Math.round(n));
const isoNow=()=>typeof window.todayIso==='function'?window.todayIso():(()=>{const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')})();
const shift=(iso,days)=>{const [y,m,d]=iso.split('-').map(Number),x=new Date(y,m-1,d,12);x.setDate(x.getDate()+days);return x.getFullYear()+'-'+String(x.getMonth()+1).padStart(2,'0')+'-'+String(x.getDate()).padStart(2,'0')};
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const validIso=value=>typeof value==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(value)&&!Number.isNaN(Date.parse(value+'T12:00:00'))&&new Date(value+'T12:00:00').toISOString().slice(0,10)===value;
function safeSum(values){let total=0;for(const value of values){if(value===null||value===undefined||!Number.isSafeInteger(Number(value))||!Number.isSafeInteger(total+Number(value)))return null;total+=Number(value)}return total}
function goalStats(source){
 const rows=(Array.isArray(source)?source:[]).filter(g=>g&&typeof g.title==='string'&&Number.isSafeInteger(Number(g.target))&&Number(g.target)>0&&Number.isSafeInteger(Number(g.saved))&&Number(g.saved)>=0).map(g=>{
  const target=Number(g.target),saved=Number(g.saved),remaining=Math.max(0,target-saved);
  return {title:g.title,target,saved,remaining,percent:Math.min(100,Math.round(saved/target*100)),complete:saved>=target};
 });
 const target=safeSum(rows.map(g=>g.target)),saved=safeSum(rows.map(g=>g.saved));
 return {rows,target,saved,remaining:target===null||saved===null?null:Math.max(0,target-saved),percent:target===null||saved===null?null:target?Math.min(100,Math.round(saved/target*100)):0,completed:rows.filter(g=>g.complete).length};
}
function scheduledMovements(today){
 const end=shift(today,30);let incoming=0,outgoing=0,checks30=0,installments30=0,overdueIncoming=0,overdueOutgoing=0,overdueInstallments=0;
 const addTo=(kind,amount)=>{if(!Number.isSafeInteger(amount)||amount<0)return false;if(kind==='in')incoming+=amount;else outgoing+=amount;return Number.isSafeInteger(incoming)&&Number.isSafeInteger(outgoing)};
 for(const c of (Array.isArray(checks)?checks:[])){if(!c||c.status!=='pending'||!validIso(c.date)||c.date<today||c.date>end)continue;const amount=Number(c.amount);if(!['received','issued'].includes(c.direction)||!addTo(c.direction==='received'?'in':'out',amount))return {error:'مبلغ یک چک پرداخت‌نشده معتبر نیست؛ برآورد نقدینگی متوقف شد.'};checks30++}
 if(typeof window.loanSchedule==='function'){for(const l of (Array.isArray(loans)?loans:[])){if(!l||l.settlement)continue;let rows;try{rows=window.loanSchedule(l,today)}catch(e){return {error:'جدول اقساط یکی از وام‌ها قابل محاسبه نیست؛ برآورد نقدینگی متوقف شد.'}}
  if(!Array.isArray(rows))continue;for(const r of rows){if(!r||r.paid||!validIso(r.date)||r.date>end)continue;const kind=l.direction==='lent'?'in':'out',due=Math.round(Number(r.remainingDue));if(!Number.isSafeInteger(due)||due<0||!addTo(kind,due))return {error:'مبلغ یک قسط وام معتبر نیست؛ برآورد نقدینگی متوقف شد.'};if(due>0){installments30++;if(r.date<today){if(kind==='in')overdueIncoming+=due;else overdueOutgoing+=due;if(!Number.isSafeInteger(overdueIncoming)||!Number.isSafeInteger(overdueOutgoing))return {error:'مجموع اقساط معوق از محدوده امن محاسبات خارج است.'};overdueInstallments++}}}}}
 return {incoming,outgoing,checks30,installments30,overdueIncoming,overdueOutgoing,overdueInstallments,futureInstallments:installments30-overdueInstallments};
}
function snapshot(){
 const storedGoals=(()=>{try{const saved=JSON.parse(localStorage.getItem('hesabyar_goals_v1')||'[]');if(Array.isArray(saved))return saved}catch(e){}return typeof window.HesabyarGoals==='function'?window.HesabyarGoals():[]})();
 if(storedGoals.some(g=>!g||typeof g.title!=='string'||!Number.isSafeInteger(Number(g.target))||Number(g.target)<=0||!Number.isSafeInteger(Number(g.saved))||Number(g.saved)<0))return {error:'اطلاعات یکی از اهداف پس‌انداز معتبر نیست؛ برای جلوگیری از جمع ناقص، تحلیل متوقف شد.'};
 const goalSummary=goalStats(storedGoals),today=isoNow(),start=shift(today,-29),priorStart=shift(today,-59),priorEnd=shift(today,-30);
 const candidates=(Array.isArray(items)?items:[]).filter(x=>x&&['income','expense'].includes(x.type)&&x.debtId==null);
 if(candidates.some(x=>!validIso(x.date)))return {error:'تاریخ یک تراکنش درآمد یا هزینه معتبر نیست؛ تا اصلاح داده‌ها تحلیل مالی قابل تأیید نیست.'};
 const inRange=(x,a,b)=>x.date>=a&&x.date<=b;
 const relevant=candidates.filter(x=>inRange(x,priorStart,today));
 if(relevant.some(x=>!Number.isSafeInteger(Number(x.amount))||Number(x.amount)<=0))return {error:'مبلغ یک تراکنش درآمد یا هزینه در بازه تحلیل معتبر نیست؛ برای جلوگیری از گزارش ناقص، تحلیل متوقف شد.'};
 const tx=relevant;
 const sum=(arr,type)=>safeSum(arr.filter(x=>x.type===type).map(x=>Number(x.amount)));
 const current=tx.filter(x=>inRange(x,start,today)),previous=tx.filter(x=>inRange(x,priorStart,priorEnd));
 const income=sum(current,'income'),expense=sum(current,'expense'),prevIncome=sum(previous,'income'),prevExpense=sum(previous,'expense');if([income,expense,prevIncome,prevExpense].some(x=>x===null))return {error:'مجموع تراکنش‌ها خارج از محدوده محاسبات امن است.'};
 const catRows=new Map();current.filter(x=>x.type==='expense').forEach(x=>{const k=x.category||'بدون دسته‌بندی';if(!catRows.has(k))catRows.set(k,[]);catRows.get(k).push(Number(x.amount))});
 const cats=[...catRows.entries()].map(([name,values])=>[name,safeSum(values)]);if(cats.some(([,value])=>value===null))return {error:'جمع یکی از دسته‌های هزینه خارج از محدوده محاسبات امن است.'};
 const top=cats.sort((a,b)=>b[1]-a[1])[0]||null;
 const balances=(Array.isArray(accounts)?accounts:[]).map(a=>({name:a,balance:typeof window.accountBalance==='function'?window.accountBalance(a):null}));
 const cash=safeSum(balances.map(x=>x.balance));if(cash===null)return {error:'مانده یک یا چند حساب قابل محاسبه نیست؛ ابتدا داده‌های حساب را بررسی کن.'};
 const monthlyExpense=expense,monthlyIncome=income,net=safeSum([income,-expense]);if(net===null)return {error:'برآیند درآمد و هزینه از محدوده امن محاسبات خارج شده است.'};
 const dailyExpense=expense/30,dailyIncome=income/30;
 const trendRows=current.filter(x=>x.checkId==null&&x.loanId==null),trendIncome=sum(trendRows,'income'),trendExpense=sum(trendRows,'expense');if(trendIncome===null||trendExpense===null)return {error:'برآورد نقدینگی خارج از محدوده محاسبات امن است.'};
 const scheduled=scheduledMovements(today);if(scheduled.error)return {error:scheduled.error};
 const projection=safeSum([cash,trendIncome,-trendExpense,scheduled.incoming,-scheduled.outgoing]);if(projection===null)return {error:'برآورد نقدینگی خارج از محدوده محاسبات امن است.'};
 const latestExpenses=current.filter(x=>x.type==='expense').sort((a,b)=>b.date.localeCompare(a.date)||Number(b.id)-Number(a.id));
 const last=latestExpenses[0]||null,baseline=latestExpenses.slice(1).map(x=>Number(x.amount)).sort((a,b)=>a-b);
 const median=baseline.length?(baseline.length%2?baseline[(baseline.length-1)/2]:baseline[baseline.length/2-1]+(baseline[baseline.length/2]-baseline[baseline.length/2-1])/2):0;
 const anomaly=last&&baseline.length>=4&&median>0&&Number(last.amount)>=Math.max(median*2.5,median+100000);
 const pendingCheckRows=(Array.isArray(checks)?checks:[]).filter(x=>x&&x.status==='pending');
 const reminderRows=Array.isArray(reminders)?reminders:[];
 if(pendingCheckRows.some(x=>!validIso(x.date))||reminderRows.some(x=>!x||!validIso(x.date)))return {error:'تاریخ یک چک پرداخت‌نشده یا یادآوری معتبر نیست؛ سررسیدها قابل گزارش دقیق نیستند.'};
 const pendingChecks=pendingCheckRows.filter(x=>x.date>=today&&x.date<=shift(today,30));
 const dueReminders=reminderRows.filter(x=>x.date>=today&&x.date<=shift(today,30));
 return {today,start,priorStart,priorEnd,current,previous,income,expense,prevIncome,prevExpense,net,cash,balances,top,dailyExpense,dailyIncome,projection,scheduled,trendIncome,trendExpense,last,median,anomaly,pendingChecks,dueReminders,goalSummary};
}
function pctChange(now,before){if(!before)return now?null:0;return (now-before)/Math.abs(before)*100}
function analyze(){
 const s=snapshot(),insights=[];if(s.error)return {snapshot:s,insights:[{level:'warn',title:'تحلیل مالی قابل تأیید نیست',body:s.error}]};
 if(!s.current.length)insights.push({level:'info',title:'هنوز داده کافی برای تحلیل نیست',body:'برای تحلیل روند، چند تراکنش درآمد و هزینه ثبت کن. هیچ داده‌ای ساخته یا حدس زده نمی‌شود.'});
 else{
  if(s.net<0)insights.push({level:'warn',title:'برآیند ۳۰ روز اخیر منفی است',body:'هزینه‌ها '+fmt(Math.abs(s.net))+' تومان بیشتر از درآمدها بوده‌اند.'});
  else insights.push({level:'good',title:'برآیند ۳۰ روز اخیر مثبت است',body:'درآمدها '+fmt(s.net)+' تومان بیشتر از هزینه‌ها بوده‌اند.'});
  const change=pctChange(s.expense,s.prevExpense);
  if(change!==null&&s.prevExpense>0&&change>=20)insights.push({level:'warn',title:'افزایش هزینه نسبت به ۳۰ روز قبل',body:'هزینه ثبت‌شده '+fmt(change)+'٪ افزایش داشته است.'});
  else if(change!==null&&s.prevExpense>0&&change<=-20)insights.push({level:'good',title:'کاهش هزینه نسبت به دوره قبل',body:'هزینه ثبت‌شده '+fmt(Math.abs(change))+'٪ کمتر شده است.'});
  if(s.top)insights.push({level:'info',title:'بزرگ‌ترین دسته هزینه',body:s.top[0]+' با '+fmt(s.top[1])+' تومان در صدر هزینه‌هاست.'});
  if(s.anomaly)insights.push({level:'warn',title:'یک هزینه غیرمعمول دیده شد',body:'آخرین هزینه ('+fmt(s.last.amount)+' تومان) از میانه هزینه‌های دیگر این دوره به‌طور محسوسی بیشتر است؛ فقط بررسی‌اش کن، هنوز به‌عنوان خطا علامت‌گذاری نشده.'});
 }
 if(s.goalSummary.rows.length)insights.push({level:'info',title:'وضعیت اهداف پس‌انداز',body:fmt(s.goalSummary.completed)+' هدف از '+fmt(s.goalSummary.rows.length)+' هدف تکمیل شده؛ '+fmt(s.goalSummary.remaining)+' تومان تا تکمیل مجموع اهداف باقی مانده است.'});
 if(s.cash<0)insights.push({level:'warn',title:'مانده مجموع حساب‌ها منفی است',body:'مجموع مانده محاسبه‌شده حساب‌ها '+fmt(s.cash)+' تومان است؛ حساب‌ها و تراکنش‌های اخیر را بررسی کن.'});
 if(s.pendingChecks.length||s.dueReminders.length)insights.push({level:'info',title:'سررسیدهای ثبت‌شده پیش رو',body:fmt(s.pendingChecks.length)+' چک و '+fmt(s.dueReminders.length)+' یادآوری در ۳۰ روز آینده ثبت شده است.'});
 if(s.scheduled.overdueInstallments)insights.push({level:'warn',title:'اقساط معوق پرداخت‌نشده',body:fmt(s.scheduled.overdueInstallments)+' قسط با مجموع '+fmt(s.scheduled.overdueIncoming+s.scheduled.overdueOutgoing)+' تومان از تاریخ سررسید گذشته و هنوز پرداخت‌نشده در برنامه ثبت شده است؛ این مبلغ جدا از سررسیدهای ۳۰ روز آینده نمایش داده می‌شود.'});
 return {snapshot:s,insights};
}
function answer(question){
 const q=String(question||'').trim().toLocaleLowerCase('fa'),s=snapshot();if(s.error)return s.error;
 if(!q)return 'سؤالت را بنویس؛ مثلاً «هزینه این ماه چقدر بوده؟»';
 if(/راهنما|چه سوال|چی می.?تونی|کمک/.test(q))return 'می‌توانی درباره درآمد، هزینه، برآیند ۳۰ روز اخیر، مانده حساب‌ها، بیشترین دسته هزینه، پیش‌بینی ۳۰ روز آینده، سررسیدها و اهداف پس‌انداز سؤال کنی.';
 if(/هدف|پس.?انداز|پس انداز/.test(q)){const g=s.goalSummary;if(!g.rows.length)return 'هنوز هدف پس‌اندازی با مبلغ معتبر ثبت نشده است.';return 'در مجموع '+fmt(g.rows.length)+' هدف پس‌انداز داری. '+fmt(g.completed)+' هدف تکمیل شده، '+fmt(g.saved)+' تومان ذخیره شده و '+fmt(g.remaining)+' تومان تا تکمیل همه اهداف باقی مانده است. پیشرفت کلی: '+fmt(g.percent)+'٪.';}
 if(/بیشترین|بزرگ.?ترین|اصلی.?ترین/.test(q)&&/هزینه|خرج|دسته/.test(q))return s.top?'بیشترین هزینه ثبت‌شده در ۳۰ روز اخیر مربوط به «'+s.top[0]+'» و برابر '+fmt(s.top[1])+' تومان است.':'در ۳۰ روز اخیر هزینه‌ای برای دسته‌بندی ثبت نشده است.';
 if(/سررسید|چک|یادآور|یادآوری/.test(q))return 'در ۳۰ روز آینده '+fmt(s.pendingChecks.length)+' چک پرداخت‌نشده/دریافت‌نشده و '+fmt(s.dueReminders.length)+' یادآوری ثبت‌شده داری. این پاسخ فقط بر اساس موارد ثبت‌شده در برنامه است.';
 if(/مانده|موجودی|نقدینگی|حساب/.test(q))return 'مجموع مانده حساب‌ها طبق دفتر فعلی '+fmt(s.cash)+' تومان است.'+(s.balances.length?'\n'+s.balances.map(x=>'• '+x.name+': '+fmt(x.balance)+' تومان').join('\n'):'');
 if(/پیش.?بین|ماه بعد|آینده|آتی/.test(q))return 'برآورد ۳۰ روز آینده: حدود '+fmt(s.projection)+' تومان مانده مجموع حساب‌ها. این عدد از مانده فعلی، الگوی درآمد و هزینه ۳۰ روز اخیر (بدون اقساط و چک‌ها) برابر '+fmt(s.trendIncome-s.trendExpense)+' تومان، و تعهدات ثبت‌شده تشکیل شده است. اقساط معوق پرداخت‌نشده: '+fmt(s.scheduled.overdueIncoming)+' تومان ورودی و '+fmt(s.scheduled.overdueOutgoing)+' تومان خروجی ('+fmt(s.scheduled.overdueInstallments)+' قسط). سررسید اقساط در ۳۰ روز آینده: '+fmt(s.scheduled.incoming-s.scheduled.overdueIncoming)+' تومان ورودی و '+fmt(s.scheduled.outgoing-s.scheduled.overdueOutgoing)+' تومان خروجی. چک‌های پرداخت‌نشده در ۳۰ روز آینده: '+fmt(s.scheduled.checks30)+' فقره. تراکنش‌های دوره‌ای ثبت‌نشده، رویدادهای ثبت‌نشده و تغییرات آینده در برآورد نیستند.';
 if(/برآیند|سود|زیان|خالص/.test(q))return 'برآیند درآمد و هزینه ثبت‌شده در ۳۰ روز اخیر '+(s.net<0?'منفی ':'مثبت ')+fmt(Math.abs(s.net))+' تومان است.';
 if(/درآمد|فروش|دریافت/.test(q)&&!/هزینه|خرج/.test(q))return 'درآمد ثبت‌شده در ۳۰ روز اخیر '+fmt(s.income)+' تومان است.';
 if(/هزینه|خرج|مصرف/.test(q))return 'هزینه ثبت‌شده در ۳۰ روز اخیر '+fmt(s.expense)+' تومان است.'+(s.top?' بیشترین دسته: '+s.top[0]+' ('+fmt(s.top[1])+' تومان).':'');
 return 'این سؤال را هنوز نمی‌توانم با اطمینان از داده‌های محلی پاسخ بدهم. فعلاً درباره درآمد، هزینه، برآیند، مانده حساب‌ها، بیشترین دسته هزینه، پیش‌بینی ساده، سررسیدها و اهداف پس‌انداز سؤال کن.';
}
function mount(){
 const home=$('homePanel');if(!home||$('financialIntelligenceSection'))return;
 const section=document.createElement('section');section.id='financialIntelligenceSection';section.className='section menu-page';
 section.innerHTML='<div class="heading"><h2>هوش مالی</h2><span class="hint">تحلیل خصوصی و آفلاین</span></div><div class="panel" id="financialIntelligence" aria-labelledby="fiTitle"><div class="fi-head"><div><h2 id="fiTitle">هوش مالی حساب‌یار</h2><p>تحلیل خصوصی و آفلاین بر پایه اطلاعات ثبت‌شده</p></div><span class="fi-badge">محلی · بدون ارسال داده</span></div><div id="fiInsights" class="fi-insights" aria-live="polite"></div><div class="fi-forecast" id="fiForecast"></div><div class="fi-goals" id="fiGoals" aria-live="polite"></div><div class="fi-ask"><label for="fiQuestion">از وضعیت مالی‌ات بپرس</label><div class="fi-ask-row"><input id="fiQuestion" type="text" maxlength="180" placeholder="مثلاً هزینه ۳۰ روز اخیر چقدر بوده؟"><button id="fiAskButton" type="button">بپرس</button></div><div class="fi-suggestions"><button type="button" data-fi-q="درآمد ۳۰ روز اخیر چقدر بوده؟">درآمد</button><button type="button" data-fi-q="بیشترین هزینه مربوط به کدام دسته است؟">بیشترین هزینه</button><button type="button" data-fi-q="ماه بعد چه پیش‌بینی داری؟">پیش‌بینی</button><button type="button" data-fi-q="مانده حساب‌ها چقدر است؟">مانده حساب‌ها</button></div><div id="fiAnswer" class="fi-answer" role="status">یک سؤال انتخاب کن یا خودت بنویس.</div></div><p class="fi-note">این نسخه، دستیار تحلیلی مبتنی بر قواعد است نه مدل زبانی. تحلیل‌ها تخمینی‌اند و هیچ تغییری در اطلاعات مالی ایجاد نمی‌کنند.</p>';
 home.parentNode.insertBefore(section,home.nextSibling);
 const style=document.createElement('style');style.id='fiStyles';style.textContent='#financialIntelligence{margin:14px 0;padding:16px;border:1px solid rgba(216,184,117,.25);background:linear-gradient(145deg,#142238,#0e1827);border-radius:20px}.fi-head{display:flex;justify-content:space-between;align-items:flex-start;gap:10px}.fi-head h2{font-size:16px;margin:0 0 5px}.fi-head p,.fi-note{font-size:11px;color:#91a4bc;line-height:1.9;margin:0}.fi-badge{font-size:9px;color:#e8cf96;border:1px solid #665637;border-radius:20px;padding:5px 8px;white-space:nowrap}.fi-insights{display:grid;gap:8px;margin:13px 0}.fi-insight{padding:11px 12px;border:1px solid #30445c;border-radius:13px;background:#101b2a}.fi-insight b{display:block;font-size:12px;margin-bottom:4px}.fi-insight span{font-size:11px;color:#aab8c9;line-height:1.8}.fi-insight.warn{border-color:#765536}.fi-insight.good{border-color:#28634f}.fi-forecast{padding:13px;border-radius:14px;background:#1a2a3d;margin:10px 0}.fi-forecast small{display:block;color:#9eafc3;font-size:11px}.fi-forecast strong{display:block;color:#f0d99f;font-size:19px;margin:5px 0}.fi-goals{margin:12px 0}.fi-goal{padding:10px 11px;margin-top:8px;border:1px solid #30445c;border-radius:12px;background:#101b2a}.fi-goal-head{display:flex;justify-content:space-between;gap:8px;font-size:11px}.fi-goal-head strong{color:#e8cf96}.fi-goal-track{height:7px;background:#29384b;border-radius:9px;overflow:hidden;margin-top:8px}.fi-goal-track span{display:block;height:100%;background:linear-gradient(90deg,#c59b51,#e9d39b);border-radius:9px}.fi-goal-meta{font-size:10px;color:#9eafc3;margin-top:5px}.fi-ask{margin-top:14px}.fi-ask>label{display:block;font-size:12px;margin-bottom:7px}.fi-ask-row{display:flex;gap:7px}.fi-ask-row input{min-width:0;flex:1}.fi-ask-row button,.fi-suggestions button{border:1px solid #806c45;background:#293448;color:#f0d99f;border-radius:10px;padding:9px 13px}.fi-suggestions{display:flex;gap:6px;flex-wrap:wrap;margin:9px 0}.fi-suggestions button{font-size:10px;padding:7px 9px}.fi-answer{white-space:pre-line;background:#0d1724;border:1px solid #2c3c50;border-radius:12px;padding:12px;font-size:12px;line-height:2;color:#dce5f0;min-height:44px}.fi-note{margin-top:10px}@media(max-width:390px){.fi-head{display:block}.fi-badge{display:inline-flex;margin-top:8px}.fi-ask-row{flex-direction:column}.fi-ask-row button{width:100%}}';document.head.appendChild(style);
 const run=()=>{try{const result=analyze(),s=result.snapshot,host=$('fiInsights');host.innerHTML=result.insights.map(x=>'<div class="fi-insight '+x.level+'"><b>'+esc(x.title)+'</b><span>'+esc(x.body)+'</span></div>').join('');if(s.error){$('fiForecast').innerHTML='<div class="fi-note">'+esc(s.error)+'</div>';$('fiGoals').innerHTML='<div class="fi-note">به‌دلیل خطای محاسبات مالی، پیشرفت اهداف فعلاً قابل تأیید نیست.</div>';return}$('fiForecast').innerHTML='<small>برآورد مانده ۳۰ روز آینده با فرض تکرار الگوی ۳۰ روز اخیر</small><strong>'+fmt(s.projection)+' تومان</strong><small>مانده فعلی '+fmt(s.cash)+' · میانگین درآمد روزانه '+fmt(s.dailyIncome)+' · میانگین هزینه روزانه '+fmt(s.dailyExpense)+'</small>';const g=s.goalSummary;$('fiGoals').innerHTML=g.rows.length?'<div class="fi-head"><div><h2>پیشرفت اهداف پس‌انداز</h2><p>'+fmt(g.completed)+' هدف تکمیل‌شده از '+fmt(g.rows.length)+' هدف</p></div><span class="fi-badge">'+fmt(g.percent)+'٪ پیشرفت کلی</span></div>'+g.rows.map(x=>'<div class="fi-goal"><div class="fi-goal-head"><strong>'+esc(x.title)+'</strong><span>'+fmt(x.percent)+'٪</span></div><div class="fi-goal-track" role="progressbar" aria-label="پیشرفت '+esc(x.title)+'" aria-valuemin="0" aria-valuemax="100" aria-valuenow="'+x.percent+'"><span style="width:'+x.percent+'%"></span></div><div class="fi-goal-meta">'+fmt(x.saved)+' از '+fmt(x.target)+' تومان · '+(x.complete?'هدف تکمیل شده':fmt(x.remaining)+' تومان باقی مانده')+'</div></div>').join(''):'<div class="fi-note">هنوز هدف پس‌اندازی ثبت نشده است.</div>';}catch(e){console.warn('Financial intelligence analysis failed',e);$('fiInsights').textContent='تحلیل در حال حاضر در دسترس نیست؛ اطلاعات مالی دست‌نخورده باقی مانده‌اند.'}};
 const ask=()=>{$('fiAnswer').textContent=answer($('fiQuestion').value)};
 $('fiAskButton').addEventListener('click',ask);$('fiQuestion').addEventListener('keydown',e=>{if(e.key==='Enter')ask()});section.querySelectorAll('[data-fi-q]').forEach(b=>b.addEventListener('click',()=>{$('fiQuestion').value=b.dataset.fiQ;ask()}));
 run();window.HesabyarIntelligence={snapshot,analyze,answer,refresh:run};window.dispatchEvent(new Event('hesabyar:financial-intelligence-mounted'));
 let refreshTimer=0;window.addEventListener('hesabyar:data-changed',()=>{clearTimeout(refreshTimer);refreshTimer=setTimeout(run,160)});
 window.addEventListener('hesabyar:app-rendered',run);
 window.addEventListener('hesabyar:goals-updated',run);
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)run()});
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',mount,{once:true});else mount();
})();