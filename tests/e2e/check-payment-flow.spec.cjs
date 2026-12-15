const { test, expect } = require('@playwright/test');
const {
  startFinancialApp,
  openSection,
  answerInput,
  acceptConfirmation,
  cancelConfirmation,
  createIncome,
  createCheck,
  financialState,
  rawFinancialStorage,
  failNextJournalWrite,
  expectCashLedgerMatchesBalance
} = require('./financial-workflow-helpers.cjs');

test('pending check edits, duplicate confirmation cancellation, and deletion create no financial entries', async ({ page }) => {
  const pageErrors = await startFinancialApp(page);
  await createCheck(page, { direction: 'received', number: 'E2E-CHECK-EDIT-001', amount: 80000 });
  const first = await financialState(page);
  expect(first.checks).toHaveLength(1);
  expect(first.transactions.filter(row => row.checkId || row.reversalOfCheckId)).toHaveLength(0);

  await page.locator('#checkDirection').selectOption('received');
  await page.locator('#checkNumber').fill('E2E-CHECK-EDIT-001');
  await page.locator('#checkPerson').fill('طرف حساب آزمایشی');
  await page.locator('#checkAmount').fill('80000');
  await page.locator('#checkDate').fill(await page.locator('#date').inputValue());
  await page.locator('#checkAccount').selectOption('نقدی');
  await page.locator('#checkForm button[type="submit"]').click();
  await cancelConfirmation(page);
  expect((await financialState(page)).checks).toHaveLength(1);

  await page.locator('#checkList [data-cedit]').click();
  for (const value of [
    'E2E-CHECK-EDITED-001',
    'طرف حساب اصلاح‌شده',
    '125000',
    await page.locator('#date').inputValue(),
    'نقدی',
    'بانک اصلاح‌شده',
    'شعبه اصلاح‌شده',
    'توضیح اصلاح‌شده'
  ]) await answerInput(page, value);

  await expect(page.locator('#checkList')).toContainText('E2E-CHECK-EDITED-001');
  await expect(page.locator('#checkList')).toContainText('۱۲۵٬۰۰۰');
  const edited = await financialState(page);
  expect(edited.checks).toHaveLength(1);
  expect(edited.checks[0]).toMatchObject({
    number: 'E2E-CHECK-EDITED-001',
    person: 'طرف حساب اصلاح‌شده',
    amount: 125000,
    status: 'pending'
  });
  expect(edited.transactions).toHaveLength(0);

  await page.locator('#checkList [data-cdel]').click();
  await acceptConfirmation(page);
  await expect(page.locator('#checkList')).toContainText('چکی ثبت نشده است');
  const deleted = await financialState(page);
  expect(deleted.checks).toHaveLength(0);
  expect(deleted.transactions).toHaveLength(0);
  expect(deleted.journalEntries.filter(entry => entry.sourceKey?.includes('check'))).toHaveLength(0);
  expect(pageErrors, 'check edit/cancel flow must not create runtime errors').toEqual([]);
});

test('issued check payment and bounce reverse exactly one cash and ledger effect, including after reload', async ({ page }) => {
  const pageErrors = await startFinancialApp(page);
  await createIncome(page, 500000, 'E2E مانده آغازین چک');
  await createCheck(page, { direction: 'issued', number: 'E2E-ISS-PAID-001', amount: 90000 });

  let state = await financialState(page);
  const checkId = state.checks[0].id;
  expect(state.checks[0].status).toBe('pending');
  expect(state.transactions.filter(row => Number(row.checkId) === Number(checkId))).toHaveLength(0);
  await expectCashLedgerMatchesBalance(page, 500000);

  const staleClear = await page.locator('#checkList [data-cclear]').elementHandle();
  await staleClear.evaluate(button => { window.__staleCheckClear = button; button.click(); });
  await acceptConfirmation(page);
  await expect(page.locator('#checkList')).toContainText('وصول/پرداخت‌شده');
  state = await financialState(page);
  const payment = state.transactions.filter(row => Number(row.checkId) === Number(checkId) && !row.reversalOfCheckId);
  expect(payment).toHaveLength(1);
  expect(payment[0]).toMatchObject({ type: 'expense', amount: 90000, account: 'نقدی' });
  await expectCashLedgerMatchesBalance(page, 410000);

  await page.evaluate(() => window.__staleCheckClear.click());
  expect((await financialState(page)).transactions.filter(row => Number(row.checkId) === Number(checkId) && !row.reversalOfCheckId)).toHaveLength(1);

  const staleBounce = await page.locator('#checkList [data-cbounce]').elementHandle();
  await staleBounce.evaluate(button => { window.__staleCheckBounce = button; button.click(); });
  await acceptConfirmation(page);
  await expect(page.locator('#checkList')).toContainText('برگشتی');
  state = await financialState(page);
  const reversal = state.transactions.filter(row => Number(row.reversalOfCheckId) === Number(checkId));
  expect(reversal).toHaveLength(1);
  expect(reversal[0]).toMatchObject({ type: 'income', amount: 90000, account: 'نقدی' });
  await expectCashLedgerMatchesBalance(page, 500000);

  await page.evaluate(() => window.__staleCheckBounce.click());
  state = await financialState(page);
  expect(state.transactions.filter(row => Number(row.reversalOfCheckId) === Number(checkId))).toHaveLength(1);
  expect(state.transactions.filter(row => Number(row.checkId) === Number(checkId))).toHaveLength(2);
  expect(state.journalEntries.filter(entry => entry.sourceKey === 'tx:' + payment[0].id)).toHaveLength(1);
  expect(state.journalEntries.filter(entry => entry.sourceKey === 'tx:' + reversal[0].id)).toHaveLength(1);

  await page.evaluate(() => window.HesabyarVault.flush());
  await page.reload({ waitUntil: 'domcontentloaded' });
  await expect(page.locator('#quickAdd')).toBeVisible({ timeout: 45000 });
  await expect.poll(() => page.evaluate(() => !!window.HesabyarVault?.enabled), { timeout: 45000 }).toBe(true);
  await openSection(page, 'assetsSection');
  await expect(page.locator('#checkList')).toContainText('E2E-ISS-PAID-001');
  await expect(page.locator('#checkList')).toContainText('برگشتی');
  state = await financialState(page);
  expect(state.transactions.filter(row => Number(row.reversalOfCheckId) === Number(checkId))).toHaveLength(1);
  await expectCashLedgerMatchesBalance(page, 500000);
  expect(pageErrors, 'issued check workflow must not create runtime errors').toEqual([]);
});

test('check collection rolls back check and cash records when journal persistence fails', async ({ page }) => {
  const pageErrors = await startFinancialApp(page);
  await createIncome(page, 500000, 'E2E موجودی پیش از خطای چک');
  await createCheck(page, { direction: 'received', number: 'E2E-CHECK-ROLLBACK-001', amount: 90000 });
  const before = await financialState(page);
  const storageBefore = await rawFinancialStorage(page);

  await failNextJournalWrite(page);
  await page.locator('#checkList [data-cclear]').click();
  await acceptConfirmation(page);

  await expect.poll(async () => (await financialState(page)).checks[0]?.status).toBe('pending');
  expect(await financialState(page)).toEqual(before);
  expect(await rawFinancialStorage(page)).toEqual(storageBefore);
  await expectCashLedgerMatchesBalance(page, 500000);
  expect(pageErrors, 'failed check collection must not create runtime errors').toEqual([]);
});
