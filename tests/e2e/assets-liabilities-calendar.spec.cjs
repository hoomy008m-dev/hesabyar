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


test('assets and long-term liabilities can reach zero without deleting their history', async ({ page }) => {
  const pageErrors = [];
  await page.addInitScript(() => {
    const prompts = ['Hesabyar-E2E-Vault-2026!', 'Hesabyar-E2E-Vault-2026!'];
    window.prompt = () => prompts.shift() || 'Hesabyar-E2E-Vault-2026!';
    window.confirm = () => true;
    window.alert = () => {};
  });
  page.on('pageerror', error => pageErrors.push(error.message));
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await expect(page.locator('#quickAdd')).toBeVisible({ timeout: 45000 });
  await expect.poll(() => page.evaluate(() => !!window.HesabyarVault?.enabled), { timeout: 45000 }).toBe(true);
  await page.locator('#menuToggle').click();
  await page.locator('#appDrawer [data-target="assetsSection"]').click();

  await page.locator('#assetTitle').fill('E2E دارایی صفرشونده');
  await page.locator('#assetValue').fill('1000');
  await page.locator('#assetForm button[type="submit"]').click();
  await expect(page.locator('#assetList')).toContainText('E2E دارایی صفرشونده');

  await page.locator('#liabilityTitle').fill('E2E بدهی صفرشونده');
  await page.locator('#liabilityValue').fill('500');
  await page.locator('#liabilityForm button[type="submit"]').click();
  await expect(page.locator('#liabilityList')).toContainText('E2E بدهی صفرشونده');

  const answerInput = async value => {
    const dialog = page.locator('#hesabyarInputDialog');
    await expect(dialog).toBeVisible();
    await dialog.locator('.app-input-control').fill(String(value));
    await dialog.locator('.app-input-accept').click();
  };

  await page.locator('#assetList [data-aedit]').click();
  await answerInput('E2E دارایی صفرشونده');
  await answerInput('0');
  await expect(page.locator('#assetList')).toContainText('0 تومان');

  await page.locator('#liabilityList [data-ledit]').click();
  await answerInput('E2E بدهی صفرشونده');
  await answerInput('0');
  await expect(page.locator('#liabilityList')).toContainText('0 تومان');
  await expect(page.locator('#liabilityList [data-lhistory]')).toHaveCount(1);
  await expect(page.locator('#assetList [data-ahistory]')).toHaveCount(1);
  await expect(page.locator('#assetList [data-adel], #liabilityList [data-ldel]')).toHaveCount(0);

  const state = await page.evaluate(() => ({
    assets: JSON.parse(localStorage.getItem('hesabyar_assets_v1') || '[]'),
    liabilities: JSON.parse(localStorage.getItem('hesabyar_liabilities_v1') || '[]'),
    journal: JSON.parse(localStorage.getItem('hesabyar_journal_entries_v1') || '[]')
  }));
  expect(state.assets[0].value).toBe(0);
  expect(state.assets[0].history.at(-1).value).toBe(0);
  expect(state.liabilities[0].value).toBe(0);
  expect(state.liabilities[0].history.at(-1).value).toBe(0);
  expect(state.journal.some(entry => String(entry.sourceKey || '').startsWith('asset-adjust:'))).toBe(true);
  expect(state.journal.some(entry => String(entry.sourceKey || '').startsWith('liability-adjust:'))).toBe(true);

  await page.evaluate(() => window.HesabyarVault.flush());
  await page.reload({ waitUntil: 'domcontentloaded' });
  await expect(page.locator('#quickAdd')).toBeVisible({ timeout: 45000 });
  await expect.poll(() => page.evaluate(() => !!window.HesabyarVault?.enabled), { timeout: 45000 }).toBe(true);
  await page.locator('#menuToggle').click();
  await page.locator('#appDrawer [data-target="assetsSection"]').click();
  await expect(page.locator('#assetList')).toContainText('E2E دارایی صفرشونده');
  await expect(page.locator('#liabilityList')).toContainText('E2E بدهی صفرشونده');
  expect(pageErrors, 'zero-balance lifecycle must not create runtime errors').toEqual([]);
});
