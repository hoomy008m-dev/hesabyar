'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
global.window={HesabyarVault:{flush:async()=>{}},alert:()=>{}};
const storage=new Map();
global.localStorage={getItem(k){return storage.has(k)?storage.get(k):null},setItem(k,v){storage.set(k,String(v))},removeItem(k){storage.delete(k)}};
global.document={readyState:'loading',addEventListener(){}};
global.chartAccounts=[{code:'1001',name:'صندوق',type:'asset'},{code:'1002',name:'بانک',type:'asset'},{code:'1101',name:'دریافتنی',type:'asset'},{code:'2002',name:'پرداختنی',type:'liability'},{code:'3001',name:'سرمایه',type:'equity'},{code:'4001',name:'فروش',type:'revenue'},{code:'5001',name:'هزینه',type:'expense'}];
global.journalEntries=[];
global.syncAccountingSources=()=>true;
global.todayJalali=()=> '1405/09/24';
global.jalaliToIso=()=> '2026-12-15';
global.todayIso=()=> '2026-12-15';
global.fmt=n=>String(n);
global.alert=()=>{};
const core=require('../business-operations.js');

test('invoice totals include quantity, discount and VAT with integer money',()=>{
 const result=core.calculateInvoice([{goodsId:'g1',quantity:2,unitPrice:1000,discount:100,taxRate:10}]);
 assert.equal(result.net,1900);
 assert.equal(result.tax,190);
 assert.equal(result.total,2090);
});

test('invoice rejects discount above row value and unsafe amounts',()=>{
 assert.throws(()=>core.calculateInvoice([{quantity:1,unitPrice:100,discount:101,taxRate:0}]),/تخفیف/);
 assert.throws(()=>core.calculateInvoice([{quantity:1,unitPrice:Number.MAX_SAFE_INTEGER+1,discount:0,taxRate:0}]),/عدد صحیح/);
});

test('stock ledger adds and removes quantities and rejects negative inventory',()=>{
 const opening=[{id:'o',goodsId:'g1',warehouseId:'w1',quantity:5,unitCost:20}];
 assert.equal(core.stockBalance('g1','w1',opening),5);
 const after=core.applyStockMovement(opening,{goodsId:'g1',warehouseId:'w1',quantity:-3,unitCost:20});
 assert.equal(core.stockBalance('g1','w1',after),2);
 assert.throws(()=>core.applyStockMovement(after,{goodsId:'g1',warehouseId:'w1',quantity:-3,unitCost:20}),/کافی نیست/);
});

test('sale voucher balances cash, receivable, revenue, VAT and cost of goods',()=>{
 const lines=core.voucherLines('sale',990,400,'1001',900,90,200);
 const voucher=core.makeVoucher({voucherId:'v1',date:'2026-12-15',description:'sale',lines,sourceKey:'business:invoice:v1'});
 const debit=voucher.lines.reduce((n,x)=>n+x.debit,0);
 const credit=voucher.lines.reduce((n,x)=>n+x.credit,0);
 assert.equal(debit,1190);
 assert.equal(credit,1190);
 assert.equal(voucher.lines.find(x=>x.accountCode==='1001').debit,400);
 assert.equal(voucher.lines.find(x=>x.accountCode==='1101').debit,590);
});

test('purchase voucher balances inventory, input VAT, cash and payable',()=>{
 const lines=core.voucherLines('purchase',1100,300,'1002',1000,100,0);
 const debit=lines.reduce((n,x)=>n+x.debit,0);
 const credit=lines.reduce((n,x)=>n+x.credit,0);
 assert.equal(debit,1100);
 assert.equal(credit,1100);
 assert.equal(lines.find(x=>x.accountCode==='1301').debit,1000);
 assert.equal(lines.find(x=>x.accountCode==='2002').credit,800);
});

test('voucher creation rejects unbalanced journal entries',()=>{
 assert.throws(()=>core.makeVoucher({voucherId:'bad',date:'2026-12-15',description:'bad',sourceKey:'business:bad',lines:[{accountCode:'1001',debit:100},{accountCode:'4001',credit:90}]}),/توازن/);
});


test('historical stock movement valuation prefers persisted integer cost and safely falls back for legacy rows',()=>{
 assert.equal(core.stockMovementCostAmount({quantity:-1,unitCost:100.6,costAmount:100}),100);
 assert.equal(core.stockMovementCostAmount({quantity:2,unitCost:100.25}),201);
 assert.throws(()=>core.stockMovementCostAmount({quantity:Number.MAX_SAFE_INTEGER,unitCost:2}),/بهای گردش انبار/);
});

test('moving weighted-average inventory cost uses current ledger balance',()=>{
 const ledger=[
  {goodsId:'g1',warehouseId:'w1',quantity:2,unitCost:100},
  {goodsId:'g1',warehouseId:'w1',quantity:3,unitCost:200},
  {goodsId:'g1',warehouseId:'w1',quantity:-1,unitCost:150}
 ];
 assert.equal(core.averageUnitCost('g1','w1',ledger),162.5);
});


test('sales return creates customer refund liability and restores inventory cost',()=>{
 const lines=core.voucherLines('sale_return',990,300,'1001',900,90,200);
 const debit=lines.reduce((n,x)=>n+x.debit,0),credit=lines.reduce((n,x)=>n+x.credit,0);
 assert.equal(debit,1190);
 assert.equal(credit,1190);
 assert.equal(lines.find(x=>x.accountCode==='2002').credit,690);
 assert.equal(lines.find(x=>x.accountCode==='1301').debit,200);
});

test('request payload canonicalization ignores object key order but preserves array order',()=>{
 assert.equal(core.canonicalRequestJson({b:2,a:{y:4,x:3}}),core.canonicalRequestJson({a:{x:3,y:4},b:2}));
 assert.notEqual(core.canonicalRequestJson({lines:[{goodsId:'a'},{goodsId:'b'}]}),core.canonicalRequestJson({lines:[{goodsId:'b'},{goodsId:'a'}]}));
});
 
test('legacy sale-return safeguard scopes candidates to warehouse and the latest preceding sale',()=>{
 const original={id:'sale-current',type:'sale',status:'posted',partyId:'customer-1',warehouseId:'warehouse-1',date:'2026-12-10',lines:[{goodsId:'good-1'}]};
 const unrelatedWarehouse={id:'legacy-other-warehouse',type:'sale_return',status:'posted',partyId:'customer-1',warehouseId:'warehouse-2',date:'2026-12-11',lines:[{goodsId:'good-1'}]};
 assert.equal(core.hasAmbiguousLegacySaleReturn([original,unrelatedWarehouse],original,'good-1'),false);
 const laterSale={id:'sale-later',type:'sale',status:'posted',partyId:'customer-1',warehouseId:'warehouse-1',date:'2026-12-11',lines:[{goodsId:'good-1'}]};
 const legacyForLaterSale={id:'legacy-later',type:'sale_return',status:'posted',partyId:'customer-1',warehouseId:'warehouse-1',date:'2026-12-12',lines:[{goodsId:'good-1'}]};
 assert.equal(core.hasAmbiguousLegacySaleReturn([original,laterSale,legacyForLaterSale],original,'good-1'),false);
 const legacyForOriginal={id:'legacy-current',type:'sale_return',status:'posted',partyId:'customer-1',warehouseId:'warehouse-1',date:'2026-12-11',lines:[{goodsId:'good-1'}]};
 assert.equal(core.hasAmbiguousLegacySaleReturn([original,legacyForOriginal],original,'good-1'),true);
});
 
test('sales returns must reference the original sale, respect remaining line quantity and restore historical cost',()=>{
 const api=global.window.HesabyarBusiness;
 const customer=api.createParty({name:'مشتری برگشت متصل',type:'customer'});
 const supplier=api.createParty({name:'تأمین‌کننده تغییر بهای کالا',type:'supplier'});
 const warehouse=api.createWarehouse({name:'انبار برگشت متصل'});
 const item=api.createGood({name:'کالای دارای بهای تاریخی',kind:'goods',unit:'عدد',price:300,cost:100,taxRate:0,initialQty:10,warehouseId:warehouse.id});
 const sale=api.postInvoice({type:'sale',date:'1405/09/24',partyId:customer.id,warehouseId:warehouse.id,lines:[{goodsId:item.id,quantity:2,unitPrice:300}]});
 api.postInvoice({type:'purchase',date:'1405/09/25',partyId:supplier.id,warehouseId:warehouse.id,lines:[{goodsId:item.id,quantity:10,unitPrice:200}]});
 assert.throws(()=>api.postInvoice({type:'sale_return',date:'1405/09/26',partyId:customer.id,warehouseId:warehouse.id,lines:[{goodsId:item.id,quantity:1,unitPrice:300,originalLineIndex:0}]}),/فاکتور فروش اصلی/);
 const returned=api.postInvoice({type:'sale_return',date:'1405/09/26',partyId:customer.id,warehouseId:warehouse.id,originalInvoiceId:sale.id,lines:[{goodsId:item.id,quantity:1,unitPrice:300,originalLineIndex:0}]});
 assert.equal(returned.originalInvoiceId,sale.id);
 const movement=JSON.parse(global.localStorage.getItem('hesabyar_business_stock_ledger_v1')).find(x=>x.invoiceId===returned.id);
 assert.equal(movement.unitCost,100);
 assert.equal(movement.originalLineIndex,0);
 const voucher=global.journalEntries.find(x=>x.sourceKey==='business:invoice:'+returned.id);
 assert.equal(voucher.lines.find(x=>x.accountCode==='1301').debit,100);
 assert.equal(voucher.lines.find(x=>x.accountCode==='5102').credit,100);
 assert.throws(()=>api.postInvoice({type:'sale_return',date:'1405/09/27',partyId:customer.id,warehouseId:warehouse.id,originalInvoiceId:sale.id,lines:[{goodsId:item.id,quantity:2,unitPrice:300,originalLineIndex:0}]}),/مقدار برگشتی/);
});
 
test('sales returns can enter a different warehouse and preserve cumulative historical cost',()=>{
 const api=global.window.HesabyarBusiness;
 const customer=api.createParty({name:'مشتری انبار مرجوعی',type:'customer'});
 const source=api.createWarehouse({name:'انبار فروش اولیه'});
 const returns=api.createWarehouse({name:'انبار قرنطینه مرجوعی'});
 const item=api.createGood({name:'کالای مرجوعی بین انبار',kind:'goods',unit:'عدد',price:300,cost:101,taxRate:0,initialQty:3,warehouseId:source.id});
 const sale=api.postInvoice({type:'sale',date:'1405/09/24',partyId:customer.id,warehouseId:source.id,lines:[{goodsId:item.id,quantity:3,unitPrice:300}]});
 const first=api.postInvoice({type:'sale_return',date:'1405/09/25',partyId:customer.id,warehouseId:returns.id,originalInvoiceId:sale.id,lines:[{goodsId:item.id,quantity:1,unitPrice:300,originalLineIndex:0}]});
 const second=api.postInvoice({type:'sale_return',date:'1405/09/26',partyId:customer.id,warehouseId:returns.id,originalInvoiceId:sale.id,lines:[{goodsId:item.id,quantity:2,unitPrice:300,originalLineIndex:0}]});
 assert.equal(api.stockBalance(item.id,source.id),0);
 assert.equal(api.stockBalance(item.id,returns.id),3);
 assert.equal(first.lines[0].historicalCost+second.lines[0].historicalCost,303);
 const movements=JSON.parse(global.localStorage.getItem('hesabyar_business_stock_ledger_v1')).filter(x=>x.invoiceId===first.id||x.invoiceId===second.id);
 assert.equal(movements.reduce((n,x)=>n+(x.costAmount||0),0),303);
 const vouchers=global.journalEntries.filter(x=>x.sourceKey==='business:invoice:'+first.id||x.sourceKey==='business:invoice:'+second.id);
 assert.equal(vouchers.reduce((n,v)=>n+v.lines.filter(x=>x.accountCode==='1301').reduce((a,x)=>a+x.debit,0),0),303);
});

test('purchase return creates supplier receivable and reduces inventory',()=>{
 const lines=core.voucherLines('purchase_return',990,300,'1001',900,90,800,{'1301':800},{'1301':900});
 const debit=lines.reduce((n,x)=>n+x.debit,0),credit=lines.reduce((n,x)=>n+x.credit,0);
 assert.equal(debit,990);
 assert.equal(credit,990);
 assert.equal(lines.find(x=>x.accountCode==='1101').debit,690);
 assert.equal(lines.find(x=>x.accountCode==='1301').credit,800);
 assert.equal(lines.find(x=>x.accountCode==='5002').credit,100);
 const loss=core.voucherLines('purchase_return',990,300,'1001',900,90,1000,{'1301':1000},{'1301':900});
 assert.equal(loss.reduce((n,x)=>n+x.debit,0),1090);assert.equal(loss.reduce((n,x)=>n+x.credit,0),1090);
 assert.equal(loss.find(x=>x.accountCode==='1301').credit,1000);assert.equal(loss.find(x=>x.accountCode==='5002').debit,100);
});


test('barcode lookup normalizes Persian digits and rejects duplicate item codes',()=>{
 const api=global.window.HesabyarBusiness;
 const item=api.createGood({name:'کالای بارکددار',kind:'goods',unit:'عدد',code:'۶۲۶۱۲۳۴۵۶۷۸۹۰',price:100,cost:50,taxRate:0,initialQty:0});
 assert.equal(item.code,'6261234567890');
 assert.equal(api.findGoodByCode(' ۶۲۶۱۲۳۴۵۶۷۸۹۰ ').id,item.id);
 assert.equal(api.findGoodByCode('6261234567891'),null);
 assert.throws(()=>api.createGood({name:'بارکد تکراری',kind:'goods',unit:'عدد',code:'6261234567890',price:100,cost:50,taxRate:0,initialQty:0}),/قبلاً/);
});

test('business invoice posts stock and a balanced journal voucher atomically',async()=>{
 const api=global.window.HesabyarBusiness;
 const customer=api.createParty({name:'مشتری آزمایشی',type:'customer'});
 const warehouse=api.createWarehouse({name:'انبار اصلی'});
 const good=api.createGood({name:'کالای آزمایشی',kind:'goods',unit:'عدد',price:150,cost:100,taxRate:0,initialQty:10,warehouseId:warehouse.id});
 assert.equal(api.stockBalance(good.id,warehouse.id),10);
 const invoice=api.postInvoice({type:'sale',date:'1405/09/24',partyId:customer.id,warehouseId:warehouse.id,paid:100,cashCode:'1001',lines:[{goodsId:good.id,quantity:2,unitPrice:150,discount:0}]});
 assert.equal(invoice.total,300);
 assert.equal(invoice.due,200);
 assert.equal(api.stockBalance(good.id,warehouse.id),8);
 const voucher=global.journalEntries.find(x=>x.sourceKey==='business:invoice:'+invoice.id);
 assert.ok(voucher);
 assert.equal(voucher.lines.reduce((n,x)=>n+x.debit,0),500);
 assert.equal(voucher.lines.reduce((n,x)=>n+x.credit,0),500);
 const payment=api.settleInvoice(invoice.id,200,'1001','1405/09/24');
 assert.equal(payment.amount,200);
 assert.equal(api.partyBalances().find(x=>x.party.id===customer.id).receivable,0);
 assert.equal(JSON.parse(storage.get('hesabyar_business_invoices_v1')).find(x=>x.id===invoice.id).due,0);
});


test('invoice settlement retries with the same request id do not duplicate payment or journal entries',()=>{
 const api=global.window.HesabyarBusiness;const customer=api.createParty({name:'مشتری تسویه تکراری',type:'customer'});const warehouse=api.createWarehouse({name:'انبار تسویه تکراری'});const good=api.createGood({name:'کالای تسویه تکراری',kind:'goods',price:100,cost:40,initialQty:10,warehouseId:warehouse.id});const invoice=api.postInvoice({type:'sale',partyId:customer.id,warehouseId:warehouse.id,date:'1405/09/24',lines:[{goodsId:good.id,quantity:1,unitPrice:100}]});
 const first=api.settleInvoice(invoice.id,30,'1001','1405/09/24','invoice-settle-retry-0001');const second=api.settleInvoice(invoice.id,30,'1001','1405/09/24','invoice-settle-retry-0001');assert.equal(second.id,first.id);assert.equal(JSON.parse(storage.get('hesabyar_business_payments_v1')).filter(x=>x.requestId==='invoice-settle-retry-0001').length,1);assert.equal(JSON.parse(storage.get('hesabyar_business_invoices_v1')).find(x=>x.id===invoice.id).due,70);assert.equal(global.journalEntries.filter(x=>x.sourceKey==='business:settlement:'+first.id).length,1);assert.throws(()=>api.settleInvoice(invoice.id,20,'1001','1405/09/24','invoice-settle-retry-0001'),/اطلاعات متفاوت/);
});

test('independent identical invoice settlements remain separate when request ids differ',()=>{
 const api=global.window.HesabyarBusiness;const customer=api.createParty({name:'مشتری تسویه مستقل',type:'customer'});const warehouse=api.createWarehouse({name:'انبار تسویه مستقل'});const good=api.createGood({name:'کالای تسویه مستقل',kind:'goods',price:100,cost:40,initialQty:10,warehouseId:warehouse.id});const invoice=api.postInvoice({type:'sale',partyId:customer.id,warehouseId:warehouse.id,date:'1405/09/24',lines:[{goodsId:good.id,quantity:1,unitPrice:100}]});
 const a=api.settleInvoice(invoice.id,20,'1001','1405/09/24','invoice-settle-independent-001');const b=api.settleInvoice(invoice.id,20,'1001','1405/09/24','invoice-settle-independent-002');assert.notEqual(a.id,b.id);assert.equal(JSON.parse(storage.get('hesabyar_business_invoices_v1')).find(x=>x.id===invoice.id).due,60);assert.equal(JSON.parse(storage.get('hesabyar_business_payments_v1')).filter(x=>x.invoiceId===invoice.id).length,2);
});

test('installment settlement retries with the same request id return the original payment',()=>{
 const api=global.window.HesabyarBusiness;const customer=api.createParty({name:'مشتری قسط تکراری',type:'customer'});const warehouse=api.createWarehouse({name:'انبار قسط تکراری'});const good=api.createGood({name:'کالای قسط تکراری',kind:'goods',price:100,cost:40,initialQty:10,warehouseId:warehouse.id});const invoice=api.postInvoice({type:'sale',partyId:customer.id,warehouseId:warehouse.id,date:'1405/09/24',lines:[{goodsId:good.id,quantity:1,unitPrice:100}]});const schedule=api.scheduleInstallments(invoice.id,2,'1405/10/01',30);const first=api.settleInstallment(schedule[0].id,'1001','1405/10/01','installment-settle-retry-001');const second=api.settleInstallment(schedule[0].id,'1001','1405/10/01','installment-settle-retry-001');assert.equal(second.payment.id,first.payment.id);assert.equal(JSON.parse(storage.get('hesabyar_business_payments_v1')).filter(x=>x.requestId==='installment-settle-retry-001').length,1);assert.equal(JSON.parse(storage.get('hesabyar_business_invoices_v1')).find(x=>x.id===invoice.id).due,50);assert.equal(global.journalEntries.filter(x=>x.sourceKey==='business:installment:'+first.payment.id).length,1);assert.throws(()=>api.settleInstallment(schedule[0].id,'1002','1405/10/01','installment-settle-retry-001'),/اطلاعات متفاوت/);
});

test('production preserves indivisible total cost in stock valuation and later partial sales',()=>{
 const api=global.window.HesabyarBusiness;
 const warehouse=api.createWarehouse({name:'انبار بهای غیرقابل تقسیم'});
 const raw=api.createGood({name:'ماده با بهای صد',kind:'goods',unit:'عدد',cost:100,initialQty:1,warehouseId:warehouse.id});
 const output=api.createGood({name:'محصول سه‌تایی',kind:'goods',unit:'عدد',cost:0,initialQty:0});
 const recipe=api.createRecipe({name:'فرمول سه‌تایی',outputGoodId:output.id,outputQuantity:3,inputs:[{goodsId:raw.id,quantity:1}]});
 const production=api.runProduction({recipeId:recipe.id,batchCount:1,warehouseId:warehouse.id,date:'1405/09/24'});
 let ledger=JSON.parse(global.localStorage.getItem('hesabyar_business_stock_ledger_v1'));
 assert.equal(production.totalCost,100);
 assert.equal(core.stockLedgerValue(output.id,warehouse.id,ledger),100);
 assert.equal(core.inventoryValuation([{id:output.id,name:output.name,kind:'goods'}],[{id:warehouse.id,name:warehouse.name}],ledger)[0].value,100);
 const customer=api.createParty({name:'مشتری محصول سه‌تایی',type:'customer'});
 const sale=api.postInvoice({type:'sale',date:'1405/09/25',partyId:customer.id,warehouseId:warehouse.id,lines:[{goodsId:output.id,quantity:2,unitPrice:200}]});
 ledger=JSON.parse(global.localStorage.getItem('hesabyar_business_stock_ledger_v1'));
 const voucher=global.journalEntries.find(x=>x.sourceKey==='business:invoice:'+sale.id);
 assert.equal(voucher.lines.find(x=>x.accountCode==='1302').credit,67);
 assert.equal(core.stockLedgerValue(output.id,warehouse.id,ledger),33);
});

test('production recipe consumes raw materials, creates finished goods and posts production cost',()=>{
 const api=global.window.HesabyarBusiness;
 const warehouse=api.createWarehouse({name:'کارگاه تولید'});
 const raw=api.createGood({name:'ماده اولیه تولید',kind:'goods',unit:'کیلو',price:100,cost:50,taxRate:0,initialQty:20,warehouseId:warehouse.id});
 const finished=api.createGood({name:'محصول ساخته‌شده',kind:'goods',unit:'عدد',price:200,cost:0,taxRate:0,initialQty:0});
 const recipe=api.createRecipe({name:'فرمول محصول',outputGoodId:finished.id,outputQuantity:1,inputs:[{goodsId:raw.id,quantity:2}]});
 const production=api.runProduction({recipeId:recipe.id,batchCount:3,warehouseId:warehouse.id,date:'1405/09/24',overhead:60,overheadAccount:'1001'});
 assert.equal(production.quantity,3);
 assert.equal(production.materialCost,300);
 assert.equal(production.totalCost,360);
 assert.equal(api.stockBalance(raw.id,warehouse.id),14);
 assert.equal(api.stockBalance(finished.id,warehouse.id),3);
 const voucher=global.journalEntries.find(x=>x.sourceKey==='business:production:'+production.id);
 assert.ok(voucher);
 assert.equal(voucher.lines.find(x=>x.accountCode==='1302').debit,360);
 assert.equal(voucher.lines.find(x=>x.accountCode==='1301').credit,300);
 assert.equal(voucher.lines.find(x=>x.accountCode==='1001').credit,60);
 assert.equal(voucher.lines.reduce((n,x)=>n+x.debit,0),voucher.lines.reduce((n,x)=>n+x.credit,0));
 const customer=api.createParty({name:'خریدار محصول',type:'customer'});
 const sale=api.postInvoice({type:'sale',date:'1405/09/24',partyId:customer.id,warehouseId:warehouse.id,paid:0,lines:[{goodsId:finished.id,quantity:1,unitPrice:200,discount:0}]});
 const saleVoucher=global.journalEntries.find(x=>x.sourceKey==='business:invoice:'+sale.id);
 assert.equal(saleVoucher.lines.find(x=>x.accountCode==='1302').credit,120);
});


test('warehouse transfer atomically decreases source and increases destination stock',()=>{
 const api=global.window.HesabyarBusiness;
 const source=api.createWarehouse({name:'انبار انتقال مبدأ'});
 const target=api.createWarehouse({name:'انبار انتقال مقصد'});
 const item=api.createGood({name:'کالای قابل انتقال',kind:'goods',unit:'عدد',price:90,cost:30,taxRate:0,initialQty:10,warehouseId:source.id});
 const transfer=api.transferStock({goodsId:item.id,fromWarehouseId:source.id,toWarehouseId:target.id,quantity:4,date:'1405/09/24'});
 assert.equal(transfer.quantity,4);
 assert.equal(api.stockBalance(item.id,source.id),6);
 assert.equal(api.stockBalance(item.id,target.id),4);
 assert.equal(api.stockBalance(item.id),10);
 assert.equal(transfer.value,120);
});


test('warehouse transfer request ids replay without duplicate stock movements and reject changed payloads',()=>{
 const api=global.window.HesabyarBusiness;
 const source=api.createWarehouse({name:'انبار مبدأ idempotency'}),target=api.createWarehouse({name:'انبار مقصد idempotency'});
 const item=api.createGood({name:'کالای انتقال idempotency',kind:'goods',unit:'عدد',price:90,cost:30,taxRate:0,initialQty:10,warehouseId:source.id});
 const payload={requestId:'transfer-request-0001',goodsId:item.id,fromWarehouseId:source.id,toWarehouseId:target.id,quantity:4,date:'1405/09/24'};
 const first=api.transferStock(payload),replay=api.transferStock(payload);
 assert.equal(replay.id,first.id);assert.equal(api.stockBalance(item.id,source.id),6);assert.equal(api.stockBalance(item.id,target.id),4);
 assert.throws(()=>api.transferStock({...payload,quantity:3}),/شناسه درخواست انتقال موجودی/);
 const independent=api.transferStock({...payload,requestId:'transfer-request-0002'});
 assert.notEqual(independent.id,first.id);assert.equal(api.stockBalance(item.id,source.id),2);assert.equal(api.stockBalance(item.id,target.id),8);
});

test('inventory count adjustment updates quantity and posts gain or shortage vouchers',()=>{
 const api=global.window.HesabyarBusiness;
 const warehouse=api.createWarehouse({name:'انبار شمارش'});
 const item=api.createGood({name:'کالای شمارش',kind:'goods',unit:'عدد',price:50,cost:10,taxRate:0,initialQty:5,warehouseId:warehouse.id});
 const gain=api.adjustStock({goodsId:item.id,warehouseId:warehouse.id,delta:2,date:'1405/09/24',reason:'اضافی شمارش'});
 assert.equal(api.stockBalance(item.id,warehouse.id),7);
 const gainVoucher=global.journalEntries.find(x=>x.sourceKey==='business:adjustment:'+gain.id);
 assert.equal(gainVoucher.lines.find(x=>x.accountCode==='1301').debit,20);
 assert.equal(gainVoucher.lines.find(x=>x.accountCode==='4101').credit,20);
 const loss=api.adjustStock({goodsId:item.id,warehouseId:warehouse.id,delta:-1,date:'1405/09/24',reason:'کسری شمارش'});
 assert.equal(api.stockBalance(item.id,warehouse.id),6);
 const lossVoucher=global.journalEntries.find(x=>x.sourceKey==='business:adjustment:'+loss.id);
 assert.equal(lossVoucher.lines.find(x=>x.accountCode==='5001').debit,10);
 assert.equal(lossVoucher.lines.find(x=>x.accountCode==='1301').credit,10);
});


test('inventory adjustment request ids replay without duplicate stock or voucher postings',()=>{
 const api=global.window.HesabyarBusiness;
 const warehouse=api.createWarehouse({name:'انبار اصلاح idempotency'});
 const item=api.createGood({name:'کالای اصلاح idempotency',kind:'goods',unit:'عدد',price:50,cost:10,taxRate:0,initialQty:5,warehouseId:warehouse.id});
 const payload={requestId:'adjustment-request-0001',goodsId:item.id,warehouseId:warehouse.id,delta:2,date:'1405/09/24',reason:'شمارش دوره‌ای'};
 const first=api.adjustStock(payload),replay=api.adjustStock(payload);
 assert.equal(replay.id,first.id);assert.equal(api.stockBalance(item.id,warehouse.id),7);
 const voucherKey='business:adjustment:'+first.id;
 assert.equal(global.journalEntries.filter(x=>x.sourceKey===voucherKey).length,1);
 assert.throws(()=>api.adjustStock({...payload,delta:3}),/شناسه درخواست اصلاح موجودی/);
 const independent=api.adjustStock({...payload,requestId:'adjustment-request-0002'});
 assert.notEqual(independent.id,first.id);assert.equal(api.stockBalance(item.id,warehouse.id),9);
});

test('purchases route finished goods to their stock account and services to expense',()=>{
 const lines=core.voucherLines('purchase',1100,300,'1001',1000,100,0,{}, {'1302':800},200);
 const debit=lines.reduce((n,x)=>n+x.debit,0),credit=lines.reduce((n,x)=>n+x.credit,0);
 assert.equal(debit,1100);
 assert.equal(credit,1100);
 assert.equal(lines.find(x=>x.accountCode==='1302').debit,800);
 assert.equal(lines.find(x=>x.accountCode==='5001').debit,200);
});


test('purchases route finished goods to their stock account and services to expense',()=>{
 const lines=core.voucherLines('purchase',1100,300,'1001',1000,100,0,{}, {'1302':800},200);
 const debit=lines.reduce((n,x)=>n+x.debit,0),credit=lines.reduce((n,x)=>n+x.credit,0);
 assert.equal(debit,1100);
 assert.equal(credit,1100);
 assert.equal(lines.find(x=>x.accountCode==='1302').debit,800);
 assert.equal(lines.find(x=>x.accountCode==='5001').debit,200);
});


test('DB11405 VAT and invoice summaries net returns within a selected date range',()=>{
 const rows=[
  {status:'posted',type:'sale',date:'2026-12-01',net:1000,tax:100,total:1100,paid:500,due:600},
  {status:'posted',type:'sale_return',date:'2026-12-02',net:200,tax:20,total:220,paid:0,due:220},
  {status:'posted',type:'purchase',date:'2026-12-03',net:400,tax:40,total:440,paid:440,due:0},
  {status:'posted',type:'purchase_return',date:'2026-12-04',net:100,tax:10,total:110,paid:0,due:110},
  {status:'posted',type:'sale',date:'2026-11-30',net:9000,tax:900,total:9900,paid:0,due:9900}
 ];
 const vat=core.vatSummary(rows,'2026-12-01','2026-12-31');
 const summary=core.invoiceSummary(rows,'2026-12-01','2026-12-31');
 assert.equal(vat.outputVat,80);assert.equal(vat.inputVat,30);assert.equal(vat.netVat,50);
 assert.equal(summary.netSales,880);assert.equal(summary.netPurchases,330);assert.equal(summary.count,4);
});

test('DB11405 inventory valuation is warehouse-specific and uses weighted average cost',()=>{
 const ledger=[
  {goodsId:'g',warehouseId:'w1',quantity:2,unitCost:100},
  {goodsId:'g',warehouseId:'w1',quantity:2,unitCost:200},
  {goodsId:'g',warehouseId:'w2',quantity:3,unitCost:50}
 ];
 const rows=core.inventoryValuation([{id:'g',name:'کالا',kind:'goods'}],[{id:'w1',name:'انبار ۱'},{id:'w2',name:'انبار ۲'}],ledger);
 assert.equal(rows.find(x=>x.warehouseId==='w1').unitCost,150);
 assert.equal(rows.find(x=>x.warehouseId==='w1').value,600);
 assert.equal(rows.find(x=>x.warehouseId==='w2').value,150);
});

test('DB11405 receivables aging groups posted customer sales and excludes purchases',()=>{
 const rows=[
  {status:'posted',type:'sale',date:'2026-12-15',due:100,number:'S1',partyName:'مشتری'},
  {status:'posted',type:'sale',date:'2026-11-01',due:200,number:'S2',partyName:'مشتری'},
  {status:'posted',type:'purchase',date:'2026-10-01',due:900,number:'P1',partyName:'تأمین‌کننده'}
 ];
 const aging=core.receivableAging(rows,'2026-12-15');
 assert.equal(aging.groups.current,100);
 assert.equal(aging.groups['31-60'],200);
 assert.equal(aging.total,300);
 assert.equal(aging.details.length,2);
});

test('received cheque lifecycle posts recognition, bank clearing and bounced reversal vouchers',()=>{
 const api=global.window.HesabyarBusiness;
 const party=api.createParty({name:'صاحب چک دریافتی',type:'customer'});
 const bank=api.createBankAccount({name:'حساب جاری آزمایشی',kind:'bank',accountCode:'1004',bankName:'بانک آزمایشی',accountNumber:'123456'});
 const cheque=api.registerCheque({direction:'received',number:'RC-100',bankName:'بانک صادرکننده',partyId:party.id,amount:250000,issueDate:'1405/09/24',dueDate:'1405/10/24'});
 assert.equal(cheque.status,'received');
 const recognition=global.journalEntries.find(x=>x.sourceKey==='business:cheque:'+cheque.id+':received');
 assert.equal(recognition.lines.find(x=>x.accountCode==='1102').debit,250000);
 assert.equal(recognition.lines.find(x=>x.accountCode==='1101').credit,250000);
 const cleared=api.transitionCheque(cheque.id,'cleared',{date:'1405/10/24',accountCode:bank.accountCode});
 assert.equal(cleared.status,'cleared');
 const clearing=global.journalEntries.find(x=>x.sourceKey==='business:cheque:'+cheque.id+':cleared');
 assert.equal(clearing.lines.find(x=>x.accountCode==='1004').debit,250000);
 assert.equal(clearing.lines.find(x=>x.accountCode==='1102').credit,250000);
 assert.throws(()=>api.transitionCheque(cheque.id,'bounced',{date:'1405/10/25'}),/مجاز نیست/);
});


test('invoice-linked cheque settles receivable, allocates installments and reopens balance on bounce',()=>{
 const api=global.window.HesabyarBusiness;
 const customer=api.createParty({name:'مشتری تسویه با چک',type:'customer'});
 const warehouse=api.createWarehouse({name:'انبار تسویه چک'});
 const item=api.createGood({name:'کالای فروش با چک',kind:'goods',price:120000,cost:30000,initialQty:4,warehouseId:warehouse.id});
 const invoice=api.postInvoice({type:'sale',partyId:customer.id,warehouseId:warehouse.id,date:'1405/09/24',lines:[{goodsId:item.id,quantity:1,unitPrice:120000}]});
 const schedule=api.scheduleInstallments(invoice.id,2,'1405/10/01',30);
 const cheque=api.registerCheque({direction:'received',number:'LINK-INV-01',bankName:'بانک مرتبط',partyId:customer.id,amount:30000,issueDate:'1405/09/24',dueDate:'1405/10/24',invoiceId:invoice.id});
 assert.equal(cheque.invoiceId,invoice.id);
 assert.equal(cheque.invoiceSettlementActive,true);
 const settled=JSON.parse(global.localStorage.getItem('hesabyar_business_invoices_v1')).find(x=>x.id===invoice.id);
 assert.equal(settled.paid,30000);
 assert.equal(settled.due,90000);
 const firstInstallment=JSON.parse(global.localStorage.getItem('hesabyar_business_installments_v1')).find(x=>x.id===schedule[0].id);
 assert.equal(firstInstallment.paid,30000);
 const bounced=api.transitionCheque(cheque.id,'bounced',{date:'1405/10/24'});
 assert.equal(bounced.invoiceSettlementActive,false);
 const reopened=JSON.parse(global.localStorage.getItem('hesabyar_business_invoices_v1')).find(x=>x.id===invoice.id);
 assert.equal(reopened.paid,0);
 assert.equal(reopened.due,120000);
 const reversedInstallment=JSON.parse(global.localStorage.getItem('hesabyar_business_installments_v1')).find(x=>x.id===schedule[0].id);
 assert.equal(reversedInstallment.paid,0);
 const receivedAgain=api.transitionCheque(cheque.id,'received',{date:'1405/10/25'});
 assert.equal(receivedAgain.invoiceSettlementActive,true);
 const reSettled=JSON.parse(global.localStorage.getItem('hesabyar_business_invoices_v1')).find(x=>x.id===invoice.id);
 assert.equal(reSettled.paid,30000);
 assert.equal(reSettled.due,90000);
 assert.throws(()=>api.registerCheque({direction:'received',number:'LINK-INV-02',bankName:'بانک مرتبط',partyId:customer.id,amount:100000,issueDate:'1405/09/24',dueDate:'1405/10/24',invoiceId:invoice.id}),/مانده فاکتور/);
 api.transitionCheque(cheque.id,'bounced',{date:'1405/10/26'});
 const secondReopen=JSON.parse(global.localStorage.getItem('hesabyar_business_invoices_v1')).find(x=>x.id===invoice.id);
 assert.equal(secondReopen.paid,0);
 assert.equal(secondReopen.due,120000);
 const secondReversedInstallment=JSON.parse(global.localStorage.getItem('hesabyar_business_installments_v1')).find(x=>x.id===schedule[0].id);
 assert.equal(secondReversedInstallment.paid,0);
 const firstReversal=global.journalEntries.find(x=>x.sourceKey==='business:cheque:'+cheque.id+':bounced');
 const secondReversal=global.journalEntries.find(x=>x.sourceKey==='business:cheque:'+cheque.id+':bounced:2');
 assert.ok(firstReversal&&secondReversal);
 assert.notEqual(firstReversal.id,secondReversal.id);
 for(const voucher of [firstReversal,secondReversal])assert.equal(voucher.lines.reduce((sum,line)=>sum+line.debit,0),voucher.lines.reduce((sum,line)=>sum+line.credit,0));
});

test('issued cheque bounce reverses the original payable recognition',()=>{
 const api=global.window.HesabyarBusiness;
 const party=api.createParty({name:'ذی‌نفع چک پرداختی',type:'supplier'});
 const cheque=api.registerCheque({direction:'issued',number:'IS-200',bankName:'بانک صادرکننده',partyId:party.id,amount:90000,issueDate:'1405/09/24',dueDate:'1405/10/24'});
 const original=global.journalEntries.find(x=>x.sourceKey==='business:cheque:'+cheque.id+':issued');
 assert.equal(original.lines.find(x=>x.accountCode==='2002').debit,90000);
 assert.equal(original.lines.find(x=>x.accountCode==='2101').credit,90000);
 const bounced=api.transitionCheque(cheque.id,'bounced',{date:'1405/10/24'});
 assert.equal(bounced.status,'bounced');
 const reversal=global.journalEntries.find(x=>x.sourceKey==='business:cheque:'+cheque.id+':bounced');
 assert.equal(reversal.lines.find(x=>x.accountCode==='2101').debit,90000);
 assert.equal(reversal.lines.find(x=>x.accountCode==='2002').credit,90000);
});


test('customer price groups select item-specific prices with safe fallback',()=>{
 const api=global.window.HesabyarBusiness;
 const wholesale=api.createParty({name:'مشتری عمده آزمایش',type:'customer',priceGroup:'wholesale'});
 const item=api.createGood({name:'کالای دارای قیمت گروهی',kind:'goods',price:100,priceRetail:95,priceWholesale:80,priceAgent:70,cost:40});
 assert.equal(core.priceFor(item,wholesale),80);
 assert.equal(core.priceFor(item,{priceGroup:'agent'}),70);
 assert.equal(core.priceFor(item,{priceGroup:'consumer'}),100);
});


test('DB11405 branch and payroll records persist with balanced salary vouchers',()=>{
 global.chartAccounts=[{code:'1001',name:'صندوق',type:'asset'},{code:'1002',name:'بانک',type:'asset'},{code:'2002',name:'پرداختنی',type:'liability'},{code:'3001',name:'سرمایه',type:'equity'},{code:'4001',name:'فروش',type:'revenue'},{code:'5001',name:'هزینه',type:'expense'}];
 global.journalEntries=[];
 const api=global.window.HesabyarBusiness;
 const branch=api.createBranch({name:'شعبه آزمون',code:'BR-TEST'});
 const employee=api.createEmployee({name:'کارمند آزمون',code:'EMP-TEST',baseSalary:1000000,branchId:branch.id});
 const payroll=api.postPayroll({employeeId:employee.id,period:'2026-12',date:'2026-12-15',allowances:100000,overtime:50000,bonus:0,deductions:150000});
 assert.equal(employee.branchId,branch.id);
 assert.equal(payroll.gross,1150000);
 assert.equal(payroll.net,1000000);
 const voucher=global.journalEntries.find(x=>x.sourceKey==='business:payroll:'+payroll.id);
 assert.ok(voucher);
 assert.equal(voucher.lines.reduce((n,x)=>n+x.debit,0),1150000);
 assert.equal(voucher.lines.reduce((n,x)=>n+x.credit,0),1150000);
 assert.throws(()=>api.postPayroll({employeeId:employee.id,period:'2026-12',date:'2026-12-16'}),/قبلاً ثبت/);
});

test('DB11405 payroll rejects invalid period and deductions above gross',()=>{
 const api=global.window.HesabyarBusiness;
 const employee=api.createEmployee({name:'کارمند اعتبارسنجی',code:'EMP-VALID',baseSalary:1000});
 assert.throws(()=>api.postPayroll({employeeId:employee.id,period:'2026-13',date:'2026-12-15'}),/دوره حقوق/);
 assert.throws(()=>api.postPayroll({employeeId:employee.id,period:'2026-11',date:'2026-12-15',deductions:1001}),/کسورات/);
});


test('branches employees and payroll produce a balanced accrued salary voucher',()=>{
 const api=global.window.HesabyarBusiness;
 const branch=api.createBranch({name:'شعبه آزمون',code:'BR-E2E'});
 const employee=api.createEmployee({name:'کارمند آزمون',code:'EMP-E2E',baseSalary:1000,branchId:branch.id});
 const payroll=api.postPayroll({employeeId:employee.id,period:'2026-12',date:'1405/09/24',base:1000,allowances:100,overtime:50,bonus:0,deductions:200});
 assert.equal(payroll.gross,1150);
 assert.equal(payroll.net,950);
 const voucher=global.journalEntries.find(x=>x.sourceKey==='business:payroll:'+payroll.id);
 assert.equal(voucher.lines.find(x=>x.accountCode==='5101').debit,1150);
 assert.equal(voucher.lines.find(x=>x.accountCode==='2002').credit,950);
 assert.equal(voucher.lines.find(x=>x.accountCode==='2003').credit,200);
 assert.equal(voucher.lines.reduce((n,x)=>n+x.debit,0),voucher.lines.reduce((n,x)=>n+x.credit,0));
 assert.throws(()=>api.postPayroll({employeeId:employee.id,period:'2026-12',date:'1405/09/24'}),/قبلاً ثبت شده/);
});

test('bank accounts persist chart codes and received cheques follow a valid lifecycle',()=>{
 const api=global.window.HesabyarBusiness;
 const party=api.createParty({name:'طرف حساب چک آزمون',type:'customer'});
 const bank=api.createBankAccount({name:'حساب بانکی آزمون',kind:'bank',accountCode:'1005',bankName:'بانک آزمون',accountNumber:'123456'});
 assert.equal(bank.accountCode,'1005');
 const savedChart=JSON.parse(storage.get('hesabyar_chart_accounts_v1'));
 assert.ok(savedChart.some(x=>String(x.code)==='1005'));
 const cheque=api.registerCheque({direction:'received',number:'CHK-E2E-1',bankName:'بانک آزمون',partyId:party.id,amount:5000,issueDate:'1405/09/24',dueDate:'1405/09/30'});
 const receivedVoucher=global.journalEntries.find(x=>x.sourceKey==='business:cheque:'+cheque.id+':received');
 assert.equal(receivedVoucher.lines.find(x=>x.accountCode==='1102').debit,5000);
 const deposited=api.transitionCheque(cheque.id,'deposited',{date:'1405/09/25'});
 assert.equal(deposited.status,'deposited');
 const cleared=api.transitionCheque(cheque.id,'cleared',{date:'1405/09/30',accountCode:'1005'});
 assert.equal(cleared.status,'cleared');
 const clearVoucher=global.journalEntries.find(x=>x.sourceKey==='business:cheque:'+cheque.id+':cleared');
 assert.equal(clearVoucher.lines.find(x=>x.accountCode==='1005').debit,5000);
 assert.equal(clearVoucher.lines.find(x=>x.accountCode==='1102').credit,5000);
 assert.throws(()=>api.transitionCheque(cheque.id,'bounced',{date:'1405/10/01'}),/مجاز نیست/);
});

test('bounced cheque reactivation posts a fresh accounting recognition',()=>{
 const api=global.window.HesabyarBusiness;
 const party=api.createParty({name:'طرف چک برگشتی',type:'customer'});
 const cheque=api.registerCheque({direction:'received',number:'RC-REOPEN',bankName:'بانک آزمون',partyId:party.id,amount:45000,issueDate:'1405/09/24',dueDate:'1405/10/24'});
 api.transitionCheque(cheque.id,'bounced',{date:'1405/10/24'});
 const reReceived=api.transitionCheque(cheque.id,'received',{date:'1405/10/25'});
 assert.equal(reReceived.status,'received');
 const voucher=global.journalEntries.find(x=>x.sourceKey==='business:cheque:'+cheque.id+':re-received:2');
 assert.equal(voucher.lines.find(x=>x.accountCode==='1102').debit,45000);
 assert.equal(voucher.lines.find(x=>x.accountCode==='1101').credit,45000);
});
test('returned incoming cheque reverses its receivable recognition',()=>{
 const api=global.window.HesabyarBusiness;
 const party=api.createParty({name:'طرف چک عودتی',type:'customer'});
 const cheque=api.registerCheque({direction:'received',number:'RC-RETURN',bankName:'بانک آزمون',partyId:party.id,amount:56000,issueDate:'1405/09/24',dueDate:'1405/10/24'});
 const returned=api.transitionCheque(cheque.id,'returned',{date:'1405/10/24'});
 assert.equal(returned.status,'returned');
 const voucher=global.journalEntries.find(x=>x.sourceKey==='business:cheque:'+cheque.id+':returned');
 assert.equal(voucher.lines.find(x=>x.accountCode==='1101').debit,56000);
 assert.equal(voucher.lines.find(x=>x.accountCode==='1102').credit,56000);
});

test('quick sale applies customer group price and posts immediate settlement',()=>{
 const api=global.window.HesabyarBusiness;
 const customer=api.createParty({name:'مشتری فروش سریع',type:'customer',priceGroup:'wholesale'});
 const warehouse=api.createWarehouse({name:'انبار فروش سریع'});
 const item=api.createGood({name:'کالای فروش سریع',kind:'goods',price:100000,priceWholesale:80000,cost:30000,initialQty:5,warehouseId:warehouse.id});
 const sale=api.quickSale({partyId:customer.id,warehouseId:warehouse.id,date:'1405/09/24',lines:[{goodsId:item.id,quantity:1}]});
 assert.equal(sale.type,'sale');
 assert.equal(sale.total,80000);
 assert.equal(sale.paid,80000);
 assert.equal(sale.due,0);
 assert.equal(sale.cashCode,'1001');
});


test('custom active bank accounts can settle invoices and post balanced entries',()=>{
 const api=global.window.HesabyarBusiness;
 const party=api.createParty({name:'مشتری بانک سفارشی',type:'customer'});
 const supplier=api.createParty({name:'تأمین‌کننده بانک سفارشی',type:'supplier'});
 const warehouse=api.createWarehouse({name:'انبار بانک سفارشی'});
 const bank=api.createBankAccount({name:'بانک اختصاصی تسویه',kind:'bank',accountCode:'1015'});
 const item=api.createGood({name:'کالای بانک اختصاصی',kind:'goods',price:100000,cost:30000,initialQty:5,warehouseId:warehouse.id});
 const sale=api.postInvoice({type:'sale',partyId:party.id,warehouseId:warehouse.id,date:'2026-12-15',paid:40000,cashCode:bank.accountCode,lines:[{goodsId:item.id,quantity:1,unitPrice:100000}]});
 const initial=global.journalEntries.find(x=>x.sourceKey==='business:invoice:'+sale.id);
 assert.equal(initial.lines.find(x=>x.accountCode==='1015').debit,40000);
 const payment=api.settleInvoice(sale.id,60000,bank.accountCode,'1405/09/25');
 assert.equal(payment.cashCode,'1015');
 const settlement=global.journalEntries.find(x=>x.sourceKey==='business:settlement:'+payment.id);
 assert.equal(settlement.lines.find(x=>x.accountCode==='1015').debit,60000);
 assert.equal(settlement.lines.find(x=>x.accountCode==='1101').credit,60000);
});


test('bounced cheques can be re-received or reissued with a new balanced voucher',()=>{
 const api=global.window.HesabyarBusiness;
 const customer=api.createParty({name:'مشتری چک برگشتی',type:'customer'});
 const supplier=api.createParty({name:'تأمین‌کننده چک برگشتی',type:'supplier'});
 const received=api.registerCheque({direction:'received',number:'RC-RE-1',bankName:'بانک',partyId:customer.id,amount:70000,issueDate:'1405/09/24',dueDate:'1405/10/24'});
 api.transitionCheque(received.id,'bounced',{date:'1405/10/24'});
 const reReceived=api.transitionCheque(received.id,'received',{date:'1405/10/25'});
 assert.equal(reReceived.status,'received');
 const reReceiveVoucher=global.journalEntries.find(x=>x.sourceKey==='business:cheque:'+received.id+':re-received:2');
 assert.equal(reReceiveVoucher.lines.find(x=>x.accountCode==='1102').debit,70000);
 assert.equal(reReceiveVoucher.lines.find(x=>x.accountCode==='1101').credit,70000);

 const issued=api.registerCheque({direction:'issued',number:'IS-RE-1',bankName:'بانک',partyId:supplier.id,amount:50000,issueDate:'1405/09/24',dueDate:'1405/10/24'});
 api.transitionCheque(issued.id,'bounced',{date:'1405/10/24'});
 const reIssued=api.transitionCheque(issued.id,'issued',{date:'1405/10/25'});
 assert.equal(reIssued.status,'issued');
 const reIssueVoucher=global.journalEntries.find(x=>x.sourceKey==='business:cheque:'+issued.id+':re-issued:2');
 assert.equal(reIssueVoucher.lines.find(x=>x.accountCode==='2002').debit,50000);
 assert.equal(reIssueVoucher.lines.find(x=>x.accountCode==='2101').credit,50000);
});

test('a second bounced-cheque cycle preserves the first reversal voucher',()=>{
 const api=global.window.HesabyarBusiness;
 const party=api.createParty({name:'طرف چک چندمرحله‌ای',type:'customer'});
 const cheque=api.registerCheque({direction:'received',number:'RC-MULTI-BOUNCE',bankName:'بانک آزمون',partyId:party.id,amount:38000,issueDate:'1405/09/24',dueDate:'1405/10/24'});
 api.transitionCheque(cheque.id,'bounced',{date:'1405/10/24'});
 const firstKey='business:cheque:'+cheque.id+':bounced';
 const firstVoucher=global.journalEntries.find(x=>x.sourceKey===firstKey);
 assert.ok(firstVoucher);
 api.transitionCheque(cheque.id,'received',{date:'1405/10/25'});
 api.transitionCheque(cheque.id,'bounced',{date:'1405/10/26'});
 const secondKey='business:cheque:'+cheque.id+':bounced:2';
 const secondVoucher=global.journalEntries.find(x=>x.sourceKey===secondKey);
 assert.ok(secondVoucher);assert.ok(global.journalEntries.some(x=>x.sourceKey===firstKey));
 assert.notEqual(secondVoucher.id,firstVoucher.id);
 assert.equal(global.journalEntries.filter(x=>x.sourceKey===firstKey||x.sourceKey===secondKey).length,2);
});

test('cheque direction must match the counterparty role and treasury accounts must be assets',()=>{
 const api=global.window.HesabyarBusiness;
 const supplier=api.createParty({name:'تأمین‌کننده نقش چک',type:'supplier'});
 const customer=api.createParty({name:'مشتری نقش چک',type:'customer'});
 assert.throws(()=>api.registerCheque({direction:'received',number:'BAD-1',bankName:'بانک',partyId:supplier.id,amount:1000,issueDate:'1405/09/24',dueDate:'1405/10/24'}),/نقش طرف حساب/);
 assert.throws(()=>api.registerCheque({direction:'issued',number:'BAD-2',bankName:'بانک',partyId:customer.id,amount:1000,issueDate:'1405/09/24',dueDate:'1405/10/24'}),/نقش طرف حساب/);
 assert.throws(()=>api.createBankAccount({name:'حساب بدهی اشتباه',kind:'bank',accountCode:'2002'}),/نوع دارایی/);
});


test('invoice installment schedule distributes remainder and settles through the ledger atomically',()=>{
 const api=global.window.HesabyarBusiness;
 const customer=api.createParty({name:'مشتری اقساطی',type:'customer'});
 const warehouse=api.createWarehouse({name:'انبار اقساطی'});
 const bank=api.createBankAccount({name:'بانک اقساطی',kind:'bank',accountCode:'1016'});
 const item=api.createGood({name:'کالای اقساطی',kind:'goods',price:100001,cost:30000,initialQty:5,warehouseId:warehouse.id});
 const sale=api.postInvoice({type:'sale',partyId:customer.id,warehouseId:warehouse.id,date:'1405/09/24',lines:[{goodsId:item.id,quantity:1,unitPrice:100001}]});
 const schedule=api.scheduleInstallments(sale.id,3,'1405/10/01',30);
 assert.deepEqual(schedule.map(x=>x.amount),[33334,33334,33333]);
 assert.equal(schedule.reduce((n,x)=>n+x.amount,0),sale.due);
 const result=api.settleInstallment(schedule[0].id,bank.accountCode,'1405/10/01');
 assert.equal(result.installment.status,'paid');
 assert.equal(result.payment.amount,33334);
 const voucher=global.journalEntries.find(x=>x.sourceKey==='business:installment:'+result.payment.id);
 assert.equal(voucher.lines.find(x=>x.accountCode==='1016').debit,33334);
 assert.equal(voucher.lines.find(x=>x.accountCode==='1101').credit,33334);
 assert.throws(()=>api.settleInstallment(schedule[0].id,bank.accountCode,'1405/10/01'),/قسط پرداخت‌نشده/);
 api.settleInvoice(sale.id,33334,bank.accountCode,'1405/10/02');
 const persisted=JSON.parse(localStorage.getItem('hesabyar_business_installments_v1'));
 assert.equal(persisted.find(x=>x.id===schedule[1].id).status,'paid');
 assert.equal(persisted.find(x=>x.id===schedule[1].id).paid,33334);
});


test('bank statement reconciliation matches exact dated ledger movements once',()=>{
 const api=global.window.HesabyarBusiness;
 const customer=api.createParty({name:'مشتری مغایرت بانکی',type:'customer'});
 const warehouse=api.createWarehouse({name:'انبار مغایرت بانکی'});
 const bank=api.createBankAccount({name:'بانک مغایرت',kind:'bank',accountCode:'1017'});
 const item=api.createGood({name:'کالای مغایرت',kind:'goods',price:120000,cost:30000,initialQty:3,warehouseId:warehouse.id});
 const sale=api.postInvoice({type:'sale',partyId:customer.id,warehouseId:warehouse.id,date:'1405/09/24',paid:50000,cashCode:bank.accountCode,lines:[{goodsId:item.id,quantity:1,unitPrice:120000}]});
 const statement=api.importBankStatement(bank.accountCode,[{date:'1405/09/24',amount:50000,reference:'TRX-1'},{date:'1405/09/25',amount:-9000,reference:'FEE-1'}]);
 const result=api.reconcileBankStatement(bank.accountCode,statement[0].batchId);
 assert.equal(result.count,2);
 assert.equal(result.matched,1);
 assert.equal(result.unmatched,1);
 assert.equal(result.unmatchedRows[0].reference,'FEE-1');
 const again=api.reconcileBankStatement(bank.accountCode,statement[0].batchId);
 assert.equal(again.matched,1);
 const audit=api.bankReconciliationAuditLog(bank.accountCode,statement[0].batchId);
 assert.deepEqual(audit.map(x=>x.action),['bank-statement.imported','bank-statement.auto-matched']);
});

test('ambiguous bank statement matches require explicit human selection',()=>{
 const api=global.window.HesabyarBusiness;
 const customer=api.createParty({name:'مشتری تطبیق دستی',type:'customer'});
 const warehouse=api.createWarehouse({name:'انبار تطبیق دستی'});
 const bank=api.createBankAccount({name:'بانک تطبیق دستی',kind:'bank',accountCode:'1019'});
 const item=api.createGood({name:'کالای تطبیق دستی',kind:'goods',price:100000,cost:10000,initialQty:5,warehouseId:warehouse.id});
 api.postInvoice({type:'sale',partyId:customer.id,warehouseId:warehouse.id,date:'1405/09/24',paid:25000,cashCode:bank.accountCode,lines:[{goodsId:item.id,quantity:1,unitPrice:100000}]});
 api.postInvoice({type:'sale',partyId:customer.id,warehouseId:warehouse.id,date:'1405/09/24',paid:25000,cashCode:bank.accountCode,lines:[{goodsId:item.id,quantity:1,unitPrice:100000}]});
 const statement=api.importBankStatement(bank.accountCode,[{date:'1405/09/24',amount:25000,reference:'AMB-1'},{date:'1405/09/24',amount:25000,reference:'AMB-2'}]);
 const initial=api.reconcileBankStatement(bank.accountCode,statement[0].batchId);
 assert.equal(initial.matched,0);
 assert.equal(api.bankReconciliationCandidates(statement[0].id).length,2);
 const first=api.bankReconciliationCandidates(statement[0].id)[0];
 const afterFirst=api.matchBankStatementRow(statement[0].id,first.sourceKey);
 assert.equal(afterFirst.matched,1);
 const secondCandidates=api.bankReconciliationCandidates(statement[1].id);
 assert.equal(secondCandidates.length,1);
 api.matchBankStatementRow(statement[1].id,secondCandidates[0].sourceKey);
 assert.equal(api.bankReconciliationSummary(bank.accountCode,statement[0].batchId).matched,2);
 assert.equal(api.bankReconciliationAuditLog(bank.accountCode,statement[0].batchId).filter(x=>x.action==='bank-statement.manually-matched').length,2);
 assert.throws(()=>api.matchBankStatementRow(statement[0].id,first.sourceKey),/پیدا نشد/);
});


test('bank reconciliation never matches void journal vouchers',()=>{
 const api=global.window.HesabyarBusiness;
 const customer=api.createParty({name:'مشتری سند ابطال‌شده',type:'customer'});
 const warehouse=api.createWarehouse({name:'انبار سند ابطال‌شده'});
 const bank=api.createBankAccount({name:'بانک سند ابطال‌شده',kind:'bank',accountCode:'987654321'});
 const item=api.createGood({name:'کالای سند ابطال‌شده',kind:'goods',price:80000,cost:20000,initialQty:2,warehouseId:warehouse.id});
 const sale=api.postInvoice({type:'sale',partyId:customer.id,warehouseId:warehouse.id,date:'1405/09/24',paid:30000,cashCode:bank.accountCode,lines:[{goodsId:item.id,quantity:1,unitPrice:80000}]});
 const voucher=global.journalEntries.find(x=>x.sourceKey==='business:invoice:'+sale.id);
 assert.ok(voucher);voucher.status='void';
 const statement=api.importBankStatement(bank.accountCode,[{date:'1405/09/24',amount:30000,reference:'VOID-1'}]);
 const result=api.reconcileBankStatement(bank.accountCode,statement[0].batchId);
 assert.equal(result.matched,0);assert.equal(result.unmatched,1);
 assert.equal(api.bankReconciliationCandidates(statement[0].id).length,0);
});
test('bank reconciliation audit log supports account, action and date filters',()=>{
 const api=global.window.HesabyarBusiness;
 const bank=api.createBankAccount({name:'بانک فیلتر ممیزی',kind:'bank',accountCode:'1022'});
 api.importBankStatement(bank.accountCode,[{date:'1405/09/24',amount:41000,reference:'AUDIT-FILTER'}]);
 assert.ok(api.bankReconciliationAuditLog(bank.accountCode).some(x=>x.action==='bank-statement.imported'));
 assert.equal(api.bankReconciliationAuditLog(bank.accountCode,null,{action:'bank-statement.imported'}).length,1);
 assert.equal(api.bankReconciliationAuditLog(bank.accountCode,null,{action:'bank-statement.auto-matched'}).length,0);
 assert.throws(()=>api.bankReconciliationAuditLog(bank.accountCode,null,{from:'2026-12-20',to:'2026-12-01'}),/بازه تاریخ/);
});

test('cash flow report totals cash and active bank ledger movements by date',()=>{
 const api=global.window.HesabyarBusiness;
 const originalDateConverter=global.jalaliToIso;
 global.jalaliToIso=()=> '2399-12-31';
 try{
  const customer=api.createParty({name:'مشتری جریان نقد',type:'customer'});
  const warehouse=api.createWarehouse({name:'انبار جریان نقد'});
  const bank=api.createBankAccount({name:'بانک جریان نقد',kind:'bank',accountCode:'1018'});
  const item=api.createGood({name:'کالای جریان نقد',kind:'goods',price:100000,cost:25000,initialQty:4,warehouseId:warehouse.id});
  const invoice=api.postInvoice({type:'sale',partyId:customer.id,warehouseId:warehouse.id,date:'1405/12/29',paid:40000,cashCode:bank.accountCode,lines:[{goodsId:item.id,quantity:1,unitPrice:100000}]});
  const report=api.cashFlowSummary(invoice.date,invoice.date);
  assert.equal(report.inflow,40000);
  assert.equal(report.outflow,0);
  assert.equal(report.net,40000);
  assert.equal(report.accounts.find(x=>x.accountCode==='1018').net,40000);
 }finally{global.jalaliToIso=originalDateConverter}
});

test('bank statement import rejects an identical full batch regardless of row order',()=>{
 const api=global.window.HesabyarBusiness;
 const bank=api.createBankAccount({name:'بانک تشخیص صورت‌حساب تکراری',kind:'bank',accountCode:'1021'});
 const first=[{date:'1405/09/24',amount:12000,description:'واریز'},{date:'1405/09/25',amount:-7000,description:'کارمزد'}];
 const imported=api.importBankStatement(bank.accountCode,first);
 assert.equal(imported.length,2);
 assert.throws(()=>api.importBankStatement(bank.accountCode,[first[1],first[0]]),/صورت‌حساب قبلاً/);
 assert.equal(api.bankReconciliationSummary(bank.accountCode).count,2);
 const changed=api.importBankStatement(bank.accountCode,[{...first[0],reference:'BATCH-A-REV',description:'واریز اصلاح‌شده'},{...first[1],reference:'BATCH-B-REV'}]);
 assert.equal(changed.length,2);
});

test('bank statement import rejects duplicate referenced rows across batches',()=>{
 const api=global.window.HesabyarBusiness;
 const bank=api.createBankAccount({name:'بانک جلوگیری از ورود تکراری',kind:'bank',accountCode:'1020'});
 api.importBankStatement(bank.accountCode,[{date:'1405/09/24',amount:12000,reference:'DUP-REF-01'}]);
 assert.throws(()=>api.importBankStatement(bank.accountCode,[{date:'1405/09/24',amount:12000,reference:'DUP-REF-01'}]),/ردیف تکراری/);
 const second=api.importBankStatement(bank.accountCode,[{date:'1405/09/24',amount:12000,reference:'DUP-REF-02'}]);
 assert.equal(second.length,1);
});


test('alternate invoice and POS units convert quantities and costs to the base stock unit',()=>{
 const api=global.window.HesabyarBusiness;
 const customer=api.createParty({name:'مشتری چندواحدی',type:'customer'});
 const warehouse=api.createWarehouse({name:'انبار چندواحدی'});
 const good=api.createGood({name:'قهوه بسته‌ای',kind:'goods',code:'UNIT-BARCODE-01',unit:'گرم',units:[{name:'کیلوگرم',factor:1000},{name:'بسته',factor:250}],price:2,cost:1,taxRate:0,initialQty:5000,warehouseId:warehouse.id});
 assert.deepEqual(good.units,[{name:'گرم',factor:1},{name:'کیلوگرم',factor:1000},{name:'بسته',factor:250}]);
 const invoice=api.postInvoice({type:'sale',partyId:customer.id,warehouseId:warehouse.id,date:'1405/09/24',lines:[{goodsId:good.id,quantity:2,unit:'کیلوگرم',unitPrice:2000}]});
 assert.equal(invoice.lines[0].unit,'کیلوگرم');
 assert.equal(invoice.lines[0].baseQuantity,2000);
 assert.equal(invoice.lines[0].unitFactor,1000);
 assert.equal(api.stockBalance(good.id,warehouse.id),3000);
 assert.equal(invoice.total,4000);
 const pos=api.quickSale({partyId:customer.id,warehouseId:warehouse.id,date:'1405/09/24',lines:[{goodsId:good.id,quantity:1,unit:'بسته',unitPrice:500}]});
 assert.equal(pos.lines[0].baseQuantity,250);
 assert.equal(api.stockBalance(good.id,warehouse.id),2750);
 assert.throws(()=>api.createGood({name:'واحد تکراری',unit:'عدد',units:[{name:'عدد',factor:2}],price:10}),/معتبر/);
 assert.throws(()=>api.createGood({name:'ضریب نامعتبر',unit:'عدد',units:[{name:'کارتن',factor:0}],price:10}),/معتبر/);
});


test('quantity price tiers select the highest eligible threshold by customer group and base units',()=>{
 const api=global.window.HesabyarBusiness;
 const customer=api.createParty({name:'مشتری پلکانی',type:'customer',priceGroup:'wholesale'});
 const retail=api.createParty({name:'مشتری خرده',type:'customer',priceGroup:'retail'});
 const warehouse=api.createWarehouse({name:'انبار قیمت پلکانی'});
 const good=api.createGood({name:'کالای پلکانی',unit:'عدد',units:[{name:'بسته',factor:6}],price:1000,priceRetail:950,priceWholesale:900,priceTiers:[{group:'wholesale',minQuantity:10,price:800},{group:'wholesale',minQuantity:20,price:700},{group:'retail',minQuantity:5,price:850}],initialQty:500,warehouseId:warehouse.id});
 const low=api.quickSale({partyId:customer.id,warehouseId:warehouse.id,date:'1405/09/24',lines:[{goodsId:good.id,quantity:9}]});assert.equal(low.lines[0].unitPrice,900);
 const tier=api.quickSale({partyId:customer.id,warehouseId:warehouse.id,date:'1405/09/24',lines:[{goodsId:good.id,quantity:20}]});assert.equal(tier.lines[0].unitPrice,700);
 const packs=api.quickSale({partyId:customer.id,warehouseId:warehouse.id,date:'1405/09/24',lines:[{goodsId:good.id,quantity:2,unit:'بسته'}]});assert.equal(packs.lines[0].unitPrice,4800);assert.equal(packs.lines[0].baseQuantity,12);
 const retailSale=api.quickSale({partyId:retail.id,warehouseId:warehouse.id,date:'1405/09/24',lines:[{goodsId:good.id,quantity:5}]});assert.equal(retailSale.lines[0].unitPrice,850);
 assert.throws(()=>api.createGood({name:'پلکان تکراری',price:100,priceTiers:[{group:'retail',minQuantity:5,price:90},{group:'retail',minQuantity:5,price:80}]}),/تکراری/);
 assert.throws(()=>api.createGood({name:'پلکان نامعتبر',price:100,priceTiers:[{group:'vip',minQuantity:5,price:90}]}),/معتبر/);
});

test('invoice retries with the same request id return the original posting without duplicating stock or ledger',()=>{
 const api=global.window.HesabyarBusiness;
 const customer=api.createParty({name:'مشتری درخواست تکراری فاکتور',type:'customer'});
 const warehouse=api.createWarehouse({name:'انبار درخواست تکراری فاکتور'});
 const good=api.createGood({name:'کالای درخواست تکراری فاکتور',kind:'goods',price:500,cost:200,initialQty:10,warehouseId:warehouse.id});
 const input={requestId:'invoice-retry-test-0001',type:'sale',partyId:customer.id,warehouseId:warehouse.id,date:'1405/09/24',lines:[{goodsId:good.id,quantity:2,unitPrice:500}]};
 const first=api.postInvoice(input),stockAfterFirst=api.stockBalance(good.id,warehouse.id),ledgerCount=global.journalEntries.filter(x=>x.sourceKey==='business:invoice:'+first.id).length;
 const second=api.postInvoice({...input});
 assert.equal(second.id,first.id);assert.equal(api.stockBalance(good.id,warehouse.id),stockAfterFirst);assert.equal(stockAfterFirst,8);
 const stored=JSON.parse(global.localStorage.getItem('hesabyar_business_invoices_v1')||'[]');
 assert.equal(stored.filter(x=>x.requestId===input.requestId).length,1);
 assert.equal(global.journalEntries.filter(x=>x.sourceKey==='business:invoice:'+first.id).length,ledgerCount);assert.equal(ledgerCount,1);
});

test('production retries with the same request id do not consume materials or create output twice',()=>{
 const api=global.window.HesabyarBusiness;
 const warehouse=api.createWarehouse({name:'انبار درخواست تکراری تولید'});
 const material=api.createGood({name:'ماده اولیه درخواست تکراری',kind:'goods',cost:100,initialQty:20,warehouseId:warehouse.id});
 const output=api.createGood({name:'محصول درخواست تکراری',kind:'goods',cost:0,initialQty:0,warehouseId:warehouse.id});
 const recipe=api.createRecipe({name:'فرمول درخواست تکراری',outputGoodId:output.id,outputQuantity:1,inputs:[{goodsId:material.id,quantity:2}]});
 const input={requestId:'production-retry-test-0001',recipeId:recipe.id,batchCount:2,warehouseId:warehouse.id,date:'1405/09/24'};
 const first=api.runProduction(input),materialAfterFirst=api.stockBalance(material.id,warehouse.id),outputAfterFirst=api.stockBalance(output.id,warehouse.id);
 const second=api.runProduction({...input});
 assert.equal(second.id,first.id);assert.equal(api.stockBalance(material.id,warehouse.id),materialAfterFirst);assert.equal(materialAfterFirst,16);
 assert.equal(api.stockBalance(output.id,warehouse.id),outputAfterFirst);assert.equal(outputAfterFirst,2);
 const stored=JSON.parse(global.localStorage.getItem('hesabyar_business_productions_v1')||'[]');
 assert.equal(stored.filter(x=>x.requestId===input.requestId).length,1);
 assert.equal(global.journalEntries.filter(x=>x.sourceKey==='business:production:'+first.id).length,1);
});

test('serial tracked goods receive unique serials, issue them on sale and restore them on sales return',()=>{
 const api=global.window.HesabyarBusiness;
 const supplier=api.createParty({name:'تأمین‌کننده سریال',type:'supplier'});
 const customer=api.createParty({name:'مشتری سریال',type:'customer'});
 const warehouse=api.createWarehouse({name:'انبار سریال'});
 const good=api.createGood({name:'دستگاه سریال‌دار',kind:'goods',trackSerials:true,price:200000,cost:120000,warehouseId:warehouse.id});
 assert.equal(good.trackSerials,true);
 assert.throws(()=>api.postInvoice({type:'purchase',partyId:supplier.id,warehouseId:warehouse.id,date:'1405/09/24',lines:[{goodsId:good.id,quantity:2,unitPrice:120000}]}),/شماره سریال/);
 const purchase=api.postInvoice({type:'purchase',partyId:supplier.id,warehouseId:warehouse.id,date:'1405/09/24',lines:[{goodsId:good.id,quantity:2,unitPrice:120000,serialNumbers:['SN-001','SN-002']}]});
 assert.equal(purchase.status,'posted');assert.equal(api.serialInventory(good.id,warehouse.id).length,2);
 assert.throws(()=>api.postInvoice({type:'purchase',partyId:supplier.id,warehouseId:warehouse.id,date:'1405/09/24',lines:[{goodsId:good.id,quantity:1,unitPrice:120000,serialNumbers:['sn-001']}]}),/قبلاً/);
 assert.throws(()=>api.postInvoice({type:'sale',partyId:customer.id,warehouseId:warehouse.id,date:'1405/09/25',lines:[{goodsId:good.id,quantity:1,unitPrice:200000,serialNumbers:['UNKNOWN']}]}),/پیدا نشد/);
 const sale=api.postInvoice({type:'sale',partyId:customer.id,warehouseId:warehouse.id,date:'1405/09/25',lines:[{goodsId:good.id,quantity:1,unitPrice:200000,serialNumbers:['SN-001']}]});
 const otherSale=api.postInvoice({type:'sale',partyId:customer.id,warehouseId:warehouse.id,date:'1405/09/25',lines:[{goodsId:good.id,quantity:1,unitPrice:200000,serialNumbers:['SN-002']}]});
 assert.equal(api.serialInventory(good.id,warehouse.id).find(x=>x.serialNumber==='SN-001').status,'sold');
 assert.throws(()=>api.postInvoice({type:'sale_return',partyId:customer.id,warehouseId:warehouse.id,date:'1405/09/26',originalInvoiceId:sale.id,lines:[{goodsId:good.id,quantity:1,unitPrice:200000,originalLineIndex:0,serialNumbers:['SN-002']}]}),/متعلق به ردیف فاکتور فروش اصلی/);
 assert.equal(api.serialInventory(good.id,warehouse.id).find(x=>x.serialNumber==='SN-002').status,'sold');
 assert.throws(()=>api.postInvoice({type:'sale',partyId:customer.id,warehouseId:warehouse.id,date:'1405/09/25',lines:[{goodsId:good.id,quantity:1,unitPrice:200000,serialNumbers:['SN-001']}]}),/موجود نیست/);
 const returned=api.postInvoice({type:'sale_return',partyId:customer.id,warehouseId:warehouse.id,date:'1405/09/26',originalInvoiceId:sale.id,lines:[{goodsId:good.id,quantity:1,unitPrice:200000,originalLineIndex:0,serialNumbers:['SN-001']}]});
 assert.equal(returned.status,'posted');assert.equal(api.serialInventory(good.id,warehouse.id).find(x=>x.serialNumber==='SN-001').status,'in_stock');
 assert.deepEqual(api.serialHistory(good.id,'SN-001').map(x=>x.action),['purchase','sale','sale_return']);
});
 
test('serial tracked goods transfer only listed in-stock serials and preserve per-serial warehouse history',()=>{
 const api=global.window.HesabyarBusiness;
 const supplier=api.createParty({name:'تأمین‌کننده انتقال سریال',type:'supplier'});
 const source=api.createWarehouse({name:'انبار مبدأ سریال'});
 const target=api.createWarehouse({name:'انبار مقصد سریال'});
 const good=api.createGood({name:'تجهیز سریالی قابل انتقال',kind:'goods',trackSerials:true,price:500,cost:300,warehouseId:source.id});
 api.postInvoice({type:'purchase',partyId:supplier.id,warehouseId:source.id,date:'1405/09/24',lines:[{goodsId:good.id,quantity:2,unitPrice:300,serialNumbers:['TR-001','TR-002']}]});
 assert.throws(()=>api.transferStock({goodsId:good.id,fromWarehouseId:source.id,toWarehouseId:target.id,quantity:1,date:'1405/09/25',serialNumbers:['TR-999']}),/موجود نیست/);
 assert.equal(api.stockBalance(good.id,source.id),2);
 assert.equal(api.serialInventory(good.id,target.id).length,0);
 assert.throws(()=>api.transferStock({goodsId:good.id,fromWarehouseId:source.id,toWarehouseId:target.id,quantity:2,date:'1405/09/25',serialNumbers:['TR-001']}),/تمام واحدهای انتقالی/);
 const transfer=api.transferStock({goodsId:good.id,fromWarehouseId:source.id,toWarehouseId:target.id,quantity:2,date:'1405/09/25',serialNumbers:'TR-001, TR-002'});
 assert.deepEqual(transfer.serialNumbers,['TR-001','TR-002']);
 assert.equal(api.stockBalance(good.id,source.id),0);
 assert.equal(api.stockBalance(good.id,target.id),2);
 assert.equal(api.serialInventory(good.id,source.id).length,0);
 assert.equal(api.serialInventory(good.id,target.id).length,2);
 assert.deepEqual(api.serialHistory(good.id,'TR-001').map(x=>x.action),['purchase','warehouse_transfer']);
 const audit=JSON.parse(localStorage.getItem('hesabyar_business_audit_events_v1'));
 assert.equal(audit.at(-1).action,'inventory.serial-transferred');
});
 
test('cost centers and projects validate and persist analytical dimensions on invoices and production',()=>{
 const api=global.window.HesabyarBusiness;
 const center=api.createCostCenter({name:'مرکز هزینه عملیات',code:'CC-01'});
 const project=api.createProject({name:'پروژه توسعه شعبه',code:'PR-01',costCenterId:center.id,budget:2500000,startDate:'1405/09/01',endDate:'1405/12/29'});
 assert.equal(JSON.parse(localStorage.getItem('hesabyar_business_cost_centers_v1'))[0].id,center.id);
 assert.equal(JSON.parse(localStorage.getItem('hesabyar_business_projects_v1'))[0].id,project.id);
 const customer=api.createParty({name:'مشتری پروژه‌ای',type:'customer'});
 const warehouse=api.createWarehouse({name:'انبار پروژه‌ای'});
 const good=api.createGood({name:'کالای پروژه‌ای',kind:'goods',price:1000,cost:300,initialQty:10,warehouseId:warehouse.id});
 const invoice=api.postInvoice({type:'sale',partyId:customer.id,warehouseId:warehouse.id,date:'1405/09/24',costCenterId:center.id,projectId:project.id,lines:[{goodsId:good.id,quantity:1,unitPrice:1000}]});
 assert.equal(invoice.costCenterId,center.id);assert.equal(invoice.projectId,project.id);const invoiceVoucher=global.journalEntries.find(x=>x.sourceKey==='business:invoice:'+invoice.id);assert.equal(invoiceVoucher.costCenterId,center.id);assert.equal(invoiceVoucher.projectId,project.id);assert.ok(invoiceVoucher.lines.every(x=>x.costCenterId===center.id&&x.projectId===project.id));const report=api.dimensionSummary('2026-01-01','2027-12-31');assert.equal(report.costCenters.find(x=>x.id===center.id).sales,1000);assert.equal(report.projects.find(x=>x.id===project.id).sales,1000);assert.ok(report.costCenters.find(x=>x.id===center.id).ledger.debit>0);assert.equal(report.costCenters.find(x=>x.id===center.id).ledger.debit,report.costCenters.find(x=>x.id===center.id).ledger.credit);assert.ok(report.costCenters.find(x=>x.id===center.id).ledger.accounts.some(x=>x.accountCode==='4001'));
 const settlement=api.settleInvoice(invoice.id,1000,'1001','1405/09/25');const settlementVoucher=global.journalEntries.find(x=>x.sourceKey==='business:settlement:'+settlement.id);assert.equal(settlementVoucher.costCenterId,center.id);assert.equal(settlementVoucher.projectId,project.id);
 const output=api.createGood({name:'محصول تولیدی پروژه',kind:'goods',price:2000,cost:0,initialQty:0,warehouseId:warehouse.id});
 const recipe=api.createRecipe({name:'فرمول پروژه',outputGoodId:output.id,outputQuantity:1,inputs:[{goodsId:good.id,quantity:1}]});
 const production=api.runProduction({recipeId:recipe.id,batchCount:1,warehouseId:warehouse.id,date:'1405/09/25',costCenterId:center.id,projectId:project.id});
 assert.equal(production.costCenterId,center.id);const productionVoucher=global.journalEntries.find(x=>x.sourceKey==='business:production:'+production.id);assert.equal(productionVoucher.costCenterId,center.id);assert.equal(productionVoucher.projectId,project.id);
 const employee=api.createEmployee({name:'کارمند پروژه',baseSalary:500000});const payroll=api.postPayroll({employeeId:employee.id,period:'2026-12',date:'1405/09/25',costCenterId:center.id,projectId:project.id});assert.equal(payroll.projectId,project.id);const payrollVoucher=global.journalEntries.find(x=>x.sourceKey==='business:payroll:'+payroll.id);assert.equal(payrollVoucher.costCenterId,center.id);assert.equal(payrollVoucher.projectId,project.id);
 assert.throws(()=>api.postInvoice({type:'sale',partyId:customer.id,warehouseId:warehouse.id,date:'1405/09/24',costCenterId:'missing',lines:[{goodsId:good.id,quantity:1,unitPrice:1000}]}),/مرکز هزینه/);
 const originalConverter=global.jalaliToIso;global.jalaliToIso=value=>value==='1405/12/29'?'2026-12-29':value==='1405/01/01'?'2026-01-01':null;try{assert.throws(()=>api.createProject({name:'پروژه بازه اشتباه',startDate:'1405/12/29',endDate:'1405/01/01'}),/بازه زمانی/);assert.throws(()=>api.createProject({name:'تاریخ نامعتبر',startDate:'تاریخ غلط'}),/بازه زمانی/)}finally{global.jalaliToIso=originalConverter}
});

test('manual journal vouchers retain validated analytical dimensions on every line and inherit project centers',()=>{
 const api=global.window.HesabyarBusiness;
 const center=api.createCostCenter({name:'مرکز سند دستی',code:'MCC-01'});
 const project=api.createProject({name:'پروژه سند دستی',code:'MPR-01',costCenterId:center.id});
 const inherited=api.normalizeDimensions({projectId:project.id});
 assert.deepEqual(inherited,{costCenterId:center.id,projectId:project.id});
 assert.deepEqual(api.normalizeDimensions({costCenterId:center.id,projectId:project.id}),{costCenterId:center.id,projectId:project.id});
 assert.throws(()=>api.normalizeDimensions({projectId:project.id,costCenterId:'missing'}),/مرکز هزینه/);
});

test('restaurant workflow persists tables and KOT lifecycle and settles once through the sales ledger',()=>{
 const api=global.window.HesabyarBusiness;
 const customer=api.createParty({name:'مشتری رستوران',type:'customer'});
 const warehouse=api.createWarehouse({name:'انبار رستوران'});
 const good=api.createGood({name:'غذای سفارش رستوران',kind:'goods',price:1200,cost:400,initialQty:8,warehouseId:warehouse.id});
 const drink=api.createGood({name:'نوشیدنی سفارش رستوران',kind:'goods',price:500,cost:100,taxRate:9,initialQty:8,warehouseId:warehouse.id});
 const table=api.createDiningTable({name:'میز ۱',area:'سالن',seats:4});
 const order=api.openRestaurantOrder({tableId:table.id,serviceType:'dine_in',warehouseId:warehouse.id,partyId:customer.id,lines:[{goodsId:good.id,quantity:2,unitPrice:1200},{goodsId:drink.id,quantity:1,unitPrice:500}]});
 assert.equal(api.restaurantSnapshot().tables.find(x=>x.id===table.id).status,'occupied');
 const tickets=api.sendRestaurantOrderToKitchen(order.id);
 assert.equal(tickets.length,2);assert.ok(tickets.every(ticket=>ticket.status==='queued'));
 assert.throws(()=>api.settleRestaurantOrder(order.id,{date:'1405/09/25'}),/آماده/);
 for(const ticket of tickets){api.updateKitchenTicket(ticket.id,'preparing');api.updateKitchenTicket(ticket.id,'ready')}
 const settled=api.settleRestaurantOrder(order.id,{date:'1405/09/25',paid:2945,cashCode:'1001'});
 assert.equal(settled.invoice.type,'sale');
 assert.equal(settled.invoice.total,2945);
 assert.equal(api.restaurantSnapshot().orders.find(x=>x.id===order.id).status,'settled');
 assert.equal(api.restaurantSnapshot().tables.find(x=>x.id===table.id).status,'available');
 assert.equal(api.stockBalance(good.id,warehouse.id),6);
 assert.equal(api.stockBalance(drink.id,warehouse.id),7);
 assert.throws(()=>api.settleRestaurantOrder(order.id,{date:'1405/09/25',paid:2945}),/قبلاً/);
});


test('restaurant settlement recovers an existing invoice by stable order number without reposting stock',()=>{
 const api=global.window.HesabyarBusiness;
 const customer=api.createParty({name:'مشتری بازیابی رستوران',type:'customer'});
 const warehouse=api.createWarehouse({name:'انبار بازیابی رستوران'});
 const good=api.createGood({name:'غذای بازیابی رستوران',kind:'goods',price:1000,cost:300,initialQty:5,warehouseId:warehouse.id});
 const table=api.createDiningTable({name:'میز بازیابی',area:'سالن',seats:2});
 const order=api.openRestaurantOrder({tableId:table.id,serviceType:'dine_in',warehouseId:warehouse.id,partyId:customer.id,lines:[{goodsId:good.id,quantity:1,unitPrice:1000}]});
 const ticket=api.sendRestaurantOrderToKitchen(order.id)[0];api.updateKitchenTicket(ticket.id,'preparing');api.updateKitchenTicket(ticket.id,'ready');
 const expectedNumber='REST-'+order.number;
 const alreadyPosted=api.postInvoice({type:'sale',number:expectedNumber,partyId:customer.id,warehouseId:warehouse.id,date:'1405/09/25',paid:0,lines:[{goodsId:good.id,quantity:1,unitPrice:1000}]});
 const stockAfterFirstPost=api.stockBalance(good.id,warehouse.id);
 const recovered=api.settleRestaurantOrder(order.id,{date:'1405/09/25',paid:0});
 assert.equal(recovered.recovered,true);assert.equal(recovered.invoice.id,alreadyPosted.id);assert.equal(recovered.invoice.number,expectedNumber);
 assert.equal(api.stockBalance(good.id,warehouse.id),stockAfterFirstPost);
 assert.equal(api.restaurantSnapshot().orders.find(x=>x.id===order.id).status,'settled');
});


test('restaurant order validates service type, warehouse and customer before accepting orders',()=>{
 const api=global.window.HesabyarBusiness;
 const customer=api.createParty({name:'مشتری اعتبارسنجی رستوران',type:'customer'});
 const supplier=api.createParty({name:'تأمین‌کننده اعتبارسنجی رستوران',type:'supplier'});
 const warehouse=api.createWarehouse({name:'انبار اعتبارسنجی رستوران'});
 const good=api.createGood({name:'قلم اعتبارسنجی رستوران',kind:'goods',price:100,cost:40,initialQty:5,warehouseId:warehouse.id});
 const line=[{goodsId:good.id,quantity:1,unitPrice:100}];
 assert.throws(()=>api.openRestaurantOrder({serviceType:'unknown',warehouseId:warehouse.id,partyId:customer.id,lines:line}),/نوع سرویس/);
 assert.throws(()=>api.openRestaurantOrder({serviceType:'takeaway',warehouseId:'missing-warehouse',partyId:customer.id,lines:line}),/انبار انتخاب‌شده/);
 assert.throws(()=>api.openRestaurantOrder({serviceType:'delivery',warehouseId:warehouse.id,partyId:supplier.id,lines:line}),/طرف حساب سفارش/);
 const order=api.openRestaurantOrder({serviceType:'takeaway',warehouseId:warehouse.id,partyId:customer.id,lines:line});
 assert.equal(order.serviceType,'takeaway');
 assert.equal(order.partyId,customer.id);
});

test('bank statement CSV parser supports quoted commas, escaped quotes, BOM, headers and CRLF',()=>{
 const rows=global.window.HesabyarBusiness.parseBankStatementCsv('\uFEFFDate,Amount,Reference,Description\r\n1405/09/24,12500,TRX-1,"واریز، بابت سفارش, شعبه مرکزی"\r\n1405/09/25,-9000,TRX-2,"گزارش ""ویژه"" بانک"');
 assert.deepEqual(rows,[
  {date:'1405/09/24',amount:'12500',reference:'TRX-1',description:'واریز، بابت سفارش, شعبه مرکزی'},
  {date:'1405/09/25',amount:'-9000',reference:'TRX-2',description:'گزارش "ویژه" بانک'}
 ]);
});
test('bank statement CSV parser preserves line breaks inside quoted descriptions',()=>{
 const rows=global.window.HesabyarBusiness.parseBankStatementCsv('1405/09/24,12000,TRX-MULTI,"سطر اول\nسطر دوم"');
 assert.equal(rows[0].description,'سطر اول\nسطر دوم');
});
test('bank statement CSV parser rejects malformed quotes and missing required columns',()=>{
 assert.throws(()=>global.window.HesabyarBusiness.parseBankStatementCsv('1405/09/24,100,REF,"شرح ناقص'),/بسته نشده/);
 assert.throws(()=>global.window.HesabyarBusiness.parseBankStatementCsv('1405/09/24'),/تاریخ و مبلغ/);
 assert.throws(()=>global.window.HesabyarBusiness.parseBankStatementCsv('تاریخ,مبلغ'),/ردیفی ندارد/);
});


test('bank reconciliation leaves ambiguous exact matches for manual review and prevents voucher reuse',()=>{
 const api=global.window.HesabyarBusiness;
 const bank=api.createBankAccount({name:'بانک تطبیق دستی',kind:'bank',accountCode:'991701'});
 const date='2026-12-15',amount=45000;
 const first={voucherId:'BANK-MATCH-1',date,description:'واریز اول',status:'posted',sourceKey:'test:bank-match:1',lines:[{accountCode:bank.accountCode,debit:amount},{accountCode:'4001',credit:amount}]};
 const second={voucherId:'BANK-MATCH-2',date,description:'واریز دوم',status:'posted',sourceKey:'test:bank-match:2',lines:[{accountCode:bank.accountCode,debit:amount},{accountCode:'4001',credit:amount}]};
 global.journalEntries.push(first,second);
 const rows=api.importBankStatement(bank.accountCode,[
  {date:'1405/09/24',amount,reference:'BANK-ROW-1',description:'واریز اول'},
  {date:'1405/09/24',amount,reference:'BANK-ROW-2',description:'واریز دوم'}
 ]);
 const automatic=api.reconcileBankStatement(bank.accountCode,rows[0].batchId);
 assert.equal(automatic.matched,0);
 assert.equal(automatic.unmatched,2);
 assert.equal(api.bankReconciliationCandidates(rows[0].id).length,2,JSON.stringify({journal:global.journalEntries.map(v=>({sourceKey:v.sourceKey,date:v.date,status:v.status,bank:v.lines?.reduce((n,x)=>n+(String(x.accountCode)===bank.accountCode?Number(x.debit||0)-Number(x.credit||0):0),0)})),row:rows[0]}));
 api.matchBankStatementRow(rows[0].id,first.sourceKey);
 assert.deepEqual(api.bankReconciliationCandidates(rows[1].id).map(x=>x.sourceKey),[second.sourceKey]);
 api.matchBankStatementRow(rows[1].id,second.sourceKey);
 const complete=api.bankReconciliationSummary(bank.accountCode,rows[0].batchId);
 assert.equal(complete.matched,2);
 assert.equal(complete.unmatched,0);
 const audit=api.bankReconciliationAuditLog(bank.accountCode,rows[0].batchId);
 assert.equal(new Set(audit.filter(x=>x.action==='bank-statement.manually-matched').map(x=>x.details.sourceKey)).size,2);
 assert.throws(()=>api.importBankStatement(bank.accountCode,[
  {date:'1405/09/24',amount,reference:'BANK-ROW-1',description:'واریز اول'},
  {date:'1405/09/24',amount,reference:'BANK-ROW-2',description:'واریز دوم'}
 ]),/ردیف تکراری/);
 assert.equal(audit.filter(x=>x.action==='bank-statement.auto-matched').length,0);
 assert.equal(audit.filter(x=>x.action==='bank-statement.manually-matched').length,2);
});

test('bank reconciliation excludes void vouchers and does not auto-match multiple candidate vouchers',()=>{
 const api=global.window.HesabyarBusiness;
 const bank=api.createBankAccount({name:'بانک تطبیق مبهم',kind:'bank',accountCode:'991802'});
 const date='2026-12-15',amount=82000;
 const voidVoucher={voucherId:'BANK-VOID',date,description:'سند باطل',status:'void',sourceKey:'test:bank-void',lines:[{accountCode:bank.accountCode,debit:amount},{accountCode:'4001',credit:amount}]};
 global.journalEntries.push(voidVoucher);
 const validA={voucherId:'BANK-VALID-A',date,description:'سند معتبر الف',status:'posted',sourceKey:'test:bank-valid-a',lines:[{accountCode:bank.accountCode,debit:amount},{accountCode:'4001',credit:amount}]};
 const validB={voucherId:'BANK-VALID-B',date,description:'سند معتبر ب',status:'posted',sourceKey:'test:bank-valid-b',lines:[{accountCode:bank.accountCode,debit:amount},{accountCode:'4001',credit:amount}]};
 global.journalEntries.push(validA,validB);
 const rows=api.importBankStatement(bank.accountCode,[{date:'1405/09/24',amount,reference:'BANK-AMB-01'}]);
 const summary=api.reconcileBankStatement(bank.accountCode,rows[0].batchId);
 assert.equal(summary.matched,0);
 assert.equal(summary.unmatched,1);
 const candidates=api.bankReconciliationCandidates(rows[0].id);
 assert.deepEqual(candidates.map(x=>x.sourceKey).sort(),[validA.sourceKey,validB.sourceKey].sort());
 assert.ok(candidates.every(x=>x.sourceKey!==voidVoucher.sourceKey));
 assert.throws(()=>api.matchBankStatementRow(rows[0].id,voidVoucher.sourceKey),/تطبیق ندارد/);
});


test('invoice request ids reject changed payloads without changing the original posting',()=>{
 const api=global.window.HesabyarBusiness;const customer=api.createParty({name:'مشتری payload فاکتور',type:'customer'});const warehouse=api.createWarehouse({name:'انبار payload فاکتور'});const good=api.createGood({name:'کالای payload فاکتور',kind:'goods',price:100,cost:40,initialQty:10,warehouseId:warehouse.id});
 const input={requestId:'invoice-payload-check-001',type:'sale',partyId:customer.id,warehouseId:warehouse.id,date:'1405/09/24',lines:[{goodsId:good.id,quantity:2,unitPrice:100}]};const first=api.postInvoice(input);
 assert.throws(()=>api.postInvoice({...input,lines:[{goodsId:good.id,quantity:1,unitPrice:100}]}),/شناسه درخواست ثبت فاکتور قبلاً با اطلاعات متفاوت/);
 assert.equal(api.stockBalance(good.id,warehouse.id),8);assert.equal(JSON.parse(storage.get('hesabyar_business_invoices_v1')).filter(x=>x.requestId===input.requestId).length,1);assert.equal(first.total,200);
});

test('production request ids reject changed payloads without changing stock twice',()=>{
 const api=global.window.HesabyarBusiness;const warehouse=api.createWarehouse({name:'انبار payload تولید'});const material=api.createGood({name:'ماده payload تولید',kind:'goods',cost:10,initialQty:20,warehouseId:warehouse.id});const output=api.createGood({name:'محصول payload تولید',kind:'goods',cost:0,initialQty:0,warehouseId:warehouse.id});const recipe=api.createRecipe({name:'فرمول payload تولید',outputGoodId:output.id,outputQuantity:1,inputs:[{goodsId:material.id,quantity:2}]});
 const input={requestId:'production-payload-check-001',recipeId:recipe.id,batchCount:2,warehouseId:warehouse.id,date:'1405/09/24'};const first=api.runProduction(input);
 assert.throws(()=>api.runProduction({...input,batchCount:3}),/شناسه درخواست تولید قبلاً با اطلاعات متفاوت/);
 assert.equal(api.stockBalance(material.id,warehouse.id),16);assert.equal(api.stockBalance(output.id,warehouse.id),2);assert.equal(JSON.parse(storage.get('hesabyar_business_productions_v1')).filter(x=>x.requestId===input.requestId).length,1);assert.equal(first.quantity,2);
});


test('purchase return removes inventory at carrying cost and posts purchase price variance',()=>{
 const api=global.window.HesabyarBusiness;const supplier=api.createParty({name:'تأمین‌کننده برگشت بهای تمام‌شده',type:'supplier'});const warehouse=api.createWarehouse({name:'انبار برگشت بهای تمام‌شده'});const good=api.createGood({name:'کالای برگشتی با اختلاف قیمت',kind:'goods',unit:'عدد',price:150,cost:100,taxRate:10,initialQty:0,warehouseId:warehouse.id});
 const purchase=api.postInvoice({type:'purchase',partyId:supplier.id,warehouseId:warehouse.id,date:'1405/09/24',lines:[{goodsId:good.id,quantity:5,unitPrice:100}]});assert.equal(api.stockBalance(good.id,warehouse.id),5);
 const returned=api.postInvoice({type:'purchase_return',partyId:supplier.id,warehouseId:warehouse.id,date:'1405/09/25',lines:[{goodsId:good.id,quantity:2,unitPrice:120}]});
 assert.equal(api.stockBalance(good.id,warehouse.id),3);const voucher=global.journalEntries.find(x=>x.sourceKey==='business:invoice:'+returned.id);assert.ok(voucher);
 assert.equal(voucher.lines.find(x=>x.accountCode==='1301').credit,200);assert.equal(voucher.lines.find(x=>x.accountCode==='5002').credit,40);assert.equal(voucher.lines.find(x=>x.accountCode==='1401').credit,24);
 assert.equal(voucher.lines.reduce((sum,x)=>sum+x.debit,0),264);assert.equal(voucher.lines.reduce((sum,x)=>sum+x.credit,0),264);assert.equal(purchase.status,'posted');
});

test('partial sales returns allocate indivisible discounts cumulatively without exceeding original net',()=>{
 const api=global.window.HesabyarBusiness;
 const customer=api.createParty({name:'مشتری تخصیص تجمعی تخفیف',type:'customer'});
 const warehouse=api.createWarehouse({name:'انبار تخصیص تجمعی تخفیف'});
 const item=api.createGood({name:'کالای تخفیف‌دار برگشتی',kind:'goods',unit:'عدد',price:300,cost:100,taxRate:0,initialQty:3,warehouseId:warehouse.id});
 const sale=api.postInvoice({type:'sale',date:'1405/09/24',partyId:customer.id,warehouseId:warehouse.id,lines:[{goodsId:item.id,quantity:3,unitPrice:300,discount:1}]});
 const discounts=[0,1,0],returns=[];
 for(let index=0;index<discounts.length;index++)returns.push(api.postInvoice({type:'sale_return',date:`1405/09/${25+index}`,partyId:customer.id,warehouseId:warehouse.id,originalInvoiceId:sale.id,lines:[{goodsId:item.id,quantity:1,unitPrice:300,discount:discounts[index],originalLineIndex:0}]}));
 assert.deepEqual(returns.map(x=>x.lines[0].discount),discounts);
 assert.equal(returns.reduce((sum,x)=>sum+x.net,0),sale.net);
 assert.equal(returns.reduce((sum,x)=>sum+x.tax,0),sale.tax);
 assert.equal(api.stockBalance(item.id,warehouse.id),3);
 for(const invoice of returns){const voucher=global.journalEntries.find(x=>x.sourceKey==='business:invoice:'+invoice.id);assert.ok(voucher);assert.equal(voucher.lines.reduce((sum,x)=>sum+x.debit,0),voucher.lines.reduce((sum,x)=>sum+x.credit,0))}
});

test('invoice reversal creates an immutable reversal record, balanced contra voucher and inverse stock movements',()=>{
 const api=global.window.HesabyarBusiness;
 const supplier=api.createParty({name:'تأمین‌کننده ابطال فاکتور',type:'supplier'});
 const warehouse=api.createWarehouse({name:'انبار ابطال فاکتور'});
 const item=api.createGood({name:'کالای قابل ابطال',kind:'goods',unit:'عدد',price:200,cost:100,taxRate:10,initialQty:0,warehouseId:warehouse.id});
 const purchase=api.postInvoice({type:'purchase',date:'1405/09/24',partyId:supplier.id,warehouseId:warehouse.id,lines:[{goodsId:item.id,quantity:2,unitPrice:200}]});
 assert.equal(api.stockBalance(item.id,warehouse.id),2);
 const originalVoucher=global.journalEntries.find(x=>x.sourceKey==='business:invoice:'+purchase.id);
 const reversal=api.reverseInvoice(purchase.id,{date:'1405/09/25',requestId:'reverse-purchase-request-01'});
 const replay=api.reverseInvoice(purchase.id,{date:'1405/09/25',requestId:'reverse-purchase-request-01'});
 assert.equal(replay.id,reversal.id);
 assert.equal(JSON.parse(global.localStorage.getItem('hesabyar_business_reversals_v1'))[0].requestPayload.invoiceId,purchase.id);
 assert.equal(api.stockBalance(item.id,warehouse.id),0);
 const stored=JSON.parse(global.localStorage.getItem('hesabyar_business_invoices_v1')).find(x=>x.id===purchase.id);
 assert.equal(stored.status,'posted');assert.equal(stored.reversalId,undefined);
 assert.equal(JSON.parse(global.localStorage.getItem('hesabyar_business_reversals_v1')).length,1);
 const reversalVoucher=global.journalEntries.find(x=>x.sourceKey==='business:invoice-reversal:'+reversal.id);
 assert.ok(reversalVoucher);
 assert.equal(reversalVoucher.lines.reduce((sum,x)=>sum+x.debit,0),originalVoucher.lines.reduce((sum,x)=>sum+x.credit,0));
 assert.equal(reversalVoucher.lines.reduce((sum,x)=>sum+x.credit,0),originalVoucher.lines.reduce((sum,x)=>sum+x.debit,0));
 assert.deepEqual(reversalVoucher.lines.map(x=>[x.accountCode,x.debit,x.credit]),originalVoucher.lines.map(x=>[x.accountCode,x.credit,x.debit]));
 assert.throws(()=>api.reverseInvoice(purchase.id,{date:'1405/09/26'}),/قبلاً سند معکوس ثبت شده است/);
 assert.equal(global.journalEntries.filter(x=>x.sourceKey.startsWith('business:invoice-reversal:')).length,1);
});

test('reversed invoices cannot be settled, returned, scheduled or linked to new cheques',()=>{
 const api=global.window.HesabyarBusiness;
 const customer=api.createParty({name:'مشتری قفل فاکتور معکوس',type:'customer'});
 const warehouse=api.createWarehouse({name:'انبار قفل فاکتور معکوس'});
 const item=api.createGood({name:'کالای قفل فاکتور معکوس',kind:'goods',unit:'عدد',price:100,cost:40,taxRate:0,initialQty:3,warehouseId:warehouse.id});
 const sale=api.postInvoice({type:'sale',date:'1405/09/24',partyId:customer.id,warehouseId:warehouse.id,lines:[{goodsId:item.id,quantity:1,unitPrice:100}]});
 api.reverseInvoice(sale.id,{date:'1405/09/25',requestId:'reverse-sale-lock-001'});
 const stockBefore=api.stockBalance(item.id,warehouse.id),journalBefore=global.journalEntries.length;
 const paymentsBefore=JSON.parse(storage.get('hesabyar_business_payments_v1')||'[]').length;
 const installmentsBefore=JSON.parse(storage.get('hesabyar_business_installments_v1')||'[]').length;
 const chequesBefore=JSON.parse(storage.get('hesabyar_business_cheques_v1')||'[]').length;
 const reversalsBefore=JSON.parse(storage.get('hesabyar_business_reversals_v1')||'[]').length;
 assert.throws(()=>api.settleInvoice(sale.id,1,'1001','1405/09/26'),/فاکتور ابطال‌شده/);
 assert.throws(()=>api.scheduleInstallments(sale.id,2,'1405/09/26'),/فاکتور ابطال‌شده/);
 assert.throws(()=>api.postInvoice({type:'sale_return',date:'1405/09/26',partyId:customer.id,warehouseId:warehouse.id,originalInvoiceId:sale.id,lines:[{goodsId:item.id,quantity:1,unitPrice:100,originalLineIndex:0}]}),/فاکتور ابطال‌شده/);
 assert.throws(()=>api.registerCheque({direction:'received',number:'REV-LOCK-001',bankName:'بانک آزمون',partyId:customer.id,amount:1,issueDate:'1405/09/26',dueDate:'1405/09/27',invoiceId:sale.id}),/فاکتور ابطال‌شده/);
 assert.equal(api.stockBalance(item.id,warehouse.id),stockBefore);
 assert.equal(global.journalEntries.length,journalBefore);
 assert.equal(JSON.parse(storage.get('hesabyar_business_payments_v1')||'[]').length,paymentsBefore);
 assert.equal(JSON.parse(storage.get('hesabyar_business_installments_v1')||'[]').length,installmentsBefore);
 assert.equal(JSON.parse(storage.get('hesabyar_business_cheques_v1')||'[]').length,chequesBefore);
 assert.equal(JSON.parse(storage.get('hesabyar_business_reversals_v1')||'[]').length,reversalsBefore);
 const core=global.window.HesabyarBusinessCore;
 assert.equal(core.partyBalances().find(x=>x.party.id===customer.id).receivable,0);
 assert.equal(core.invoiceSummary([sale]).count,0);
 assert.equal(core.invoiceSummary([sale]).netSales,0);
 assert.equal(core.vatSummary([sale]).count,0);
 assert.equal(core.receivableAging([sale],'2026-12-16').total,0);
});

test('invoice reversal refuses paid and stock-inconsistent documents without mutating source records',()=>{
 const api=global.window.HesabyarBusiness;
 const customer=api.createParty({name:'مشتری محافظت ابطال',type:'customer'});
 const supplier=api.createParty({name:'تأمین‌کننده محافظت ابطال',type:'supplier'});
 const warehouse=api.createWarehouse({name:'انبار محافظت ابطال'});
 const item=api.createGood({name:'کالای محافظت ابطال',kind:'goods',unit:'عدد',price:100,cost:50,taxRate:0,initialQty:1,warehouseId:warehouse.id});
 const paidSale=api.postInvoice({type:'sale',date:'1405/09/24',partyId:customer.id,warehouseId:warehouse.id,paid:50,cashCode:'1001',lines:[{goodsId:item.id,quantity:1,unitPrice:100}]});
 assert.throws(()=>api.reverseInvoice(paidSale.id,{date:'1405/09/25'}),/تسویه یا پرداخت/);
 assert.equal(JSON.parse(global.localStorage.getItem('hesabyar_business_invoices_v1')).find(x=>x.id===paidSale.id).status,'posted');
 const purchase=api.postInvoice({type:'purchase',date:'1405/09/24',partyId:supplier.id,warehouseId:warehouse.id,lines:[{goodsId:item.id,quantity:2,unitPrice:100}]});
 api.postInvoice({type:'sale',date:'1405/09/25',partyId:customer.id,warehouseId:warehouse.id,lines:[{goodsId:item.id,quantity:1,unitPrice:100}]});
 assert.equal(api.stockBalance(item.id,warehouse.id),1);
 const before=global.journalEntries.length;
 const reversalsBefore=JSON.parse(global.localStorage.getItem('hesabyar_business_reversals_v1')||'[]').length;
 assert.throws(()=>api.reverseInvoice(purchase.id,{date:'1405/09/26'}),/موجودی کالا.*کافی نیست/);
 assert.equal(JSON.parse(global.localStorage.getItem('hesabyar_business_invoices_v1')).find(x=>x.id===purchase.id).status,'posted');
 assert.equal(JSON.parse(global.localStorage.getItem('hesabyar_business_reversals_v1')||'[]').length,reversalsBefore);
 assert.equal(global.journalEntries.length,before);
});

test('invoice reversal guards reject installment, linked return, serial goods and missing original voucher',()=>{
 const api=global.window.HesabyarBusiness;
 const customer=api.createParty({name:'مشتری گاردهای تکمیلی ابطال',type:'customer'});
 const supplier=api.createParty({name:'تأمین‌کننده گاردهای تکمیلی ابطال',type:'supplier'});
 const warehouse=api.createWarehouse({name:'انبار گاردهای تکمیلی ابطال'});
 const item=api.createGood({name:'کالای گاردهای تکمیلی ابطال',kind:'goods',unit:'عدد',price:100,cost:40,taxRate:0,initialQty:20,warehouseId:warehouse.id});
 const installmentSale=api.postInvoice({type:'sale',date:'1405/09/24',partyId:customer.id,warehouseId:warehouse.id,lines:[{goodsId:item.id,quantity:1,unitPrice:100}]});
 api.scheduleInstallments(installmentSale.id,2,'1405/10/01',30);
 assert.throws(()=>api.reverseInvoice(installmentSale.id,{date:'1405/09/25'}),/برنامه اقساط/);
 const returnSale=api.postInvoice({type:'sale',date:'1405/09/24',partyId:customer.id,warehouseId:warehouse.id,lines:[{goodsId:item.id,quantity:2,unitPrice:100}]});
 api.postInvoice({type:'sale_return',date:'1405/09/25',partyId:customer.id,warehouseId:warehouse.id,originalInvoiceId:returnSale.id,lines:[{goodsId:item.id,quantity:1,unitPrice:100,originalLineIndex:0}]});
 assert.throws(()=>api.reverseInvoice(returnSale.id,{date:'1405/09/26'}),/برگشت ثبت شده/);
 const serialGood=api.createGood({name:'کالای سریالی گارد ابطال',kind:'goods',unit:'عدد',price:200,cost:100,taxRate:0,initialQty:0,warehouseId:warehouse.id,trackSerials:true});
 api.postInvoice({type:'purchase',date:'1405/09/24',partyId:supplier.id,warehouseId:warehouse.id,lines:[{goodsId:serialGood.id,quantity:1,unitPrice:100,serialNumbers:['REV-SERIAL-001']}]});
 const serialSale=api.postInvoice({type:'sale',date:'1405/09/25',partyId:customer.id,warehouseId:warehouse.id,lines:[{goodsId:serialGood.id,quantity:1,unitPrice:200,serialNumbers:['REV-SERIAL-001']}]});
 assert.throws(()=>api.reverseInvoice(serialSale.id,{date:'1405/09/26'}),/کالای سریالی/);
 const noVoucher=api.postInvoice({type:'sale',date:'1405/09/24',partyId:customer.id,warehouseId:warehouse.id,lines:[{goodsId:item.id,quantity:1,unitPrice:100}]});
 const key='business:invoice:'+noVoucher.id;
 global.journalEntries=global.journalEntries.filter(x=>x.sourceKey!==key);
 storage.set('hesabyar_journal_entries_v1',JSON.stringify(global.journalEntries));
 assert.throws(()=>api.reverseInvoice(noVoucher.id,{date:'1405/09/25'}),/سند حسابداری اصلی پیدا نشد/);
 assert.equal(JSON.parse(storage.get('hesabyar_business_reversals_v1')||'[]').some(x=>x.originalInvoiceId===noVoucher.id),false);
});

test('invoice reversal rolls back in-memory and persisted state when reversal storage fails',()=>{
 const api=global.window.HesabyarBusiness;
 const supplier=api.createParty({name:'تأمین‌کننده شکست ذخیره ابطال',type:'supplier'});
 const warehouse=api.createWarehouse({name:'انبار شکست ذخیره ابطال'});
 const item=api.createGood({name:'کالای شکست ذخیره ابطال',kind:'goods',unit:'عدد',price:100,cost:50,taxRate:0,initialQty:0,warehouseId:warehouse.id});
 const purchase=api.postInvoice({type:'purchase',date:'1405/09/24',partyId:supplier.id,warehouseId:warehouse.id,lines:[{goodsId:item.id,quantity:2,unitPrice:100}]});
 const stockBefore=api.stockBalance(item.id,warehouse.id);
 const journalBefore=global.journalEntries.length;
 const reversalsBefore=JSON.parse(storage.get('hesabyar_business_reversals_v1')||'[]').length;
 const originalSetItem=global.localStorage.setItem;
 global.localStorage.setItem=function(key,value){if(key==='hesabyar_business_reversals_v1')throw Error('simulated reversal persistence failure');return originalSetItem.call(this,key,value)};
 try{
  assert.throws(()=>api.reverseInvoice(purchase.id,{date:'1405/09/25'}),/simulated reversal persistence failure/);
 }finally{global.localStorage.setItem=originalSetItem}
 assert.equal(api.stockBalance(item.id,warehouse.id),stockBefore);
 assert.equal(global.journalEntries.length,journalBefore);
 assert.equal(JSON.parse(storage.get('hesabyar_business_reversals_v1')||'[]').length,reversalsBefore);
 assert.equal(JSON.parse(storage.get('hesabyar_business_invoices_v1')).find(x=>x.id===purchase.id).status,'posted');
 assert.equal(JSON.parse(storage.get('hesabyar_business_stock_ledger_v1')).filter(x=>x.invoiceId===purchase.id).length,1);
});


test('purchase order lifecycle keeps drafts out of stock and ledger until approved receipt posts one idempotent purchase invoice',()=>{
 const api=global.window.HesabyarBusiness;
 const supplier=api.createParty({name:'تأمین‌کننده سفارش چرخه',type:'supplier'});
 const warehouse=api.createWarehouse({name:'انبار دریافت سفارش'});
 const item=api.createGood({name:'کالای سفارش خرید',kind:'goods',unit:'عدد',price:180,cost:90,taxRate:10,initialQty:2,warehouseId:warehouse.id});
 const initialStock=api.stockBalance(item.id,warehouse.id),initialInvoices=JSON.parse(storage.get('hesabyar_business_invoices_v1')||'[]').length,initialJournals=global.journalEntries.length;
 const input={requestId:'po-create-lifecycle-001',number:'PO-LIFE-001',partyId:supplier.id,warehouseId:warehouse.id,date:'1405/09/24',lines:[{goodsId:item.id,unit:'عدد',quantity:3,unitPrice:100}]};
 const draft=api.createPurchaseOrder(input);
 assert.equal(draft.status,'draft');assert.equal(draft.total,330);assert.equal(api.stockBalance(item.id,warehouse.id),initialStock);
 assert.equal(JSON.parse(storage.get('hesabyar_business_invoices_v1')||'[]').length,initialInvoices);assert.equal(global.journalEntries.length,initialJournals);
 assert.equal(api.createPurchaseOrder(input).id,draft.id);
 assert.throws(()=>api.createPurchaseOrder({...input,requestId:'',number:'PO-LIFE-001'}),/تکراری/);
 assert.throws(()=>api.receivePurchaseOrder(draft.id),/تأیید/);
 const approved=api.approvePurchaseOrder(draft.id);assert.equal(approved.status,'approved');
 const received=api.receivePurchaseOrder(draft.id,{date:'1405/09/24',paid:30,cashCode:'1001'});
 assert.equal(received.order.status,'received');assert.equal(received.invoice.type,'purchase');assert.equal(received.invoice.total,330);assert.equal(received.invoice.paid,30);
 assert.equal(api.stockBalance(item.id,warehouse.id),initialStock+3);
 assert.equal(JSON.parse(storage.get('hesabyar_business_invoices_v1')||'[]').filter(x=>x.id===received.invoice.id).length,1);
 const voucher=global.journalEntries.find(x=>x.sourceKey==='business:invoice:'+received.invoice.id);
 assert.ok(voucher);assert.equal(voucher.lines.reduce((n,x)=>n+x.debit,0),voucher.lines.reduce((n,x)=>n+x.credit,0));
 const replay=api.receivePurchaseOrder(draft.id);assert.equal(replay.invoice.id,received.invoice.id);assert.equal(api.stockBalance(item.id,warehouse.id),initialStock+3);
 assert.throws(()=>api.cancelPurchaseOrder(draft.id),/دریافت‌شده/);
});


test('sales order lifecycle keeps drafts isolated and posts one sale invoice on fulfillment retry',()=>{
 const api=global.window.HesabyarBusiness,customer=api.createParty({name:'مشتری سفارش چرخه',type:'customer'}),warehouse=api.createWarehouse({name:'انبار تحویل سفارش'}),item=api.createGood({name:'کالای سفارش فروش',kind:'goods',unit:'عدد',price:180,cost:90,taxRate:10,initialQty:5,warehouseId:warehouse.id});
 const initialStock=api.stockBalance(item.id,warehouse.id),initialInvoices=JSON.parse(storage.get('hesabyar_business_invoices_v1')||'[]').length,initialJournals=global.journalEntries.length;
 const input={requestId:'so-create-lifecycle-001',number:'SO-LIFE-001',partyId:customer.id,warehouseId:warehouse.id,date:'1405/09/24',lines:[{goodsId:item.id,unit:'عدد',quantity:2,unitPrice:150}]},draft=api.createSalesOrder(input);
 assert.equal(draft.status,'draft');assert.equal(draft.total,330);assert.equal(api.stockBalance(item.id,warehouse.id),initialStock);assert.equal(JSON.parse(storage.get('hesabyar_business_invoices_v1')||'[]').length,initialInvoices);assert.equal(global.journalEntries.length,initialJournals);assert.equal(api.createSalesOrder(input).id,draft.id);
 assert.throws(()=>api.createSalesOrder({...input,requestId:'',number:'SO-LIFE-001'}),/تکراری/);assert.throws(()=>api.fulfillSalesOrder(draft.id),/تأیید/);api.approveSalesOrder(draft.id);
 const done=api.fulfillSalesOrder(draft.id,{date:'1405/09/24',paid:30,cashCode:'1001'});assert.equal(done.order.status,'fulfilled');assert.equal(done.invoice.type,'sale');assert.equal(done.invoice.total,330);assert.equal(done.invoice.paid,30);assert.equal(api.stockBalance(item.id,warehouse.id),initialStock-2);
 assert.equal(JSON.parse(storage.get('hesabyar_business_invoices_v1')||'[]').filter(x=>x.id===done.invoice.id).length,1);const voucher=global.journalEntries.find(x=>x.sourceKey==='business:invoice:'+done.invoice.id);assert.ok(voucher);assert.equal(voucher.lines.reduce((n,x)=>n+x.debit,0),voucher.lines.reduce((n,x)=>n+x.credit,0));
 const replay=api.fulfillSalesOrder(draft.id);assert.equal(replay.invoice.id,done.invoice.id);assert.equal(api.stockBalance(item.id,warehouse.id),initialStock-2);assert.throws(()=>api.cancelSalesOrder(draft.id),/قابل لغو نیست/);
});

test('sales order rejects fulfillment without sufficient stock and preserves the exact retry payload',()=>{
 const api=global.window.HesabyarBusiness,customer=api.createParty({name:'مشتری موجودی ناکافی',type:'customer'}),warehouse=api.createWarehouse({name:'انبار موجودی ناکافی'}),item=api.createGood({name:'کالای موجودی ناکافی',kind:'goods',unit:'عدد',price:100,cost:40,taxRate:0,initialQty:1,warehouseId:warehouse.id});
 const order=api.createSalesOrder({number:'SO-STOCK-001',partyId:customer.id,warehouseId:warehouse.id,date:'1405/09/24',lines:[{goodsId:item.id,quantity:2,unitPrice:100}]});api.approveSalesOrder(order.id);
 assert.throws(()=>api.fulfillSalesOrder(order.id,{paid:0,date:'1405/09/24'}),/کافی نیست/);const snapshot=api.salesOrderSnapshot().find(x=>x.id===order.id);
 assert.equal(snapshot.status,'fulfilling');assert.deepEqual(snapshot.fulfillPayload,{date:'1405/09/24',paid:0,cashCode:'1001'});assert.equal(api.stockBalance(item.id,warehouse.id),1);assert.throws(()=>api.cancelSalesOrder(order.id),/در حال تحویل/);
});


test('warehouse replenishment suggestions honor base-unit reorder points and target stock',()=>{
 const api=global.window.HesabyarBusiness,warehouse=api.createWarehouse({name:'انبار نقطه سفارش'});
 const item=api.createGood({name:'کالای نقطه سفارش',kind:'goods',unit:'عدد',price:100,cost:40,initialQty:8,reorderPoint:10,targetStock:25,warehouseId:warehouse.id});
 api.createWarehouse({name:'انبار بدون گردش کالا'});
 const rows=api.replenishmentSuggestions().filter(x=>x.goodsId===item.id);
 assert.equal(rows.length,1);
 assert.equal(rows[0].warehouseId,warehouse.id);
 assert.equal(rows[0].onHand,8);
 assert.equal(rows[0].reorderPoint,10);
 assert.equal(rows[0].targetStock,25);
 assert.equal(rows[0].suggestedQuantity,17);
 assert.deepEqual(api.replenishmentSuggestions(warehouse.id).filter(x=>x.goodsId===item.id),rows);
 assert.throws(()=>api.replenishmentSuggestions('missing-warehouse'),/انبار انتخاب‌شده/);
 assert.throws(()=>api.createGood({name:'حد و هدف نامعتبر',kind:'goods',unit:'عدد',price:1,reorderPoint:10,targetStock:9}),/موجودی هدف/);
 api.adjustStock({goodsId:item.id,warehouseId:warehouse.id,delta:3,date:'1405/09/24',reason:'رسیدن موجودی به حد بالاتر'});
 assert.equal(api.replenishmentSuggestions().filter(x=>x.goodsId===item.id).length,0);
});


test('batch-tracked purchases retain expiry and sales consume earliest-expiry batches first',()=>{
 const api=global.window.HesabyarBusiness;
 const supplier=api.createParty({name:'تأمین‌کننده بچ',type:'supplier'});
 const customer=api.createParty({name:'مشتری بچ',type:'customer'});
 const warehouse=api.createWarehouse({name:'انبار بچ و انقضا'});
 const item=api.createGood({name:'کالای دارای بچ',kind:'goods',unit:'عدد',price:100,cost:40,trackBatches:true});
 const purchase=(number,batchNumber,expiryDate,quantity)=>api.postInvoice({type:'purchase',number,date:'2026-12-01',partyId:supplier.id,warehouseId:warehouse.id,lines:[{goodsId:item.id,quantity,unitPrice:40,batchNumber,expiryDate}]});
 purchase('BATCH-LATE','LOT-LATE','2027-01-30',4);
 purchase('BATCH-EARLY','LOT-EARLY','2026-12-30',2);
 const before=api.batchInventory(item.id,warehouse.id,undefined,'2026-12-16');
 assert.deepEqual(before.map(x=>x.batchNumber),['LOT-EARLY','LOT-LATE']);
 assert.equal(before[0].quantity,2);
 const sale=api.postInvoice({type:'sale',number:'BATCH-SALE',date:'2026-12-16',partyId:customer.id,warehouseId:warehouse.id,lines:[{goodsId:item.id,quantity:3,unitPrice:100}]});
 const saleMovements=api.batchHistory(item.id,warehouse.id).filter(x=>x.invoiceId===sale.id);
 assert.deepEqual(saleMovements.map(x=>[x.batchNumber,x.quantity]),[['LOT-EARLY',-2],['LOT-LATE',-1]]);
 const after=api.batchInventory(item.id,warehouse.id,'2026-12-16');
 assert.equal(after.find(x=>x.batchNumber==='LOT-LATE').quantity,3);
 assert.equal(after.some(x=>x.batchNumber==='LOT-EARLY'),false);
 const returned=api.postInvoice({type:'sale_return',number:'BATCH-RETURN',date:'2026-12-17',partyId:customer.id,warehouseId:warehouse.id,originalInvoiceId:sale.id,lines:[{goodsId:item.id,quantity:1,unitPrice:100,originalLineIndex:0}]});
 const returnMovement=api.batchHistory(item.id,warehouse.id).find(x=>x.invoiceId===returned.id);
 assert.equal(returnMovement.batchNumber,'LOT-EARLY');
 assert.equal(returnMovement.quantity,1);
 assert.equal(api.batchInventory(item.id,warehouse.id,undefined,'2026-12-17').find(x=>x.batchNumber==='LOT-EARLY').quantity,1);
});

test('batch-tracked purchase returns reverse the original supplier lots and enforce received quantity',()=>{
 const api=global.window.HesabyarBusiness;
 const supplier=api.createParty({name:'تأمین‌کننده برگشت بچ',type:'supplier'});
 const warehouse=api.createWarehouse({name:'انبار برگشت بچ'});
 const item=api.createGood({name:'کالای بچ‌دار برگشت',kind:'goods',unit:'عدد',price:100,cost:40,trackBatches:true});
 const purchase=api.postInvoice({type:'purchase',number:'PUR-BATCH-RETURN',date:'2026-12-01',partyId:supplier.id,warehouseId:warehouse.id,lines:[{goodsId:item.id,quantity:4,unitPrice:40,batchNumber:'LOT-SUPPLIER-1',expiryDate:'2027-03-01'}]});
 const returned=api.postInvoice({type:'purchase_return',number:'PUR-BATCH-RETURN-1',date:'2026-12-16',partyId:supplier.id,warehouseId:warehouse.id,originalInvoiceId:purchase.id,lines:[{goodsId:item.id,quantity:2,unitPrice:40,originalLineIndex:0}]});
 const movement=api.batchHistory(item.id,warehouse.id).find(x=>x.invoiceId===returned.id);
 assert.equal(movement.batchNumber,'LOT-SUPPLIER-1');
 assert.equal(movement.quantity,-2);
 assert.equal(movement.originalInvoiceId,purchase.id);
 assert.equal(movement.costAmount,80);
 assert.equal(api.batchInventory(item.id,warehouse.id,undefined,'2026-12-16').find(x=>x.batchNumber==='LOT-SUPPLIER-1').quantity,2);
 assert.throws(()=>api.postInvoice({type:'purchase_return',number:'PUR-BATCH-RETURN-2',date:'2026-12-17',partyId:supplier.id,warehouseId:warehouse.id,originalInvoiceId:purchase.id,lines:[{goodsId:item.id,quantity:3,unitPrice:40,originalLineIndex:0}]}),/مقدار برگشتی از مقدار خریداری‌شده بیشتر است/);
 assert.equal(api.batchInventory(item.id,warehouse.id,undefined,'2026-12-17').find(x=>x.batchNumber==='LOT-SUPPLIER-1').quantity,2);
});
 
test('batch-tracked purchase returns preserve the historical cost of each original lot',()=>{
 const api=global.window.HesabyarBusiness;
 const supplier=api.createParty({name:'تأمین‌کننده بچ با بهای متفاوت',type:'supplier'});
 const warehouse=api.createWarehouse({name:'انبار بهای متفاوت بچ'});
 const item=api.createGood({name:'کالای بچ چند بهای',kind:'goods',unit:'عدد',price:100,cost:40,trackBatches:true});
 const purchase=api.postInvoice({type:'purchase',number:'PUR-MULTI-LOT-COST',date:'2026-12-01',partyId:supplier.id,warehouseId:warehouse.id,lines:[
  {goodsId:item.id,quantity:2,unitPrice:40,batchNumber:'LOT-COST-40',expiryDate:'2027-03-01'},
  {goodsId:item.id,quantity:3,unitPrice:80,batchNumber:'LOT-COST-80',expiryDate:'2027-04-01'}
 ]});
 const returned=api.postInvoice({type:'purchase_return',number:'PUR-MULTI-LOT-COST-RETURN',date:'2026-12-16',partyId:supplier.id,warehouseId:warehouse.id,originalInvoiceId:purchase.id,lines:[
  {goodsId:item.id,quantity:1,unitPrice:40,originalLineIndex:0},
  {goodsId:item.id,quantity:2,unitPrice:80,originalLineIndex:1}
 ]});
 const movements=api.batchHistory(item.id,warehouse.id).filter(x=>x.invoiceId===returned.id);
 assert.deepEqual(movements.map(x=>[x.batchNumber,x.quantity,x.costAmount]),[['LOT-COST-40',-1,40],['LOT-COST-80',-2,160]]);
 const voucher=global.journalEntries.find(x=>x.sourceKey==='business:invoice:'+returned.id);
 assert.equal(voucher.lines.find(x=>x.accountCode==='1301').credit,200);
 assert.equal(voucher.lines.reduce((sum,x)=>sum+x.debit,0),voucher.lines.reduce((sum,x)=>sum+x.credit,0));
});
 
test('failed multi-line batch purchase return leaves invoices stock and journal unchanged',()=>{
 const api=global.window.HesabyarBusiness;
 const supplier=api.createParty({name:'تأمین‌کننده برگشت اتمیک',type:'supplier'});
 const warehouse=api.createWarehouse({name:'انبار برگشت اتمیک'});
 const first=api.createGood({name:'کالای اول برگشت اتمیک',kind:'goods',unit:'عدد',cost:10,trackBatches:true});
 const second=api.createGood({name:'کالای دوم برگشت اتمیک',kind:'goods',unit:'عدد',cost:20,trackBatches:true});
 const purchase=api.postInvoice({type:'purchase',number:'PUR-ATOMIC-RETURN',date:'2026-12-01',partyId:supplier.id,warehouseId:warehouse.id,lines:[
  {goodsId:first.id,quantity:2,unitPrice:10,batchNumber:'LOT-ATOMIC-1',expiryDate:'2027-03-01'},
  {goodsId:second.id,quantity:2,unitPrice:20,batchNumber:'LOT-ATOMIC-2',expiryDate:'2027-04-01'}
 ]});
 const beforeInvoices=global.businessInvoices?.length??global.invoices?.length;
 const beforeJournal=global.journalEntries.length;
 const beforeFirst=api.stockBalance(first.id,warehouse.id),beforeSecond=api.stockBalance(second.id,warehouse.id);
 assert.throws(()=>api.postInvoice({type:'purchase_return',number:'PUR-ATOMIC-RETURN-FAIL',date:'2026-12-16',partyId:supplier.id,warehouseId:warehouse.id,originalInvoiceId:purchase.id,lines:[
  {goodsId:first.id,quantity:1,unitPrice:10,originalLineIndex:0},
  {goodsId:second.id,quantity:3,unitPrice:20,originalLineIndex:1}
 ]}),/مقدار برگشتی از مقدار خریداری‌شده بیشتر است/);
 assert.equal(api.stockBalance(first.id,warehouse.id),beforeFirst);
 assert.equal(api.stockBalance(second.id,warehouse.id),beforeSecond);
 assert.equal(global.journalEntries.length,beforeJournal);
 assert.equal(api.batchHistory(first.id,warehouse.id).filter(x=>x.type==='purchase_return').length,0);
 assert.equal(api.batchHistory(second.id,warehouse.id).filter(x=>x.type==='purchase_return').length,0);
});
 
test('batch-tracked goods reject missing, expired and invalid-expiry receipt data',()=>{
 const api=global.window.HesabyarBusiness,supplier=api.createParty({name:'تأمین‌کننده کنترل بچ',type:'supplier'}),warehouse=api.createWarehouse({name:'انبار کنترل بچ'}),item=api.createGood({name:'کالای کنترل بچ',kind:'goods',unit:'عدد',price:100,cost:40,trackBatches:true});
 const base={type:'purchase',date:'2026-12-16',partyId:supplier.id,warehouseId:warehouse.id,lines:[{goodsId:item.id,quantity:1,unitPrice:40}]};
 assert.throws(()=>api.postInvoice({...base,number:'BATCH-MISSING'}),/شماره بچ و تاریخ انقضای معتبر/);
 assert.throws(()=>api.postInvoice({...base,number:'BATCH-EXPIRED',lines:[{...base.lines[0],batchNumber:'OLD',expiryDate:'2026-12-15'}]}),/شماره بچ و تاریخ انقضای معتبر/);
 assert.throws(()=>api.postInvoice({...base,number:'BATCH-BAD-DATE',lines:[{...base.lines[0],batchNumber:'BAD',expiryDate:'not-a-date'}]}),/شماره بچ و تاریخ انقضای معتبر/);
 assert.equal(api.stockBalance(item.id,warehouse.id),0);
});


test('batch-tracked transfers preserve FEFO lot identity across warehouses',()=>{
 const api=global.window.HesabyarBusiness,supplier=api.createParty({name:'تأمین‌کننده انتقال بچ',type:'supplier'}),source=api.createWarehouse({name:'انبار مبدأ بچ'}),target=api.createWarehouse({name:'انبار مقصد بچ'}),item=api.createGood({name:'کالای انتقال بچ',kind:'goods',unit:'عدد',price:100,cost:40,trackBatches:true});
 for(const [batch,expiry,qty] of [['LOT-TRANSFER-LATE','2027-01-30',3],['LOT-TRANSFER-EARLY','2026-12-30',2]])api.postInvoice({type:'purchase',number:'PUR-'+batch,date:'2026-12-01',partyId:supplier.id,warehouseId:source.id,lines:[{goodsId:item.id,quantity:qty,unitPrice:40,batchNumber:batch,expiryDate:expiry}]});
 const transfer=api.transferStock({goodsId:item.id,fromWarehouseId:source.id,toWarehouseId:target.id,quantity:3,date:'2026-12-16'});
 assert.deepEqual(transfer.batchAllocations.map(x=>[x.batchNumber,x.quantity]),[['LOT-TRANSFER-EARLY',2],['LOT-TRANSFER-LATE',1]]);
 assert.equal(api.batchInventory(item.id,source.id,undefined,'2026-12-16').find(x=>x.batchNumber==='LOT-TRANSFER-EARLY'),undefined);
 assert.equal(api.batchInventory(item.id,target.id,undefined,'2026-12-16').find(x=>x.batchNumber==='LOT-TRANSFER-EARLY').quantity,2);
 assert.equal(api.batchInventory(item.id,target.id,undefined,'2026-12-16').find(x=>x.batchNumber==='LOT-TRANSFER-LATE').quantity,1);
});

test('batch-tracked adjustments require lot data and consume valid lots by FEFO',()=>{
 const api=global.window.HesabyarBusiness,supplier=api.createParty({name:'تأمین‌کننده اصلاح بچ',type:'supplier'}),warehouse=api.createWarehouse({name:'انبار اصلاح بچ'}),item=api.createGood({name:'کالای اصلاح بچ',kind:'goods',unit:'عدد',price:100,cost:40,trackBatches:true});
 api.postInvoice({type:'purchase',number:'PUR-ADJ-LOT',date:'2026-12-01',partyId:supplier.id,warehouseId:warehouse.id,lines:[{goodsId:item.id,quantity:3,unitPrice:40,batchNumber:'LOT-ADJ',expiryDate:'2027-01-30'}]});
 assert.throws(()=>api.adjustStock({goodsId:item.id,warehouseId:warehouse.id,delta:1,date:'2026-12-16'}),/شماره بچ و تاریخ انقضای معتبر/);
 api.adjustStock({goodsId:item.id,warehouseId:warehouse.id,delta:1,date:'2026-12-16',batchNumber:'LOT-ADJ-OPEN',expiryDate:'2027-02-28'});
 const reduced=api.adjustStock({goodsId:item.id,warehouseId:warehouse.id,delta:-2,date:'2026-12-16'});
 assert.deepEqual(reduced.batchAllocations.map(x=>x.batchNumber),['LOT-ADJ']);
 assert.equal(api.batchInventory(item.id,warehouse.id,undefined,'2026-12-16').find(x=>x.batchNumber==='LOT-ADJ').quantity,1);
});

test('production consumes batch-tracked raw materials by FEFO and records the output lot',()=>{
 const api=global.window.HesabyarBusiness,supplier=api.createParty({name:'تأمین‌کننده تولید بچ',type:'supplier'}),warehouse=api.createWarehouse({name:'انبار تولید بچ'}),raw=api.createGood({name:'ماده اولیه بچ‌دار',kind:'goods',unit:'عدد',price:100,cost:40,trackBatches:true}),output=api.createGood({name:'محصول تولیدی بچ‌دار',kind:'goods',unit:'عدد',price:200,cost:0,trackBatches:true});
 api.postInvoice({type:'purchase',number:'PUR-PROD-LOT',date:'2026-12-01',partyId:supplier.id,warehouseId:warehouse.id,lines:[{goodsId:raw.id,quantity:3,unitPrice:40,batchNumber:'LOT-PROD',expiryDate:'2027-01-30'}]});
 const recipe=api.createRecipe({name:'فرمول تولید بچ',outputGoodId:output.id,outputQuantity:1,inputs:[{goodsId:raw.id,quantity:2}]});
 const production=api.runProduction({recipeId:recipe.id,batchCount:1,warehouseId:warehouse.id,date:'2026-12-16',outputBatchNumber:'LOT-OUTPUT',outputExpiryDate:'2027-03-16',outputManufacturedAt:'2026-12-16'});
 const rawMovements=api.batchHistory(raw.id,warehouse.id).filter(x=>x.productionId===production.id);
 assert.equal(rawMovements.length,1);
 assert.equal(rawMovements[0].batchNumber,'LOT-PROD');
 assert.equal(rawMovements[0].quantity,-2);
 const outputBatch=api.batchInventory(output.id,warehouse.id,undefined,'2026-12-16').find(x=>x.batchNumber==='LOT-OUTPUT');
 assert.equal(outputBatch.quantity,1);
});


test('invoice reversal restores the exact original batch identity and expiry',()=>{
 const api=global.window.HesabyarBusiness,supplier=api.createParty({name:'تأمین‌کننده ابطال بچ',type:'supplier'}),customer=api.createParty({name:'مشتری ابطال بچ',type:'customer'}),warehouse=api.createWarehouse({name:'انبار ابطال بچ'}),item=api.createGood({name:'کالای ابطال بچ',kind:'goods',unit:'عدد',price:100,cost:40,trackBatches:true});
 api.postInvoice({type:'purchase',number:'PUR-REV-LOT',date:'2026-12-01',partyId:supplier.id,warehouseId:warehouse.id,lines:[{goodsId:item.id,quantity:3,unitPrice:40,batchNumber:'LOT-REV',expiryDate:'2027-01-30'}]});
 const sale=api.postInvoice({type:'sale',number:'SALE-REV-LOT',date:'2026-12-16',partyId:customer.id,warehouseId:warehouse.id,lines:[{goodsId:item.id,quantity:2,unitPrice:100}]});
 assert.equal(api.batchInventory(item.id,warehouse.id,undefined,'2026-12-16').find(x=>x.batchNumber==='LOT-REV').quantity,1);
 api.reverseInvoice(sale.id,{date:'2026-12-17'});
 const restored=api.batchInventory(item.id,warehouse.id,undefined,'2026-12-17').find(x=>x.batchNumber==='LOT-REV');
 assert.equal(restored.quantity,3);
 assert.equal(restored.expiryDate,'2027-01-30');
});


test('batch identifiers cannot be reused after the original lot is fully returned',()=>{
 const api=global.window.HesabyarBusiness;
 const supplier=api.createParty({name:'تأمین‌کننده یکتایی بچ',type:'supplier'});
 const warehouse=api.createWarehouse({name:'انبار یکتایی بچ'});
 const item=api.createGood({name:'کالای یکتایی بچ',kind:'goods',unit:'عدد',cost:25,trackBatches:true});
 const purchase=api.postInvoice({type:'purchase',number:'PUR-BATCH-UNIQUE-1',date:'2026-12-01',partyId:supplier.id,warehouseId:warehouse.id,lines:[{goodsId:item.id,quantity:1,unitPrice:25,batchNumber:'LOT-UNIQUE-1',expiryDate:'2027-03-01'}]});
 api.postInvoice({type:'purchase_return',number:'PUR-BATCH-UNIQUE-RETURN',date:'2026-12-16',partyId:supplier.id,warehouseId:warehouse.id,originalInvoiceId:purchase.id,lines:[{goodsId:item.id,quantity:1,unitPrice:25,originalLineIndex:0}]});
 assert.equal(api.batchInventory(item.id,warehouse.id,undefined,'2026-12-16').find(x=>x.batchNumber==='LOT-UNIQUE-1')?.quantity??0,0);
 assert.throws(()=>api.postInvoice({type:'purchase',number:'PUR-BATCH-UNIQUE-2',date:'2026-12-17',partyId:supplier.id,warehouseId:warehouse.id,lines:[{goodsId:item.id,quantity:1,unitPrice:25,batchNumber:'lot-unique-1',expiryDate:'2027-04-01'}]}),/شماره بچ در این کالا و انبار قبلاً ثبت شده است/);
});


test('failed journal persistence rolls back a multi-line batch purchase return completely',()=>{
 const api=global.window.HesabyarBusiness;
 const supplier=api.createParty({name:'تأمین‌کننده شکست ذخیره برگشت چندبچی',type:'supplier'});
 const warehouse=api.createWarehouse({name:'انبار شکست ذخیره برگشت چندبچی'});
 const first=api.createGood({name:'کالای اول شکست ذخیره بچ',kind:'goods',unit:'عدد',cost:10,trackBatches:true});
 const second=api.createGood({name:'کالای دوم شکست ذخیره بچ',kind:'goods',unit:'عدد',cost:20,trackBatches:true});
 const purchase=api.postInvoice({type:'purchase',number:'PUR-BATCH-ROLLBACK',date:'2026-12-01',partyId:supplier.id,warehouseId:warehouse.id,lines:[
  {goodsId:first.id,quantity:2,unitPrice:10,batchNumber:'LOT-ROLLBACK-1',expiryDate:'2027-03-01'},
  {goodsId:second.id,quantity:2,unitPrice:20,batchNumber:'LOT-ROLLBACK-2',expiryDate:'2027-04-01'}
 ]});
 const keys=['hesabyar_business_invoices_v1','hesabyar_business_stock_ledger_v1','hesabyar_journal_entries_v1'];
 const before=Object.fromEntries(keys.map(key=>[key,storage.get(key)]));
 const journalBefore=global.journalEntries.map(x=>JSON.stringify(x));
 const firstBalance=api.stockBalance(first.id,warehouse.id),secondBalance=api.stockBalance(second.id,warehouse.id);
 const originalSetItem=global.localStorage.setItem;
 let failJournalWrite=true;
 global.localStorage.setItem=function(key,value){if(key==='hesabyar_journal_entries_v1'&&failJournalWrite){failJournalWrite=false;throw Error('simulated batch return journal persistence failure')}return originalSetItem.call(this,key,value)};
 try{
  assert.throws(()=>api.postInvoice({type:'purchase_return',number:'PUR-BATCH-ROLLBACK-RETURN',date:'2026-12-16',partyId:supplier.id,warehouseId:warehouse.id,originalInvoiceId:purchase.id,lines:[
   {goodsId:first.id,quantity:1,unitPrice:10,originalLineIndex:0},
   {goodsId:second.id,quantity:1,unitPrice:20,originalLineIndex:1}
  ]}),/simulated batch return journal persistence failure/);
 }finally{global.localStorage.setItem=originalSetItem}
 assert.equal(api.stockBalance(first.id,warehouse.id),firstBalance);
 assert.equal(api.stockBalance(second.id,warehouse.id),secondBalance);
 for(const key of keys)assert.equal(storage.get(key),before[key],key+' must be restored byte-for-byte');
 assert.deepEqual(global.journalEntries.map(x=>JSON.stringify(x)),journalBefore);
 assert.equal(api.batchHistory(first.id,warehouse.id).filter(x=>x.type==='purchase_return').length,0);
 assert.equal(api.batchHistory(second.id,warehouse.id).filter(x=>x.type==='purchase_return').length,0);
});


test('historical batch inventory and FEFO exclude movements dated after the requested date',()=>{
 const api=global.window.HesabyarBusiness;
 const supplier=api.createParty({name:'تأمین‌کننده دریافت آتی',type:'supplier'});
 const customer=api.createParty({name:'مشتری فروش تاریخ‌گذشته',type:'customer'});
 const warehouse=api.createWarehouse({name:'انبار برش زمانی بچ'});
 const item=api.createGood({name:'کالای دریافت آتی بچ',kind:'goods',unit:'عدد',price:100,cost:40,trackBatches:true});
 api.postInvoice({type:'purchase',number:'BATCH-FUTURE-RECEIPT',date:'2026-12-17',partyId:supplier.id,warehouseId:warehouse.id,lines:[{goodsId:item.id,quantity:2,unitPrice:40,batchNumber:'LOT-FUTURE',expiryDate:'2027-01-30'}]});
 assert.deepEqual(api.batchInventory(item.id,warehouse.id,'2026-12-16'),[]);
 assert.throws(()=>api.postInvoice({type:'sale',number:'BATCH-BEFORE-RECEIPT',date:'2026-12-16',partyId:customer.id,warehouseId:warehouse.id,lines:[{goodsId:item.id,quantity:1,unitPrice:100}]}),/موجودی بچ‌های معتبر و منقضی‌نشده/);
 assert.equal(api.batchInventory(item.id,warehouse.id,'2026-12-17')[0].quantity,2);
});
