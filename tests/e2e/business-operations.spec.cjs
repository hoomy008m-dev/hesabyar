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


test('sales return UI requires and links the original invoice and line', async ({ page }) => {
  const pageErrors = await startFinancialApp(page);
  await openSection(page, 'businessSection');

  await page.locator('#bizWarehouseName').fill('انبار برگشت متصل');
  await page.locator('#bizWarehouseForm button[type="submit"]').click();
  await page.locator('#bizPartyName').fill('مشتری برگشت متصل');
  await page.locator('#bizPartyType').selectOption('customer');
  await page.locator('#bizPartyForm button[type="submit"]').click();
  await page.locator('#bizGoodName').fill('کالای برگشت متصل');
  await page.locator('#bizGoodKind').selectOption('goods');
  await page.locator('#bizGoodPrice').fill('300');
  await page.locator('#bizGoodCost').fill('100');
  await page.locator('#bizGoodOpening').fill('5');
  await page.locator('#bizGoodWarehouse').selectOption({ label: 'انبار برگشت متصل' });
  await page.locator('#bizGoodForm button[type="submit"]').click();
  await expect(page.locator('#bizGoodList')).toContainText('کالای بچ‌دار برگشت خرید رابط');

  await page.locator('#bizInvoiceType').selectOption('sale');
  await page.locator('#bizInvoiceParty').selectOption({ label: 'مشتری برگشت متصل' });
  await page.locator('#bizInvoiceWarehouse').selectOption({ label: 'انبار برگشت متصل' });
  await page.locator('.biz-line-good').first().selectOption({ label: 'کالای برگشت متصل' });
  await page.locator('.biz-line-qty').first().fill('3');
  await page.locator('.biz-line-discount').first().fill('1');
  await page.locator('#bizInvoiceForm button[type="submit"]').click();
  await expect(page.locator('#bizInvoiceList')).toContainText('B-000001');

  await page.locator('#bizInvoiceType').selectOption('sale_return');
  await expect(page.locator('#bizOriginalInvoiceField')).toBeVisible();
  await page.locator('#bizOriginalInvoice').selectOption({ index: 1 });
  await expect(page.locator('#bizInvoiceParty')).toHaveValue(await page.locator('#bizOriginalInvoice').inputValue().then(async id => page.evaluate(id => JSON.parse(localStorage.getItem('hesabyar_business_invoices_v1')).find(x => x.id===id).partyId, id)));
  await expect(page.locator('.biz-line-original').first()).toBeVisible();
  await page.locator('.biz-line-original').first().selectOption({ index: 1 });
  await page.locator('.biz-line-qty').first().fill('1');
  await page.locator('#bizInvoiceForm button[type="submit"]').click();

  await expect(page.locator('#bizInvoiceList')).toContainText('برگشت از فروش');
  await expect(page.locator('#bizStockList')).toContainText('۳');

  // Subsequent partial returns must allocate the original one-unit discount cumulatively.
  for (const [expectedStock, expectedDiscount] of [['۴', '1'], ['۵', '0']]) {
    await page.locator('#bizInvoiceType').selectOption('sale_return');
    await page.locator('#bizOriginalInvoice').selectOption({ index: 1 });
    await page.locator('.biz-line-original').first().selectOption({ index: 1 });
    await page.locator('.biz-line-qty').first().fill('1');
    await expect(page.locator('.biz-line-discount').first()).toHaveValue(expectedDiscount);
    await page.locator('#bizInvoiceForm button[type="submit"]').click();
    await expect(page.locator('#bizStockList')).toContainText(expectedStock);
  }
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

test('posted purchase invoice can be reversed from the UI with a visible audit record', async ({ page }) => {
  await startFinancialApp(page);
  await openSection(page, 'businessSection');
  await page.locator('#bizWarehouseName').fill('انبار آزمون ابطال');
  await page.locator('#bizWarehouseForm button[type="submit"]').click();
  await page.locator('#bizPartyName').fill('تأمین‌کننده آزمون ابطال');
  await page.locator('#bizPartyType').selectOption('supplier');
  await page.locator('#bizPartyForm button[type="submit"]').click();
  await page.locator('#bizGoodName').fill('کالای آزمون ابطال');
  await page.locator('#bizGoodKind').selectOption('goods');
  await page.locator('#bizGoodUnit').fill('عدد');
  await page.locator('#bizGoodPrice').fill('200');
  await page.locator('#bizGoodCost').fill('100');
  await page.locator('#bizGoodTax').fill('0');
  await page.locator('#bizGoodOpening').fill('0');
  await page.locator('#bizGoodWarehouse').selectOption({ label: 'انبار آزمون ابطال' });
  await page.locator('#bizGoodForm button[type="submit"]').click();
  await page.locator('#bizInvoiceType').selectOption('purchase');
  await page.locator('#bizInvoiceParty').selectOption({ label: 'تأمین‌کننده آزمون ابطال' });
  await page.locator('#bizInvoiceWarehouse').selectOption({ label: 'انبار آزمون ابطال' });
  await page.locator('.biz-line-good').first().selectOption({ label: 'کالای آزمون ابطال' });
  await page.locator('.biz-line-qty').first().fill('2');
  await page.locator('#bizInvoiceForm button[type="submit"]').click();
  await expect(page.locator('#bizInvoiceList')).toContainText('B-000001');
  await expect(page.locator('#bizStockList')).toContainText('۲');
  page.once('dialog', dialog => dialog.accept());
  await page.locator('[data-biz-reverse]').click();
  await expect(page.locator('#bizInvoiceList')).toContainText('باطل‌شده');
  await expect(page.locator('#bizInvoiceList')).toContainText('REV-000001');
  await expect(page.locator('#bizStockList')).toContainText('۰');
  await expect(page.locator('[data-biz-settle]')).toHaveCount(0);
  await expect(page.locator('[data-biz-reverse]')).toHaveCount(0);
});


test('purchase order UI keeps draft and approval non-posting, then receives once through purchase invoice pipeline', async ({ page }) => {
  const pageErrors = await startFinancialApp(page);
  await openSection(page, 'businessSection');

  await page.locator('#bizWarehouseName').fill('انبار سفارش خرید E2E');
  await page.locator('#bizWarehouseForm button[type="submit"]').click();
  await page.locator('#bizPartyName').fill('تأمین‌کننده سفارش خرید E2E');
  await page.locator('#bizPartyType').selectOption('supplier');
  await page.locator('#bizPartyForm button[type="submit"]').click();

  await page.locator('#bizGoodName').fill('کالای سفارش خرید E2E');
  await page.locator('#bizGoodKind').selectOption('goods');
  await page.locator('#bizGoodUnit').fill('عدد');
  await page.locator('#bizGoodPrice').fill('180');
  await page.locator('#bizGoodCost').fill('90');
  await page.locator('#bizGoodTax').fill('10');
  await page.locator('#bizGoodOpening').fill('2');
  await page.locator('#bizGoodWarehouse').selectOption({ label: 'انبار سفارش خرید E2E' });
  await page.locator('#bizGoodForm button[type="submit"]').click();

  await page.locator('#bizPurchaseOrderNumber').fill('PO-E2E-001');
  await page.locator('#bizPurchaseOrderParty').selectOption({ label: 'تأمین‌کننده سفارش خرید E2E' });
  await page.locator('#bizPurchaseOrderWarehouse').selectOption({ label: 'انبار سفارش خرید E2E' });
  await page.locator('.biz-po-good').first().selectOption({ label: 'کالای سفارش خرید E2E' });
  await page.locator('.biz-po-qty').first().fill('3');
  await page.locator('.biz-po-price').first().fill('100');
  await page.locator('#bizPurchaseOrderForm button[type="submit"]').click();

  await expect(page.locator('#bizPurchaseOrderList')).toContainText('PO-E2E-001');
  await expect(page.locator('#bizPurchaseOrderList')).toContainText('پیش‌نویس');
  await expect(page.locator('#bizStockList')).toContainText('۲');
  await expect(page.locator('#bizInvoiceList')).toContainText('هنوز فاکتوری ثبت نشده است');

  await page.locator('[data-po-approve]').click();
  await expect(page.locator('#bizPurchaseOrderList')).toContainText('تأییدشده');
  await expect(page.locator('#bizStockList')).toContainText('۲');

  await page.locator('[data-po-paid]').fill('0');
  await page.locator('[data-po-cash]').selectOption('1001');
  await page.locator('[data-po-receive]').click();
  await expect(page.locator('#bizPurchaseOrderList')).toContainText('دریافت‌شده');
  await expect(page.locator('#bizInvoiceList')).toContainText('GR-PO-E2E-001');
  await expect(page.locator('#bizStockList')).toContainText('۵');

  await page.evaluate(() => window.HesabyarVault.flush());
  await page.reload({ waitUntil: 'domcontentloaded' });
  await expect(page.locator('#quickAdd')).toBeVisible({ timeout: 45000 });
  await expect.poll(() => page.evaluate(() => !!window.HesabyarVault?.enabled), { timeout: 45000 }).toBe(true);
  await openSection(page, 'businessSection');
  await expect(page.locator('#bizPurchaseOrderList')).toContainText('PO-E2E-001');
  await expect(page.locator('#bizPurchaseOrderList')).toContainText('دریافت‌شده');
  await expect(page.locator('#bizInvoiceList')).toContainText('GR-PO-E2E-001');
  expect(pageErrors, 'browser runtime errors').toEqual([]);
});


test('sales order UI keeps drafts non-posting and fulfills exactly once through the sale invoice pipeline', async ({ page }) => {
  const pageErrors = await startFinancialApp(page);
  await openSection(page, 'businessSection');
  await page.locator('#bizWarehouseName').fill('انبار سفارش فروش E2E');
  await page.locator('#bizWarehouseForm button[type="submit"]').click();
  await page.locator('#bizPartyName').fill('مشتری سفارش فروش E2E');
  await page.locator('#bizPartyType').selectOption('customer');
  await page.locator('#bizPartyForm button[type="submit"]').click();
  await page.locator('#bizGoodName').fill('کالای سفارش فروش E2E');
  await page.locator('#bizGoodKind').selectOption('goods');
  await page.locator('#bizGoodUnit').fill('عدد');
  await page.locator('#bizGoodPrice').fill('180');
  await page.locator('#bizGoodCost').fill('90');
  await page.locator('#bizGoodTax').fill('10');
  await page.locator('#bizGoodOpening').fill('4');
  await page.locator('#bizGoodWarehouse').selectOption({ label: 'انبار سفارش فروش E2E' });
  await page.locator('#bizGoodForm button[type="submit"]').click();

  await page.locator('#bizSalesOrderNumber').fill('SO-E2E-001');
  await page.locator('#bizSalesOrderParty').selectOption({ label: 'مشتری سفارش فروش E2E' });
  await page.locator('#bizSalesOrderWarehouse').selectOption({ label: 'انبار سفارش فروش E2E' });
  await page.locator('.biz-so-good').first().selectOption({ label: 'کالای سفارش فروش E2E' });
  await page.locator('.biz-so-qty').first().fill('2');
  await page.locator('.biz-so-price').first().fill('150');
  await page.locator('#bizSalesOrderForm button[type="submit"]').click();

  await expect(page.locator('#bizSalesOrderList')).toContainText('SO-E2E-001');
  await expect(page.locator('#bizSalesOrderList')).toContainText('پیش‌نویس');
  await expect(page.locator('#bizStockList')).toContainText('۴');
  await expect(page.locator('#bizInvoiceList')).toContainText('هنوز فاکتوری ثبت نشده است');

  await page.locator('[data-so-approve]').click();
  await expect(page.locator('#bizSalesOrderList')).toContainText('تأییدشده');
  await expect(page.locator('#bizStockList')).toContainText('۴');

  await page.locator('[data-so-paid]').fill('0');
  await page.locator('[data-so-cash]').selectOption('1001');
  await page.locator('[data-so-fulfill]').click();
  await expect(page.locator('#bizSalesOrderList')).toContainText('تحویل‌شده');
  await expect(page.locator('#bizInvoiceList')).toContainText('SI-SO-E2E-001');
  await expect(page.locator('#bizStockList')).toContainText('۲');

  await page.evaluate(() => window.HesabyarVault.flush());
  await page.reload({ waitUntil: 'domcontentloaded' });
  await expect(page.locator('#quickAdd')).toBeVisible({ timeout: 45000 });
  await expect.poll(() => page.evaluate(() => !!window.HesabyarVault?.enabled), { timeout: 45000 }).toBe(true);
  await openSection(page, 'businessSection');
  await expect(page.locator('#bizSalesOrderList')).toContainText('SO-E2E-001');
  await expect(page.locator('#bizSalesOrderList')).toContainText('تحویل‌شده');
  await expect(page.locator('#bizInvoiceList')).toContainText('SI-SO-E2E-001');
  expect(pageErrors, 'browser runtime errors').toEqual([]);
});


test('batch-tracked purchase return UI selects the original supplier invoice and line', async ({ page }) => {
  const pageErrors = await startFinancialApp(page);
  await openSection(page, 'businessSection');

  await page.locator('#bizWarehouseName').fill('انبار برگشت خرید رابط');
  await page.locator('#bizWarehouseForm button[type="submit"]').click();
  await page.locator('#bizPartyName').fill('تأمین‌کننده برگشت خرید رابط');
  await page.locator('#bizPartyType').selectOption('supplier');
  await page.locator('#bizPartyForm button[type="submit"]').click();

  await page.locator('#bizGoodName').fill('کالای بچ‌دار برگشت خرید رابط');
  await page.locator('#bizGoodKind').selectOption('goods');
  await page.locator('#bizGoodUnit').fill('عدد');
  await page.locator('#bizGoodPrice').fill('60');
  await page.locator('#bizGoodCost').fill('40');
  await page.locator('#bizGoodTax').fill('0');
  await page.locator('#bizGoodOpening').fill('0');
  await page.locator('#bizGoodWarehouse').selectOption({ label: 'انبار برگشت خرید رابط' });
  await page.locator('#bizGoodTrackBatches').check();
  await page.locator('#bizGoodForm button[type="submit"]').click();

  await page.locator('#bizInvoiceType').selectOption('purchase');
  await page.locator('#bizInvoiceParty').selectOption({ label: 'تأمین‌کننده برگشت خرید رابط' });
  await page.locator('#bizInvoiceWarehouse').selectOption({ label: 'انبار برگشت خرید رابط' });
  await page.locator('.biz-line-good').first().selectOption({ label: 'کالای بچ‌دار برگشت خرید رابط' });
  await page.locator('.biz-line-qty').first().fill('4');
  await page.locator('.biz-line-price').first().fill('40');
  await page.locator('.biz-line-batch').first().fill('LOT-UI-RETURN-1');
  await page.locator('.biz-line-expiry').first().fill('2027-03-01');
  await page.locator('#bizInvoiceForm button[type="submit"]').click();
  await expect(page.locator('#bizInvoiceList')).toContainText('PUR-000001');

  await page.locator('#bizInvoiceType').selectOption('purchase_return');
  await expect(page.locator('#bizOriginalInvoiceField')).toBeVisible();
  await expect(page.locator('#bizOriginalInvoiceField')).toContainText('فاکتور خرید اصلی');
  await page.locator('#bizOriginalInvoice').selectOption({ index: 1 });
  await expect(page.locator('#bizInvoiceParty')).toHaveValue(await page.locator('#bizOriginalInvoice').inputValue().then(id => page.evaluate(id => {
    const rows = JSON.parse(localStorage.getItem('hesabyar_business_invoices_v1') || '[]');
    return rows.find(row => row.id === id)?.partyId;
  }, id)));
  await expect(page.locator('.biz-line-original').first()).toBeVisible();
  await page.locator('.biz-line-original').first().selectOption({ index: 1 });
  await page.locator('.biz-line-qty').first().fill('2');
  await page.locator('#bizInvoiceForm button[type="submit"]').click();

  await expect(page.locator('#bizInvoiceList')).toContainText('برگشت از خرید');
  const result = await page.evaluate(() => {
    const invoices = JSON.parse(localStorage.getItem('hesabyar_business_invoices_v1') || '[]');
    const ledger = JSON.parse(localStorage.getItem('hesabyar_business_stock_ledger_v1') || '[]');
    const original = invoices.find(row => row.type === 'purchase' && row.number === 'PUR-000001');
    const returned = invoices.find(row => row.type === 'purchase_return');
    const movement = ledger.find(row => row.type === 'purchase_return' && row.invoiceId === returned?.id);
    return { originalId: original?.id, returnedOriginalId: returned?.originalInvoiceId, movement };
  });
  expect(result.returnedOriginalId).toBe(result.originalId);
  expect(result.movement).toMatchObject({
    originalInvoiceId: result.originalId,
    batchNumber: 'LOT-UI-RETURN-1',
    quantity: -2,
    costAmount: 80
  });
  expect(pageErrors, 'browser runtime errors').toEqual([]);
});
