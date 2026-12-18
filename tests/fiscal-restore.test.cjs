'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const source=fs.readFileSync(require.resolve('../fiscal-periods.js'),'utf8');
const PERIOD_KEY='hesabyar_fiscal_periods_v1';
const TX_KEY='hesabyar_transactions_v1';
function setup(currentTransactions=[],currentOrders=[],currentBusinessTransfers=[]){
 const values=new Map([
  [PERIOD_KEY,JSON.stringify([{yearCode:'1404',startDate:'2025-03-21',endDate:'2026-03-20',status:'closed'}])],
  [TX_KEY,JSON.stringify(currentTransactions)],
  ['hesabyar_restaurant_orders_v1',JSON.stringify(currentOrders)],
  ['hesabyar_business_transfers_v1',JSON.stringify(currentBusinessTransfers)]
 ]);
 const localStorage={getItem:key=>values.has(key)?values.get(key):null,setItem:(key,value)=>values.set(key,String(value)),removeItem:key=>values.delete(key)};
 const window={localStorage};
 vm.runInNewContext(source,{window,globalThis:window,Map,Set,Array,Object,String,Number,Date,JSON,Error,RegExp});
 return window.HesabyarFiscalPeriods;
}
const encode=rows=>JSON.stringify(rows);
test('restore validation rejects adding a transaction inside a closed fiscal period',()=>{
 const fiscal=setup();
 const incoming={[TX_KEY]:encode([{id:1,date:'2025-10-01',type:'expense',amount:100}])};
 assert.throws(()=>fiscal.validateRestoreStorage(incoming),/دوره مالی 1404 بسته است/);
});
test('restore validation rejects deleting or changing a transaction from a closed period',()=>{
 const fiscal=setup([{id:1,date:'2025-10-01',type:'expense',amount:100}]);
 assert.throws(()=>fiscal.validateRestoreStorage({[TX_KEY]:encode([])}),/دوره مالی 1404 بسته است/);
 assert.throws(()=>fiscal.validateRestoreStorage({[TX_KEY]:encode([{id:1,date:'2025-10-01',type:'expense',amount:200}])}),/دوره مالی 1404 بسته است/);
});
test('restore validation allows an unchanged closed-period transaction and new-period transactions',()=>{
 const row={id:1,date:'2025-10-01',type:'expense',amount:100};
 const fiscal=setup([row]);
 assert.equal(fiscal.validateRestoreStorage({[TX_KEY]:encode([row,{id:2,date:'2026-04-01',type:'income',amount:200}])}),true);
});

test('restaurant order guard blocks financial edits and deletion in a closed period but permits lifecycle updates',()=>{
 const fiscal=setup();
 const original={id:'order-1',createdAt:'2025-10-01T10:00:00.000Z',status:'open',invoiceId:null,lines:[{goodsId:'g1',quantity:1,unitPrice:100,status:'queued'}]};
 const lifecycle={...original,status:'settled',invoiceId:'invoice-1',updatedAt:'2026-04-02T10:00:00.000Z',lines:[{...original.lines[0],status:'served'}]};
 assert.equal(fiscal.assertRestaurantOrderMutation([lifecycle],[original]),true);
 assert.throws(()=>fiscal.assertRestaurantOrderMutation([{...original,lines:[{...original.lines[0],quantity:2}]}],[original]),/دوره مالی 1404 بسته است/);
 assert.throws(()=>fiscal.assertRestaurantOrderMutation([],[original]),/دوره مالی 1404 بسته است/);
});
test('restaurant order guard rejects importing a new order into a closed period',()=>{
 const fiscal=setup();
 const row={id:'order-new',createdAt:'2025-11-01T10:00:00.000Z',status:'open',lines:[{goodsId:'g1',quantity:1,unitPrice:100}]};
 assert.throws(()=>fiscal.assertRestaurantOrderMutation([row],[]),/دوره مالی 1404 بسته است/);
});

test('restore rejects deleting closed-period restaurant orders when the backup omits that collection',()=>{
 const order={id:'legacy-order',createdAt:'2025-11-01T10:00:00.000Z',status:'open',lines:[{goodsId:'g1',quantity:1,unitPrice:100}]};
 const fiscal=setup([],[order]);
 assert.throws(()=>fiscal.validateRestoreStorage({[TX_KEY]:encode([])}),/دوره مالی 1404 بسته است/);
});

test('core transfers and business transfers are validated independently during restore',()=>{
 const fiscal=setup();
 const coreTransfer={id:'core-transfer',date:'2025-11-01',amount:100};
 const businessTransfer={id:'business-transfer',date:'2025-12-01',amount:200};
 assert.throws(()=>fiscal.validateRestoreStorage({
  [TX_KEY]:encode([]),
  ['hesabyar_transfers_v1']:encode([coreTransfer]),
  ['hesabyar_business_transfers_v1']:encode([])
 }),/دوره مالی 1404 بسته است/);
 assert.throws(()=>fiscal.validateRestoreStorage({
  [TX_KEY]:encode([]),
  ['hesabyar_transfers_v1']:encode([]),
  ['hesabyar_business_transfers_v1']:encode([businessTransfer])
 }),/دوره مالی 1404 بسته است/);
 assert.throws(()=>fiscal.assertMutation({businessTransfers:[businessTransfer]},{businessTransfers:[]}),/دوره مالی 1404 بسته است/);
});
