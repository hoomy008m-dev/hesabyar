const { test, expect } = require('@playwright/test');
const { startFinancialApp, openRestaurantWorkspace } = require('./financial-workflow-helpers.cjs');

test('rapid repeated restaurant order submissions create only one order', async ({ page }) => {
  const pageErrors = await startFinancialApp(page);
  await page.evaluate(async () => {
    const api = window.HesabyarBusiness;
    const warehouse = api.createWarehouse({ name: 'انبار جلوگیری از تکرار' });
    const good = api.createGood({
      name: 'قلم جلوگیری از تکرار',
      kind: 'goods',
      price: 1200,
      cost: 300,
      initialQty: 10,
      warehouseId: warehouse.id
    });
    api.linkRestaurantMenuItem({ goodsId: good.id, category: 'آزمون', taxRate: 0 });
    await window.HesabyarVault.flush();
  });
  await openRestaurantWorkspace(page);

  await page.locator('#restService').selectOption('takeaway');
  await page.locator('#restWarehouse').selectOption({ label: 'انبار جلوگیری از تکرار' });
  await expect(page.locator('#restLines .rest-order-line')).toHaveCount(1);
  await page.locator('#restLines .rest-line-good').first().selectOption({ label: 'قلم جلوگیری از تکرار' });
  await page.locator('#restLines .rest-line-qty').first().fill('1');

  await page.evaluate(() => {
    const api = window.HesabyarBusiness;
    const originalOpen = api.openRestaurantOrder.bind(api);
    const originalFlush = window.HesabyarVault.flush.bind(window.HesabyarVault);
    let release;
    window.__restaurantPersistenceGate = new Promise(resolve => { release = resolve; });
    window.__releaseRestaurantPersistence = release;
    window.__restaurantOrderCalls = 0;
    api.openRestaurantOrder = (...args) => {
      window.__restaurantOrderCalls++;
      return originalOpen(...args);
    };
    window.HesabyarVault.flush = (...args) =>
      window.__restaurantPersistenceGate.then(() => originalFlush(...args));
  });

  await page.evaluate(() => document.querySelector('#restOrderForm').requestSubmit());
  await expect.poll(() => page.evaluate(() => window.__restaurantOrderCalls)).toBe(1);
  const submit = page.locator('#restOrderForm button[type="submit"]');
  await expect(submit).toBeDisabled();
  await expect(submit).toHaveAttribute('aria-busy', 'true');

  await page.evaluate(() => document.querySelector('#restOrderForm').requestSubmit());
  await expect.poll(() => page.evaluate(() => window.__restaurantOrderCalls)).toBe(1);

  await page.evaluate(() => window.__releaseRestaurantPersistence());
  await expect.poll(() => page.evaluate(() => window.HesabyarBusiness.restaurantSnapshot().orders.length)).toBe(1);
  await expect(submit).toBeEnabled();
  await expect(submit).not.toHaveAttribute('aria-busy', 'true');
  expect(pageErrors).toEqual([]);
});
