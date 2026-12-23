const { test, expect } = require('@playwright/test');
const { startFinancialApp, openSection, answerInput, acceptConfirmation, failNextJournalWrite, rawFinancialStorage } = require('./financial-workflow-helpers.cjs');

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


test('transfer form and both account balances roll back when accounting sync fails', async ({ page }) => {
  const pageErrors = await startFinancialApp(page);
  await page.locator('#quickAdd').click();
  await page.locator('#type').selectOption('income');
  await page.locator('#amount').fill('500000');
  await page.locator('#note').fill('E2E موجودی انتقال');
  await page.locator('#txForm button[type="submit"]').click();
  await expect(page.locator('#registrationTxList')).toContainText('E2E موجودی انتقال');

  await openSection(page, 'transfersSection');
  await page.locator('#transferFrom').selectOption({ label: 'نقدی' });
  await page.locator('#transferTo').selectOption({ label: 'حساب بانکی' });
  await page.locator('#transferAmount').fill('100000');
  await page.locator('#transferNote').fill('E2E انتقال اتمیک');
  const before = await page.evaluate(() => JSON.parse(localStorage.getItem('hesabyar_transfers_v1') || '[]'));

  await page.evaluate(() => {
    window.__originalAccountingSync = window.syncAccountingSourcesInternal;
    window.syncAccountingSourcesInternal = () => { throw new Error('injected transfer sync failure'); };
  });
  await page.locator('#transferForm button[type="submit"]').click();
  await expect(page.locator('#transferAmount')).not.toHaveValue('');
  let transfers = await page.evaluate(() => JSON.parse(localStorage.getItem('hesabyar_transfers_v1') || '[]'));
  expect(transfers).toEqual(before);

  await page.evaluate(() => { window.syncAccountingSourcesInternal = window.__originalAccountingSync; });
  await page.locator('#transferForm button[type="submit"]').click();
  await expect(page.locator('#transferAmount')).toHaveValue('');
  transfers = await page.evaluate(() => JSON.parse(localStorage.getItem('hesabyar_transfers_v1') || '[]'));
  expect(transfers.filter(row => row.note === 'E2E انتقال اتمیک')).toHaveLength(1);

  await page.evaluate(() => {
    window.__originalAccountingSync = window.syncAccountingSourcesInternal;
    window.syncAccountingSourcesInternal = () => { throw new Error('injected transfer delete sync failure'); };
  });
  await page.locator('#transferList [data-transfer-delete]').click();
  await acceptConfirmation(page);
  transfers = await page.evaluate(() => JSON.parse(localStorage.getItem('hesabyar_transfers_v1') || '[]'));
  expect(transfers.filter(row => row.note === 'E2E انتقال اتمیک')).toHaveLength(1);
  await page.evaluate(() => { window.syncAccountingSourcesInternal = window.__originalAccountingSync; });
  await page.locator('#transferList [data-transfer-delete]').click();
  await acceptConfirmation(page);
  transfers = await page.evaluate(() => JSON.parse(localStorage.getItem('hesabyar_transfers_v1') || '[]'));
  expect(transfers.filter(row => row.note === 'E2E انتقال اتمیک')).toHaveLength(0);
  expect(pageErrors, 'transfer rollback and retry must not create runtime errors').toEqual([]);
});


test('debt deletion restores the debt and linked payment when accounting sync fails', async ({ page }) => {
  const pageErrors = await startFinancialApp(page);
  await page.locator('#quickAdd').click();
  await page.locator('#type').selectOption('income');
  await page.locator('#amount').fill('100000');
  await page.locator('#note').fill('E2E وجه برای تسویه');
  await page.locator('#txForm button[type="submit"]').click();

  await openSection(page, 'debtsSection');
  await page.locator('#debtType').selectOption('payable');
  await page.locator('#debtPerson').fill('طلبکار تست');
  await page.locator('#debtAmount').fill('50000');
  await page.locator('#debtAccount').selectOption({ label: 'نقدی' });
  await page.locator('#debtForm button[type="submit"]').click();
  await expect(page.locator('#debtList')).toContainText('طلبکار تست');

  await page.locator('#debtList [data-debt-pay]').click();
  await answerInput(page, '20000');
  await answerInput(page, 'نقدی');
  await expect(page.locator('#debtList')).toContainText('تسویه‌شده');

  const before = await page.evaluate(() => ({
    debts: JSON.parse(localStorage.getItem('hesabyar_debts_v1') || '[]'),
    items: JSON.parse(localStorage.getItem('hesabyar_transactions_v1') || '[]')
  }));
  expect(before.debts).toHaveLength(1);
  expect(before.items.some(item => item.debtId != null)).toBe(true);

  await page.evaluate(() => {
    window.__originalAccountingSync = window.syncAccountingSourcesInternal;
    window.syncAccountingSourcesInternal = () => { throw new Error('injected debt delete sync failure'); };
  });
  await page.locator('#debtList [data-debt-delete]').click();
  await acceptConfirmation(page);
  await expect(page.locator('#debtList')).toContainText('طلبکار تست');
  let after = await page.evaluate(() => ({
    debts: JSON.parse(localStorage.getItem('hesabyar_debts_v1') || '[]'),
    items: JSON.parse(localStorage.getItem('hesabyar_transactions_v1') || '[]')
  }));
  expect(after.debts).toEqual(before.debts);
  expect(after.items).toEqual(before.items);

  await page.evaluate(() => { window.syncAccountingSourcesInternal = window.__originalAccountingSync; });
  await page.locator('#debtList [data-debt-delete]').click();
  await acceptConfirmation(page);
  after = await page.evaluate(() => ({
    debts: JSON.parse(localStorage.getItem('hesabyar_debts_v1') || '[]'),
    items: JSON.parse(localStorage.getItem('hesabyar_transactions_v1') || '[]')
  }));
  expect(after.debts).toHaveLength(0);
  expect(after.items.some(item => item.debtId != null)).toBe(false);
  expect(pageErrors, 'debt rollback and retry must not create runtime errors').toEqual([]);
});


test('unknown account codes and invalid voucher dates block fiscal close', async ({ page }) => {
  await startFinancialApp(page);
  await page.locator('#quickAdd').click();
  await page.locator('#date').fill('1404/05/01');
  await page.locator('#type').selectOption('income');
  await page.locator('#amount').fill('100000');
  await page.locator('#note').fill('E2E درآمد سال مالی');
  await page.locator('#txForm button[type="submit"]').click();
  await expect(page.locator('#registrationTxList')).toContainText('E2E درآمد سال مالی');

  await openSection(page, 'accountingSection');
  await page.evaluate(() => {
    const chart = JSON.parse(localStorage.getItem('hesabyar_chart_accounts_v1') || '[]');
    const revenue = chart.find(account => account.type === 'revenue');
    const receivable = chart.find(account => account.sourceKey === 'system:receivable');
    const equity = chart.find(account => account.sourceKey === 'system:equity');
    const entries = JSON.parse(localStorage.getItem('hesabyar_journal_entries_v1') || '[]');
    const nextId = Math.max(0, ...entries.map(entry => Number(entry.id) || 0)) + 1;
    entries.push({
      id: nextId, date: '2025-08-01', description: 'سند با کد حساب ناموجود',
      lines: [
        { accountCode: '999999', debit: 100, credit: 0 },
        { accountCode: String(revenue.code), debit: 0, credit: 100 }
      ]
    });
    entries.push({
      id: nextId + 1, date: '2026-99-99', description: 'سند با تاریخ نامعتبر',
      lines: [
        { accountCode: String(receivable.code), debit: 50, credit: 0 },
        { accountCode: String(equity.code), debit: 0, credit: 50 }
      ]
    });
    localStorage.setItem('hesabyar_journal_entries_v1', JSON.stringify(entries));
  });
  await page.evaluate(() => window.HesabyarVault.flush());
  await page.reload({ waitUntil: 'domcontentloaded' });
  await expect(page.locator('#quickAdd')).toBeVisible({ timeout: 45000 });
  await expect.poll(() => page.evaluate(() => !!window.HesabyarVault?.enabled), { timeout: 45000 }).toBe(true);
  await openSection(page, 'accountingSection');
  await page.locator('#fsFrom').fill('1404/01/01');
  await page.locator('#fsTo').fill('1404/12/29');
  await page.locator('#fsAsOf').fill('1404/12/29');
  await page.locator('#fsRefresh').click();
  await expect(page.locator('#fsBalanceSheet')).toContainText('کد حساب ناموجود');
  await expect(page.locator('#fsBalanceSheet')).toContainText('تاریخ سند نامعتبر');
  await expect(page.locator('#fsCloseYear')).toBeDisabled();
});


test('transaction form and transaction storage roll back when journal persistence fails', async ({ page }) => {
  const pageErrors = await startFinancialApp(page);
  // Establish a stable precondition: startup may lazily materialize an empty journal key.
  // Flush it before taking the rollback snapshot so the test measures only this operation.
  await page.evaluate(async () => {
    localStorage.setItem('hesabyar_journal_entries_v1', '[]');
    await window.HesabyarVault?.flush?.();
  });
  const before = await rawFinancialStorage(page);
  await page.locator('#quickAdd').click();
  await page.locator('#type').selectOption('income');
  await page.locator('#amount').fill('25000');
  await page.locator('#note').fill('E2E تراکنش با rollback');

  await failNextJournalWrite(page);
  await page.locator('#txForm button[type="submit"]').click();
  await expect(page.locator('#amount')).not.toHaveValue('');
  await expect(page.locator('#note')).toHaveValue('E2E تراکنش با rollback');
  const afterFailedCommit = await rawFinancialStorage(page);
  expect(afterFailedCommit, 'failed transaction must restore the exact storage snapshot; before=' + JSON.stringify(before) + '; after=' + JSON.stringify(afterFailedCommit)).toEqual(before);

  await page.locator('#txForm button[type="submit"]').click();
  await expect(page.locator('#registrationTxList')).toContainText('E2E تراکنش با rollback');
  await expect(page.locator('#amount')).toHaveValue('');
  const state = await page.evaluate(() => ({
    items: JSON.parse(localStorage.getItem('hesabyar_transactions_v1') || '[]'),
    journal: JSON.parse(localStorage.getItem('hesabyar_journal_entries_v1') || '[]')
  }));
  expect(state.items.filter(item => item.note === 'E2E تراکنش با rollback')).toHaveLength(1);
  expect(state.journal.filter(entry => String(entry.sourceKey || '').startsWith('tx:'))).toHaveLength(1);
  expect(pageErrors, 'transaction rollback and retry must not create runtime errors').toEqual([]);
});


test('manual journal deletion restores the voucher when accounting sync fails', async ({ page }) => {
  const pageErrors = await startFinancialApp(page);
  await openSection(page, 'accountingSection');
  await page.evaluate(() => {
    const chart = JSON.parse(localStorage.getItem('hesabyar_chart_accounts_v1') || '[]');
    const receivable = chart.find(account => account.sourceKey === 'system:receivable');
    const equity = chart.find(account => account.sourceKey === 'system:equity');
    const entries = JSON.parse(localStorage.getItem('hesabyar_journal_entries_v1') || '[]');
    const id = Math.max(0, ...entries.map(entry => Number(entry.id) || 0)) + 1;
    entries.push({
      id, date: '2026-12-15', description: 'E2E سند برای حذف اتمیک',
      lines: [
        { accountCode: String(receivable.code), debit: 100, credit: 0 },
        { accountCode: String(equity.code), debit: 0, credit: 100 }
      ]
    });
    localStorage.setItem('hesabyar_journal_entries_v1', JSON.stringify(entries));
  });
  await page.evaluate(() => window.HesabyarVault.flush());
  await page.reload({ waitUntil: 'domcontentloaded' });
  await expect(page.locator('#quickAdd')).toBeVisible({ timeout: 45000 });
  await expect.poll(() => page.evaluate(() => !!window.HesabyarVault?.enabled), { timeout: 45000 }).toBe(true);
  await openSection(page, 'accountingSection');
  await expect(page.locator('#journalList')).toContainText('E2E سند برای حذف اتمیک');
  const before = await page.evaluate(() => JSON.parse(localStorage.getItem('hesabyar_journal_entries_v1') || '[]'));

  await page.evaluate(() => {
    window.__originalAccountingSync = window.syncAccountingSourcesInternal;
    window.syncAccountingSourcesInternal = () => { throw new Error('injected manual journal delete failure'); };
  });
  await page.locator('#journalList [data-journal-delete]').click();
  let entries = await page.evaluate(() => JSON.parse(localStorage.getItem('hesabyar_journal_entries_v1') || '[]'));
  expect(entries).toEqual(before);
  await expect(page.locator('#journalList')).toContainText('E2E سند برای حذف اتمیک');

  await page.evaluate(() => { window.syncAccountingSourcesInternal = window.__originalAccountingSync; });
  await page.locator('#journalList [data-journal-delete]').click();
  entries = await page.evaluate(() => JSON.parse(localStorage.getItem('hesabyar_journal_entries_v1') || '[]'));
  expect(entries.some(entry => entry.description === 'E2E سند برای حذف اتمیک')).toBe(false);
  expect(pageErrors, 'manual journal delete rollback must not create runtime errors').toEqual([]);
});
