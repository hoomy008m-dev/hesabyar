const test=require('node:test'),assert=require('node:assert/strict'),C=require('../clinic-appointments.js');
// 2026-12-19 شنبه (6)
const prov=(extra={})=>C.createProvider([],{name:'دکتر نمونه',specialty:'عمومی',slotMinutes:30,weekdays:[6],startTime:'09:00',endTime:'11:00',visitFee:500000,...extra});

test('provider validation',()=>{
  assert.throws(()=>prov({name:'د'}),/نام/);
  assert.throws(()=>prov({slotMinutes:3}),/طول/);
  assert.throws(()=>prov({weekdays:[]}),/روزهای/);
  assert.throws(()=>prov({startTime:'11:00',endTime:'09:00'}),/ساعت شروع/);
  assert.throws(()=>prov({visitFee:-1}),/ویزیت‌فی/);
  assert.throws(()=>prov({startTime:'9:00'}),/ساعت معتبر/);
});
test('free slots follow the grid, weekday and exclude booked but not cancelled slots',()=>{
  const {providers,provider}=prov();
  assert.deepEqual(C.freeSlots(providers,[],provider.id,'2026-12-19'),['09:00','09:30','10:00','10:30']);
  assert.deepEqual(C.freeSlots(providers,[],provider.id,'2026-12-20'),[]);
  let {appointments,appointment}=C.book([],providers,{providerId:provider.id,patientPartyId:'p1',date:'2026-12-19',time:'09:30'});
  assert.deepEqual(C.freeSlots(providers,appointments,provider.id,'2026-12-19'),['09:00','10:00','10:30']);
  ({appointments}=C.setStatus(appointments,appointment.id,'cancelled'));
  assert.equal(C.freeSlots(providers,appointments,provider.id,'2026-12-19').length,4);
});
test('booking rejects off-grid times, double bookings and a patient double-booked at the same time',()=>{
  const a=prov(),b=C.createProvider(a.providers,{name:'دکتر دوم',slotMinutes:30,weekdays:[6],startTime:'09:00',endTime:'11:00',visitFee:1});
  const base={providerId:a.provider.id,patientPartyId:'p1',date:'2026-12-19',time:'09:00'};
  let {appointments}=C.book([],b.providers,base);
  assert.throws(()=>C.book(appointments,b.providers,{...base,patientPartyId:'p2'}),/رزرو شده/);
  assert.throws(()=>C.book(appointments,b.providers,{...base,providerId:b.provider.id}),/نوبت دیگری/);
  assert.throws(()=>C.book(appointments,b.providers,{...base,time:'09:10'}),/برنامه/);
  assert.throws(()=>C.book(appointments,b.providers,{...base,time:'11:00'}),/برنامه/);
  assert.throws(()=>C.book(appointments,b.providers,{...base,date:'2026-12-20',time:'09:30'}),/برنامه/);
  assert.throws(()=>C.book(appointments,b.providers,{...base,patientPartyId:''}),/بیمار/);
});
test('clinical data is refused (privacy by design)',()=>{
  assert.throws(()=>prov({diagnosis:'x'}),/داده‌ی بالینی/);
  const {providers,provider}=prov();
  for(const k of ['diagnosis','notes','medication','symptoms','prescription'])
    assert.throws(()=>C.book([],providers,{providerId:provider.id,patientPartyId:'p1',date:'2026-12-19',time:'09:00',[k]:'x'}),/داده‌ی بالینی/);
});
test('status flow; invoicing only completed appointments and only once; line has no clinical text',()=>{
  const {providers,provider}=prov();
  let {appointments,appointment}=C.book([],providers,{providerId:provider.id,patientPartyId:'p1',date:'2026-12-19',time:'09:00',fee:450000});
  assert.throws(()=>C.toInvoiceLine(appointments,providers,appointment.id),/انجام‌شده/);
  ({appointments}=C.setStatus(appointments,appointment.id,'completed'));
  assert.throws(()=>C.setStatus(appointments,appointment.id,'cancelled'),/مجاز نیست/);
  const r=C.toInvoiceLine(appointments,providers,appointment.id);
  assert.deepEqual(r.line,{description:'ویزیت · دکتر نمونه',quantity:1,unitPrice:450000});
  assert.equal(r.partyId,'p1');
  assert.throws(()=>C.toInvoiceLine(r.appointments,providers,appointment.id),/قبلاً/);
});
test('provider stats: no-show rate counts only closed visits; revenue only from completed',()=>{
  const {providers,provider}=prov({endTime:'12:00'});let ap=[];
  const add=(t,s)=>{let a;({appointments:ap,appointment:a}=C.book(ap,providers,{providerId:provider.id,patientPartyId:'p'+t,date:'2026-12-19',time:t}));if(s)({appointments:ap}=C.setStatus(ap,a.id,s))};
  add('09:00','completed');add('09:30','completed');add('10:00','no_show');add('10:30','cancelled');add('11:00');
  assert.deepEqual(C.providerStats(ap,provider.id,'2026-12-19','2026-12-19'),{total:5,booked:1,completed:2,noShow:1,cancelled:1,noShowPct:33.3,revenue:1000000});
  assert.throws(()=>C.providerStats(ap,provider.id,'2026-12-20','2026-12-19'),/بازه/);
});
