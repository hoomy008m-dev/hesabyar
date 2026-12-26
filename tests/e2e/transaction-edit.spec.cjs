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
  // The dashboard quick action itself must navigate to the transaction form
  // on both desktop and mobile; do not mask a broken shortcut with a fallback.
  await expect(page.locator('#addTransaction')).toBeVisible();
  await expect(page.locator('#type')).toBeVisible();
  await page.locator('#type').selectOption('income');
  await page.locator('#amount').fill('100000');
  await page.locator('#note').fill('E2E ویرایش مبلغ و حساب');
  await page.locator('#txForm button[type="submit"]').click();
  await expect(page.locator('#registrationTxList')).toContainText('E2E ویرایش مبلغ و حساب');

  const before = await page.locator('#analyticsAccounts').innerText();
  await page.locator('#registrationTxList [data-edit-tx]').first().click();
  await expect(page.locator('#txForm button[type="submit"]')).toContainText('ذخیره تغییرات');
  await page.locator('#type').selectOption('expense');
  await page.locator('#amount').fill('250000');
  await page.locator('#category').selectOption({ label: 'سایر' });
  await page.locator('#account').selectOption({ label: 'حساب بانکی' });
  await page.locator('#date').fill('1405/09/23');
  await page.locator('#note').fill('E2E ویرایش‌شده و منتقل‌شده');
  await page.locator('#txForm button[type="submit"]').click();

  await expect(page.locator('#list')).toContainText('E2E ویرایش‌شده و منتقل‌شده');
  await expect.poll(() => page.evaluate(() => {
    const rows = JSON.parse(localStorage.getItem('hesabyar_transactions_v1') || '[]');
    const tx = rows.find(x => x.note === 'E2E ویرایش‌شده و منتقل‌شده');
    return tx && { amount: tx.amount, account: tx.account, type: tx.type, category: tx.category, date: tx.date };
  })).toEqual({ amount: 250000, account: 'حساب بانکی', type: 'expense', category: 'سایر', date: '2026-12-14' });
  await expect.poll(() => page.evaluate(() => {
    const digits = value => String(value).replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d)).replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d));
    const parse = value => { const raw = digits(value).replace(/[٬,،\s\u200e\u200f]/g, ''); const negative = /[-−]/.test(raw); const n = Number(raw.replace(/[-−]/g, '')); return negative ? -n : n; };
    return Object.fromEntries([...document.querySelectorAll('#accountList .metric')].map(row => [row.querySelector('small')?.textContent.trim(), parse(row.querySelector('strong')?.textContent)]));
  })).toEqual({ 'نقدی': 0, 'حساب بانکی': -250000 });

  const after = await page.locator('#analyticsAccounts').innerText();
  expect(after).not.toBe(before);

  await page.evaluate(() => window.HesabyarVault.flush());
  await page.reload({ waitUntil: 'domcontentloaded' });
  await expect(page.locator('#quickAdd')).toBeVisible({ timeout: 45000 });
  await expect.poll(() => page.evaluate(() => !!window.HesabyarVault?.enabled), { timeout: 45000 }).toBe(true);
  await page.locator('#menuToggle').click();
  const drawer = page.locator('#appDrawer');
  await expect(drawer).toHaveAttribute('aria-hidden', 'false');
  // The drawer is an independently scrollable panel. Scroll its own viewport
  // before selecting a lower item; scrolling the document cannot reveal it.
  const transactionsNav = drawer.locator('[data-target="transactionsSection"]');
  await drawer.evaluate(el => { el.scrollTop = el.scrollHeight; });
  await expect(transactionsNav).toBeInViewport();
  await transactionsNav.click();
  await expect(page.locator('#list')).toContainText('E2E ویرایش‌شده و منتقل‌شده');
  await expect.poll(() => page.evaluate(() => {
    const rows = JSON.parse(localStorage.getItem('hesabyar_transactions_v1') || '[]');
    const tx = rows.find(x => x.note === 'E2E ویرایش‌شده و منتقل‌شده');
    return tx && { amount: tx.amount, account: tx.account, type: tx.type, category: tx.category, date: tx.date };
  })).toEqual({ amount: 250000, account: 'حساب بانکی', type: 'expense', category: 'سایر', date: '2026-12-14' });

  await page.locator('#list [data-edit-tx]').first().click();
  await page.locator('#amount').fill('999999');
  await page.locator('[data-cancel-tx-edit]').click();
  await expect(page.locator('#list')).toContainText('E2E ویرایش‌شده و منتقل‌شده');
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('hesabyar_transactions_v1') || '[]').find(x => x.note === 'E2E ویرایش‌شده و منتقل‌شده')?.amount)).toBe(250000);
  expect(pageErrors, 'transaction editing must not cause runtime errors').toEqual([]);
});
