const { test, expect } = require('@playwright/test');
const fs = require('node:fs/promises');
const {
  startFinancialApp,
  openSection,
  answerInput,
  acceptConfirmation,
  createIncome,
  createCheck,
  createLoan,
  financialState,
  expectCashLedgerMatchesBalance
} = require('./financial-workflow-helpers.cjs');

async function backUp(page) {
  await openSection(page, 'backupSection');
  const downloadPromise = page.waitForEvent('download');
  await page.locator('#backup').click();
  await answerInput(page, 'Hesabyar-Financial-Flow-Backup-2026!');
  await answerInput(page, 'Hesabyar-Financial-Flow-Backup-2026!');
  const download = await downloadPromise;
  const file = await download.path();
  expect(file).toBeTruthy();
  return fs.readFile(file);
}

async function restore(page, backupBytes) {
  // Earlier workflows may leave the app on the dashboard, assets, or loans section.
  // The encrypted restore control lives inside backupSection, so navigate back explicitly.
  await openSection(page, 'backupSection');
  await expect(page.locator('#encryptedRestoreBtn')).toBeVisible();
  await page.locator('#encryptedRestoreBtn').click();
  await page.locator('#encryptedRestoreFile').setInputFiles({
    name: 'financial-records-roundtrip.hesabyar',
    mimeType: 'application/vnd.hesabyar.encrypted+json',
    buffer: backupBytes
  });
  await answerInput(page, 'Hesabyar-Financial-Flow-Backup-2026!');
  await acceptConfirmation(page);
  // A successful restore can reload the app; wait for the encrypted vault and UI to settle
  // before the next navigation so the drawer toggle is not clicked during startup.
  await expect(page.locator('#quickAdd')).toBeVisible({ timeout: 45000 });
  await expect.poll(() => page.evaluate(() => !!window.HesabyarVault?.enabled), { timeout: 45000 }).toBe(true);
}

test('encrypted backup restores check and loan records after their real UI workflows', async ({ page }) => {
  const pageErrors = await startFinancialApp(page);
  await createIncome(page, 500000, 'E2E مانده آغازین بازیابی');

  await createCheck(page, { direction: 'received', number: 'E2E-RESTORE-CHECK-001', amount: 75000 });
  await page.locator('#checkList [data-cclear]').click();
  await acceptConfirmation(page);
  await page.locator('#checkList [data-cbounce]').click();
  await acceptConfirmation(page);

  await createLoan(page, { title: 'E2E وام برای پشتیبان', principal: 120000, months: 12 });
  await page.locator('#loanList [data-loan-pay]').click();
  // Pay half of the 10,000-toman first installment so the restored schedule
  // must retain a genuine partial-payment state.
  await answerInput(page, 5000);
  await expect(page.locator('#loanList')).toContainText('اقساط پرداخت‌شده');
  const originalState = await expectCashLedgerMatchesBalance(page, 615000);
  await page.evaluate(() => window.HesabyarVault.flush());

  const backupBytes = await backUp(page);
  const envelope = JSON.parse(backupBytes.toString('utf8'));
  expect(envelope).toMatchObject({
    format: 'hesabyar-encrypted-backup',
    version: 2,
    algorithm: 'AES-256-GCM',
    kdf: 'PBKDF2-SHA-256'
  });

  await createIncome(page, 123000, 'E2E پس از نسخه پشتیبان');
  await createCheck(page, { direction: 'issued', number: 'E2E-RESTORE-NEWER-002', amount: 25000 });
  await page.evaluate(() => window.HesabyarVault.flush());
  let changedState = await financialState(page);
  expect(changedState.checks).toHaveLength(2);
  expect(changedState.transactions).not.toEqual(originalState.transactions);

  await restore(page, backupBytes);
  await openSection(page, 'loansSection');
  const restoredState = await financialState(page);
  expect(restoredState.checks).toEqual(originalState.checks);
  expect(restoredState.loans).toEqual(originalState.loans);
  expect(restoredState.transactions).toEqual(originalState.transactions);
  expect(restoredState.journalEntries).toEqual(originalState.journalEntries);
  await expect(page.locator('#checkList')).toContainText('E2E-RESTORE-CHECK-001');
  await expect(page.locator('#checkList')).toContainText('برگشتی');
  await expect(page.locator('#checkList')).not.toContainText('E2E-RESTORE-NEWER-002');
  await expect(page.locator('#loanList')).toContainText('E2E وام برای پشتیبان');
  const restoredLoanId = restoredState.loans[0].id;
  await page.locator('#loanList [data-loan-schedule]').click();
  await expect(page.locator(`#loanSchedule-${restoredLoanId}`)).toContainText('پرداخت جزئی');
  await expectCashLedgerMatchesBalance(page, 615000);

  await page.evaluate(() => window.HesabyarVault.flush());
  await page.reload({ waitUntil: 'domcontentloaded' });
  await expect(page.locator('#quickAdd')).toBeVisible({ timeout: 45000 });
  await expect.poll(() => page.evaluate(() => !!window.HesabyarVault?.enabled), { timeout: 45000 }).toBe(true);
  await openSection(page, 'loansSection');
  const afterReload = await financialState(page);
  expect(afterReload.checks).toEqual(originalState.checks);
  expect(afterReload.loans).toEqual(originalState.loans);
  expect(afterReload.transactions).toEqual(originalState.transactions);
  await expectCashLedgerMatchesBalance(page, 615000);
  expect(pageErrors, 'financial backup restore must not create runtime errors').toEqual([]);
});
