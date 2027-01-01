const { test, expect } = require('@playwright/test');
const { startFinancialApp, selectIndustryProfile, openSection } = require('./financial-workflow-helpers.cjs');

/* قفل ارسال دکمه‌های کافه (همان قرارداد #237/#238/#239): تا پایان ذخیره، کلیک دوباره هیچ نوشتن دیگری نمی‌سازد،
 * دکمه غیرفعال و aria-busy است و پس از ذخیره به حالت عادی برمی‌گردد. ذخیره با نگه‌داشتن flush گاوصندوق معلق می‌ماند. */

async function gateFlush(page) {
  await page.evaluate(() => {
    const original = window.HesabyarVault.flush.bind(window.HesabyarVault);
    let release;
    window.__cafeGate = new Promise(resolve => { release = resolve; });
    window.__releaseCafeGate = () => { window.HesabyarVault.flush = original; release(); };
    window.HesabyarVault.flush = (...args) => window.__cafeGate.then(() => original(...args));
  });
}

async function openPos(page) {
  await selectIndustryProfile(page, 'restaurant');
  await openSection(page, 'restaurantSection');
  await expect(page.locator('#cafeToday')).toBeVisible({ timeout: 15000 });
  const bottom = page.locator('#cafeBottomNav button[data-cafe-dest="order"]');
  if (await bottom.isVisible()) await bottom.click();
  else await page.locator('#restaurantSection #restWorkspaceNav button[data-workspace-target="orders"]').click();
  await expect(page.locator('#cafePos')).toBeVisible();
}

test('café POS send ignores repeated presses while the order is being saved', async ({ page }) => {
  const pageErrors = await startFinancialApp(page);
  await page.evaluate(async () => {
    const b = window.HesabyarBusiness;
    const warehouse = b.createWarehouse({ name: 'انبار قفل صندوق' });
    const g = b.createGood({ name: 'قلم قفل صندوق', kind: 'goods', price: 90000, cost: 30000, initialQty: 20, warehouseId: warehouse.id });
    b.linkRestaurantMenuItem({ goodsId: g.id, category: 'آزمون', taxRate: 0 });
    await window.HesabyarVault.flush();
  });
  await openPos(page);
  await page.locator('#cafePosService button[data-service="takeaway"]').click();
  await page.locator('#cafePosGrid .cafe-pos-tile').filter({ hasText: 'قلم قفل صندوق' }).click();
  await page.evaluate(() => {
    const api = window.HesabyarBusiness;
    window.__posOpenCalls = 0;
    const submit = api.submitRestaurantPosDurable.bind(api);
    api.submitRestaurantPosDurable = (...args) => { window.__posOpenCalls++; return submit(...args); };
  });
  await gateFlush(page);
  const send = page.locator('#cafePosSend');
  await page.evaluate(() => document.querySelector('#cafePosSend').click());
  await expect.poll(() => page.evaluate(() => window.__posOpenCalls)).toBe(1);
  await expect(send).toBeDisabled();
  await expect(send).toHaveAttribute('aria-busy', 'true');
  await page.evaluate(() => { document.querySelector('#cafePosSend').click(); document.querySelector('#cafePosBarSend').click(); });
  await page.waitForTimeout(150);
  expect(await page.evaluate(() => window.__posOpenCalls)).toBe(1);
  await page.evaluate(() => window.__releaseCafeGate());
  await expect.poll(() => page.evaluate(() => window.HesabyarBusiness.restaurantSnapshot().orders.length)).toBe(1);
  await expect(send).not.toHaveAttribute('aria-busy', 'true');
  expect(pageErrors).toEqual([]);
});

test('café checkout pay ignores repeated presses while the settlement is being saved', async ({ page }) => {
  const { openRestaurantWorkspace } = require('./financial-workflow-helpers.cjs');
  const pageErrors = await startFinancialApp(page);
  const ids = await page.evaluate(async () => {
    const b = window.HesabyarBusiness;
    const warehouse = b.createWarehouse({ name: 'انبار قفل تسویه' });
    const g = b.createGood({ name: 'قلم قفل تسویه', kind: 'goods', price: 80000, cost: 20000, initialQty: 20, warehouseId: warehouse.id });
    b.linkRestaurantMenuItem({ goodsId: g.id, category: 'آزمون', taxRate: 0 });
    const order = b.openRestaurantOrder({ serviceType: 'takeaway', warehouseId: warehouse.id, lines: [{ goodsId: g.id, quantity: 1 }] });
    await b.sendRestaurantOrderToKitchen(order.id);
    for (const t of b.restaurantSnapshot().tickets.filter(x => x.orderId === order.id)) { await b.updateKitchenTicket(t.id, 'preparing'); await b.updateKitchenTicket(t.id, 'ready'); }
    await window.HesabyarVault.flush();
    return { orderId: order.id, number: order.number };
  });
  await openRestaurantWorkspace(page);
  const card = page.locator('.rest-order-card', { hasText: ids.number });
  await card.getByRole('button', { name: 'صفحه تسویه سفارش ' + ids.number }).click();
  const sheet = page.locator('#cafeCheckout');
  await expect(sheet).toBeVisible();
  await page.evaluate(() => {
    const api = window.HesabyarBusiness;
    window.__settleCalls = 0;
    const settle = api.settleRestaurantOrder.bind(api);
    api.settleRestaurantOrder = (...args) => { window.__settleCalls++; return settle(...args); };
  });
  await gateFlush(page);
  const pay = sheet.locator('button.co-pay');
  await page.evaluate(() => document.querySelector('#cafeCheckout button.co-pay').click());
  await expect.poll(() => page.evaluate(() => window.__settleCalls)).toBe(1);
  await expect(pay).toBeDisabled();
  await expect(pay).toHaveAttribute('aria-busy', 'true');
  await page.evaluate(() => document.querySelector('#cafeCheckout button.co-pay').click());
  await page.waitForTimeout(150);
  expect(await page.evaluate(() => window.__settleCalls)).toBe(1);
  await page.evaluate(() => window.__releaseCafeGate());
  await expect(sheet.locator('.co-done, .co-change, :text("چاپ رسید")').first()).toBeVisible();
  await expect.poll(() => page.evaluate(id => window.HesabyarBusiness.restaurantSnapshot().orders.find(o => o.id === id).status, ids.orderId), { timeout: 5000 }).toBe('settled');
  expect(pageErrors).toEqual([]);
});

test('café KDS bump ignores repeated presses while the kitchen change is being saved', async ({ page }) => {
  const pageErrors = await startFinancialApp(page);
  const ids = await page.evaluate(async () => {
    const b = window.HesabyarBusiness;
    const warehouse = b.createWarehouse({ name: 'انبار قفل آشپزخانه' });
    const g = b.createGood({ name: 'قلم قفل آشپزخانه', kind: 'goods', price: 70000, cost: 20000, initialQty: 20, warehouseId: warehouse.id });
    b.linkRestaurantMenuItem({ goodsId: g.id, category: 'آزمون', taxRate: 0 });
    const order = b.openRestaurantOrder({ serviceType: 'takeaway', warehouseId: warehouse.id, lines: [{ goodsId: g.id, quantity: 1 }] });
    b.sendRestaurantOrderToKitchen(order.id);
    await window.HesabyarVault.flush();
    return { orderId: order.id };
  });
  await selectIndustryProfile(page, 'restaurant');
  await openSection(page, 'restaurantSection');
  await expect(page.locator('#cafeToday')).toBeVisible({ timeout: 15000 });
  const bottom = page.locator('#cafeBottomNav button[data-cafe-dest="kitchen"]');
  if (await bottom.isVisible()) await bottom.click();
  else await page.locator('#restaurantSection #restWorkspaceNav button[data-workspace-target="kitchen"]').click();
  const card = page.locator('#cafeKds .cafe-kds-card[data-order="' + ids.orderId + '"]');
  await expect(card).toBeVisible();
  await page.evaluate(() => {
    const api = window.HesabyarBusiness;
    window.__bumpCalls = 0;
    const bump = api.bumpRestaurantKitchenTickets.bind(api);
    api.bumpRestaurantKitchenTickets = (...args) => { window.__bumpCalls++; return bump(...args); };
  });
  await gateFlush(page);
  const go = card.locator('button.cafe-kds-go');
  await page.evaluate(id => document.querySelector('#cafeKds .cafe-kds-card[data-order="' + id + '"] button.cafe-kds-go').click(), ids.orderId);
  await expect.poll(() => page.evaluate(() => window.__bumpCalls)).toBe(1);
  await expect(go).toBeDisabled();
  await expect(go).toHaveAttribute('aria-busy', 'true');
  await page.evaluate(id => document.querySelector('#cafeKds .cafe-kds-card[data-order="' + id + '"] button.cafe-kds-go').click(), ids.orderId);
  await page.waitForTimeout(150);
  expect(await page.evaluate(() => window.__bumpCalls)).toBe(1);
  await page.evaluate(() => window.__releaseCafeGate());
  await expect(page.locator('#cafeKds .cafe-kds-card[data-order="' + ids.orderId + '"]')).toHaveAttribute('data-stage', 'preparing');
  expect(pageErrors).toEqual([]);
});
