const { test, expect } = require('@playwright/test');

async function startApp(page) {
  const pageErrors = [];
  page.on('pageerror', error => pageErrors.push(error.message));
  await page.addInitScript(() => {
    const prompts = [
      'Hesabyar-E2E-Vault-2026!',
      'Hesabyar-E2E-Vault-2026!',
      'Hesabyar-E2E-Backup-2026!',
      'Hesabyar-E2E-Backup-2026!'
    ];
    window.prompt = () => prompts.shift() || 'Hesabyar-E2E-Backup-2026!';
    window.confirm = () => true;
    window.alert = () => {};
  });
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await expect(page.locator('#quickAdd')).toBeVisible({ timeout: 45000 });
  await expect.poll(() => page.evaluate(() => !!window.HesabyarVault?.enabled), { timeout: 45000 }).toBe(true);
  return pageErrors;
}

async function openChecks(page) {
  await page.locator('#menuToggle').click();
  await page.locator('#appDrawer [data-target="assetsSection"]').click();
  await expect(page.locator('#checkForm')).toBeVisible();
}

test('check lifecycle preserves cash integrity through clear, bounce, and encrypted reload', async ({ page }) => {
  const pageErrors = await startApp(page);
  await openChecks(page);

  const dueDate = await page.locator('#date').inputValue();
  await page.locator('#checkDirection').selectOption('received');
  await page.locator('#checkNumber').fill('E2E-REC-001');
  await page.locator('#checkPerson').fill('طرف حساب آزمایشی');
  await page.locator('#checkAmount').fill('250000');
  await page.locator('#checkDate').fill(dueDate);
  await page.locator('#checkAccount').selectOption('نقدی');
  await page.locator('#checkBank').fill('بانک آزمایشی');
  await page.locator('#checkForm button[type="submit"]').click();

  await expect(page.locator('#checkList')).toContainText('E2E-REC-001');
  await expect(page.locator('#checkList')).toContainText('در انتظار');
  let state = await page.evaluate(() => ({
    checks: JSON.parse(localStorage.getItem('hesabyar_checks_v1') || '[]'),
    transactions: JSON.parse(localStorage.getItem('hesabyar_transactions_v1') || '[]')
  }));
  expect(state.checks).toHaveLength(1);
  expect(state.checks[0].status).toBe('pending');
  expect(state.transactions.filter(x => Number(x.checkId) === Number(state.checks[0].id))).toHaveLength(0);

  await page.locator('#checkList [data-cclear]').click();
  await page.locator('#hesabyarConfirmDialog .app-confirm-accept').click();
  await expect(page.locator('#checkList')).toContainText('وصول/پرداخت‌شده');
  state = await page.evaluate(() => ({
    checks: JSON.parse(localStorage.getItem('hesabyar_checks_v1') || '[]'),
    transactions: JSON.parse(localStorage.getItem('hesabyar_transactions_v1') || '[]')
  }));
  const clearedCheck = state.checks[0];
  expect(clearedCheck.status).toBe('cleared');
  const original = state.transactions.filter(x => Number(x.checkId) === Number(clearedCheck.id) && !x.reversalOfCheckId);
  expect(original).toHaveLength(1);
  expect(original[0]).toMatchObject({ type: 'income', amount: 250000, account: 'نقدی' });

  await page.locator('#checkList [data-cbounce]').click();
  await page.locator('#hesabyarConfirmDialog .app-confirm-accept').click();
  await expect(page.locator('#checkList')).toContainText('برگشتی');
  state = await page.evaluate(() => ({
    checks: JSON.parse(localStorage.getItem('hesabyar_checks_v1') || '[]'),
    transactions: JSON.parse(localStorage.getItem('hesabyar_transactions_v1') || '[]')
  }));
  expect(state.checks[0].status).toBe('bounced');
  const reversals = state.transactions.filter(x => Number(x.reversalOfCheckId) === Number(clearedCheck.id));
  expect(reversals).toHaveLength(1);
  expect(reversals[0]).toMatchObject({ type: 'expense', amount: 250000, account: 'نقدی' });

  // A bounced check has no repeatable clear/bounce action.
  await expect(page.locator('#checkList [data-cclear], #checkList [data-cbounce]')).toHaveCount(0);
  await page.evaluate(() => window.HesabyarVault.flush());
  await page.reload({ waitUntil: 'domcontentloaded' });
  await expect(page.locator('#quickAdd')).toBeVisible({ timeout: 45000 });
  await expect.poll(() => page.evaluate(() => !!window.HesabyarVault?.enabled), { timeout: 45000 }).toBe(true);
  await openChecks(page);
  await expect(page.locator('#checkList')).toContainText('E2E-REC-001');
  await expect(page.locator('#checkList')).toContainText('برگشتی');
  state = await page.evaluate(() => ({
    checks: JSON.parse(localStorage.getItem('hesabyar_checks_v1') || '[]'),
    transactions: JSON.parse(localStorage.getItem('hesabyar_transactions_v1') || '[]')
  }));
  expect(state.transactions.filter(x => Number(x.reversalOfCheckId) === Number(state.checks[0].id))).toHaveLength(1);
  expect(pageErrors, 'check workflow must not create runtime errors').toEqual([]);
});

test('bouncing a pending issued check does not create cash transactions', async ({ page }) => {
  const pageErrors = await startApp(page);
  await openChecks(page);
  const dueDate = await page.locator('#date').inputValue();
  await page.locator('#checkDirection').selectOption('issued');
  await page.locator('#checkNumber').fill('E2E-ISS-001');
  await page.locator('#checkPerson').fill('گیرنده آزمایشی');
  await page.locator('#checkAmount').fill('90000');
  await page.locator('#checkDate').fill(dueDate);
  await page.locator('#checkAccount').selectOption('حساب بانکی');
  await page.locator('#checkForm button[type="submit"]').click();
  await expect(page.locator('#checkList')).toContainText('E2E-ISS-001');

  const before = await page.evaluate(() => JSON.parse(localStorage.getItem('hesabyar_transactions_v1') || '[]').length);
  await page.locator('#checkList [data-cbounce]').click();
  await page.locator('#hesabyarConfirmDialog .app-confirm-accept').click();
  await expect(page.locator('#checkList')).toContainText('برگشتی');
  const after = await page.evaluate(() => ({
    count: JSON.parse(localStorage.getItem('hesabyar_transactions_v1') || '[]').length,
    check: JSON.parse(localStorage.getItem('hesabyar_checks_v1') || '[]')[0]
  }));
  expect(after.count).toBe(before);
  expect(after.check.status).toBe('bounced');
  expect(pageErrors, 'pending bounce must not create runtime errors').toEqual([]);
});
