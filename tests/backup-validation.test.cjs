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


test('accepts balanced journal entries in legacy backups without a stored chart',()=>{
 const storage={hesabyar_journal_entries_v1:encode([{id:'j1',status:'posted',lines:[{accountCode:'1001',debit:250,credit:0},{accountCode:'4001',debit:0,credit:250}]}])};
 assert.equal(validator()(storage),true);
});

test('accepts business-operation accounts in legacy backups without a stored chart',()=>{
 const storage={hesabyar_journal_entries_v1:encode([{id:'j2',status:'posted',lines:[{accountCode:'1302',debit:500,credit:0},{accountCode:'1301',debit:0,credit:500}]}])};
 assert.equal(validator()(storage),true);
});

test('rejects journal entries that reference an unknown account when a custom chart exists',()=>{
 const storage={
  hesabyar_chart_accounts_v1:encode([{code:'1001',name:'صندوق',type:'asset'},{code:'4001',name:'درآمد',type:'revenue'}]),
  hesabyar_journal_entries_v1:encode([{id:'j3',status:'posted',lines:[{accountCode:'9999',debit:100,credit:0},{accountCode:'4001',debit:0,credit:100}]}])
 };
 assert.throws(()=>validator()(storage),/ردیف سند حسابداری/);
});


test('rejects an explicitly empty chart instead of treating it as a legacy missing chart',()=>{
 const storage={
  hesabyar_chart_accounts_v1:encode([]),
  hesabyar_journal_entries_v1:encode([{id:'j-empty-chart',lines:[{accountCode:'1001',debit:100,credit:0},{accountCode:'4001',debit:0,credit:100}]}])
 };
 assert.throws(()=>validator()(storage),/کدینگ حساب‌ها در فایل پشتیبان خالی است/);
});

test('rejects custom charts with missing or duplicate account codes',()=>{
 const journal=encode([{id:'j4',lines:[{accountCode:'1001',debit:1,credit:0},{accountCode:'1001',debit:0,credit:1}]}]);
 const duplicate={hesabyar_chart_accounts_v1:encode([{code:'1001'},{code:'1001'}]),hesabyar_journal_entries_v1:journal};
 const missing={hesabyar_chart_accounts_v1:encode([{name:'بدون کد'}]),hesabyar_journal_entries_v1:journal};
 assert.throws(()=>validator()(duplicate),/کدینگ حساب‌ها/);
 assert.throws(()=>validator()(missing),/کدینگ حساب‌ها/);
});


test('validates invoice line goods and stock ledger source references',()=>{
 const missingInvoiceGood={
  hesabyar_business_invoices_v1:encode([{id:'i1',lines:[{goodsId:'missing'}]}]),
  hesabyar_business_goods_v1:encode([])
 };
 const missingStockInvoice={
  hesabyar_business_stock_ledger_v1:encode([{id:'s1',goodsId:'g1',warehouseId:'w1',invoiceId:'missing'}]),
  hesabyar_business_goods_v1:encode([{id:'g1'}]),
  hesabyar_business_warehouses_v1:encode([{id:'w1'}]),
  hesabyar_business_invoices_v1:encode([])
 };
 const missingProduction={
  hesabyar_business_stock_ledger_v1:encode([{id:'s2',goodsId:'g1',warehouseId:'w1',productionId:'missing'}]),
  hesabyar_business_goods_v1:encode([{id:'g1'}]),
  hesabyar_business_warehouses_v1:encode([{id:'w1'}]),
  hesabyar_business_productions_v1:encode([])
 };
 assert.throws(()=>validator()(missingInvoiceGood),/کالای یکی از ردیف‌های فاکتور/);
 assert.throws(()=>validator()(missingStockInvoice),/فاکتور مرتبط با گردش موجودی/);
 assert.throws(()=>validator()(missingProduction),/دستور تولید مرتبط با گردش موجودی/);
});

test('validates payment installment and production output goods references',()=>{
 const missingInstallment={
  hesabyar_business_payments_v1:encode([{id:'p1',invoiceId:'i1',installmentId:'missing'}]),
  hesabyar_business_invoices_v1:encode([{id:'i1'}]),
  hesabyar_business_installments_v1:encode([])
 };
 const missingOutput={
  hesabyar_business_productions_v1:encode([{id:'prod1',outputGoodId:'missing'}]),
  hesabyar_business_goods_v1:encode([])
 };
 assert.throws(()=>validator()(missingInstallment),/قسط مرتبط با پرداخت/);
 assert.throws(()=>validator()(missingOutput),/کالای خروجی دستور تولید/);
});

test('validates business journal voucher source links to operational records',()=>{
 const baseVoucher=(sourceKey)=>encode([{id:'j1',sourceKey,lines:[{accountCode:'1001',debit:100,credit:0},{accountCode:'4001',debit:0,credit:100}]}]);
 const invoiceMissing={hesabyar_journal_entries_v1:baseVoucher('business:invoice:i-missing'),hesabyar_chart_accounts_v1:encode([{code:'1001'},{code:'4001'}]),hesabyar_business_invoices_v1:encode([])};
 const productionMissing={hesabyar_journal_entries_v1:baseVoucher('business:production:p-missing'),hesabyar_chart_accounts_v1:encode([{code:'1001'},{code:'4001'}]),hesabyar_business_productions_v1:encode([])};
 const chequeMissing={hesabyar_journal_entries_v1:baseVoucher('business:cheque:c-missing:received'),hesabyar_chart_accounts_v1:encode([{code:'1001'},{code:'4001'}]),hesabyar_business_cheques_v1:encode([])};
 assert.throws(()=>validator()(invoiceMissing),/سند دفتر روزنامه به فاکتور/);
 assert.throws(()=>validator()(productionMissing),/سند دفتر روزنامه به تولید/);
 assert.throws(()=>validator()(chequeMissing),/سند دفتر روزنامه به چک/);
});


test('accepts legacy journal entries using a custom bank account retained in bank data',()=>{
 const storage={
  hesabyar_business_bank_accounts_v1:encode([{id:'b1',accountCode:'1015',name:'بانک سفارشی'}]),
  hesabyar_journal_entries_v1:encode([{id:'j5',lines:[{accountCode:'1015',debit:750,credit:0},{accountCode:'4001',debit:0,credit:750}]}])
 };
 assert.equal(validator()(storage),true);
});


test('validates core financial record collections and rejects malformed non-array sections',()=>{
 const valid={hesabyar_transfers_v1:encode([{id:'tr1',from:'نقدی',to:'بانک',amount:100}]),hesabyar_debts_v1:encode([{id:'d1',type:'receivable',amount:100}]),hesabyar_checks_v1:encode([{id:'c1',amount:100}])};
 assert.equal(validator()(valid),true);
 assert.throws(()=>validator()({hesabyar_loans_v1:encode({id:'l1'})}),/باید فهرست باشد/);
 assert.throws(()=>validator()({hesabyar_assets_v1:encode([null])}),/ساختار معتبری ندارد/);
});

test('validates account and category string lists without duplicates',()=>{
 assert.equal(validator()({hesabyar_accounts_v1:encode(['نقدی','بانک']),hesabyar_categories_v1:encode(['فروش','هزینه'])}),true);
 assert.throws(()=>validator()({hesabyar_accounts_v1:encode(['نقدی','نقدی'])}),/متن‌های غیرخالی و بدون تکرار/);
 assert.throws(()=>validator()({hesabyar_categories_v1:encode(['فروش',null])}),/متن‌های غیرخالی و بدون تکرار/);
});

test('validates opening balance maps and rejects impossible opening dates',()=>{
 assert.equal(validator()({hesabyar_opening_balances_v1:encode({'نقدی':100}),hesabyar_opening_dates_v1:encode({'نقدی':'2026-12-20'})}),true);
 assert.throws(()=>validator()({hesabyar_opening_balances_v1:encode({'نقدی':'not-a-number'})}),/مقادیر/);
 assert.throws(()=>validator()({hesabyar_opening_dates_v1:encode({'نقدی':'2026-02-31'})}),/مقادیر/);
});

test('validates chart account codes, names, types and automatic source uniqueness',()=>{
 const valid={hesabyar_chart_accounts_v1:encode([
  {code:'1001',name:'صندوق',type:'asset',sourceKey:'cash:نقدی'},
  {code:'4001',name:'فروش',type:'revenue'}
 ])};
 assert.equal(validator()(valid),true);
 for(const chart of [
  [{code:'1',name:'صندوق',type:'asset'}],
  [{code:'1001',name:'',type:'asset'}],
  [{code:'1001',name:'صندوق',type:'unknown'}],
  [{code:'1001',name:'صندوق',type:'asset'},{code:'1002',name:'صندوق',type:'asset'}],
  [{code:'1001',name:'صندوق',type:'asset',sourceKey:'cash:x'},{code:'1002',name:'بانک',type:'asset',sourceKey:'cash:x'}]
 ]) assert.throws(()=>validator()({hesabyar_chart_accounts_v1:encode(chart)}),/کدینگ حساب‌ها/);
});
