const { test, expect } = require('@playwright/test');
const { startFinancialApp } = require('./financial-workflow-helpers.cjs');

test('prompt dialog has an accessible name and its input keeps the Persian label', async ({ page }) => {
  const pageErrors = await startFinancialApp(page);
  await page.evaluate(() => {
    window.__hesabyarPromptResult = window.HesabyarDialogs.prompt('شرح آزمایشی', '').then(value => {
      window.__hesabyarPromptValue = value;
    });
  });

  const dialog = page.getByRole('dialog', { name: 'ورود اطلاعات' });
  await expect(dialog).toBeVisible();
  const input = page.getByLabel('شرح آزمایشی');
  await expect(input).toBeVisible();
  await input.fill('آزمون دسترس‌پذیری');
  await page.locator('#hesabyarInputDialog .app-input-accept').click();
  await expect.poll(() => page.evaluate(() => window.__hesabyarPromptValue)).toBe('آزمون دسترس‌پذیری');
  await expect(page.locator('#hesabyarInputDialog')).toBeHidden();
  expect(pageErrors).toEqual([]);
});

test('confirmation dialog exposes its title and message to assistive technology', async ({ page }) => {
  const pageErrors = await startFinancialApp(page);
  await page.evaluate(() => {
    window.__hesabyarConfirmResult = window.HesabyarDialogs.confirm('آیا عملیات آزمایشی انجام شود؟', {
      title: 'تأیید عملیات آزمایشی'
    }).then(value => {
      window.__hesabyarConfirmValue = value;
    });
  });

  const dialog = page.getByRole('dialog', { name: 'تأیید عملیات آزمایشی' });
  await expect(dialog).toBeVisible();
  await expect(dialog).toHaveAttribute('aria-describedby', 'hesabyarConfirmDialogMessage');
  await expect(page.locator('#hesabyarConfirmDialogMessage')).toHaveText('آیا عملیات آزمایشی انجام شود؟');
  await page.locator('#hesabyarConfirmDialog .app-confirm-cancel').click();
  await expect.poll(() => page.evaluate(() => window.__hesabyarConfirmValue)).toBe(false);
  await expect(page.locator('#hesabyarConfirmDialog')).toBeHidden();
  expect(pageErrors).toEqual([]);
});
