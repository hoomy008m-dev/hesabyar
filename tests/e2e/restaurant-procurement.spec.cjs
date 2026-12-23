const { test, expect } = require('@playwright/test');
const { startFinancialApp, openSection } = require('./financial-workflow-helpers.cjs');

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
  await openSection(page, 'restaurantSection');
  await expect(page.locator('#restPurchaseForm')).toHaveCount(1);
  await expect(page.locator('#restPurchaseForm')).toContainText('اقلام خرید');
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
