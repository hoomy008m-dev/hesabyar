'use strict';
/* بازطراحی کافه فاز ۴: منطق خالص نمایشگر آشپزخانه و تابلوی مشتری (cafe-kds-core.js)، جابه‌جایی گروهی و بازگردانی تیکت‌ها
 * در business-operations.js و اتصال ماژول‌ها به برنامه (بارگذاری، پیش‌ذخیره سرویس‌ورکر، تم اصلی، نام دکمه‌ها). */
const test=require('node:test');
const assert=require('node:assert/strict');
global.window={HesabyarVault:{flush:async()=>{},assertCurrent:async()=>true},alert:()=>{}};
const storage=new Map(),session=new Map();
global.localStorage={getItem(k){return storage.has(k)?storage.get(k):null},setItem(k,v){storage.set(k,String(v))},removeItem(k){storage.delete(k)}};
global.sessionStorage={getItem(k){return session.has(k)?session.get(k):null},setItem(k,v){session.set(k,String(v))},removeItem(k){session.delete(k)}};
global.document={readyState:'loading',addEventListener(){}};
Object.defineProperty(globalThis,'navigator',{value:{locks:{request:async(name,opts,fn)=>fn()}},configurable:true,writable:true});
global.chartAccounts=[{code:'1001',name:'صندوق',type:'asset'},{code:'1002',name:'بانک',type:'asset'},{code:'1101',name:'دریافتنی',type:'asset'},{code:'2001',name:'پرداختنی عمومی',type:'liability'},{code:'3001',name:'سرمایه',type:'equity'},{code:'4001',name:'فروش',type:'revenue'},{code:'5001',name:'هزینه',type:'expense'}];
global.journalEntries=[];
global.syncAccountingSources=()=>true;
global.todayJalali=()=> '1405/09/24';
global.jalaliToIso=()=> '2026-12-15';
global.todayIso=()=> '2026-12-15';
global.fmt=n=>String(n);
global.alert=()=>{};
global.window.HesabyarMoney=require('../domain/money.js');
global.window.HesabyarRetailShifts=require('../retail-shifts.js');
require('../restaurant-core.js');require('../restaurant-ops.js');require('../restaurant-escpos.js');require('../restaurant-plus.js');require('../restaurant-loyalty.js');
global.window.HesabyarRestaurantDispatch=require('../restaurant-dispatch.js');
require('../restaurant-backoffice.js');
require('../business-operations.js');
const K=require('../cafe-kds-core.js');
const fs=require('node:fs'),path=require('node:path');
const read=f=>fs.readFileSync(path.join(__dirname,'..',f),'utf8');
const api=global.window.HesabyarBusiness;
function memStorage(){const m=new Map();return {getItem:k=>m.has(k)?m.get(k):null,setItem:(k,v)=>m.set(k,String(v)),removeItem:k=>m.delete(k),_m:m}}

const NOW=Date.parse('2026-12-27T10:00:00Z');
const ago=sec=>new Date(NOW-sec*1000).toISOString();
const group=(orderId,number,tickets,extra={})=>({orderId,orderNumber:number,tableName:extra.tableName||null,serviceType:extra.serviceType||'dine_in',waiterName:'',notes:extra.notes||'',oldest:extra.oldest||ago(60),elapsedSeconds:60,tickets});
const tk=(id,status,name='لاته',qty=1)=>({id,itemName:name,quantity:qty,modifiers:[],note:'',round:1,status});

test('elapsed time and order numbers use Persian digits; short number drops the R- prefix and leading zeros', ()=>{
 assert.equal(K.formatElapsed(0),'۰۰:۰۰');
 assert.equal(K.formatElapsed(252),'۰۴:۱۲');
 assert.equal(K.formatElapsed(3905),'۱:۰۵:۰۵');
 assert.equal(K.shortNumber('R-000012'),'12');
 assert.equal(K.faDigits(K.shortNumber('R-000120')),'۱۲۰');
 assert.ok(!/[0-9]/.test(K.formatElapsed(999)),'no Latin digits on the timer');
});

test('timer thresholds: ok below warn, warn from the warn minute, late from the late minute; ready orders are «done»', ()=>{
 const th={warnMinutes:10,lateMinutes:15};
 assert.equal(K.levelFor(599,th,'queued'),'ok');
 assert.equal(K.levelFor(600,th,'queued'),'warn');
 assert.equal(K.levelFor(899,th,'preparing'),'warn');
 assert.equal(K.levelFor(900,th,'preparing'),'late');
 assert.equal(K.levelFor(5000,th,'ready'),'done');
 assert.equal(K.levelFor(130,{warnMinutes:2,lateMinutes:3},'queued'),'warn','custom thresholds apply');
 assert.deepEqual(K.normalizeThresholds({warnMinutes:20,lateMinutes:5}),K.DEFAULT_THRESHOLDS,'an inverted pair falls back to the defaults');
 assert.deepEqual(K.parseThresholds('۸','12'),{warnMinutes:8,lateMinutes:12},'Persian digits accepted');
 assert.throws(()=>K.parseThresholds('15','10'),/بیشتر از آستانه هشدار/);
 assert.throws(()=>K.parseThresholds('0','10'),/آستانه هشدار/);
 assert.throws(()=>K.parseThresholds('abc','10'),/آستانه هشدار/);
});

test('columns: an order sits in its earliest stage, oldest first, with live elapsed and level', ()=>{
 const board=[
  group('o1','R-000001',[tk('t1','preparing'),tk('t2','queued','برگر')],{oldest:ago(700)}),
  group('o2','R-000002',[tk('t3','preparing')],{oldest:ago(1000)}),
  group('o3','R-000003',[tk('t4','ready'),tk('t5','ready','کیک')],{serviceType:'takeaway',oldest:ago(30)}),
  group('o4','R-000004',[tk('t6','queued')],{oldest:ago(5)})
 ];
 const cols=K.buildColumns(board,{now:NOW,thresholds:{warnMinutes:10,lateMinutes:15}});
 assert.deepEqual(cols.queued.map(c=>c.orderId),['o1','o4'],'mixed order stays queued; oldest first');
 assert.deepEqual(cols.preparing.map(c=>c.orderId),['o2']);
 assert.deepEqual(cols.ready.map(c=>c.orderId),['o3']);
 assert.equal(cols.queued[0].level,'warn');
 assert.equal(cols.preparing[0].level,'late');
 assert.equal(cols.ready[0].level,'done');
 assert.equal(cols.ready[0].place,'بیرون‌بر');
 assert.equal(cols.queued[0].elapsedSeconds,700);
 assert.deepEqual(K.counts(cols),{queued:2,preparing:1,ready:1,late:1});
});

test('card actions: queued → start (only queued tickets), preparing → all ready (queued and preparing), ready → hand over (only ready)', ()=>{
 const q={stage:'queued',tickets:[tk('a','queued'),tk('b','preparing'),tk('c','ready')]};
 assert.deepEqual(K.cardAction(q),{target:'preparing',label:'شروع پخت',ticketIds:['a']});
 const p={stage:'preparing',tickets:[tk('a','queued'),tk('b','preparing'),tk('c','ready')]};
 assert.deepEqual(K.cardAction(p),{target:'ready',label:'همه آماده',ticketIds:['a','b']});
 const r={stage:'ready',tickets:[tk('c','ready'),tk('d','ready')]};
 assert.deepEqual(K.cardAction(r),{target:'served',label:'تحویل به مشتری',ticketIds:['c','d']});
 assert.deepEqual(K.itemAction(tk('x','queued')),{target:'ready',ticketIds:['x']});
 assert.equal(K.itemAction(tk('x','ready')),null);
});

test('all-day strip sums queued + preparing quantities by item; new-ticket detection ignores the first pass', ()=>{
 const cols=K.buildColumns([group('o1','R-1',[tk('t1','queued','لاته',2),tk('t2','preparing','برگر',1)]),group('o2','R-2',[tk('t3','queued','لاته',1),tk('t4','ready','کیک',3)])],{now:NOW});
 assert.deepEqual(K.allDay(cols),[{name:'لاته',qty:3},{name:'برگر',qty:1}]);
 const first=K.newQueuedTickets(null,cols);assert.deepEqual(first.fresh,[]);
 const cols2=K.buildColumns([group('o1','R-1',[tk('t1','queued'),tk('t9','queued')])],{now:NOW});
 assert.deepEqual(K.newQueuedTickets(first.ids,cols2).fresh,['t9']);
});

test('settings: sound is off by default, only true turns it on; station filter is a short string', ()=>{
 const s=memStorage();
 assert.deepEqual(K.readSettings(s),{sound:false,station:''});
 assert.equal(K.writeSettings(s,{sound:'yes'}).sound,false);
 assert.equal(K.writeSettings(s,{sound:true}).sound,true);
 assert.equal(K.writeSettings(s,{station:'st1'}).station,'st1');
 assert.equal(K.readSettings(s).sound,true);
 assert.equal(K.SETTINGS_KEY.startsWith('hesabyar_'),true,'KDS settings live in the encrypted vault');
});

test('undo window: an entry can be undone for two minutes only', ()=>{
 const e=K.undoEntry({operationId:'op-1',changes:[{id:'t1',from:'queued',to:'preparing'}]},'شروع پخت',NOW);
 assert.ok(K.canUndo(e,NOW+1000));
 assert.ok(!K.canUndo(e,NOW+K.UNDO_WINDOW_MS+1));
 assert.equal(K.undoEntry([],'x'),null);
});

test('ready board snapshot carries only order numbers (queued counts as preparing) and valid theme colours; junk is dropped', ()=>{
 const cols=K.buildColumns([group('o1','R-000007',[tk('t1','queued')],{oldest:ago(300),tableName:'میز ۳',notes:'بدون پیاز'}),group('o2','R-000008',[tk('t2','preparing')],{oldest:ago(100)}),group('o3','R-000009',[tk('t3','ready')],{oldest:ago(50)})],{now:NOW});
 const snap=K.boardSnapshot(cols,{now:NOW,theme:{'--bg':'#061d3b','--line':'rgba(112,164,218,.22)','--evil':'red','--text':'url(javascript:alert(1))'}});
 assert.deepEqual(snap.preparing,['7','8']);
 assert.deepEqual(snap.ready,['9']);
 assert.deepEqual(Object.keys(snap).sort(),['at','preparing','ready','theme','v']);
 assert.deepEqual(snap.theme,{'--bg':'#061d3b','--line':'rgba(112,164,218,.22)'});
 const json=JSON.stringify(snap);for(const leak of ['میز','پیاز','لاته','R-0'])assert.ok(!json.includes(leak),leak+' never reaches the board');
 assert.equal(K.normalizeSnapshot({v:2,preparing:['1']}),null);
 assert.deepEqual(K.normalizeSnapshot({v:1,preparing:['1','<b>','1'],ready:['1','2'],at:5,name:'x'}),{v:1,preparing:['1'],ready:['2'],at:5,theme:{}});
 assert.deepEqual(K.newlyReady({ready:['2']},{ready:['2','3']}),['3']);
 assert.deepEqual(K.newlyReady(null,{ready:['2']}),[],'first snapshot does not flash');
 assert.ok(K.isStale({at:NOW},NOW+K.STALE_MS+1));
 assert.ok(!K.isStale({at:NOW},NOW+1000));
 assert.ok(!K.READY_STORAGE_KEY.startsWith('hesabyar_'),'board key stays outside the vault so the board page can read it without unlocking');
});

let fx=null;
function setup(){
 if(fx)return fx;
 const wh=api.createWarehouse({name:'انبار نمایشگر'});
 const g1=api.createGood({name:'لاته نمایشگر',kind:'goods',price:100000,cost:30000,initialQty:50,warehouseId:wh.id});
 const g2=api.createGood({name:'کیک نمایشگر',kind:'goods',price:80000,cost:20000,initialQty:50,warehouseId:wh.id});
 api.linkRestaurantMenuItem({goodsId:g1.id,category:'نوشیدنی',taxRate:0});api.linkRestaurantMenuItem({goodsId:g2.id,category:'دسر',taxRate:0});
 fx={wh,g1,g2};return fx;
}
function newOrder(){const {wh,g1,g2}=setup();const o=api.openRestaurantOrder({serviceType:'takeaway',warehouseId:wh.id,lines:[{goodsId:g1.id,quantity:1},{goodsId:g2.id,quantity:2}]});api.sendRestaurantOrderToKitchen(o.id);return {order:o,tickets:api.restaurantSnapshot().tickets.filter(t=>t.orderId===o.id)}}
const statuses=id=>api.restaurantSnapshot().tickets.filter(t=>t.orderId===id).map(t=>t.status).sort();
const orderStatus=id=>api.restaurantSnapshot().orders.find(o=>o.id===id).status;

test('POS and KDS serialize through the same durable queue and KDS reads after the POS commit', async()=>{
 const {order,tickets}=newOrder(),{g1}=setup();
 let releaseFlush,enteredFlush;
 const flushEntered=new Promise(resolve=>{enteredFlush=resolve});
 const flushGate=new Promise(resolve=>{releaseFlush=resolve});
 const originalFlush=global.window.HesabyarVault.flush;
 let hold=true;
 global.window.HesabyarVault.flush=async()=>{if(hold){hold=false;enteredFlush();await flushGate}return true};
 try{
  const pos=api.submitRestaurantPosDurable({mode:'add',orderId:order.id,lines:[{goodsId:g1.id,quantity:1}]},'pos-kds-race-001');
  await flushEntered;
  let kdsSettled=false;
  const kds=api.updateKitchenTicket(tickets[0].id,'preparing').then(value=>{kdsSettled=true;return value});
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(kdsSettled,false,'KDS must wait while the POS durable commit owns the shared queue');
  releaseFlush();
  await pos;
  await kds;
  assert.equal(statuses(order.id).filter(x=>x==='preparing').length,1);
  assert.equal(api.restaurantSnapshot().orders.find(x=>x.id===order.id).lines.length,3,'the POS-added line remains committed');
 }finally{
  releaseFlush();
  global.window.HesabyarVault.flush=originalFlush;
 }
});

test('POS flush failure rolls back before the queued KDS update reads state', async()=>{
 const {order,tickets}=newOrder(),{g1}=setup();
 let releaseFlush,enteredFlush;
 const flushEntered=new Promise(resolve=>{enteredFlush=resolve});
 const flushGate=new Promise(resolve=>{releaseFlush=resolve});
 const originalFlush=global.window.HesabyarVault.flush;
 let failFirst=true;
 global.window.HesabyarVault.flush=async()=>{
  if(failFirst){failFirst=false;enteredFlush();await flushGate;throw Error('simulated POS flush failure')}
  return true;
 };
 try{
  const pos=api.submitRestaurantPosDurable({mode:'add',orderId:order.id,lines:[{goodsId:g1.id,quantity:1}]},'pos-kds-failure-001');
  await flushEntered;
  let kdsSettled=false;
  const kds=api.updateKitchenTicket(tickets[0].id,'preparing').then(value=>{kdsSettled=true;return value});
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(kdsSettled,false,'KDS must remain queued until POS rollback completes');
  releaseFlush();
  await assert.rejects(pos,/simulated POS flush failure/);
  await kds;
  const current=api.restaurantSnapshot();
  assert.equal(current.orders.find(x=>x.id===order.id).lines.length,2,'failed POS line is rolled back');
  assert.equal(current.tickets.filter(x=>x.orderId===order.id).length,2,'failed POS KOT is not retained or duplicated');
  assert.equal(statuses(order.id).filter(x=>x==='preparing').length,1,'KDS applies once to the rolled-back committed order');
 }finally{
  releaseFlush();
  global.window.HesabyarVault.flush=originalFlush;
 }
});

test('POS and KDS batch bump/undo share the queue and use the post-commit snapshot', async()=>{
 const {order,tickets}=newOrder(),{g1}=setup();
 const originalFlush=global.window.HesabyarVault.flush;
 let releaseFlush,enteredFlush,holdNext=false;
 let flushEntered=null,flushGate=null;
 const armGate=()=>{holdNext=true;flushEntered=new Promise(resolve=>{enteredFlush=resolve});flushGate=new Promise(resolve=>{releaseFlush=resolve})};
 global.window.HesabyarVault.flush=async()=>{if(holdNext){holdNext=false;enteredFlush();await flushGate}return true};
 try{
  armGate();
  const pos1=api.submitRestaurantPosDurable({mode:'add',orderId:order.id,lines:[{goodsId:g1.id,quantity:1}]},'pos-kds-bump-race-001');
  await flushEntered;
  let bumpSettled=false;
  const bump=api.bumpRestaurantKitchenTickets(tickets.map(x=>x.id),'preparing').then(value=>{bumpSettled=true;return value});
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(bumpSettled,false,'batch KDS bump waits behind the POS commit');
  releaseFlush();
  await pos1;
  const bumped=await bump;
  assert.equal(bumped.changes.length,2);
  assert.deepEqual(statuses(order.id),['preparing','preparing','queued']);

  armGate();
  const pos2=api.submitRestaurantPosDurable({mode:'add',orderId:order.id,lines:[{goodsId:g1.id,quantity:1}]},'pos-kds-undo-race-001');
  await flushEntered;
  let undoSettled=false;
  const undo=api.undoRestaurantKitchenBump(bumped).then(value=>{undoSettled=true;return value});
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(undoSettled,false,'KDS undo waits behind the second POS commit');
  releaseFlush();
  await pos2;
  const undone=await undo;
  assert.equal(undone.undone,true);
  assert.deepEqual(statuses(order.id),['queued','queued','queued','queued']);
 }finally{
  if(releaseFlush)releaseFlush();
  global.window.HesabyarVault.flush=originalFlush;
 }
});

test('backend bump: whole order moves in one save, queued can jump to ready through preparing, order status follows, audit records from/to', async()=>{
 const {order,tickets}=newOrder();const ids=tickets.map(t=>t.id);
 const ch=await api.bumpRestaurantKitchenTickets(ids,'preparing');
 assert.ok(ch.operationId,'the bump returns its audited operation identity');
 assert.deepEqual(ch.changes.map(c=>c.from+'>'+c.to),['queued>preparing','queued>preparing']);
 assert.deepEqual(statuses(order.id),['preparing','preparing']);
 assert.equal(orderStatus(order.id),'preparing');
 const r=await api.bumpRestaurantKitchenTickets(ids,'ready');assert.equal(r.changes.length,2);
 assert.equal(orderStatus(order.id),'ready');
 assert.equal((await api.bumpRestaurantKitchenTickets(ids,'ready')).changes.length,0,'already there: nothing to do');
 const ev=api.restaurantSnapshot().audit.filter(e=>e.action==='kitchen.tickets.bump'&&e.entityId===order.id);
 assert.equal(ev.length,2);assert.deepEqual(ev[1].details.changes.map(c=>c.to),['ready','ready']);
 const {order:o2,tickets:t2}=newOrder();
 await api.bumpRestaurantKitchenTickets([t2[0].id],'ready');
 assert.deepEqual(statuses(o2.id),['queued','ready'],'single-item tick jumps straight to ready');
 await assert.rejects(()=>api.bumpRestaurantKitchenTickets([t2[1].id],'served'),/فقط تیکت آماده/);
 await assert.rejects(()=>api.bumpRestaurantKitchenTickets([t2[1].id],'queued'),/معتبر نیست/);
 await assert.rejects(()=>api.bumpRestaurantKitchenTickets(['nope'],'ready'),/پیدا نشد/);
 await assert.rejects(()=>api.bumpRestaurantKitchenTickets([],'ready'),/انتخاب نشده/);
});

test('backend undo: requires the exact latest audited operation, rejects forged/replayed payloads, and reverses only its recorded changes', async()=>{
 const {order,tickets}=newOrder();const ids=tickets.map(t=>t.id);
 const ch=await api.bumpRestaurantKitchenTickets(ids,'ready');
 assert.equal(orderStatus(order.id),'ready');
 const forged={operationId:ch.operationId,changes:ch.changes.map(x=>({...x,from:'queued',to:'served'}))};
 await assert.rejects(()=>api.undoRestaurantKitchenBump(forged),/همخوانی/,'a forged from/to payload cannot jump stages');
 assert.equal(orderStatus(order.id),'ready','a refused forged undo changes nothing');
 await assert.rejects(()=>api.undoRestaurantKitchenBump({operationId:ch.operationId,changes:ch.changes.slice(0,1)}),/دقیقاً همه/,'partial undo of a batch is refused');
 const undone=await api.undoRestaurantKitchenBump(ch);
 assert.equal(undone.undone,true);
 assert.deepEqual(statuses(order.id),['queued','queued']);
 assert.equal(orderStatus(order.id),'sent_to_kitchen');
 assert.ok(api.restaurantSnapshot().audit.some(e=>e.action==='kitchen.tickets.undo'&&e.details.undoOf===ch.operationId));
 await assert.rejects(()=>api.undoRestaurantKitchenBump(ch),/قبلاً بازگردانی/,'the same operation can be undone only once');
 const c2=await api.bumpRestaurantKitchenTickets(ids,'preparing');
 await api.updateKitchenTicket(ids[0],'ready');
 await assert.rejects(()=>api.undoRestaurantKitchenBump(c2),/تغییر کرده/,'stale undo refused after another kitchen action');
 assert.deepEqual(statuses(order.id),['preparing','ready'],'a refused stale undo changes nothing');
 await assert.rejects(()=>api.undoRestaurantKitchenBump([{id:ids[0],from:'ready',to:'queued'}]),/معتبر/,'legacy payload without operation identity is refused');
 await assert.rejects(()=>api.undoRestaurantKitchenBump([]),/بازگردانی نیست/);
 const served=await api.bumpRestaurantKitchenTickets(ids,'ready');
 const hand=await api.bumpRestaurantKitchenTickets(ids,'served');assert.equal(orderStatus(order.id),'served');
 await api.undoRestaurantKitchenBump(hand);assert.equal(orderStatus(order.id),'ready','hand-over can be undone while the bill is open');
 assert.ok(served.changes.length>=1);
});;

test('backend undo enforces the two-minute window even when the client still offers the undo button', async()=>{
 const {order,tickets}=newOrder(),bump=await api.bumpRestaurantKitchenTickets(tickets.map(t=>t.id),'ready');
 const key='hesabyar_restaurant_audit_v1',audit=JSON.parse(global.localStorage.getItem(key)||'[]');
 const row=audit.find(e=>e.action==='kitchen.tickets.bump'&&e.details?.operationId===bump.operationId);
 assert.ok(row,'the server-side bump audit is present');
 row.createdAt=new Date(Date.now()-120001).toISOString();
 global.localStorage.setItem(key,JSON.stringify(audit));api.reloadRestaurantState();
 await assert.rejects(()=>api.undoRestaurantKitchenBump(bump),/مهلت دو دقیقه/);
 assert.equal(orderStatus(order.id),'ready','expired undo leaves the kitchen tickets unchanged');
});

test('backend KDS bump rejects a failed vault flush and restores the original ticket state', async()=>{
 const {order,tickets}=newOrder();
 const originalFlush=global.window.HesabyarVault.flush;
 let fail=true;
 global.window.HesabyarVault.flush=async()=>{if(fail){fail=false;throw Error('simulated vault flush failure')}};
 try{
  await assert.rejects(api.bumpRestaurantKitchenTickets(tickets.map(t=>t.id),'preparing'),/simulated vault flush failure/);
  assert.deepEqual(statuses(order.id),['queued','queued'],'failed durable write restores the original in-memory ticket state');
  assert.equal(api.restaurantSnapshot().audit.some(e=>e.action==='kitchen.tickets.bump'&&e.entityId===order.id),false,'failed operation does not leave a success audit event');
 }finally{global.window.HesabyarVault.flush=originalFlush}
 const retry=await api.bumpRestaurantKitchenTickets(tickets.map(t=>t.id),'preparing');
 assert.ok(retry.operationId,'a retry succeeds after the transient flush failure');
 assert.deepEqual(statuses(order.id),['preparing','preparing']);
});

test('single-ticket KDS updates are durable, serialized, and retain one-step validation', async()=>{
 const {order,tickets}=newOrder();
 await api.updateKitchenTicket(tickets[0].id,'preparing');
 await assert.rejects(()=>api.updateKitchenTicket(tickets[0].id,'queued'),/معتبر نیست/);
 await assert.rejects(()=>api.updateKitchenTicket(tickets[1].id,'ready'),/مجاز نیست/,'single-ticket path still enforces one step at a time');
 assert.equal(orderStatus(order.id),'preparing');
 assert.deepEqual(statuses(order.id),['preparing','queued']);
 const audit=api.restaurantSnapshot().audit.filter(e=>e.action==='kitchen.ticket.preparing'&&e.entityId===order.id);
 assert.equal(audit.length,1,'single-ticket state change is audited after durable persistence');
});

test('single-ticket KDS update rolls back when Vault.flush fails and can be retried', async()=>{
 const {order,tickets}=newOrder();
 const originalFlush=global.window.HesabyarVault.flush;
 let fail=true;
 global.window.HesabyarVault.flush=async()=>{if(fail){fail=false;throw Error('simulated single-ticket flush failure')}};
 try{
  await assert.rejects(()=>api.updateKitchenTicket(tickets[0].id,'preparing'),/simulated single-ticket flush failure/);
  assert.deepEqual(statuses(order.id),['queued','queued']);
  assert.equal(api.restaurantSnapshot().audit.some(e=>e.action==='kitchen.ticket.preparing'&&e.entityId===order.id),false);
 }finally{global.window.HesabyarVault.flush=originalFlush}
 await api.updateKitchenTicket(tickets[0].id,'preparing');
 assert.deepEqual(statuses(order.id),['preparing','queued']);
});

test('cancelled single-ticket requeue rolls back on Vault.flush failure and can be retried', async()=>{
 const {order,tickets}=newOrder();
 await api.updateKitchenTicket(tickets[0].id,'cancelled');
 assert.deepEqual(statuses(order.id),['cancelled','queued']);
 const originalFlush=global.window.HesabyarVault.flush;
 let fail=true;
 global.window.HesabyarVault.flush=async()=>{if(fail){fail=false;throw Error('simulated requeue flush failure')}};
 try{
  await assert.rejects(()=>api.requeueKitchenTicket(tickets[0].id),/simulated requeue flush failure/);
  assert.deepEqual(statuses(order.id),['cancelled','queued'],'failed requeue restores the cancelled ticket');
  assert.equal(api.restaurantSnapshot().audit.some(e=>e.action==='kitchen.ticket.requeued'&&e.entityId===order.id),false,'failed requeue leaves no success audit event');
 }finally{global.window.HesabyarVault.flush=originalFlush}
 await api.requeueKitchenTicket(tickets[0].id);
 assert.deepEqual(statuses(order.id),['queued','queued']);
 assert.equal(orderStatus(order.id),'preparing');
 assert.equal(api.restaurantSnapshot().audit.filter(e=>e.action==='kitchen.ticket.requeued'&&e.entityId===order.id).length,1);
});

test('KDS SLA settings are durable and roll back on a failed vault flush', async()=>{
 const originalFlush=global.window.HesabyarVault.flush;
 const before=api.restaurantBackofficeSettings();
 let fail=true;
 global.window.HesabyarVault.flush=async()=>{if(fail){fail=false;throw Error('simulated KDS SLA flush failure')}};
 try{
  await assert.rejects(()=>api.setRestaurantKdsSla(12,20),/simulated KDS SLA flush failure/);
  assert.deepEqual(api.restaurantBackofficeSettings(),before,'failed settings write restores the previous SLA values');
 }finally{global.window.HesabyarVault.flush=originalFlush}
 await api.setRestaurantKdsSla(12,20);
 const after=api.restaurantBackofficeSettings();
 assert.equal(after.warnMinutes,12);
 assert.equal(after.lateMinutes,20);
});

test('wiring: modules load before business-operations, are precached with the ready board page, mount on the kitchen page; legacy kitchen IDs kept', ()=>{
 const boot=read('vault-bootstrap.js'),bo=boot.indexOf("loadScript('./business-operations.js')");
 for(const f of ['cafe-kds-core.js','cafe-kds.js']){const i=boot.indexOf("loadScript('./"+f+"')");assert.ok(i>0&&i<bo,f+' loads before business-operations')}
 assert.ok(boot.indexOf("loadScript('./cafe-kds-core.js')")<boot.indexOf("loadScript('./cafe-kds.js')"));
 const sw=read('sw.js');
 for(const f of ['./cafe-kds-core.js','./cafe-kds.js','./ready-board.html','./ready-board.js'])assert.ok(sw.includes("'"+f+"'"),f+' precached');
 assert.ok(Number(/hesabyar-pwa-v(\d+)/.exec(sw)[1])>232,'cache bumped above v232');
 const pkg=read('package.json');for(const f of ['cafe-kds-core.js','cafe-kds.js','ready-board.js'])assert.ok(pkg.includes('node --check '+f),f+' in test:syntax');
 const ops=read('business-operations.js');
 assert.match(ops,/window\.HesabyarCafeKds;if\(KDS\)KDS\.mount\(\{api,section,notify,run,printDoc\}\)/);
 assert.ok(ops.includes('section.__cafeKds?.refresh()'),'KDS refreshes with every restaurant render');
 for(const id of ['restKitchen','restOpenKds'])assert.ok(ops.includes("id=\"'+id+'\"".replace("'+id+'",id))||ops.includes('id="'+id+'"'),'legacy #'+id+' kept');
 assert.ok(ops.includes("printDoc('kot',ticket.orderId"),'legacy KOT reprint kept');
 const ui=read('cafe-kds.js');
 assert.ok(ui.includes("ctx.printDoc('kot',card.orderId"),'reprint uses the existing printDoc');
 assert.ok(ui.includes('api.bumpRestaurantKitchenTickets(ids,target)')&&ui.includes('api.undoRestaurantKitchenBump({operationId:entry.operationId,changes:entry.changes})')&&ui.includes('ctx.run?await ctx.run(fn):fn()')&&ui.includes('api.setRestaurantKdsSla('),'uses the async restaurant API and awaits the durable operation runner');
 assert.ok(ui.includes("root.open('./ready-board.html'"),'ready board opens on the same origin with window.open');
 assert.ok(/new root\.BroadcastChannel\(K\.READY_CHANNEL\)/.test(ui),'board sync uses BroadcastChannel');
 assert.ok(!/<audio|\.mp3|\.wav|\.ogg/i.test(ui),'sound cue uses WebAudio, no files');
});

test('style: main theme variables only (KDS on the darkest surface), no new fonts or theme toggle, ≥12px text, ≥44px targets, no middle dots', ()=>{
 const ui=read('cafe-kds.js');
 const css=/const CSS=`([\s\S]*?)`;/.exec(ui)[1];
 assert.ok(!/#[0-9a-f]{3,8}\b(?![\w-])/i.test(css.replace(/#cafeKds/g,'')),'no hex colours');
 assert.ok(!/font-family|@font-face|prefers-color-scheme/i.test(css),'no new fonts or theme toggle');
 assert.match(css,/#cafeKds\{background:var\(--bg\)/,'darkest main surface');
 for(const m of css.matchAll(/font-size:(\d+)px/g))assert.ok(Number(m[1])>=12,'text ≥12px ('+m[0]+')');
 for(const m of css.matchAll(/min-height:(\d+)px/g))assert.ok(Number(m[1])>=44||Number(m[1])===0,'targets ≥44px ('+m[0]+')');
 assert.match(css,/\.cafe-kds-name\{font-size:(1[6-9]|2\d)px/,'KDS item text is larger than body text');
 assert.ok(!ui.includes("' · '")&&!read('cafe-kds-core.js').includes("' · '"),'no middle dot joins');
 const html=read('ready-board.html');
 assert.ok(!/#[0-9a-f]{3,8}\b/i.test(html.replace(/<!--[\s\S]*?-->/g,'')),'ready board has no own palette: colours come from the main theme');
 assert.ok(/Content-Security-Policy/.test(html)&&/script-src 'self'/.test(html),'ready board keeps the strict CSP');
 assert.ok(!/@font-face|fonts\//.test(html),'no bundled fonts on the board');
});

test('button names never collide with legacy E2E locators (substring matches)', ()=>{
 const ui=read('cafe-kds.js')+read('cafe-kds-core.js');
 for(const legacy of ['شروع آماده‌سازی','آماده شد','تحویل شد','نمایش آشپزخانه (KDS)','بستن نمایش آشپزخانه','چاپ فیش آشپزخانه','چاپ KOT','بازگردانی به صف','افزودن ','ضبط','تحویل سفارش شماره'])
  assert.ok(!ui.includes(legacy),'new KDS never uses «'+legacy+'»');
});
