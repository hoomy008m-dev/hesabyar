/* حساب‌یار کافه — منطق خالص نمایشگر آشپزخانه و تابلوی «سفارش آماده است» (بازطراحی فاز ۴).
 * ستون‌بندی سفارش‌ها (در صف / در حال آماده‌سازی / آماده تحویل)، سطح هشدار زمان با آستانه‌های قابل تنظیم، شمارش اقلام در صف،
 * اقدام بعدی هر کارت، تشخیص تیکت تازه برای صدای اعلان، تنظیمات محلی (صدا پیش‌فرض خاموش) و قالب پیام تابلوی مشتری.
 * تابلوی مشتری فقط شماره سفارش می‌گیرد: نه نام، نه مبلغ، نه نام اقلام. بدون DOM؛ در مرورگر و Node هر دو اجرا می‌شود. */
(function(root){
'use strict';
const SETTINGS_KEY='hesabyar_cafe_kds_settings_v1';
/* کلید تابلوی مشتری عمداً با «hesabyar_» شروع نمی‌شود تا در مخزن رمزگذاری‌شده نرود و صفحه تابلو (که مخزن را باز نمی‌کند) بتواند آن را بخواند.
 * محتوای آن فقط شماره سفارش‌ها و رنگ‌های تم است. */
const READY_STORAGE_KEY='hesabyar-ready-board-v1';
const READY_CHANNEL='hesabyar-cafe-ready-board';
const STAGES=Object.freeze(['queued','preparing','ready']);
const STAGE_LABELS=Object.freeze({queued:'در صف',preparing:'در حال آماده‌سازی',ready:'آماده تحویل'});
const FLOW=Object.freeze(['queued','preparing','ready','served']);
const ACTIONS=Object.freeze({queued:{target:'preparing',label:'شروع پخت'},preparing:{target:'ready',label:'همه آماده'},ready:{target:'served',label:'تحویل به مشتری'}});
const SERVICE_LABELS=Object.freeze({dine_in:'سالن',takeaway:'بیرون‌بر',delivery:'پیک'});
const THEME_VARS=Object.freeze(['--bg','--panel','--panel2','--text','--muted','--line','--gold','--gold-bright','--green','--red']);
const DEFAULT_THRESHOLDS=Object.freeze({warnMinutes:10,lateMinutes:15});
const MAX_BOARD=60;

const FA='۰۱۲۳۴۵۶۷۸۹';
function faDigits(v){return String(v===undefined||v===null?'':v).replace(/[0-9]/g,d=>FA[d])}
function formatNumber(n){return new Intl.NumberFormat('fa-IR').format(Math.round(Number(n)||0))}
function pad2(n){return String(n).padStart(2,'0')}
/** زمان سپری‌شده به شکل «۰۴:۱۲» و بالای یک ساعت «۱:۰۵:۰۰»، همه با رقم فارسی. */
function formatElapsed(seconds){const s=Math.max(0,Math.floor(Number(seconds)||0)),h=Math.floor(s/3600),m=Math.floor((s%3600)/60),r=s%60;return faDigits(h?h+':'+pad2(m)+':'+pad2(r):pad2(m)+':'+pad2(r))}
/** شماره کوتاه سفارش برای مشتری: «R-000012» ← «12». */
function shortNumber(orderNumber){const m=String(orderNumber||'').match(/(\d+)\s*$/);if(!m)return String(orderNumber||'').trim().slice(0,12);return String(Number(m[1]))}

function normalizeThresholds(t){
 const w=Math.floor(Number(t&&t.warnMinutes)),l=Math.floor(Number(t&&t.lateMinutes));
 if(!Number.isFinite(w)||!Number.isFinite(l)||w<1||l>240||l<=w)return {...DEFAULT_THRESHOLDS};
 return {warnMinutes:w,lateMinutes:l};
}
/** آستانه‌های واردشده کاربر؛ خطای فارسی برمی‌گرداند و مقدار پیش‌فرض نمی‌سازد. */
function parseThresholds(warn,late){
 const toInt=v=>{const s=String(v===undefined||v===null?'':v).replace(/[۰-۹]/g,d=>String(FA.indexOf(d))).replace(/[٠-٩]/g,d=>String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))).trim();return /^\d+$/.test(s)?Number(s):NaN};
 const w=toInt(warn),l=toInt(late);
 if(!Number.isInteger(w)||w<1||w>180)throw Error('آستانه هشدار باید عددی بین ۱ تا ۱۸۰ دقیقه باشد.');
 if(!Number.isInteger(l)||l<=w||l>240)throw Error('آستانه دیرکرد باید بیشتر از آستانه هشدار و حداکثر ۲۴۰ دقیقه باشد.');
 return {warnMinutes:w,lateMinutes:l};
}
/** سطح رنگ زمان: عادی، هشدار (از آستانه هشدار)، دیر (از آستانه دیرکرد). سفارش آماده سطح «done» دارد. */
function levelFor(seconds,thresholds,stage){
 if(stage==='ready')return 'done';
 const t=normalizeThresholds(thresholds),s=Math.max(0,Number(seconds)||0);
 return s>=t.lateMinutes*60?'late':s>=t.warnMinutes*60?'warn':'ok';
}
/** مرحله کل سفارش از روی تیکت‌های فعال آن: اگر قلمی در صف است «در صف»، وگرنه اگر قلمی در دست آماده‌سازی است همان، وگرنه «آماده». */
function orderStage(tickets){const st=(tickets||[]).map(t=>t.status);if(st.includes('queued'))return 'queued';if(st.includes('preparing'))return 'preparing';return 'ready'}

/** گروه‌های restaurantKdsBoard را به سه ستون می‌برد؛ هر ستون از قدیمی‌ترین سفارش شروع می‌شود. */
function buildColumns(board,opts={}){
 const now=typeof opts.now==='number'?opts.now:Date.now(),th=normalizeThresholds(opts.thresholds||DEFAULT_THRESHOLDS);
 const cols={queued:[],preparing:[],ready:[]};
 for(const g of board||[]){
  const tickets=(g.tickets||[]).filter(t=>STAGES.includes(t.status));if(!tickets.length)continue;
  const stage=orderStage(tickets),oldest=Date.parse(g.oldest),elapsed=Number.isFinite(oldest)?Math.max(0,Math.floor((now-oldest)/1000)):Math.max(0,Number(g.elapsedSeconds)||0);
  const place=g.tableName||SERVICE_LABELS[g.serviceType]||'';
  cols[stage].push({orderId:String(g.orderId),orderNumber:String(g.orderNumber||''),number:shortNumber(g.orderNumber),place,serviceType:g.serviceType||'',paid:g.paid===true,waiterName:g.waiterName||'',notes:g.notes||'',stage,oldest:Number.isFinite(oldest)?new Date(oldest).toISOString():null,elapsedSeconds:elapsed,level:levelFor(elapsed,th,stage),
   tickets:tickets.map(t=>({id:String(t.id),itemName:String(t.itemName||''),quantity:Number(t.quantity)||0,modifiers:Array.isArray(t.modifiers)?t.modifiers.slice():[],note:t.note||'',round:Number(t.round)||1,status:t.status}))});
 }
 for(const k of STAGES)cols[k].sort((a,b)=>b.elapsedSeconds-a.elapsedSeconds||a.number.localeCompare(b.number));
 return cols;
}
function counts(cols){return {queued:(cols.queued||[]).length,preparing:(cols.preparing||[]).length,ready:(cols.ready||[]).length,late:[...(cols.queued||[]),...(cols.preparing||[])].filter(c=>c.level==='late').length}}
/** اقدام اصلی کارت و تیکت‌هایی که با آن جابه‌جا می‌شوند. */
function cardAction(card){
 const a=ACTIONS[card.stage];if(!a)return null;
 const before=FLOW.indexOf(a.target);
 const ids=card.tickets.filter(t=>{const i=FLOW.indexOf(t.status);return i>=0&&i<before&&(a.target!=='served'||t.status==='ready')}).map(t=>t.id);
 return {target:a.target,label:a.label,ticketIds:ids};
}
/** لمس یک قلم: هر قلمی که هنوز آماده نیست یک‌جا «آماده» می‌شود. */
function itemAction(ticket){return ticket&&(ticket.status==='queued'||ticket.status==='preparing')?{target:'ready',ticketIds:[ticket.id]}:null}
/** «همه روز»: جمع اقلام در صف و در حال آماده‌سازی به تفکیک نام، پرتعدادترین اول. */
function allDay(cols){
 const m=new Map();
 for(const c of [...(cols.queued||[]),...(cols.preparing||[])])for(const t of c.tickets){if(t.status!=='queued'&&t.status!=='preparing')continue;m.set(t.itemName,(m.get(t.itemName)||0)+t.quantity)}
 return [...m.entries()].map(([name,qty])=>({name,qty})).sort((a,b)=>b.qty-a.qty||a.name.localeCompare(b.name,'fa'));
}
/** شناسه تیکت‌های «در صف» تازه نسبت به دور قبل؛ دور اول (prev=null) هیچ تیکتی را تازه حساب نمی‌کند. */
function newQueuedTickets(prevIds,cols){
 const now=[];for(const c of cols.queued||[])for(const t of c.tickets)if(t.status==='queued')now.push(t.id);
 for(const c of cols.preparing||[])for(const t of c.tickets)if(t.status==='queued')now.push(t.id);
 if(!prevIds)return {ids:now,fresh:[]};
 const seen=new Set(prevIds);return {ids:now,fresh:now.filter(id=>!seen.has(id))};
}
const UNDO_WINDOW_MS=120000;
function undoEntry(operation,label,at){const changes=operation&&operation.changes;return operation&&operation.operationId&&Array.isArray(changes)&&changes.length?{operationId:String(operation.operationId),changes:changes.map(c=>({id:String(c.id),from:c.from,to:c.to})),label:String(label||''),at:typeof at==='number'?at:Date.now()}:null}
function canUndo(entry,now){return !!(entry&&entry.operationId&&entry.changes&&entry.changes.length&&(typeof now==='number'?now:Date.now())-entry.at<=UNDO_WINDOW_MS)}

function readJson(storage,key,fallback){try{const v=storage&&storage.getItem(key);return v?JSON.parse(v):fallback}catch{return fallback}}
function readSettings(storage){const s=readJson(storage,SETTINGS_KEY,{})||{};return {sound:s.sound===true,station:typeof s.station==='string'?s.station.slice(0,80):''}}
function writeSettings(storage,patch){const next={...readSettings(storage),...(patch||{})};const clean={sound:next.sound===true,station:typeof next.station==='string'?next.station.slice(0,80):''};storage.setItem(SETTINGS_KEY,JSON.stringify(clean));return clean}

/* ---------- تابلوی مشتری ---------- */
const NUM_RE=/^[0-9A-Za-z-]{1,12}$/;
const COLOR_RE=/^(#[0-9a-fA-F]{3,8}|rgba?\([0-9.,\s%]+\)|hsla?\([0-9.,\s%deg]+\))$/;
function uniqueNumbers(list){const out=[];for(const n of list){const v=String(n);if(NUM_RE.test(v)&&!out.includes(v))out.push(v);if(out.length>=MAX_BOARD)break}return out}
/** پیام تابلو از ستون‌ها: فقط شماره‌ها. سفارش «در صف» برای مشتری هم «در حال آماده‌سازی» است. */
function boardSnapshot(cols,opts={}){
 const preparing=uniqueNumbers([...(cols.queued||[]),...(cols.preparing||[])].slice().sort((a,b)=>b.elapsedSeconds-a.elapsedSeconds).map(c=>c.number));
 const ready=uniqueNumbers((cols.ready||[]).slice().sort((a,b)=>a.elapsedSeconds-b.elapsedSeconds).map(c=>c.number)).filter(n=>!preparing.includes(n));
 return normalizeSnapshot({v:1,preparing,ready,at:typeof opts.now==='number'?opts.now:Date.now(),theme:opts.theme||{}});
}
function normalizeTheme(theme){const out={};if(theme&&typeof theme==='object')for(const k of THEME_VARS){const v=String(theme[k]||'').trim();if(v&&COLOR_RE.test(v))out[k]=v}return out}
/** هر پیام دریافتی را پیش از نمایش پاک‌سازی می‌کند: فقط شماره، زمان و رنگ‌های تم معتبر می‌ماند. */
function normalizeSnapshot(s){
 if(!s||typeof s!=='object'||s.v!==1)return null;
 const preparing=uniqueNumbers(Array.isArray(s.preparing)?s.preparing:[]),ready=uniqueNumbers(Array.isArray(s.ready)?s.ready:[]).filter(n=>!preparing.includes(n));
 const at=Number(s.at);return {v:1,preparing,ready,at:Number.isFinite(at)?at:0,theme:normalizeTheme(s.theme)};
}
function snapshotSignature(s){return s?JSON.stringify([s.preparing,s.ready]):''}
/** شماره‌های تازه در ستون آماده نسبت به دور قبل (برای چشمک و صدای تابلو). */
function newlyReady(prev,next){if(!next)return [];const before=new Set(prev?prev.ready:[]);return prev?next.ready.filter(n=>!before.has(n)):[]}
const STALE_MS=30000;
function isStale(snapshot,now){return !snapshot||(typeof now==='number'?now:Date.now())-snapshot.at>STALE_MS}

const api=Object.freeze({SETTINGS_KEY,READY_STORAGE_KEY,READY_CHANNEL,STAGES,STAGE_LABELS,FLOW,ACTIONS,SERVICE_LABELS,THEME_VARS,DEFAULT_THRESHOLDS,UNDO_WINDOW_MS,STALE_MS,MAX_BOARD,
 faDigits,formatNumber,formatElapsed,shortNumber,normalizeThresholds,parseThresholds,levelFor,orderStage,buildColumns,counts,cardAction,itemAction,allDay,newQueuedTickets,undoEntry,canUndo,
 readSettings,writeSettings,boardSnapshot,normalizeSnapshot,normalizeTheme,snapshotSignature,newlyReady,isStale});
root.HesabyarCafeKdsCore=api;
if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
