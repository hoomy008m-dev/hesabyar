const { test, expect } = require('@playwright/test');
const { startFinancialApp, openRestaurantWorkspace } = require('./financial-workflow-helpers.cjs');

const invoice = (page, number) => page.evaluate(n => JSON.parse(localStorage.getItem('hesabyar_business_invoices_v1') || '[]').find(x => x.number === n) || null, number);

test('restaurant panel records supplier purchase, receives stock and posts balanced payable voucher', async ({ page }) => {
  const pageErrors = await startFinancialApp(page);
  const ids = await page.evaluate(async () => {
    const b = window.HesabyarBusiness;
    const warehouse = b.createWarehouse({ name: 'انبار خرید آزمون رستوران' });
    const supplier = b.createParty({ name: 'تأمین‌کننده آزمون رستوران', type: 'supplier' });
    const milk = b.createGood({ name: 'شیر خرید آزمون رستوران', kind: 'goods', unit: 'لیتر', cost: 200, price: 0, initialQty: 0, warehouseId: warehouse.id, category: 'مواد اولیه رستوران' });
    await window.HesabyarVault.flush();
    return { warehouseId: warehouse.id, supplierId: supplier.id, milkId: milk.id };
  });
  await openRestaurantWorkspace(page);
  await expect(page.locator('#restWorkspaceNav button[data-workspace-target="procurement"]')).toHaveText('خرید و تأمین');
  await page.locator('#restWorkspaceNav [data-workspace-more-toggle]').click();
  await expect(page.locator('#restWorkspaceNav button[data-workspace-target="procurement"]')).toBeVisible();
  await page.locator('#restWorkspaceNav button[data-workspace-target="procurement"]').click();
  const procurementPage = page.locator('#restaurantSection [data-workspace-page="procurement"]');
  await expect(procurementPage.locator('#restSupplierForm')).toBeVisible();
  await expect(procurementPage.locator('#restPurchaseForm')).toBeVisible();
  await expect(procurementPage.locator('#restPurchaseForm')).toContainText('اقلام خرید');
  await expect(page.locator('#restaurantSection [data-workspace-page="stock"] #restPurchaseForm')).toHaveCount(0);
  if (await page.locator('.rest-purchase-line').count() === 0) await page.locator('#restPurchaseAddLine').click();
  await page.locator('#restPurchaseSupplier').selectOption(ids.supplierId);
  await page.locator('#restPurchaseWarehouse').selectOption(ids.warehouseId);
  await page.locator('#restPurchaseDate').fill('1405/10/02');
  await page.locator('#restPurchasePaid').fill('500');
  const line = page.locator('.rest-purchase-line').first();
  await line.locator('select').selectOption(ids.milkId);
  await line.locator('input').nth(0).fill('4');
  await line.locator('input').nth(1).fill('250');
  await line.locator('input').nth(2).fill('0');
  await page.locator('#restPurchaseForm button[type="submit"]').click();

  await expect.poll(() => invoice(page, 'B-000001')).toMatchObject({ type: 'purchase', total: 1000, paid: 500, due: 500, status: 'posted' });
  const result = await page.evaluate(i => ({
    quantity: window.HesabyarBusiness.stockBalance(i.milkId, i.warehouseId),
    ledgerBalanced: JSON.parse(localStorage.getItem('hesabyar_journal_entries_v1') || '[]').every(v => {
      const debit = v.lines.reduce((n, x) => n + Number(x.debit || 0), 0);
      const credit = v.lines.reduce((n, x) => n + Number(x.credit || 0), 0);
      return debit === credit && debit > 0;
    }),
    invoiceCount: JSON.parse(localStorage.getItem('hesabyar_business_invoices_v1') || '[]').filter(x => x.type === 'purchase').length
  }), ids);
  expect(result.quantity).toBe(4);
  expect(result.ledgerBalanced).toBe(true);
  expect(result.invoiceCount).toBe(1);
  await expect(page.locator('#restPurchaseHistory')).toContainText('B-000001');
  expect(pageErrors, 'browser runtime errors').toEqual([]);
});

test('restaurant cashier opens and closes a shift with a counted-cash variance report', async ({ page }) => {
  const pageErrors = await startFinancialApp(page);
  await openRestaurantWorkspace(page);
  await page.locator('#restEmployeeName').fill('صندوقدار شیفت آزمون');
  await page.locator('#restEmployeeRole').selectOption('cashier');
  await page.locator('#restEmployeeSalary').fill('0');
  await page.locator('#restEmployeeForm button[type="submit"]').click();
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('hesabyar_business_employees_v1') || '[]').some(x => x.name === 'صندوقدار شیفت آزمون'))).toBe(true);
  await page.locator('#restShiftCashier').selectOption({ label: 'صندوقدار شیفت آزمون' });
  await page.locator('#restShiftOpening').fill('1000');
  await page.locator('#restShiftCashCode').selectOption('1001');
  await page.locator('#restShiftOpenForm button[type="submit"]').click();
  await expect(page.locator('#restShiftList')).toContainText('صندوقدار شیفت آزمون · شیفت باز');
  const opened = await page.evaluate(() => { const employee = JSON.parse(localStorage.getItem('hesabyar_business_employees_v1') || '[]').find(x => x.name === 'صندوقدار شیفت آزمون'); const shift = window.HesabyarBusiness.cashShifts().find(x => x.status === 'open' && x.cashier === 'صندوقدار شیفت آزمون'); return { employee, shift }; });
  expect(opened.shift).toBeTruthy();
  expect(opened.shift.cashierEmployeeId).toBe(opened.employee.id);
  await page.locator('[data-shift-count]').fill('1200');
  await page.locator('[data-shift-close]').click();
  await expect(page.locator('#restShiftList')).toContainText('شیفت بسته');
  const closed = await page.evaluate(id => window.HesabyarBusiness.cashShifts().find(x => x.id === id), opened.shift.id);
  expect(closed).toMatchObject({ status: 'closed', openingFloat: 1000, countedCash: 1200, expectedCash: 1000, variance: 200 });
  expect(pageErrors, 'browser runtime errors').toEqual([]);
});

test('restaurant workspace registers staff and exposes them for waiter assignment', async ({ page }) => {
  const pageErrors = await startFinancialApp(page);
  await openRestaurantWorkspace(page);
  await page.locator('#restEmployeeName').fill('پیشخدمت پنل رستوران');
  await page.locator('#restEmployeePhone').fill('09120000000');
  await page.locator('#restEmployeeRole').selectOption('waiter');
  await page.locator('#restEmployeeSalary').fill('18000000');
  await page.locator('#restEmployeeForm button[type="submit"]').click();
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('hesabyar_business_employees_v1') || '[]').some(x => x.name === 'پیشخدمت پنل رستوران'))).toBe(true);
  await expect(page.locator('#restEmployeeList')).toContainText('پیشخدمت پنل رستوران');
  await expect(page.locator('#restWaiter option', { hasText: 'پیشخدمت پنل رستوران' })).toHaveCount(1);
  expect(pageErrors, 'browser runtime errors').toEqual([]);
});
