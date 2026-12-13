const { test, expect } = require('@playwright/test');

test('transfer form rejects identical accounts and insufficient source balance without saving', async ({ page }) => {
  const pageErrors = [];
  let lastDialogMessage = '';
  await page.addInitScript(() => {
    const startupPrompts = [
      'Hesabyar-E2E-Vault-2026!',
      'Hesabyar-E2E-Vault-2026!',
      'Hesabyar-E2E-Backup-2026!',
      'Hesabyar-E2E-Backup-2026!'
    ];
    window.prompt = () => startupPrompts.shift() || 'Hesabyar-E2E-Backup-2026!';
    window.confirm = () => true;
  });
  page.on('pageerror', error => pageErrors.push(error.message));
  page.on('dialog', async dialog => { lastDialogMessage = dialog.message(); await dialog.accept(); });

  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await expect(page.locator('#quickAdd')).toBeVisible({ timeout: 45000 });
  await expect.poll(() => page.evaluate(() => !!window.HesabyarVault?.enabled), { timeout: 45000 }).toBe(true);
  await page.locator('#menuToggle').click();
  await page.locator('#appDrawer [data-target="transfersSection"]').click();

  const from = page.locator('#transferFrom');
  const to = page.locator('#transferTo');
  await expect(from.locator('option')).toHaveCount(2, { timeout: 15000 });
  const account = (await from.locator('option').first().textContent()).trim();
  await from.selectOption({ label: account });
  await to.selectOption({ label: account });
  await page.locator('#transferAmount').fill('1');
  await page.locator('#transferDate').fill('1405/09/23');
  await page.locator('#transferForm').evaluate(form => form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })));

  await expect.poll(() => lastDialogMessage).toContain('متفاوت');
  await expect.poll(() => page.evaluate(() => {
    return JSON.parse(localStorage.getItem('hesabyar_transfers_v1') || '[]').length;
  })).toBe(0);

  const otherAccount = (await from.locator('option').nth(1).textContent()).trim();
  await to.selectOption({ label: otherAccount });
  await page.locator('#transferForm').evaluate(form => form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })));

  await expect.poll(() => lastDialogMessage).toContain('موجودی');
  await expect.poll(() => page.evaluate(() => {
    return JSON.parse(localStorage.getItem('hesabyar_transfers_v1') || '[]').length;
  })).toBe(0);
  expect(pageErrors, 'invalid transfers must not cause runtime errors').toEqual([]);
});
