'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const source=fs.readFileSync(require.resolve('../backup-validation.js'),'utf8');
function validator(){
 const window={};
 vm.runInNewContext(source,{window,Array,Object,Set,Map,Error,JSON,Number,String,Date,Math,Promise});
 return window.HesabyarBackupValidation.validateStorage;
}
const encode=value=>JSON.stringify(value);
test('accepts valid restaurant order, table, kitchen ticket and business references',()=>{
 const storage={
  hesabyar_restaurant_tables_v1:encode([{id:'t1',name:'میز ۱'}]),
  hesabyar_business_parties_v1:encode([{id:'p1',type:'customer'}]),
  hesabyar_business_warehouses_v1:encode([{id:'w1'}]),
  hesabyar_business_goods_v1:encode([{id:'g1',kind:'goods'}]),
  hesabyar_business_invoices_v1:encode([{id:'i1'}]),
  hesabyar_restaurant_orders_v1:encode([{id:'o1',tableId:'t1',partyId:'p1',warehouseId:'w1',invoiceId:'i1',lines:[{goodsId:'g1',quantity:1,unitPrice:100}]}]),
  hesabyar_restaurant_kitchen_tickets_v1:encode([{id:'k1',orderId:'o1',goodsId:'g1',lineIndex:0,quantity:1}])
 };
 assert.equal(validator()(storage),true);
});
test('rejects restaurant orders linked to a missing table',()=>{
 const storage={hesabyar_restaurant_orders_v1:encode([{id:'o1',tableId:'missing',lines:[{goodsId:'g1',quantity:1,unitPrice:1}]}]),hesabyar_restaurant_tables_v1:encode([])};
 assert.throws(()=>validator()(storage),/میز سفارش/);
});
test('rejects restaurant orders linked to a missing customer',()=>{
 const storage={hesabyar_restaurant_orders_v1:encode([{id:'o1',partyId:'missing',lines:[{goodsId:'g1',quantity:1,unitPrice:1}]}]),hesabyar_business_parties_v1:encode([])};
 assert.throws(()=>validator()(storage),/مشتری سفارش/);
});
test('rejects kitchen tickets linked to a missing order',()=>{
 const storage={hesabyar_restaurant_kitchen_tickets_v1:encode([{id:'k1',orderId:'missing',lineIndex:0,quantity:1}]),hesabyar_restaurant_orders_v1:encode([])};
 assert.throws(()=>validator()(storage),/سفارش تیکت آشپزخانه/);
});
test('rejects restaurant order lines with invalid quantities or missing goods',()=>{
 const storage={hesabyar_restaurant_orders_v1:encode([{id:'o1',partyId:'p1',warehouseId:'w1',lines:[{goodsId:'g1',quantity:0,unitPrice:1}]}]),hesabyar_business_goods_v1:encode([{id:'g1'}]),hesabyar_business_parties_v1:encode([{id:'p1'}]),hesabyar_business_warehouses_v1:encode([{id:'w1'}])};
 assert.throws(()=>validator()(storage),/تعداد یا قیمت/);
});
test('rejects duplicate IDs in business and restaurant collections',()=>{
 const storage={hesabyar_restaurant_tables_v1:encode([{id:'t1'},{id:'t1'}])};
 assert.throws(()=>validator()(storage),/شناسه تکراری/);
});
test('accepts legacy transaction backups with no optional business modules',()=>{
 assert.equal(validator()({hesabyar_transactions_v1:encode([])}),true);
});

test('rejects malformed legacy transaction records',()=>{
 assert.throws(()=>validator()({hesabyar_transactions_v1:encode([null])}),/رکوردهای/);
});

test('rejects restaurant orders without required customer or warehouse',()=>{
 const storage={hesabyar_restaurant_orders_v1:encode([{id:'o1',lines:[{goodsId:'g1',quantity:1,unitPrice:1}]}]),hesabyar_business_goods_v1:encode([{id:'g1'}])};
 assert.throws(()=>validator()(storage),/مشتری، انبار یا میز/);
});
test('rejects kitchen tickets whose line index or goods do not match the order',()=>{
 const storage={
  hesabyar_restaurant_orders_v1:encode([{id:'o1',lines:[{goodsId:'g1',quantity:1,unitPrice:1}]}]),
  hesabyar_restaurant_kitchen_tickets_v1:encode([{id:'k1',orderId:'o1',goodsId:'g2',lineIndex:0,quantity:1}])
 };
 assert.throws(()=>validator()(storage),/تیکت آشپزخانه/);
});

test('validates core accounting datasets before application startup',()=>{
 const validate=validator();
 assert.equal(validate({hesabyar_transactions_v1:encode([{id:1,type:'income',amount:100,date:'2026-12-10',category:'حقوق',account:'نقدی'}]),hesabyar_debts_v1:encode([{id:2,amount:50,paid:0}]),hesabyar_categories_v1:encode(['خوراک','اجاره']),hesabyar_accounts_v1:encode(['نقدی','بانک']),hesabyar_opening_balances_v1:encode({cash:100})}),true);
});
test('rejects malformed core accounting JSON before startup',()=>{
 assert.throws(()=>validator()({hesabyar_transactions_v1:'{broken'}),/ساختار hesabyar_transactions_v1 قابل خواندن نیست/);
});
test('rejects non-array core accounting collections before startup',()=>{
 assert.throws(()=>validator()({hesabyar_debts_v1:encode({id:1,amount:100})}),/بخش hesabyar_debts_v1 باید فهرست باشد/);
});
test('rejects malformed object-backed opening balances before startup',()=>{
 assert.throws(()=>validator()({hesabyar_opening_balances_v1:encode([])}),/بخش hesabyar_opening_balances_v1 باید یک شیء معتبر باشد/);
});

test('validates journal entries against the application default chart when no chart is stored',()=>{
 const validate=validator();
 const journal=[{id:'j1',lines:[{accountCode:'1001',debit:100,credit:0},{accountCode:'4001',debit:0,credit:100}]}];
 assert.equal(validate({hesabyar_journal_entries_v1:encode(journal)}),true);
});
test('rejects malformed text-backed categories without treating them as records',()=>{
 assert.throws(()=>validator()({hesabyar_categories_v1:encode([{name:'خوراک'}])}),/بخش hesabyar_categories_v1 باید فهرست متنی باشد/);
});


test('rejects duplicate journal source keys in a backup',()=>{
 const journal=[
  {id:'j1',sourceKey:'business:invoice:i1',lines:[{accountCode:'1001',debit:100,credit:0},{accountCode:'4001',debit:0,credit:100}]},
  {id:'j2',sourceKey:'business:invoice:i1',lines:[{accountCode:'1001',debit:50,credit:0},{accountCode:'4001',debit:0,credit:50}]}
 ];
 assert.throws(()=>validator()({hesabyar_journal_entries_v1:encode(journal)}),/شناسه منبع تکراری/);
});

test('allows manual journal entries without source keys and distinct generated sources',()=>{
 const journal=[
  {id:'j1',lines:[{accountCode:'1001',debit:100,credit:0},{accountCode:'4001',debit:0,credit:100}]},
  {id:'j2',sourceKey:'business:invoice:i1',lines:[{accountCode:'1001',debit:50,credit:0},{accountCode:'4001',debit:0,credit:50}]},
  {id:'j3',sourceKey:'business:invoice:i2',lines:[{accountCode:'1001',debit:25,credit:0},{accountCode:'4001',debit:0,credit:25}]}
 ];
 assert.equal(validator()({hesabyar_journal_entries_v1:encode(journal)}),true);
});

test('fallback chart recognizes every shared business-operations account code',()=>{
 const codes=['1102','1103','1301','1302','1401','2002','2003','2102','2202','2301','4010','5102','5103'];
 const journal=codes.map((code,index)=>({id:'biz-'+index,sourceKey:'business:test:'+index,lines:[
  {accountCode:code,debit:1,credit:0},
  {accountCode:'3001',debit:0,credit:1}
 ]}));
 assert.equal(validator()({hesabyar_journal_entries_v1:encode(journal)}),true);
});


test('rejects malformed transaction records before applying an encrypted backup',()=>{
 const invalid=[
  {id:1,type:'transfer',amount:100,date:'2026-12-10',category:'درآمد'},
  {id:2,type:'income',amount:0,date:'2026-12-10',category:'درآمد'},
  {id:3,type:'expense',amount:-100,date:'2026-12-10',category:'هزینه'},
  {id:4,type:'expense',amount:100.5,date:'2026-12-10',category:'هزینه'},
  {id:5,type:'expense',amount:true,date:'2026-12-10',category:'هزینه'},
  {id:6,type:'expense',amount:100,date:'2026-02-30',category:'هزینه'},
  {id:7,type:'expense',amount:100,date:'not-a-date',category:'هزینه'},
  {id:8,type:'expense',amount:100,date:'2026-12-10',category:''}
 ];
 for(const row of invalid)assert.throws(()=>validator()({hesabyar_transactions_v1:encode([row])}),/تراکنش شماره 1/);
});

test('validates restored transaction account references and legacy cash defaults',()=>{
 const validate=validator();
 assert.equal(validate({hesabyar_transactions_v1:encode([{type:'expense',amount:'120',date:'2026-12-10',category:'هزینه'}]),hesabyar_accounts_v1:encode(['نقدی','بانک'])}),true);
 assert.equal(validate({hesabyar_transactions_v1:encode([{type:'income',amount:120,date:'2026-12-10',category:'حقوق',account:'بانک'}]),hesabyar_accounts_v1:encode(['نقدی','بانک'])}),true);
 assert.throws(()=>validate({hesabyar_transactions_v1:encode([{type:'income',amount:120,date:'2026-12-10',category:'حقوق',account:'حساب حذف‌شده'}]),hesabyar_accounts_v1:encode(['نقدی','بانک'])}),/تراکنش شماره 1/);
});

test('validates append-only workflow snapshots in encrypted backups',()=>{
 const validate=validator();
 const valid={id:'wf-backup-1',workflowId:'wf-backup-1',requestKey:'workflow:one',requestHash:'{}',recordedAt:'2026-12-22T10:00:00.000Z',instance:{id:'wf-backup-1',events:[{type:'created'}]}};
 assert.doesNotThrow(()=>validate({'hesabyar_workflow_instances_v1':JSON.stringify([valid,{...valid,requestKey:'workflow:two'}])}));
 assert.throws(()=>Validator.validateStorage({'hesabyar_workflow_instances_v1':JSON.stringify([valid,{...valid}])}),/شناسه عملیات تکراری/);
 assert.throws(()=>Validator.validateStorage({'hesabyar_workflow_instances_v1':JSON.stringify([{...valid,instance:{id:'wrong',events:[]}}])}),/سوابق گردش‌کار.*معتبر نیست/);
});
