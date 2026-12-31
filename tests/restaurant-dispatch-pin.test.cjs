'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
global.window={HesabyarVault:{flush:async()=>{},assertCurrent:async()=>true},alert:()=>{}};
const storage=new Map(),session=new Map();
global.localStorage={getItem(k){return storage.has(k)?storage.get(k):null},setItem(k,v){storage.set(k,String(v))},removeItem(k){storage.delete(k)}};
global.sessionStorage={getItem(k){return session.has(k)?session.get(k):null},setItem(k,v){session.set(k,String(v))},removeItem(k){session.delete(k)}};
global.document={readyState:'loading',addEventListener(){}};
Object.defineProperty(globalThis,'navigator',{value:{locks:{request:async(name,opts,fn)=>fn()}},configurable:true,writable:true});
global.chartAccounts=[{code:'1001',name:'صندوق',type:'asset'},{code:'1002',name:'بانک',type:'asset'},{code:'1101',name:'دریافتنی',type:'asset'},{code:'2001',name:'پرداختنی عمومی',type:'liability'},{code:'2002',name:'پرداختنی تجاری',type:'liability'},{code:'2101',name:'تسهیلات و وام',type:'liability'},{code:'2201',name:'بدهی‌های بلندمدت',type:'liability'},{code:'3001',name:'سرمایه',type:'equity'},{code:'4001',name:'فروش',type:'revenue'},{code:'5001',name:'هزینه',type:'expense'}];
global.journalEntries=[];
global.syncAccountingSources=()=>true;
global.todayJalali=()=> '1405/09/24';
global.jalaliToIso=()=> '2026-12-15';
global.todayIso=()=> '2026-12-15';
global.fmt=n=>String(n);
global.alert=()=>{};
global.window.HesabyarMoney=require('../domain/money.js');
global.window.HesabyarRetailShifts=require('../retail-shifts.js');
require('../restaurant-core.js');
require('../restaurant-ops.js');
require('../restaurant-escpos.js');
const P=require('../restaurant-plus.js');
require('../restaurant-loyalty.js');
const D=require('../restaurant-dispatch.js');
global.window.HesabyarRestaurantDispatch=D;
const BO=require.resolve('../business-operations.js');
require(BO);
require('../backup-validation.js');
const Guard=require('../startup-data-guard.js');
let api=global.window.HesabyarBusiness;
/** «تازه‌سازی صفحه»: همان localStorage و sessionStorage، ماژول از نو اجرا می‌شود. */
function reloadPage(){delete require.cache[BO];require(BO);api=global.window.HesabyarBusiness;return api}
const DATE='1405/09/25';
let n=0;
function cafe(){
 n++;const suffix=' '+n;
 const warehouse=api.createWarehouse({name:'انبار پیک'+suffix});
 const customer=api.createParty({name:'مشتری پیک'+suffix,type:'customer'});
 const cake=api.createGood({name:'کیک پیک'+suffix,kind:'goods',price:4000,cost:1500,initialQty:30,warehouseId:warehouse.id});
 api.linkRestaurantMenuItem({goodsId:cake.id,category:'شیرینی'});
 return {warehouse,customer,cake,suffix};
}
async function readyAll(orderId){for(const t of api.restaurantSnapshot().tickets.filter(x=>x.orderId===orderId&&['queued','preparing'].includes(x.status))){if(t.status==='queued')await api.updateKitchenTicket(t.id,'preparing');await api.updateKitchenTicket(t.id,'ready')}}
const delivery=(c,extra={})=>api.openRestaurantOrder({serviceType:'delivery',warehouseId:c.warehouse.id,partyId:c.customer.id,customerName:'سارا محمدی',delivery:{phone:'09121112233',address:'تهران، ولیعصر، کوچه ۵'},lines:[{goodsId:c.cake.id,quantity:1}],...extra});

test('delivery dispatch on the single restaurant state: eligible orders, staff or outside courier, full flow, audit, courier report, backup',async()=>{
 const c=cafe();
 const dine=api.openRestaurantOrder({serviceType:'takeaway',warehouseId:c.warehouse.id,partyId:c.customer.id,lines:[{goodsId:c.cake.id,quantity:1}]});
 assert.throws(()=>api.assignRestaurantCourier(dine.id,{courier:'علی'}),/ارسالی/);
 const o1=delivery(c),o2=delivery(c),o3=delivery(c);
 assert.deepEqual(api.restaurantDeliveryOrders().map(o=>o.number).filter(x=>[o1.number,o2.number,o3.number].includes(x)).sort(),[o1.number,o2.number,o3.number].sort());
 const courier=await api.saveRestaurantStaff({name:'پیک داخلی'+c.suffix,role:'waiter'});
 const d1=api.assignRestaurantCourier(o1.id,{courierId:courier.id});
 assert.equal(d1.courier,'پیک داخلی'+c.suffix);assert.equal(api.restaurantSnapshot().orders.find(o=>o.id===o1.id).delivery.courier,'پیک داخلی'+c.suffix,'the order card shows the same courier');assert.equal(d1.courierId,courier.id);assert.equal(d1.address,'تهران، ولیعصر، کوچه ۵');
 assert.throws(()=>api.assignRestaurantCourier(o1.id,{courier:'رضا'}),/فعال/);
 assert.throws(()=>api.assignRestaurantCourier(o2.id,{courierId:'ghost'}),/کارکنان/);
 assert.ok(!api.restaurantDeliveryOrders().some(o=>o.id===o1.id),'an order with an active dispatch is not offered again');
 const d2=api.assignRestaurantCourier(o2.id,{courier:'پیک بیرونی'});
 api.advanceRestaurantDispatch(d1.id,'out_for_delivery');
 assert.throws(()=>api.advanceRestaurantDispatch(d1.id,'failed','x'),/دلیل/);
 assert.equal(api.advanceRestaurantDispatch(d1.id,'delivered').status,'delivered');
 api.advanceRestaurantDispatch(d2.id,'out_for_delivery');
 assert.equal(api.advanceRestaurantDispatch(d2.id,'failed','مشتری در دسترس نبود').failedReason,'مشتری در دسترس نبود');
 assert.ok(api.restaurantDeliveryOrders().some(o=>o.id===o2.id),'a failed delivery can be re-dispatched');
 const d3=api.assignRestaurantCourier(o2.id,{courier:'پیک بیرونی'});api.advanceRestaurantDispatch(d3.id,'cancelled');
 // a delivery paid before it leaves (settled) still gets a courier
 api.sendRestaurantOrderToKitchen(o3.id);await readyAll(o3.id);
 await api.settleRestaurantOrder(o3.id,{date:DATE,payments:[{cashCode:'1001',amount:api.restaurantBill(o3.id).total}]});
 assert.ok(api.restaurantDeliveryOrders().some(o=>o.id===o3.id&&o.status==='settled'));
 api.assignRestaurantCourier(o3.id,{courier:'پیک بیرونی'});
 const list=api.restaurantDispatches();assert.equal(list.length,4);assert.ok(list.every(d=>d.statusLabel));
 assert.equal(api.restaurantDispatches({active:true}).length,1);
 const today=new Date().toISOString().slice(0,10);
 const rep=api.restaurantCourierReport(today,today);
 const ext=rep.find(r=>r.courier==='پیک بیرونی'),own=rep.find(r=>r.courier==='پیک داخلی'+c.suffix);
 assert.deepEqual([ext.total,ext.failed,ext.cancelled,ext.active],[3,1,1,1]);assert.deepEqual([own.delivered,own.successPct],[1,100]);
 const acts=api.restaurantSnapshot().audit.filter(e=>e.action.startsWith('dispatch.')).map(e=>e.action);
 for(const a of ['dispatch.assigned','dispatch.out_for_delivery','dispatch.delivered','dispatch.failed','dispatch.cancelled'])assert.ok(acts.includes(a),a);
 // stored in the restaurant vault key, validated on restore, known to the startup guard
 const snap=Object.fromEntries([...storage.entries()].filter(([k])=>k.startsWith('hesabyar_')));
 assert.equal(JSON.parse(snap.hesabyar_restaurant_dispatches_v1).length,4);
 const validate=global.window.HesabyarBackupValidation.validateStorage;
 assert.doesNotThrow(()=>validate(snap));
 assert.throws(()=>validate({...snap,hesabyar_restaurant_dispatches_v1:JSON.stringify([{id:'x',orderId:o1.id,status:'flying',courier:'علی',events:[]}])}),/ارسال و پیک/);
 assert.throws(()=>validate({...snap,hesabyar_restaurant_dispatches_v1:JSON.stringify([{id:'x',orderId:'ghost',status:'assigned',courier:'علی',events:[]}])}),/ارسال و پیک|ارتباط|پیدا/);
 assert.ok(require('fs').readFileSync(require('path').join(__dirname,'..','startup-data-guard.js'),'utf8').includes("'hesabyar_restaurant_dispatches_v1'"));
 assert.doesNotThrow(()=>Guard.validateStorage(global.localStorage));
 // one implementation: no duplicate station/insight modules from #190
 const fs=require('fs'),path=require('path');
 for(const f of ['restaurant-stations.js','restaurant-insights.js'])assert.equal(fs.existsSync(path.join(__dirname,'..',f)),false,f+' must not be added');
 const sw=fs.readFileSync(path.join(__dirname,'..','sw.js'),'utf8'),vb=fs.readFileSync(path.join(__dirname,'..','vault-bootstrap.js'),'utf8');
 assert.ok(sw.includes("'./restaurant-dispatch.js'")&&vb.includes("loadScript('./restaurant-dispatch.js')"));
 assert.ok(vb.indexOf("loadScript('./restaurant-dispatch.js')")<vb.indexOf("loadScript('./business-operations.js')"));
});

test('manager PIN session: survives a page reload in sessionStorage only, auto-locks after the configured idle time, per tab, invalid after a PIN change',async()=>{
 const mgr=await api.saveRestaurantStaff({name:'مدیر نشست',role:'manager',pin:'2468'});
 assert.equal(api.restaurantPermissionState().sessionMinutes,5,'default idle lock: 5 minutes');
 await api.restaurantSignIn(mgr.id,'2468');
 const raw=session.get('hesabyar_restaurant_operator_session_v1');
 assert.ok(raw&&!raw.includes('2468')&&!/[0-9a-f]{64}/.test(raw),'session holds no PIN or PIN hash');
 assert.ok(![...storage.keys()].some(k=>k.includes('operator_session')),'never in localStorage');
 assert.equal(api.setRestaurantPinSession(2),2);
 assert.throws(()=>api.setRestaurantPinSession(0),/۱ تا ۶۰/);assert.throws(()=>api.setRestaurantPinSession(61),/۱ تا ۶۰/);
 // reload: still the manager
 reloadPage();
 assert.equal(api.restaurantOperator()?.id,mgr.id,'signed in after reload');
 const st=api.restaurantPermissionState();assert.equal(st.sessionMinutes,2);assert.ok(st.remainingSeconds>60&&st.remainingSeconds<=120);
 // idle past the timeout (activity stamp 3 minutes old) → reload does not restore, and the lock is audited
 const s1=JSON.parse(session.get('hesabyar_restaurant_operator_session_v1'));session.set('hesabyar_restaurant_operator_session_v1',JSON.stringify({...s1,lastActive:Date.now()-180000}));
 reloadPage();
 assert.equal(api.restaurantOperator(),null,'expired session is not restored');
 assert.equal(api.restaurantLockIfIdle(),true);assert.ok(api.restaurantSnapshot().audit.some(e=>e.action==='staff.autolock'&&e.entityId===mgr.id&&e.details.reason==='expired'));
 assert.equal(session.get('hesabyar_restaurant_operator_session_v1'),undefined);
 // idle inside the running page → currentActor locks, sensitive action denied, audit 'idle'
 await api.restaurantSignIn(mgr.id,'2468');
 assert.equal(api.touchRestaurantSession(),true);
 const s2=JSON.parse(session.get('hesabyar_restaurant_operator_session_v1'));session.set('hesabyar_restaurant_operator_session_v1',JSON.stringify({...s2,lastActive:Date.now()-121000}));
 assert.equal(api.restaurantLockIfIdle(),true);assert.equal(api.restaurantOperator(),null);
 assert.ok(api.restaurantSnapshot().audit.some(e=>e.action==='staff.autolock'&&e.details.reason==='idle'));
 assert.equal(api.restaurantLockIfIdle(),false,'nothing more to lock');
 // a fresh tab (empty sessionStorage) is not signed in
 await api.restaurantSignIn(mgr.id,'2468');const keep=new Map(session);session.clear();reloadPage();
 assert.equal(api.restaurantOperator(),null,'per tab: another tab or device starts signed out');
 for(const [k,v] of keep)session.set(k,v);reloadPage();assert.equal(api.restaurantOperator()?.id,mgr.id);
 // a PIN change invalidates the stored session
 await new Promise(r=>setTimeout(r,5));
 await api.saveRestaurantStaff({employeeId:mgr.id,role:'manager',pin:'9753'});
 reloadPage();assert.equal(api.restaurantOperator(),null,'old session dies with the old PIN');
 // sign-out clears the tab session
 await api.restaurantSignIn(mgr.id,'9753');api.restaurantSignOut();assert.equal(session.get('hesabyar_restaurant_operator_session_v1'),undefined);
 const snap=Object.fromEntries([...storage.entries()].filter(([k])=>k.startsWith('hesabyar_')));
 assert.doesNotThrow(()=>global.window.HesabyarBackupValidation.validateStorage(snap));
 assert.throws(()=>global.window.HesabyarBackupValidation.validateStorage({...snap,hesabyar_restaurant_settings_v1:JSON.stringify([{id:'restaurant',pinSessionMinutes:999}])}),/تنظیمات رستوران/);
});
