const { test, expect } = require('@playwright/test');
const { startFinancialApp } = require('./financial-workflow-helpers.cjs');

test('prompt dialog exposes its input through the visible Persian label', async ({ page }) => {
  const pageErrors = await startFinancialApp(page);
  await page.evaluate(() => {
    window.__hesabyarPromptResult = window.HesabyarDialogs.prompt('شرح آزمایشی', '').then(value => {
      window.__hesabyarPromptValue = value;
    });
  });

  const input = page.getByLabel('شرح آزمایشی');
  await expect(input).toBeVisible();
  await input.fill('آزمون دسترس‌پذیری');
  await page.locator('#hesabyarInputDialog .app-input-accept').click();
  await expect.poll(() => page.evaluate(() => window.__hesabyarPromptValue)).toBe('آزمون دسترس‌پذیری');
  await expect(page.locator('#hesabyarInputDialog')).toBeHidden();
  expect(pageErrors).toEqual([]);
});
