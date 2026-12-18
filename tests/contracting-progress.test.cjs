const test=require('node:test'),assert=require('node:assert/strict'),K=require('../contracting-progress.js');
const ctr=()=>K.createContract({name:'پروژه‌ی ساختمان',amount:1000000,advancePct:10,retentionPct:5,taxPct:10});

test('contract validation',()=>{
  assert.throws(()=>K.createContract({name:'ا',amount:1}),/عنوان/);
  assert.throws(()=>K.createContract({name:'قرارداد',amount:0}),/مثبت/);
  assert.throws(()=>K.createContract({name:'قرارداد',amount:100,retentionPct:120}),/حسن/);
});
test('first statement: cumulative progress yields work, proportional advance recovery, retention and tax',()=>{
  const c=ctr();const {statement:s}=K.createStatement([],c,{cumulativeProgressPct:40});
  assert.equal(s.work,400000);assert.equal(s.tax,40000);
  assert.equal(s.advanceRecovery,40000); // 10% advance = 100000 recovered pro-rata at 40%
  assert.equal(s.retention,20000);
  assert.equal(s.net,400000+40000-40000-20000);
});
test('progress must increase; period amounts are differences of cumulative values and sum exactly',()=>{
  const c=K.createContract({name:'قرارداد گرد',amount:1000,advancePct:0,retentionPct:7,taxPct:0});
  let st=[];
  for(const p of [33.3,66.6,100]){({statements:st}=K.createStatement(st,c,{cumulativeProgressPct:p}))}
  assert.equal(st.reduce((n,x)=>n+x.work,0),1000);
  assert.equal(st.reduce((n,x)=>n+x.retention,0),70);
  assert.throws(()=>K.createStatement(st,c,{cumulativeProgressPct:100}),/بیشتر/);
  assert.throws(()=>K.createStatement([],c,{cumulativeProgressPct:101}),/پیشرفت/);
});
test('advance is fully recovered by 100% and never over-recovered',()=>{
  const c=ctr();let st=[];
  for(const p of [30,70,100])({statements:st}=K.createStatement(st,c,{cumulativeProgressPct:p}));
  assert.equal(st.reduce((n,x)=>n+x.advanceRecovery,0),100000);
  assert.equal(K.contractSummary(st,c).advanceOutstanding,0);
});
test('retention is released only after the final statement and only once',()=>{
  const c=ctr();let st=[];
  ({statements:st}=K.createStatement(st,c,{cumulativeProgressPct:50}));
  assert.throws(()=>K.releaseRetention(st,c),/نهایی/);
  assert.equal(K.contractSummary(st,c).retentionHeld,25000);
  ({statements:st}=K.createStatement(st,c,{cumulativeProgressPct:100}));
  const r=K.releaseRetention(st,c);
  assert.equal(r.amount,50000);
  assert.throws(()=>K.releaseRetention(r.statements,c),/قبلاً/);
  assert.equal(K.contractSummary(r.statements,c).retentionHeld,0);
});
test('negative net payable is rejected (advance recovery larger than the period work)',()=>{
  const c=K.createContract({name:'پیش‌پرداخت سنگین',amount:1000,advancePct:100,retentionPct:50,taxPct:0});
  assert.throws(()=>K.createStatement([],c,{cumulativeProgressPct:10}),/منفی/);
});
