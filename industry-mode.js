/* Hesabyar industry-mode selector and focused restaurant workspace. */
(function(root){
 'use strict';
 const profile=root.HesabyarIndustryProfile;
 if(!profile||!root.document)return;
 const doc=root.document;
 const STYLE_ID='hesabyar-industry-mode-style';
 const DIALOG_ID='hesabyar-industry-profile-dialog';
 const SWITCH_ID='hesabyar-industry-profile-switch';
 let dialog=null;
 function apply(options={}){
  const current=profile.get();
  const restaurant=current?.profile==='restaurant';
  doc.documentElement.dataset.hesabyarIndustry=restaurant?'restaurant':'general';
  doc.body.classList.toggle('hesabyar-restaurant-workspace',restaurant);
  if(restaurant){
   const nav=doc.querySelector('.nav-link[data-target="restaurantSection"]');
   if(nav){nav.setAttribute('aria-label','پنل اختصاصی کافه و رستوران');nav.hidden=false}
   if(typeof root.showPage==='function'&&doc.getElementById('restaurantSection'))root.showPage('restaurantSection');
  }else if(options.navigateGeneral===true&&typeof root.showPage==='function')root.showPage('dashboard');
  updateSwitchLabel();
 }
 function updateSwitchLabel(){
  const button=doc.getElementById(SWITCH_ID);
  if(button)button.textContent=profile.isRestaurant()?'تغییر نوع پنل':'انتخاب نوع پنل';
 }
 function ensureStyle(){
  if(doc.getElementById(STYLE_ID))return;
  const style=doc.createElement('style');style.id=STYLE_ID;
  style.textContent=`   html[data-hesabyar-industry="general"] .nav-link[data-target="restaurantSection"],html[data-hesabyar-industry="general"] #restaurantSection{display:none!important}
   .restaurant-workspace-nav{display:flex;flex-wrap:wrap;gap:7px;margin:12px 0 16px;padding:12px;border:1px solid var(--line,#dce4ef);border-radius:16px;background:var(--panel,#fff)}
   .restaurant-workspace-group{flex:0 0 100%;padding:5px 3px 0;color:var(--muted,#718096);font-size:11px;font-weight:800}
   .restaurant-workspace-link{min-height:40px;padding:9px 13px;border:1px solid var(--line,#dce4ef);border-radius:11px;background:var(--panel2,#f5f7fb);color:var(--text,#17243a);font-size:12px;font-weight:700}
   .restaurant-workspace-link.active{border-color:var(--gold,#1769d2);background:rgba(23,105,210,.09)}
   #restaurantSection>.panel{scroll-margin-top:100px}
   @media(max-width:520px){.restaurant-workspace-nav{gap:6px;padding:10px}.restaurant-workspace-link{flex:1 1 calc(50% - 6px);min-width:0;font-size:11px}}

   html[data-hesabyar-industry="restaurant"] .nav-link:not([data-target="restaurantSection"]):not(#${SWITCH_ID}){display:none!important}
   html[data-hesabyar-industry="restaurant"] .section:not(#restaurantSection){display:none!important}
   html[data-hesabyar-industry="restaurant"] #dashboard,
   html[data-hesabyar-industry="restaurant"] #homePanel,
   html[data-hesabyar-industry="restaurant"] #mobileNav{display:none!important}
   html[data-hesabyar-industry="restaurant"] #restaurantSection{display:block!important}
   html[data-hesabyar-industry="general"] .nav-link[data-target="restaurantSection"],
   html[data-hesabyar-industry="general"] #restaurantSection{display:none!important}
   #${DIALOG_ID}[hidden]{display:none!important}
   #${DIALOG_ID}{position:fixed;inset:0;z-index:100000;display:grid;place-items:center;padding:18px;background:rgba(13,25,42,.62);backdrop-filter:blur(7px)}
   #${DIALOG_ID} .industry-card{width:min(100%,560px);max-height:min(90vh,760px);overflow:auto;background:var(--panel,#fff);color:var(--text,#17243a);border:1px solid var(--line,#dce4ef);border-radius:22px;padding:24px;box-shadow:0 24px 80px rgba(0,0,0,.28)}
   #${DIALOG_ID} h2{margin:0 0 8px;font-size:22px}
   #${DIALOG_ID} p{line-height:1.9;color:var(--muted,#718096);margin:0 0 18px}
   #${DIALOG_ID} .industry-options{display:grid;grid-template-columns:1fr 1fr;gap:12px}
   #${DIALOG_ID} .industry-option{display:flex;flex-direction:column;align-items:flex-start;gap:8px;text-align:right;min-height:145px;padding:17px;border:1px solid var(--line,#dce4ef);border-radius:16px;background:var(--panel2,#f5f7fb);color:inherit;cursor:pointer}
   #${DIALOG_ID} .industry-option strong{font-size:16px}
   #${DIALOG_ID} .industry-option span{font-size:12px;line-height:1.8;color:var(--muted,#718096)}
   #${DIALOG_ID} .industry-option:focus-visible{outline:3px solid var(--gold,#1769d2);outline-offset:3px}
   #${DIALOG_ID} .industry-option[data-profile="restaurant"]{border-color:rgba(23,105,210,.42);background:linear-gradient(145deg,rgba(23,105,210,.09),var(--panel2,#f5f7fb))}
   #${DIALOG_ID} .industry-note{font-size:12px;margin-top:15px;color:var(--muted,#718096)}
   @media(max-width:520px){#${DIALOG_ID} .industry-options{grid-template-columns:1fr}#${DIALOG_ID} .industry-option{min-height:112px}}
  `;
  doc.head.appendChild(style);
 }
 function buildDialog(){
  if(doc.getElementById(DIALOG_ID))return doc.getElementById(DIALOG_ID);
  const wrap=doc.createElement('div');wrap.id=DIALOG_ID;wrap.hidden=true;wrap.setAttribute('role','dialog');wrap.setAttribute('aria-modal','true');wrap.setAttribute('aria-labelledby','hesabyar-industry-title');
  wrap.innerHTML='<div class="industry-card" dir="rtl"><h2 id="hesabyar-industry-title">نوع پنل حساب‌یار را انتخاب کن</h2><p>محیط کاری متناسب با کسب‌وکارت فعال می‌شود. اطلاعات مالی و دفتر حسابداری مشترک باقی می‌مانند و با تغییر پنل حذف نمی‌شوند.</p><div class="industry-options"><button type="button" class="industry-option" data-profile="restaurant"><strong>☕ کافه و رستوران</strong><span>پنل تخصصی سفارش، میز و سالن، آشپزخانه، منو، رسپی، موجودی، صندوق و چاپ فیش.</span></button><button type="button" class="industry-option" data-profile="general"><strong>▦ حسابداری عمومی</strong><span>محیط عمومی حساب‌یار برای مدیریت مالی و عملیات کسب‌وکار.</span></button></div><div class="industry-note">هر زمان خواستی از منوی برنامه می‌توانی نوع پنل را تغییر بدهی؛ داده‌های قبلی حفظ می‌شوند.</div></div>';
  let switching=false;
  wrap.addEventListener('click',async event=>{
   const button=event.target.closest('[data-profile]');
   if(!button||switching)return;
   switching=true;
   try{
    // The panel choice is saved in the shared encrypted vault. If another tab saved newer data,
    // adopt it first so the choice is written on the latest version instead of conflicting with it
    // (a tab with unsaved changes refuses the refresh and the panel stays as it was).
    if(profile.get()?.profile!==button.dataset.profile&&root.HesabyarVault?.enabled)await refreshBeforeSwitch();
    profile.set(button.dataset.profile);
    // Persist the choice before switching screens, so the newly shown panel starts from a saved, current vault.
    if(root.HesabyarVault?.enabled)await root.HesabyarVault.flush();
    wrap.hidden=true;apply({navigateGeneral:true});
   }catch(error){root.alert?.('تغییر نوع پنل انجام نشد: '+(error.message||'ذخیره نوع پنل ناموفق بود.'))}
   finally{switching=false}
  });
  doc.body.appendChild(wrap);return wrap;
 }
 async function refreshBeforeSwitch(){
  const business=root.HesabyarBusiness;
  if(typeof business?.refreshFromVault==='function')return business.refreshFromVault();
  if(typeof root.HesabyarVault?.refreshLatest==='function')return root.HesabyarVault.refreshLatest();
 }
 function openDialog(){
  dialog=dialog||buildDialog();
  dialog.hidden=false;
  const first=dialog.querySelector('[data-profile="restaurant"]');
  first?.focus({preventScroll:true});
 }
 function installSwitch(){
  if(doc.getElementById(SWITCH_ID))return;
  const drawer=doc.getElementById('appDrawer');
  if(!drawer)return;
  const button=doc.createElement('button');button.type='button';button.id=SWITCH_ID;button.className='nav-link';button.innerHTML='<span class="nav-icon" aria-hidden="true">▦</span><span>انتخاب نوع پنل</span>';
  button.addEventListener('click',openDialog);
  drawer.appendChild(button);
  updateSwitchLabel();
 }

 function installRestaurantNavigation(){
  const section=doc.getElementById('restaurantSection');if(!section)return;
  // The dedicated workspace builder owns navigation once its real page shell exists.
  // Do not create a second, empty anchor menu after panels have moved into workspace pages.
  if(section.querySelector('#restWorkspaceNav')){doc.getElementById('restaurantWorkspaceNav')?.remove();return;}
  let nav=doc.getElementById('restaurantWorkspaceNav');
  if(!nav){nav=doc.createElement('nav');nav.id='restaurantWorkspaceNav';nav.className='restaurant-workspace-nav';nav.setAttribute('aria-label','دسترسی سریع بخش‌های کافه و رستوران');const h=section.querySelector(':scope > .heading');if(h)h.insertAdjacentElement('afterend',nav);else section.prepend(nav);}
  const panels=[...section.querySelectorAll(':scope > .panel')];
  const items=panels.map((panel,i)=>{const h=panel.querySelector(':scope > .heading h3,:scope > h3,:scope > h2');const label=(h?.textContent||'').trim().replace(/\s+/g,' ')||('بخش عملیاتی '+(i+1));if(!panel.id)panel.id='restaurantWorkspacePanel'+(i+1);return {id:panel.id,label};});
  const signature=items.map(x=>x.id+':'+x.label).join('|');if(nav.dataset.signature===signature)return;nav.dataset.signature=signature;nav.replaceChildren();
  const groups=[['مدیریت و راه‌اندازی',/راه‌اندازی|انبار رستوران|منو و دستور|بهای تمام‌شده|رسپی|تولید/i],['سالن و سفارش',/میز|رزرو|سفارش|پیشخدمت/i],['آشپزخانه و تحویل',/آشپزخانه|آماده‌سازی|تحویل|ارسال|پیک|KOT|KDS/i],['صندوق و گزارش',/پرداخت|فاکتور|صندوق|گزارش|انعام|برگشت|ضایعات|چاپ/i]];
  const used=new Set();
  for(const [name,re] of groups){const rows=items.filter(x=>re.test(x.label)&&!used.has(x.id));if(!rows.length)continue;const label=doc.createElement('div');label.className='restaurant-workspace-group';label.textContent=name;nav.append(label);for(const item of rows){used.add(item.id);const b=doc.createElement('button');b.type='button';b.className='restaurant-workspace-link';b.textContent=item.label;b.dataset.panel=item.id;b.addEventListener('click',()=>{doc.getElementById(item.id)?.scrollIntoView({behavior:'smooth',block:'start'});nav.querySelectorAll('button').forEach(x=>x.classList.toggle('active',x===b));});nav.append(b);}}
  const rest=items.filter(x=>!used.has(x.id));if(rest.length){const label=doc.createElement('div');label.className='restaurant-workspace-group';label.textContent='سایر عملیات';nav.append(label);for(const item of rest){const b=doc.createElement('button');b.type='button';b.className='restaurant-workspace-link';b.textContent=item.label;b.addEventListener('click',()=>doc.getElementById(item.id)?.scrollIntoView({behavior:'smooth',block:'start'}));nav.append(b);}}
 }
 function init(){
  ensureStyle();dialog=buildDialog();installSwitch();installRestaurantNavigation();const observer=new MutationObserver(()=>{installSwitch();installRestaurantNavigation()});observer.observe(doc.body,{childList:true,subtree:true});
  const current=profile.get();
  if(!current){openDialog();return}
  apply();
 }
 if(doc.readyState==='loading')doc.addEventListener('DOMContentLoaded',init,{once:true});else init();
 root.HesabyarIndustryMode=Object.freeze({apply,openDialog,profile});
})(typeof window!=='undefined'?window:globalThis);
