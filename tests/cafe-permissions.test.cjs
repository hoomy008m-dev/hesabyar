'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'..');
const P=require('../restaurant-plus.js');
const source=fs.readFileSync(path.join(root,'business-operations.js'),'utf8');

test('role permission matrix follows least privilege for café operations',()=>{
 const staff=[
  {id:'m',role:'manager',active:true,pinHash:'manager-pin'},
  {id:'c',role:'cashier',active:true},
  {id:'w',role:'waiter',active:true},
  {id:'b',role:'barista',active:true},
  {id:'k',role:'cook',active:true}
 ];
 const actor=id=>P.actorFor(staff.find(s=>s.id===id));
 for(const action of Object.keys(P.ACTIONS))assert.equal(P.can(staff,actor('m'),action),true,'manager: '+action);
 for(const action of ['bill_settle','bill_request'])assert.equal(P.can(staff,actor('c'),action),true,'cashier: '+action);
 for(const action of ['refund','void','comp','discount','price_override','z_report','staff_manage','stock_count','gift_card','bill_adjust','table_manage'])assert.equal(P.can(staff,actor('c'),action),false,'cashier denied: '+action);
 for(const action of ['order_create','order_edit','order_send','order_transfer','bill_request','delivery_manage'])assert.equal(P.can(staff,actor('w'),action),true,'waiter: '+action);
 for(const action of ['bill_settle','refund','discount','bill_adjust','order_cancel','table_manage','staff_manage'])assert.equal(P.can(staff,actor('w'),action),false,'waiter denied: '+action);
 for(const role of ['barista','cook']){
  for(const action of ['kitchen_update'])assert.equal(P.can(staff,actor(role==='cook'?'k':'b'),action),true,role+': '+action);
  for(const action of ['bill_settle','refund','discount','order_create','order_edit','order_send','z_report','staff_manage'])assert.equal(P.can(staff,actor(role==='cook'?'k':'b'),action),false,role+' denied: '+action);
 }
});

test('sensitive café state-changing functions enforce permissions at their API entry points',()=>{
 const guards={
  openRestaurantOrder:'order_create',sendRestaurantOrderToKitchen:'order_send',addRestaurantOrderItems:'order_edit',
  updateKitchenTicket:'kitchen_update',requeueKitchenTicket:'kitchen_update',transferRestaurantOrder:'order_transfer',
  mergeRestaurantOrders:'order_transfer',cancelRestaurantOrder:'order_cancel',createDiningTable:'table_manage',
  updateDiningTable:'table_manage',removeDiningTable:'table_manage',setRestaurantDeliveryInfo:'delivery_manage',
  setRestaurantOrderWaiter:'waiter_assign',settleRestaurantOrder:'bill_settle',settleRestaurantGuest:'bill_settle',
  requestRestaurantBill:'bill_request',markRestaurantPickedUp:'order_edit',fireRestaurantHeldItems:'order_send',
  setRestaurantBillAdjustments:'bill_adjust',applyRestaurantPromo:'discount',removeRestaurantPromo:'discount',
  cancelRestaurantSplit:'order_edit'
 };
 for(const [name,action] of Object.entries(guards)){
  const start=source.indexOf('function '+name+'(')>=0?source.indexOf('function '+name+'('):source.indexOf('async function '+name+'(');
  assert.ok(start>=0,'API exists: '+name);
  const body=source.slice(start,source.indexOf('\n}',start)>start?source.indexOf('\n}',start):start+800);
  assert.ok(body.includes("assertRestaurantPermission('"+action+"'"),name+' must guard '+action+' before mutation');
 }
});
