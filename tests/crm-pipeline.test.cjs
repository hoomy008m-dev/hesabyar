const test=require('node:test'),assert=require('node:assert/strict'),C=require('../crm-pipeline.js');
const mk=(leads,d)=>C.createLead(leads,{name:'مشتری '+(d.name||'الف'),...d});

test('lead creation validates input and blocks an active duplicate phone',()=>{
  assert.throws(()=>C.createLead([],{name:'ا'}),/نام سرنخ/);
  assert.throws(()=>C.createLead([],{name:'علی رضایی',value:-1}),/ارزش/);
  assert.throws(()=>C.createLead([],{name:'علی رضایی',nextFollowUp:'2026-02-30'}),/پیگیری/);
  let {leads}=C.createLead([],{name:'علی رضایی',phone:'0912'});
  assert.throws(()=>C.createLead(leads,{name:'کس دیگر',phone:'0912'}),/همین تلفن/);
});
test('stages move only forward along the funnel; lost needs a reason; closed leads are final',()=>{
  let {leads,lead}=C.createLead([],{name:'علی رضایی',value:1000});
  assert.throws(()=>C.moveStage(leads,lead.id,'won'),/مجاز نیست/);
  ({leads}=C.moveStage(leads,lead.id,'qualified'));
  ({leads}=C.moveStage(leads,lead.id,'proposal'));
  ({leads}=C.moveStage(leads,lead.id,'negotiation',{value:1500}));
  assert.throws(()=>C.moveStage(leads,lead.id,'lost'),/دلیل/);
  const won=C.moveStage(leads,lead.id,'won',{at:'2026-12-19'});
  assert.equal(won.lead.value,1500);assert.equal(won.lead.closedAt,'2026-12-19');assert.equal(won.lead.history.length,5);
  assert.throws(()=>C.moveStage(won.leads,lead.id,'lost',{reason:'x'}),/مجاز نیست/);
  assert.throws(()=>C.moveStage(leads,'nope','qualified'),/پیدا نشد/);
});
test('a lost lead stores the reason, clears follow-up and a lost phone can be reused',()=>{
  let {leads,lead}=C.createLead([],{name:'علی رضایی',phone:'0912',nextFollowUp:'2026-12-20'});
  const r=C.moveStage(leads,lead.id,'lost',{reason:'  قیمت بالا  '});
  assert.equal(r.lead.lostReason,'قیمت بالا');assert.equal(r.lead.nextFollowUp,null);
  assert.doesNotThrow(()=>C.createLead(r.leads,{name:'علی رضایی',phone:'0912'}));
});
test('overdue follow-ups ignore closed leads and are sorted oldest first',()=>{
  let leads=[];let a,b,c;
  ({leads,lead:a}=C.createLead(leads,{name:'الف الف',nextFollowUp:'2026-12-10'}));
  ({leads,lead:b}=C.createLead(leads,{name:'ب ب',nextFollowUp:'2026-12-05'}));
  ({leads,lead:c}=C.createLead(leads,{name:'ج ج',nextFollowUp:'2026-12-01'}));
  ({leads}=C.moveStage(leads,c.id,'lost',{reason:'x'}));
  ({leads}=C.scheduleFollowUp(leads,a.id,'2026-12-25'));
  assert.deepEqual(C.overdueFollowUps(leads,'2026-12-19').map(x=>x.id),[b.id]);
  assert.throws(()=>C.scheduleFollowUp(leads,c.id,'2026-12-30'),/بسته‌شده/);
  assert.throws(()=>C.overdueFollowUps(leads,'bad'),/امروز/);
});
test('pipeline summary: counts, weighted value and win rate',()=>{
  let leads=[];const add=(n,v,steps,reason)=>{let l;({leads,lead:l}=C.createLead(leads,{name:n+' '+n,value:v}));for(const s of steps)({leads}=C.moveStage(leads,l.id,s,s==='lost'?{reason:'r'}:{}))};
  add('الف',1000,[]);add('ب',2000,['qualified']);add('ج',4000,['qualified','proposal']);
  add('د',500,['qualified','proposal','negotiation','won']);add('ه',300,['lost']);
  const s=C.pipelineSummary(leads);
  assert.equal(s.openCount,3);assert.equal(s.openValue,7000);
  assert.equal(s.weightedValue,Math.round(1000*.1+2000*.3+4000*.5));
  assert.equal(s.wonValue,500);assert.equal(s.winRate,50);
  assert.equal(C.pipelineSummary([]).winRate,null);
});
