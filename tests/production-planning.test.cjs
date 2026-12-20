const test=require('node:test'),assert=require('node:assert/strict'),P=require('../production-planning.js');
// 2026-12-19 شنبه(6)، 12-20 یکشنبه(0)، 12-21 دوشنبه(1)
const center=(extra={})=>({id:'c1',minutesPerDay:480,workdays:[6,0,1,2,3],...extra});

test('orders split across working days and skip non-working days',()=>{
  const r=P.planCapacity([center({workdays:[6,1]})],[{id:'o1',centerId:'c1',minutes:600,dueDate:'2026-12-30'}],'2026-12-19');
  assert.deepEqual(r.plan[0].slices,[{date:'2026-12-19',minutes:480},{date:'2026-12-21',minutes:120}]); // یکشنبه کاری نیست
  assert.equal(r.plan[0].late,false);
});
test('earliest due date first; shared capacity pushes the later order and flags lateness',()=>{
  const r=P.planCapacity([center()],[
    {id:'b',centerId:'c1',minutes:480,dueDate:'2026-12-19'},
    {id:'a',centerId:'c1',minutes:480,dueDate:'2026-12-19'}],'2026-12-19');
  assert.deepEqual(r.plan.map(p=>p.orderId),['a','b']);
  assert.equal(r.plan[0].late,false);
  assert.equal(r.plan[1].late,true);assert.equal(r.plan[1].lateDays,1);assert.equal(r.lateCount,1);
  assert.equal(r.minutesByCenter.c1,960);
});
test('centers are independent; unscheduled work is reported when the horizon is exceeded',()=>{
  const r=P.planCapacity([center(),center({id:'c2'})],[{id:'x',centerId:'c1',minutes:480,dueDate:'2026-12-19'},{id:'y',centerId:'c2',minutes:480,dueDate:'2026-12-19'}],'2026-12-19');
  assert.equal(r.lateCount,0);
  const u=P.planCapacity([center()],[{id:'big',centerId:'c1',minutes:480*10,dueDate:'2026-12-19'}],'2026-12-19',3);
  assert.deepEqual(u.unscheduled,[{orderId:'big',remainingMinutes:480*10-480*3}]);
});
test('capacity input validation',()=>{
  assert.throws(()=>P.planCapacity([center({minutesPerDay:0})],[],'2026-12-19'),/ظرفیت/);
  assert.throws(()=>P.planCapacity([center({workdays:[]})],[],'2026-12-19'),/روزهای کاری/);
  assert.throws(()=>P.planCapacity([center()],[{id:'o',centerId:'zz',minutes:1,dueDate:'2026-12-19'}],'2026-12-19'),/پیدا نشد/);
  assert.throws(()=>P.planCapacity([center()],[{id:'o',centerId:'c1',minutes:1.5,dueDate:'2026-12-19'}],'2026-12-19'),/زمان سفارش/);
  assert.throws(()=>P.planCapacity([center()],[],'2026-02-30'),/تاریخ/);
});
test('inspection: accept at the limit, reject above, validate counts, one inspection per batch',()=>{
  let {inspections,inspection}=P.recordInspection([],{batchId:'b1',sampleSize:100,defects:2});
  assert.equal(inspection.result,'accepted');assert.equal(inspection.defectPct,2);
  assert.equal(P.recordInspection(inspections,{batchId:'b2',sampleSize:100,defects:3}).inspection.result,'rejected');
  assert.equal(P.recordInspection([],{batchId:'b3',sampleSize:50,defects:3,maxDefectPct:10}).inspection.result,'accepted');
  assert.throws(()=>P.recordInspection(inspections,{batchId:'b1',sampleSize:10,defects:0}),/قبلاً/);
  assert.throws(()=>P.recordInspection([],{batchId:'b',sampleSize:10,defects:11}),/عیوب/);
  assert.throws(()=>P.recordInspection([],{batchId:'b',sampleSize:0,defects:0}),/نمونه/);
});
test('yield report: rejected batches count no good output; tolerance flags weak batches',()=>{
  const {inspections}=P.recordInspection(P.recordInspection([],{batchId:'b1',sampleSize:100,defects:1}).inspections,{batchId:'b2',sampleSize:100,defects:9});
  const r=P.yieldReport([{id:'b1',plannedQty:100,producedQty:98,scrapQty:2},{id:'b2',plannedQty:100,producedQty:100,scrapQty:0},{id:'b3',plannedQty:100,producedQty:80,scrapQty:20}],inspections,5);
  assert.deepEqual(r.rows.map(x=>[x.batchId,x.yieldPct,x.belowTolerance]),[['b1',98,false],['b2',0,true],['b3',80,true]]);
  assert.equal(r.rows[2].scrapPct,20);
  assert.equal(r.totals.goodQty,178);assert.equal(r.totals.yieldPct,59.3);
  assert.equal(P.yieldReport([],[]).totals.yieldPct,null);
  assert.throws(()=>P.yieldReport([{id:'x',plannedQty:0,producedQty:0,scrapQty:0}],[]),/برنامه/);
  assert.throws(()=>P.yieldReport([{id:'x',plannedQty:1,producedQty:-1,scrapQty:0}],[]),/producedQty/);
});
