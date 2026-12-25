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
require('../restaurant-core.js');require('../restaurant-insights.js');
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
test('restaurantInsights joins settled orders, recipe cost and weighted ingredient cost', async () => {
  const c = cafe();
  const latteItem = await latte(c, 5000);
  const cakeItem = api.linkRestaurantMenuItem({ goodsId: c.cake.id, category: 'شیرینی' });
  assert.ok(cakeItem);
  for (const qty of [2, 1]) {
    const t = table('میز تحلیل');
    const o = api.openRestaurantOrder({ tableId: t.id, serviceType: 'dine_in', warehouseId: c.warehouse.id, partyId: c.customer.id, lines: [{ goodsId: latteItem.good.id, quantity: qty }, { goodsId: c.cake.id, quantity: 1 }] });
    api.sendRestaurantOrderToKitchen(o.id);
    readyAll(o.id);
    await api.settleRestaurantOrder(o.id, { date: DATE, payments: [{ cashCode: '1001', amount: qty * 5000 + 4000 }] });
  }
  const r = api.restaurantInsights({ warehouseId: c.warehouse.id, forecastDate: '2026-12-21' });
  const l = r.menu.items.find(x => x.goodsId === latteItem.good.id);
  assert.equal(l.quantity, 3);
  assert.equal(l.net, 15000);
  assert.equal(l.unitCost, Math.round(0.2 * 300 + 0.018 * 50000));
  const k = r.menu.items.find(x => x.goodsId === c.cake.id);
  assert.equal(k.unitCost, 1500);
  assert.ok(['star', 'plowhorse', 'puzzle', 'dog'].includes(l.class));
  assert.ok(l.advice);
  assert.equal(r.pairs.pairs.length, 1);
  assert.equal(r.pairs.pairs[0].orders, 2);
  assert.ok(r.demand.observedDays >= 1);
  assert.equal(r.forecast.date, '2026-12-21');
});

test('restaurant workspace exposes the insights panel under the reports page', () => {
  const src = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'business-operations.js'), 'utf8');
  assert.match(src, /<h3>تحلیل منو و تقاضا<\/h3>/);
  assert.match(src, /id="restInsForm"/);
  assert.match(src, /el\('restInsForm'\)\.onsubmit=/);
  assert.match(src, /گزارش روزانه رستوران\|تحلیل منو و تقاضا/);
  assert.match(src, /restaurantInsights,/);
});
