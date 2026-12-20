const test=require('node:test'),assert=require('node:assert/strict'),R=require('../report-builder.js');
const inv=[
 {type:'sale',date:'2026-11-05',net:1000,party:{name:'الف'},status:'posted'},
 {type:'sale',date:'2026-11-20',net:3000,party:{name:'ب'},status:'posted'},
 {type:'sale',date:'2026-12-02',net:500,party:{name:'الف'},status:'posted'},
 {type:'purchase',date:'2026-12-03',net:700,party:{name:'ج'},status:'posted'},
 {type:'sale',date:'2026-12-04',net:9999,party:{name:'الف'},status:'cancelled'}
];
test('filter + group + sum/count/avg over nested fields',()=>{
  const r=R.runReport(inv,{filters:[{field:'type',op:'eq',value:'sale'},{field:'status',op:'eq',value:'posted'}],groupBy:['party.name'],measures:[{agg:'sum',field:'net',as:'total'},{agg:'count',as:'n'},{agg:'avg',field:'net',as:'avg'}]});
  assert.deepEqual(r.rows,[{'party.name':'الف',total:1500,n:2,avg:750},{'party.name':'ب',total:3000,n:1,avg:3000}]);
  assert.equal(r.matched,3);
});
test('date bucketing by month, sorted by the group key',()=>{
  const r=R.runReport(inv,{filters:[{field:'type',op:'eq',value:'sale'},{field:'status',op:'eq',value:'posted'}],groupBy:['date'],dateField:'date',dateBucket:'month',measures:[{agg:'sum',field:'net',as:'total'}]});
  assert.deepEqual(r.rows,[{date:'2026-11',total:4000},{date:'2026-12',total:500}]);
});
test('sort by measure, limit, totalGroups reports the pre-limit count',()=>{
  const r=R.runReport(inv,{groupBy:['party.name'],measures:[{agg:'sum',field:'net',as:'t'}],sortBy:'t',sortDir:'desc',limit:2});
  assert.equal(r.rows.length,2);assert.equal(r.rows[0]['party.name'],'الف');assert.equal(r.totalGroups,3);
});
test('no groupBy yields one total row; defaults to count; non-numeric values are skipped',()=>{
  assert.deepEqual(R.runReport(inv,{}).rows,[{count:5}]);
  const r=R.runReport([{v:'x'},{v:4},{v:6}],{measures:[{agg:'avg',field:'v',as:'a'},{agg:'min',field:'v',as:'lo'},{agg:'max',field:'v',as:'hi'}]});
  assert.deepEqual(r.rows,[{a:5,lo:4,hi:6}]);
  assert.deepEqual(R.runReport([],{measures:[{agg:'sum',field:'v',as:'s'}]}).rows,[]);
});
test('in/contains/range operators work and invalid queries are rejected',()=>{
  assert.equal(R.runReport(inv,{filters:[{field:'party.name',op:'in',value:['ب','ج']}]}).matched,2);
  assert.equal(R.runReport(inv,{filters:[{field:'date',op:'gte',value:'2026-12-01'},{field:'date',op:'lte',value:'2026-12-03'}]}).matched,2);
  assert.equal(R.runReport(inv,{filters:[{field:'type',op:'contains',value:'purch'}]}).matched,1);
  assert.throws(()=>R.runReport(inv,{filters:[{field:'a',op:'like',value:1}]}),/عملگر/);
  assert.throws(()=>R.runReport(inv,{measures:[{agg:'median',field:'net'}]}),/تجمیع/);
  assert.throws(()=>R.runReport(inv,{measures:[{agg:'sum'}]}),/فیلد اندازه/);
  assert.throws(()=>R.runReport(inv,{limit:0}),/سقف/);
  assert.throws(()=>R.runReport(inv,null),/معتبر نیست/);
});
test('the builder never mutates its input',()=>{
  const copy=JSON.parse(JSON.stringify(inv));R.runReport(inv,{groupBy:['type'],measures:[{agg:'sum',field:'net'}]});assert.deepEqual(inv,copy);
});
