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
