const { test, expect } = require('@playwright/test');

test('non-cash assets, long-term liabilities and dynamic finance pages survive encrypted reload', async ({ page }) => {
  const pageErrors = [];
  await page.addInitScript(() => {
    const startupPrompts = [
      'Hesabyar-E2E-Vault-2026!',
      'Hesabyar-E2E-Vault-2026!',
      'Hesabyar-E2E-Backup-2026!',
      'Hesabyar-E2E-Backup-2026!'
    ];
    window.prompt = () => startupPrompts.shift() || 'Hesabyar-E2E-Backup-2026!';
    window.confirm = () => true;
    window.alert = () => {};
  });
  page.on('pageerror', error => pageErrors.push(error.message));

  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await expect(page.locator('#quickAdd')).toBeVisible({ timeout: 45000 });
  await expect.poll(() => page.evaluate(() => !!window.HesabyarVault?.enabled), { timeout: 45000 }).toBe(true);

  await page.locator('#menuToggle').click();
  await page.locator('#appDrawer [data-target="assetsSection"]').click();
  await page.locator('#assetTitle').fill('E2E دارایی غیرنقدی');
  await page.locator('#assetValue').fill('750000');
  await page.locator('#assetNote').fill('ثبت آزمون کیفیت');
  await page.locator('#assetForm button[type="submit"]').click();
  await expect(page.locator('#assetList')).toContainText('E2E دارایی غیرنقدی');

  await page.locator('#liabilityTitle').fill('E2E بدهی بلندمدت');
  await page.locator('#liabilityValue').fill('150000');
  await page.locator('#liabilityForm button[type="submit"]').click();
  await expect(page.locator('#liabilityList')).toContainText('E2E بدهی بلندمدت');

  await page.evaluate(() => window.HesabyarVault.flush());
  await page.reload({ waitUntil: 'domcontentloaded' });
  await expect(page.locator('#quickAdd')).toBeVisible({ timeout: 45000 });
  await expect.poll(() => page.evaluate(() => !!window.HesabyarVault?.enabled), { timeout: 45000 }).toBe(true);

  await page.locator('#menuToggle').click();
  await page.locator('#appDrawer [data-target="assetsSection"]').click();
  await expect(page.locator('#assetList')).toContainText('E2E دارایی غیرنقدی');
  await expect(page.locator('#liabilityList')).toContainText('E2E بدهی بلندمدت');

  await page.locator('#menuToggle').click();
  await page.locator('#appDrawer [data-target="financialCalendarSection"]').click();
  await expect(page.locator('#calMonthTitle')).not.toBeEmpty();
  await expect(page.locator('#calDays [data-cal-date]').first()).toBeVisible();

  await page.locator('#menuToggle').click();
  await page.locator('#appDrawer [data-target="financialIntelligenceSection"]').click();
  await expect(page.locator('#fiTitle')).toBeVisible();
  await expect(page.locator('#fiQuestion')).toBeVisible();
  expect(pageErrors, 'finance pages must not cause runtime errors').toEqual([]);
});
