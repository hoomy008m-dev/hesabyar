const test=require('node:test'),assert=require('node:assert/strict'),R=require('../retail-shifts.js');
const T=h=>'2026-12-18T'+String(h).padStart(2,'0')+':00:00.000Z';
const open=(shifts=[],extra={})=>R.openShift(shifts,{cashier:'علی',openingFloat:1000,openedAt:T(8),...extra});
const sale=(o)=>({id:o.id,type:'sale',status:'posted',total:o.total,paid:o.paid,cashCode:o.cashCode||'1001',createdAt:o.at});

test('opening a second shift on the same drawer is rejected',()=>{
  const {shifts}=open();
  assert.throws(()=>open(shifts),/شیفت باز/);
  assert.doesNotThrow(()=>open(shifts,{cashCode:'1002'}));
});
test('cashier employee identity is preserved on the shift record',()=>{
  const {shift}=open([],{cashierEmployeeId:'employee-42'});
  assert.equal(shift.cashier,'علی');
  assert.equal(shift.cashierEmployeeId,'employee-42');
  assert.throws(()=>open([],{cashierEmployeeId:'x'.repeat(101)}),/شناسه صندوقدار/);
});
test('invalid opening input is rejected',()=>{
  assert.throws(()=>R.openShift([],{cashier:'ع',openingFloat:0,openedAt:T(8)}),/صندوقدار/);
  assert.throws(()=>open([],{openingFloat:-1}),/موجودی/);
  assert.throws(()=>open([],{openingFloat:1.5}),/موجودی/);
  assert.throws(()=>open([],{openedAt:'x'}),/زمان/);
});
test('expected cash = float + cash sales + settlements − cash refunds, credit tracked separately',()=>{
  const {shifts,shift}=open();
  const invoices=[
    sale({id:'a',total:500,paid:500,at:T(9)}),
    sale({id:'b',total:800,paid:300,at:T(10)}),            // 500 on credit
    sale({id:'c',total:900,paid:900,cashCode:'1002',at:T(11)}), // other drawer
    sale({id:'old',total:100,paid:100,at:T(7)}),           // before shift
    {id:'r',type:'sale_return',status:'posted',total:200,paid:200,cashCode:'1001',createdAt:T(12)}
  ];
  const payments=[{invoiceId:'b',amount:100,cashCode:'1001',createdAt:T(13)}];
  invoices[1].paid=400; // settlement already raised invoice.paid
  const {report,shift:closed}=R.closeShift(shifts,shift.id,{countedCash:1700,closedAt:T(16),invoices,payments,cheques:[]});
  assert.equal(report.salesCash,800);       // 500 + 300 (initial part only)
  assert.equal(report.settlementsCash,100);
  assert.equal(report.returnsCash,200);
  assert.equal(report.creditSales,500+900); // legacy aggregate: unpaid + other receiving accounts
  assert.deepEqual(report.salesByAccount,{'1001':800,'1002':900});
  assert.deepEqual(report.settlementsByAccount,{'1001':100});
  assert.deepEqual(report.returnsByAccount,{'1001':200});
  assert.equal(report.expectedCash,1000+800+100-200);
  assert.equal(closed.variance,1700-1700);
  assert.equal(closed.status,'closed');
});
test('cheque settlements are not counted as cash',()=>{
  const {shifts,shift}=open();
  const inv=sale({id:'a',total:1000,paid:1000,at:T(9)}); // 400 cash + 600 via cheque
  const cheques=[{invoiceId:'a',amount:600,invoiceSettlementActive:true}];
  const {report}=R.closeShift(shifts,shift.id,{countedCash:1400,closedAt:T(10),invoices:[inv],payments:[],cheques});
  assert.equal(report.salesCash,400);
  assert.equal(report.expectedCash,1400);
});
test('variance is signed and a shift cannot be closed twice',()=>{
  const {shifts,shift}=open();
  const r=R.closeShift(shifts,shift.id,{countedCash:900,closedAt:T(10),invoices:[],payments:[]});
  assert.equal(r.shift.variance,-100);
  assert.throws(()=>R.closeShift(r.shifts,shift.id,{countedCash:900,closedAt:T(11),invoices:[],payments:[]}),/قبلاً بسته/);
  assert.throws(()=>R.closeShift(shifts,'nope',{countedCash:1,closedAt:T(10)}),/پیدا نشد/);
  assert.throws(()=>R.closeShift(shifts,shift.id,{countedCash:-1,closedAt:T(10)}),/شمارش/);
});
test('a new shift cannot start before the previous one closed',()=>{
  const {shifts,shift}=open();
  const r=R.closeShift(shifts,shift.id,{countedCash:1000,closedAt:T(12),invoices:[],payments:[]});
  assert.throws(()=>R.openShift(r.shifts,{cashier:'رضا',openingFloat:0,openedAt:T(11)}),/پیش از بسته/);
  assert.doesNotThrow(()=>R.openShift(r.shifts,{cashier:'رضا',openingFloat:0,openedAt:T(12)}));
});


test('shift report separates tips, gift cards and deposits without changing expected cash',()=>{
  const {shift}=open();
  const movements=[
    {cashCode:'1001',amount:250,createdAt:T(9),kind:'restaurant-tip'},
    {cashCode:'1001',amount:-50,createdAt:T(10),kind:'restaurant-tip'},
    {cashCode:'1001',amount:400,createdAt:T(11),kind:'restaurant-gift'},
    {cashCode:'1001',amount:-100,createdAt:T(12),kind:'restaurant-deposit'},
    {cashCode:'1002',amount:900,createdAt:T(12),kind:'restaurant-tip'},
    {cashCode:'1001',amount:300,createdAt:T(7),kind:'restaurant-tip'}
  ];
  const report=R.shiftReport(shift,[],[],T(16),[],movements);
  assert.equal(report.otherCash,500);
  assert.deepEqual(report.otherCashByKind,{'restaurant-tip':200,'restaurant-gift':400,'restaurant-deposit':-100});
  assert.equal(report.expectedCash,1500);
});

test('cashier performance aggregates closed shifts by employee identity and date range',()=>{
  const base=(id,name,employeeId,closedAt,salesTotal,variance)=>({id,cashier:name,cashierEmployeeId:employeeId,status:'closed',closedAt,countedCash:1200,variance,report:{salesCount:2,returnsCount:1,salesTotal,salesCash:500,settlementsCash:100,returnsCash:50,expectedCash:1100}});
  const rows=R.cashierPerformance([
    base('a','علی','emp-1',T(12),3000,100),
    base('b','علی رضایی','emp-1',T(13),2000,-50),
    base('c','رضا',null,T(14),1500,20),
    {...base('d','علی','emp-1',T(15),9000,0),status:'open'}
  ],{from:'2026-12-18',to:'2026-12-18'});
  assert.equal(rows.length,2);
  assert.equal(rows[0].cashierEmployeeId,'emp-1');
  assert.equal(rows[0].shiftCount,2);
  assert.equal(rows[0].salesTotal,5000);
  assert.equal(rows[0].expectedCash,2200);
  assert.equal(rows[0].countedCash,2400);
  assert.equal(rows[0].variance,50);
  assert.equal(rows[1].cashier,'رضا');
});
test('cashier performance rejects unsafe aggregate values',()=>{
  const shift={cashier:'علی',status:'closed',closedAt:T(12),countedCash:0,variance:0,report:{salesTotal:Number.MAX_SAFE_INTEGER}};
  assert.throws(()=>R.cashierPerformance([shift,shift]),/محدوده امن/);
});
