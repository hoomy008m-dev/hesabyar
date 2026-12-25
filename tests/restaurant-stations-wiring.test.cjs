'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
global.window={HesabyarVault:{flush:async()=>{}},alert:()=>{}};
const storage=new Map();
global.localStorage={getItem(k){return storage.has(k)?storage.get(k):null},setItem(k,v){storage.set(k,String(v))},removeItem(k){storage.delete(k)}};
global.document={readyState:'loading',addEventListener(){}};
global.chartAccounts=[{code:'1001',name:'صندوق',type:'asset'},{code:'1002',name:'بانک',type:'asset'},{code:'1101',name:'دریافتنی',type:'asset'},{code:'2001',name:'پرداختنی عمومی',type:'liability'},{code:'2002',name:'پرداختنی تجاری',type:'liability'},{code:'2101',name:'تسهیلات و وام',type:'liability'},{code:'2201',name:'بدهی‌های بلندمدت',type:'liability'},{code:'3001',name:'سرمایه',type:'equity'},{code:'4001',name:'فروش',type:'revenue'},{code:'5001',name:'هزینه',type:'expense'}];
global.journalEntries=[];
global.syncAccountingSources=()=>true;
global.todayJalali=()=> '1405/09/24';
global.jalaliToIso=()=> '2026-12-15';
global.todayIso=()=> '2026-12-15';
global.fmt=n=>String(n);
global.alert=()=>{};
global.window.HesabyarMoney=require('../domain/money.js');
require('../restaurant-core.js');require('../restaurant-insights.js');require('../restaurant-stations.js');require('../restaurant-dispatch.js');
require('../business-operations.js');
require('../backup-validation.js');
const api=global.window.HesabyarBusiness;
let n=0;
function cafe(tag=''){
 n++;const suffix=' '+n+tag;
 const warehouse=api.createWarehouse({name:'انبار کافه'+suffix});
 const customer=api.createParty({name:'مشتری کافه'+suffix,type:'customer'});
 const milk=api.createGood({name:'شیر'+suffix,kind:'goods',unit:'لیتر',price:0,cost:300,initialQty:10,warehouseId:warehouse.id});
 const bean=api.createGood({name:'دانه قهوه'+suffix,kind:'goods',unit:'کیلوگرم',price:0,cost:50000,initialQty:2,warehouseId:warehouse.id});
 const cake=api.createGood({name:'کیک'+suffix,kind:'goods',price:4000,cost:1500,initialQty:5,warehouseId:warehouse.id});
 return {warehouse,customer,milk,bean,cake,suffix};
}
async function latte(c,price=5000){return api.createRestaurantMenuItem({name:'لاته'+c.suffix,price,taxRate:0,category:'نوشیدنی گرم',ingredients:[{goodsId:c.milk.id,quantity:0.2},{goodsId:c.bean.id,quantity:0.018}]})}
function readyAll(orderId){for(const t of api.restaurantSnapshot().tickets.filter(x=>x.orderId===orderId&&x.status==='queued')){api.updateKitchenTicket(t.id,'preparing');api.updateKitchenTicket(t.id,'ready')}}
function table(name){return api.createDiningTable({name:name+' '+(++n),area:'سالن',seats:4})}
const DATE='1405/09/25';

test('stations route kitchen tickets by menu category and drive ticket status', async () => {
  const c = cafe();
  const item = await latte(c, 5000);
  api.linkRestaurantMenuItem({ goodsId: c.cake.id, category: 'شیرینی' });
  api.addRestaurantStation({ name: 'بار ' + c.suffix, categories: ['نوشیدنی گرم'] });
  assert.throws(() => api.addRestaurantStation({ name: 'دیگر ' + c.suffix, categories: ['نوشیدنی گرم'] }), /قبلاً/);
  const st = api.restaurantStations().find(x => x.categories.includes('نوشیدنی گرم'));
  const t = table('میز ایستگاه');
  const o = api.openRestaurantOrder({ tableId: t.id, serviceType: 'dine_in', warehouseId: c.warehouse.id, partyId: c.customer.id, lines: [{ goodsId: item.good.id, quantity: 1 }, { goodsId: c.cake.id, quantity: 1 }] });
  api.sendRestaurantOrderToKitchen(o.id);
  const bar = api.restaurantStationBoard(st.id);
  assert.equal(bar.rows.length, 1);
  assert.equal(bar.rows[0].itemName.startsWith('لاته'), true);
  assert.ok(api.restaurantStationBoard('default').rows.some(r => r.itemName.startsWith('کیک')));
  api.updateKitchenTicket(bar.rows[0].ticketId, 'preparing');
  assert.equal(api.restaurantStationBoard(st.id).preparing, 1);
  assert.equal(api.restaurantStationLoad().find(x => x.stationId === st.id).preparing, 1);
  assert.equal(JSON.parse(storage.get('hesabyar_business_restaurant_stations_v1')).length >= 1, true);
});

test('delivery dispatch assigns a courier once, tracks status and reports', async () => {
  const c = cafe();
  const dine = api.openRestaurantOrder({ tableId: table('میز بی‌ارسال').id, serviceType: 'dine_in', warehouseId: c.warehouse.id, partyId: c.customer.id, lines: [{ goodsId: c.cake.id, quantity: 1 }] });
  assert.throws(() => api.assignRestaurantCourier(dine.id, { courier: 'علی' }), /ارسالی/);
  const o = api.openRestaurantOrder({ serviceType: 'delivery', warehouseId: c.warehouse.id, partyId: c.customer.id, customerName: 'سارا', delivery: { phone: '09120000000', address: 'تهران خیابان ولیعصر ۱۰' }, lines: [{ goodsId: c.cake.id, quantity: 1 }] });
  const d = api.assignRestaurantCourier(o.id, { courier: 'پیک نمونه' });
  assert.equal(d.status, 'assigned');
  assert.throws(() => api.assignRestaurantCourier(o.id, { courier: 'دیگری' }), /فعال/);
  api.advanceRestaurantDispatch(d.id, 'out_for_delivery');
  assert.throws(() => api.advanceRestaurantDispatch(d.id, 'failed'), /دلیل/);
  assert.equal(api.advanceRestaurantDispatch(d.id, 'delivered').status, 'delivered');
  const today = new Date().toISOString().slice(0, 10);
  const rep = api.restaurantCourierReport(today, today);
  assert.equal(rep.find(x => x.courier === 'پیک نمونه').delivered, 1);
  assert.equal(JSON.parse(storage.get('hesabyar_business_restaurant_dispatches_v1')).length >= 1, true);
});

test('restaurant workspace exposes stations and dispatch panels on the kitchen and orders pages', () => {
  const src = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'business-operations.js'), 'utf8');
  assert.match(src, /<h3>ایستگاه‌های آشپزخانه<\/h3>/);
  assert.match(src, /<h3>ارسال و پیک<\/h3>/);
  assert.match(src, /تیکت‌های آشپزخانه\|ایستگاه‌های آشپزخانه/);
  assert.match(src, /تحلیل منو و تقاضا\|ارسال و پیک/);
  assert.match(src, /function renderExtras\(\)/);
});
