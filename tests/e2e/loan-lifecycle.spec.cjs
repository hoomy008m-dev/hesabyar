const { test, expect } = require('@playwright/test');
const {
  startFinancialApp,
  openSection,
  answerInput,
  acceptConfirmation,
  createIncome,
  createLoan,
  parseLocalizedNumber,
  financialState,
  rawFinancialStorage,
  failNextJournalWrite,
  expectCashLedgerMatchesBalance
} = require('./financial-workflow-helpers.cjs');

async function assertLoanReconciliation(page, expectedCash) {
  const state = await expectCashLedgerMatchesBalance(page, expectedCash);
  const loan = state.loans[0];
  const paidPrincipal = loan.payments.reduce((sum, payment) => sum + payment.principal, 0);
  const prepaidPrincipal = loan.prepayments.reduce((sum, payment) => sum + payment.amount, 0);
  const settledPrincipal = loan.settlement?.principal || 0;
  const outstanding = loan.principal - paidPrincipal - prepaidPrincipal - settledPrincipal;

  const liabilityCode = state.chartAccounts.find(account => account.sourceKey === 'system:loan-payable')?.code;
  expect(liabilityCode, 'loan payable account must exist in the chart').toBeTruthy();
  const liabilityBalance = state.journalEntries.flatMap(entry => entry.lines)
    .filter(line => line.accountCode === liabilityCode)
    .reduce((sum, line) => sum + Number(line.credit || 0) - Number(line.debit || 0), 0);
  expect(liabilityBalance, 'loan liability ledger must match unpaid principal').toBe(outstanding);

  const summary = await page.locator('#loanSummary .metric strong').first().textContent();
  expect(parseLocalizedNumber(summary), 'loan summary must match unpaid principal').toBe(outstanding);
  const statement = await page.locator('#statementList .metric strong').last().textContent();
  expect(parseLocalizedNumber(statement), 'account statement ending balance must match cash ledger').toBe(expectedCash);

  const expectedSources = [
    `loan-open:${loan.id}`,
    ...loan.payments.map(payment => `loan-payment:${loan.id}:${payment.id}`),
    ...loan.prepayments.map(payment => `loan-prepay:${loan.id}:${payment.id}`)
  ];
  if (loan.settlement) expectedSources.push(`loan-settlement:${loan.id}`);
  for (const source of expectedSources) {
    expect(state.journalEntries.filter(entry => entry.sourceKey === source), `one voucher for ${source}`).toHaveLength(1);
  }
  expect(state.transactions.filter(transaction => transaction.loanId && !transaction.loanFee)).toHaveLength(0);
  return { state, outstanding };
}

test('loan UI lifecycle reconciles partial payment, prepayment, settlement, statement, and double-entry ledger', async ({ page }) => {
  const pageErrors = await startFinancialApp(page);
  await createIncome(page, 5000000, 'E2E موجودی پرداخت وام');
  await createLoan(page, { title: 'E2E چرخه کامل وام', principal: 1200000, months: 12 });

  let result = await assertLoanReconciliation(page, 6200000);
  const loanId = result.state.loans[0].id;
  expect(result.outstanding).toBe(1200000);

  await page.locator('#loanList [data-loan-schedule]').click();
  await expect(page.locator(`#loanSchedule-${loanId}`)).toContainText('قسط 1');

  await page.locator('#loanList [data-loan-pay]').click();
  await answerInput(page, 40000);
  await page.locator('#loanList [data-loan-schedule]').click();
  await expect(page.locator(`#loanSchedule-${loanId}`)).toContainText('پرداخت جزئی');
  result = await assertLoanReconciliation(page, 6160000);
  expect(result.state.loans[0].payments).toHaveLength(1);
  expect(result.state.loans[0].payments[0]).toMatchObject({ number: 1, amount: 40000, principal: 40000, interest: 0 });
  expect(result.outstanding).toBe(1160000);

  await page.locator('#loanList [data-loan-pay]').click();
  await answerInput(page, 60000);
  await expect(page.locator('#loanList')).toContainText('قسط بعدی');
  result = await assertLoanReconciliation(page, 6100000);
  expect(result.state.loans[0].payments).toHaveLength(2);
  expect(result.state.loans[0].payments[1]).toMatchObject({ number: 1, amount: 60000, principal: 60000, interest: 0 });
  expect(result.outstanding).toBe(1100000);

  await page.locator('#loanList [data-loan-prepay]').click();
  await answerInput(page, 100000);
  await acceptConfirmation(page);
  result = await assertLoanReconciliation(page, 6000000);
  expect(result.state.loans[0].prepayments).toHaveLength(1);
  expect(result.state.loans[0].prepayments[0].amount).toBe(100000);
  expect(result.outstanding).toBe(1000000);

  await page.locator('#loanList [data-loan-settle]').click();
  await answerInput(page, 1000000);
  await acceptConfirmation(page);
  await expect(page.locator('#loanList')).toContainText('تسویه‌شده');
  await expect(page.locator('#loanList [data-loan-pay], #loanList [data-loan-prepay], #loanList [data-loan-settle]')).toHaveCount(0);
  result = await assertLoanReconciliation(page, 5000000);
  expect(result.state.loans[0].settlement.principal).toBe(1000000);
  expect(result.outstanding).toBe(0);

  await page.evaluate(() => window.HesabyarVault.flush());
  await page.reload({ waitUntil: 'domcontentloaded' });
  await expect(page.locator('#quickAdd')).toBeVisible({ timeout: 45000 });
  await expect.poll(() => page.evaluate(() => !!window.HesabyarVault?.enabled), { timeout: 45000 }).toBe(true);
  await openSection(page, 'loansSection');
  await expect(page.locator('#loanList')).toContainText('E2E چرخه کامل وام');
  await expect(page.locator('#loanList')).toContainText('تسویه‌شده');
  result = await assertLoanReconciliation(page, 5000000);
  expect(result.state.loans[0].payments).toHaveLength(2);
  expect(result.state.loans[0].prepayments).toHaveLength(1);
  expect(result.state.loans[0].settlement.principal).toBe(1000000);
  expect(pageErrors, 'loan lifecycle must not create runtime errors').toEqual([]);
});

test('interest-bearing loan payment changes cash by the paid amount only', async ({ page }) => {
  const pageErrors = await startFinancialApp(page);
  const startingCash = 5000000;
  const principal = 1200000;
  await createIncome(page, startingCash, 'E2E موجودی وام سوددار');
  await createLoan(page, {
    title: 'E2E قسط با سود',
    principal,
    annualRate: 12,
    months: 12
  });

  const stateBefore = await financialState(page);
  const loan = stateBefore.loans[0];
  await page.locator('#loanList [data-loan-pay]').click();
  const due = parseLocalizedNumber(await page.locator('#hesabyarInputDialog .app-input-control').inputValue());
  expect(Number.isSafeInteger(due)).toBe(true);
  await answerInput(page, due);

  const stateAfter = await financialState(page);
  const payment = stateAfter.loans[0].payments[0];
  const interestTransaction = stateAfter.transactions.find(transaction => transaction.loanId === loan.id && !transaction.loanFee);
  expect(payment.interest).toBeGreaterThan(0);
  expect(interestTransaction?.amount).toBe(payment.interest);
  await expectCashLedgerMatchesBalance(page, startingCash + principal - payment.amount);
  expect(pageErrors, 'interest-bearing payment must not create runtime errors').toEqual([]);
});

test('loan installment rolls back loan and cash records when journal persistence fails', async ({ page }) => {
  const pageErrors = await startFinancialApp(page);
  const startingCash = 5000000;
  const principal = 1200000;
  await createIncome(page, startingCash, 'E2E موجودی پیش از خطای وام');
  await createLoan(page, {
    title: 'E2E وام با rollback',
    principal,
    annualRate: 12,
    months: 12
  });
  const before = await financialState(page);
  const storageBefore = await rawFinancialStorage(page);

  await failNextJournalWrite(page);
  await page.locator('#loanList [data-loan-pay]').click();
  const due = parseLocalizedNumber(await page.locator('#hesabyarInputDialog .app-input-control').inputValue());
  await answerInput(page, due);

  await expect.poll(async () => (await financialState(page)).loans[0]?.payments.length).toBe(0);
  expect(await financialState(page)).toEqual(before);
  expect(await rawFinancialStorage(page)).toEqual(storageBefore);
  await expectCashLedgerMatchesBalance(page, startingCash + principal);

  await failNextJournalWrite(page);
  await page.locator('#loanList [data-loan-prepay]').click();
  await answerInput(page, 50000);
  await acceptConfirmation(page);
  expect(await financialState(page)).toEqual(before);
  expect(await rawFinancialStorage(page)).toEqual(storageBefore);
  await expectCashLedgerMatchesBalance(page, startingCash + principal);

  await failNextJournalWrite(page);
  await page.locator('#loanList [data-loan-settle]').click();
  await answerInput(page, principal);
  await acceptConfirmation(page);
  expect(await financialState(page)).toEqual(before);
  expect(await rawFinancialStorage(page)).toEqual(storageBefore);
  await expectCashLedgerMatchesBalance(page, startingCash + principal);
  expect(pageErrors, 'failed installment, prepayment, and settlement must not create runtime errors').toEqual([]);
});
