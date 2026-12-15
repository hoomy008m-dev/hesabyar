const { test, expect } = require('@playwright/test');
const fs = require('node:fs/promises');

test('financial reports render, filter transactions, and export a readable CSV', async ({ page }) => {
  const pageErrors = [];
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
  page.on('pageerror', error => pageErrors.push(error.message));

  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await expect(page.locator('#quickAdd')).toBeVisible({ timeout: 45000 });
  await expect.poll(() => page.evaluate(() => !!window.HesabyarVault?.enabled), { timeout: 45000 }).toBe(true);

  // Seed isolated synthetic income and expense records through the real UI.
  await page.locator('#quickAdd').click();
  await page.locator('#type').selectOption('income');
  await page.locator('#amount').fill('900000');
  await page.locator('#note').fill('E2E گزارش درآمد');
  await page.locator('#txForm button[type="submit"]').click();
  await expect(page.locator('#registrationTxList')).toContainText('E2E گزارش درآمد');

  // The transaction form remains open after saving the first record.
  await page.locator('#type').selectOption('expense');
  await page.locator('#amount').fill('250000');
  await page.locator('#note').fill('E2E گزارش هزینه');
  await page.locator('#txForm button[type="submit"]').click();
  await expect(page.locator('#registrationTxList')).toContainText('E2E گزارش هزینه');

  await page.locator('#menuToggle').click();
  await page.locator('#appDrawer [data-target="reportsSection"]').click();
  await expect(page.locator('#reportsSection')).toBeVisible();
  await expect(page.locator('#reportKpis')).not.toBeEmpty();
  await expect(page.locator('#integratedBalanceSheet')).not.toBeEmpty();
  await expect(page.locator('#integratedAccounts')).not.toBeEmpty();
  await expect(page.locator('#reportTransactions')).toContainText('E2E گزارش درآمد');
  await expect(page.locator('#reportTransactions')).toContainText('E2E گزارش هزینه');

  // Filter to one synthetic record and ensure the report table follows the filter.
  await page.locator('#reportSearch').fill('E2E گزارش درآمد');
  await page.locator('#applyReportFilters').click();
  await expect(page.locator('#reportTransactions')).toContainText('E2E گزارش درآمد');
  await expect(page.locator('#reportTransactions')).not.toContainText('E2E گزارش هزینه');

  // Export must produce a non-empty CSV containing the filtered record.
  const downloadPromise = page.waitForEvent('download');
  await page.locator('#exportReportCsv').click();
  const download = await downloadPromise;
  const filePath = await download.path();
  expect(filePath).toBeTruthy();
  const csv = await fs.readFile(filePath, 'utf8');
  expect(csv).toContain('E2E گزارش درآمد');
  expect(csv).not.toContain('E2E گزارش هزینه');
  expect(csv.length).toBeGreaterThan(40);

  expect(pageErrors, 'financial reports must not cause browser runtime errors').toEqual([]);
});


test('fiscal close is disabled when a balanced manual voucher references an unknown account', async ({ page }) => {
  await page.addInitScript(() => {
    const prompts = ['Hesabyar-E2E-Vault-2026!', 'Hesabyar-E2E-Vault-2026!'];
    window.prompt = () => prompts.shift() || 'Hesabyar-E2E-Vault-2026!';
    window.confirm = () => true;
    window.alert = () => {};
  });
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await expect(page.locator('#quickAdd')).toBeVisible({ timeout: 45000 });
  await expect.poll(() => page.evaluate(() => !!window.HesabyarVault?.enabled), { timeout: 45000 }).toBe(true);

  await page.locator('#quickAdd').click();
  await page.locator('#date').fill('1404/05/01');
  await page.locator('#type').selectOption('income');
  await page.locator('#amount').fill('100000');
  await page.locator('#note').fill('E2E درآمد سال مالی نامعتبر');
  await page.locator('#txForm button[type="submit"]').click();
  await expect(page.locator('#registrationTxList')).toContainText('E2E درآمد سال مالی نامعتبر');

  await page.evaluate(() => {
    const journalKey = 'hesabyar_journal_entries_v1';
    const chartKey = 'hesabyar_chart_accounts_v1';
    const entries = JSON.parse(localStorage.getItem(journalKey) || '[]');
    const chart = JSON.parse(localStorage.getItem(chartKey) || '[]');
    const revenue = chart.find(account => account.type === 'revenue');
    if (!revenue) throw new Error('Expected generated revenue account was not found');
    const id = Math.max(0, ...entries.map(entry => Number(entry.id) || 0)) + 1;
    entries.push({
      id,
      date: '2025-07-23',
      description: 'E2E سند متوازن با کد حساب ناموجود',
      lines: [
        { accountCode: '999999', debit: 1, credit: 0 },
        { accountCode: String(revenue.code), debit: 0, credit: 1 }
      ]
    });
    localStorage.setItem(journalKey, JSON.stringify(entries));
  });

  await page.reload({ waitUntil: 'domcontentloaded' });
  await expect(page.locator('#quickAdd')).toBeVisible({ timeout: 45000 });
  await expect.poll(() => page.evaluate(() => !!window.HesabyarVault?.enabled), { timeout: 45000 }).toBe(true);
  await page.locator('#menuToggle').click();
  await page.locator('#appDrawer [data-target="accountingSection"]').click();
  await expect(page.locator('#accountingSection')).toBeVisible();
  await page.locator('#fsFrom').fill('1404/01/01');
  await page.locator('#fsTo').fill('1404/12/29');
  await page.locator('#fsAsOf').fill('1404/12/29');
  await page.locator('#fsRefresh').click();

  await expect(page.locator('#fsBalanceSheet')).toContainText('کد حساب ناموجود: 999999');
  await expect(page.locator('#fsCloseYear')).toBeDisabled();
});


test('operational transaction report and general-ledger profit differ transparently for manual vouchers', async ({ page }) => {
  await page.addInitScript(() => {
    const prompts = ['Hesabyar-E2E-Vault-2026!', 'Hesabyar-E2E-Vault-2026!'];
    window.prompt = () => prompts.shift() || 'Hesabyar-E2E-Vault-2026!';
    window.confirm = () => true;
    window.alert = () => {};
  });
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await expect(page.locator('#quickAdd')).toBeVisible({ timeout: 45000 });
  await expect.poll(() => page.evaluate(() => !!window.HesabyarVault?.enabled), { timeout: 45000 }).toBe(true);
  await page.locator('#quickAdd').click();
  await page.locator('#type').selectOption('income');
  await page.locator('#amount').fill('1000');
  await page.locator('#note').fill('E2E درآمد عملیاتی');
  await page.locator('#txForm button[type="submit"]').click();
  await expect(page.locator('#registrationTxList')).toContainText('E2E درآمد عملیاتی');

  await page.locator('#menuToggle').click();
  await page.locator('#appDrawer [data-target="accountingSection"]').click();
  const codes = await page.evaluate(() => {
    const chart = JSON.parse(localStorage.getItem('hesabyar_chart_accounts_v1') || '[]');
    return {
      receivable: String(chart.find(account => account.sourceKey === 'system:receivable')?.code || ''),
      revenue: String(chart.find(account => account.type === 'revenue')?.code || '')
    };
  });
  expect(codes.receivable).not.toBe('');
  expect(codes.revenue).not.toBe('');
  await page.locator('#journalDate').fill(await page.locator('#date').inputValue());
  await page.locator('#journalDescription').fill('E2E درآمد فقط در دفتر کل');
  await page.locator('#journalLines .journal-line').nth(0).locator('.j-account').selectOption(codes.receivable);
  await page.locator('#journalLines .journal-line').nth(0).locator('.j-debit').fill('100');
  await page.locator('#journalLines .journal-line').nth(1).locator('.j-account').selectOption(codes.revenue);
  await page.locator('#journalLines .journal-line').nth(1).locator('.j-credit').fill('100');
  await page.locator('#journalSubmitBtn').click();
  await expect(page.locator('#journalList')).toContainText('E2E درآمد فقط در دفتر کل');

  await page.locator('#menuToggle').click();
  await page.locator('#appDrawer [data-target="reportsSection"]').click();
  const reportDate = await page.locator('#date').inputValue();
  await page.locator('#reportFrom').fill(reportDate);
  await page.locator('#reportTo').fill(reportDate);
  const totals = await page.evaluate(() => {
    const report = window.getFilteredReport();
    const operationalIncome = report.rows.filter(row => row.type === 'income' && row.debtId == null)
      .reduce((sum, row) => sum + Number(row.amount), 0);
    const chart = JSON.parse(localStorage.getItem('hesabyar_chart_accounts_v1') || '[]');
    const revenueCodes = new Set(chart.filter(account => account.type === 'revenue').map(account => String(account.code)));
    const entries = JSON.parse(localStorage.getItem('hesabyar_journal_entries_v1') || '[]');
    const ledgerIncome = entries.flatMap(entry => entry.lines || [])
      .filter(line => revenueCodes.has(String(line.accountCode)))
      .reduce((sum, line) => sum + Number(line.credit || 0) - Number(line.debit || 0), 0);
    return { operationalIncome, ledgerIncome };
  });
  expect(totals.operationalIncome).toBe(1000);
  expect(totals.ledgerIncome).toBe(1100);
  await expect(page.locator('#reportsSection')).toContainText('گزارش‌های عملیاتی تراکنش‌ها');
  await expect(page.locator('#reportsSection')).toContainText('اسناد دستی دفتر کل در ارقام این بخش وارد نمی‌شوند');
  await expect(page.locator('#accountingSection')).toContainText('صورت‌های مالی این بخش بر مبنای اسناد دفتر کل هستند');
});
