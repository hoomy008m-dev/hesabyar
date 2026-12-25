const { test, expect } = require('@playwright/test');
const { startFinancialApp, selectIndustryProfile, vaultPassword } = require('./financial-workflow-helpers.cjs');

test('industry choice and restaurant operational data survive a fresh page reload', async ({ page }) => {
  const pageErrors = await startFinancialApp(page);

  const zoneName = 'ناحیه آزمون ماندگاری پنل';
  await page.evaluate(name => {
    window.HesabyarBusiness.createRestaurantZone(name);
    return window.HesabyarVault.flush();
  }, zoneName);

  await selectIndustryProfile(page, 'restaurant');
  await expect(page.locator('html')).toHaveAttribute('data-hesabyar-industry', 'restaurant');
  await expect(page.locator('#restaurantSection')).toBeVisible();

  // A second page avoids the first page's test bootstrap, which seeds the general profile
  // on every navigation. It shares the same browser storage and therefore exercises
  // the actual persisted, encrypted workspace selection.
  const reopened = await page.context().newPage();
  const reopenedErrors = [];
  reopened.on('pageerror', error => reopenedErrors.push(error.stack || error.message));
  await reopened.addInitScript(password => {
    const prompts = [password, password, password, password];
    window.prompt = () => prompts.shift() || password;
    window.confirm = () => true;
    window.alert = () => {};
  }, vaultPassword);

  await reopened.goto('/', { waitUntil: 'domcontentloaded' });
  await expect(reopened.locator('#quickAdd')).toBeVisible({ timeout: 45000 });
  await expect.poll(() => reopened.evaluate(() => !!window.HesabyarVault?.enabled), { timeout: 45000 }).toBe(true);
  await expect.poll(() => reopened.evaluate(() =>
    window.__hesabyarAppReady === true &&
    document.documentElement.dataset.hesabyarIndustry === 'restaurant' &&
    !!window.HesabyarBusiness
  ), { timeout: 45000 }).toBe(true);

  await expect(reopened.locator('#restaurantSection')).toBeVisible();
  await expect(reopened.locator('#restWorkspaceNav')).toBeVisible();
  const persistedZones = await reopened.evaluate(() => window.HesabyarBusiness.restaurantZones().map(zone => zone.name));
  expect(persistedZones).toContain(zoneName);
  expect(pageErrors).toEqual([]);
  expect(reopenedErrors).toEqual([]);
  await reopened.close();
});
