const { test, expect } = require('@playwright/test');

test('deleting an unlinked transaction removes it and recalculates account balances', async ({ page }) => {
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
    window.alert = message => { window.__lastAlert = String(message); };
  });
  page.on('pageerror', error => pageErrors.push(error.message));

  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await expect(page.locator('#quickAdd')).toBeVisible({ timeout: 45000 });
  await expect.poll(() => page.evaluate(() => !!window.HesabyarVault?.enabled), { timeout: 45000 }).toBe(true);

  await page.locator('#quickAdd').click();
  await expect(page.locator('#txForm')).toBeVisible();
  await page.locator('#type').selectOption('income');
  await page.locator('#amount').fill('175000');
  await page.locator('#note').fill('E2E تراکنش برای حذف');
  await page.locator('#txForm button[type="submit"]').click();
  await expect(page.locator('#registrationTxList')).toContainText('E2E تراکنش برای حذف');

  const before = await page.locator('#analyticsAccounts').innerText();
  const txBefore = await page.evaluate(() => {
    const rows = JSON.parse(localStorage.getItem('hesabyar_transactions_v1') || '[]');
    return rows.filter(x => x.note === 'E2E تراکنش برای حذف').length;
  });
  expect(txBefore).toBe(1);

  await page.locator('#registrationTxList [data-remove-tx]').first().click();
  await expect(page.locator('#hesabyarConfirmDialog')).toBeVisible();
  await page.locator('#hesabyarConfirmDialog .app-confirm-accept').click();

  await expect(page.locator('#registrationTxList')).not.toContainText('E2E تراکنش برای حذف');
  await expect.poll(() => page.evaluate(() => {
    const rows = JSON.parse(localStorage.getItem('hesabyar_transactions_v1') || '[]');
    return rows.filter(x => x.note === 'E2E تراکنش برای حذف').length;
  })).toBe(0);
  const after = await page.locator('#analyticsAccounts').innerText();
  expect(after).not.toBe(before);

  await page.evaluate(() => window.HesabyarVault.flush());
  await page.reload({ waitUntil: 'domcontentloaded' });
  await expect(page.locator('#quickAdd')).toBeVisible({ timeout: 45000 });
  await expect.poll(() => page.evaluate(() => !!window.HesabyarVault?.enabled), { timeout: 45000 }).toBe(true);
  await expect(page.locator('#registrationTxList')).not.toContainText('E2E تراکنش برای حذف');
  expect(pageErrors, 'deleting a transaction must not cause runtime errors').toEqual([]);
});
