const test=require('node:test'),assert=require('node:assert/strict'),D=require('../distribution-routes.js');
// 2026-12-19 شنبه (6)، 2026-12-20 یکشنبه (0)
const mk=(routes,extra={})=>D.createRoute(routes,{name:'مسیر الف',salespersonId:'v1',weekdays:[6,1],stops:['p1','p2'],...extra});

test('route validation: name, weekdays, stops and duplicate customers',()=>{
  assert.throws(()=>mk([],{name:'ا'}),/نام/);
  assert.throws(()=>mk([],{weekdays:[7]}),/روزهای/);
  assert.throws(()=>mk([],{weekdays:[1,1]}),/روزهای/);
  assert.throws(()=>mk([],{stops:[]}),/ایستگاه/);
  assert.throws(()=>mk([],{stops:['p1','p1']}),/تکراری/);
  assert.throws(()=>mk([],{salespersonId:''}),/ویزیتور/);
});
test('a customer cannot be in two active routes of one salesperson on the same weekday',()=>{
  const {routes}=mk([]);
  assert.throws(()=>mk(routes,{name:'مسیر ب',weekdays:[6],stops:['p2','p9']}),/مسیر «مسیر الف»/);
  assert.doesNotThrow(()=>mk(routes,{name:'مسیر ب',weekdays:[3],stops:['p2']}));
  assert.doesNotThrow(()=>mk(routes,{name:'مسیر ج',salespersonId:'v2',weekdays:[6],stops:['p2']}));
});
test('planned visits follow the weekday and the optional salesperson filter',()=>{
  const {routes}=mk([]);
  assert.deepEqual(D.plannedVisits(routes,'2026-12-19').map(x=>x.partyId),['p1','p2']);
  assert.deepEqual(D.plannedVisits(routes,'2026-12-20'),[]);
  assert.deepEqual(D.plannedVisits(routes,'2026-12-19','v9'),[]);
  assert.throws(()=>D.plannedVisits(routes,'2026-02-30'),/تاریخ/);
});
test('visit logging: outcomes, invoice linkage, duplicates and the planned flag',()=>{
  const {routes}=mk([]);let visits=[];
  ({visits}=D.logVisit(visits,routes,{date:'2026-12-19',partyId:'p1',salespersonId:'v1',outcome:'order',invoiceId:'inv1'}));
  assert.throws(()=>D.logVisit(visits,routes,{date:'2026-12-19',partyId:'p1',salespersonId:'v1',outcome:'absent'}),/قبلاً/);
  assert.throws(()=>D.logVisit(visits,routes,{date:'2026-12-19',partyId:'p2',salespersonId:'v1',outcome:'order'}),/فاکتور/);
  assert.throws(()=>D.logVisit(visits,routes,{date:'2026-12-19',partyId:'p2',salespersonId:'v1',outcome:'closed',invoiceId:'x'}),/فقط/);
  assert.throws(()=>D.logVisit(visits,routes,{date:'2026-12-19',partyId:'p2',salespersonId:'v1',outcome:'maybe'}),/نتیجه/);
  const r=D.logVisit(visits,routes,{date:'2026-12-19',partyId:'zz',salespersonId:'v1',outcome:'no_order'});
  assert.equal(r.visit.planned,false);assert.equal(visits[0].planned,true);
});
test('coverage report: planned vs done, unplanned visits and conversion',()=>{
  const {routes}=mk([]);let visits=[];
  const log=d=>({visits}=D.logVisit(visits,routes,{salespersonId:'v1',...d}));
  log({date:'2026-12-19',partyId:'p1',outcome:'order',invoiceId:'i'});
  log({date:'2026-12-19',partyId:'p2',outcome:'closed'});
  log({date:'2026-12-19',partyId:'p9',outcome:'no_order'});
  // دوشنبه ۲۱ آذر = 2026-12-21 (weekday 1): دو ایستگاه برنامه‌ریزی، هیچ‌کدام ویزیت نشد
  const r=D.coverageReport(visits,routes,'2026-12-19','2026-12-21');
  assert.deepEqual(r,{planned:4,plannedDone:2,missed:2,coveragePct:50,totalVisits:3,unplannedVisits:1,orders:1,conversionPct:33.3});
  assert.equal(D.coverageReport([],routes,'2026-12-20','2026-12-20').coveragePct,null);
  assert.throws(()=>D.coverageReport(visits,routes,'2026-12-21','2026-12-19'),/بازه/);
  assert.throws(()=>D.coverageReport(visits,routes,'2025-01-01','2026-12-31'),/یک سال/);
});
