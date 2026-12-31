/* حساب‌یار کافه — نمایشگر آشپزخانه (بازطراحی فاز ۴): کارت هر سفارش در سه ستون «در صف / در حال آماده‌سازی / آماده تحویل»،
 * زمان سپری‌شده با رنگ هشدار بر پایه آستانه‌های قابل تنظیم، دکمه‌های بزرگ برای بردن کل سفارش به مرحله بعد و تیک هر قلم،
 * بازگردانی آخرین اقدام، فیلتر ایستگاه، شمارش اقلام در صف، صدای اعلان سفارش تازه (پیش‌فرض خاموش، WebAudio بدون فایل)،
 * حالت تمام‌صفحه و «تابلوی مشتری» روی مانیتور دوم همان رایانه (ready-board.html با window.open، همگام با BroadcastChannel و رویداد storage).
 * فقط رابط کاربری است و از API موجود (restaurantKdsBoard، bumpRestaurantKitchenTickets، undoRestaurantKitchenBump، setRestaurantKdsSla، printDoc) استفاده می‌کند.
 * فهرست قدیم «تیکت‌های آشپزخانه» (#restKitchen) و KDS قدیم (#restOpenKds) دست‌نخورده زیر همین پنل می‌مانند.
 * ظاهر فقط از متغیرهای تم اصلی برنامه است؛ زمینه نمایشگر تیره‌ترین سطح تم (--bg) است. */
(function(root){
'use strict';
const doc=root.document;if(!doc)return;
const K=root.HesabyarCafeKdsCore;if(!K)return;
const CC=root.HesabyarCafeCore;
const ICONS=root.HesabyarCafeIcons||null;

const CSS=`
#cafeKds{background:var(--bg)!important;color:var(--text);border:1px solid var(--line);border-radius:18px;padding:14px}
#cafeKds button{font:inherit}
#cafeKds .cafe-kds-head{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;margin-bottom:10px}
#cafeKds .cafe-kds-title{display:flex;align-items:center;gap:10px;flex-wrap:wrap}
#cafeKds .cafe-kds-title h3{margin:0;font-size:20px}
#cafeKds .cafe-kds-clock{font-size:18px;font-weight:800;font-variant-numeric:tabular-nums;color:var(--muted)}
#cafeKds .cafe-kds-latechip{display:inline-flex;align-items:center;height:32px;padding:0 12px;border-radius:999px;background:var(--red);color:var(--bg);font-size:13px;font-weight:800}
#cafeKds .cafe-kds-latechip[hidden]{display:none}
#cafeKds .cafe-kds-tools{display:flex;gap:8px;flex-wrap:wrap;position:relative}
#cafeKds .cafe-kds-tool{display:inline-flex;align-items:center;gap:6px;min-height:48px;min-width:48px;padding:0 14px;border-radius:12px;border:1px solid var(--line);background:var(--panel2);color:var(--text);font-size:14px;font-weight:700;cursor:pointer}
#cafeKds .cafe-kds-tool[hidden]{display:none}
#cafeKds .cafe-kds-tool[aria-pressed="true"],#cafeKds .cafe-kds-tool[aria-expanded="true"]{border-color:var(--gold);color:var(--gold-bright,var(--gold))}
#cafeKds .cafe-kds-stations{display:flex;gap:8px;flex-wrap:wrap;margin-bottom:10px}
#cafeKds .cafe-kds-stations[hidden]{display:none}
#cafeKds .cafe-kds-stations button{min-height:48px;padding:0 16px;border-radius:999px;border:1px solid var(--line);background:var(--panel2);color:var(--text);font-size:15px;font-weight:700;cursor:pointer}
#cafeKds .cafe-kds-stations button[aria-pressed="true"]{border-color:var(--gold);background:var(--panel);color:var(--gold-bright,var(--gold))}
#cafeKds .cafe-kds-allday{display:flex;align-items:center;gap:8px;overflow-x:auto;padding:2px 0 10px;scrollbar-width:thin}
#cafeKds .cafe-kds-allday[hidden]{display:none}
#cafeKds .cafe-kds-allday>span{flex:none;font-size:13px;color:var(--muted)}
#cafeKds .cafe-kds-allday b{flex:none;display:inline-flex;gap:6px;align-items:center;height:36px;padding:0 12px;border-radius:10px;border:1px solid var(--line);background:var(--panel);font-size:14px;white-space:nowrap}
#cafeKds .cafe-kds-tabs{display:none;grid-template-columns:repeat(3,1fr);gap:4px;padding:4px;margin-bottom:10px;border-radius:14px;border:1px solid var(--line);background:var(--panel2)}
#cafeKds .cafe-kds-tabs button{min-height:48px;border-radius:10px;border:1px solid transparent;background:transparent;color:var(--muted);font-size:14px;font-weight:800;cursor:pointer}
#cafeKds .cafe-kds-tabs button[aria-selected="true"]{background:var(--panel);color:var(--text);border-color:var(--gold)}
#cafeKds .cafe-kds-cols{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px;align-items:start}
#cafeKds .cafe-kds-col{display:flex;flex-direction:column;gap:10px;min-width:0;padding:10px;border-radius:16px;border:1px solid var(--line);background:var(--panel2)}
#cafeKds .cafe-kds-colhead{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:2px 4px}
#cafeKds .cafe-kds-colhead h4{margin:0;font-size:17px}
#cafeKds .cafe-kds-colcount{min-width:32px;height:32px;padding:0 8px;display:grid;place-items:center;border-radius:10px;background:var(--panel);border:1px solid var(--line);font-size:15px;font-weight:800}
#cafeKds .cafe-kds-list{display:flex;flex-direction:column;gap:10px}
#cafeKds .cafe-kds-empty{padding:18px 12px;border:1px dashed var(--line);border-radius:14px;color:var(--muted);font-size:14px;text-align:center}
#cafeKds .cafe-kds-card{display:flex;flex-direction:column;gap:8px;padding:12px;border-radius:16px;border:1px solid var(--line);background:var(--panel)}
#cafeKds .cafe-kds-card[data-level="warn"]{border-color:var(--gold);box-shadow:inset 0 0 0 1px var(--gold)}
#cafeKds .cafe-kds-card[data-level="late"]{border-color:var(--red);box-shadow:inset 0 0 0 2px var(--red)}
#cafeKds .cafe-kds-cardhead{display:flex;align-items:flex-start;justify-content:space-between;gap:8px}
#cafeKds .cafe-kds-num{font-size:28px;font-weight:900;line-height:1.1}
#cafeKds .cafe-kds-paid{display:inline-flex;align-items:center;height:26px;margin-top:4px;padding:0 10px;border-radius:999px;border:1px solid var(--green);color:var(--green);font-size:12px;font-weight:800}
#cafeKds .cafe-kds-place{display:block;margin-top:2px;font-size:15px;font-weight:700;color:var(--muted)}
#cafeKds .cafe-kds-timer{flex:none;display:inline-flex;align-items:center;height:36px;padding:0 12px;border-radius:10px;background:var(--panel2);border:1px solid var(--line);font-size:18px;font-weight:900;font-variant-numeric:tabular-nums;direction:ltr}
#cafeKds .cafe-kds-card[data-level="warn"] .cafe-kds-timer{background:var(--gold);color:var(--bg);border-color:var(--gold)}
#cafeKds .cafe-kds-card[data-level="late"] .cafe-kds-timer{background:var(--red);color:var(--bg);border-color:var(--red)}
#cafeKds .cafe-kds-card[data-level="done"] .cafe-kds-timer{color:var(--green)}
#cafeKds .cafe-kds-timer svg{display:none;margin-inline-end:4px}
#cafeKds .cafe-kds-card[data-level="late"] .cafe-kds-timer svg{display:inline-block}
#cafeKds .cafe-kds-card[data-level="late"] .cafe-kds-num{color:var(--red)}
#cafeKds .cafe-kds-items{display:flex;flex-direction:column;gap:6px;margin:0;padding:0;list-style:none}
#cafeKds .cafe-kds-item{display:grid;grid-template-columns:auto minmax(0,1fr) auto;align-items:center;gap:10px;width:100%;min-height:52px;padding:6px 10px;border-radius:12px;border:1px solid var(--line);background:var(--panel2);color:var(--text);text-align:start;cursor:pointer}
#cafeKds .cafe-kds-item:disabled{cursor:default}
#cafeKds .cafe-kds-qty{font-size:20px;font-weight:900;font-variant-numeric:tabular-nums}
#cafeKds .cafe-kds-name{font-size:18px;font-weight:800;line-height:1.4}
#cafeKds .cafe-kds-mods{display:block;font-size:14px;font-weight:700;color:var(--gold-bright,var(--gold))}
#cafeKds .cafe-kds-mark{font-size:13px;font-weight:800;color:var(--muted);white-space:nowrap}
#cafeKds .cafe-kds-item[data-status="preparing"] .cafe-kds-mark{color:var(--gold-bright,var(--gold))}
#cafeKds .cafe-kds-item[data-status="ready"]{border-color:var(--green)}
#cafeKds .cafe-kds-item[data-status="ready"] .cafe-kds-name{text-decoration:line-through;color:var(--muted)}
#cafeKds .cafe-kds-item[data-status="ready"] .cafe-kds-mark{color:var(--green)}
#cafeKds .cafe-kds-note{padding:8px 10px;border-radius:10px;border:1px solid var(--gold);color:var(--gold-bright,var(--gold));font-size:14px;font-weight:700}
#cafeKds .cafe-kds-meta{font-size:13px;color:var(--muted)}
#cafeKds .cafe-kds-actions{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:8px}
#cafeKds .cafe-kds-go{min-height:56px;border-radius:14px;font-size:17px;font-weight:900;cursor:pointer}
#cafeKds .cafe-kds-print{min-width:56px;min-height:56px;border-radius:14px;cursor:pointer;display:grid;place-items:center}
#cafeKds .cafe-kds-pop{position:absolute;inset-inline-end:0;top:calc(100% + 6px);z-index:30;width:min(340px,92vw);display:flex;flex-direction:column;gap:12px;padding:14px;border-radius:16px;border:1px solid var(--line);background:var(--panel);box-shadow:0 12px 30px rgba(0,0,0,.35)}
#cafeKds .cafe-kds-pop[hidden]{display:none}
#cafeKds .cafe-kds-pop h4{margin:0;font-size:16px}
#cafeKds .cafe-kds-pop label{display:flex;align-items:center;justify-content:space-between;gap:10px;min-height:48px;font-size:14px;color:var(--text)}
#cafeKds .cafe-kds-pop input[type="checkbox"]{width:24px;height:24px;min-height:0}
#cafeKds .cafe-kds-pop input[type="text"]{width:90px;min-height:48px;font-size:16px;text-align:center}
#cafeKds .cafe-kds-pop small{font-size:12px;color:var(--muted)}
#cafeKds .cafe-kds-pop button{min-height:48px}
#cafeKds .cafe-kds-status{font-size:13px;line-height:20px;color:var(--muted)}
#cafeKds.cafe-kds--full{position:fixed;inset:0;z-index:2100;margin:0;border-radius:0;overflow:auto;padding:16px}
#cafeKds:fullscreen{overflow:auto;padding:16px}
#cafeKds.cafe-kds--full .cafe-kds-name{font-size:20px}
@media (max-width:899px){
 #cafeKds{padding:10px}
 #cafeKds .cafe-kds-tabs{display:grid}
 #cafeKds .cafe-kds-cols{grid-template-columns:minmax(0,1fr)}
 #cafeKds .cafe-kds-col:not([data-active="true"]){display:none}
 #cafeKds .cafe-kds-col{padding:0;border:0;background:transparent}
 #cafeKds .cafe-kds-colhead{display:none}
}
@media (min-width:900px) and (max-width:1199px){#cafeKds .cafe-kds-name{font-size:17px}}
@media print{#cafeKds{display:none}}
`;
function ico(name,size){if(ICONS&&ICONS.has&&ICONS.has(name)){const s=ICONS.element(name,size||20);s.setAttribute('aria-hidden','true');return s}return null}
function make(tag,props={},children=[]){const n=doc.createElement(tag);for(const [k,v] of Object.entries(props)){if(v===undefined||v===null||v===false)continue;if(k==='text')n.textContent=v;else if(k==='class')n.className=v;else if(k==='aria')n.setAttribute('aria-label',v);else if(k in n&&!k.startsWith('data-')&&!k.startsWith('aria-')&&k!=='role'&&k!=='for')n[k]=v;else n.setAttribute(k,v===true?'':v)}for(const c of children)if(c!==null&&c!==undefined&&c!==false)n.append(c);return n}
const fa=K.faDigits;
const STATUS_MARK={queued:'در صف',preparing:'در حال پخت',ready:'آماده'};
const TAB_LABELS={queued:'در صف',preparing:'در حال پخت',ready:'آماده'};

function mount(ctx){
 const {api,section}=ctx||{};if(!api||!section||typeof api.restaurantKdsBoard!=='function')return null;
 const storage=root.localStorage;
 const notify=(m,err)=>{try{ctx.notify(m,err)}catch{}};
 if(!doc.getElementById('cafeKdsStyle')){const st=make('style',{id:'cafeKdsStyle'});st.textContent=CSS;doc.head.append(st)}
 const page=section.querySelector('[data-workspace-page="kitchen"]');
 const legacy=doc.getElementById('restKitchen')?.closest('.panel');
 const panel=make('div',{class:'panel cafe-kds',id:'cafeKds','data-restaurant-page':'cafe-kds','data-restaurant-group':'kitchen',role:'region',aria:'نمایشگر آشپزخانه'});
 if(page){const title=page.querySelector('.rest-workspace-title');if(title)title.after(panel);else page.prepend(panel)}
 else if(legacy)legacy.before(panel);else section.append(panel);

 let settings=K.readSettings(storage),activeTab='queued',undo=null,cols={queued:[],preparing:[],ready:[]},sig='',prevQueued=null,lastBoardSig='',busy=false,beeps=0,audio=null,tick=0;

 /* ---------- ساختار ---------- */
 const clock=make('span',{class:'cafe-kds-clock',id:'cafeKdsClock'});
 const lateChip=make('span',{class:'cafe-kds-latechip',id:'cafeKdsLate',role:'status',hidden:true});
 const undoBtn=make('button',{type:'button',class:'cafe-kds-tool',id:'cafeKdsUndo',hidden:true},[ico('undo',18),make('span',{text:'بازگردانی آخرین اقدام'})]);
 const boardBtn=make('button',{type:'button',class:'cafe-kds-tool',id:'cafeKdsBoardBtn',title:'نمایش شماره سفارش‌های آماده برای مشتری روی مانیتور دوم'},[ico('screen',18),make('span',{text:'تابلوی مشتری'})]);
 const fullBtn=make('button',{type:'button',class:'cafe-kds-tool',id:'cafeKdsFull','aria-pressed':'false'},[ico('maximize',18),make('span',{text:'تمام‌صفحه'})]);
 const setBtn=make('button',{type:'button',class:'cafe-kds-tool',id:'cafeKdsSettingsBtn','aria-expanded':'false','aria-controls':'cafeKdsSettings'},[ico('settings',18),make('span',{text:'تنظیمات نمایشگر'})]);
 const soundBox=make('input',{type:'checkbox',id:'cafeKdsSound'});
 const warnIn=make('input',{type:'text',id:'cafeKdsWarn',inputMode:'numeric',autocomplete:'off',aria:'آستانه هشدار به دقیقه'});
 const lateIn=make('input',{type:'text',id:'cafeKdsLateIn',inputMode:'numeric',autocomplete:'off',aria:'آستانه دیرکرد به دقیقه'});
 const saveTh=make('button',{type:'button',class:'primary',id:'cafeKdsSaveThresholds',text:'ذخیره زمان‌های هشدار'});
 const pop=make('div',{class:'cafe-kds-pop',id:'cafeKdsSettings',hidden:true,role:'group',aria:'تنظیمات نمایشگر آشپزخانه'},[
  make('h4',{text:'تنظیمات نمایشگر'}),
  make('label',{for:'cafeKdsSound'},[make('span',{text:'صدای سفارش تازه'}),soundBox]),
  make('small',{text:'با رسیدن تیکت تازه یک بوق کوتاه پخش می‌شود. پیش‌فرض خاموش است و فقط روی همین دستگاه ذخیره می‌شود.'}),
  make('label',{for:'cafeKdsWarn'},[make('span',{text:'رنگ هشدار پس از چند دقیقه'}),warnIn]),
  make('label',{for:'cafeKdsLateIn'},[make('span',{text:'رنگ دیرکرد پس از چند دقیقه'}),lateIn]),
  saveTh
 ]);
 const tools=make('div',{class:'cafe-kds-tools'},[undoBtn,boardBtn,fullBtn,setBtn,pop]);
 const head=make('div',{class:'cafe-kds-head'},[make('div',{class:'cafe-kds-title'},[make('h3',{text:'نمایشگر آشپزخانه'}),clock,lateChip]),tools]);
 const stations=make('div',{class:'cafe-kds-stations',id:'cafeKdsStations',role:'group',aria:'ایستگاه آشپزخانه',hidden:true});
 const allday=make('div',{class:'cafe-kds-allday',id:'cafeKdsAllDay',hidden:true,aria:'اقلام در صف'});
 const tabs=make('div',{class:'cafe-kds-tabs',id:'cafeKdsTabs',role:'tablist',aria:'مرحله‌های آشپزخانه'});
 const colEls={},listEls={},countEls={},tabEls={};
 for(const st of K.STAGES){
  countEls[st]=make('span',{class:'cafe-kds-colcount','data-count':st,text:'۰'});
  listEls[st]=make('div',{class:'cafe-kds-list',role:'list'});
  colEls[st]=make('section',{class:'cafe-kds-col','data-stage':st,id:'cafeKdsCol-'+st,role:'tabpanel','aria-label':K.STAGE_LABELS[st]},[make('div',{class:'cafe-kds-colhead'},[make('h4',{text:K.STAGE_LABELS[st]}),countEls[st]]),listEls[st]]);
  tabEls[st]=make('button',{type:'button',role:'tab',id:'cafeKdsTab-'+st,'aria-controls':'cafeKdsCol-'+st,'data-stage':st,'aria-selected':'false'});
  tabEls[st].addEventListener('click',()=>{activeTab=st;paintTabs()});
  tabs.append(tabEls[st]);
 }
 const colsEl=make('div',{class:'cafe-kds-cols',id:'cafeKdsCols'},K.STAGES.map(s=>colEls[s]));
 const status=make('div',{class:'cafe-kds-status',id:'cafeKdsStatus',role:'status','aria-live':'polite'});
 panel.append(head,stations,allday,tabs,colsEl,status);

 /* ---------- داده ---------- */
 function thresholds(){try{const s=api.restaurantBackofficeSettings?.();return K.normalizeThresholds(s||K.DEFAULT_THRESHOLDS)}catch{return {...K.DEFAULT_THRESHOLDS}}}
 function stationList(){try{return (api.restaurantStations?.()||[]).filter(s=>s&&s.id&&s.active!==false)}catch{return []}}
 function stationId(){const list=stationList();return settings.station&&list.some(s=>s.id===settings.station)?settings.station:''}
 function board(sid){try{return api.restaurantKdsBoard(undefined,sid?{stationId:sid}:{})}catch{return []}}
 function themeNow(){const out={};try{const cs=root.getComputedStyle(doc.documentElement);for(const k of K.THEME_VARS){const v=cs.getPropertyValue(k).trim();if(v)out[k]=v}}catch{}return out}

 /* ---------- تابلوی مشتری: همیشه از همه ایستگاه‌ها ---------- */
 let channel=null;try{if(typeof root.BroadcastChannel==='function')channel=new root.BroadcastChannel(K.READY_CHANNEL)}catch{channel=null}
 function boardSnap(){const all=K.buildColumns(board(''),{thresholds:thresholds()});return K.boardSnapshot(all,{theme:themeNow()})}
 function publish(force){
  const snap=boardSnap(),s=K.snapshotSignature(snap);
  if(!force&&s===lastBoardSig)return snap;lastBoardSig=s;
  try{storage.setItem(K.READY_STORAGE_KEY,JSON.stringify(snap))}catch{}
  try{channel&&channel.postMessage({type:'snapshot',snapshot:snap})}catch{}
  return snap;
 }
 if(channel)channel.onmessage=e=>{if(e&&e.data&&e.data.type==='hello')publish(true)};
 function openBoard(){
  publish(true);
  let w=null;try{w=root.open('./ready-board.html','hesabyarReadyBoard','popup=yes,width=1280,height=720')}catch{w=null}
  if(!w){setStatus('مرورگر پنجره تابلو را باز نکرد؛ اجازه پنجره بازشو را بدهید و دوباره بزنید.');return null}
  try{w.focus()}catch{}
  setStatus('تابلوی مشتری باز شد؛ آن را به مانیتور دوم بکشید و تمام‌صفحه کنید.');return w;
 }

 /* ---------- صدا ---------- */
 function beep(){
  beeps++;
  try{const AC=root.AudioContext||root.webkitAudioContext;if(!AC)return;audio=audio||new AC();if(audio.state==='suspended')audio.resume().catch(()=>{});
   const t=audio.currentTime;for(const [i,f] of [[0,880],[1,1175]]){const o=audio.createOscillator(),g=audio.createGain();o.type='sine';o.frequency.value=f;g.gain.setValueAtTime(0.0001,t+i*0.18);g.gain.exponentialRampToValueAtTime(0.25,t+i*0.18+0.02);g.gain.exponentialRampToValueAtTime(0.0001,t+i*0.18+0.16);o.connect(g).connect(audio.destination);o.start(t+i*0.18);o.stop(t+i*0.18+0.17)}
  }catch{}
 }

 /* ---------- اقدام‌ها ---------- */
 function setStatus(text){status.textContent=text||''}
 // قفل ارسال مشترک (همان قرارداد #237/#239): هر نوشتن آشپزخانه (آماده/تحویل، بازگردانی، زمان هشدار) تا پایان ذخیره کلیک دوم را نادیده می‌گیرد
 // و دکمه زده‌شده غیرفعال و aria-busy می‌شود.
 const writeLock=CC.createSubmitLock();
 async function bump(ids,target,label,button){
  if(busy||writeLock.isPending()||!ids.length)return;
  await writeLock.run([button,undoBtn],async()=>{busy=true;
  try{
   const fn=()=>api.bumpRestaurantKitchenTickets(ids,target);
   const result=ctx.run?await ctx.run(fn):fn();
   if(result&&result.operationId&&Array.isArray(result.changes)&&result.changes.length){undo=K.undoEntry(result,label);setStatus(label+' ثبت شد.')}
  }catch(e){notify(e.message,true)}finally{busy=false}});
  refresh(true);
 }
 async function doUndo(){
  if(busy||writeLock.isPending())return;
  if(!K.canUndo(undo)){undo=null;paintUndo();return}
  const entry=undo;
  await writeLock.run(undoBtn,async()=>{busy=true;
  try{const fn=()=>api.undoRestaurantKitchenBump({operationId:entry.operationId,changes:entry.changes});const r=ctx.run?await ctx.run(fn):fn();if(r&&r.undone===true){undo=null;setStatus('«'+entry.label+'» برگشت خورد.')}}
  catch(e){notify(e.message,true)}finally{busy=false}});
  refresh(true);
 }
 function reprint(card){
  const round=Math.max(1,...card.tickets.map(t=>t.round||1));
  try{const p=ctx.printDoc&&ctx.printDoc('kot',card.orderId,{round});if(p&&p.catch)p.catch(e=>notify(e.message,true))}catch(e){notify(e.message,true)}
 }
 const isFull=()=>panel.classList.contains('cafe-kds--full');
 function enterFull(){panel.classList.add('cafe-kds--full');fullBtn.setAttribute('aria-pressed','true');fullBtn.querySelector('span').textContent='خروج از تمام‌صفحه';try{const r=panel.requestFullscreen&&panel.requestFullscreen();if(r&&r.catch)r.catch(()=>{})}catch{}refresh(true)}
 function exitFull(){panel.classList.remove('cafe-kds--full');fullBtn.setAttribute('aria-pressed','false');fullBtn.querySelector('span').textContent='تمام‌صفحه';try{if(doc.fullscreenElement===panel&&doc.exitFullscreen){const r=doc.exitFullscreen();if(r&&r.catch)r.catch(()=>{})}}catch{}}
 doc.addEventListener('fullscreenchange',()=>{if(!doc.fullscreenElement&&isFull())exitFull()});
 function onKey(e){if(e.key==='Escape'&&isFull()&&!e.defaultPrevented){if(!pop.hidden){pop.hidden=true;setBtn.setAttribute('aria-expanded','false');return}exitFull()}else if(e.key==='Escape'&&!pop.hidden){pop.hidden=true;setBtn.setAttribute('aria-expanded','false')}}
 doc.addEventListener('keydown',onKey);

 undoBtn.addEventListener('click',doUndo);
 boardBtn.addEventListener('click',openBoard);
 fullBtn.addEventListener('click',()=>isFull()?exitFull():enterFull());
 setBtn.addEventListener('click',()=>{const open=pop.hidden;pop.hidden=!open;setBtn.setAttribute('aria-expanded',String(open));if(open){const t=thresholds();warnIn.value=fa(t.warnMinutes);lateIn.value=fa(t.lateMinutes);soundBox.checked=settings.sound}});
 soundBox.addEventListener('change',()=>{settings=K.writeSettings(storage,{sound:soundBox.checked});if(settings.sound){try{const AC=root.AudioContext||root.webkitAudioContext;if(AC){audio=audio||new AC();audio.resume&&audio.resume().catch(()=>{})}}catch{}}setStatus(settings.sound?'صدای سفارش تازه روشن شد.':'صدای سفارش تازه خاموش شد.')});
 saveTh.addEventListener('click',async()=>{
  if(writeLock.isPending())return;
  let t;try{t=K.parseThresholds(warnIn.value,lateIn.value)}catch(e){notify(e.message,true);setStatus(e.message);return}
  if(typeof api.setRestaurantKdsSla!=='function')return;
  const fn=()=>api.setRestaurantKdsSla(t.warnMinutes,t.lateMinutes);
  const r=await writeLock.run(saveTh,async()=>ctx.run?await ctx.run(fn):fn());
  if(r!==undefined){setStatus('زمان‌های هشدار ذخیره شد: هشدار از '+fa(t.warnMinutes)+' و دیرکرد از '+fa(t.lateMinutes)+' دقیقه.');refresh(true)}
 });

 /* ---------- نمایش ---------- */
 function paintTabs(){for(const st of K.STAGES){const on=st===activeTab;tabEls[st].setAttribute('aria-selected',String(on));tabEls[st].tabIndex=on?0:-1;colEls[st].dataset.active=String(on)}}
 function paintUndo(){const ok=K.canUndo(undo);undoBtn.hidden=!ok;if(ok)undoBtn.setAttribute('aria-label','بازگردانی آخرین اقدام: '+undo.label)}
 function paintStations(){
  const list=stationList();stations.hidden=!list.length;if(!list.length)return;
  const cur=stationId();stations.replaceChildren();
  for(const s of [{id:'',name:'همه ایستگاه‌ها'},...list]){const b=make('button',{type:'button','data-station':s.id,'aria-pressed':String(s.id===cur),text:s.name});b.addEventListener('click',()=>{settings=K.writeSettings(storage,{station:s.id});prevQueued=null;refresh(true)});stations.append(b)}
 }
 function itemNode(card,t){
  const mods=[(t.modifiers||[]).join('، '),t.note].filter(Boolean).join('، ');
  const act=K.itemAction(t);
  const b=make('button',{type:'button',class:'cafe-kds-item','data-ticket':t.id,'data-status':t.status,disabled:!act,aria:(act?'علامت آماده برای ':'')+fa(K.formatNumber(t.quantity))+' '+t.itemName+(mods?'، '+mods:'')+'، سفارش '+fa(card.number)+(act?'':'، '+STATUS_MARK[t.status])},[
   make('span',{class:'cafe-kds-qty',text:K.formatNumber(t.quantity)+'×'}),
   make('span',{},[make('span',{class:'cafe-kds-name',text:t.itemName}),mods?make('span',{class:'cafe-kds-mods',text:mods}):null,t.round>1?make('span',{class:'cafe-kds-meta',text:'دور '+fa(t.round)}):null]),
   make('span',{class:'cafe-kds-mark',text:STATUS_MARK[t.status]||''})]);
  if(act)b.addEventListener('click',()=>bump(act.ticketIds,act.target,t.itemName+' آماده',b));
  return make('li',{},[b]);
 }
 function cardNode(card){
  const action=K.cardAction(card);
  const el=make('article',{class:'cafe-kds-card',role:'listitem','data-order':card.orderId,'data-stage':card.stage,'data-level':card.level,'data-oldest':card.oldest||'',aria:'سفارش '+fa(card.number)+(card.place?'، '+card.place:'')});
  el.append(make('div',{class:'cafe-kds-cardhead'},[
   make('div',{},[make('div',{class:'cafe-kds-num',text:fa(card.number)}),make('span',{class:'cafe-kds-place',text:[card.place,card.waiterName].filter(Boolean).join('، ')}),card.paid?make('span',{class:'cafe-kds-paid',text:'پرداخت‌شده'}):null]),
   make('span',{class:'cafe-kds-timer',aria:'زمان سپری‌شده'},[ico('alert',16),make('span',{'data-timer':'',text:K.formatElapsed(card.elapsedSeconds)})])]));
  el.append(make('ul',{class:'cafe-kds-items'},card.tickets.map(t=>itemNode(card,t))));
  if(card.notes)el.append(make('div',{class:'cafe-kds-note',text:card.notes}));
  const acts=make('div',{class:'cafe-kds-actions'});
  if(action&&action.ticketIds.length){const go=make('button',{type:'button',class:'primary cafe-kds-go','data-action':action.target,aria:action.label+'، سفارش '+fa(card.number)},[make('span',{text:action.label})]);go.addEventListener('click',()=>bump(action.ticketIds,action.target,action.label+' سفارش '+fa(card.number),go));acts.append(go)}
  else acts.append(make('span'));
  const pr=make('button',{type:'button',class:'secondary cafe-kds-print',aria:'چاپ دوباره سفارش '+fa(card.number),title:'چاپ دوباره فیش این سفارش'},[ico('print',22)||make('span',{text:'چاپ'})]);
  pr.addEventListener('click',()=>reprint(card));acts.append(pr);
  el.append(acts);
  return el;
 }
 function render(){
  const c=K.counts(cols);
  for(const st of K.STAGES){
   countEls[st].textContent=fa(c[st]);
   tabEls[st].textContent=TAB_LABELS[st]+' '+fa(c[st]);tabEls[st].setAttribute('aria-label',K.STAGE_LABELS[st]+'، '+fa(c[st])+' سفارش');
   listEls[st].replaceChildren(...(cols[st].length?cols[st].map(cardNode):[make('div',{class:'cafe-kds-empty',text:st==='queued'?'سفارشی در صف نیست.':st==='preparing'?'چیزی در حال آماده‌سازی نیست.':'هنوز سفارشی آماده تحویل نیست.'})]));
  }
  const ad=K.allDay(cols);allday.hidden=!ad.length;
  allday.replaceChildren(make('span',{text:'در صف:'}),...ad.slice(0,12).map(x=>make('b',{},[make('span',{text:x.name}),make('span',{text:fa(K.formatNumber(x.qty))})])));
  paintLate(c);paintTabs();paintUndo();
 }
 function paintLate(c){lateChip.hidden=!c.late;lateChip.textContent=fa(c.late)+' دیرکرد'}
 function paintClock(){try{clock.textContent=new Date().toLocaleTimeString('fa-IR',{hour:'2-digit',minute:'2-digit'})}catch{clock.textContent=''}}
 /* هر ثانیه فقط زمان و رنگ کارت‌ها به‌روز می‌شود؛ ساختار فقط با تغییر داده دوباره ساخته می‌شود. */
 function tickTimers(){
  const th=thresholds(),now=Date.now();let late=0;
  for(const st of K.STAGES)for(const card of cols[st]){if(!card.oldest)continue;const sec=Math.max(0,Math.floor((now-Date.parse(card.oldest))/1000));card.elapsedSeconds=sec;card.level=K.levelFor(sec,th,card.stage);if(card.level==='late')late++;
   const el=listEls[st].querySelector('[data-order="'+card.orderId+'"]');if(el){el.dataset.level=card.level;const t=el.querySelector('[data-timer]');if(t)t.textContent=K.formatElapsed(sec)}}
  paintLate({late});paintClock();paintUndo();
 }
 function refresh(force){
  paintStations();
  const sid=stationId(),b=board(sid);
  const next=K.buildColumns(b,{thresholds:thresholds()});
  const s=sid+'|'+JSON.stringify(K.STAGES.map(st=>next[st].map(c=>[c.orderId,c.paid?1:0,c.tickets.map(t=>t.id+t.status)])));
  const q=K.newQueuedTickets(prevQueued,next);
  if(q.fresh.length&&settings.sound)beep();
  prevQueued=q.ids;
  if(force||s!==sig){sig=s;cols=next;render()}
  else{cols=next;tickTimers()}
  paintClock();
  publish(false);
 }
 const visible=()=>panel.getClientRects().length>0;
 function startTimer(){if(tick)return;tick=root.setInterval(()=>{if(visible())tickTimers()},1000)}
 section.addEventListener('hesabyar:workspace',e=>{if(e.detail&&e.detail.id==='kitchen')refresh(true)});
 startTimer();refresh(true);
 const handle={refresh,openBoard,publish,enterFull,exitFull,state:()=>JSON.parse(JSON.stringify({cols,settings,undo,beeps})),destroy:()=>{root.clearInterval(tick);tick=0;doc.removeEventListener('keydown',onKey);try{channel&&channel.close()}catch{}panel.remove()}};
 section.__cafeKds=handle;root.HesabyarCafeKdsUI=handle;
 return handle;
}
root.HesabyarCafeKds=Object.freeze({mount});
if(typeof module!=='undefined'&&module.exports)module.exports={mount};
})(typeof window!=='undefined'?window:globalThis);
