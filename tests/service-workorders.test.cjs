const test=require('node:test'),assert=require('node:assert/strict'),S=require('../service-workorders.js');
const start=()=>{const r=S.createWorkOrder([],{title:'تعمیر دستگاه',partyId:'p1',hourlyRate:600000});return {orders:r.orders,id:r.order.id}};

test('creation validates input and numbers sequentially',()=>{
  assert.throws(()=>S.createWorkOrder([],{title:'ا',partyId:'p',hourlyRate:1}),/عنوان/);
  assert.throws(()=>S.createWorkOrder([],{title:'عنوان',hourlyRate:1}),/مشتری/);
  assert.throws(()=>S.createWorkOrder([],{title:'عنوان',partyId:'p',hourlyRate:-1}),/نرخ/);
  let {orders}=start();({orders}=S.createWorkOrder(orders,{title:'دومی',partyId:'p',hourlyRate:1}));
  assert.equal(orders[1].number,'WO-00002');
});
test('logging time moves open to in_progress; labor is minutes/60 × rate, rounded',()=>{
  let {orders,id}=start();
  ({orders}=S.logTime(orders,id,{resource:'کارشناس ۱',minutes:90}));
  ({orders}=S.logTime(orders,id,{resource:'کارشناس ۲',minutes:20,rate:300000}));
  assert.equal(orders[0].status,'in_progress');
  assert.equal(S.billable(orders[0]).labor,900000+100000);
  assert.equal(S.billable(orders[0]).minutes,110);
  assert.throws(()=>S.logTime(orders,id,{resource:'x',minutes:0}),/دقایق/);
  assert.throws(()=>S.logTime(orders,id,{minutes:10}),/منبع/);
});
test('status flow is enforced; empty orders cannot be completed; closed orders are read-only',()=>{
  let {orders,id}=start();
  assert.throws(()=>S.setStatus(orders,id,'invoiced'),/مجاز نیست/);
  ({orders}=S.setStatus(orders,id,'in_progress'));
  assert.throws(()=>S.setStatus(orders,id,'done'),/بدون زمان/);
  ({orders}=S.logTime(orders,id,{resource:'ک',minutes:60}));
  ({orders}=S.setStatus(orders,id,'done'));
  assert.throws(()=>S.logTime(orders,id,{resource:'ک',minutes:5}),/نمی‌توان/);
  ({orders}=S.setStatus(orders,id,'in_progress')); // reopening is allowed before invoicing
  assert.doesNotThrow(()=>S.logTime(orders,id,{resource:'ک',minutes:5}));
});
test('materials and fixed fee are added to the bill; margin excludes only material cost',()=>{
  let r=S.createWorkOrder([],{title:'نصب و راه‌اندازی',partyId:'p',hourlyRate:0,fixedFee:500000});
  let {orders}=r;const id=r.order.id;
  ({orders}=S.addMaterial(orders,id,{name:'کابل',quantity:3,unitPrice:100000,unitCost:60000}));
  assert.throws(()=>S.addMaterial(orders,id,{name:'x',quantity:1.5,unitPrice:1}),/تعداد/);
  ({orders}=S.setStatus(orders,id,'in_progress'));({orders}=S.setStatus(orders,id,'done'));
  assert.deepEqual(S.profitability(orders),[{number:'WO-00001',revenue:800000,materialCost:180000,margin:620000}]);
});
test('invoice lines come only from completed orders and close the order exactly once',()=>{
  let {orders,id}=start();
  ({orders}=S.logTime(orders,id,{resource:'ک',minutes:30}));
  ({orders}=S.addMaterial(orders,id,{name:'قطعه',quantity:2,unitPrice:50000}));
  assert.throws(()=>S.toInvoiceLines(orders,id),/تکمیل‌شده/);
  ({orders}=S.setStatus(orders,id,'done'));
  const r=S.toInvoiceLines(orders,id);
  assert.equal(r.total,300000+100000);
  assert.equal(r.lines.reduce((n,l)=>n+l.quantity*l.unitPrice,0),r.total);
  assert.equal(r.order.status,'invoiced');
  assert.throws(()=>S.toInvoiceLines(r.orders,id),/تکمیل‌شده/);
  assert.throws(()=>S.setStatus(r.orders,id,'cancelled'),/مجاز نیست/);
});
