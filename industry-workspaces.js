/* Hesabyar guild workspaces: focused, industry-specific page tabs over the shared business section.
 * The accounting core stays shared; this module only decides which existing panels each industry sees on which tab.
 * Pure classification (no DOM) is exported for tests; the DOM installer runs only in a browser. */
(function(root){
 'use strict';
 const COMMON_PARTIES=/تعریف طرف حساب|مانده اشخاص|اقساط فاکتورها/;
 const TREASURY=/خزانه، بانک و چک/;
 const PAYROLL=/کارکنان و حقوق و دستمزد/;
 const ATTENDANCE=/حضور و غیاب و مرخصی/;
 const REPORTS=/گزارش‌های مالی بازرگانی|نمای کلی عملیات|گزارش عملکرد مراکز هزینه|گزارش‌ساز/;
 const INVOICE=/ثبت فاکتور و سند خودکار/;
 const STOCK=/تعریف کالا و خدمات|انبارها|انتقال بین انبارها|شمارش و اصلاح موجودی|کاردکس و موجودی انبار|عملیات بازرگانی و انبارداری/;
 const SERIAL=/ردیابی سریال/;
 const HOME={id:'home',label:'خانه',match:/^\u0000$/};
 const WORKSPACES=Object.freeze({
  retail:{label:'فروشگاه و خرده‌فروشی',pages:[
   HOME,
   {id:'sale',label:'فروش و صندوق',match:/فروش سریع|ثبت فاکتور|شیفت صندوق/},
   {id:'stock',label:'کالا و انبار',match:STOCK},
   {id:'serial',label:'سریال و سابقه کالا',match:SERIAL},
   {id:'parties',label:'مشتریان و تأمین‌کنندگان',match:COMMON_PARTIES},
   {id:'crm',label:'CRM و مشتریان',match:/CRM/},
    {id:'distribution',label:'پخش و ویزیتورها',match:/پخش · مسیر/},
   {id:'treasury',label:'خزانه و بانک',match:TREASURY},
   {id:'payroll',label:'کارکنان و حقوق',match:PAYROLL},
   {id:'attendance',label:'حضور و غیاب و مرخصی',match:ATTENDANCE},
   {id:'reports',label:'گزارش‌ها',match:REPORTS}]},
  manufacturing:{label:'تولید و صنعت',pages:[
   HOME,
   {id:'production',label:'تولید و فرمول ساخت',match:/فرمول ساخت و تولید|تولید پیشرفته/},
   {id:'stock',label:'مواد و انبار',match:STOCK},
   {id:'invoice',label:'خرید و فروش',match:INVOICE},
   {id:'parties',label:'طرف‌حساب‌ها',match:COMMON_PARTIES},
   {id:'costs',label:'مراکز هزینه',match:/مراکز هزینه|مدیریت شعب/},
   {id:'treasury',label:'خزانه و بانک',match:TREASURY},
   {id:'payroll',label:'کارکنان و حقوق',match:PAYROLL},
   {id:'attendance',label:'حضور و غیاب و مرخصی',match:ATTENDANCE},
   {id:'reports',label:'گزارش‌ها',match:REPORTS}]},
  services:{label:'شرکت و خدمات',pages:[
   HOME,
   {id:'crm',label:'مشتریان و فروش',match:/CRM/},
   {id:'work',label:'سفارش کار و پروژه',match:/خدماتی · سفارش کار|مراکز هزینه و پروژه‌ها/},
   {id:'contracts',label:'قرارداد و صورت‌وضعیت',match:/پیمانکاری · صورت‌وضعیت/},
   {id:'invoice',label:'صورتحساب',match:INVOICE},
   {id:'parties',label:'طرف‌حساب‌ها',match:COMMON_PARTIES},
   {id:'treasury',label:'خزانه و بانک',match:TREASURY},
   {id:'payroll',label:'تیم و حقوق',match:PAYROLL},
   {id:'attendance',label:'حضور و غیاب',match:ATTENDANCE},
   {id:'reports',label:'گزارش‌ها',match:REPORTS}]},
  clinic:{label:'کلینیک و درمانگاه',pages:[
   HOME,
   {id:'appointments',label:'نوبت‌دهی و پذیرش',match:/درمانی · نوبت‌دهی/},
   {id:'invoice',label:'صورتحساب و تسویه',match:INVOICE},
   {id:'parties',label:'بیماران و طرف‌حساب‌ها',match:COMMON_PARTIES},
   {id:'treasury',label:'خزانه و بانک',match:TREASURY},
   {id:'payroll',label:'کادر درمان و حقوق',match:PAYROLL},
   {id:'attendance',label:'حضور و غیاب کادر',match:ATTENDANCE},
   {id:'reports',label:'گزارش‌ها',match:REPORTS}]},
  education:{label:'آموزش',pages:[
   HOME,
   {id:'courses',label:'دوره و شهریه',match:/آموزشی · دوره و شهریه/},
   {id:'parties',label:'دانش‌پذیران و طرف‌حساب‌ها',match:COMMON_PARTIES},
   {id:'invoice',label:'صورتحساب',match:INVOICE},
   {id:'treasury',label:'خزانه و بانک',match:TREASURY},
   {id:'payroll',label:'مدرسان و حقوق',match:PAYROLL},
   {id:'attendance',label:'حضور و غیاب',match:ATTENDANCE},
   {id:'reports',label:'گزارش‌ها',match:REPORTS}]},
  apparel:{label:'پوشاک',pages:[
   HOME,
   {id:'sale',label:'فروش و صندوق',match:/فروش سریع|ثبت فاکتور|شیفت صندوق/},
   {id:'variants',label:'تنوع کالا (سایز و رنگ)',match:/پوشاک · تنوع کالا/},
   {id:'stock',label:'کالا و انبار',match:STOCK},
   {id:'parties',label:'مشتریان و تأمین‌کنندگان',match:COMMON_PARTIES},
   {id:'treasury',label:'خزانه و بانک',match:TREASURY},
   {id:'payroll',label:'کارکنان و حقوق',match:PAYROLL},
   {id:'attendance',label:'حضور و غیاب و مرخصی',match:ATTENDANCE},
   {id:'reports',label:'گزارش‌ها',match:REPORTS}]},
  watch:{label:'ساعت و جواهر',pages:[
   HOME,
   {id:'sale',label:'فروش و صندوق',match:/فروش سریع|ثبت فاکتور|شیفت صندوق/},
   {id:'serial',label:'سریال و سابقه کالا',match:SERIAL},
   {id:'stock',label:'کالا و انبار',match:STOCK},
   {id:'parties',label:'مشتریان و تأمین‌کنندگان',match:COMMON_PARTIES},
   {id:'treasury',label:'خزانه و بانک',match:TREASURY},
   {id:'payroll',label:'کارکنان و حقوق',match:PAYROLL},
   {id:'attendance',label:'حضور و غیاب و مرخصی',match:ATTENDANCE},
   {id:'reports',label:'گزارش‌ها',match:REPORTS}]},
  mobile:{label:'موبایل و لوازم دیجیتال',pages:[
   HOME,
   {id:'sale',label:'فروش و صندوق',match:/فروش سریع|ثبت فاکتور|شیفت صندوق/},
   {id:'serial',label:'سریال و سابقه کالا',match:SERIAL},
   {id:'stock',label:'کالا و انبار',match:STOCK},
   {id:'parties',label:'مشتریان و اقساط',match:COMMON_PARTIES},
   {id:'treasury',label:'خزانه و بانک',match:TREASURY},
   {id:'payroll',label:'کارکنان و حقوق',match:PAYROLL},
   {id:'attendance',label:'حضور و غیاب و مرخصی',match:ATTENDANCE},
   {id:'reports',label:'گزارش‌ها',match:REPORTS}]},
  supermarket:{label:'سوپرمارکت و خواربار',pages:[
   HOME,
   {id:'sale',label:'فروش و صندوق',match:/فروش سریع|ثبت فاکتور|شیفت صندوق/},
   {id:'stock',label:'کالا و انبار',match:STOCK},
   {id:'parties',label:'مشتریان و تأمین‌کنندگان',match:COMMON_PARTIES},
   {id:'treasury',label:'خزانه و بانک',match:TREASURY},
   {id:'payroll',label:'کارکنان و حقوق',match:PAYROLL},
   {id:'attendance',label:'حضور و غیاب و مرخصی',match:ATTENDANCE},
   {id:'reports',label:'گزارش‌ها',match:REPORTS}]},
  autoparts:{label:'لوازم یدکی و خودرو',pages:[
   HOME,
   {id:'sale',label:'فروش و صندوق',match:/فروش سریع|ثبت فاکتور|شیفت صندوق/},
   {id:'stock',label:'قطعات و انبار',match:STOCK},
   {id:'serial',label:'سریال و سابقه کالا',match:SERIAL},
   {id:'parties',label:'مشتریان و تأمین‌کنندگان',match:COMMON_PARTIES},
   {id:'treasury',label:'خزانه و بانک',match:TREASURY},
   {id:'payroll',label:'کارکنان و حقوق',match:PAYROLL},
   {id:'attendance',label:'حضور و غیاب و مرخصی',match:ATTENDANCE},
   {id:'reports',label:'گزارش‌ها',match:REPORTS}]}
 });
 const KEYS=Object.freeze(Object.keys(WORKSPACES));
 const OTHER={id:'other',label:'سایر ابزارها'};
 function pagesFor(industry){const w=WORKSPACES[industry];return w?[...w.pages.map(p=>({id:p.id,label:p.label})),OTHER]:[]}
 /* ready page id for a panel heading, or 'other' when no page of that industry claims it. */
 function classify(industry,heading){
  const w=WORKSPACES[industry];if(!w)return null;
  const text=String(heading||'').trim();
  for(const p of w.pages)if(p.match.test(text))return p.id;
  return OTHER.id;
 }

 const num=v=>Number.isFinite(Number(v))?Number(v):0;
 const arr=v=>Array.isArray(v)?v:[];
 /* data: { today:'YYYY-MM-DD', clinic:{providers,appointments}, edu:{status,courses,enrollments}, crm:{summary,overdue}, workOrders:[], contracts:[], stock:{stockLevels,supplierBalances,goods} } */
 function kpis(industry,data){
  const d=data||{},out=[],add=(label,value,kind)=>out.push({label,value:num(value),kind:kind||'count'});
  const stock=d.stock||{};
  if(industry==='clinic'){
   const ap=arr(d.clinic&&d.clinic.appointments).filter(a=>a.status!=='cancelled');
   add('نوبت‌های امروز',ap.filter(a=>a.date===d.today).length);
   add('نوبت‌های پیش‌رو',ap.filter(a=>a.date>d.today).length);
   add('ارائه‌دهندگان خدمت',arr(d.clinic&&d.clinic.providers).length);
   add('کل نوبت‌های ثبت‌شده',ap.length);
  }else if(industry==='education'){
   const st=(d.edu&&d.edu.status)||{};
   add('دوره‌ها',arr(d.edu&&d.edu.courses).length);
   add('ثبت‌نام‌های فعال',arr(d.edu&&d.edu.enrollments).filter(e=>e.status==='active').length);
   add('مانده شهریه',st.outstanding,'money');
   add('شهریه‌ی معوق',st.overdue,'money');
  }else if(industry==='services'){
   const sum=(d.crm&&d.crm.summary)||{};
   add('سرنخ‌های باز',sum.openCount);
   add('ارزش وزنی قیف فروش',sum.weightedValue,'money');
   add('پیگیری‌های معوق',arr(d.crm&&d.crm.overdue).length);
   add('سفارش‌کار باز',arr(d.workOrders).filter(o=>o.status==='open'||o.status==='in_progress').length);
   add('قراردادها',arr(d.contracts).length);
  }else if(industry==='apparel'||industry==='watch'||industry==='mobile'||industry==='supermarket'||industry==='autoparts'||industry==='retail'||industry==='manufacturing'){
   const biz=d.biz||{};
   if(industry!=='manufacturing'){add('فروش امروز',biz.salesToday,'money');add('فروش این ماه',biz.salesMonth,'money');add('فاکتورهای فروش امروز',biz.invoicesToday)}
   else if(biz.production){add('سفارش‌های تولید برنامه‌ریزی‌شده',biz.production.scheduled);add('سفارش‌های دیرکرد',biz.production.late);add('سفارش‌های بدون زمان‌بندی',biz.production.unscheduled)}
   add('مطالبات از مشتریان',biz.receivable,'money');
   if(industry==='apparel')add('کالاهای پایه‌ی پوشاک',arr(d.apparelBases).length);
   if(industry==='watch'||industry==='mobile'||industry==='autoparts'||industry==='retail'){const sr=arr(d.serials);if(sr.length||industry==='watch'||industry==='mobile'){add('سریال‌های موجود در انبار',sr.filter(x=>x.status==='in_stock').length);add('سریال‌های فروخته‌شده',sr.filter(x=>x.status==='sold').length)}}
   add('کالاهای زیر نقطه‌ی سفارش',arr(stock.stockLevels).filter(x=>x.reorderNeeded).length);
   add('تعداد کالا',arr(stock.goods).length);
   add('بدهی به تأمین‌کنندگان',arr(stock.supplierBalances).reduce((n,x)=>n+num(x.payable),0),'money');
  }else return [];
  return out;
 }
 const api={WORKSPACES,KEYS,pagesFor,classify,kpis,isGuild:k=>KEYS.includes(k)};
 root.HesabyarIndustryWorkspaces=api;
 if(typeof module!=='undefined'&&module.exports)module.exports=api;

 /* ---- browser installer ---- */
 const doc=root.document;
 if(!doc||!root.HesabyarIndustryProfile)return;
 const DRAWER_ID='hesabyar-guild-drawer-group',HOME_ID='hesabyar-guild-home',STYLE_ID='hesabyar-guild-style',BAR_ID='hesabyar-guild-tabs',SKEY='hesabyar_guild_page_v1';
 let busy=false,landed=false;
 const GP='html:is('+KEYS.map(k=>'[data-hesabyar-industry="'+k+'"]').join(',')+')';
 function ensureStyle(){
  if(doc.getElementById(STYLE_ID))return;
  const s=doc.createElement('style');s.id=STYLE_ID;
  s.textContent='#'+BAR_ID+'{display:flex;gap:8px;flex-wrap:wrap;margin:0 0 14px;padding:0;position:sticky;top:0;z-index:5;background:var(--bg,#fff)}'
   +'#'+BAR_ID+' button{border:1px solid var(--line,#dce4ef);background:var(--panel2,#f5f7fb);color:inherit;border-radius:999px;padding:8px 14px;font:inherit;cursor:pointer}'
   +'#'+BAR_ID+' button[aria-selected="true"]{background:var(--gold,#1769d2);color:#fff;border-color:transparent}'
   +'#'+BAR_ID+' button:focus-visible{outline:3px solid var(--gold,#1769d2);outline-offset:2px}'
   +'#'+HOME_ID+' .guild-kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:12px}#'+HOME_ID+' .guild-kpi{border:1px solid var(--line,#dce4ef);border-radius:14px;padding:14px;background:var(--panel2,#f5f7fb)}#'+HOME_ID+' .guild-kpi small{display:block;color:var(--muted,#718096);margin-bottom:6px}#'+HOME_ID+' .guild-kpi strong{font-size:22px}'
   +'#businessSection .guild-hidden{display:none!important}'
   +'html[data-hesabyar-guild] #'+BAR_ID+'{display:none!important}'
   +GP+' .nav-link:not([data-target="accountingSection"]):not([data-target="reportsSection"]):not([data-target="backupSection"]):not(.guild-drawer-link):not([href]):not(#hesabyar-industry-profile-switch){display:none!important}'
   +GP+' #appDrawer > .drawer-group-label,'+GP+' .restaurant-drawer-group,'+GP+' #mobileNav,'+GP+' #dashboardPeriodInsight{display:none!important}'
   +'#'+DRAWER_ID+'{display:block;margin:6px 0 10px;padding-bottom:8px;border-bottom:1px solid #2b3b50}'
   +'#'+DRAWER_ID+' .drawer-group-label{display:block;padding:6px 12px;font-size:12px;color:var(--muted,#8fa3bd)}'
   +'#'+DRAWER_ID+' .nav-link[aria-current="page"]{background:var(--gold,#1769d2);color:#fff}';
  doc.head.appendChild(s);
 }
 const section=()=>doc.getElementById('businessSection');
 const panels=sec=>[...sec.children].filter(el=>el.classList&&el.classList.contains('panel')&&el.id!==HOME_ID);
 const headingOf=el=>{const h=el.querySelector('h2,h3');return h?h.textContent:''};
 const industry=()=>{try{const p=root.HesabyarIndustryProfile.get();return p&&api.isGuild(p.profile)?p.profile:null}catch{return null}};
 const saved=k=>{try{return root.sessionStorage.getItem(SKEY+':'+k)||''}catch{return ''}};
 const remember=(k,v)=>{try{root.sessionStorage.setItem(SKEY+':'+k,v)}catch{}};
 function clear(sec){doc.getElementById(BAR_ID)?.remove();doc.getElementById(HOME_ID)?.remove();for(const el of panels(sec)){el.classList.remove('guild-hidden');delete el.dataset.guildPage}}

 function snapshot(){
  const b=root.HesabyarBusiness||{},t=d=>{try{return d()}catch{return undefined}};
  const now=new Date(),today=[now.getFullYear(),String(now.getMonth()+1).padStart(2,'0'),String(now.getDate()).padStart(2,'0')].join('-');
  return {today,
   clinic:t(()=>b.clinicOverview&&b.clinicOverview()),edu:t(()=>b.eduOverview&&b.eduOverview()),crm:t(()=>b.crmOverview&&b.crmOverview()),
   workOrders:t(()=>b.workOrdersOverview&&b.workOrdersOverview()),contracts:t(()=>b.contractsOverview&&b.contractsOverview()),
   serials:t(()=>b.serialItems&&b.serialItems('','')),apparelBases:t(()=>b.apparelBases&&b.apparelBases()),
   stock:t(()=>b.restaurantProcurementSnapshot&&b.restaurantProcurementSnapshot()),biz:t(()=>b.businessKpiSnapshot&&b.businessKpiSnapshot(today))};
 }
 const fa=n=>String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g,'٬').replace(/\d/g,x=>'۰۱۲۳۴۵۶۷۸۹'[x]);
 function renderHome(sec,kind){
  let home=doc.getElementById(HOME_ID);
  if(!home){home=doc.createElement('div');home.id=HOME_ID;home.className='panel';home.dataset.guildPage='home';
   const bar=doc.getElementById(BAR_ID);bar?bar.after(home):sec.insertBefore(home,sec.firstChild)}
  const items=kpis(kind,snapshot());
  /* Avoid observer feedback loops: the home panel is inside the observed business section.
   * Rebuilding identical KPI markup on every refresh would trigger MutationObserver forever. */
  const signature=JSON.stringify({kind,items});
  if(home.dataset.kpiSignature===signature)return;
  home.dataset.kpiSignature=signature;
  home.replaceChildren();
  const h=doc.createElement('h2');h.textContent='نمای کلی · '+WORKSPACES[kind].label;home.append(h);
  const grid=doc.createElement('div');grid.className='guild-kpis';
  for(const k of items){const c=doc.createElement('div');c.className='guild-kpi';const l=doc.createElement('small');l.textContent=k.label;const v=doc.createElement('strong');v.textContent=fa(k.value)+(k.kind==='money'?' تومان':'');c.append(l,v);grid.append(c)}
  home.append(grid);
 }
 const dropDrawer=()=>{doc.getElementById(DRAWER_ID)?.remove();doc.documentElement.removeAttribute('data-hesabyar-guild')};
 function installDrawer(sec,kind,pages,current){
  const drawer=doc.getElementById('appDrawer');if(!drawer)return;
  doc.documentElement.setAttribute('data-hesabyar-guild',kind);
  let g=doc.getElementById(DRAWER_ID);const sig=kind+'|'+pages.map(p=>p.id+':'+p.label).join(',');
  if(!g||g.dataset.sig!==sig){
   g?.remove();g=doc.createElement('div');g.id=DRAWER_ID;g.dataset.sig=sig;
   const h=doc.createElement('div');h.className='drawer-group-label';h.textContent='بخش‌های '+WORKSPACES[kind].label;g.append(h);
   for(const p of pages){const b=doc.createElement('button');b.type='button';b.className='nav-link guild-drawer-link';b.dataset.page=p.id;const l=doc.createElement('span');l.textContent=p.label;b.append(l);
    b.addEventListener('click',()=>{const nav=doc.querySelector('.nav-link[data-target="businessSection"]');if(nav)nav.click();remember(kind,p.id);show(sec,kind,p.id);doc.getElementById('drawerClose')?.click();try{root.scrollTo({top:0})}catch{}});g.append(b)}
   const head=drawer.querySelector('.drawer-head');if(head)head.after(g);else drawer.insertBefore(g,drawer.firstChild);
  }
  for(const b of g.querySelectorAll('button'))b.toggleAttribute('aria-current',false),b.dataset.page===current&&b.setAttribute('aria-current','page');
 }
 function show(sec,kind,pageId){
  if(pageId==='home')renderHome(sec,kind);
  for(const el of panels(sec)){
   /* Reclassify on every render: a panel may have been cached under the previous industry. */
   el.dataset.guildPage=classify(kind,headingOf(el));
   el.classList.toggle('guild-hidden',el.dataset.guildPage!==pageId);
  }
  doc.getElementById(HOME_ID)?.classList.toggle('guild-hidden',pageId!=='home');
  const bar=doc.getElementById(BAR_ID);
  if(bar)for(const b of bar.querySelectorAll('button'))b.setAttribute('aria-selected',String(b.dataset.page===pageId));
  doc.getElementById(DRAWER_ID)?.querySelectorAll('button').forEach(b=>{b.removeAttribute('aria-current');if(b.dataset.page===pageId)b.setAttribute('aria-current','page')});
 }
 function refresh(){
  if(busy)return;busy=true;
  try{
   const sec=section();if(!sec)return;
   const kind=industry();
   if(!kind){dropDrawer();if(doc.getElementById(BAR_ID)||sec.querySelector('.guild-hidden'))clear(sec);return}
   ensureStyle();
   const present=new Set(panels(sec).map(el=>classify(kind,headingOf(el))));
   const ra=root.HesabyarRoleAccess,role=ra?ra.get():null;
   const pages=pagesFor(kind).filter(p=>p.id==='home'||present.has(p.id)).filter(p=>!ra||ra.canPage(role,p.id));
   if(!pages.length)return;
   let bar=doc.getElementById(BAR_ID);
   const sig=kind+'|'+pages.map(p=>p.id).join(',');
   if(!bar||bar.dataset.sig!==sig){
    bar?.remove();bar=doc.createElement('div');bar.id=BAR_ID;bar.dataset.sig=sig;bar.setAttribute('role','tablist');bar.setAttribute('aria-label','بخش‌های '+WORKSPACES[kind].label);
    for(const p of pages){const b=doc.createElement('button');b.type='button';b.setAttribute('role','tab');b.dataset.page=p.id;b.textContent=p.label;b.addEventListener('click',()=>{remember(kind,p.id);show(sec,kind,p.id)});bar.append(b)}
    sec.insertBefore(bar,sec.firstChild);
   }
   const want=saved(kind),current=pages.some(p=>p.id===want)?want:pages[0].id;
   installDrawer(sec,kind,pages,current);
   if(!landed){landed=true;try{if(typeof root.showPage==='function')root.showPage('businessSection')}catch{}}
   show(sec,kind,current);
  }finally{busy=false}
 }
 function init(){
  refresh();
  const obs=new MutationObserver(()=>{if(!busy)refresh()});
  obs.observe(doc.body,{childList:true,subtree:true});
  root.addEventListener?.('storage',refresh);
  root.HesabyarGuildWorkspaces=Object.freeze({refresh});
 }
 if(doc.readyState==='loading')doc.addEventListener('DOMContentLoaded',init,{once:true});else init();
})(typeof window!=='undefined'?window:globalThis);
