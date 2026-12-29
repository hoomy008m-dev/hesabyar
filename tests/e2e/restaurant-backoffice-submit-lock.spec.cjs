const { test, expect } = require('@playwright/test');
const { startFinancialApp, openRestaurantWorkspace } = require('./financial-workflow-helpers.cjs');

test('back-office QR intake ignores a second submit while the first write is pending and restores the form', async ({ page }) => {
  const pageErrors = await startFinancialApp(page);
  const ids = await page.evaluate(async () => {
    const b = window.HesabyarBusiness;
    const warehouse = b.createWarehouse({ name: 'انبار آزمون قفل بک‌آفیس' });
    const good = b.createGood({ name: 'کیک آزمون قفل بک‌آفیس', kind: 'goods', price: 4000, cost: 1500, initialQty: 20, warehouseId: warehouse.id });
    b.linkRestaurantMenuItem({ goodsId: good.id, category: 'شیرینی', taxRate: 0 });
    const table = b.createDiningTable({ name: 'میز آزمون قفل بک‌آفیس', area: 'سالن', seats: 4 });
    await window.HesabyarVault.flush();
    const html = b.restaurantSelfOrderHtml(table.id, { title: 'کافه' });
    const tableCode = html.match(/var T="([0-9a-z]{5})"/)[1];
    const item = b.restaurantSelfOrderCatalog().find(x => x.goodsId === good.id);
    const code = window.HesabyarRestaurantBackoffice.encodeSelfOrder({ table: tableCode, items: [{ code: item.code, quantity: 1 }] });
    return { tableId: table.id, code };
  });
  await openRestaurantWorkspace(page);
  await page.locator('#rbQrCode').fill(ids.code);
  await page.evaluate(() => {
    const b = window.HesabyarBusiness;
    const original = b.submitRestaurantSelfOrder.bind(b);
    let calls = 0;
    b.submitRestaurantSelfOrder = (...args) => { calls++; return original(...args); };
    window.__rbSubmitCalls = () => calls;
    let release;
    window.__rbReleaseFlush = () => release?.();
    window.HesabyarVault.flush = () => new Promise(resolve => { release = resolve; });
  });
  const form = page.locator('#rbQrForm');
  await form.evaluate(el => {
    el.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    el.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  });
  await expect.poll(() => page.evaluate(() => window.__rbSubmitCalls())).toBe(1);
  await expect(form).toHaveAttribute('aria-busy', 'true');
  await expect(form.locator('button[type="submit"]')).toBeDisabled();
  await page.evaluate(() => window.__rbReleaseFlush());
  await expect(form).not.toHaveAttribute('aria-busy', 'true');
  await expect(form.locator('button[type="submit"]')).toBeEnabled();
  await expect(page.locator('#rbQrInbox')).toContainText('در انتظار تأیید');
  expect(pageErrors, 'browser runtime errors').toEqual([]);
});
