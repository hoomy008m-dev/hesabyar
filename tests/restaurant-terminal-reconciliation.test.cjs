const test=require('node:test'),assert=require('node:assert/strict'),R=require('../restaurant-terminal-reconciliation.js');
test('daily terminal sales are grouped by account and business date without double counting orders',()=>{
 const orders=[
  {id:'a',status:'settled',settlement:{businessDate:'2026-12-24',payments:[{cashCode:'2001',amount:1200},{cashCode:'1001',amount:300}]}},
  {id:'b',status:'settled',settlement:{businessDate:'2026-12-24',payments:[{cashCode:'2001',amount:800}]}},
  {id:'c',status:'open',settlement:{businessDate:'2026-12-24',payments:[{cashCode:'2001',amount:500}]}},
  {id:'d',status:'settled',settlement:{businessDate:'2026-12-25',payments:[{cashCode:'2001',amount:700}]}}
 ];
 assert.deepEqual(R.summarize(orders,'2001',{from:'2026-12-24',to:'2026-12-24'}).map(x=>({date:x.date,gross:x.gross,transactionCount:x.transactionCount,orderCount:x.orderCount})),[{date:'2026-12-24',gross:2000,transactionCount:2,orderCount:2}]);
});
test('split order aggregate settlement contributes its recorded payment rows once',()=>{
 const orders=[{id:'split',status:'settled',settlement:{businessDate:'2026-12-24',split:true,payments:[{cashCode:'2001',amount:400},{cashCode:'2001',amount:600}]}}];
 const [row]=R.summarize(orders,'2001');assert.equal(row.gross,1000);assert.equal(row.orderCount,1);
});
test('invalid amounts, account and date range are rejected',()=>{
 assert.throws(()=>R.summarize([],''),/انتخاب نشده/);
 assert.throws(()=>R.summarize([], '2001',{from:'2026-12-25',to:'2026-12-24'}),/بازه تاریخ/);
 assert.throws(()=>R.summarize([{id:'x',status:'settled',settlement:{businessDate:'2026-12-24',payments:[{cashCode:'2001',amount:-1}]}}],'2001'),/عدد صحیح نامنفی/);
});
test('deposit comparison reports withholding as a difference, not an assumed fee',()=>{
 assert.deepEqual(R.compareDeposit(100000,98500),{gross:100000,net:98500,difference:1500,withheld:1500,excess:0,status:'net_below_gross'});
 assert.equal(R.compareDeposit(100000,101000).status,'net_above_gross');
});
test('unsafe aggregate overflow is rejected',()=>{
 const orders=[1,2].map((n)=>({id:String(n),status:'settled',settlement:{businessDate:'2026-12-24',payments:[{cashCode:'2001',amount:Number.MAX_SAFE_INTEGER}]}}));
 assert.throws(()=>R.summarize(orders,'2001'),/محدوده عدد امن/);
});
