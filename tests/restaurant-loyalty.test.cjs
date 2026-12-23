'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const L=require('../restaurant-loyalty.js');
const invoice=(extra={})=>({id:'inv-1',number:'REST-R-1',type:'sale',status:'posted',partyId:'customer-1',total:125000,paid:125000,due:0,...extra});
test('awards integer points only after a fully settled posted sale invoice',()=>{
 const r=L.award([],invoice(),{earnEveryToman:10000,pointsPerStep:1});
 assert.equal(r.entry.points,12);assert.equal(r.entry.invoiceId,'inv-1');assert.equal(r.entry.partyId,'customer-1');
 assert.throws(()=>L.award([],invoice({due:1,paid:124999})),/تسویه کامل/);
 assert.throws(()=>L.award([],invoice({status:'draft'})),/ثبت‌شده/);
 assert.throws(()=>L.award([],invoice({type:'purchase'})),/فروش/);
});
test('invoice idempotency prevents duplicate awards including recovered settlement calls',()=>{
 const first=L.award([],invoice());const second=L.award(first.ledger,invoice());
 assert.equal(second.replay,true);assert.equal(second.ledger.length,1);assert.equal(L.balance(second.ledger,'customer-1'),12);
});
test('below-threshold sales and disabled loyalty do not create ledger entries',()=>{
 assert.equal(L.award([],invoice({total:9999,paid:9999}),{}).ledger.length,0);
 assert.equal(L.award([],invoice(),{enabled:false}).ledger.length,0);
});
test('refund reversal is append-only, bounded by original earned points, and idempotent',()=>{
 const first=L.award([],invoice());const rev=L.reverse(first.ledger,invoice(),5,'refund-1');
 assert.equal(L.balance(rev.ledger,'customer-1'),7);
 assert.equal(L.reverse(rev.ledger,invoice(),5,'refund-1').replay,true);
 assert.throws(()=>L.reverse(rev.ledger,invoice(),8,'refund-2'),/بیشتر است/);
});
test('rules reject unsafe values and summary reconciles issued, reversed and balances',()=>{
 assert.throws(()=>L.normalizeRules({earnEveryToman:0}),/آستانه/);
 const earned=L.award([],invoice());const reversed=L.reverse(earned.ledger,invoice(),2,'refund');
 const s=L.summary(reversed.ledger);assert.equal(s.customers,1);assert.equal(s.pointsIssued,12);assert.equal(s.pointsReversed,2);assert.equal(s.balances[0].points,10);
});
