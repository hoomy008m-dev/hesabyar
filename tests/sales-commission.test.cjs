const test=require('node:test'),assert=require('node:assert/strict'),C=require('../sales-commission.js');
const sale=(id,sp,net,paid,date='2026-12-10',total=net)=>({id,type:'sale',status:'posted',salespersonId:sp,net,total,paid,date});
const ret=(id,orig,net,date='2026-12-12')=>({id,type:'sale_return',status:'posted',originalInvoiceId:orig,net,total:net,paid:0,date});

test('flat rate on net sales minus linked returns',()=>{
  const r=C.commissionReport([sale('a','v1',1000,1000),sale('b','v1',500,0),ret('r1','a',200)],{v1:{rate:5}});
  assert.equal(r[0].base,1300);assert.equal(r[0].commission,65);assert.equal(r[0].returns,1);
});
test('collected basis only pays on money actually received (net of tax share)',()=>{
  const r=C.commissionReport([sale('a','v1',1000,500,'2026-12-10',1100)],{v1:{rate:10,basis:'collected'}});
  assert.equal(r[0].collected,Math.round(1000*500/1100));
  assert.equal(r[0].commission,Math.round(r[0].collected*0.1));
});
test('marginal tiers apply each rate to its own slice',()=>{
  assert.equal(C.applyTiers(1500,[{from:0,rate:2},{from:1000,rate:5}]),20+25);
  assert.equal(C.applyTiers(500,[{from:0,rate:2},{from:1000,rate:5}]),10);
  assert.equal(C.applyTiers(0,[{from:0,rate:2}]),0);
});
test('returns not linked to an original invoice, other salespeople and out-of-range dates are ignored',()=>{
  const inv=[sale('a','v1',1000,1000),sale('b','v2',400,400),{...ret('x',null,300)},ret('r2','b',100),sale('old','v1',9999,9999,'2026-01-01')];
  const r=C.commissionReport(inv,{v1:{rate:10},v2:{rate:10}},{from:'2026-12-01',to:'2026-12-31'});
  const by=Object.fromEntries(r.map(x=>[x.salespersonId,x]));
  assert.equal(by.v1.base,1000);assert.equal(by.v2.base,300);
});
test('a salesperson without a rule is skipped; invalid rules and ranges are rejected',()=>{
  assert.deepEqual(C.commissionReport([sale('a','v9',100,100)],{}),[]);
  assert.throws(()=>C.normalizeRule({rate:150}),/بین ۰ تا ۱۰۰/);
  assert.throws(()=>C.normalizeRule({tiers:[{from:100,rate:5}]}),/از صفر/);
  assert.throws(()=>C.normalizeRule({tiers:[{from:0,rate:1},{from:0,rate:2}]}),/تکراری/);
  assert.throws(()=>C.commissionReport([],{},{from:'2026-12-31',to:'2026-12-01'}),/بازه/);
});
test('returns never push the base below zero',()=>{
  const r=C.commissionReport([sale('a','v1',100,100),ret('r','a',100),ret('r2','a',100)],{v1:{rate:10}});
  assert.equal(r[0].base,0);assert.equal(r[0].commission,0);
});

test('postInvoice records a valid salesperson and the report reads persisted rules from the shared invoices',async()=>{
  global.window={HesabyarVault:{flush:async()=>{}},alert:()=>{}};
  const storage=new Map();
  global.localStorage={getItem:k=>storage.has(k)?storage.get(k):null,setItem:(k,v)=>storage.set(k,String(v)),removeItem:k=>storage.delete(k)};
  global.document={readyState:'loading',addEventListener(){}};
  global.chartAccounts=[{code:'1001',name:'صندوق',type:'asset'},{code:'1002',name:'بانک',type:'asset'},{code:'1101',name:'د',type:'asset'},{code:'2002',name:'پ',type:'liability'},{code:'3001',name:'س',type:'equity'},{code:'4001',name:'ف',type:'revenue'},{code:'5001',name:'ه',type:'expense'}];
  global.journalEntries=[];global.syncAccountingSources=()=>true;global.todayJalali=()=>'1405/09/24';global.jalaliToIso=()=>'2026-12-15';global.todayIso=()=>'2026-12-15';global.fmt=n=>String(n);
  delete require.cache[require.resolve('../sales-commission.js')];require('../sales-commission.js');require('../business-operations.js');
  const api=global.window.HesabyarBusiness;
  const emp=api.createEmployee({name:'ویزیتور یک',baseSalary:1000});
  const c=api.createParty({name:'مشتری پورسانت',type:'customer'}),w=api.createWarehouse({name:'انبار پورسانت'});
  const g=api.createGood({name:'کالا پورسانت',kind:'goods',unit:'عدد',price:1000,cost:100,taxRate:0,initialQty:50,warehouseId:w.id});
  const mk=extra=>api.postInvoice({type:'sale',date:'1405/09/24',partyId:c.id,warehouseId:w.id,paid:2000,cashCode:'1001',lines:[{goodsId:g.id,quantity:2,unitPrice:1000,discount:0}],...extra});
  const inv=mk({salespersonId:emp.id});
  assert.equal(inv.salespersonId,emp.id);
  assert.throws(()=>mk({salespersonId:'nobody'}),/فعال نیست/);
  assert.throws(()=>api.postInvoice({type:'sale_return',date:'1405/09/24',partyId:c.id,warehouseId:w.id,paid:0,cashCode:'1001',originalInvoiceId:inv.id,salespersonId:emp.id,lines:[{goodsId:g.id,quantity:1,unitPrice:1000,discount:0}]}),/فقط برای فاکتور فروش/);
  await api.saveSalesCommissionRule(emp.id,{rate:10,basis:'net'});
  assert.deepEqual(api.salesCommissionRules()[emp.id],{basis:'net',tiers:[{from:0,rate:10}]});
  await assert.rejects(api.saveSalesCommissionRule('nobody',{rate:10}),/فعال/);
  const rep=api.salesCommissionReport(api.salesCommissionRules());
  assert.equal(rep[0].base,2000);assert.equal(rep[0].commission,200);
  await api.saveSalesCommissionRule(emp.id,{rate:10,basis:'collected'});
  assert.deepEqual(api.salesCommissionRules()[emp.id],{basis:'collected',tiers:[{from:0,rate:10}]});
  await assert.rejects(api.saveSalesCommissionRule(emp.id,{rate:101}),/بین ۰ تا ۱۰۰/);
});
