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
