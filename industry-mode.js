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
 function hasCloudWorkspace(){
  try{return !!root.sessionStorage?.getItem('hesabyar_account_user_v1')&&!!root.sessionStorage?.getItem('hesabyar_active_workspace_v1')}catch{return false}
 }
 function openWorkspaceIndustrySettings(){root.location.href='./account.html#workspaceList'}
 function apply(options={}){
  const current=profile.get();
  const restaurant=current?.profile==='restaurant';
  const guild=current&&!restaurant&&current.profile!=='general'?current.profile:'';
  doc.documentElement.dataset.hesabyarIndustry=restaurant?'restaurant':(guild||'general');
  doc.body.classList.toggle('hesabyar-restaurant-workspace',restaurant);
  if(restaurant){
   const nav=doc.querySelector('.nav-link[data-target="restaurantSection"]');
   if(nav)nav.setAttribute('aria-label','پنل اختصاصی کافه و رستوران');
   if(typeof root.showPage==='function'&&doc.getElementById('restaurantSection'))root.showPage('restaurantSection');
  }else if(options.navigateGeneral===true&&typeof root.showPage==='function')root.showPage(guild&&doc.getElementById('businessSection')?'businessSection':'dashboard');
  updateSwitchLabel();
  installRestaurantDrawerNavigation();
  /* Profile changes do not emit a storage event in this tab; refresh the guild tabs explicitly. */
  root.HesabyarGuildWorkspaces?.refresh?.();
  root.HesabyarManufacturingWorkspace?.refresh?.();
 }
 function updateSwitchLabel(){
  const button=doc.getElementById(SWITCH_ID);
  if(button)button.textContent=profile.isRestaurant()?'تغییر نوع پنل':'انتخاب نوع پنل';
 }
 function ensureStyle(){
  if(doc.getElementById(STYLE_ID))return;
  const style=doc.createElement('style');style.id=STYLE_ID;
  style.textContent=`
   html[data-hesabyar-industry="restaurant"] .nav-link:not([data-target="restaurantSection"]):not(#${SWITCH_ID}):not(.restaurant-drawer-link){display:none!important}
   html[data-hesabyar-industry="restaurant"] .restaurant-drawer-group{display:block!important}
   html[data-hesabyar-industry="restaurant"] #appDrawer > .drawer-group-label{display:none!important}
   html[data-hesabyar-industry="restaurant"] #hesabyar-restaurant-drawer-group .drawer-group-label{display:block!important}
   html[data-hesabyar-industry="restaurant"] #appDrawer > .drawer-group-label{display:none!important}
   html[data-hesabyar-industry="restaurant"] #hesabyar-restaurant-drawer-group .drawer-group-label{display:block!important}
   html[data-hesabyar-industry="restaurant"] .restaurant-drawer-link{display:flex!important}
   html:not([data-hesabyar-industry="restaurant"]) .restaurant-drawer-group,html:not([data-hesabyar-industry="restaurant"]) .restaurant-drawer-link{display:none!important}
   .restaurant-drawer-link .rest-nav-icon{width:22px;height:22px;display:grid;place-items:center;flex:none}
   html[data-hesabyar-industry="restaurant"] .section:not(#restaurantSection){display:none!important}
   html[data-hesabyar-industry="restaurant"] #dashboard,
   html[data-hesabyar-industry="restaurant"] #homePanel,
   html[data-hesabyar-industry="restaurant"] #mobileNav{display:none!important}
   html[data-hesabyar-industry="restaurant"] #restaurantSection{display:block!important}
   html:not([data-hesabyar-industry="restaurant"]) .nav-link[data-target="restaurantSection"],
   html:not([data-hesabyar-industry="restaurant"]) #restaurantSection{display:none!important}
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
  wrap.innerHTML='<div class="industry-card" dir="rtl"><h2 id="hesabyar-industry-title">نوع پنل حساب‌یار را انتخاب کن</h2><p>محیط کاری متناسب با کسب‌وکارت فعال می‌شود. اطلاعات مالی و دفتر حسابداری مشترک باقی می‌مانند و با تغییر پنل حذف نمی‌شوند.</p><div class="industry-options"><button type="button" class="industry-option" data-profile="restaurant"><strong>☕ کافه و رستوران</strong><span>پنل تخصصی سفارش، میز و سالن، آشپزخانه، منو، رسپی، موجودی، صندوق و چاپ فیش.</span></button><button type="button" class="industry-option" data-profile="retail"><strong>🛍 فروشگاه و خرده‌فروشی</strong><span>صندوق و فاکتور، کالا و انبار، مشتریان، پخش و گزارش فروش.</span></button><button type="button" class="industry-option" data-profile="manufacturing"><strong>🏭 تولید و صنعت</strong><span>فرمول ساخت، سفارش تولید، مواد و انبار، مراکز هزینه و گزارش.</span></button><button type="button" class="industry-option" data-profile="services"><strong>💼 شرکت و خدمات</strong><span>مشتریان و فروش، سفارش کار و پروژه، صورتحساب و تیم.</span></button><button type="button" class="industry-option" data-profile="clinic"><strong>🩺 کلینیک و درمانگاه</strong><span>نوبت‌دهی، پذیرش، صورتحساب و تسویه و گزارش عملکرد.</span></button><button type="button" class="industry-option" data-profile="education"><strong>🎓 آموزش</strong><span>دوره و شهریه، اقساط، دانش‌پذیران و گزارش.</span></button><button type="button" class="industry-option" data-profile="apparel"><strong>👕 پوشاک</strong><span>تنوع کالا (سایز و رنگ)، فروش، انبار و گزارش.</span></button><button type="button" class="industry-option" data-profile="watch"><strong>⌚ ساعت و جواهر</strong><span>ردیابی سریال، فروش، انبار و گزارش.</span></button><button type="button" class="industry-option" data-profile="mobile"><strong>📱 موبایل و لوازم دیجیتال</strong><span>سریال/IMEI، فروش، اقساط و گزارش.</span></button><button type="button" class="industry-option" data-profile="supermarket"><strong>🛒 سوپرمارکت و خواربار</strong><span>صندوق سریع، انبار، تأمین‌کنندگان و گزارش.</span></button><button type="button" class="industry-option" data-profile="autoparts"><strong>🔧 لوازم یدکی و خودرو</strong><span>قطعات، سریال، فروش و گزارش.</span></button><button type="button" class="industry-option" data-profile="general"><strong>▦ حسابداری عمومی</strong><span>محیط عمومی حساب‌یار برای مدیریت مالی و عملیات کسب‌وکار.</span></button></div><div class="industry-note">هر زمان خواستی از منوی برنامه می‌توانی نوع پنل را تغییر بدهی؛ داده‌های قبلی حفظ می‌شوند.</div></div>';
  let switching=false;
  wrap.addEventListener('click',async event=>{
   const button=event.target.closest('[data-profile]');
   if(!button||switching)return;
   if(hasCloudWorkspace()){openWorkspaceIndustrySettings();return}
   switching=true;
   try{
    if(profile.get()?.profile!==button.dataset.profile&&root.HesabyarVault?.enabled)await refreshBeforeSwitch();
    profile.set(button.dataset.profile);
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
  button.addEventListener('click',()=>{if(hasCloudWorkspace())openWorkspaceIndustrySettings();else openDialog()});
  drawer.appendChild(button);
  updateSwitchLabel();
 }
 function installRestaurantDrawerNavigation(){
  const drawer=doc.getElementById("appDrawer"),source=doc.getElementById("restWorkspaceNav");
  if(!drawer||!source)return;
  const items=[...source.querySelectorAll("button[data-workspace-target]")];
  if(!items.length)return;
  const signature=items.map(b=>b.dataset.workspaceTarget+":"+b.textContent.trim()).join("|");
  let group=doc.getElementById("hesabyar-restaurant-drawer-group");
  if(group?.dataset.signature===signature)return;
  if(!group){group=doc.createElement("div");group.id="hesabyar-restaurant-drawer-group";group.className="restaurant-drawer-group";const foot=drawer.querySelector(".drawer-foot");if(foot)drawer.insertBefore(group,foot);else drawer.appendChild(group);}
  group.dataset.signature=signature;group.replaceChildren();
  const heading=doc.createElement("div");heading.className="drawer-group-label";heading.textContent="بخش‌های کافه و رستوران";group.append(heading);
  for(const item of items){
   const target=item.dataset.workspaceTarget,button=doc.createElement("button");button.type="button";button.className="nav-link restaurant-drawer-link";button.dataset.workspaceTarget=target;
   const icon=item.querySelector(".rest-nav-icon")?.cloneNode(true);if(icon)button.append(icon);
   const label=doc.createElement("span");label.textContent=item.textContent.trim();button.append(label);
   button.addEventListener("click",()=>{const actual=source.querySelector(`button[data-workspace-target="${target}"]`);actual?.click();doc.getElementById("drawerClose")?.click();});
   group.append(button);
  }
 }
 function init(){
  ensureStyle();dialog=buildDialog();installSwitch();installRestaurantDrawerNavigation();
  const observer=new MutationObserver(()=>{installSwitch();installRestaurantDrawerNavigation()});
  observer.observe(doc.body,{childList:true,subtree:true});
  const workspaceIndustry=(()=>{try{return root.sessionStorage?.getItem('hesabyar_active_workspace_industry_v1')||''}catch{return ''}})();
  const workspaceProfile=workspaceIndustry?(profile.profiles.includes(workspaceIndustry)?workspaceIndustry:'general'):'';
  if(workspaceProfile&&profile.get()?.profile!==workspaceProfile){
   try{profile.set(workspaceProfile)}catch(error){console.warn('Workspace industry could not be applied to the local vault profile.',error)}
  }
  const current=profile.get();
  if(!current){openDialog();return}
  apply();
 }
 if(doc.readyState==='loading')doc.addEventListener('DOMContentLoaded',init,{once:true});else init();
 root.HesabyarIndustryMode=Object.freeze({apply,openDialog,profile});
})(typeof window!=='undefined'?window:globalThis);
