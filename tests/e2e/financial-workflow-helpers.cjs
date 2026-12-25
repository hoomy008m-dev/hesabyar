'use strict';
const { expect } = require('@playwright/test');

const vaultPassword = 'Hesabyar-Financial-Flow-Vault-2026!';
const backupPassword = 'Hesabyar-Financial-Flow-Backup-2026!';

async function startFinancialApp(page, options = {}) {
  const pageErrors = [];
  page.on('pageerror', error => pageErrors.push(error.stack || error.message));
  await page.addInitScript(({ vaultPassword, backupPassword, selectIndustry }) => {
    const prompts = [vaultPassword, vaultPassword, backupPassword, backupPassword, backupPassword, backupPassword];
    window.prompt = () => prompts.shift() || backupPassword;
    window.confirm = () => true;
    window.alert = () => {};
    try {
      if (selectIndustry === false) localStorage.removeItem('hesabyar_industry_profile_v1');
      else if (!localStorage.getItem('hesabyar_industry_profile_v1')) localStorage.setItem('hesabyar_industry_profile_v1', JSON.stringify({ version: 1, profile: 'general', updatedAt: 'test-bootstrap' }));
    } catch {}
  }, { vaultPassword, backupPassword, selectIndustry: options.selectIndustry });
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await expect(page.locator('#quickAdd')).toBeVisible({ timeout: 45000 });
  await expect.poll(() => page.evaluate(() => !!window.HesabyarVault?.enabled), { timeout: 45000 }).toBe(true);
  await page.waitForLoadState('load');
  await expect.poll(() => page.evaluate(() => !!window.HesabyarBusiness && !!window.HesabyarFinancialPosting && window.__hesabyarAppReady === true && document.readyState === 'complete'), { timeout: 45000 }).toBe(true);
  if (options.selectIndustry !== false) {
    // The init script seeds the persisted profile before app scripts run.
    // Wait for industry-mode's normal startup application instead of calling
    // apply() again after the dashboard is already interactive.
    // A second tab shares the selected workspace through localStorage. Do not
    // assume it must be "general" when another tab has already selected restaurant.
    await expect.poll(() => page.evaluate(() =>
      ['general', 'restaurant'].includes(document.documentElement.dataset.hesabyarIndustry) &&
      !document.querySelector('#hesabyar-industry-profile-dialog:not([hidden])')
    ), { timeout: 15000 }).toBe(true);
  }
  if (options.selectIndustry !== false && await page.locator('#homeBack').isVisible()) {
    await page.locator('#homeBack').click();
    await expect(page.locator('#homeBack')).toBeHidden();
  }
  return pageErrors;
}

async function openSection(page, section) {
  // Restaurant operations are intentionally isolated from the general panel.
  // Activate the restaurant profile before exercising its hidden workspace.
  if (section === 'restaurantSection' || section === 'businessSection') {
    // Vault bootstrap loads application modules sequentially; after a reload,
    // wait for the industry controller rather than racing its final script load.
    await expect.poll(() => page.evaluate(() =>
      !!window.HesabyarIndustryMode?.profile && typeof window.HesabyarIndustryMode.apply === 'function'
    ), { timeout: 30000 }).toBe(true);
    const profile = section === 'restaurantSection' ? 'restaurant' : 'general';
    await page.evaluate(nextProfile => {
      const mode = window.HesabyarIndustryMode;
      if (!mode?.profile || typeof mode.apply !== 'function') throw new Error('Industry workspace controller is unavailable');
      if (mode.profile.get()?.profile !== nextProfile) mode.profile.set(nextProfile);
      mode.apply({ navigateGeneral: nextProfile === 'general' });
    }, profile);
    await expect(page.locator('html')).toHaveAttribute('data-hesabyar-industry', profile, { timeout: 15000 });
  }
  // Prefer the same nav event used by real users, without depending on the
  // drawer's animated visibility or scroll position. Verify the router changed
  // the actual page state; use its public API only as a deterministic fallback.
  await expect.poll(() => page.evaluate(target =>
    typeof window.showPage === 'function' &&
    !!document.querySelector('#appDrawer .nav-link[data-target="' + target + '"]')
  , section), { timeout: 15000 }).toBe(true);
  await page.evaluate(target => {
    const nav = document.querySelector('#appDrawer .nav-link[data-target="' + target + '"]')
      || document.querySelector('.nav-link[data-target="' + target + '"]');
    nav?.click();
    const sectionNode = document.getElementById(target);
    if (sectionNode && !sectionNode.classList.contains('menu-page-open')) window.showPage(target);
  }, section);
  await expect(page.locator('#' + section)).toHaveClass(/menu-page-open/, { timeout: 15000 });
  await expect(page.locator('#' + section)).toBeVisible({ timeout: 15000 });
  if (section === 'restaurantSection') {
    // Workflow suites validate the operational forms and accounting flows across
    // all restaurant modules. Navigation visibility and page switching are
    // asserted independently in industry-profile.spec.cjs; expose the modules
    // here so a workflow can move between setup, menu, floor, orders and reports
    // without coupling every business assertion to a navigation click.
    await page.evaluate(() => {
      document.querySelectorAll('#restaurantSection [data-workspace-page]').forEach(node => {
        node.hidden = false;
      });
    });
  }
}

async function answerInput(page, value) {
  const dialog = page.locator('#hesabyarInputDialog');
  await expect(dialog).toBeVisible();
  await dialog.locator('.app-input-control').fill(String(value));
  await dialog.locator('.app-input-accept').click();
  // The next queued app prompt may open immediately in the same dialog element.
}

async function acceptConfirmation(page) {
  const dialog = page.locator('#hesabyarConfirmDialog');
  await expect(dialog).toBeVisible();
  await dialog.locator('.app-confirm-accept').click();
}

async function cancelConfirmation(page) {
  const dialog = page.locator('#hesabyarConfirmDialog');
  await expect(dialog).toBeVisible();
  await dialog.locator('.app-confirm-cancel').click();
}

async function createIncome(page, amount, note = 'E2E درآمد شروع') {
  const homeBack = page.locator('#homeBack');
  if (await homeBack.isVisible()) {
    await homeBack.click();
    await expect(homeBack).toBeHidden();
  }
  await expect(page.locator('#quickAdd')).toBeEnabled();
  await page.locator('#quickAdd').click();
  await expect(page.locator('#txForm')).toBeVisible({ timeout: 15000 });
  await page.locator('#type').selectOption('income');
  await page.locator('#amount').fill(String(amount));
  await page.locator('#note').fill(note);
  await page.locator('#txForm button[type="submit"]').click();
  await expect(page.locator('#registrationTxList')).toContainText(note);
}

async function createCheck(page, { direction, number, person = 'طرف حساب آزمایشی', amount, account = 'نقدی' }) {
  await openSection(page, 'assetsSection');
  const dueDate = await page.locator('#date').inputValue();
  await page.locator('#checkDirection').selectOption(direction);
  await page.locator('#checkNumber').fill(number);
  await page.locator('#checkPerson').fill(person);
  await page.locator('#checkAmount').fill(String(amount));
  await page.locator('#checkDate').fill(dueDate);
  await page.locator('#checkAccount').selectOption(account);
  await page.locator('#checkBank').fill('بانک آزمایشی');
  await page.locator('#checkForm button[type="submit"]').click();
  await expect(page.locator('#checkList')).toContainText(number);
}

async function createLoan(page, { title, principal, annualRate = 0, months = 12, direction = 'borrowed' }) {
  await openSection(page, 'loansSection');
  await page.evaluate(() => { window.__testAlerts = []; window.alert = message => window.__testAlerts.push(String(message)); });
  await page.locator('#loanDirection').selectOption(direction);
  await page.locator('#loanTitle').fill(title);
  await page.locator('#loanPrincipal').fill(String(principal));
  await page.locator('#loanRate').fill(String(annualRate));
  await page.locator('#loanMonths').fill(String(months));
  await page.locator('#loanStart').fill(await page.locator('#date').inputValue());
  await page.locator('#loanAccount').selectOption('نقدی');
  await page.locator('#loanForm button[type="submit"]').click();
  try {
    await expect(page.locator('#loanList')).toContainText(title);
  } catch (error) {
    const alerts = await page.evaluate(() => window.__testAlerts || []);
    throw new Error('Loan creation did not complete. Alerts: ' + alerts.join(' | ') + ' · ' + error.message);
  }
}

function parseLocalizedNumber(text) {
  const ascii = String(text || '')
    .replace(/[۰-۹]/g, digit => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(digit)))
    .replace(/[٠-٩]/g, digit => String('٠١٢٣٤٥٦٧٨٩'.indexOf(digit)))
    .replace(/[٬،,]/g, '')
    .replace(/−/g, '-');
  const match = ascii.match(/-?\d+/);
  return match ? Number(match[0]) : NaN;
}

async function accountBalance(page, account = 'نقدی') {
  const text = await page.evaluate(name => {
    const card = [...document.querySelectorAll('#accountList .metric')]
      .find(node => node.querySelector('small')?.textContent.trim() === name);
    return card?.querySelector('strong')?.textContent || '';
  }, account);
  return parseLocalizedNumber(text);
}

async function financialState(page) {
  return page.evaluate(() => {
    const read = key => JSON.parse(localStorage.getItem(key) || '[]');
    return {
      checks: read('hesabyar_checks_v1'),
      loans: read('hesabyar_loans_v1'),
      transactions: read('hesabyar_transactions_v1'),
      journalEntries: read('hesabyar_journal_entries_v1'),
      chartAccounts: read('hesabyar_chart_accounts_v1')
    };
  });
}

async function rawFinancialStorage(page) {
  return page.evaluate(() => Object.fromEntries(
    ['hesabyar_checks_v1', 'hesabyar_loans_v1', 'hesabyar_transactions_v1', 'hesabyar_journal_entries_v1']
      .map(key => [key, localStorage.getItem(key)])
  ));
}

async function failNextJournalWrite(page) {
  await page.evaluate(() => {
    const original = localStorage.setItem.bind(localStorage);
    let failed = false;
    localStorage.setItem = (key, value) => {
      if (!failed && key === 'hesabyar_journal_entries_v1') {
        failed = true;
        throw new Error('injected journal storage failure');
      }
      return original(key, value);
    };
  });
}

function assertBalancedJournal(state) {
  const ids = state.journalEntries.map(entry => Number(entry.id));
  expect(new Set(ids).size, 'journal voucher IDs must be unique').toBe(ids.length);
  const sources = state.journalEntries.filter(entry => entry.sourceKey).map(entry => entry.sourceKey);
  expect(new Set(sources).size, 'generated source vouchers must be unique').toBe(sources.length);
  for (const voucher of state.journalEntries) {
    const debit = voucher.lines.reduce((sum, line) => sum + Number(line.debit || 0), 0);
    const credit = voucher.lines.reduce((sum, line) => sum + Number(line.credit || 0), 0);
    expect(debit, `voucher ${voucher.sourceKey || voucher.id} must balance`).toBe(credit);
  }
  const debitTotal = state.journalEntries.flatMap(entry => entry.lines).reduce((sum, line) => sum + Number(line.debit || 0), 0);
  const creditTotal = state.journalEntries.flatMap(entry => entry.lines).reduce((sum, line) => sum + Number(line.credit || 0), 0);
  expect(debitTotal, 'trial balance must reconcile').toBe(creditTotal);
}

async function expectCashLedgerMatchesBalance(page, expectedBalance) {
  await expect.poll(() => accountBalance(page)).toBe(expectedBalance);
  const state = await financialState(page);
  assertBalancedJournal(state);
  const cashCode = state.chartAccounts.find(account => account.sourceKey === 'cash:نقدی')?.code;
  expect(cashCode, 'cash account must be present in the chart').toBeTruthy();
  const cashNet = state.journalEntries.flatMap(entry => entry.lines)
    .filter(line => line.accountCode === cashCode)
    .reduce((sum, line) => sum + Number(line.debit || 0) - Number(line.credit || 0), 0);
  expect(cashNet, 'cash ledger balance must equal the account balance').toBe(expectedBalance);
  return state;
}

module.exports = {
  vaultPassword,
  backupPassword,
  startFinancialApp,
  openSection,
  answerInput,
  acceptConfirmation,
  cancelConfirmation,
  createIncome,
  createCheck,
  createLoan,
  parseLocalizedNumber,
  accountBalance,
  financialState,
  rawFinancialStorage,
  failNextJournalWrite,
  assertBalancedJournal,
  expectCashLedgerMatchesBalance
};
