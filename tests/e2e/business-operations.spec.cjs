const { test, expect } = require('@playwright/test');
const { startFinancialApp, openSection } = require('./financial-workflow-helpers.cjs');

test('DB11405 business workflows create balanced sales, stock and production records', async ({ page }) => {
  const pageErrors = await startFinancialApp(page);
  await openSection(page, 'businessSection');
  await expect(page.locator('#businessSection')).toBeVisible();
  await expect(page.locator('#businessSection')).toContainText('عملیات بازرگانی و انبارداری');

  // Master data: warehouse, customer, raw material and finished product.
  await page.locator('#bizWarehouseName').fill('انبار آزمون بازرگانی');
  await page.locator('#bizWarehouseCode').fill('E2E-WH');
  await page.locator('#bizWarehouseForm button[type="submit"]').click();
  await expect(page.locator('#bizWarehouseList')).toContainText('انبار آزمون بازرگانی');

  await page.locator('#bizPartyName').fill('مشتری آزمون حساب‌یار');
  await page.locator('#bizPartyType').selectOption('customer');
  await page.locator('#bizPartyForm button[type="submit"]').click();
  await expect(page.locator('#bizPartyList')).toContainText('مشتری آزمون حساب‌یار');

  await page.locator('#bizGoodName').fill('ماده اولیه آزمون');
  await page.locator('#bizGoodKind').selectOption('goods');
  await page.locator('#bizGoodUnit').fill('کیلو');
  await page.locator('#bizGoodPrice').fill('150');
  await page.locator('#bizGoodCost').fill('50');
  await page.locator('#bizGoodTax').fill('0');
  await page.locator('#bizGoodOpening').fill('20');
  await page.locator('#bizGoodWarehouse').selectOption({ label: 'انبار آزمون بازرگانی' });
  await page.locator('#bizGoodForm button[type="submit"]').click();
  await expect(page.locator('#bizGoodList')).toContainText('ماده اولیه آزمون');

  await page.locator('#bizGoodName').fill('محصول نهایی آزمون');
  await page.locator('#bizGoodKind').selectOption('goods');
  await page.locator('#bizGoodUnit').fill('عدد');
  await page.locator('#bizGoodPrice').fill('300');
  await page.locator('#bizGoodCost').fill('0');
  await page.locator('#bizGoodTax').fill('0');
  await page.locator('#bizGoodOpening').fill('0');
  await page.locator('#bizGoodForm button[type="submit"]').click();
  await expect(page.locator('#bizGoodList')).toContainText('محصول نهایی آزمون');

  // Sales invoice posts receivable, revenue, COGS and stock reduction together.
  await page.locator('#bizInvoiceType').selectOption('sale');
  await page.locator('#bizInvoiceParty').selectOption({ label: 'مشتری آزمون حساب‌یار' });
  await page.locator('#bizInvoiceWarehouse').selectOption({ label: 'انبار آزمون بازرگانی' });
  await page.locator('.biz-line-good').first().selectOption({ label: 'ماده اولیه آزمون' });
  await page.locator('.biz-line-qty').first().fill('2');
  await page.locator('#bizInvoicePaid').fill('100');
  await page.locator('#bizInvoiceForm button[type="submit"]').click();
  await expect(page.locator('#bizInvoiceList')).toContainText('B-000001');
  await expect(page.locator('#bizStockList')).toContainText('۱۸');

  // Partial settlement clears the invoice balance using the selected cash account.
  await page.evaluate(() => {
    const answers = ['200', '1001'];
    window.prompt = () => answers.shift() ?? null;
  });
  await page.locator('[data-biz-settle]').first().click();
  await expect(page.locator('#bizInvoiceList')).toContainText('تسویه کامل');

  // Define a production formula and run a batch using moving-average input cost.
  await page.locator('#bizRecipeName').fill('فرمول محصول نهایی آزمون');
  await page.locator('#bizRecipeOutput').selectOption({ label: 'محصول نهایی آزمون' });
  await page.locator('#bizRecipeOutputQty').fill('1');
  await page.locator('.biz-recipe-good').first().selectOption({ label: 'ماده اولیه آزمون' });
  await page.locator('.biz-recipe-qty').first().fill('2');
  await page.locator('#bizRecipeForm button[type="submit"]').click();
  await expect(page.locator('#bizProductionRecipe')).toContainText('فرمول محصول نهایی آزمون');

  await page.locator('#bizProductionRecipe').selectOption({ index: 1 });
  await page.locator('#bizProductionWarehouse').selectOption({ label: 'انبار آزمون بازرگانی' });
  await page.locator('#bizProductionBatches').fill('2');
  await page.locator('#bizProductionOverhead').fill('40');
  await page.locator('#bizProductionForm button[type="submit"]').click();
  await expect(page.locator('#bizProductionList')).toContainText('P-000001');
  await expect(page.locator('#bizStockList')).toContainText('۲');

  // Quick-sale POS uses the customer's price group and settles immediately.
  await page.locator('#bizQuickSaleParty').selectOption({ label: 'مشتری آزمون حساب‌یار' });
  await page.locator('#bizQuickSaleWarehouse').selectOption({ label: 'انبار آزمون بازرگانی' });
  await page.locator('.biz-quick-good').first().selectOption({ index: 1 });
  await page.locator('.biz-quick-qty').first().fill('1');
  await page.locator('#bizQuickSaleForm button[type="submit"]').click();
  await expect(page.locator('#bizQuickSaleList')).toContainText('B-000002');

  // The encrypted vault flush and browser reload must preserve the business ledgers.
  await page.evaluate(() => window.HesabyarVault.flush());
  await page.reload({ waitUntil: 'domcontentloaded' });
  await expect(page.locator('#quickAdd')).toBeVisible({ timeout: 45000 });
  await expect.poll(() => page.evaluate(() => !!window.HesabyarVault?.enabled), { timeout: 45000 }).toBe(true);
  await openSection(page, 'businessSection');
  await expect(page.locator('#bizInvoiceList')).toContainText('B-000001');
  await expect(page.locator('#bizProductionList')).toContainText('P-000001');
  await expect(page.locator('#bizQuickSaleList')).toContainText('B-000002');
  expect(pageErrors, 'browser runtime errors').toEqual([]);
});


test('installment and bank reconciliation workflows are connected to the business UI', async ({ page }) => {
  const pageErrors = await startFinancialApp(page);
  await openSection(page, 'businessSection');

  await page.locator('#bizWarehouseName').fill('انبار اقساط');
  await page.locator('#bizWarehouseForm button[type="submit"]').click();
  await page.locator('#bizPartyName').fill('مشتری اقساط');
  await page.locator('#bizPartyType').selectOption('customer');
  await page.locator('#bizPartyForm button[type="submit"]').click();
  await page.locator('#bizBankName').fill('بانک آزمون مغایرت');
  await page.locator('#bizBankCode').fill('1017');
  await page.locator('#bizBankForm button[type="submit"]').click();

  await page.locator('#bizGoodName').fill('کالای اقساط');
  await page.locator('#bizGoodKind').selectOption('goods');
  await page.locator('#bizGoodPrice').fill('100000');
  await page.locator('#bizGoodCost').fill('10000');
  await page.locator('#bizGoodOpening').fill('5');
  await page.locator('#bizGoodWarehouse').selectOption({ label: 'انبار اقساط' });
  await page.locator('#bizGoodForm button[type="submit"]').click();

  await page.locator('#bizInvoiceType').selectOption('sale');
  await page.locator('#bizInvoiceParty').selectOption({ label: 'مشتری اقساط' });
  await page.locator('#bizInvoiceWarehouse').selectOption({ label: 'انبار اقساط' });
  await page.locator('#bizInvoiceCash').selectOption('1017');
  await page.locator('.biz-line-good').first().selectOption({ label: 'کالای اقساط' });
  await page.locator('.biz-line-qty').first().fill('1');
  await page.locator('#bizInvoicePaid').fill('40000');
  await page.locator('#bizInvoiceForm button[type="submit"]').click();
  await expect(page.locator('#bizInvoiceList')).toContainText('مانده: ۶۰٬۰۰۰');

  const invoiceDate = await page.locator('#bizInvoiceDate').inputValue();
  await expect(page.locator('#bizInstallmentInvoice option')).toHaveCount(2);
  await page.locator('#bizInstallmentInvoice').selectOption({ index: 1 });
  await page.locator('#bizInstallmentCount').fill('2');
  await page.locator('#bizInstallmentDate').fill(invoiceDate);
  await page.locator('#bizInstallmentForm button[type="submit"]').click();
  await expect(page.locator('#bizInstallmentList')).toContainText('قسط');
  await expect(page.locator('[data-biz-installment]')).toHaveCount(2);

  await page.evaluate(() => { window.prompt = () => '1017'; });
  await page.locator('[data-biz-installment]').first().click();
  await expect(page.locator('#bizInvoiceList')).toContainText('مانده: ۳۰٬۰۰۰');

  await page.locator('#bizReconcileBank').selectOption('1017');
  await page.locator('#bizStatementRows').fill(invoiceDate + ',40000,E2E-REF,واریز اولیه');
  await page.locator('#bizReconcileForm button[type="submit"]').click();
  await expect(page.locator('#bizReconciliationList')).toContainText('1 تطبیق‌یافته');
  await expect(page.locator('#bizReconciliationList')).toContainText('0 نامنطبق');

  await page.evaluate(() => window.HesabyarVault.flush());
  await page.reload({ waitUntil: 'domcontentloaded' });
  await expect(page.locator('#quickAdd')).toBeVisible({ timeout: 45000 });
  await expect.poll(() => page.evaluate(() => !!window.HesabyarVault?.enabled), { timeout: 45000 }).toBe(true);
  await openSection(page, 'businessSection');
  await expect(page.locator('#bizInstallmentList')).toContainText('paid');
  await expect(page.locator('#bizReconciliationList')).toContainText('1 تطبیق‌یافته');
  expect(pageErrors, 'browser runtime errors').toEqual([]);
});


test('treasury UI exposes cheque return and reactivation lifecycle actions', async ({ page }) => {
  const pageErrors = await startFinancialApp(page);
  await openSection(page, 'businessSection');
  await page.locator('#bizPartyName').fill('مشتری چرخه چک');
  await page.locator('#bizPartyType').selectOption('customer');
  await page.locator('#bizPartyForm button[type="submit"]').click();

  await page.locator('#bizChequeDirection').selectOption('received');
  await page.locator('#bizChequeNumber').fill('E2E-RETURN-01');
  await page.locator('#bizChequeBank').fill('بانک آزمون');
  await page.locator('#bizChequeParty').selectOption({ label: 'مشتری چرخه چک' });
  await page.locator('#bizChequeAmount').fill('45000');
  await page.locator('#bizChequeForm button[type="submit"]').click();
  const returnedCheque = page.locator('#bizChequeList [data-status="returned"]').first();
  await expect(returnedCheque).toBeVisible();
  await returnedCheque.click();
  await expect(page.locator('#bizChequeList')).toContainText('عودت‌شده');

  await page.locator('#bizChequeNumber').fill('E2E-BOUNCE-02');
  await page.locator('#bizChequeBank').fill('بانک آزمون');
  await page.locator('#bizChequeParty').selectOption({ label: 'مشتری چرخه چک' });
  await page.locator('#bizChequeAmount').fill('45000');
  await page.locator('#bizChequeForm button[type="submit"]').click();
  await page.locator('#bizChequeList [data-status="bounced"]').last().click();
  await expect(page.locator('#bizChequeList')).toContainText('برگشتی');
  await page.locator('#bizChequeList [data-status="received"]').click();
  await expect(page.locator('#bizChequeList')).toContainText('دریافت‌شده');
  expect(pageErrors, 'browser runtime errors').toEqual([]);
});


test('barcode POS supports alternate units and posts stock in base quantities', async ({ page }) => {
  const pageErrors = await startFinancialApp(page);
  await openSection(page, 'businessSection');
  await page.locator('#bizWarehouseName').fill('انبار واحدهای جایگزین');
  await page.locator('#bizWarehouseForm button[type="submit"]').click();
  await page.locator('#bizPartyName').fill('مشتری واحدهای جایگزین');
  await page.locator('#bizPartyType').selectOption('customer');
  await page.locator('#bizPartyForm button[type="submit"]').click();
  await page.locator('#bizGoodName').fill('قهوه کیلویی');
  await page.locator('#bizGoodCode').fill('E2E-UNIT-BARCODE');
  await page.locator('#bizGoodUnit').fill('گرم');
  await page.locator('#bizGoodAltUnits').fill('کیلوگرم=1000');
  await page.locator('#bizGoodPrice').fill('2');
  await page.locator('#bizGoodCost').fill('1');
  await page.locator('#bizGoodOpening').fill('5000');
  await page.locator('#bizGoodWarehouse').selectOption({ label: 'انبار واحدهای جایگزین' });
  await page.locator('#bizGoodForm button[type="submit"]').click();
  await page.locator('#bizQuickSaleParty').selectOption({ label: 'مشتری واحدهای جایگزین' });
  await page.locator('#bizQuickSaleWarehouse').selectOption({ label: 'انبار واحدهای جایگزین' });
  await page.locator('#bizQuickScan').fill('E2E-UNIT-BARCODE');
  await page.locator('#bizQuickScan').press('Enter');
  await expect(page.locator('.biz-quick-good').first()).not.toHaveValue('');
  await page.locator('.biz-quick-unit').first().selectOption({ label: 'کیلوگرم' });
  await page.locator('.biz-quick-qty').first().fill('1');
  await expect(page.locator('.biz-quick-price').first()).toHaveValue('2000');
  await page.locator('#bizQuickSaleForm button[type="submit"]').click();
  await expect(page.locator('#bizQuickSaleList')).toContainText('مشتری واحدهای جایگزین');
  await expect(page.locator('#bizStockList')).toContainText('۴٬۰۰۰');
  await page.evaluate(() => window.HesabyarVault.flush());
  expect(pageErrors, 'browser runtime errors').toEqual([]);
});


test('quick sale applies customer-group quantity price tiers as quantity changes', async ({ page }) => {
  const pageErrors = await startFinancialApp(page);
  await openSection(page, 'businessSection');
  await page.locator('#bizWarehouseName').fill('انبار فروش پلکانی');await page.locator('#bizWarehouseForm button[type="submit"]').click();
  await page.locator('#bizPartyName').fill('مشتری عمده پلکانی');await page.locator('#bizPartyType').selectOption('customer');await page.locator('#bizPartyPriceGroup').selectOption('wholesale');await page.locator('#bizPartyForm button[type="submit"]').click();
  await page.locator('#bizGoodName').fill('کالای تخفیف حجمی');await page.locator('#bizGoodPrice').fill('1000');await page.locator('#bizGoodPriceWholesale').fill('900');await page.locator('#bizGoodPriceTiers').fill('wholesale:10=800;wholesale:20=700');await page.locator('#bizGoodOpening').fill('100');await page.locator('#bizGoodWarehouse').selectOption({ label: 'انبار فروش پلکانی' });await page.locator('#bizGoodForm button[type="submit"]').click();
  await page.locator('#bizQuickSaleParty').selectOption({ label: 'مشتری عمده پلکانی' });await page.locator('#bizQuickSaleWarehouse').selectOption({ label: 'انبار فروش پلکانی' });await page.locator('.biz-quick-good').first().selectOption({ label: 'سایر / کالای تخفیف حجمی' });
  await expect(page.locator('.biz-quick-price').first()).toHaveValue('900');await page.locator('.biz-quick-qty').first().fill('10');await expect(page.locator('.biz-quick-price').first()).toHaveValue('800');await page.locator('.biz-quick-qty').first().fill('20');await expect(page.locator('.biz-quick-price').first()).toHaveValue('700');
  await page.locator('#bizQuickSaleForm button[type="submit"]').click();await expect(page.locator('#bizQuickSaleList')).toContainText('مشتری عمده پلکانی');await page.evaluate(() => window.HesabyarVault.flush());expect(pageErrors, 'browser runtime errors').toEqual([]);
});



test('quick sale retry after reload preserves the original draft date', async ({ page }) => {
  const pageErrors = await startFinancialApp(page);
  await openSection(page, 'businessSection');
  await page.locator('#bizWarehouseName').fill('انبار تاریخ فروش سریع');
  await page.locator('#bizWarehouseForm button[type="submit"]').click();
  await page.locator('#bizPartyName').fill('مشتری تاریخ فروش سریع');
  await page.locator('#bizPartyType').selectOption('customer');
  await page.locator('#bizPartyForm button[type="submit"]').click();
  await page.locator('#bizGoodName').fill('کالای تاریخ فروش سریع');
  await page.locator('#bizGoodPrice').fill('1000');
  await page.locator('#bizGoodOpening').fill('10');
  await page.locator('#bizGoodWarehouse').selectOption({ label: 'انبار تاریخ فروش سریع' });
  await page.locator('#bizGoodForm button[type="submit"]').click();
  await page.locator('#bizQuickSaleParty').selectOption({ label: 'مشتری تاریخ فروش سریع' });
  await page.locator('#bizQuickSaleWarehouse').selectOption({ label: 'انبار تاریخ فروش سریع' });
  await page.locator('.biz-quick-good').first().selectOption({ label: 'سایر / کالای تاریخ فروش سریع' });
  await page.locator('.biz-quick-qty').first().fill('1');

  await page.evaluate(() => {
    window.__quickSaleRetryAlerts = [];
    window.alert = message => window.__quickSaleRetryAlerts.push(String(message));
    const flush = window.HesabyarVault.flush.bind(window.HesabyarVault);
    let fail = true;
    window.HesabyarVault.flush = async () => {
      if (fail) { fail = false; throw new Error('injected quick-sale vault flush failure'); }
      return flush();
    };
  });
  await page.locator('#bizQuickSaleForm button[type="submit"]').click();
  await expect.poll(() => page.evaluate(() => window.__quickSaleRetryAlerts.length)).toBe(1);
  const pending = await page.evaluate(() => ({
    date: sessionStorage.getItem('hesabyar_pending_business_date_v1:quick-sale')
  }));
  // Shared-draft posting uses the durable draft ID, not the legacy per-tab request ID.
  expect(pending.date).toBeTruthy();

  await page.reload({ waitUntil: 'domcontentloaded' });
  await openSection(page, 'businessSection');
  await page.evaluate(() => { window.todayJalali = () => '1405/10/02'; });
  await page.locator('#bizQuickSaleParty').selectOption({ label: 'مشتری تاریخ فروش سریع' });
  await page.locator('#bizQuickSaleWarehouse').selectOption({ label: 'انبار تاریخ فروش سریع' });
  await page.locator('.biz-quick-good').first().selectOption({ label: 'سایر / کالای تاریخ فروش سریع' });
  await page.locator('.biz-quick-qty').first().fill('1');
  await page.locator('#bizQuickSaleForm button[type="submit"]').click();
  await expect(page.locator('#bizQuickSaleList')).toContainText('مشتری تاریخ فروش سریع');
  const result = await page.evaluate(() => ({
    invoice: JSON.parse(localStorage.getItem('hesabyar_business_invoices_v1') || '[]'),
    stock: JSON.parse(localStorage.getItem('hesabyar_business_stock_ledger_v1') || '[]'),
    journal: JSON.parse(localStorage.getItem('hesabyar_journal_entries_v1') || '[]')
  }));
  expect(result.invoice).toHaveLength(1);
  const expectedDate = await page.evaluate(date => window.jalaliToIso(date), pending.date);
  expect(result.invoice[0].date).toBe(expectedDate);
  expect(result.stock.filter(row => row.invoiceId === result.invoice[0].id)).toHaveLength(1);
  expect(pageErrors, 'quick-sale retry must not create browser runtime errors').toEqual([]);
});

test('production UI keeps its pending request ID across reload after a vault flush failure', async ({ page }) => {
  const pageErrors = await startFinancialApp(page);
  await openSection(page, 'businessSection');

  await page.locator('#bizWarehouseName').fill('انبار آزمون تکرار تولید');
  await page.locator('#bizWarehouseForm button[type="submit"]').click();

  await page.locator('#bizGoodName').fill('ماده اولیه آزمون تکرار');
  await page.locator('#bizGoodKind').selectOption('goods');
  await page.locator('#bizGoodRole').selectOption('raw');
  await page.locator('#bizGoodPrice').fill('100');
  await page.locator('#bizGoodCost').fill('50');
  await page.locator('#bizGoodOpening').fill('10');
  await page.locator('#bizGoodWarehouse').selectOption({ label: 'انبار آزمون تکرار تولید' });
  await page.locator('#bizGoodForm button[type="submit"]').click();

  await page.locator('#bizGoodName').fill('محصول نهایی آزمون تکرار');
  await page.locator('#bizGoodKind').selectOption('goods');
  await page.locator('#bizGoodRole').selectOption('finished');
  await page.locator('#bizGoodPrice').fill('200');
  await page.locator('#bizGoodCost').fill('0');
  await page.locator('#bizGoodOpening').fill('0');
  await page.locator('#bizGoodWarehouse').selectOption({ label: 'انبار آزمون تکرار تولید' });
  await page.locator('#bizGoodForm button[type="submit"]').click();

  await page.locator('#bizRecipeName').fill('فرمول آزمون تکرار تولید');
  await page.locator('#bizRecipeOutput').selectOption({ label: 'محصول نهایی آزمون تکرار' });
  await page.locator('.biz-recipe-good').first().selectOption({ label: 'ماده اولیه آزمون تکرار' });
  await page.locator('.biz-recipe-qty').first().fill('2');
  await page.locator('#bizRecipeForm button[type="submit"]').click();

  await page.locator('#bizProductionRecipe').selectOption({ label: 'فرمول آزمون تکرار تولید · محصول نهایی آزمون تکرار' });
  await page.locator('#bizProductionBatches').fill('2');
  await page.locator('#bizProductionWarehouse').selectOption({ label: 'انبار آزمون تکرار تولید' });

  await page.evaluate(() => {
    window.__retryAlerts = [];
    window.alert = message => window.__retryAlerts.push(String(message));
    const realFlush = window.HesabyarVault.flush.bind(window.HesabyarVault);
    let fail = true;
    window.HesabyarVault.flush = async () => {
      if (fail) { fail = false; throw new Error('injected vault flush failure after production'); }
      return realFlush();
    };
  });

  await page.locator('#bizProductionForm button[type="submit"]').click();
  await expect.poll(() => page.evaluate(() => window.__retryAlerts.length)).toBe(1);
  const pendingBeforeReload = await page.evaluate(() => JSON.parse(sessionStorage.getItem('hesabyar_pending_business_request_v1:production') || 'null'));
  expect(pendingBeforeReload?.id).toBeTruthy();

  await page.reload({ waitUntil: 'domcontentloaded' });
  await expect(page.locator('#quickAdd')).toBeVisible({ timeout: 45000 });
  await expect.poll(() => page.evaluate(() => !!window.HesabyarVault?.enabled), { timeout: 45000 }).toBe(true);
  await openSection(page, 'businessSection');
  await page.locator('#bizProductionRecipe').selectOption({ label: 'فرمول آزمون تکرار تولید · محصول نهایی آزمون تکرار' });
  await page.locator('#bizProductionBatches').fill('2');
  await page.locator('#bizProductionWarehouse').selectOption({ label: 'انبار آزمون تکرار تولید' });
  await page.locator('#bizProductionForm button[type="submit"]').click();
  await expect(page.locator('#bizProductionList')).toContainText('P-000001');

  const result = await page.evaluate(() => ({
    productions: JSON.parse(localStorage.getItem('hesabyar_business_productions_v1') || '[]'),
    stock: JSON.parse(localStorage.getItem('hesabyar_business_stock_ledger_v1') || '[]'),
    journal: JSON.parse(localStorage.getItem('hesabyar_journal_entries_v1') || '[]')
  }));
  expect(result.productions.filter(row => row.number === 'P-000001')).toHaveLength(1);
  expect(result.stock.filter(row => row.productionId === result.productions[0].id)).toHaveLength(2);
  expect(result.journal.filter(row => row.sourceKey === 'business:production:' + result.productions[0].id)).toHaveLength(1);
  expect(pageErrors, 'production retry must not create browser runtime errors').toEqual([]);
});


test('production retry after a failed save accepts edited form as a new request', async ({ page }) => {
  const pageErrors = await startFinancialApp(page);
  await openSection(page, 'businessSection');
  await page.locator('#bizWarehouseName').fill('انبار تغییر فرم پس از خطا');
  await page.locator('#bizWarehouseForm button[type="submit"]').click();
  for (const item of [
    {name:'ماده اولیه تغییر فرم',role:'raw',price:'100',cost:'50',opening:'10'},
    {name:'محصول نهایی تغییر فرم',role:'finished',price:'200',cost:'0',opening:'0'}
  ]) {
    await page.locator('#bizGoodName').fill(item.name);
    await page.locator('#bizGoodKind').selectOption('goods');
    await page.locator('#bizGoodRole').selectOption(item.role);
    await page.locator('#bizGoodPrice').fill(item.price);
    await page.locator('#bizGoodCost').fill(item.cost);
    await page.locator('#bizGoodOpening').fill(item.opening);
    await page.locator('#bizGoodWarehouse').selectOption({label:'انبار تغییر فرم پس از خطا'});
    await page.locator('#bizGoodForm button[type="submit"]').click();
  }
  await page.locator('#bizRecipeName').fill('فرمول تغییر فرم پس از خطا');
  await page.locator('#bizRecipeOutput').selectOption({label:'محصول نهایی تغییر فرم'});
  await page.locator('.biz-recipe-good').first().selectOption({label:'ماده اولیه تغییر فرم'});
  await page.locator('.biz-recipe-qty').first().fill('2');
  await page.locator('#bizRecipeForm button[type="submit"]').click();
  await page.locator('#bizProductionRecipe').selectOption({label:'فرمول تغییر فرم پس از خطا · محصول نهایی تغییر فرم'});
  await page.locator('#bizProductionBatches').fill('2');
  await page.locator('#bizProductionWarehouse').selectOption({label:'انبار تغییر فرم پس از خطا'});
  await page.evaluate(() => {
    window.__changedRetryAlerts=[];
    window.alert=message=>window.__changedRetryAlerts.push(String(message));
    const flush=window.HesabyarVault.flush.bind(window.HesabyarVault);
    let fail=true;
    window.HesabyarVault.flush=async()=>{if(fail){fail=false;throw new Error('injected flush failure before edited retry')}return flush()};
  });
  await page.locator('#bizProductionForm button[type="submit"]').click();
  await expect.poll(()=>page.evaluate(()=>window.__changedRetryAlerts.length)).toBe(1);
  const first=await page.evaluate(()=>JSON.parse(sessionStorage.getItem('hesabyar_pending_business_request_v1:production')||'null'));
  expect(first?.id).toBeTruthy();
  await page.locator('#bizProductionBatches').fill('3');
  await page.locator('#bizProductionForm button[type="submit"]').click();
  await expect(page.locator('#bizProductionList')).toContainText('P-000001');
  const second=await page.evaluate(()=>({
    pending:JSON.parse(sessionStorage.getItem('hesabyar_pending_business_request_v1:production')||'null'),
    productions:JSON.parse(localStorage.getItem('hesabyar_business_productions_v1')||'[]'),
    stock:JSON.parse(localStorage.getItem('hesabyar_business_stock_ledger_v1')||'[]')
  }));
  expect(second.pending?.id).not.toBe(first.id);
  expect(second.productions).toHaveLength(1);
  expect(second.productions[0].batches).toBe(3);
  expect(second.stock.filter(row=>row.productionId===second.productions[0].id)).toHaveLength(2);
  expect(pageErrors,'edited retry must not create browser runtime errors').toEqual([]);
});

test('production submission aborts when session storage cannot persist its request ID', async ({ page }) => {
  const pageErrors = await startFinancialApp(page);
  await openSection(page, 'businessSection');
  await page.locator('#bizWarehouseName').fill('انبار خطای ذخیره شناسه');
  await page.locator('#bizWarehouseForm button[type="submit"]').click();
  for (const item of [
    {name:'ماده اولیه خطای ذخیره شناسه',role:'raw',opening:'10',cost:'50'},
    {name:'محصول نهایی خطای ذخیره شناسه',role:'finished',opening:'0',cost:'0'}
  ]) {
    await page.locator('#bizGoodName').fill(item.name);
    await page.locator('#bizGoodKind').selectOption('goods');
    await page.locator('#bizGoodRole').selectOption(item.role);
    await page.locator('#bizGoodPrice').fill('100');
    await page.locator('#bizGoodCost').fill(item.cost);
    await page.locator('#bizGoodOpening').fill(item.opening);
    await page.locator('#bizGoodWarehouse').selectOption({label:'انبار خطای ذخیره شناسه'});
    await page.locator('#bizGoodForm button[type="submit"]').click();
  }
  await page.locator('#bizRecipeName').fill('فرمول خطای ذخیره شناسه');
  await page.locator('#bizRecipeOutput').selectOption({label:'محصول نهایی خطای ذخیره شناسه'});
  await page.locator('.biz-recipe-good').first().selectOption({label:'ماده اولیه خطای ذخیره شناسه'});
  await page.locator('.biz-recipe-qty').first().fill('1');
  await page.locator('#bizRecipeForm button[type="submit"]').click();
  await page.locator('#bizProductionRecipe').selectOption({label:'فرمول خطای ذخیره شناسه · محصول نهایی خطای ذخیره شناسه'});
  await page.locator('#bizProductionBatches').fill('1');
  await page.locator('#bizProductionWarehouse').selectOption({label:'انبار خطای ذخیره شناسه'});
  await page.evaluate(() => {
    window.__storageFailureAlerts=[];
    window.alert=message=>window.__storageFailureAlerts.push(String(message));
    Object.defineProperty(Storage.prototype,'setItem',{configurable:true,value(){throw new DOMException('storage blocked','QuotaExceededError')}});
  });
  await page.locator('#bizProductionForm button[type="submit"]').click();
  await expect.poll(()=>page.evaluate(()=>window.__storageFailureAlerts.length)).toBe(1);
  await expect.poll(()=>page.evaluate(()=>JSON.parse(localStorage.getItem('hesabyar_business_productions_v1')||'[]').length)).toBe(0);
  const ledgers=await page.evaluate(()=>({
    stock:JSON.parse(localStorage.getItem('hesabyar_business_stock_ledger_v1')||'[]'),
    journal:JSON.parse(localStorage.getItem('hesabyar_journal_entries_v1')||'[]')
  }));
  expect(ledgers.stock).toHaveLength(1); // only the raw-material opening-balance row
  expect(ledgers.journal.filter(row=>String(row.sourceKey||'').includes('business:production:'))).toHaveLength(0);
  expect(pageErrors,'storage failure must not create browser runtime errors').toEqual([]);
});


test('shared business drafts persist in the encrypted vault and cannot be changed after posting', async ({ page }) => {
  const pageErrors = await startFinancialApp(page);
  const draft = await page.evaluate(async () => window.HesabyarBusiness.saveBusinessDraft('invoice', {
    type: 'sale',
    number: 'DRAFT-E2E-001',
    date: '1405/09/24',
    partyId: 'draft-customer',
    warehouseId: 'draft-warehouse',
    lines: [{ goodsId: 'draft-good', quantity: '2', unitPrice: '45000' }]
  }, 'draft-shared-e2e-001'));
  expect(draft.id).toBe('draft-shared-e2e-001');
  expect(draft.status).toBe('draft');
  expect(await page.evaluate(() => window.HesabyarVault.flush())).toBeUndefined();

  await page.reload({ waitUntil: 'domcontentloaded' });
  await expect(page.locator('#quickAdd')).toBeVisible({ timeout: 45000 });
  await expect.poll(() => page.evaluate(() => !!window.HesabyarBusiness && !!window.HesabyarVault?.enabled), { timeout: 45000 }).toBe(true);
  const restored = await page.evaluate(() => ({
    draft: window.HesabyarBusiness.getBusinessDraft('draft-shared-e2e-001'),
    list: window.HesabyarBusiness.listBusinessDrafts('invoice')
  }));
  expect(restored.draft.payload.number).toBe('DRAFT-E2E-001');
  expect(restored.list.some(x => x.id === 'draft-shared-e2e-001')).toBe(true);

  await page.evaluate(() => window.HesabyarBusiness.markBusinessDraftCommitted('draft-shared-e2e-001', 'invoice-e2e-001'));
  const rejected = await page.evaluate(async () => {
    try {
      await window.HesabyarBusiness.saveBusinessDraft('invoice', { number: 'CHANGED' }, 'draft-shared-e2e-001');
      return '';
    } catch (error) { return String(error.message || error); }
  });
  expect(rejected).toContain('قبلاً به سند قطعی');
  expect(pageErrors).toEqual([]);
});


test('two tabs posting the same saved invoice draft receive one shared document', async ({ page }) => {
  await startFinancialApp(page);
  await openSection(page, 'businessSection');

  await page.locator('#bizWarehouseName').fill('انبار پیش‌نویس مشترک');
  await page.locator('#bizWarehouseForm button[type="submit"]').click();
  await page.locator('#bizPartyName').fill('مشتری پیش‌نویس مشترک');
  await page.locator('#bizPartyType').selectOption('customer');
  await page.locator('#bizPartyForm button[type="submit"]').click();
  await page.locator('#bizGoodName').fill('کالای پیش‌نویس مشترک');
  await page.locator('#bizGoodKind').selectOption('goods');
  await page.locator('#bizGoodPrice').fill('125000');
  await page.locator('#bizGoodCost').fill('50000');
  await page.locator('#bizGoodOpening').fill('10');
  await page.locator('#bizGoodWarehouse').selectOption({ label: 'انبار پیش‌نویس مشترک' });
  await page.locator('#bizGoodForm button[type="submit"]').click();

  const draftId = 'shared-invoice-draft-e2e-01';
  await page.evaluate(id => {
    const partyId = document.querySelector('#bizInvoiceParty option:not([value=""])')?.value;
    const warehouseId = document.querySelector('#bizInvoiceWarehouse option:not([value=""])')?.value;
    const goodId = document.querySelector('#bizInvoiceLines .biz-line-good option:not([value=""])')?.value;
    return window.HesabyarBusiness.saveBusinessDraft('invoice', {
      type: 'sale',
      number: 'SHARED-E2E-001',
      date: document.querySelector('#bizInvoiceDate').value,
      partyId,
      warehouseId,
      paid: '0',
      cashCode: '1001',
      description: 'فاکتور پیش‌نویس مشترک',
      costCenterId: '',
      projectId: '',
      lines: [{ goodsId: goodId, unit: 'عدد', quantity: '1', unitPrice: '125000', discount: '0', serialNumbers: [] }]
    }, id).then(() => window.HesabyarVault.flush());
  }, draftId);

  const second = await page.context().newPage();
  await startFinancialApp(second);
  // Precondition for "one shared document": both tabs must hold the latest persisted vault
  // envelope. Opening the second tab must not re-seal an unchanged vault (that would leave the
  // first tab stale, so it fails closed whenever it wins the cross-tab lock first).
  const isCurrent = current => current.evaluate(() => window.HesabyarVault.assertCurrent().then(() => true, () => false));
  await expect.poll(() => isCurrent(page), { message: 'first tab must still be current after the second tab opens' }).toBe(true);
  await expect.poll(() => isCurrent(second), { message: 'second tab must be current before posting' }).toBe(true);
  const post = current => current.evaluate(id => window.HesabyarBusiness.postInvoiceFromSharedDraft(id), draftId);
  const results = await Promise.all([post(page), post(second)]);
  expect(results[0].id).toBe(results[1].id);
  expect(results[0].number).toBe('SHARED-E2E-001');

  await page.reload({ waitUntil: 'domcontentloaded' });
  await expect(page.locator('#quickAdd')).toBeVisible({ timeout: 45000 });
  await expect.poll(() => page.evaluate(() => !!window.HesabyarBusiness && !!window.HesabyarVault?.enabled), { timeout: 45000 }).toBe(true);
  const state = await page.evaluate(() => ({
    invoices: JSON.parse(localStorage.getItem('hesabyar_business_invoices_v1') || '[]'),
    draft: window.HesabyarBusiness.getBusinessDraft('shared-invoice-draft-e2e-01')
  }));
  expect(state.invoices.filter(x => x.number === 'SHARED-E2E-001')).toHaveLength(1);
  expect(state.draft.status).toBe('committed');
  expect(state.draft.documentId).toBe(results[0].id);
});


test('invoice form can save and load one shared draft in two tabs before posting', async ({ page }) => {
  await startFinancialApp(page);
  await openSection(page, 'businessSection');
  await page.locator('#bizWarehouseName').fill('انبار فرم پیش‌نویس');
  await page.locator('#bizWarehouseForm button[type="submit"]').click();
  await page.locator('#bizPartyName').fill('مشتری فرم پیش‌نویس');
  await page.locator('#bizPartyType').selectOption('customer');
  await page.locator('#bizPartyForm button[type="submit"]').click();
  await page.locator('#bizGoodName').fill('کالای فرم پیش‌نویس');
  await page.locator('#bizGoodKind').selectOption('goods');
  await page.locator('#bizGoodPrice').fill('88000');
  await page.locator('#bizGoodCost').fill('30000');
  await page.locator('#bizGoodOpening').fill('8');
  await page.locator('#bizGoodWarehouse').selectOption({ label: 'انبار فرم پیش‌نویس' });
  await page.locator('#bizGoodForm button[type="submit"]').click();

  await page.locator('#bizInvoiceType').selectOption('sale');
  await page.locator('#bizInvoiceParty').selectOption({ label: 'مشتری فرم پیش‌نویس' });
  await page.locator('#bizInvoiceWarehouse').selectOption({ label: 'انبار فرم پیش‌نویس' });
  await page.locator('.biz-line-good').first().selectOption({ label: 'کالای فرم پیش‌نویس' });
  await page.locator('.biz-line-qty').first().fill('1');
  await page.locator('#bizInvoiceNumber').fill('FORM-DRAFT-SHARED-01');
  await page.locator('#bizInvoiceForm [data-draft-save]').click();
  await expect(page.locator('#bizInvoiceDraftSelect')).not.toHaveValue('');
  const draftId = await page.locator('#bizInvoiceDraftSelect').inputValue();
  expect(draftId).toBeTruthy();

  const second = await page.context().newPage();
  await startFinancialApp(second);
  await page.evaluate(() => window.HesabyarBusiness.refreshFromVault());
  await openSection(second, 'businessSection');
  await second.locator('#bizInvoiceDraftSelect').focus();
  await second.locator('#bizInvoiceDraftSelect').selectOption(draftId);
  await second.locator('#bizInvoiceForm [data-draft-load]').click();
  await expect(second.locator('#bizInvoiceNumber')).toHaveValue('FORM-DRAFT-SHARED-01');

  await Promise.all([
    page.locator('#bizInvoiceForm button[type="submit"]').click(),
    second.locator('#bizInvoiceForm button[type="submit"]').click()
  ]);
  await expect(page.locator('#bizInvoiceList')).toContainText('FORM-DRAFT-SHARED-01');
  await expect(second.locator('#bizInvoiceList')).toContainText('FORM-DRAFT-SHARED-01');
  await page.reload({ waitUntil: 'domcontentloaded' });
  await expect(page.locator('#quickAdd')).toBeVisible({ timeout: 45000 });
  await expect.poll(() => page.evaluate(() => !!window.HesabyarBusiness && !!window.HesabyarVault?.enabled), { timeout: 45000 }).toBe(true);
  const count = await page.evaluate(() => JSON.parse(localStorage.getItem('hesabyar_business_invoices_v1') || '[]').filter(x => x.number === 'FORM-DRAFT-SHARED-01').length);
  expect(count).toBe(1);
});

test('recovering an already-persisted invoice also finalizes its shared draft', async ({ page }) => {
  await startFinancialApp(page);
  const draftId = 'draft-recovery-finalize-20270101';
  const payload = {
    type: 'sale',
    date: '1405/10/11',
    partyId: 'recovery-customer',
    warehouseId: 'recovery-warehouse',
    lines: [{ goodsId: 'recovery-good', quantity: 1, unitPrice: 1000 }]
  };
  const result = await page.evaluate(async input => {
    const draft = await window.HesabyarBusiness.saveBusinessDraft('invoice', input.payload, input.draftId);
    const operationPayload = { ...input.payload, requestId: 'draft-' + draft.id };
    const stable = value => {
      if (Array.isArray(value)) return value.map(stable);
      if (value && typeof value === 'object') {
        return Object.fromEntries(Object.keys(value).filter(key => key !== 'requestId' && key !== 'eventId').sort()
          .filter(key => value[key] !== undefined).map(key => [key, stable(value[key])]));
      }
      return value;
    };
    const requestHash = JSON.stringify(stable(operationPayload));
    const requestKey = 'invoice:' + operationPayload.requestId;
    const rows = JSON.parse(localStorage.getItem('hesabyar_business_invoices_v1') || '[]');
    rows.push({
      id: 'recovered-draft-invoice-20270101',
      number: 'RECOVERED-0001',
      status: 'posted',
      requestKey,
      requestHash
    });
    localStorage.setItem('hesabyar_business_invoices_v1', JSON.stringify(rows));
    await window.HesabyarVault.flush();
    const recovered = await window.HesabyarBusiness.postInvoiceFromSharedDraft(draft.id);
    const savedDraft = window.HesabyarBusiness.getBusinessDraft(draft.id);
    return {
      recoveredId: recovered.id,
      draftStatus: savedDraft.status,
      documentId: savedDraft.documentId,
      listed: window.HesabyarBusiness.listBusinessDrafts('invoice').some(row => row.id === draft.id)
    };
  }, { draftId, payload });
  expect(result).toEqual({
    recoveredId: 'recovered-draft-invoice-20270101',
    draftStatus: 'committed',
    documentId: 'recovered-draft-invoice-20270101',
    listed: false
  });
});

test('recovering an already-persisted quick sale also finalizes its shared draft', async ({ page }) => {
  await startFinancialApp(page);
  const result = await page.evaluate(async () => {
    const warehouse = window.HesabyarBusiness.createWarehouse({ name: 'انبار بازیابی فروش سریع' });
    const party = window.HesabyarBusiness.createParty({ name: 'مشتری بازیابی فروش سریع', type: 'customer' });
    const good = window.HesabyarBusiness.createGood({
      name: 'کالای بازیابی فروش سریع', price: 1000, cost: 0, initialQty: 0,
      warehouseId: warehouse.id, unit: 'عدد', kind: 'goods'
    });
    const draftId = 'quick-sale-recovery-20270101';
    const source = {
      partyId: party.id, warehouseId: warehouse.id, date: '1405/10/11',
      description: 'فروش سریع بازیابی', paid: 1000, cashCode: '1001',
      lines: [{ goodsId: good.id, unit: 'عدد', quantity: 1, unitPrice: 1000 }]
    };
    const draft = await window.HesabyarBusiness.saveBusinessDraft('quick-sale', source, draftId);
    const payload = { ...source, requestId: 'draft-' + draft.id, type: 'sale' };
    const stable = value => {
      if (Array.isArray(value)) return value.map(stable);
      if (value && typeof value === 'object') return Object.fromEntries(
        Object.keys(value).filter(key => key !== 'requestId' && key !== 'eventId').sort()
          .filter(key => value[key] !== undefined).map(key => [key, stable(value[key])])
      );
      return value;
    };
    const requestHash = JSON.stringify(stable(payload));
    const requestKey = 'invoice:' + payload.requestId;
    const rows = JSON.parse(localStorage.getItem('hesabyar_business_invoices_v1') || '[]');
    rows.push({ id: 'recovered-quick-sale-20270101', number: 'RECOVERED-QS-001',
      status: 'posted', requestKey, requestHash });
    localStorage.setItem('hesabyar_business_invoices_v1', JSON.stringify(rows));
    await window.HesabyarVault.flush();
    const recovered = await window.HesabyarBusiness.postQuickSaleFromSharedDraft(draft.id);
    const savedDraft = window.HesabyarBusiness.getBusinessDraft(draft.id);
    return {
      recoveredId: recovered.id, draftStatus: savedDraft.status,
      documentId: savedDraft.documentId,
      listed: window.HesabyarBusiness.listBusinessDrafts('quick-sale').some(row => row.id === draft.id)
    };
  });
  expect(result).toEqual({
    recoveredId: 'recovered-quick-sale-20270101',
    draftStatus: 'committed',
    documentId: 'recovered-quick-sale-20270101',
    listed: false
  });
});

