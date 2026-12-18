const test=require('node:test'),assert=require('node:assert/strict'),E=require('../education-tuition.js');
const world=()=>{const {courses,course}=E.createCourse([],{name:'زبان انگلیسی',fee:1000,capacity:2});return {courses,course,enrollments:[]}};
const enr=(s,student,extra={})=>E.enroll(s,{studentId:student,courseId:s.course.id,installmentCount:3,firstDue:'2026-12-20',...extra});

test('course validation and duplicate active names',()=>{
  assert.throws(()=>E.createCourse([],{name:'ا',fee:1,capacity:1}),/نام دوره/);
  assert.throws(()=>E.createCourse([],{name:'دوره',fee:-1,capacity:1}),/شهریه/);
  assert.throws(()=>E.createCourse([],{name:'دوره',fee:1,capacity:0}),/ظرفیت/);
  const {courses}=E.createCourse([],{name:'دوره الف',fee:1,capacity:1});
  assert.throws(()=>E.createCourse(courses,{name:'دوره الف',fee:1,capacity:1}),/همین نام/);
});
test('installments split exactly with the remainder on the first ones and dated by interval',()=>{
  const r=E.splitInstallments(1000,3,'2026-12-30',30);
  assert.deepEqual(r.map(x=>x.amount),[334,333,333]);
  assert.equal(r.reduce((n,x)=>n+x.amount,0),1000);
  assert.deepEqual(r.map(x=>x.dueDate),['2026-12-30','2027-01-29','2027-02-28']);
  assert.throws(()=>E.splitInstallments(2,3,'2026-12-30'),/تعداد/);
  assert.throws(()=>E.splitInstallments(10,2,'2026-02-30'),/تاریخ/);
});
test('enrollment enforces capacity, duplicates and discount bounds; cancelled seats are freed',()=>{
  const w=world();let s={...w};
  ({enrollments:s.enrollments}=enr(s,'s1'));
  assert.throws(()=>enr(s,'s1'),/قبلاً/);
  ({enrollments:s.enrollments}=enr(s,'s2',{discount:200}));
  assert.equal(s.enrollments[1].total,800);
  assert.throws(()=>enr(s,'s3'),/ظرفیت/);
  const id=s.enrollments[0].id;
  ({enrollments:s.enrollments}=E.cancelEnrollment(s.enrollments,id));
  assert.doesNotThrow(()=>enr(s,'s3'));
  assert.throws(()=>enr(s,'s4',{discount:2000}),/تخفیف/);
  assert.throws(()=>E.enroll(s,{studentId:'x',courseId:'none'}),/پیدا نشد/);
});
test('payments fill the oldest installments first and cannot exceed the balance',()=>{
  const s=world();let {enrollments,enrollment}=enr(s,'s1');
  ({enrollments,enrollment}=E.recordPayment(enrollments,enrollment.id,500));
  assert.deepEqual(enrollment.installments.map(i=>i.paid),[334,166,0]);
  assert.throws(()=>E.recordPayment(enrollments,enrollment.id,501),/مانده 500/);
  assert.throws(()=>E.recordPayment(enrollments,enrollment.id,0),/مبلغ/);
  ({enrollment}=E.recordPayment(enrollments,enrollment.id,500));
  assert.equal(enrollment.installments.every(i=>i.paid===i.amount),true);
});
test('cancel reports the refund due; status counts only active enrollments and overdue balances',()=>{
  const s=world();let {enrollments,enrollment}=enr(s,'s1');
  ({enrollments}=E.recordPayment(enrollments,enrollment.id,334));
  assert.deepEqual(E.tuitionStatus(enrollments,'2027-01-01'),{billed:1000,paid:334,outstanding:666,overdue:0});
  assert.equal(E.tuitionStatus(enrollments,'2027-02-01').overdue,333);
  const c=E.cancelEnrollment(enrollments,enrollment.id);
  assert.equal(c.enrollment.refundDue,334);
  assert.equal(E.tuitionStatus(c.enrollments,'2027-02-01').billed,0);
  assert.throws(()=>E.cancelEnrollment(c.enrollments,enrollment.id),/پیدا نشد/);
});
