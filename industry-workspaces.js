/* Hesabyar guild workspaces: focused, industry-specific page tabs over the shared business section.
 * The accounting core stays shared; this module only decides which existing panels each industry sees on which tab.
 * Pure classification (no DOM) is exported for tests; the DOM installer runs only in a browser. */
(function(root){
 'use strict';
 const COMMON_PARTIES=/تعریف طرف حساب|مانده اشخاص|اقساط فاکتورها/;
 const TREASURY=/خزانه، بانک و چک/;
 const PEOPLE=/کارکنان و حقوق|حضور و غیاب/;
 const REPORTS=/گزارش‌های مالی بازرگانی|نمای کلی عملیات|گزارش عملکرد مراکز هزینه|گزارش‌ساز/;
 const INVOICE=/ثبت فاکتور و سند خودکار/;
 const STOCK=/تعریف کالا و خدمات|انبارها|انتقال بین انبارها|شمارش و اصلاح موجودی|کاردکس و موجودی انبار|عملیات بازرگانی و انبارداری/;
 const WORKSPACES=Object.freeze({
  retail:{label:'فروشگاه و خرده‌فروشی',pages:[
   {id:'sale',label:'فروش و صندوق',match:/فروش سریع|ثبت فاکتور|شیفت صندوق/},
   {id:'stock',label:'کالا و انبار',match:STOCK},
   {id:'parties',label:'مشتریان و تأمین‌کنندگان',match:COMMON_PARTIES},
   {id:'distribution',label:'پخش و فروشندگان',match:/پخش · مسیر|CRM/},
   {id:'treasury',label:'خزانه و بانک',match:TREASURY},
   {id:'people',label:'کارکنان',match:PEOPLE},
   {id:'reports',label:'گزارش‌ها',match:REPORTS}]},
  manufacturing:{label:'تولید و صنعت',pages:[
   {id:'production',label:'تولید و فرمول ساخت',match:/فرمول ساخت و تولید|تولید پیشرفته/},
   {id:'stock',label:'مواد و انبار',match:STOCK},
   {id:'invoice',label:'خرید و فروش',match:INVOICE},
   {id:'parties',label:'طرف‌حساب‌ها',match:COMMON_PARTIES},
   {id:'costs',label:'مراکز هزینه',match:/مراکز هزینه|مدیریت شعب/},
   {id:'treasury',label:'خزانه و بانک',match:TREASURY},
   {id:'people',label:'کارکنان',match:PEOPLE},
   {id:'reports',label:'گزارش‌ها',match:REPORTS}]},
  services:{label:'شرکت و خدمات',pages:[
   {id:'crm',label:'مشتریان و فروش',match:/CRM/},
   {id:'work',label:'سفارش کار و پروژه',match:/خدماتی · سفارش کار|پیمانکاری|مراکز هزینه و پروژه‌ها/},
   {id:'invoice',label:'صورتحساب',match:INVOICE},
   {id:'parties',label:'طرف‌حساب‌ها',match:COMMON_PARTIES},
   {id:'treasury',label:'خزانه و بانک',match:TREASURY},
   {id:'people',label:'تیم',match:PEOPLE},
   {id:'reports',label:'گزارش‌ها',match:REPORTS}]},
  clinic:{label:'کلینیک و درمانگاه',pages:[
   {id:'appointments',label:'نوبت‌دهی و پذیرش',match:/درمانی · نوبت‌دهی/},
   {id:'invoice',label:'صورتحساب و تسویه',match:INVOICE},
   {id:'parties',label:'بیماران و طرف‌حساب‌ها',match:COMMON_PARTIES},
   {id:'treasury',label:'خزانه و بانک',match:TREASURY},
   {id:'people',label:'کادر درمان',match:PEOPLE},
   {id:'reports',label:'گزارش‌ها',match:REPORTS}]},
  education:{label:'آموزش',pages:[
   {id:'courses',label:'دوره و شهریه',match:/آموزشی · دوره و شهریه/},
   {id:'parties',label:'دانش‌پذیران و طرف‌حساب‌ها',match:COMMON_PARTIES},
   {id:'invoice',label:'صورتحساب',match:INVOICE},
   {id:'treasury',label:'خزانه و بانک',match:TREASURY},
   {id:'people',label:'مدرسان و کارکنان',match:PEOPLE},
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
 const api={WORKSPACES,KEYS,pagesFor,classify,isGuild:k=>KEYS.includes(k)};
 root.HesabyarIndustryWorkspaces=api;
 if(typeof module!=='undefined'&&module.exports)module.exports=api;

 /* ---- browser installer ---- */
 const doc=root.document;
 if(!doc||!root.HesabyarIndustryProfile)return;
 const STYLE_ID='hesabyar-guild-style',BAR_ID='hesabyar-guild-tabs',SKEY='hesabyar_guild_page_v1';
 let busy=false;
 function ensureStyle(){
  if(doc.getElementById(STYLE_ID))return;
  const s=doc.createElement('style');s.id=STYLE_ID;
  s.textContent='#'+BAR_ID+'{display:flex;gap:8px;flex-wrap:wrap;margin:0 0 14px;padding:0;position:sticky;top:0;z-index:5;background:var(--bg,#fff)}'
   +'#'+BAR_ID+' button{border:1px solid var(--line,#dce4ef);background:var(--panel2,#f5f7fb);color:inherit;border-radius:999px;padding:8px 14px;font:inherit;cursor:pointer}'
   +'#'+BAR_ID+' button[aria-selected="true"]{background:var(--gold,#1769d2);color:#fff;border-color:transparent}'
   +'#'+BAR_ID+' button:focus-visible{outline:3px solid var(--gold,#1769d2);outline-offset:2px}'
   +'#businessSection .guild-hidden{display:none!important}';
  doc.head.appendChild(s);
 }
 const section=()=>doc.getElementById('businessSection');
 const panels=sec=>[...sec.children].filter(el=>el.classList&&el.classList.contains('panel'));
 const headingOf=el=>{const h=el.querySelector('h2,h3');return h?h.textContent:''};
 const industry=()=>{try{const p=root.HesabyarIndustryProfile.get();return p&&api.isGuild(p.profile)?p.profile:null}catch{return null}};
 const saved=k=>{try{return root.sessionStorage.getItem(SKEY+':'+k)||''}catch{return ''}};
 const remember=(k,v)=>{try{root.sessionStorage.setItem(SKEY+':'+k,v)}catch{}};
 function clear(sec){doc.getElementById(BAR_ID)?.remove();for(const el of panels(sec)){el.classList.remove('guild-hidden');delete el.dataset.guildPage}}
 function show(sec,kind,pageId){
  for(const el of panels(sec)){
   if(!el.dataset.guildPage)el.dataset.guildPage=classify(kind,headingOf(el));
   el.classList.toggle('guild-hidden',el.dataset.guildPage!==pageId);
  }
  const bar=doc.getElementById(BAR_ID);
  if(bar)for(const b of bar.querySelectorAll('button'))b.setAttribute('aria-selected',String(b.dataset.page===pageId));
 }
 function refresh(){
  if(busy)return;busy=true;
  try{
   const sec=section();if(!sec)return;
   const kind=industry();
   if(!kind){if(doc.getElementById(BAR_ID)||sec.querySelector('.guild-hidden'))clear(sec);return}
   ensureStyle();
   const present=new Set(panels(sec).map(el=>classify(kind,headingOf(el))));
   const pages=pagesFor(kind).filter(p=>present.has(p.id));
   if(!pages.length)return;
   let bar=doc.getElementById(BAR_ID);
   const sig=kind+'|'+pages.map(p=>p.id).join(',');
   if(!bar||bar.dataset.sig!==sig){
    bar?.remove();bar=doc.createElement('div');bar.id=BAR_ID;bar.dataset.sig=sig;bar.setAttribute('role','tablist');bar.setAttribute('aria-label','بخش‌های '+WORKSPACES[kind].label);
    for(const p of pages){const b=doc.createElement('button');b.type='button';b.setAttribute('role','tab');b.dataset.page=p.id;b.textContent=p.label;b.addEventListener('click',()=>{remember(kind,p.id);show(sec,kind,p.id)});bar.append(b)}
    sec.insertBefore(bar,sec.firstChild);
   }
   const want=saved(kind),current=pages.some(p=>p.id===want)?want:pages[0].id;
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
