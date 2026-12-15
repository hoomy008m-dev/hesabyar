const { test, expect } = require('@playwright/test');

test('transfer edit and delete keep account balances and persisted data consistent', async ({ page }) => {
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
  });
  page.on('pageerror', error => pageErrors.push(error.message));

  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await expect(page.locator('#quickAdd')).toBeVisible({ timeout: 45000 });
  await expect.poll(() => page.evaluate(() => !!window.HesabyarVault?.enabled), { timeout: 45000 }).toBe(true);

  await page.locator('#quickAdd').click();
  await page.locator('#type').selectOption('income');
  await page.locator('#amount').fill('200000');
  await page.locator('#note').fill('E2E موجودی پایه انتقال');
  await page.locator('#txForm button[type="submit"]').click();
  await expect(page.locator('#registrationTxList')).toContainText('E2E موجودی پایه انتقال');

  await page.locator('#menuToggle').click();
  await page.locator('#appDrawer [data-target="transfersSection"]').click();
  await expect(page.locator('#transferForm')).toBeVisible();
  await page.locator('#transferFrom').selectOption('نقدی');
  await page.locator('#transferTo').selectOption('حساب بانکی');
  await page.locator('#transferAmount').fill('50000');
  await page.locator('#transferDate').fill('1405/09/23');
  await page.locator('#transferNote').fill('E2E انتقال اولیه');
  await page.locator('#transferForm button[type="submit"]').click();

  await expect(page.locator('#transferList')).toContainText('E2E انتقال اولیه');
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('hesabyar_transfers_v1') || '[]').length)).toBe(1);

  await page.locator('#transferList [data-transfer-edit]').first().click();
  const answers = ['نقدی', 'حساب بانکی', '70000', '1405/09/23', 'E2E انتقال ویرایش‌شده'];
  for (const answer of answers) {
    const dialog = page.locator('#hesabyarInputDialog');
    await expect(dialog).toBeVisible();
    await dialog.locator('.app-input-control').fill(answer);
    await dialog.locator('.app-input-accept').click();
  }

  await expect(page.locator('#transferList')).toContainText('E2E انتقال ویرایش‌شده');
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('hesabyar_transfers_v1') || '[]')[0]?.amount)).toBe(70000);

  await page.locator('#transferList [data-transfer-delete]').first().click();
  await expect(page.locator('#hesabyarConfirmDialog')).toBeVisible();
  await page.locator('#hesabyarConfirmDialog .app-confirm-accept').click();
  await expect(page.locator('#transferList')).toContainText('هنوز انتقالی ثبت نشده است.');
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('hesabyar_transfers_v1') || '[]').length)).toBe(0);

  await page.evaluate(() => window.HesabyarVault?.flush?.());
  await page.reload({ waitUntil: 'domcontentloaded' });
  await expect(page.locator('#quickAdd')).toBeVisible({ timeout: 45000 });
  await expect.poll(() => page.evaluate(() => !!window.HesabyarVault?.enabled), { timeout: 45000 }).toBe(true);
  await page.locator('#menuToggle').click();
  await page.locator('#appDrawer [data-target="accountsSection"]').click();
  const accountText = await page.locator('#accountList').innerText();
  const normalizedAccountText = accountText
    .replace(/[۰-۹]/g, digit => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(digit)))
    .replace(/[٬,]/g, '');
  expect(normalizedAccountText).toMatch(/نقدی.*200000.*تومان/s);
  expect(normalizedAccountText).toMatch(/حساب بانکی.*0.*تومان/s);
  expect(pageErrors, 'transfer edit/delete must not cause runtime errors').toEqual([]);
});
