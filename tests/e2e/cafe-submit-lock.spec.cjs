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
    const open = api.openRestaurantOrder.bind(api);
    api.openRestaurantOrder = (...args) => { window.__posOpenCalls++; return open(...args); };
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
