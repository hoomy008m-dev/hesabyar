const { test, expect } = require('@playwright/test');
const { startFinancialApp } = require('./financial-workflow-helpers.cjs');

test('two tabs cannot overwrite a newer encrypted vault revision', async ({ page }) => {
  await startFinancialApp(page);
  const second = await page.context().newPage();
  await startFinancialApp(second);

  await page.evaluate(() => {
    localStorage.setItem('hesabyar_cross_tab_probe_v1', JSON.stringify({ writer: 'first-tab' }));
    return window.HesabyarVault.flush();
  });

  await second.evaluate(() => {
    localStorage.setItem('hesabyar_cross_tab_probe_v1', JSON.stringify({ writer: 'second-tab' }));
  });
  const conflict = await second.evaluate(async () => {
    try {
      await window.HesabyarVault.flush();
      return '';
    } catch (error) {
      return String(error.message || error);
    }
  });
  expect(conflict).toContain('تعارض نوشتن هم‌زمان');

  const verification = await page.context().newPage();
  await startFinancialApp(verification);
  const persisted = await verification.evaluate(() => JSON.parse(localStorage.getItem('hesabyar_cross_tab_probe_v1') || 'null'));
  expect(persisted).toEqual({ writer: 'first-tab' });
});
