const { test, expect } = require('@playwright/test');
const { startFinancialApp, openSection, answerInput } = require('./financial-workflow-helpers.cjs');

test('opening dates are editable, account rename preserves ledger identity, and journal-used accounts cannot be deleted', async ({ page }) => {
  const pageErrors = await startFinancialApp(page);
  await openSection(page, 'accountsSection');

  await page.locator('#addAccount').click();
  await answerInput(page, 'بانک قدیم');
  await answerInput(page, '0');
  await answerInput(page, '1404/01/01');
  await expect(page.locator('#accountList')).toContainText('بانک قدیم');

  let accountState = await page.evaluate(() => ({
    openingBalances: JSON.parse(localStorage.getItem('hesabyar_opening_balances_v1') || '{}'),
    openingDates: JSON.parse(localStorage.getItem('hesabyar_opening_dates_v1') || '{}')
  }));
  expect(accountState.openingDates['بانک قدیم']).toBe('2025-03-21');

  await page.locator('#accountList .metric').filter({ hasText: 'بانک قدیم' }).locator('[data-opening]').click();
  await answerInput(page, '0');
  await answerInput(page, '1404/02/01');
  accountState = await page.evaluate(() => ({
    openingBalances: JSON.parse(localStorage.getItem('hesabyar_opening_balances_v1') || '{}'),
    openingDates: JSON.parse(localStorage.getItem('hesabyar_opening_dates_v1') || '{}')
  }));
  expect(accountState.openingDates['بانک قدیم']).toBe('2025-04-21');

  const before = await page.evaluate(() => {
    const chart = JSON.parse(localStorage.getItem('hesabyar_chart_accounts_v1') || '[]');
    const entries = JSON.parse(localStorage.getItem('hesabyar_journal_entries_v1') || '[]');
    const cash = chart.find(account => account.sourceKey === 'cash:بانک قدیم');
    const equity = chart.find(account => account.sourceKey === 'system:equity');
    if (!cash || !equity) throw new Error('Expected cash and equity chart accounts');
    entries.push({
      id: Math.max(0, ...entries.map(entry => Number(entry.id) || 0)) + 1,
      date: '2025-04-21',
      description: 'E2E سابقه دستی حساب',
      lines: [
        { accountCode: String(cash.code), debit: 100, credit: 0 },
        { accountCode: String(equity.code), debit: 0, credit: 100 }
      ]
    });
    localStorage.setItem('hesabyar_journal_entries_v1', JSON.stringify(entries));
    return { cashCode: String(cash.code) };
  });

  await page.evaluate(() => window.HesabyarVault.flush());
  await page.reload({ waitUntil: 'domcontentloaded' });
  await expect(page.locator('#quickAdd')).toBeVisible({ timeout: 45000 });
  await expect.poll(() => page.evaluate(() => !!window.HesabyarVault?.enabled), { timeout: 45000 }).toBe(true);
  await openSection(page, 'accountsSection');

  await page.evaluate(() => {
    window.__originalAccountingSync = window.syncAccountingSourcesInternal;
    window.syncAccountingSourcesInternal = () => { throw new Error('injected account rename sync failure'); };
  });
  await page.locator('#accountList .metric').filter({ hasText: 'بانک قدیم' }).locator('[data-rename-account]').click();
  await answerInput(page, 'بانک موقت');
  await expect(page.locator('#accountList')).toContainText('بانک قدیم');
  await expect(page.locator('#accountList')).not.toContainText('بانک موقت');
  const rolledBack = await page.evaluate(() => ({
    accounts: JSON.parse(localStorage.getItem('hesabyar_accounts_v1') || '[]'),
    chart: JSON.parse(localStorage.getItem('hesabyar_chart_accounts_v1') || '[]')
  }));
  expect(rolledBack.accounts).toContain('بانک قدیم');
  expect(rolledBack.accounts).not.toContain('بانک موقت');
  expect(rolledBack.chart.some(account => account.sourceKey === 'cash:بانک قدیم')).toBe(true);
  await page.evaluate(() => { window.syncAccountingSourcesInternal = window.__originalAccountingSync; });

  await page.locator('#accountList .metric').filter({ hasText: 'بانک قدیم' }).locator('[data-rename-account]').click();
  await answerInput(page, 'بانک جدید');
  await expect(page.locator('#accountList')).toContainText('بانک جدید');
  await expect(page.locator('#accountList')).not.toContainText('بانک قدیم');

  const renamed = await page.evaluate(() => ({
    chart: JSON.parse(localStorage.getItem('hesabyar_chart_accounts_v1') || '[]'),
    entries: JSON.parse(localStorage.getItem('hesabyar_journal_entries_v1') || '[]')
  }));
  const newCashAccounts = renamed.chart.filter(account => account.sourceKey === 'cash:بانک جدید');
  expect(newCashAccounts).toHaveLength(1);
  expect(String(newCashAccounts[0].code)).toBe(before.cashCode);
  expect(renamed.chart.some(account => account.sourceKey === 'cash:بانک قدیم')).toBe(false);
  expect(renamed.entries.some(entry => (entry.lines || []).some(line => String(line.accountCode) === before.cashCode))).toBe(true);

  await page.locator('#accountList .metric').filter({ hasText: 'بانک جدید' }).locator('[data-delete-account]').click();
  await expect(page.locator('#accountList')).toContainText('بانک جدید');
  expect(pageErrors, 'account lifecycle must not create runtime errors').toEqual([]);
});

test('debt form keeps one submit handler after repeated rerenders', async ({ page }) => {
  const pageErrors = await startFinancialApp(page);
  await openSection(page, 'debtsSection');
  await page.evaluate(() => {
    for (let i = 0; i < 6; i += 1) window.renderDebts();
    window.__debtSubmitAlerts = [];
    window.alert = message => window.__debtSubmitAlerts.push(String(message));
  });

  await page.locator('#debtPerson').fill('E2E طلب یکتا');
  await page.locator('#debtAmount').fill('125000');
  await page.locator('#debtForm button[type="submit"]').click();

  await expect(page.locator('#debtList')).toContainText('E2E طلب یکتا');
  const result = await page.evaluate(() => ({
    alerts: window.__debtSubmitAlerts,
    debts: JSON.parse(localStorage.getItem('hesabyar_debts_v1') || '[]')
  }));
  expect(result.alerts, 'a single submission must not trigger stale duplicate handlers').toEqual([]);
  expect(result.debts.filter(debt => debt.person === 'E2E طلب یکتا')).toHaveLength(1);
  expect(pageErrors, 'debt rerenders must not create runtime errors').toEqual([]);
});
