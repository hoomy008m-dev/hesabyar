const { test, expect } = require('@playwright/test');

test('editing a transaction updates its amount, account balance and persisted record', async ({ page }) => {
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

  await page.locator('#quickAdd').click();
  if (!(await page.locator('#type').isVisible().catch(() => false))) {
    if ((page.viewportSize()?.width ?? 1280) <= 700) {
      await page.locator('#mobileNav [data-mobile-target="addTransaction"]').click();
    } else {
      await page.locator('#menuToggle').click();
      await page.locator('#appDrawer [data-target="addTransaction"]').click();
    }
  }
  await expect(page.locator('#type')).toBeVisible();
  await page.locator('#type').selectOption('income');
  await page.locator('#amount').fill('100000');
  await page.locator('#note').fill('E2E ویرایش مبلغ و حساب');
  await page.locator('#txForm button[type="submit"]').click();
  await expect(page.locator('#registrationTxList')).toContainText('E2E ویرایش مبلغ و حساب');

  const before = await page.locator('#analyticsAccounts').innerText();
  await page.locator('#registrationTxList [data-edit-tx]').first().click();
  await expect(page.locator('#txForm button[type="submit"]')).toContainText('ذخیره تغییرات');
  await page.locator('#amount').fill('250000');
  await page.locator('#account').selectOption({ label: 'حساب بانکی' });
  await page.locator('#note').fill('E2E ویرایش‌شده و منتقل‌شده');
  await page.locator('#txForm button[type="submit"]').click();

  await expect(page.locator('#list')).toContainText('E2E ویرایش‌شده و منتقل‌شده');
  await expect.poll(() => page.evaluate(() => {
    const rows = JSON.parse(localStorage.getItem('hesabyar_transactions_v1') || '[]');
    const tx = rows.find(x => x.note === 'E2E ویرایش‌شده و منتقل‌شده');
    return tx && { amount: tx.amount, account: tx.account, type: tx.type };
  })).toEqual({ amount: 250000, account: 'حساب بانکی', type: 'income' });

  const after = await page.locator('#analyticsAccounts').innerText();
  expect(after).not.toBe(before);

  await page.evaluate(() => window.HesabyarVault.flush());
  await page.reload({ waitUntil: 'domcontentloaded' });
  await expect(page.locator('#quickAdd')).toBeVisible({ timeout: 45000 });
  await expect.poll(() => page.evaluate(() => !!window.HesabyarVault?.enabled), { timeout: 45000 }).toBe(true);
  await page.locator('#menuToggle').click();
  await page.locator('#appDrawer [data-target="transactionsSection"]').click();
  await expect(page.locator('#list')).toContainText('E2E ویرایش‌شده و منتقل‌شده');
  await expect.poll(() => page.evaluate(() => {
    const rows = JSON.parse(localStorage.getItem('hesabyar_transactions_v1') || '[]');
    const tx = rows.find(x => x.note === 'E2E ویرایش‌شده و منتقل‌شده');
    return tx && { amount: tx.amount, account: tx.account };
  })).toEqual({ amount: 250000, account: 'حساب بانکی' });
  expect(pageErrors, 'transaction editing must not cause runtime errors').toEqual([]);
});
