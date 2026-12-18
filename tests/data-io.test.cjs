'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const source=fs.readFileSync(require.resolve('../data-io.js'),'utf8');
function api(){const window={HesabyarCore:{parseDate:s=>/^\d{4}-\d{2}-\d{2}$/.test(s)?s:null,getTransactions:()=>[]},HesabyarCsvCrypto:{MAGIC:'HESABYAR-CSV-V1'}};vm.runInNewContext(source,{window,globalThis:window,module:undefined,Array,Object,Set,Map,Error,TypeError,RangeError,Number,String,Math,RegExp,JSON,Promise});return window.HesabyarDataIO}
test('CSV parser supports quoted delimiters, doubled quotes and embedded newlines',()=>{const r=api().parseCsv('"a","b"\r\n"x,y","say ""hi"""\r\n"line1\nline2","z"');assert.equal(r[1][0],'x,y');assert.equal(r[1][1],'say "hi"');assert.equal(r[2][0],'line1\nline2')});
test('CSV parser rejects unclosed quotes',()=>assert.throws(()=>api().parseCsv('"a","b'),/نقل‌قول باز/));
test('Persian amount parser rejects negative, fractional and unsafe values',()=>{const a=api();assert.equal(a.parseAmount('۱۲۳٬۴۵۶'),123456);assert.throws(()=>a.parseAmount('-10'));assert.throws(()=>a.parseAmount('1.5'));assert.throws(()=>a.parseAmount('9007199254740992'))});
test('Persian transaction headers map to validated transaction objects',()=>{const a=api(),m=a.parseCsv('تاریخ,نوع,مبلغ (تومان),دسته‌بندی,حساب,شرح\n2026-01-02,درآمد,250000,فروش,نقدی,"فروش، روزانه"'),r=a.rowsToTransactions(m,{parseDate:s=>s});assert.equal(r[0].amount,250000);assert.equal(r[0].note,'فروش، روزانه')});
test('invalid rows reject the entire import',()=>{const a=api();assert.throws(()=>a.rowsToTransactions(a.parseCsv('تاریخ,نوع,مبلغ (تومان),دسته‌بندی,حساب,شرح\nbad,درآمد,-1,فروش,نقدی,x'),{parseDate:()=>null}),/هیچ تراکنشی وارد نشد/)});
test('exact fingerprints are marked as duplicates',()=>{const a=api(),x={date:'2026-01-01',type:'expense',amount:10,category:'x',account:'نقدی',note:'a'};assert.deepEqual(Array.from(a.findDuplicates([x,{...x,note:'b'}],[x])),[0])});
test('linked and split transactions are excluded from standalone CSV export',()=>{const r=api().transactionsToRows([{date:'2026-01-01',type:'income',amount:5},{date:'2026-01-01',type:'expense',amount:3,debtId:4},{date:'2026-01-01',type:'expense',amount:2,splitGroupId:1}]);assert.equal(r.rows.length,2);assert.equal(r.excluded,2)});

test('import preview skips duplicates and imports only new transactions',async()=>{
 const existing=[{date:'2026-01-01',type:'expense',amount:10,category:'x',account:'نقدی',note:'same'}],added=[];
 const window={HesabyarCore:{getTransactions:()=>existing.concat(added),applyTransactionImport:async rows=>{added.push(...rows);return {imported:rows.length}}},HesabyarCsvCrypto:{MAGIC:'HESABYAR-CSV-V1'}};
 vm.runInNewContext(source,{window,globalThis:window,module:undefined,Array,Object,Set,Map,Error,TypeError,RangeError,Number,String,Math,RegExp,JSON,Promise});
 const rows=[existing[0],{date:'2026-01-02',type:'income',amount:20,category:'y',account:'نقدی',note:'new'}];
 const result=await window.HesabyarDataIO.importPreview({rows});
 assert.equal(result.imported,1);assert.equal(result.skipped,1);assert.equal(added.length,1);assert.equal(added[0].note,'new');
});

test('CSV export excludes malformed dates and unknown transaction types',()=>{
 const r=api().transactionsToRows([
  {date:'2026-02-30',type:'income',amount:10,category:'x'},
  {date:'2026-01-01',type:'transfer',amount:20,category:'x'},
  {date:'2026-01-01',type:'income',amount:30,category:'x'}
 ]);
 assert.equal(r.rows.length,2);assert.equal(r.excluded,2);assert.equal(r.rows[1][1],'درآمد');
});
test('CSV import API cannot bypass duplicate skipping with add mode',async()=>{
 const duplicate={date:'2026-01-01',type:'expense',amount:10,category:'x',account:'نقدی',note:'same'},added=[];
 const window={HesabyarCore:{getTransactions:()=>[duplicate],applyTransactionImport:async rows=>{added.push(...rows);return {imported:rows.length}}},HesabyarCsvCrypto:{MAGIC:'HESABYAR-CSV-V1'}};
 vm.runInNewContext(source,{window,globalThis:window,module:undefined,Array,Object,Set,Map,Error,TypeError,RangeError,Number,String,Math,RegExp,JSON,Promise});
 const result=await window.HesabyarDataIO.importPreview({rows:[duplicate]},'add');
 assert.equal(result.imported,0);assert.equal(result.skipped,1);assert.equal(added.length,0);
});
