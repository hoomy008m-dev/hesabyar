const test=require('node:test'),assert=require('node:assert/strict'),H=require('../hr-attendance.js');
const e=(id,date,i,o)=>({employeeId:id,date,in:i,out:o});

test('worked minutes handles normal and overnight shifts and rejects bad times',()=>{
  assert.equal(H.workedMinutes(e('a','2026-12-01','08:00','17:30')),570);
  assert.equal(H.workedMinutes(e('a','2026-12-01','22:00','06:00')),480);
  assert.throws(()=>H.workedMinutes(e('a','2026-12-01','08:00','08:00')),/یکسان/);
  assert.throws(()=>H.workedMinutes(e('a','2026-12-01','25:00','08:00')),/ساعت/);
  assert.throws(()=>H.workedMinutes(e('a','2026-02-30','08:00','09:00')),/تاریخ/);
});
test('summary: split shifts add up per day; overtime and shortfall are per day, not netted',()=>{
  const r=H.attendanceSummary([e('a','2026-12-01','08:00','12:00'),e('a','2026-12-01','13:00','19:00'),e('a','2026-12-02','09:00','15:00')],{dailyMinutes:480});
  assert.deepEqual(r[0],{employeeId:'a',days:2,workedMinutes:600+360,overtimeMinutes:120,shortfallMinutes:120});
});
test('summary respects the date range and separates employees',()=>{
  const r=H.attendanceSummary([e('a','2026-11-30','08:00','16:00'),e('a','2026-12-01','08:00','16:00'),e('b','2026-12-01','08:00','18:00')],{},{from:'2026-12-01',to:'2026-12-31'});
  assert.equal(r.length,2);assert.equal(r[0].days,1);assert.equal(r[1].overtimeMinutes,120);
});
test('overlapping punches of one employee are rejected (but different employees may overlap)',()=>{
  assert.throws(()=>H.attendanceSummary([e('a','2026-12-01','08:00','12:00'),e('a','2026-12-01','11:00','15:00')]),/هم‌پوشانی/);
  assert.doesNotThrow(()=>H.attendanceSummary([e('a','2026-12-01','08:00','12:00'),e('b','2026-12-01','11:00','15:00')]));
});
test('overtime pay uses integer rounding and validates input',()=>{
  assert.equal(H.overtimePay(90,100000,1.4),Math.round(1.5*100000*1.4));
  assert.equal(H.overtimePay(0,100000),0);
  assert.throws(()=>H.overtimePay(-1,1),/دقایق/);
  assert.throws(()=>H.overtimePay(60,10.5),/نرخ/);
  assert.throws(()=>H.overtimePay(60,10,0.5),/ضریب/);
});
test('leave: balance counts both ends, caps annual leave and blocks overlaps',()=>{
  let leaves=[];
  ({leaves}=H.requestLeave(leaves,{employeeId:'a',type:'annual',from:'2026-12-01',to:'2026-12-05'},26));
  assert.equal(H.leaveBalance(leaves,'a',26,2026).remainingDays,21);
  assert.throws(()=>H.requestLeave(leaves,{employeeId:'a',type:'annual',from:'2026-12-05',to:'2026-12-06'},26),/هم‌پوشانی/);
  assert.throws(()=>H.requestLeave(leaves,{employeeId:'a',type:'annual',from:'2026-12-10',to:'2027-01-10'},26),/مانده‌ی مرخصی/);
  assert.doesNotThrow(()=>H.requestLeave(leaves,{employeeId:'a',type:'sick',from:'2026-12-10',to:'2026-12-30'},26));
  assert.throws(()=>H.requestLeave(leaves,{employeeId:'a',type:'x',from:'2026-12-10',to:'2026-12-11'},26),/نوع/);
  assert.throws(()=>H.requestLeave(leaves,{employeeId:'a',type:'sick',from:'2026-12-11',to:'2026-12-10'},26),/بازه/);
});
test('cancelled leave frees the balance',()=>{
  let {leaves}=H.requestLeave([],{employeeId:'a',type:'annual',from:'2026-12-01',to:'2026-12-05'},26);
  leaves=leaves.map(l=>({...l,status:'cancelled'}));
  assert.equal(H.leaveBalance(leaves,'a',26,2026).usedDays,0);
});
