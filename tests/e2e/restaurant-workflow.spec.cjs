const { test, expect } = require('@playwright/test');
const { startFinancialApp, openSection } = require('./financial-workflow-helpers.cjs');

test('restaurant floor, multi-item KOT and tax-inclusive settlement work in the browser', async ({ page }) => {
  await page.context().addInitScript(() => { window.print = () => { document.documentElement.dataset.printInvoked = 'yes'; }; });
  const pageErrors = await startFinancialApp(page);
  await openSection(page, 'restaurantSection');
  await expect(page.locator('#restPrintWidth')).toHaveValue('80');
  await page.locator('#restPrintWidth').selectOption('58');

  await page.locator('#restSetupWarehouseName').fill('انبار آزمون رستوران');
  await page.locator('#restSetupWarehouseForm button[type="submit"]').click();
  await page.locator('#restSetupPartyName').fill('مشتری آزمون رستوران');
  await page.locator('#restSetupPartyForm button[type="submit"]').click();

  await page.locator('#restSetupGoodName').fill('غذای آزمون');
  await page.locator('#restSetupGoodRole').selectOption('finished');
  await page.locator('#restSetupGoodPrice').fill('1200');
  await page.locator('#restSetupGoodCost').fill('400');
  await page.locator('#restSetupGoodTax').fill('0');
  await page.locator('#restSetupGoodQty').fill('8');
  await page.locator('#restSetupGoodWarehouse').selectOption({ label: 'انبار آزمون رستوران' });
  await page.locator('#restSetupGoodForm button[type="submit"]').click();

  await page.locator('#restSetupGoodName').fill('نوشیدنی آزمون');
  await page.locator('#restSetupGoodRole').selectOption('finished');
  await page.locator('#restSetupGoodPrice').fill('500');
  await page.locator('#restSetupGoodCost').fill('100');
  await page.locator('#restSetupGoodTax').fill('9');
  await page.locator('#restSetupGoodQty').fill('8');
  await page.locator('#restSetupGoodWarehouse').selectOption({ label: 'انبار آزمون رستوران' });
  await page.locator('#restSetupGoodForm button[type="submit"]').click();

  await page.locator('#restSetupGoodName').fill('مواد اولیه آزمون');
  await page.locator('#restSetupGoodRole').selectOption('raw');
  await page.locator('#restSetupGoodPrice').fill('0');
  await page.locator('#restSetupGoodCost').fill('100');
  await page.locator('#restSetupGoodTax').fill('0');
  await page.locator('#restSetupGoodQty').fill('30');
  await page.locator('#restSetupGoodWarehouse').selectOption({ label: 'انبار آزمون رستوران' });
  await page.locator('#restSetupGoodForm button[type="submit"]').click();

  await page.locator('#restRecipeName').fill('رسپی غذای آزمون');
  await page.locator('#restRecipeOutput').selectOption({ label: 'غذای آزمون' });
  await page.locator('#restRecipeOutputQty').fill('1');
  await page.locator('.rest-recipe-line select').first().selectOption({ label: 'مواد اولیه آزمون' });
  await page.locator('.rest-recipe-line input').first().fill('2');
  await page.locator('#restRecipeForm button[type="submit"]').click();
  await expect(page.locator('#restMenuCost')).toContainText('رسپی غذای آزمون');
  await page.locator('#restProductionRecipe').selectOption({ label: 'رسپی غذای آزمون · غذای آزمون' });
  await page.locator('#restProductionWarehouse').selectOption({ label: 'انبار آزمون رستوران' });
  await page.locator('#restProductionForm button[type="submit"]').click();
  await expect(page.locator('#restProductionList')).toContainText('P-000001');
  await expect(page.locator('#restaurantSection')).toContainText('مدیریت سالن، سفارش و آشپزخانه');
  await expect(page.locator('#restOverview')).toContainText('فروش امروز');
  await expect(page.locator('#restMenuCost')).toContainText('Food Cost');
  await page.locator('#restTableName').fill('میز آزمون');
  await page.locator('#restTableForm button[type="submit"]').click();
  await expect(page.locator('#restTables')).toContainText('میز آزمون');

  await page.locator('#restService').selectOption('dine_in');
  await page.locator('#restTable').selectOption({ label: 'میز آزمون · سالن' });
  await page.locator('#restParty').selectOption({ label: 'مشتری آزمون رستوران' });
  await page.locator('#restWarehouse').selectOption({ label: 'انبار آزمون رستوران' });
  await page.locator('#restLines select').first().selectOption({ label: 'غذای آزمون' });
  await page.locator('#restLines input[type="number"]').nth(0).fill('2');
  await page.locator('#restAddLine').click();
  await page.locator('#restLines select').nth(1).selectOption({ label: 'نوشیدنی آزمون' });
  await page.locator('#restOrderForm button[type="submit"]').click();
  await expect(page.locator('#restOrders')).toContainText('R-000001');
  await expect(page.locator('#restTables')).toContainText('اشغال');

  await page.getByRole('button', { name: 'ارسال به آشپزخانه' }).click();
  await expect(page.locator('#restKitchen')).toContainText('queued');
  const kotPopupPromise = page.waitForEvent('popup');
  await page.getByRole('button', { name: 'چاپ فیش آشپزخانه' }).nth(1).click();
  const kotPopup = await kotPopupPromise;
  await expect(kotPopup.locator('body')).toContainText('غذای آزمون');
  expect(await kotPopup.locator('style').evaluate(element => element.textContent)).toContain('@page{size:58mm');
  await expect(kotPopup.locator('body')).toHaveAttribute('data-print-ready', 'yes');
  expect(await page.evaluate(() => window.HesabyarBusiness.restaurantSnapshot().audit.some(x => x.action === 'print.kot'))).toBe(true);
  const duplicateKitchenSendRejected = await page.evaluate(() => {
    try {
      window.HesabyarBusiness.sendRestaurantOrderToKitchen(
        window.HesabyarBusiness.restaurantSnapshot().orders.find(x => x.number === 'R-000001').id
      );
      return false;
    } catch (error) {
      return error.message.includes('فقط سفارش باز');
    }
  });
  expect(duplicateKitchenSendRejected).toBe(true);
  expect(await page.evaluate(() => window.HesabyarBusiness.restaurantSnapshot().tickets.length)).toBe(2);
  await page.evaluate(async () => {
    const ticket = window.HesabyarBusiness.restaurantSnapshot().tickets[0];
    window.HesabyarBusiness.updateKitchenTicket(ticket.id, 'cancelled');
    await window.HesabyarVault.flush();
  });
  await page.locator('#restRefresh').click();
  await expect(page.locator('#restKitchen')).toContainText('cancelled');
  await page.getByRole('button', { name: 'بازگردانی به صف آشپزخانه' }).click();
  await expect(page.locator('#restKitchen')).toContainText('queued');
  expect(await page.evaluate(() => window.HesabyarBusiness.restaurantSnapshot().orders.find(x => x.number === 'R-000001').status)).toBe('preparing');
  await page.getByRole('button', { name: 'شروع آماده‌سازی' }).nth(0).click();
  await page.getByRole('button', { name: 'شروع آماده‌سازی' }).nth(0).click();
  await page.getByRole('button', { name: 'آماده شد' }).nth(0).click();
  await page.getByRole('button', { name: 'آماده شد' }).nth(0).click();
  await expect(page.locator('#restOrders')).toContainText('ready');
  await page.getByRole('spinbutton', { name: 'مبلغ دریافتی به تومان' }).fill('1000');
  await page.getByRole('combobox', { name: 'حساب دریافت وجه' }).selectOption('1002');
  await page.getByRole('button', { name: 'ثبت پرداخت و صدور فاکتور' }).click();
  const settlement = await page.evaluate(() => JSON.parse(localStorage.getItem('hesabyar_business_invoices_v1') || '[]').find(x => x.number === 'REST-R-000001'));
  expect(settlement).toMatchObject({ total: 2945, paid: 1000, due: 1945, cashCode: '1002' });
  const duplicateSettlementRejected = await page.evaluate(async () => {
    const order = window.HesabyarBusiness.restaurantSnapshot().orders.find(x => x.number === 'R-000001');
    try {
      await window.HesabyarBusiness.settleRestaurantOrder(order.id, { date: '1405/10/02', paid: 1000, cashCode: '1002' });
      return false;
    } catch (error) {
      return error.message.includes('قبلاً');
    }
  });
  expect(duplicateSettlementRejected).toBe(true);
  await expect(page.locator('#restOrders')).not.toContainText('R-000001');
  await expect(page.locator('#restInvoiceArchive')).toContainText('R-000001');
  await page.locator('#restPrintWidth').selectOption('80');
  const invoicePopupPromise = page.waitForEvent('popup');
  await page.getByRole('button', { name: 'چاپ مجدد فاکتور' }).click();
  const invoicePopup = await invoicePopupPromise;
  await expect(invoicePopup.locator('body')).toContainText('غذای آزمون');
  await expect(invoicePopup.locator('body')).toContainText('فاکتور فروش');
  await expect(invoicePopup.locator('html')).toHaveAttribute('data-print-invoked', 'yes');
  expect(await page.evaluate(() => window.HesabyarBusiness.restaurantSnapshot().audit.some(x => x.action === 'print.invoice'))).toBe(true);
  await expect(page.locator('#restTables')).toContainText('آزاد');
  await expect(page.locator('#restOverview')).toContainText('۲٬۹۴۵');

  await openSection(page, 'businessSection');
  await expect(page.locator('#bizInvoiceList')).toContainText('REST-R-000001');
  await expect(page.locator('#bizInvoiceList')).toContainText('۲٬۹۴۵');
  await expect(page.locator('#bizStockList')).toContainText('۷');
  await expect(page.locator('#bizStockList')).toContainText('۲۸');

  await page.evaluate(() => window.HesabyarVault.flush());
  await page.reload({ waitUntil: 'domcontentloaded' });
  await expect(page.locator('#quickAdd')).toBeVisible({ timeout: 45000 });
  await expect.poll(() => page.evaluate(() => !!window.HesabyarVault?.enabled), { timeout: 45000 }).toBe(true);
  await openSection(page, 'restaurantSection');
  await expect(page.locator('#restTables')).toContainText('میز آزمون');
  await expect(page.locator('#restOrders')).not.toContainText('R-000001');
  expect(pageErrors, 'browser runtime errors').toEqual([]);
});
