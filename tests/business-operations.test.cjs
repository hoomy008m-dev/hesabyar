'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
global.window={HesabyarVault:{flush:async()=>{}},alert:()=>{}};
const storage=new Map();
global.localStorage={getItem(k){return storage.has(k)?storage.get(k):null},setItem(k,v){storage.set(k,String(v))},removeItem(k){storage.delete(k)}};
global.document={readyState:'loading',addEventListener(){}};
global.chartAccounts=[{code:'1001',name:'صندوق',type:'asset'},{code:'1002',name:'بانک',type:'asset'},{code:'1101',name:'دریافتنی',type:'asset'},{code:'2001',name:'پرداختنی عمومی',type:'liability'},{code:'2002',name:'پرداختنی تجاری',type:'liability'},{code:'2101',name:'تسهیلات و وام',type:'liability'},{code:'2201',name:'بدهی‌های بلندمدت',type:'liability'},{code:'3001',name:'سرمایه',type:'equity'},{code:'4001',name:'فروش',type:'revenue'},{code:'5001',name:'هزینه',type:'expense'}];
global.journalEntries=[];
global.syncAccountingSources=()=>true;
global.todayJalali=()=> '1405/09/24';
global.jalaliToIso=()=> '2026-12-15';
global.todayIso=()=> '2026-12-15';
global.fmt=n=>String(n);
global.alert=()=>{};
const core=require('../business-operations.js');

test('business chart migration assigns unique stable source keys and repairs legacy shared keys',()=>{
 const owned=global.chartAccounts.filter(row=>typeof row.sourceKey==='string'&&row.sourceKey.startsWith('business:db11405'));
 const keys=owned.map(row=>row.sourceKey);
 assert.equal(new Set(keys).size,keys.length);
 assert.equal(global.chartAccounts.find(row=>row.code==='1301').sourceKey,'business:db11405:1301');
 assert.equal(global.chartAccounts.find(row=>row.code==='1302').sourceKey,'business:db11405:1302');
 assert.equal(global.chartAccounts.find(row=>row.code==='1103').type,'asset');
 assert.equal(global.chartAccounts.find(row=>row.code==='1103').sourceKey,'business:db11405:1103');
 assert.equal(global.chartAccounts.find(row=>row.code==='2301').type,'liability');
 assert.equal(global.chartAccounts.find(row=>row.code==='2301').sourceKey,'business:db11405:2301');
 assert.equal(global.chartAccounts.find(row=>row.code==='5103').type,'expense');
 assert.equal(global.chartAccounts.find(row=>row.code==='5103').name,'هزینه پورسانت فروش');
 assert.equal(global.chartAccounts.find(row=>row.code==='5103').sourceKey,'business:db11405:5103');
 assert.equal(owned.some(row=>row.sourceKey==='business:db11405'),false);
});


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
 assert.equal(lines.find(x=>x.accountCode==='2001').credit,690);
 assert.equal(lines.find(x=>x.accountCode==='1301').debit,200);
});

test('purchase return creates supplier receivable and reduces inventory',()=>{
 const lines=core.voucherLines('purchase_return',990,300,'1001',900,90,0);
 const debit=lines.reduce((n,x)=>n+x.debit,0),credit=lines.reduce((n,x)=>n+x.credit,0);
 assert.equal(debit,990);
 assert.equal(credit,990);
 assert.equal(lines.find(x=>x.accountCode==='1101').debit,690);
 assert.equal(lines.find(x=>x.accountCode==='1301').credit,900);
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
 const good=api.createGood({name:'کالای آزمایشی',kind:'goods',unit:'عدد',price:150,cost:100,taxRate:0,initialQty:10});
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
});

test('issued cheque bounce reverses the original payable recognition',()=>{
 const api=global.window.HesabyarBusiness;
 const party=api.createParty({name:'ذی‌نفع چک پرداختی',type:'supplier'});
 const cheque=api.registerCheque({direction:'issued',number:'IS-200',bankName:'بانک صادرکننده',partyId:party.id,amount:90000,issueDate:'1405/09/24',dueDate:'1405/10/24'});
 const original=global.journalEntries.find(x=>x.sourceKey==='business:cheque:'+cheque.id+':issued');
 assert.equal(original.lines.find(x=>x.accountCode==='2002').debit,90000);
 assert.equal(original.lines.find(x=>x.accountCode==='2102').credit,90000);
 const bounced=api.transitionCheque(cheque.id,'bounced',{date:'1405/10/24'});
 assert.equal(bounced.status,'bounced');
 const reversal=global.journalEntries.find(x=>x.sourceKey==='business:cheque:'+cheque.id+':bounced');
 assert.equal(reversal.lines.find(x=>x.accountCode==='2102').debit,90000);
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
 assert.equal(reIssueVoucher.lines.find(x=>x.accountCode==='2102').credit,50000);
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

test('restaurant terminal deposits link only valid same-account same-day bank rows once and audit without posting vouchers',()=>{
 const api=global.window.HesabyarBusiness;
 const bank=api.createBankAccount({name:'بانک تطبیق کارت‌خوان',kind:'bank',accountCode:'1024'});
 const otherBank=api.createBankAccount({name:'بانک دیگر کارت‌خوان',kind:'bank',accountCode:'1025'});
 const imported=api.importBankStatement(bank.accountCode,[
  {date:'1405/09/24',amount:60000,reference:'POS-DEP-1',description:'واریزی اول'},
  {date:'1405/09/24',amount:40000,reference:'POS-DEP-2',description:'واریزی دوم'},
  {date:'1405/09/24',amount:5000,reference:'POS-DEP-3',description:'واریزی سوم'},
  {date:'1405/09/25',amount:25000,reference:'POS-DEP-4',description:'واریزی روز بعد'}
 ]);
 const other=api.importBankStatement(otherBank.accountCode,[{date:'1405/09/24',amount:20000,reference:'POS-OTHER'}]);
 const rows=api.restaurantTerminalBankRows(bank.accountCode,'1405/09/24','1405/09/24');
 assert.equal(rows.length,3);
 assert.ok(rows.every(x=>x.date==='2026-12-15'));
 const selected=[imported[0].id,imported[1].id];
 const journalCount=global.journalEntries.length;
 const result=api.linkRestaurantTerminalBankRows({accountCode:bank.accountCode,businessDate:'2026-12-15',gross:105000,rowIds:selected});
 assert.deepEqual({net:result.net,difference:result.difference,status:result.status,bankRows:result.bankRows},{net:100000,difference:5000,status:'net_below_gross',bankRows:2});
 assert.equal(global.journalEntries.length,journalCount,'terminal matching must not create accounting vouchers');
 const linked=api.restaurantTerminalBankRows(bank.accountCode,'1405/09/24','1405/09/24');
 assert.ok(linked.filter(x=>selected.includes(x.id)).every(x=>x.terminalMatch?.linkId===result.linkId));
 assert.equal(linked.find(x=>x.id===imported[2].id).terminalMatch,null);
 assert.throws(()=>api.linkRestaurantTerminalBankRows({accountCode:bank.accountCode,businessDate:'2026-12-15',gross:105000,rowIds:selected}),/قبلاً/);
 assert.throws(()=>api.linkRestaurantTerminalBankRows({accountCode:bank.accountCode,businessDate:'2026-12-15',gross:105000,rowIds:[imported[2].id]}),/قبلاً/);
 assert.throws(()=>api.linkRestaurantTerminalBankRows({accountCode:bank.accountCode,businessDate:'2026-12-15',gross:20000,rowIds:[other[0].id]}),/همین حساب بانکی و تاریخ/);
 assert.throws(()=>api.linkRestaurantTerminalBankRows({accountCode:bank.accountCode,businessDate:'2026-12-16',gross:25000,rowIds:[imported[3].id]}),/همین حساب بانکی و تاریخ/);
 const audit=api.bankReconciliationAuditLog(bank.accountCode).filter(x=>x.action==='bank-statement.restaurant-terminal-linked');
 assert.equal(audit.length,1);
 assert.deepEqual(audit[0].details.rowIds,selected);
 assert.equal(audit[0].details.linkId,result.linkId);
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

test('restaurant terminal reconciliation links only selected positive bank rows once and audits the comparison',()=>{
 const api=global.window.HesabyarBusiness;
 const bank=api.createBankAccount({name:'بانک تطبیق پایانه',kind:'bank',accountCode:'1024'});
 const imported=api.importBankStatement(bank.accountCode,[
  {date:'2026-12-15',amount:97000,reference:'POS-NET-1',description:'واریز پایانه'},
  {date:'2026-12-15',amount:1500,reference:'POS-NET-2',description:'واریز تکمیلی'},
  {date:'2026-12-15',amount:-2500,reference:'POS-FEE-1',description:'کارمزد بانکی'}
 ]);
 const deposits=imported.filter(row=>row.amount>0);
 const result=api.linkRestaurantTerminalBankRows({accountCode:bank.accountCode,businessDate:'2026-12-15',gross:100000,rowIds:deposits.map(row=>row.id)});
 assert.deepEqual({gross:result.gross,net:result.net,difference:result.difference,status:result.status,bankRows:result.bankRows},
  {gross:100000,net:98500,difference:1500,status:'net_below_gross',bankRows:2});
 const rows=api.restaurantTerminalBankRows(bank.accountCode,'2026-12-15','2026-12-15');
 assert.equal(rows.filter(row=>row.terminalMatch?.linkId===result.linkId).length,2);
 assert.equal(rows.find(row=>row.reference==='POS-FEE-1').terminalMatch,null);
 const audit=api.bankReconciliationAuditLog(bank.accountCode,null,{action:'bank-statement.restaurant-terminal-linked'});
 assert.equal(audit.length,1);
 assert.equal(audit[0].details.linkId,result.linkId);
 assert.deepEqual(audit[0].details.rowIds,deposits.map(row=>row.id));
 assert.throws(()=>api.linkRestaurantTerminalBankRows({accountCode:bank.accountCode,businessDate:'2026-12-15',gross:100000,rowIds:deposits.map(row=>row.id)}),/قبلاً/);
});

test('restaurant terminal reconciliation rejects foreign, wrong-date and non-deposit bank rows without writing a link',()=>{
 const api=global.window.HesabyarBusiness;
 const bank=api.createBankAccount({name:'بانک مبدا تطبیق',kind:'bank',accountCode:'1025'});
 const other=api.createBankAccount({name:'بانک مقصد تطبیق',kind:'bank',accountCode:'1026'});
 const imported=api.importBankStatement(bank.accountCode,[
  {date:'2026-12-15',amount:50000,reference:'POS-VALID'},
  {date:'2026-12-15',amount:-1000,reference:'POS-NEGATIVE'}
 ]);
 const positive=imported.find(row=>row.reference==='POS-VALID');
 const negative=imported.find(row=>row.reference==='POS-NEGATIVE');
 assert.throws(()=>api.linkRestaurantTerminalBankRows({accountCode:other.accountCode,businessDate:'2026-12-15',gross:50000,rowIds:[positive.id]}),/همین حساب بانکی و تاریخ/);
 assert.throws(()=>api.linkRestaurantTerminalBankRows({accountCode:bank.accountCode,businessDate:'2026-12-16',gross:50000,rowIds:[positive.id]}),/همین حساب بانکی و تاریخ/);
 assert.throws(()=>api.linkRestaurantTerminalBankRows({accountCode:bank.accountCode,businessDate:'2026-12-15',gross:50000,rowIds:[negative.id]}),/مثبت/);
 const rows=api.restaurantTerminalBankRows(bank.accountCode,'2026-12-15','2026-12-15');
 assert.equal(rows.every(row=>!row.terminalMatch),true);
 assert.equal(api.bankReconciliationAuditLog(bank.accountCode,null,{action:'bank-statement.restaurant-terminal-linked'}).length,0);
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
 assert.equal(api.serialInventory(good.id,warehouse.id).find(x=>x.serialNumber==='SN-001').status,'sold');
 assert.throws(()=>api.postInvoice({type:'sale',partyId:customer.id,warehouseId:warehouse.id,date:'1405/09/25',lines:[{goodsId:good.id,quantity:1,unitPrice:200000,serialNumbers:['SN-001']}]}),/موجود نیست/);
 const secondSale=api.postInvoice({type:'sale',partyId:customer.id,warehouseId:warehouse.id,date:'1405/09/25',lines:[{goodsId:good.id,quantity:1,unitPrice:200000,serialNumbers:['SN-002']}]});
 assert.throws(()=>api.postInvoice({type:'sale_return',originalInvoiceId:sale.id,partyId:customer.id,warehouseId:warehouse.id,date:'1405/09/26',lines:[{goodsId:good.id,quantity:1,unitPrice:200000,serialNumbers:['SN-002']}]}),/فاکتور فروش انتخاب‌شده/);
 const returned=api.postInvoice({type:'sale_return',originalInvoiceId:sale.id,partyId:customer.id,warehouseId:warehouse.id,date:'1405/09/26',lines:[{goodsId:good.id,quantity:1,unitPrice:200000,serialNumbers:['SN-001']}]});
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

test('restaurant workflow persists tables and KOT lifecycle and settles once through the sales ledger',async()=>{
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
 await assert.rejects(api.settleRestaurantOrder(order.id,{date:'1405/09/25'}),/آماده/);
 for(const ticket of tickets){api.updateKitchenTicket(ticket.id,'preparing');api.updateKitchenTicket(ticket.id,'ready')}
 const settled=await api.settleRestaurantOrder(order.id,{date:'1405/09/25',paid:2945,cashCode:'1001'});
 assert.equal(settled.invoice.type,'sale');
 assert.equal(settled.invoice.total,2945);
 assert.equal(api.restaurantSnapshot().orders.find(x=>x.id===order.id).status,'settled');
 assert.equal(api.restaurantSnapshot().tables.find(x=>x.id===table.id).status,'available');
 assert.equal(api.stockBalance(good.id,warehouse.id),6);
 assert.equal(api.stockBalance(drink.id,warehouse.id),7);
 await assert.rejects(api.settleRestaurantOrder(order.id,{date:'1405/09/25',paid:2945}),/قبلاً/);
});


test('restaurant settlement recovers an existing invoice by stable order number without reposting stock',async()=>{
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
 const recovered=await api.settleRestaurantOrder(order.id,{date:'1405/09/25',paid:0});
 assert.equal(recovered.recovered,true);assert.equal(recovered.invoice.id,alreadyPosted.id);assert.equal(recovered.invoice.number,expectedNumber);
 assert.equal(api.stockBalance(good.id,warehouse.id),stockAfterFirstPost);
 assert.equal(api.restaurantSnapshot().orders.find(x=>x.id===order.id).status,'settled');
});


test('restaurant settlement resumes from its durable invoice when order-state flush fails',async()=>{
 const api=global.window.HesabyarBusiness,customer=api.createParty({name:'مشتری بازیابی پایدار رستوران',type:'customer'}),warehouse=api.createWarehouse({name:'انبار بازیابی پایدار رستوران'}),good=api.createGood({name:'غذای بازیابی پایدار رستوران',kind:'goods',price:900,cost:300,initialQty:5,warehouseId:warehouse.id});
 const table=api.createDiningTable({name:'میز بازیابی پایدار',area:'سالن',seats:2}),order=api.openRestaurantOrder({tableId:table.id,serviceType:'dine_in',warehouseId:warehouse.id,partyId:customer.id,lines:[{goodsId:good.id,quantity:1,unitPrice:900}]});
 const ticket=api.sendRestaurantOrderToKitchen(order.id)[0];api.updateKitchenTicket(ticket.id,'preparing');api.updateKitchenTicket(ticket.id,'ready');
 const before=api.stockBalance(good.id,warehouse.id),originalFlush=global.window.HesabyarVault.flush;let calls=0;
 global.window.HesabyarVault.flush=async()=>{calls++;if(calls===2)throw Error('temporary restaurant state flush failure')};
 try{
  await assert.rejects(api.settleRestaurantOrder(order.id,{date:'1405/09/25',paid:900,cashCode:'1001'}),/temporary restaurant state flush failure/);
  assert.equal(calls,3);
  const invoiceNumber='REST-'+order.number,invoice=JSON.parse(storage.get('hesabyar_business_invoices_v1')).find(x=>x.number===invoiceNumber);
  assert.ok(invoice);
  assert.equal(api.restaurantSnapshot().orders.find(x=>x.id===order.id).status,'ready');
  assert.equal(api.stockBalance(good.id,warehouse.id),before-1);
  global.window.HesabyarVault.flush=async()=>{calls++};
  const recovered=await api.settleRestaurantOrder(order.id,{date:'1405/09/25',paid:900,cashCode:'1001'});
  assert.equal(recovered.recovered,true);
  assert.equal(api.stockBalance(good.id,warehouse.id),before-1);
  assert.equal(api.restaurantSnapshot().orders.find(x=>x.id===order.id).status,'settled');
 }finally{global.window.HesabyarVault.flush=originalFlush}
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


test('business persistence restores in-memory state when a storage write fails',async()=>{
 const api=window.HesabyarBusiness;
 const originalSet=global.localStorage.setItem;
 const before=[...storage.entries()].sort((a,b)=>a[0].localeCompare(b[0]));
 global.localStorage.setItem=function(key,value){
  if(key==='hesabyar_business_bank_accounts_v1')throw Error('simulated business storage failure');
  return originalSet.call(this,key,value);
 };
 try{
  assert.throws(()=>api.createBankAccount({name:'حساب آزمایشی rollback',accountCode:'991711',kind:'bank'}),error=>error.code==='HESABYAR_RECOVERY_REQUIRED');
 }finally{global.localStorage.setItem=originalSet}
 assert.deepEqual([...storage.entries()].filter(([key])=>key!=='hesabyar_business_recovery_required_v1').sort((a,b)=>a[0].localeCompare(b[0])),before);
 assert.equal(api.getRecoveryStatus().required,true);
 assert.throws(()=>api.createBankAccount({name:'حساب مسدود rollback',accountCode:'991712',kind:'bank'}),/ثبت عملیات مالی متوقف است/);
 assert.equal((await api.verifyRecoveryAfterRestore({backupRestored:true})).verified,true);
 assert.equal(api.getRecoveryStatus().required,false);
 assert.doesNotThrow(()=>api.createBankAccount({name:'حساب آزمایشی rollback',accountCode:'991711',kind:'bank'}));
});

test('voucher operations fail closed when ledger synchronization is unavailable and restore state',()=>{
 const api=window.HesabyarBusiness;
 const warehouse=api.createWarehouse({name:'انبار تست همگام‌سازی اجباری'});
 const beforeGoods=JSON.parse(storage.get('hesabyar_business_goods_v1')||'[]');
 const beforeStock=JSON.parse(storage.get('hesabyar_business_stock_ledger_v1')||'[]');
 const beforeChart=JSON.parse(JSON.stringify(global.chartAccounts));
 const beforeJournal=JSON.parse(JSON.stringify(global.journalEntries));
 const originalSync=global.syncAccountingSources;
 global.syncAccountingSources=undefined;
 try{
  assert.throws(()=>api.createGood({name:'کالای تست fail-closed',code:'ATOMIC-SYNC-9917',kind:'goods',price:100,cost:50,initialQty:2,warehouseId:warehouse.id}),/سرویس همگام‌سازی دفتر کل بارگذاری نشده است/);
 }finally{global.syncAccountingSources=originalSync}
 assert.deepEqual(JSON.parse(storage.get('hesabyar_business_goods_v1')||'[]'),beforeGoods);
 assert.deepEqual(JSON.parse(storage.get('hesabyar_business_stock_ledger_v1')||'[]'),beforeStock);
 assert.deepEqual(global.chartAccounts,beforeChart);
 assert.deepEqual(global.journalEntries,beforeJournal);
 assert.doesNotThrow(()=>api.createGood({name:'کالای تست fail-closed',code:'ATOMIC-SYNC-9917',kind:'goods',price:100,cost:50,initialQty:2,warehouseId:warehouse.id}));
});


test('invoice settlement posts to the correct counterparty account for all four invoice types',()=>{
 const api=global.window.HesabyarBusiness;
 const customer=api.createParty({name:'مشتری آزمون تسویه',type:'customer'});
 const supplier=api.createParty({name:'تأمین‌کننده آزمون تسویه',type:'supplier'});
 const warehouse=api.createWarehouse({name:'انبار آزمون تسویه'});
 const good=api.createGood({name:'کالای آزمون تسویه',kind:'goods',unit:'عدد',price:100,cost:40,taxRate:10,initialQty:20,warehouseId:warehouse.id});
 const line=[{goodsId:good.id,quantity:1,unitPrice:100,discount:0}];
 const sale=api.postInvoice({type:'sale',date:'1405/09/24',partyId:customer.id,warehouseId:warehouse.id,paid:0,lines:line});
 const purchase=api.postInvoice({type:'purchase',date:'1405/09/24',partyId:supplier.id,warehouseId:warehouse.id,paid:0,lines:line});
 const saleReturn=api.postInvoice({type:'sale_return',originalInvoiceId:sale.id,date:'1405/09/24',partyId:customer.id,warehouseId:warehouse.id,paid:0,lines:line});
 const purchaseReturn=api.postInvoice({type:'purchase_return',originalInvoiceId:purchase.id,date:'1405/09/24',partyId:supplier.id,warehouseId:warehouse.id,paid:0,lines:line});
 const invoices=[
  {invoice:sale,account:'1101',side:'credit'},
  {invoice:purchase,account:'2002',side:'debit'},
  {invoice:saleReturn,account:'2001',side:'debit'},
  {invoice:purchaseReturn,account:'1101',side:'credit'}
 ];
 for(const item of invoices){
  const payment=api.settleInvoice(item.invoice.id,item.invoice.due,'1001','1405/09/24');
  const voucher=global.journalEntries.find(x=>x.sourceKey==='business:settlement:'+payment.id);
  assert.ok(voucher,'settlement voucher exists');
  const row=voucher.lines.find(x=>x.accountCode===item.account);
  assert.ok(row,'correct counterparty account exists');
  assert.equal(row[item.side],payment.amount);
  assert.equal(voucher.lines.reduce((n,x)=>n+x.debit,0),voucher.lines.reduce((n,x)=>n+x.credit,0));
 }
});

test('installment settlement clears customer refund payable and supplier return receivable correctly',()=>{
 const api=global.window.HesabyarBusiness;
 const customer=api.createParty({name:'مشتری آزمون قسط برگشت',type:'customer'});
 const supplier=api.createParty({name:'تأمین‌کننده آزمون قسط برگشت',type:'supplier'});
 const warehouse=api.createWarehouse({name:'انبار آزمون قسط برگشت'});
 const good=api.createGood({name:'کالای آزمون قسط برگشت',kind:'goods',unit:'عدد',price:100,cost:40,taxRate:10,initialQty:20,warehouseId:warehouse.id});
 const line=[{goodsId:good.id,quantity:1,unitPrice:100,discount:0}];
 const sale=api.postInvoice({type:'sale',date:'1405/09/24',partyId:customer.id,warehouseId:warehouse.id,paid:0,lines:line});
 const purchase=api.postInvoice({type:'purchase',date:'1405/09/24',partyId:supplier.id,warehouseId:warehouse.id,paid:0,lines:line});
 const saleReturn=api.postInvoice({type:'sale_return',originalInvoiceId:sale.id,date:'1405/09/24',partyId:customer.id,warehouseId:warehouse.id,paid:0,lines:line});
 const purchaseReturn=api.postInvoice({type:'purchase_return',originalInvoiceId:purchase.id,date:'1405/09/24',partyId:supplier.id,warehouseId:warehouse.id,paid:0,lines:line});
 for(const [invoice,account,side] of [[saleReturn,'2001','debit'],[purchaseReturn,'1101','credit']]){
  const installments=api.scheduleInstallments(invoice.id,2,'1405/09/25',30);
  const result=api.settleInstallment(installments[0].id,'1001','1405/09/25');
  const voucher=global.journalEntries.find(x=>x.sourceKey==='business:installment:'+result.payment.id);
  assert.ok(voucher);
  assert.equal(voucher.lines.find(x=>x.accountCode===account)[side],result.payment.amount);
  assert.equal(voucher.lines.reduce((n,x)=>n+x.debit,0),voucher.lines.reduce((n,x)=>n+x.credit,0));
 }
});


test('business invoice numbers are normalized and unique within each document type',()=>{
 const api=global.window.HesabyarBusiness;
 const customer=api.createParty({name:'مشتری شماره یکتا',type:'customer'});
 const supplier=api.createParty({name:'تأمین‌کننده شماره یکتا',type:'supplier'});
 const warehouse=api.createWarehouse({name:'انبار شماره یکتا'});
 const good=api.createGood({name:'کالای شماره یکتا',kind:'goods',unit:'عدد',price:100,cost:40,taxRate:0,initialQty:10,warehouseId:warehouse.id});
 const sale={type:'sale',number:'INV-1405-01',date:'1405/09/24',partyId:customer.id,warehouseId:warehouse.id,paid:0,lines:[{goodsId:good.id,quantity:1,unitPrice:100}]};
 api.postInvoice(sale);
 assert.throws(()=>api.postInvoice({...sale,number:' inv-1405-01 '}),/شماره فاکتور/);
 assert.throws(()=>api.postInvoice({...sale,number:'INV-۱۴۰۵-۰۱'}),/شماره فاکتور/);
 assert.equal(api.postInvoice({...sale,type:'purchase',partyId:supplier.id}).number,'INV-1405-01');
});

test('linked sales returns enforce original party and cumulative quantity and restore historical cost',()=>{
 const api=global.window.HesabyarBusiness;
 const customer=api.createParty({name:'مشتری برگشت متصل',type:'customer'});
 const other=api.createParty({name:'مشتری دیگر برگشت',type:'customer'});
 const supplier=api.createParty({name:'تأمین‌کننده برای میانگین',type:'supplier'});
 const warehouse=api.createWarehouse({name:'انبار برگشت متصل'});
 const good=api.createGood({name:'کالای برگشت متصل',kind:'goods',unit:'عدد',price:100,cost:50,taxRate:0,initialQty:10,warehouseId:warehouse.id});
 const sale=api.postInvoice({type:'sale',number:'SALE-RET-01',date:'1405/09/24',partyId:customer.id,warehouseId:warehouse.id,paid:0,lines:[{goodsId:good.id,quantity:2,unitPrice:100}]});
 api.postInvoice({type:'purchase',number:'PUR-RET-02',date:'1405/09/24',partyId:supplier.id,warehouseId:warehouse.id,paid:0,lines:[{goodsId:good.id,quantity:2,unitPrice:200}]});
 const returned=api.postInvoice({type:'sale_return',number:'SALE-RET-R1',originalInvoiceId:sale.id,date:'1405/09/25',partyId:customer.id,warehouseId:warehouse.id,paid:0,lines:[{goodsId:good.id,quantity:1,unitPrice:100}]});
 assert.equal(returned.originalInvoiceId,sale.id);
 const returnMove=JSON.parse(storage.get('hesabyar_business_stock_ledger_v1')).find(x=>x.invoiceId===returned.id);
 assert.equal(returnMove.unitCost,50);
 assert.throws(()=>api.postInvoice({type:'sale_return',number:'SALE-RET-R2',originalInvoiceId:sale.id,date:'1405/09/26',partyId:customer.id,warehouseId:warehouse.id,paid:0,lines:[{goodsId:good.id,quantity:2,unitPrice:100}]}),/مقدار برگشت/);
 assert.throws(()=>api.postInvoice({type:'sale_return',number:'SALE-RET-R2A',originalInvoiceId:sale.id,date:'1405/09/26',partyId:customer.id,warehouseId:warehouse.id,paid:0,lines:[{goodsId:good.id,quantity:1,unitPrice:200}]}),/مبلغ خالص/);
 assert.throws(()=>api.postInvoice({type:'sale_return',number:'SALE-RET-R3',originalInvoiceId:sale.id,date:'1405/09/26',partyId:other.id,warehouseId:warehouse.id,paid:0,lines:[{goodsId:good.id,quantity:1,unitPrice:100}]}),/طرف حساب/);
});

test('linked purchase returns use the original purchase unit cost instead of current weighted average',()=>{
 const api=global.window.HesabyarBusiness;
 const supplier=api.createParty({name:'تأمین‌کننده برگشت متصل',type:'supplier'});
 const warehouse=api.createWarehouse({name:'انبار خرید برگشت متصل'});
 const good=api.createGood({name:'کالای خرید برگشت متصل',kind:'goods',unit:'عدد',price:100,cost:50,taxRate:0,initialQty:10,warehouseId:warehouse.id});
 const purchase=api.postInvoice({type:'purchase',number:'PUR-ORIG-01',date:'1405/09/24',partyId:supplier.id,warehouseId:warehouse.id,paid:0,lines:[{goodsId:good.id,quantity:2,unitPrice:200}]});
 api.postInvoice({type:'purchase',number:'PUR-ORIG-02',date:'1405/09/24',partyId:supplier.id,warehouseId:warehouse.id,paid:0,lines:[{goodsId:good.id,quantity:2,unitPrice:300}]});
 const returned=api.postInvoice({type:'purchase_return',number:'PUR-RET-01',originalInvoiceId:purchase.id,date:'1405/09/25',partyId:supplier.id,warehouseId:warehouse.id,paid:0,lines:[{goodsId:good.id,quantity:1,unitPrice:200}]});
 const returnMove=JSON.parse(storage.get('hesabyar_business_stock_ledger_v1')).find(x=>x.invoiceId===returned.id);
 assert.equal(returnMove.unitCost,200);
});


test('return invoices reject missing original invoice links',()=>{
 const api=global.window.HesabyarBusiness;
 const customer=api.createParty({name:'مشتری برگشت بدون مرجع',type:'customer'});
 const supplier=api.createParty({name:'تأمین‌کننده برگشت بدون مرجع',type:'supplier'});
 const warehouse=api.createWarehouse({name:'انبار برگشت بدون مرجع'});
 const good=api.createGood({name:'کالای برگشت بدون مرجع',kind:'goods',unit:'عدد',price:100,cost:50,taxRate:0,initialQty:10,warehouseId:warehouse.id});
 const line=[{goodsId:good.id,quantity:1,unitPrice:100}];
 assert.throws(()=>api.postInvoice({type:'sale_return',date:'1405/09/24',partyId:customer.id,warehouseId:warehouse.id,paid:0,lines:line}),/فاکتور اصلی/);
 assert.throws(()=>api.postInvoice({type:'purchase_return',date:'1405/09/24',partyId:supplier.id,warehouseId:warehouse.id,paid:0,lines:line}),/فاکتور اصلی/);
});


test('cheque payable migration only changes generated cheque vouchers and preserves loans',()=>{
 const api=global.window.HesabyarBusiness;
 if(!global.chartAccounts.some(x=>x.code==='2101'))global.chartAccounts.push({code:'2101',name:'تسهیلات و وام',type:'liability'});
 global.journalEntries.push(
  {id:'legacy-cheque-migration',sourceKey:'business:cheque:legacy:issued',lines:[{accountCode:'2002',debit:500,credit:0},{accountCode:'2101',debit:0,credit:500}]},
  {id:'legacy-loan-migration',sourceKey:'loan:legacy:issued',lines:[{accountCode:'1001',debit:500,credit:0},{accountCode:'2101',debit:0,credit:500}]},
  {id:'manual-2101',description:'سند دستی',lines:[{accountCode:'1001',debit:500,credit:0},{accountCode:'2101',debit:0,credit:500}]}
 );
 const preview=api.migrateChequePayableAccount({dryRun:true});
 assert.equal(preview.voucherCount,1);
 assert.equal(preview.lineCount,1);
 assert.equal(global.journalEntries.find(x=>x.id==='legacy-cheque-migration').lines.find(x=>x.accountCode==='2101').credit,500);
 const applied=api.migrateChequePayableAccount();
 assert.equal(applied.voucherCount,1);
 assert.equal(global.journalEntries.find(x=>x.id==='legacy-cheque-migration').lines.find(x=>x.accountCode==='2102').credit,500);
 assert.equal(global.journalEntries.find(x=>x.id==='legacy-loan-migration').lines.find(x=>x.accountCode==='2101').credit,500);
 assert.equal(global.journalEntries.find(x=>x.id==='manual-2101').lines.find(x=>x.accountCode==='2101').credit,500);
 assert.equal(global.chartAccounts.find(x=>x.code==='2101').name,'تسهیلات و وام');
 assert.equal(global.chartAccounts.find(x=>x.code==='2102').name,'چک‌های پرداختنی');
});


test('output VAT is isolated from long-term liabilities and legacy invoice vouchers migrate safely',()=>{
 const api=global.window.HesabyarBusiness;
 if(!global.chartAccounts.some(x=>x.code==='2201'))global.chartAccounts.push({code:'2201',name:'بدهی‌های بلندمدت',type:'liability'});
 const saleLines=core.voucherLines('sale',110,0,'1001',100,10,0);
 const returnLines=core.voucherLines('sale_return',110,0,'1001',100,10,0);
 assert.equal(saleLines.find(x=>x.accountCode==='2202').credit,10);
 assert.equal(returnLines.find(x=>x.accountCode==='2202').debit,10);
 const customer=api.createParty({name:'مشتری مهاجرت مالیات',type:'customer'});
 const warehouse=api.createWarehouse({name:'انبار مهاجرت مالیات'});
 const good=api.createGood({name:'کالای مهاجرت مالیات',kind:'goods',unit:'عدد',price:100,cost:50,taxRate:10,initialQty:2,warehouseId:warehouse.id});
 const invoice=api.postInvoice({type:'sale',date:'1405/09/24',partyId:customer.id,warehouseId:warehouse.id,paid:0,lines:[{goodsId:good.id,quantity:1,unitPrice:100}]});
 const voucher=global.journalEntries.find(x=>x.sourceKey==='business:invoice:'+invoice.id);
 const vatLine=voucher.lines.find(x=>x.accountCode==='2202');
 assert.equal(vatLine.credit,10);
 voucher.lines=voucher.lines.map(x=>x.accountCode==='2202'?{...x,accountCode:'2201'}:x);
 global.journalEntries.push({id:'manual-2201',description:'سند دستی بدهی بلندمدت',lines:[{accountCode:'1001',debit:10,credit:0},{accountCode:'2201',debit:0,credit:10}]});
 const preview=api.migrateBusinessVatAccount({dryRun:true});
 assert.equal(preview.voucherCount,1);
 assert.equal(preview.lineCount,1);
 assert.equal(global.journalEntries.find(x=>x.sourceKey==='business:invoice:'+invoice.id).lines.find(x=>x.accountCode==='2201').credit,10);
 const applied=api.migrateBusinessVatAccount();
 assert.equal(applied.voucherCount,1);
 assert.equal(global.journalEntries.find(x=>x.sourceKey==='business:invoice:'+invoice.id).lines.find(x=>x.accountCode==='2202').credit,10);
 assert.equal(global.journalEntries.find(x=>x.id==='manual-2201').lines.find(x=>x.accountCode==='2201').credit,10);
 assert.equal(global.chartAccounts.find(x=>x.code==='2201').name,'بدهی‌های بلندمدت');
 assert.equal(global.chartAccounts.find(x=>x.code==='2202').name,'مالیات بر ارزش افزوده فروش');
});


test('failed rollback locks financial writes until verified backup recovery',async()=>{
 const api=global.window.HesabyarBusiness;
 if(!storage.has('hesabyar_business_goods_v1'))storage.set('hesabyar_business_goods_v1','[]');
 const originalSet=global.localStorage.setItem;
 global.localStorage.setItem=function(key,value){if(key==='hesabyar_business_goods_v1')throw Error('simulated persistent storage failure');return originalSet.call(this,key,value)};
 try{
  assert.throws(()=>api.createParty({name:'شخص در تراکنش ناموفق',type:'customer'}),error=>error.code==='HESABYAR_RECOVERY_REQUIRED');
  assert.equal(api.getRecoveryStatus().required,true);
  assert.throws(()=>api.createParty({name:'شخص بعد از خطای بازیابی',type:'customer'}),/ثبت عملیات مالی متوقف است/);
 }finally{global.localStorage.setItem=originalSet}
 await assert.rejects(api.verifyRecoveryAfterRestore(),/نسخه پشتیبان معتبر/);
 const originalFlush=global.window.HesabyarVault.flush;let flushCalls=0;
 global.window.HesabyarVault.flush=async()=>{flushCalls++;if(flushCalls===1)throw Error('simulated recovery-clear vault failure')};
 try{
  await assert.rejects(api.verifyRecoveryAfterRestore({backupRestored:true}),/ذخیره تأیید بازیابی ناموفق بود/);
  assert.equal(flushCalls,2,'the recovery marker must be re-persisted after a failed unlock flush');
  assert.equal(api.getRecoveryStatus().required,true);
  assert.ok(storage.has('hesabyar_business_recovery_required_v1'));
  global.window.HesabyarVault.flush=async()=>{};
  const result=await api.verifyRecoveryAfterRestore({backupRestored:true});
  assert.equal(result.verified,true);
  assert.equal(api.getRecoveryStatus().required,false);
  assert.equal(storage.has('hesabyar_business_recovery_required_v1'),false);
 }finally{global.window.HesabyarVault.flush=originalFlush}
});


function centralPostingFingerprint(input,api){
 const stable=value=>Array.isArray(value)?'['+value.map(stable).join(',')+']':value&&typeof value==='object'?'{'+Object.keys(value).sort().map(k=>JSON.stringify(k)+':'+stable(value[k])).join(',')+'}':JSON.stringify(value);
 const dimensions=api.normalizeDimensions({costCenterId:input.costCenterId||null,projectId:input.projectId||null});
 const lines=input.lines.map(line=>{const row={accountCode:String(line.accountCode),debit:Number(line.debit||0),credit:Number(line.credit||0)};const d=api.normalizeDimensions({costCenterId:line.costCenterId??dimensions.costCenterId,projectId:line.projectId??dimensions.projectId});if(d.costCenterId)row.costCenterId=d.costCenterId;if(d.projectId)row.projectId=d.projectId;return row});
 const debit=lines.reduce((sum,line)=>sum+line.debit,0),credit=lines.reduce((sum,line)=>sum+line.credit,0);
 const canonical={operationId:input.posting.operationId.trim(),source:input.posting.source.trim(),sourceId:input.posting.sourceId.trim(),occurredOn:input.date,description:String(input.description||'').trim(),dimensions,lines,debit,credit};
 return {key:stable([canonical.source,canonical.sourceId,canonical.operationId]),fingerprint:stable(canonical)};
}
test('central financial posting commits through atomic business persistence and validates dimensions',async()=>{
 const api=global.window.HesabyarBusiness,center=api.createCostCenter({name:'مرکز هزینه ثبت متمرکز'}),project=api.createProject({name:'پروژه ثبت متمرکز',costCenterId:center.id});
 const key='test-central-op-1',input={id:'central-0001',date:'2026-12-15',ref:'GL-CENTRAL-1',description:'سند متمرکز آزمایشی',sourceKey:'financial-posting:'+key,costCenterId:center.id,projectId:project.id,lines:[{accountCode:'1001',debit:100,credit:0},{accountCode:'4001',debit:0,credit:100}],posting:{version:1,key:'',fingerprint:'',operationId:'op-1',source:'test.sale',sourceId:'sale-1'}};
 const canonical=centralPostingFingerprint(input,api);input.posting.key=canonical.key;input.sourceKey='financial-posting:'+canonical.key;input.posting.fingerprint=canonical.fingerprint;
 const result=await api.commitExternalVoucher(input);
 assert.equal(result.status,'posted');
 const saved=global.journalEntries.find(x=>x.sourceKey===input.sourceKey);
 assert.ok(saved);
 assert.equal(saved.costCenterId,center.id);
 assert.equal(saved.projectId,project.id);
 assert.equal(saved.lines[0].costCenterId,center.id);
 assert.equal(saved.lines[0].projectId,project.id);
 assert.equal(saved.lines.reduce((n,x)=>n+x.debit,0),saved.lines.reduce((n,x)=>n+x.credit,0));
 const duplicate=await api.commitExternalVoucher(input);
 assert.equal(duplicate.status,'already_posted');
 assert.equal(global.journalEntries.filter(x=>x.sourceKey===input.sourceKey).length,1);
 await assert.rejects(api.commitExternalVoucher({...input,posting:{...input.posting,fingerprint:'different'}}),/اثر انگشت/);
});

test('central financial posting rejects payload tampering and mismatched idempotency keys',async()=>{
 const api=global.window.HesabyarBusiness;
 const input={id:'central-tamper-01',date:'2026-12-15',description:'سند برای آزمون اثرانگشت',sourceKey:'',lines:[{accountCode:'1001',debit:75,credit:0},{accountCode:'4001',debit:0,credit:75}],posting:{version:1,key:'',fingerprint:'',operationId:'op-tamper',source:'test.sale',sourceId:'sale-tamper'}};
 const canonical=centralPostingFingerprint(input,api);input.posting.key=canonical.key;input.sourceKey='financial-posting:'+canonical.key;input.posting.fingerprint=canonical.fingerprint;
 await assert.rejects(api.commitExternalVoucher({...input,description:'شرح دست‌کاری‌شده'}),/اثر انگشت/);
 await assert.rejects(api.commitExternalVoucher({...input,posting:{...input.posting,key:'wrong-key'}}),/کلید یکتای سند/);
 assert.equal(global.journalEntries.some(x=>x.sourceKey===input.sourceKey),false);
});
test('central financial posting restores the prior journal when durable vault flush fails',async()=>{
 const api=global.window.HesabyarBusiness,key='test-central-flush-failure',input={id:'central-0002',date:'2026-12-15',description:'سند متمرکز با خطای ذخیره',sourceKey:'financial-posting:'+key,lines:[{accountCode:'1001',debit:200,credit:0},{accountCode:'4001',debit:0,credit:200}],posting:{version:1,key:'',fingerprint:'',operationId:'op-2',source:'test.sale',sourceId:'sale-2'}};
 const canonical=centralPostingFingerprint(input,api);input.posting.key=canonical.key;input.sourceKey='financial-posting:'+canonical.key;input.posting.fingerprint=canonical.fingerprint;
 const before=global.journalEntries.slice(),originalFlush=global.window.HesabyarVault.flush;let calls=0;
 global.window.HesabyarVault.flush=async()=>{calls++;if(calls===1)throw Error('temporary central vault failure')};
 try{
  await assert.rejects(api.commitExternalVoucher(input),/temporary central vault failure/);
  assert.equal(calls,2);
  assert.deepEqual(global.journalEntries,before);
  assert.equal(global.journalEntries.some(x=>x.sourceKey===input.sourceKey),false);
 }finally{global.window.HesabyarVault.flush=originalFlush}
});


test('central financial posting locks writes when both vault flush and rollback flush fail',async()=>{
 const api=global.window.HesabyarBusiness,key='test-central-persistent-flush-failure',input={id:'central-0003',date:'2026-12-15',description:'سند متمرکز با خطای پایدار ذخیره',sourceKey:'financial-posting:'+key,lines:[{accountCode:'1001',debit:300,credit:0},{accountCode:'4001',debit:0,credit:300}],posting:{version:1,key:'',fingerprint:'',operationId:'op-3',source:'test.sale',sourceId:'sale-3'}};
 const canonical=centralPostingFingerprint(input,api);input.posting.key=canonical.key;input.sourceKey='financial-posting:'+canonical.key;input.posting.fingerprint=canonical.fingerprint;
 const before=global.journalEntries.slice(),originalFlush=global.window.HesabyarVault.flush;
 global.window.HesabyarVault.flush=async()=>{throw Error('persistent central vault failure')};
 try{
  await assert.rejects(api.commitExternalVoucher(input),error=>error.code==='HESABYAR_RECOVERY_REQUIRED');
  assert.equal(api.getRecoveryStatus().required,true);
  assert.deepEqual(global.journalEntries,before);
  assert.throws(()=>api.createParty({name:'ثبت مسدود پس از خطای خزانه',type:'customer'}),/ثبت عملیات مالی متوقف است/);
 }finally{global.window.HesabyarVault.flush=originalFlush}
});

test('durable invoice transaction restores stock, invoice, voucher and storage after vault flush failure',async()=>{
 const api=global.window.HesabyarBusiness;if(api.getRecoveryStatus().required)await api.verifyRecoveryAfterRestore({backupRestored:true});const customer=api.createParty({name:'مشتری تراکنش پایدار',type:'customer'}),warehouse=api.createWarehouse({name:'انبار تراکنش پایدار'}),good=api.createGood({name:'کالای تراکنش پایدار',kind:'goods',unit:'عدد',price:200,cost:100,taxRate:0,initialQty:5,warehouseId:warehouse.id});
 const keys=['hesabyar_business_parties_v1','hesabyar_business_goods_v1','hesabyar_business_warehouses_v1','hesabyar_business_invoices_v1','hesabyar_business_stock_ledger_v1','hesabyar_business_payments_v1','hesabyar_business_transfers_v1','hesabyar_business_adjustments_v1','hesabyar_business_bank_accounts_v1','hesabyar_business_cheques_v1','hesabyar_business_recipes_v1','hesabyar_business_productions_v1','hesabyar_business_branches_v1','hesabyar_business_employees_v1','hesabyar_business_payroll_v1','hesabyar_business_installments_v1','hesabyar_business_reconciliations_v1','hesabyar_business_audit_events_v1','hesabyar_business_cost_centers_v1','hesabyar_business_projects_v1','hesabyar_business_serials_v1','hesabyar_chart_accounts_v1','hesabyar_journal_entries_v1'];
 const before=new Map(keys.map(key=>[key,storage.get(key)??null])),journalBefore=global.journalEntries.map(x=>JSON.stringify(x)),invoiceCount=JSON.parse(storage.get('hesabyar_business_invoices_v1')||'[]').length,stockBefore=api.stockBalance(good.id,warehouse.id),originalFlush=global.window.HesabyarVault.flush;let calls=0;
 global.window.HesabyarVault.flush=async()=>{calls++;if(calls===1)throw Error('temporary invoice vault failure')};
 try{
  await assert.rejects(api.postInvoiceDurable({type:'sale',date:'1405/09/24',partyId:customer.id,warehouseId:warehouse.id,paid:0,lines:[{goodsId:good.id,quantity:2,unitPrice:200,discount:0}]}),/temporary invoice vault failure/);
  assert.equal(calls,2);
  for(const key of keys)assert.equal(storage.get(key)??null,before.get(key),key);
  assert.equal(api.stockBalance(good.id,warehouse.id),stockBefore);
  assert.deepEqual(global.journalEntries.map(x=>JSON.stringify(x)),journalBefore);
  assert.equal(JSON.parse(storage.get('hesabyar_business_invoices_v1')||'[]').length,invoiceCount);
  global.window.HesabyarVault.flush=async()=>{};
  const saved=await api.postInvoiceDurable({type:'sale',date:'1405/09/24',partyId:customer.id,warehouseId:warehouse.id,paid:0,lines:[{goodsId:good.id,quantity:1,unitPrice:200,discount:0}]});
  assert.equal(saved.total,200);
  assert.equal(api.stockBalance(good.id,warehouse.id),stockBefore-1);
 }finally{global.window.HesabyarVault.flush=originalFlush}
});

test('durable invoice settlement restores receivable, payment and voucher when vault flush fails',async()=>{
 const api=global.window.HesabyarBusiness,customer=api.createParty({name:'مشتری تسویه پایدار',type:'customer'}),warehouse=api.createWarehouse({name:'انبار تسویه پایدار'}),good=api.createGood({name:'کالای تسویه پایدار',kind:'goods',unit:'عدد',price:250,cost:100,taxRate:0,initialQty:4,warehouseId:warehouse.id});
 const invoice=api.postInvoice({type:'sale',date:'1405/09/24',partyId:customer.id,warehouseId:warehouse.id,paid:0,lines:[{goodsId:good.id,quantity:2,unitPrice:250,discount:0}]});
 const storedInvoices=JSON.parse(storage.get('hesabyar_business_invoices_v1')),storedPayments=storage.get('hesabyar_business_payments_v1')??null,journalBefore=global.journalEntries.map(x=>JSON.stringify(x)),originalFlush=global.window.HesabyarVault.flush;let calls=0;
 global.window.HesabyarVault.flush=async()=>{calls++;if(calls===1)throw Error('temporary settlement vault failure')};
 try{
  await assert.rejects(api.settleInvoiceDurable(invoice.id,200,'1001','1405/09/24'),/temporary settlement vault failure/);
  assert.equal(calls,2);
  assert.equal(JSON.parse(storage.get('hesabyar_business_invoices_v1')).find(x=>x.id===invoice.id).due,invoice.total);
  assert.equal(storage.get('hesabyar_business_payments_v1')??null,storedPayments);
  assert.deepEqual(global.journalEntries.map(x=>JSON.stringify(x)),journalBefore);
  assert.deepEqual(JSON.parse(storage.get('hesabyar_business_invoices_v1')),storedInvoices);
 }finally{global.window.HesabyarVault.flush=originalFlush}
});

test('durable invoice transaction locks financial writes when vault rollback flush also fails',async()=>{
 const api=global.window.HesabyarBusiness,customer=api.createParty({name:'مشتری قفل تراکنش پایدار',type:'customer'}),warehouse=api.createWarehouse({name:'انبار قفل تراکنش پایدار'}),good=api.createGood({name:'کالای قفل تراکنش پایدار',kind:'goods',unit:'عدد',price:300,cost:150,taxRate:0,initialQty:3,warehouseId:warehouse.id});
 const before=api.stockBalance(good.id,warehouse.id),invoiceCount=JSON.parse(storage.get('hesabyar_business_invoices_v1')||'[]').length,originalFlush=global.window.HesabyarVault.flush;
 global.window.HesabyarVault.flush=async()=>{throw Error('persistent invoice vault failure')};
 try{
  await assert.rejects(api.postInvoiceDurable({type:'sale',date:'1405/09/24',partyId:customer.id,warehouseId:warehouse.id,paid:0,lines:[{goodsId:good.id,quantity:1,unitPrice:300,discount:0}]}),error=>error.code==='HESABYAR_RECOVERY_REQUIRED');
  assert.equal(api.getRecoveryStatus().required,true);
  assert.equal(api.stockBalance(good.id,warehouse.id),before);
  assert.equal(JSON.parse(storage.get('hesabyar_business_invoices_v1')||'[]').length,invoiceCount);
  assert.throws(()=>api.createParty({name:'ثبت پس از قفل تراکنش',type:'customer'}),/ثبت عملیات مالی متوقف است/);
 }finally{global.window.HesabyarVault.flush=originalFlush}
});


test('durable payroll, production and cheque operations roll back all records when vault flush fails',async()=>{
 const api=global.window.HesabyarBusiness;
 if(api.getRecoveryStatus().required)await api.verifyRecoveryAfterRestore({backupRestored:true});
 const employee=api.createEmployee({name:'کارمند آزمون دوام',baseSalary:500000});
 const warehouse=api.createWarehouse({name:'انبار آزمون دوام'});
 const material=api.createGood({name:'ماده اولیه آزمون دوام',kind:'goods',unit:'عدد',price:100,cost:40,taxRate:0,initialQty:10,warehouseId:warehouse.id});
 const product=api.createGood({name:'محصول آزمون دوام',kind:'goods',unit:'عدد',price:200,cost:0,taxRate:0,initialQty:0,warehouseId:warehouse.id});
 const recipe=api.createRecipe({name:'فرمول آزمون دوام',outputGoodId:product.id,outputQuantity:1,inputs:[{goodsId:material.id,quantity:2}]});
 const party=api.createParty({name:'طرف حساب آزمون دوام',type:'customer'});
 const originalFlush=global.window.HesabyarVault.flush;
 async function rejectFlushOnce(action,message){
  let calls=0;global.window.HesabyarVault.flush=async()=>{calls++;if(calls===1)throw Error(message)};
  try{await assert.rejects(action(),new RegExp(message));assert.equal(calls,2)}finally{global.window.HesabyarVault.flush=originalFlush}
 }
 const journalBefore=()=>global.journalEntries.map(x=>JSON.stringify(x));
 const payrollBefore=storage.get('hesabyar_business_payroll_v1')??null,journalPayroll=journalBefore();
 await rejectFlushOnce(()=>api.postPayrollDurable({employeeId:employee.id,period:'2026-12',date:'2026-12-20',base:500000}), 'payroll vault flush failure');
 assert.equal(storage.get('hesabyar_business_payroll_v1')??null,payrollBefore);
 assert.deepEqual(journalBefore(),journalPayroll);

 const stockBefore=api.stockBalance(material.id,warehouse.id),productionBefore=storage.get('hesabyar_business_productions_v1')??null,journalProduction=journalBefore();
 await rejectFlushOnce(()=>api.runProductionDurable({recipeId:recipe.id,batchCount:1,warehouseId:warehouse.id,date:'1405/09/30'}), 'production vault flush failure');
 assert.equal(api.stockBalance(material.id,warehouse.id),stockBefore);
 assert.equal(storage.get('hesabyar_business_productions_v1')??null,productionBefore);
 assert.deepEqual(journalBefore(),journalProduction);

 const chequeBefore=storage.get('hesabyar_business_cheques_v1')??null,journalCheque=journalBefore();
 await rejectFlushOnce(async function(){ return api.registerChequeDurable({direction:"received",number:"DURABLE-CHEQUE-01",bankName:"بانک آزمون دوام",partyId:party.id,amount:10000,issueDate:"1405/09/30",dueDate:"1405/10/30"}); }, "cheque vault flush failure");
 assert.equal(storage.get('hesabyar_business_cheques_v1')??null,chequeBefore);
 assert.deepEqual(journalBefore(),journalCheque);
});

test('financial forms use durable persistence for cheque registration and installment scheduling',()=>{
 const source=fs.readFileSync(path.join(__dirname,'..','business-operations.js'),'utf8');
 assert.ok(source.includes("$('bizChequeForm').onsubmit=async e=>{e.preventDefault();try{await registerChequeDurable("), 'cheque registration form must await the durable transaction wrapper');
 assert.ok(source.includes("$('bizInstallmentForm').onsubmit=async e=>{e.preventDefault();try{const rows=await scheduleInstallmentsDurable("), 'installment scheduling form must await the durable transaction wrapper');
 assert.ok(source.includes("function scheduleInstallmentsDurable(...args){return runDurableBusinessTransaction(()=>scheduleInstallments(...args))}"), 'installment scheduling must use the same rollback and vault-flush protection');
});

 
test('selling all stock preserves exact weighted-average cost in the inventory ledger',()=>{
 const api=global.window.HesabyarBusiness;
 const supplier=api.createParty({name:'تأمین‌کننده آزمون بهای میانگین',type:'supplier'});
 const warehouse=api.createWarehouse({name:'انبار آزمون بهای میانگین'});
 const item=api.createGood({name:'کالای بهای کسری',kind:'goods',unit:'عدد',price:1500,cost:0,taxRate:0,initialQty:0,warehouseId:warehouse.id});
 const purchase=api.postInvoice({type:'purchase',date:'1405/09/24',partyId:supplier.id,warehouseId:warehouse.id,paid:0,lines:[{goodsId:item.id,quantity:3,unitPrice:1000,discount:2000}]});
 assert.equal(purchase.net,1000);
 assert.equal(api.stockBalance(item.id,warehouse.id),3);
 const purchaseVoucher=global.journalEntries.find(x=>x.sourceKey==='business:invoice:'+purchase.id);
 assert.equal(purchaseVoucher.lines.find(x=>x.accountCode==='1301').debit,1000);
 const customer=api.createParty({name:'مشتری آزمون بهای میانگین',type:'customer'});
 const sale=api.postInvoice({type:'sale',date:'1405/09/24',partyId:customer.id,warehouseId:warehouse.id,paid:0,lines:[{goodsId:item.id,quantity:3,unitPrice:1500,discount:0}]});
 assert.equal(api.stockBalance(item.id,warehouse.id),0);
 const saleVoucher=global.journalEntries.find(x=>x.sourceKey==='business:invoice:'+sale.id);
 assert.equal(saleVoucher.lines.find(x=>x.accountCode==='1301').credit,1000);
 assert.equal(saleVoucher.lines.find(x=>x.accountCode==='5102').debit,1000);
});

test('partial sales allocate cumulative inventory rounding without leaving a ledger residual',()=>{
 const api=global.window.HesabyarBusiness;
 const supplier=api.createParty({name:'تأمین‌کننده آزمون گردکردن تجمعی',type:'supplier'});
 const warehouse=api.createWarehouse({name:'انبار آزمون گردکردن تجمعی'});
 const item=api.createGood({name:'کالای بهای کسری مرحله‌ای',kind:'goods',unit:'عدد',price:1500,cost:0,taxRate:0,initialQty:0,warehouseId:warehouse.id});
 const purchase=api.postInvoice({type:'purchase',date:'1405/09/24',partyId:supplier.id,warehouseId:warehouse.id,paid:0,lines:[{goodsId:item.id,quantity:3,unitPrice:1000,discount:2000}]});
 assert.equal(purchase.net,1000);
 const customer=api.createParty({name:'مشتری آزمون گردکردن تجمعی',type:'customer'});
 const sales=[];
 for(let i=0;i<3;i++) sales.push(api.postInvoice({type:'sale',date:'1405/09/24',partyId:customer.id,warehouseId:warehouse.id,paid:0,lines:[{goodsId:item.id,quantity:1,unitPrice:1500,discount:0}]}));
 assert.equal(api.stockBalance(item.id,warehouse.id),0);
 const vouchers=global.journalEntries.filter(x=>sales.some(sale=>x.sourceKey==='business:invoice:'+sale.id));
 assert.equal(vouchers.reduce((n,v)=>n+v.lines.filter(x=>x.accountCode==='1301').reduce((m,x)=>m+x.credit,0),0),1000);
 assert.equal(vouchers.reduce((n,v)=>n+v.lines.filter(x=>x.accountCode==='5102').reduce((m,x)=>m+x.debit,0),0),1000);
});

test('branch dimensions are validated and inherited by central voucher headers and lines',()=>{
 const business=global.window.HesabyarBusiness;
 const branch=business.createBranch({name:'شعبه آزمون ابعاد',code:'BR-DIM-01'});
 assert.equal(business.normalizeDimensions({branchId:branch.id}).branchId,branch.id);
 const voucher=core.makeVoucher({voucherId:'branch-voucher-1',date:'2026-12-22',description:'سند شعبه',branchId:branch.id,sourceKey:'test:branch',lines:[
  {accountCode:'1001',debit:100,credit:0},
  {accountCode:'4001',debit:0,credit:100}
 ]});
 assert.equal(voucher.branchId,branch.id);
 assert.ok(voucher.lines.every(line=>line.branchId===branch.id));
 assert.throws(()=>core.makeVoucher({voucherId:'branch-voucher-2',date:'2026-12-22',description:'شعبه نامعتبر',branchId:'missing-branch',sourceKey:'test:branch-invalid',lines:[
  {accountCode:'1001',debit:100,credit:0},
  {accountCode:'4001',debit:0,credit:100}
 ]}),/شعبه/);
});

test('branch dimension follows invoice, settlement, installment and payroll vouchers',()=>{
 const api=global.window.HesabyarBusiness;
 const branch=api.createBranch({name:'شعبه گردش عملیاتی',code:'BR-OPS-01'});
 const warehouse=api.createWarehouse({name:'انبار شعبه',branchId:branch.id});
 const customer=api.createParty({name:'مشتری شعبه',type:'customer'});
 const good=api.createGood({name:'کالای شعبه',kind:'goods',unit:'عدد',price:100,cost:40,taxRate:0,initialQty:5,warehouseId:warehouse.id});
 const invoice=api.postInvoice({type:'sale',date:'1405/09/24',partyId:customer.id,warehouseId:warehouse.id,paid:0,lines:[{goodsId:good.id,quantity:1,unitPrice:100}]});
 const invoiceVoucher=global.journalEntries.find(x=>x.sourceKey==='business:invoice:'+invoice.id);
 assert.equal(invoice.branchId,branch.id);
 assert.equal(invoiceVoucher.branchId,branch.id);
 assert.ok(invoiceVoucher.lines.every(line=>line.branchId===branch.id));
 const schedule=api.scheduleInstallments(invoice.id,2,'1405/10/01',30);
 const installmentSettlement=api.settleInstallment(schedule[0].id,'1001','1405/10/01');
 const installmentVoucher=global.journalEntries.find(x=>x.sourceKey==='business:installment:'+installmentSettlement.payment.id);
 assert.equal(installmentVoucher.branchId,branch.id);
 assert.ok(installmentVoucher.lines.every(line=>line.branchId===branch.id));
 const invoiceSettlement=api.settleInvoice(invoice.id,50,'1001','1405/10/02');
 const settlement=global.journalEntries.find(x=>x.sourceKey==='business:settlement:'+invoiceSettlement.id);
 assert.equal(settlement.branchId,branch.id);
 assert.ok(settlement.lines.every(line=>line.branchId===branch.id));
 const employee=api.createEmployee({name:'کارمند شعبه',code:'EMP-BR-01',baseSalary:500,branchId:branch.id});
 const payroll=api.postPayroll({employeeId:employee.id,period:'2026-12',date:'2026-12-22'});
 const payrollVoucher=global.journalEntries.find(x=>x.sourceKey==='business:payroll:'+payroll.id);
 assert.equal(payrollVoucher.branchId,branch.id);
 assert.ok(payrollVoucher.lines.every(line=>line.branchId===branch.id));
});


test('branch dimension follows opening inventory, stock adjustment, production and cheque lifecycle vouchers',()=>{
 const api=global.window.HesabyarBusiness;
 const branch=api.createBranch({name:'شعبه موجودی و چک',code:'BR-STOCK-01'});
 const center=api.createCostCenter({name:'مرکز هزینه آزمون چک',code:'CC-CHEQUE-01'});
 const project=api.createProject({name:'پروژه آزمون چک',code:'PR-CHEQUE-01',costCenterId:center.id});
 const warehouse=api.createWarehouse({name:'انبار شعبه موجودی',branchId:branch.id});
 const raw=api.createGood({name:'ماده اولیه شعبه',kind:'goods',unit:'عدد',price:100,cost:40,taxRate:0,initialQty:10,warehouseId:warehouse.id});
 const opening=global.journalEntries.find(x=>x.sourceKey==='business:opening:'+raw.id);
 assert.equal(opening.branchId,branch.id);
 assert.ok(opening.lines.every(line=>line.branchId===branch.id));
 const adjustment=api.adjustStock({goodsId:raw.id,warehouseId:warehouse.id,date:'1405/09/24',delta:1,reason:'تست شعبه'});
 const adjustmentVoucher=global.journalEntries.find(x=>x.sourceKey==='business:adjustment:'+adjustment.id);
 assert.equal(adjustmentVoucher.branchId,branch.id);
 assert.ok(adjustmentVoucher.lines.every(line=>line.branchId===branch.id));
 const output=api.createGood({name:'محصول ساخته‌شده شعبه',kind:'goods',unit:'عدد',price:200,cost:0,taxRate:0,initialQty:0,warehouseId:warehouse.id});
 const recipe=api.createRecipe({name:'فرمول شعبه',outputGoodId:output.id,outputQuantity:1,inputs:[{goodsId:raw.id,quantity:1}]});
 const production=api.runProduction({recipeId:recipe.id,warehouseId:warehouse.id,date:'1405/09/24',batchCount:1});
 const productionVoucher=global.journalEntries.find(x=>x.sourceKey==='business:production:'+production.id);
 assert.equal(production.branchId,branch.id);
 assert.equal(productionVoucher.branchId,branch.id);
 assert.ok(productionVoucher.lines.every(line=>line.branchId===branch.id));
 const customer=api.createParty({name:'مشتری چک شعبه',type:'customer'});
 const invoice=api.postInvoice({type:'sale',date:'1405/09/24',partyId:customer.id,warehouseId:warehouse.id,costCenterId:center.id,projectId:project.id,paid:0,lines:[{goodsId:raw.id,quantity:1,unitPrice:100}]});
 const cheque=api.registerCheque({direction:'received',number:'CHK-BR-01',bankName:'بانک آزمون',partyId:customer.id,amount:100,issueDate:'1405/09/24',dueDate:'1405/10/24',invoiceId:invoice.id});
 const chequeVoucher=global.journalEntries.find(x=>x.sourceKey==='business:cheque:'+cheque.id+':received');
 assert.equal(cheque.branchId,branch.id);
 assert.equal(cheque.costCenterId,center.id);
 assert.equal(cheque.projectId,project.id);
 assert.equal(chequeVoucher.branchId,branch.id);
 assert.equal(chequeVoucher.costCenterId,center.id);
 assert.equal(chequeVoucher.projectId,project.id);
 assert.ok(chequeVoucher.lines.every(line=>line.branchId===branch.id&&line.costCenterId===center.id&&line.projectId===project.id));
 api.transitionCheque(cheque.id,'bounced',{date:'1405/10/24'});
 const bouncedVoucher=global.journalEntries.find(x=>x.sourceKey==='business:cheque:'+cheque.id+':bounced');
 assert.equal(bouncedVoucher.branchId,branch.id);
 assert.equal(bouncedVoucher.costCenterId,center.id);
 assert.equal(bouncedVoucher.projectId,project.id);
 assert.ok(bouncedVoucher.lines.every(line=>line.branchId===branch.id&&line.costCenterId===center.id&&line.projectId===project.id));
});


test('cheque duplicate detection normalizes Persian digits, whitespace and bank casing',()=>{
 const api=global.window.HesabyarBusiness;
 const customer=api.createParty({name:'مشتری شماره چک نرمال',type:'customer'});
 api.registerCheque({direction:'received',number:'۱۲۳۴۵۶',bankName:'Bank Test',partyId:customer.id,amount:12000,issueDate:'1405/09/24',dueDate:'1405/10/24'});
 assert.throws(()=>api.registerCheque({direction:'received',number:' 123456 ',bankName:' bank   test ',partyId:customer.id,amount:12000,issueDate:'1405/09/24',dueDate:'1405/10/24'}),/قبلاً ثبت شده/);
});


test('industry navigation entries include blue icon tiles and preserve their targets',()=>{
 const source=fs.readFileSync(path.join(__dirname,'..','business-operations.js'),'utf8');
 assert.match(source,/b\.dataset\.target='businessSection';b\.innerHTML='<span class="nav-icon"><svg[^']+aria-hidden="true"[^']*><\/svg><\/span>فروش، خرید و انبار'/);
 assert.match(source,/restaurantNav\.dataset\.target='restaurantSection';restaurantNav\.innerHTML='<span class="nav-icon"><svg[^']+aria-hidden="true"[^']*><\/svg><\/span>رستوران و کافه'/);
 assert.match(source,/restaurantNav\.onclick=\(\)=>showPage\('restaurantSection'\)/);
 assert.match(source,/b\.onclick=\(\)=>showPage\('businessSection'\)/);
});


test('durable business idempotency returns original invoice and production records without repeating stock movements',()=>{
 const api=global.window.HesabyarBusiness;
 const customer=api.createParty({name:'مشتری تکرار امن',type:'customer'});
 const warehouse=api.createWarehouse({name:'انبار تکرار امن'});
 const raw=api.createGood({name:'ماده اولیه تکرار امن',kind:'goods',unit:'عدد',price:100,cost:40,taxRate:0,initialQty:10,warehouseId:warehouse.id});
 const invoiceInput={requestId:'idem-invoice-20261222-01',type:'sale',date:'1405/09/24',partyId:customer.id,warehouseId:warehouse.id,paid:0,lines:[{goodsId:raw.id,quantity:2,unitPrice:100,discount:0}]};
 const invoice=api.postInvoice(invoiceInput);
 const afterInvoice=api.stockBalance(raw.id,warehouse.id);
 const replay=api.postInvoice({...invoiceInput});
 assert.equal(replay.id,invoice.id);
 assert.equal(api.stockBalance(raw.id,warehouse.id),afterInvoice);
 assert.equal(JSON.parse(storage.get('hesabyar_business_invoices_v1')).filter(x=>x.requestKey==='invoice:idem-invoice-20261222-01').length,1);
 assert.throws(()=>api.postInvoice({...invoiceInput,lines:[{goodsId:raw.id,quantity:1,unitPrice:100,discount:0}]}),/اطلاعات متفاوت/);

 const output=api.createGood({name:'محصول خروجی تکرار امن',kind:'goods',unit:'عدد',price:200,cost:0,taxRate:0,initialQty:0,warehouseId:warehouse.id});
 const recipe=api.createRecipe({name:'فرمول تکرار امن',outputGoodId:output.id,outputQuantity:1,inputs:[{goodsId:raw.id,quantity:1}]});
 const productionInput={requestId:'idem-production-20261222-01',recipeId:recipe.id,warehouseId:warehouse.id,date:'1405/09/24',batchCount:1,overhead:0};
 const production=api.runProduction(productionInput);
 const rawAfterProduction=api.stockBalance(raw.id,warehouse.id),finishedAfterProduction=api.stockBalance(output.id,warehouse.id);
 const productionReplay=api.runProduction({...productionInput});
 assert.equal(productionReplay.id,production.id);
 assert.equal(api.stockBalance(raw.id,warehouse.id),rawAfterProduction);
 assert.equal(api.stockBalance(output.id,warehouse.id),finishedAfterProduction);
 assert.equal(JSON.parse(storage.get('hesabyar_business_productions_v1')).filter(x=>x.requestKey==='production:idem-production-20261222-01').length,1);
 assert.throws(()=>api.runProduction({...productionInput,batchCount:2}),/اطلاعات متفاوت/);
});

test('payroll and invoice settlement idempotency reject changed payloads and do not duplicate payments',()=>{
 const api=global.window.HesabyarBusiness;
 const customer=api.createParty({name:'مشتری تسویه تکرار امن',type:'customer'});
 const warehouse=api.createWarehouse({name:'انبار تسویه تکرار امن'});
 const good=api.createGood({name:'کالای تسویه تکرار امن',kind:'goods',unit:'عدد',price:100,cost:20,taxRate:0,initialQty:5,warehouseId:warehouse.id});
 const invoice=api.postInvoice({type:'sale',date:'1405/09/24',partyId:customer.id,warehouseId:warehouse.id,paid:0,lines:[{goodsId:good.id,quantity:1,unitPrice:100,discount:0}]});
 const settleInput={requestId:'idem-settlement-20261222-01',invoiceId:invoice.id,amount:40,cashCode:'1001',dateText:'1405/09/24'};
 const payment=api.settleInvoice(settleInput.invoiceId,settleInput.amount,settleInput.cashCode,settleInput.dateText,settleInput.requestId);
 const dueAfter=JSON.parse(storage.get('hesabyar_business_invoices_v1')).find(x=>x.id===invoice.id).due;
 const replay=api.settleInvoice(settleInput.invoiceId,settleInput.amount,settleInput.cashCode,settleInput.dateText,settleInput.requestId);
 assert.equal(replay.id,payment.id);
 assert.equal(JSON.parse(storage.get('hesabyar_business_invoices_v1')).find(x=>x.id===invoice.id).due,dueAfter);
 assert.equal(JSON.parse(storage.get('hesabyar_business_payments_v1')).filter(x=>x.requestKey==='invoice-settlement:idem-settlement-20261222-01').length,1);
 assert.throws(()=>api.settleInvoice(invoice.id,41,'1001','1405/09/24',settleInput.requestId),/اطلاعات متفاوت/);

 const employee=api.createEmployee({name:'کارمند حقوق تکرار امن',code:'IDEM-PAYROLL-01',baseSalary:500});
 const payrollInput={requestId:'idem-payroll-20261222-01',employeeId:employee.id,period:'2026-12',date:'2026-12-22',base:500,allowances:50,overtime:0,bonus:0,deductions:0};
 const payroll=api.postPayroll(payrollInput);
 const payrollReplay=api.postPayroll({...payrollInput});
 assert.equal(payrollReplay.id,payroll.id);
 assert.equal(JSON.parse(storage.get('hesabyar_business_payroll_v1')).filter(x=>x.requestKey==='payroll:idem-payroll-20261222-01').length,1);
 assert.throws(()=>api.postPayroll({...payrollInput,allowances:60}),/اطلاعات متفاوت/);
});

test('installment payment idempotency returns the original payment and rejects changed payloads',()=>{
 const api=global.window.HesabyarBusiness;
 const customer=api.createParty({name:'مشتری آزمون تکرار قسط',type:'customer'});
 const warehouse=api.createWarehouse({name:'انبار آزمون تکرار قسط'});
 const good=api.createGood({name:'کالای آزمون تکرار قسط',kind:'goods',unit:'عدد',price:200,cost:50,taxRate:0,initialQty:5,warehouseId:warehouse.id});
 const invoice=api.postInvoice({type:'sale',date:'1405/09/24',partyId:customer.id,warehouseId:warehouse.id,paid:0,lines:[{goodsId:good.id,quantity:2,unitPrice:100,discount:0}]});
 const plan=api.scheduleInstallments(invoice.id,2,'1405/09/25',30);
 const requestId='idem-installment-20261222-01';
 const first=api.settleInstallment(plan[0].id,'1001','1405/09/25',requestId);
 const dueAfter=JSON.parse(storage.get('hesabyar_business_invoices_v1')).find(x=>x.id===invoice.id).due;
 const replay=api.settleInstallment(plan[0].id,'1001','1405/09/25',requestId);
 assert.equal(replay.payment.id,first.payment.id);
 assert.equal(JSON.parse(storage.get('hesabyar_business_invoices_v1')).find(x=>x.id===invoice.id).due,dueAfter);
 assert.equal(JSON.parse(storage.get('hesabyar_business_payments_v1')).filter(x=>x.requestKey==='installment-payment:'+requestId).length,1);
 assert.throws(()=>api.settleInstallment(plan[0].id,'1001','1405/09/26',requestId),/اطلاعات متفاوت/);
});

test('restaurant terminal sales link to same-day positive bank deposit rows once, with audit and no voucher',()=>{
 const api=global.window.HesabyarBusiness;
 const bank=api.createBankAccount({name:'بانک واریز کارت‌خوان',kind:'bank',accountCode:'1031'});
 assert.ok(api.restaurantTerminalBankAccounts().some(x=>x.accountCode==='1031'&&x.kind==='bank'));
 const rows=api.importBankStatement(bank.accountCode,[{date:'1405/09/24',amount:60000,reference:'POS-A'},{date:'1405/09/24',amount:38500,reference:'POS-B'},{date:'1405/09/24',amount:-2000,reference:'FEE-POS'}]);
 const date=rows[0].date;
 const listed=api.restaurantTerminalBankRows(bank.accountCode,'1405/09/24','1405/09/24');
 assert.equal(listed.length,3);
 assert.ok(listed.every(x=>x.date===date&&x.terminalMatch===null));
 const vouchersBefore=global.journalEntries.length;
 const link=api.linkRestaurantTerminalBankRows({accountCode:bank.accountCode,businessDate:date,gross:100000,rowIds:[rows[0].id,rows[1].id,rows[0].id]});
 assert.equal(link.accountCode,'1031');
 assert.equal(link.businessDate,date);
 assert.deepEqual(link.rowIds,[rows[0].id,rows[1].id]);
 assert.equal(link.bankRows,2);
 assert.equal(link.net,98500);
 assert.equal(link.difference,1500);
 assert.equal(link.status,'net_below_gross');
 assert.equal(global.journalEntries.length,vouchersBefore,'linking is informational and must not post a voucher');
 const after=api.restaurantTerminalBankRows(bank.accountCode);
 const linked=after.filter(x=>x.terminalMatch);
 assert.deepEqual(linked.map(x=>x.id).sort(),[rows[0].id,rows[1].id].sort());
 for(const row of linked)assert.deepEqual({linkId:row.terminalMatch.linkId,businessDate:row.terminalMatch.businessDate,gross:row.terminalMatch.gross,net:row.terminalMatch.net,difference:row.terminalMatch.difference},{linkId:link.linkId,businessDate:date,gross:100000,net:98500,difference:1500});
 assert.equal(after.find(x=>x.id===rows[2].id).terminalMatch,null);
 const audit=api.bankReconciliationAuditLog(bank.accountCode).filter(x=>x.action==='bank-statement.restaurant-terminal-linked');
 assert.equal(audit.length,1);
 assert.equal(audit[0].details.linkId,link.linkId);
 assert.equal(audit[0].details.net,98500);
 // A row that is already linked, or a second link for the same account and day, is refused.
 assert.throws(()=>api.linkRestaurantTerminalBankRows({accountCode:bank.accountCode,businessDate:date,gross:100000,rowIds:[rows[0].id]}),/قبلاً به فروش کارت‌خوان متصل/);
 const extra=api.importBankStatement(bank.accountCode,[{date:'1405/09/24',amount:1500,reference:'POS-C'}]);
 assert.throws(()=>api.linkRestaurantTerminalBankRows({accountCode:bank.accountCode,businessDate:date,gross:1500,rowIds:[extra[0].id]}),/قبلاً به واریزی بانکی متصل/);
 assert.equal(api.bankReconciliationAuditLog(bank.accountCode).filter(x=>x.action==='bank-statement.restaurant-terminal-linked').length,1);
});

test('restaurant terminal bank link rejects foreign, misdated, negative and invalid selections without persisting',()=>{
 const api=global.window.HesabyarBusiness;
 const bank=api.createBankAccount({name:'بانک کارت‌خوان دوم',kind:'bank',accountCode:'1032'});
 const other=api.createBankAccount({name:'بانک دیگر',kind:'bank',accountCode:'1033'});
 const realJalaliToIso=global.jalaliToIso;
 let rows,later,foreign;
 try{
  global.jalaliToIso=v=>({'1405/09/24':'2026-12-15','1405/09/25':'2026-12-16'})[v]||realJalaliToIso(v);
  rows=api.importBankStatement(bank.accountCode,[{date:'1405/09/24',amount:50000,reference:'D1'},{date:'1405/09/24',amount:-700,reference:'D1-FEE'}]);
  later=api.importBankStatement(bank.accountCode,[{date:'1405/09/25',amount:20000,reference:'D2'}]);
  foreign=api.importBankStatement(other.accountCode,[{date:'1405/09/24',amount:50000,reference:'X1'}]);
  assert.deepEqual(api.restaurantTerminalBankRows(bank.accountCode,'1405/09/25','1405/09/25').map(x=>x.id),[later[0].id]);
  assert.equal(api.restaurantTerminalBankRows(bank.accountCode,'1405/09/24','1405/09/25').length,3);
  assert.throws(()=>api.restaurantTerminalBankRows(bank.accountCode,'1405/09/25','1405/09/24'),/بازه تاریخ/);
 }finally{global.jalaliToIso=realJalaliToIso}
 const day='2026-12-15';
 assert.throws(()=>api.restaurantTerminalBankRows('9999'),/حساب بانکی فعال/);
 assert.throws(()=>api.linkRestaurantTerminalBankRows({accountCode:'9999',businessDate:day,gross:50000,rowIds:[rows[0].id]}),/حساب بانکی فعال/);
 assert.throws(()=>api.linkRestaurantTerminalBankRows({accountCode:bank.accountCode,businessDate:day,gross:50000,rowIds:[foreign[0].id]}),/همین حساب بانکی و تاریخ/);
 assert.throws(()=>api.linkRestaurantTerminalBankRows({accountCode:bank.accountCode,businessDate:day,gross:50000,rowIds:[rows[0].id,later[0].id]}),/همین حساب بانکی و تاریخ/);
 assert.throws(()=>api.linkRestaurantTerminalBankRows({accountCode:bank.accountCode,businessDate:day,gross:50000,rowIds:['missing-row']}),/همین حساب بانکی و تاریخ/);
 assert.throws(()=>api.linkRestaurantTerminalBankRows({accountCode:bank.accountCode,businessDate:day,gross:50000,rowIds:[rows[0].id,rows[1].id]}),/ردیف‌های واریزی مثبت/);
 assert.throws(()=>api.linkRestaurantTerminalBankRows({accountCode:bank.accountCode,businessDate:day,gross:50000,rowIds:[]}),/یک تا ۱۰۰ ردیف/);
 assert.throws(()=>api.linkRestaurantTerminalBankRows({accountCode:bank.accountCode,businessDate:day,gross:0,rowIds:[rows[0].id]}),/فروش ناخالص معتبر نیست/);
 assert.throws(()=>api.linkRestaurantTerminalBankRows({accountCode:bank.accountCode,businessDate:day,gross:1.5,rowIds:[rows[0].id]}),/فروش ناخالص معتبر نیست/);
 assert.throws(()=>api.linkRestaurantTerminalBankRows({accountCode:bank.accountCode,businessDate:'2026-02-30',gross:50000,rowIds:[rows[0].id]}),/تاریخ کاری/);
 assert.ok(api.restaurantTerminalBankRows(bank.accountCode).every(x=>x.terminalMatch===null),'refused links leave every row unlinked');
 assert.equal(api.bankReconciliationAuditLog(bank.accountCode).filter(x=>x.action==='bank-statement.restaurant-terminal-linked').length,0);
 // A deposit above gross is reported as excess, not hidden.
 const ok=api.linkRestaurantTerminalBankRows({accountCode:bank.accountCode,businessDate:'2026-12-16',gross:19000,rowIds:[later[0].id]});
 assert.deepEqual({net:ok.net,difference:ok.difference,status:ok.status},{net:20000,difference:-1000,status:'net_above_gross'});
});
