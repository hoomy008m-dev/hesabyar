const { test, expect } = require('@playwright/test');
const { startFinancialApp, openSection } = require('./financial-workflow-helpers.cjs');

test('manual journal keeps the form and rolls back when accounting sync fails', async ({ page }) => {
  const pageErrors = await startFinancialApp(page);
  await openSection(page, 'accountingSection');
  const codes = await page.evaluate(() => {
    const chart = JSON.parse(localStorage.getItem('hesabyar_chart_accounts_v1') || '[]');
    return {
      asset: String(chart.find(account => account.sourceKey === 'system:receivable')?.code || ''),
      equity: String(chart.find(account => account.sourceKey === 'system:equity')?.code || '')
    };
  });
  expect(codes.asset).not.toBe('');
  expect(codes.equity).not.toBe('');

  const before = await page.evaluate(() => JSON.parse(localStorage.getItem('hesabyar_journal_entries_v1') || '[]'));
  await page.locator('#journalDate').fill(await page.locator('#date').inputValue());
  await page.locator('#journalDescription').fill('E2E سند دستی اتمیک');
  await page.locator('#journalLines .journal-line').nth(0).locator('.j-account').selectOption(codes.asset);
  await page.locator('#journalLines .journal-line').nth(0).locator('.j-debit').fill('100');
  await page.locator('#journalLines .journal-line').nth(0).locator('.j-credit').fill('0');
  await page.locator('#journalLines .journal-line').nth(1).locator('.j-account').selectOption(codes.equity);
  await page.locator('#journalLines .journal-line').nth(1).locator('.j-debit').fill('0');
  await page.locator('#journalLines .journal-line').nth(1).locator('.j-credit').fill('100');

  await page.evaluate(() => {
    window.__originalAccountingSync = window.syncAccountingSourcesInternal;
    window.syncAccountingSourcesInternal = () => { throw new Error('injected accounting sync failure'); };
  });
  await page.locator('#journalSubmitBtn').click();
  await expect(page.locator('#journalDescription')).toHaveValue('E2E سند دستی اتمیک');
  let entries = await page.evaluate(() => JSON.parse(localStorage.getItem('hesabyar_journal_entries_v1') || '[]'));
  expect(entries).toEqual(before);

  await page.evaluate(() => { window.syncAccountingSourcesInternal = window.__originalAccountingSync; });
  await page.locator('#journalSubmitBtn').click();
  await expect(page.locator('#journalDescription')).toHaveValue('');
  entries = await page.evaluate(() => JSON.parse(localStorage.getItem('hesabyar_journal_entries_v1') || '[]'));
  expect(entries.filter(entry => entry.description === 'E2E سند دستی اتمیک')).toHaveLength(1);
  expect(pageErrors, 'manual journal atomic flow must not create runtime errors').toEqual([]);
});

test('fiscal close and reopen roll back when accounting synchronization fails', async ({ page }) => {
  const pageErrors = await startFinancialApp(page);
  await page.locator('#quickAdd').click();
  await page.locator('#date').fill('1404/05/01');
  await page.locator('#type').selectOption('income');
  await page.locator('#amount').fill('100000');
  await page.locator('#note').fill('E2E درآمد برای بستن سال');
  await page.locator('#txForm button[type="submit"]').click();
  await expect(page.locator('#registrationTxList')).toContainText('E2E درآمد برای بستن سال');

  await openSection(page, 'accountingSection');
  await page.locator('#fsFrom').fill('1404/01/01');
  await page.locator('#fsTo').fill('1404/12/29');
  await page.locator('#fsAsOf').fill('1404/12/29');
  await page.locator('#fsRefresh').click();
  await expect(page.locator('#fsCloseYear')).toBeEnabled();

  await page.evaluate(() => {
    window.__originalAccountingSync = window.syncAccountingSourcesInternal;
    window.syncAccountingSourcesInternal = () => { throw new Error('injected close sync failure'); };
  });
  await page.locator('#fsCloseYear').click();
  let closings = await page.evaluate(() => JSON.parse(localStorage.getItem('hesabyar_journal_entries_v1') || '[]').filter(entry => entry.sourceKey === 'closing:1404'));
  expect(closings).toHaveLength(0);

  await page.evaluate(() => { window.syncAccountingSourcesInternal = window.__originalAccountingSync; });
  await page.locator('#fsCloseYear').click();
  closings = await page.evaluate(() => JSON.parse(localStorage.getItem('hesabyar_journal_entries_v1') || '[]').filter(entry => entry.sourceKey === 'closing:1404'));
  expect(closings).toHaveLength(1);
  expect(closings[0].date).toBe('2026-03-20');

  await page.evaluate(() => {
    window.__originalAccountingSync = window.syncAccountingSourcesInternal;
    window.syncAccountingSourcesInternal = () => { throw new Error('injected reopen sync failure'); };
  });
  await page.locator('#fsReopenYear').click();
  closings = await page.evaluate(() => JSON.parse(localStorage.getItem('hesabyar_journal_entries_v1') || '[]').filter(entry => entry.sourceKey === 'closing:1404'));
  expect(closings).toHaveLength(1);

  await page.evaluate(() => { window.syncAccountingSourcesInternal = window.__originalAccountingSync; });
  await page.locator('#fsReopenYear').click();
  closings = await page.evaluate(() => JSON.parse(localStorage.getItem('hesabyar_journal_entries_v1') || '[]').filter(entry => entry.sourceKey === 'closing:1404'));
  expect(closings).toHaveLength(0);
  expect(pageErrors, 'fiscal close/reopen atomic flow must not create runtime errors').toEqual([]);
});
