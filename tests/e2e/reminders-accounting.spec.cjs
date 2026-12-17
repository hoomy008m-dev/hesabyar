const { test, expect } = require('@playwright/test');

test('payment reminders and balanced manual journal vouchers persist through encrypted reload', async ({ page }) => {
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
  await page.locator('#appDrawer [data-target="remindersSection"]').click();
  await page.locator('#remTitle').fill('E2E یادآوری پرداخت');
  await page.locator('#remAmount').fill('125000');
  await page.locator('#remTime').fill('09:00');
  await page.locator('#remRepeat').selectOption('monthly');
  await page.locator('#reminderForm button[type="submit"]').click();
  await expect(page.locator('#reminderList')).toContainText('E2E یادآوری پرداخت');
  await expect(page.locator('#reminderList')).toContainText('تکرار ماهانه');
  await page.evaluate(async () => {
    const key = 'hesabyar_reminders_v1';
    const rows = JSON.parse(localStorage.getItem(key) || '[]');
    rows[0] = { ...rows[0], date: '2020-01-01', anchorDate: '2020-01-01', notified: '' };
    localStorage.setItem(key, JSON.stringify(rows));
    await window.HesabyarVault.flush();
  });

  await page.locator('#menuToggle').click();
  await page.locator('#appDrawer [data-target="accountingSection"]').click();
  await expect(page.locator('#journalLines .journal-line')).toHaveCount(2);
  const manualAccounts = await page.evaluate(() => {
    const chart = JSON.parse(localStorage.getItem('hesabyar_chart_accounts_v1') || '[]');
    return {
      receivable: String(chart.find(account => account.sourceKey === 'system:receivable')?.code || ''),
      equity: String(chart.find(account => account.sourceKey === 'system:equity')?.code || '')
    };
  });
  expect(manualAccounts.receivable).not.toBe('');
  expect(manualAccounts.equity).not.toBe('');
  await expect(page.locator('#journalLines .journal-line').first().locator('.j-account option[value="1001"]')).toBeDisabled();
  await expect(page.locator('#journalLines .journal-line').first().locator('.j-account option[value="1002"]')).toBeDisabled();
  await page.locator('#journalDate').fill(await page.locator('#date').inputValue());
  await page.locator('#journalDescription').fill('E2E سند دستی متوازن');
  await page.locator('#journalLines .journal-line').nth(0).locator('.j-account').selectOption(manualAccounts.receivable);
  await page.locator('#journalLines .journal-line').nth(1).locator('.j-account').selectOption(manualAccounts.equity);
  await page.locator('#journalLines .journal-line').nth(0).locator('.j-debit').fill('500000');
  await page.locator('#journalLines .journal-line').nth(1).locator('.j-credit').fill('499000');
  await expect(page.locator('#journalTotals')).toContainText('نامتوازن');
  await page.locator('#journalLines .journal-line').nth(1).locator('.j-credit').fill('500000');
  await expect(page.locator('#journalTotals')).toContainText('متوازن');
  await page.locator('#journalForm button[type="submit"]').click();
  await expect(page.locator('#journalList')).toContainText('E2E سند دستی متوازن');
  await expect(page.locator('#trialBalance')).not.toBeEmpty();

  await page.evaluate(() => window.HesabyarVault.flush());
  await page.reload({ waitUntil: 'domcontentloaded' });
  await expect(page.locator('#quickAdd')).toBeVisible({ timeout: 45000 });
  await expect.poll(() => page.evaluate(() => !!window.HesabyarVault?.enabled), { timeout: 45000 }).toBe(true);
  await expect(page.locator('#missedReminderBanner')).toBeVisible();
  await expect(page.locator('#missedReminderBanner')).toContainText('E2E یادآوری پرداخت');
  await page.locator('#menuToggle').click();
  await page.locator('#appDrawer [data-target="remindersSection"]').click();
  await expect(page.locator('#reminderList')).toContainText('E2E یادآوری پرداخت');
  await page.locator('#menuToggle').click();
  await page.locator('#appDrawer [data-target="accountingSection"]').click();
  await expect(page.locator('#journalList')).toContainText('E2E سند دستی متوازن');
  expect(pageErrors, 'reminders and accounting must not cause runtime errors').toEqual([]);
});
