/* حساب‌یار کافه — پوسته جدید (بازطراحی فاز ۱): پنج مقصد (امروز، میزها، سفارش، آشپزخانه، مدیریت) با نوار پایین در گوشی
 * و ستون کناری سرمه‌ای در دسکتاپ، صفحه «امروز» کافه با کارت فروش و «سود واقعی امروز»، هاب «مدیریت» با جستجو و «مشتریان»،
 * نمایش صفحه‌ها بر اساس نقش پس از ورود با PIN، و کلید تم روشن/تیره. منطق مالی را تغییر نمی‌دهد و فقط از API موجود
 * (window.HesabyarBusiness) می‌خواند؛ شناسه فرم‌ها و data-workspace-page دست‌نخورده می‌مانند. */
(function(root){
 'use strict';
 const doc=root.document;if(!doc)return;
 const CC=root.HesabyarCafeCore,ICONS=root.HesabyarCafeIcons;
 if(!CC||!ICONS)return;
 const THEME_KEY='hy.cafe.theme';
 const html=doc.documentElement;
 const isCafe=()=>html.dataset.hesabyarIndustry==='restaurant';
 const api=()=>root.HesabyarBusiness||{};
 const safe=(fn,fallback)=>{try{const v=fn();return v===undefined?fallback:v}catch{return fallback}};
 const ico=(name,size)=>ICONS.element(name,size||22);
 function make(tag,props={},children=[]){const n=doc.createElement(tag);for(const [k,v] of Object.entries(props)){if(v===undefined||v===null)continue;if(k==='text')n.textContent=v;else if(k==='class')n.className=v;else if(k==='aria')n.setAttribute('aria-label',v);else if(k.startsWith('data-')||k.startsWith('aria-')||k==='role'||k==='type'||k==='for'||k==='hidden'&&v===true)n.setAttribute(k,v===true?'':v);else n[k]=v}for(const c of children)if(c!==null&&c!==undefined&&c!==false)n.append(c);return n}
 const tile=name=>make('span',{class:'cafe-tile'},[ico(name)]);
 const money=n=>{const f=make('span',{class:'cafe-amt'});f.append(CC.formatNumber(n),make('small',{text:'تومان'}));return f};
 const todayJalali=()=>typeof root.todayJalali==='function'?root.todayJalali():'';
 const todayIso=()=>{const j=todayJalali();const iso=j&&typeof root.jalaliToIso==='function'?safe(()=>root.jalaliToIso(j),null):null;if(/^\d{4}-\d{2}-\d{2}$/.test(String(iso||'')))return iso;const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')};

 /* ---------- تم ---------- */
 function themePref(){const v=safe(()=>root.localStorage.getItem(THEME_KEY),null);return ['light','dark','system'].includes(v)?v:'system'}
 const mq=root.matchMedia?root.matchMedia('(prefers-color-scheme: dark)'):null;
 function applyTheme(){const pref=themePref();const dark=pref==='dark'||(pref==='system'&&!!(mq&&mq.matches));html.dataset.cafeTheme=dark?'dark':'light';updateThemeControls()}
 function setTheme(pref){safe(()=>root.localStorage.setItem(THEME_KEY,pref));applyTheme()}
 if(mq&&mq.addEventListener)mq.addEventListener('change',applyTheme);
 function updateThemeControls(){
  const dark=html.dataset.cafeTheme==='dark';
  const b=doc.getElementById('cafeThemeToggle');if(b){b.replaceChildren(ico(dark?'sun':'moon',20));b.setAttribute('aria-label',dark?'تم روشن':'تم تیره');b.title=b.getAttribute('aria-label')}
  doc.querySelectorAll('#cafeThemeChoice button[data-theme-pref]').forEach(x=>x.setAttribute('aria-pressed',String(x.dataset.themePref===themePref())));
 }

 /* ---------- دسترسی نقش ---------- */
 function permission(){const st=safe(()=>api().restaurantPermissionState(),null);return {enforced:!!(st&&st.enforced),operator:st&&st.operator||null}}
 function roleNow(){const p=permission();return {enforced:p.enforced,role:p.operator?p.operator.role:null,operator:p.operator}}

 /* ---------- ناوبری ---------- */
 let section=null,nav=null,currentPage='home',lastRoleSig='';
 const pageEl=id=>section&&section.querySelector('[data-workspace-page="'+id+'"]');
 const pageExists=id=>!!pageEl(id);
 function go(id){
  if(!section||!pageExists(id))return;
  const r=roleNow();
  if(!CC.canSeePage(id,r.role,r.enforced))id=CC.homePageFor(r.role,r.enforced);
  if(typeof section.__showRestaurantWorkspace==='function')section.__showRestaurantWorkspace(id);
  else nav?.querySelector('[data-workspace-target="'+id+'"]')?.click();
 }
 function labelFor(page){const btn=nav&&nav.querySelector('[data-workspace-target="'+page+'"]');return btn?btn.textContent.trim():''}
 function onWorkspace(id){
  currentPage=id;
  const dest=CC.destinationForPage(id);
  doc.querySelectorAll('#cafeBottomNav button[data-cafe-dest]').forEach(b=>b.setAttribute('aria-current',b.dataset.cafeDest===dest?'page':'false'));
  const crumb=doc.getElementById('cafeCrumb');if(crumb){crumb.replaceChildren(make('span',{text:(dest==='manage'&&id!=='manage'?'مدیریت':'فروش')+' / '}),make('b',{text:labelFor(id)||'امروز'}))}
  if(id==='home')renderToday();
  if(id==='manage')renderManage();
  if(id==='customers')renderCustomers();
 }
 function buildBottomNav(){
  if(doc.getElementById('cafeBottomNav'))return;
  const bar=make('nav',{id:'cafeBottomNav',class:'cafe-bottomnav',aria:'بخش‌های اصلی کافه'});
  for(const d of CC.DESTINATIONS){
   const b=make('button',{type:'button','data-cafe-dest':d.id,aria:d.label},[ico(d.icon,24),make('span',{text:d.label})]);
   b.setAttribute('aria-current','false');
   b.addEventListener('click',()=>go(d.page));
   bar.append(b);
  }
  doc.body.append(bar);
 }
 function buildTopInfo(){
  const top=doc.querySelector('header.top');if(!top||doc.getElementById('cafeTopInfo'))return;
  const info=make('div',{id:'cafeTopInfo',class:'cafe-topinfo'});
  const crumb=make('span',{id:'cafeCrumb',class:'cafe-crumb'});
  const date=make('span',{id:'cafeDate',class:'cafe-datepill'});
  const op=make('button',{type:'button',id:'cafeOperatorChip',class:'cafe-chip',aria:'ورود یا تغییر کاربر'});
  op.addEventListener('click',openSignIn);
  const theme=make('button',{type:'button',id:'cafeThemeToggle',class:'cafe-icon-btn'});
  theme.addEventListener('click',()=>setTheme(html.dataset.cafeTheme==='dark'?'light':'dark'));
  info.append(crumb,date,op,theme);
  const right=top.lastElementChild;top.insertBefore(info,right);
  updateThemeControls();updateTopInfo();
 }
 function updateTopInfo(){
  const date=doc.getElementById('cafeDate');if(date)date.textContent=CC.formatJalaliLong(todayJalali());
  const op=doc.getElementById('cafeOperatorChip');if(!op)return;
  const r=roleNow();op.replaceChildren(ico(r.operator?'usercircle':'lock',18),make('span',{text:r.operator?r.operator.name+' | '+(r.operator.roleLabel||''):(r.enforced?'ورود کاربر':'تک‌کاربره')}));
 }

 /* ---------- ورود با PIN از نوار بالا ---------- */
 function openSignIn(){
  let dlg=doc.getElementById('cafeSignInDialog');
  if(!dlg){
   dlg=make('dialog',{id:'cafeSignInDialog',class:'app-confirm-dialog',aria:'ورود کاربر کافه'});
   const card=make('div',{class:'app-confirm-card cafe-signin'});
   const title=make('h3',{class:'app-confirm-title',text:'ورود کاربر با PIN'});
   const hint=make('p',{class:'hint',id:'cafeSignInHint'});
   const form=make('form',{id:'cafeSignInForm'});
   const staff=make('select',{id:'cafeSignInStaff',aria:'کاربر',required:true});
   const pin=make('input',{id:'cafeSignInPin',type:'password',inputMode:'numeric',autocomplete:'off',aria:'PIN',placeholder:'PIN (برای نقش‌های بدون PIN خالی بگذار)'});
   const submit=make('button',{type:'submit',class:'cafe-btn is-primary',text:'ورود'});
   form.append(staff,pin,submit);
   const actions=make('div',{class:'cafe-actions-row',style:'display:flex;gap:8px;flex-wrap:wrap'});
   const out=make('button',{type:'button',id:'cafeSignOut',class:'cafe-btn',text:'خروج کاربر'});
   const close=make('button',{type:'button',class:'cafe-btn',text:'بستن'});
   actions.append(out,close);
   card.append(title,hint,form,actions);dlg.append(card);doc.body.append(dlg);
   close.addEventListener('click',()=>dlg.close());
   out.addEventListener('click',()=>{safe(()=>api().restaurantSignOut());dlg.close();afterOperatorChange(true);toast('کاربر خارج شد.')});
   form.addEventListener('submit',async e=>{e.preventDefault();try{const r=await api().restaurantSignIn(staff.value,pin.value);pin.value='';dlg.close();afterOperatorChange(true);toast('خوش آمدی '+r.name+' ('+r.roleLabel+').')}catch(err){hint.textContent=err&&err.message||'ورود انجام نشد.';hint.setAttribute('role','alert')}});
  }
  const staffSel=doc.getElementById('cafeSignInStaff');staffSel.replaceChildren();
  for(const s of safe(()=>api().restaurantStaff(),[]))staffSel.append(make('option',{value:s.id,text:s.name+' | '+s.roleLabel+(s.hasPin?' 🔒':'')}));
  const hint=doc.getElementById('cafeSignInHint');hint.removeAttribute('role');
  hint.textContent=staffSel.options.length?'پس از ورود، هر نقش فقط صفحه‌های کار خودش را می‌بیند (آشپز: آشپزخانه؛ پیشخدمت: میزها و سفارش؛ صندوقدار: سفارش و شیفت). مدیر همه را می‌بیند.':'هنوز کاربری تعریف نشده است؛ از «مدیریت › کارکنان و شیفت» کارکنان و PIN را تعریف کن.';
  if(typeof dlg.showModal==='function'&&!dlg.open)dlg.showModal();else dlg.setAttribute('open','');
  staffSel.focus();
 }
 function toast(message){if(typeof root.alert==='function')return root.alert(message);const region=doc.getElementById('appToastRegion');if(region){const t=make('div',{class:'app-toast',role:'status',text:message});region.append(t);setTimeout(()=>t.remove(),4000)}}

 /* ---------- نقش‌ها: پنهان‌کردن ناوبری غیرمجاز و هدایت به صفحه نقش ---------- */
 function applyRole(){
  const r=roleNow(),allowed=CC.allowedPages(r.role,r.enforced);
  const hide=(el,page)=>{if(!el)return;if(allowed===null||allowed.includes(page))el.removeAttribute('data-cafe-role-hidden');else el.setAttribute('data-cafe-role-hidden','')};
  doc.querySelectorAll('#restWorkspaceNav button[data-workspace-target], #hesabyar-restaurant-drawer-group button[data-workspace-target]').forEach(b=>hide(b,b.dataset.workspaceTarget));
  const managePages=CC.MANAGE_PAGES.map(m=>m.page);
  doc.querySelectorAll('#cafeManage [data-hub-page]').forEach(b=>hide(b,b.dataset.hubPage));
  const manageHeading=nav&&nav.querySelector('.rest-nav-section');if(manageHeading){if(allowed===null||allowed.some(p=>managePages.includes(p)))manageHeading.removeAttribute('data-cafe-role-hidden');else manageHeading.setAttribute('data-cafe-role-hidden','')}
  const visible=new Set(CC.visibleDestinations(r.role,r.enforced));
  const bar=doc.getElementById('cafeBottomNav');
  if(bar){let count=0;bar.querySelectorAll('button[data-cafe-dest]').forEach(b=>{const on=visible.has(b.dataset.cafeDest);b.hidden=!on;if(on)count++});bar.style.setProperty('--cafe-nav-count',String(Math.max(1,count)))}
  html.dataset.cafeRole=r.enforced&&r.role?r.role:'all';
  return r;
 }
 function afterOperatorChange(force){
  const r=applyRole();updateTopInfo();
  const sig=r.enforced+'|'+(r.operator?r.operator.id+':'+r.role:'');
  if(!force&&sig===lastRoleSig)return;
  lastRoleSig=sig;
  if(!CC.canSeePage(currentPage,r.role,r.enforced))go(CC.homePageFor(r.role,r.enforced));
  else if(currentPage==='home')renderToday();
 }

 /* ---------- صفحه امروز ---------- */
 function attention(snap){
  const items=[],a=api();
  const late=safe(()=>CC.todaySummary(snap,{today:todayJalali()}).lateTickets,0);
  if(late)items.push({icon:'alert',title:CC.formatNumber(late)+' تیکت دیرکرد در آشپزخانه',sub:'بیش از زمان هدف در صف یا آماده‌سازی',badge:['فوری','danger'],page:'kitchen'});
  const pendingQr=safe(()=>a.restaurantSelfOrders({status:'pending'}).length,0);
  if(pendingQr)items.push({icon:'qr',title:CC.formatNumber(pendingQr)+' سفارش QR منتظر تأیید',sub:'از صفحه سفارش تأیید یا رد کن',badge:['جدید','info'],page:'orders'});
  const low=safe(()=>(a.restaurantProcurementSnapshot().stockLevels||[]).filter(x=>x.reorderNeeded),[]);
  if(low.length)items.push({icon:'box',title:'کمبود موجودی: '+low.slice(0,2).map(x=>x.goodsName).join('، ')+(low.length>2?' و '+CC.formatNumber(low.length-2)+' قلم دیگر':''),sub:'زیر نقطه سفارش',badge:['کمبود','warn'],page:'stock'});
  const today=todayIso();
  const res=(snap.reservations||[]).filter(r=>String(r.date||'')===today&&!['cancelled','seated','no_show','completed'].includes(String(r.status||''))).sort((x,y)=>String(x.time).localeCompare(String(y.time)));
  for(const r of res.slice(0,2))items.push({icon:'calendar',title:'رزرو '+CC.faDigits(r.time||'')+CC.SEPARATOR+(r.name||r.customerName||'مهمان'),sub:CC.formatNumber(r.guests||r.covers||r.partySize||0)+' نفر'+(r.tableName?CC.SEPARATOR+r.tableName:''),badge:[CC.statusLabel(r.status||'confirmed'),'res'],page:'floor'});
  return items;
 }
 function row(opts){
  const li=make('li',{class:'cafe-row'});
  li.append(opts.lead||tile(opts.icon||'apps'));
  li.append(make('div',{class:'cafe-main'},[make('b',{text:opts.title}),opts.sub?make('span',{text:opts.sub}):null]));
  if(opts.trail)li.append(opts.trail);
  if(opts.badge)li.append(make('span',{class:'cafe-badge '+(opts.badge[1]||''),text:opts.badge[0]}));
  if(opts.page){const b=make('button',{type:'button',class:'cafe-btn cafe-go',aria:'باز کردن: '+opts.title},[ico('fwd',20)]);b.style.padding='0';b.addEventListener('click',()=>go(opts.page));li.append(b)}
  return li;
 }
 function renderToday(){
  const home=pageEl('home');if(!home||!isCafe())return;
  let host=doc.getElementById('cafeToday');
  if(!host){host=make('div',{id:'cafeToday',class:'cafe-page','aria-live':'polite'});const title=home.querySelector('.rest-workspace-title');if(title)title.after(host);else home.prepend(host)}
  const a=api(),snap=safe(()=>a.restaurantSnapshot(),{})||{};
  const today=todayJalali(),r=roleNow();
  const sum=CC.todaySummary(snap,{today,todayIso:todayIso(),lateMinutes:safe(()=>a.restaurantKdsSla?.().lateMinutes,15)});
  const shiftOpen=safe(()=>a.cashShifts().some(s=>s.status==='open'),false);
  const canMoney=r.role===null||r.role==='manager'||r.role==='cashier'||!r.enforced;
  const nodes=[];
  // سربرگ
  const head=make('div',{class:'cafe-head'});
  const greet=r.operator?'سلام، '+r.operator.name:'سلام';
  head.append(make('div',{class:'cafe-ttl'},[make('small',{text:CC.formatJalaliLong(today)+CC.SEPARATOR+(shiftOpen?'شیفت باز':'شیفت بسته')}),make('h2',{text:greet}),make('p',{text:'خلاصه وضعیت امروز کافه'})]));
  nodes.push(head);
  // میان‌برها
  const acts=make('div',{class:'cafe-actions',role:'group',aria:'کارهای سریع'});
  const act=(label,icon,page,primary)=>{const b=make('button',{type:'button',class:'cafe-action'+(primary?' is-primary':''),'data-cafe-go':page},[tile(icon),make('span',{text:label})]);b.addEventListener('click',()=>go(page));if(!CC.canSeePage(page,r.role,r.enforced))b.hidden=true;return b};
  acts.append(act('سفارش جدید','plus','orders',true),act('باز کردن میز','tables','floor'),act('آشپزخانه','kitchen','kitchen'),act('پایان روز','lock','reports'));
  // کارت اصلی فروش + شاخص‌ها
  const top=make('div',{class:'cafe-top'});
  if(canMoney){
   const hero=make('section',{class:'cafe-hero',id:'cafeSalesHero',aria:'فروش امروز'});
   const pill=make('span',{class:'cafe-pill'},[make('span',{class:'cafe-dot'}),make('span',{text:shiftOpen?'صندوق باز':'صندوق بسته'})]);
   const amount=make('span',{class:'cafe-amount'});amount.append(CC.formatNumber(sum.sales),make('small',{text:'تومان'}));
   const foot=make('div',{class:'cafe-hero-foot'},[make('span',{},['فاکتور ',make('b',{text:CC.formatNumber(sum.invoiceCount)})]),make('span',{},['میانگین ',make('b',{text:CC.formatNumber(sum.average)})]),make('span',{},['نقد ',make('b',{text:CC.formatNumber(sum.cash)})])]);
   hero.append(make('div',{class:'cafe-hero-row'},[make('span',{class:'cafe-lbl',text:'فروش امروز'}),pill]),amount,foot);
   top.append(hero);
  }
  const kpi=(icon,label,value,sub,danger)=>make('div',{class:'cafe-card cafe-kpi'},[tile(icon),make('span',{class:'cafe-lbl',text:label}),make('span',{class:'cafe-val',text:value}),make('span',{class:'cafe-sub'+(danger?' is-danger':''),text:sub})]);
  const kpis=make('div',{class:'cafe-kpis',id:'cafeKpis'},[
   kpi('pos','سفارش باز',CC.formatNumber(sum.openOrders),CC.formatNumber(sum.takeawayOpen)+' بیرون‌بر و پیشخوان'),
   kpi('tables','میز اشغال',CC.formatNumber(sum.occupiedTables)+' از '+CC.formatNumber(sum.totalTables),sum.totalTables?'میزهای فعال سالن':'هنوز میزی تعریف نشده'),
   kpi('hourglass','آشپزخانه',CC.formatNumber(sum.kitchenActive)+' تیکت',sum.lateTickets?CC.formatNumber(sum.lateTickets)+' دیرکرد':'بدون دیرکرد',!!sum.lateTickets)
  ]);
  top.append(kpis);
  nodes.push(top,acts);
  // سود واقعی امروز (فقط مدیر یا حالت تک‌کاربره)
  const grid=make('div',{class:'cafe-grid two'});
  if(r.role===null||r.role==='manager'||!r.enforced){
   const ledger=root.HesabyarLedgerState;
   const profit=CC.realProfitToday({today,todayIso:todayIso(),orders:snap.orders||[],journalEntries:safe(()=>ledger.getJournalEntries(),[]),chartAccounts:safe(()=>ledger.getChartAccounts(),[]),employees:safe(()=>a.restaurantEmployeesForProfit?.(),null)||safe(()=>JSON.parse(root.localStorage.getItem('hesabyar_business_employees_v1')||'[]'),[])});
   const card=make('section',{class:'cafe-card cafe-profit',id:'cafeProfitCard',aria:'سود واقعی امروز'});
   const total=make('b',{class:profit.profit<0?'is-neg':'is-pos',text:CC.formatMoney(profit.profit)});
   card.append(make('div',{class:'cafe-card-hd',style:'padding:0 0 8px'},[make('h3',{},[tile('wallet'),make('span',{text:'سود واقعی امروز'})])]),
    make('div',{class:'cafe-total'},[make('span',{class:'cafe-lbl',text:'فروش − بهای مواد − هزینه‌ها − حقوق'}),total]));
   const dl=make('dl');
   for(const [k,v,id] of [['فروش خالص (بدون مالیات)',profit.netSales,'sales'],['بهای مواد مصرفی',-profit.foodCost,'food'],['هزینه‌های ثبت‌شده امروز',-profit.expenses,'expenses'],['سهم حقوق امروز',-profit.payroll,'payroll']]){dl.append(make('dt',{text:k}),make('dd',{'data-profit':id,text:CC.formatMoney(v)}))}
   card.append(dl,make('p',{class:'cafe-note',text:'هزینه‌ها از سندهای امروز دفتر کل (به‌جز بهای تمام‌شده و حقوق)؛ سهم حقوق = حقوق پایه ماهانه کارکنان فعال ÷ ۳۰.'}));
   grid.append(card);
  }
  // نیاز به توجه
  const att=attention(snap);
  const attCard=make('section',{class:'cafe-card',id:'cafeAttention'});
  attCard.append(make('div',{class:'cafe-card-hd'},[make('h3',{},[make('span',{text:'نیاز به توجه'}),make('span',{class:'cafe-count',text:CC.formatNumber(att.length)})])]));
  if(att.length){const ul=make('ul',{class:'cafe-list'});for(const it of att)ul.append(row(it));attCard.append(ul)}
  else attCard.append(make('div',{class:'cafe-empty'},[tile('check'),make('b',{text:'همه‌چیز مرتب است'}),make('span',{text:'تیکت دیرکرد، سفارش QR منتظر یا کمبود موجودی نداریم.'})]));
  grid.append(attCard);
  nodes.push(grid);
  // سفارش‌های جاری
  const cur=make('section',{class:'cafe-card',id:'cafeActiveOrders'});
  cur.append(make('div',{class:'cafe-card-hd'},[make('h3',{},[make('span',{text:'سفارش‌های جاری'}),make('span',{class:'cafe-count',text:CC.formatNumber(sum.openOrders)})])]));
  if(sum.activeOrders.length){
   const ul=make('ul',{class:'cafe-list'});
   for(const o of sum.activeOrders){
    const lead=make('span',{class:'cafe-num'});
    if(o.serviceType==='dine_in'&&o.tableName)lead.textContent=CC.faDigits(String(o.tableName).replace(/[^0-9۰-۹]/g,'').slice(0,3))||'';
    if(!lead.textContent)lead.append(ico(o.serviceType==='delivery'?'truck':o.serviceType==='dine_in'?'tables':'pos',20));
    const title=(o.tableName||({takeaway:'بیرون‌بر',counter:'پیشخوان',delivery:'ارسالی'}[o.serviceType]||'سفارش'));
    const numberEl=make('bdi',{text:o.number});
    const subParts=[];if(o.covers)subParts.push(CC.formatNumber(o.covers)+' نفر');if(o.waiterName)subParts.push(o.waiterName);
    const li=row({lead,title,sub:subParts.join(CC.SEPARATOR),badge:[CC.statusLabel(o.status),CC.statusTone(o.status)],page:'orders'});
    li.querySelector('.cafe-main span')?li.querySelector('.cafe-main span').prepend(numberEl,subParts.length?CC.SEPARATOR:''):li.querySelector('.cafe-main').append(make('span',{},[numberEl]));
    ul.append(li);
   }
   cur.append(ul);
  }else cur.append(make('div',{class:'cafe-empty'},[tile('inbox'),make('b',{text:'سفارش بازی نداریم'}),make('span',{text:'با «سفارش جدید» اولین سفارش امروز را ثبت کن.'})]));
  nodes.push(cur);
  if(r.enforced&&!r.operator)nodes.splice(1,0,make('div',{class:'cafe-card',style:'padding:12px 16px',id:'cafeSignInNudge'},[make('span',{text:'کنترل دسترسی فعال است. برای اینکه هر نفر فقط صفحه‌های کار خودش را ببیند، با PIN وارد شو.'}),make('button',{type:'button',class:'cafe-btn',style:'margin-inline-start:8px',text:'ورود کاربر',onclick:openSignIn})]));
  host.replaceChildren(...nodes);
 }

 /* ---------- هاب مدیریت ---------- */
 function renderManage(){
  const page=pageEl('manage');if(!page)return;
  let host=doc.getElementById('cafeManage');
  if(!host){
   host=make('div',{id:'cafeManage',class:'cafe-page'});page.append(host);
   const search=make('label',{class:'cafe-search'},[ico('search',20)]);
   const input=make('input',{type:'search',id:'cafeManageSearch',aria:'جستجو در ابزارهای مدیریت',placeholder:'جستجو: منو، انبار، مشتری، گزارش Z…'});
   search.append(input);
   const hub=make('div',{class:'cafe-hub',id:'cafeHub'});
   input.addEventListener('input',()=>{const q=input.value.trim();hub.querySelectorAll('[data-hub-page]').forEach(b=>{b.hidden=!!q&&!b.textContent.includes(q)})});
   const themeCard=make('section',{class:'cafe-card',style:'padding:16px',id:'cafeThemeCard'},[make('h3',{style:'margin:0 0 10px;font-size:var(--t-md)',text:'ظاهر'}),make('div',{class:'cafe-themes',id:'cafeThemeChoice',role:'group',aria:'انتخاب تم'})]);
   for(const [pref,label,icon] of [['light','روشن','sun'],['dark','تیره','moon'],['system','مطابق دستگاه','settings']]){const b=make('button',{type:'button',class:'cafe-btn','data-theme-pref':pref},[ico(icon,20),make('span',{text:label})]);b.addEventListener('click',()=>setTheme(pref));themeCard.lastChild.append(b)}
   host.append(search,hub,themeCard);
  }
  const hub=doc.getElementById('cafeHub');hub.replaceChildren();
  for(const m of CC.MANAGE_PAGES){
   if(!pageExists(m.page))continue;
   const b=make('button',{type:'button',class:'cafe-hub-item','data-hub-page':m.page},[tile(m.icon),make('span',{},[make('b',{text:labelFor(m.page)||m.label}),make('span',{class:'hint',text:m.hint})])]);
   b.addEventListener('click',()=>go(m.page));hub.append(b);
  }
  updateThemeControls();applyRole();
 }

 /* ---------- مشتریان ---------- */
 function renderCustomers(){
  const page=pageEl('customers');if(!page)return;
  let host=doc.getElementById('cafeCustomers');
  if(!host){
   host=make('div',{id:'cafeCustomers',class:'cafe-page'});page.append(host);
   const search=make('label',{class:'cafe-search'},[ico('search',20)]);
   const input=make('input',{type:'search',id:'cafeCustomerSearch',aria:'جستجوی مشتری با نام یا تلفن',placeholder:'نام یا شماره تلفن مشتری'});
   input.addEventListener('input',()=>renderCustomerRows());search.append(input);
   const card=make('section',{class:'cafe-card'},[make('div',{class:'cafe-card-hd'},[make('h3',{},[make('span',{text:'فهرست مشتریان'}),make('span',{class:'cafe-count',id:'cafeCustomerCount'})])]),make('ul',{class:'cafe-list',id:'cafeCustomerList'})]);
   host.append(search,card);
  }
  renderCustomerRows();
 }
 function renderCustomerRows(){
  const list=doc.getElementById('cafeCustomerList');if(!list)return;
  const q=CC.latinDigits((doc.getElementById('cafeCustomerSearch')||{}).value||'').trim();
  const rows=safe(()=>api().restaurantCustomerList(),[]).filter(c=>!q||c.name.includes(q)||CC.latinDigits(c.phone).includes(q));
  doc.getElementById('cafeCustomerCount').textContent=CC.formatNumber(rows.length);
  list.replaceChildren();
  if(!rows.length){list.append(make('li',{class:'cafe-empty'},[tile('users'),make('b',{text:q?'مشتری‌ای با این مشخصات پیدا نشد':'هنوز مشتری ثبت نشده است'}),make('span',{text:'مشتری‌ها هنگام سفارش با شماره تلفن عضو باشگاه می‌شوند.'})]));return}
  for(const c of rows.slice(0,200)){
   const sub=[c.phone?CC.faDigits(c.phone):'بدون تلفن',CC.formatNumber(c.visits)+' مراجعه',c.lastVisit?'آخرین: '+CC.formatJalali(c.lastVisit):''].filter(Boolean).join(CC.SEPARATOR);
   const trail=make('span',{class:'cafe-badge info',text:CC.formatNumber(c.points)+' امتیاز'});
   const li=row({icon:'usercircle',title:c.name,sub,trail});
   li.dataset.customer=c.id;
   const spend=make('b',{class:'cafe-amt',style:'white-space:nowrap;font-variant-numeric:tabular-nums',text:CC.formatMoney(c.spend)});li.insertBefore(spend,trail);
   if(c.phone&&pageExists('club')){const b=make('button',{type:'button',class:'cafe-btn cafe-go',aria:'پرونده باشگاه '+c.name},[ico('fwd',20)]);b.style.padding='0';b.addEventListener('click',()=>{go('club');const phone=doc.getElementById('rpCustomerPhone'),form=doc.getElementById('rpCustomerLookup');if(phone&&form){phone.value=c.phone;form.requestSubmit?form.requestSubmit():form.dispatchEvent(new Event('submit',{cancelable:true}));phone.scrollIntoView({block:'center'})}});li.append(b)}
   list.append(li);
  }
 }

 /* ---------- راه‌اندازی ---------- */
 function mount(){
  section=doc.getElementById('restaurantSection');nav=doc.getElementById('restWorkspaceNav');
  if(!section||!nav||section.dataset.cafeShell==='1')return !!(section&&section.dataset.cafeShell==='1');
  section.dataset.cafeShell='1';
  buildBottomNav();buildTopInfo();
  section.addEventListener('hesabyar:workspace',e=>onWorkspace(e.detail&&e.detail.id));
  section.addEventListener('hesabyar:restaurant-render',()=>{if(currentPage==='home')renderToday();else if(currentPage==='customers')renderCustomerRows();applyRole()});
  const cur=nav.querySelector('button[aria-current="page"]');currentPage=cur?cur.dataset.workspaceTarget:'home';
  onWorkspace(currentPage);renderManage();renderCustomers();
  afterOperatorChange(true);
  // تغییر کاربر از فرم کارکنان یا قفل خودکار بی‌کاری: نقش دوباره اعمال می‌شود
  setInterval(()=>{if(isCafe())afterOperatorChange(false)},1500);
  setInterval(()=>{if(isCafe()&&currentPage==='home'&&!doc.hidden)renderToday()},30000);
  return true;
 }
 function init(){
  applyTheme();
  if(mount())return;
  const obs=new MutationObserver(()=>{if(mount())obs.disconnect()});
  obs.observe(doc.body,{childList:true,subtree:true});
 }
 if(doc.readyState==='loading')doc.addEventListener('DOMContentLoaded',init,{once:true});else init();
 root.HesabyarCafeShell=Object.freeze({go,applyTheme,setTheme,themePref,renderToday,applyRole,openSignIn});
})(typeof window!=='undefined'?window:globalThis);
