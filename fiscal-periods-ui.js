/* Hesabyar fiscal-period management UI */
(function(root){
'use strict';
const $=id=>document.getElementById(id);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fa=n=>new Intl.NumberFormat('fa-IR').format(Number(n)||0);
const money=n=>fa(n)+' تومان';
const statusLabel=s=>s==='closed'?'بسته':'باز';
function showMessage(message,error=false){
 const el=$('fiscalMessage');if(!el)return;
 el.textContent=message;el.style.color=error?'#ff8790':'#65dcb0';
}
function navigate(){
 const id='fiscalPeriodsSection';
 $('dashboard')?.classList.add('dashboard-hidden');
 $('homePanel')?.classList.add('dashboard-hidden');
 document.querySelectorAll('.section').forEach(x=>x.classList.toggle('page-hidden',x.id!==id));
 document.querySelectorAll('.menu-page').forEach(x=>x.classList.toggle('menu-page-open',x.id===id));
 document.querySelectorAll('.nav-link').forEach(x=>{
  const active=x.dataset.target===id;x.classList.toggle('active',active);
  if(active)x.setAttribute('aria-current','page');else x.removeAttribute('aria-current');
 });
 $('homeBack')?.classList.add('visible');
 document.querySelectorAll('.mobile-nav-item[data-mobile-target]').forEach(x=>x.classList.remove('active'));
 window.scrollTo({top:0,behavior:'auto'});
}
function render(){
 const fiscal=root.HesabyarFiscalPeriods,host=$('fiscalPeriodList');
 if(!fiscal||!host)return;
 const rows=fiscal.getAll().sort((a,b)=>b.startDate.localeCompare(a.startDate));
 host.innerHTML=rows.length?rows.map(p=>'<article class="tx"><div style="min-width:0"><b>سال مالی '+esc(p.yearCode)+'</b><div class="tx-meta">'+esc(p.startDate)+' تا '+esc(p.endDate)+' · '+statusLabel(p.status)+'</div><div class="tx-meta">'+(p.status==='closed'?'بسته‌شده در '+esc((p.closedAt||'').slice(0,10)):'آماده ثبت عملیات')+'</div></div><div class="tx-right"><span class="account-chip">'+statusLabel(p.status)+'</span>'+(p.status==='closed'?'<button class="smallbtn danger" type="button" data-fiscal-reopen="'+esc(p.yearCode)+'">بازگشایی کنترل‌شده</button>':'<button class="smallbtn" type="button" data-fiscal-preview="'+esc(p.yearCode)+'">پیش‌نمایش اختتامیه</button>')+'</div></article>').join(''):'<div class="empty">هنوز دوره مالی تعریف نشده است.</div>';
 host.querySelectorAll('[data-fiscal-preview]').forEach(btn=>btn.onclick=()=>preview(btn.dataset.fiscalPreview));
 host.querySelectorAll('[data-fiscal-reopen]').forEach(btn=>btn.onclick=()=>reopen(btn.dataset.fiscalReopen));
 const open=rows.filter(x=>x.status==='open').length,closed=rows.filter(x=>x.status==='closed').length;
 $('fiscalStats').innerHTML=[['کل دوره‌ها',rows.length],['دوره‌های باز',open],['دوره‌های بسته',closed]].map(x=>'<div class="metric"><small>'+x[0]+'</small><strong>'+fa(x[1])+'</strong></div>').join('');
}
function preview(yearCode){
 try{
  const p=root.HesabyarFiscalPeriods.get(yearCode),engine=root.HesabyarYearEnd;
  if(!p||p.status!=='open')throw Error('دوره باز برای پیش‌نمایش پیدا نشد.');
  if(!engine)throw Error('موتور اختتامیه بارگذاری نشده است.');
  const result=engine.preview(p.yearCode,p.startDate,p.endDate);
  $('fiscalPreview').innerHTML='<h3>پیش‌نمایش اختتامیه سال '+esc(yearCode)+'</h3><div class="metric-grid"><div class="metric"><small>درآمد</small><strong>'+money(result.revenue)+'</strong></div><div class="metric"><small>هزینه</small><strong>'+money(result.expense)+'</strong></div><div class="metric"><small>سود / زیان</small><strong>'+money(result.profit)+'</strong></div></div><p class="tx-meta">تعداد اسناد بررسی‌شده: '+fa(result.sourceEntryIds.length)+' · جمع بدهکار: '+money(result.debitTotal)+' · جمع بستانکار: '+money(result.creditTotal)+'</p><button class="primary" id="fiscalCloseNow" type="button">ثبت اختتامیه و بستن دوره</button>';
  $('fiscalCloseNow').onclick=async()=>{
   if(!confirm('پس از بستن دوره، ثبت و ویرایش اسناد در این بازه مسدود می‌شود. ادامه می‌دهی؟'))return;
   try{await engine.close(p.yearCode,p.startDate,p.endDate);showMessage('سند اختتامیه ثبت شد و دوره مالی بسته شد.');$('fiscalPreview').innerHTML='';render()}
   catch(e){showMessage(e.message||'بستن دوره ناموفق بود.',true)}
  };
 }catch(e){showMessage(e.message||'پیش‌نمایش اختتامیه ناموفق بود.',true)}
}
async function reopen(yearCode){
 if(!confirm('بازگشایی، سند اختتامیه سیستمی این سال را حذف می‌کند. قبل از ادامه از اطلاعات پشتیبان بگیر. مطمئنی؟'))return;
 try{await root.HesabyarYearEnd.reopen(yearCode);showMessage('دوره مالی بازگشایی شد.');$('fiscalPreview').innerHTML='';render()}
 catch(e){showMessage(e.message||'بازگشایی دوره ناموفق بود.',true)}
}
function install(){
 if($('fiscalPeriodsSection'))return;
 const accounting=$('accountingSection');if(!accounting)return;
 const nav=document.querySelector('.nav-link[data-target="accountingSection"]');
 if(nav){const b=document.createElement('button');b.type='button';b.className='nav-link';b.dataset.target='fiscalPeriodsSection';b.innerHTML='<span class="nav-icon">◷</span>دوره‌های مالی';b.addEventListener('click',navigate);nav.insertAdjacentElement('afterend',b)}
 const section=document.createElement('section');section.id='fiscalPeriodsSection';section.className='section menu-page';
 section.innerHTML='<div class="heading"><h2>مدیریت دوره‌های مالی</h2><span class="hint">تعریف، کنترل و اختتامیه سال مالی</span></div><div class="metric-grid" id="fiscalStats"></div><div class="panel" style="margin-top:12px"><div class="heading"><h2>تعریف دوره مالی</h2><span class="hint">تاریخ‌ها به قالب میلادی ISO ذخیره می‌شوند</span></div><form id="fiscalCreateForm"><div class="field"><label for="fiscalYearCode">سال شمسی</label><input id="fiscalYearCode" inputmode="numeric" pattern="[0-9۰-۹]{4}" maxlength="4" placeholder="۱۴۰۶" required></div><div class="field"><label for="fiscalStart">تاریخ شروع</label><input id="fiscalStart" type="date" required></div><div class="field"><label for="fiscalEnd">تاریخ پایان</label><input id="fiscalEnd" type="date" required></div><div class="field full"><button class="primary" type="submit">تعریف دوره مالی</button></div></form><p class="foot">بازه‌ها نباید هم‌پوشانی داشته باشند. تاریخ‌های ISO مبنای کنترل اسناد هستند؛ سال شمسی صرفاً شناسه نمایشی دوره است.</p><div id="fiscalMessage" role="status" aria-live="polite"></div></div><div class="heading" style="margin-top:20px"><h2>دوره‌های تعریف‌شده</h2></div><div class="panel" id="fiscalPeriodList"></div><div class="panel" id="fiscalPreview" style="margin-top:12px"></div>';
 const cal=$('financialCalendarSection')||accounting;cal.insertAdjacentElement('afterend',section);
 $('fiscalCreateForm').addEventListener('submit',async e=>{
  e.preventDefault();
  try{
   const digits=s=>String(s).replace(/[۰-۹]/g,d=>'۰۱۲۳۴۵۶۷۸۹'.indexOf(d));
   const year=digits($('fiscalYearCode').value.trim()),start=$('fiscalStart').value,end=$('fiscalEnd').value;
   await root.HesabyarFiscalPeriods.create(year,start,end);
   e.target.reset();showMessage('دوره مالی با موفقیت تعریف شد.');render();
  }catch(error){showMessage(error.message||'تعریف دوره مالی ناموفق بود.',true)}
 });
 render();
 root.addEventListener('hesabyar:data-changed',render);
 document.addEventListener('click',e=>{if(e.target.closest('[data-target="fiscalPeriodsSection"]'))render()});
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',install,{once:true});else install();
})(typeof window!=='undefined'?window:globalThis);
