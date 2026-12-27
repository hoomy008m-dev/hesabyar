const { test, expect } = require('@playwright/test');
const { startFinancialApp, openRestaurantWorkspace } = require('./financial-workflow-helpers.cjs');

test('rapid repeated restaurant reservation submissions create only one reservation', async ({ page }) => {
  const pageErrors = await startFinancialApp(page);
  await openRestaurantWorkspace(page);

  await page.locator('#restResName').fill('رزرو آزمون جلوگیری از تکرار');
  await page.locator('#restResPhone').fill('09121234567');
  await page.locator('#restResParty').fill('3');

  await page.evaluate(() => {
    const vault = window.HesabyarVault;
    const originalFlush = vault.flush.bind(vault);
    let release;
    window.__reservationFlushGate = new Promise(resolve => { release = resolve; });
    window.__releaseReservationFlush = release;
    window.__reservationFlushCalls = 0;
    vault.flush = async (...args) => {
      window.__reservationFlushCalls++;
      await window.__reservationFlushGate;
      return originalFlush(...args);
    };
  });

  await page.evaluate(() => document.querySelector('#restResForm').requestSubmit());
  await expect.poll(() => page.evaluate(() => window.__reservationFlushCalls)).toBe(1);
  const submit = page.locator('#restResForm button[type="submit"]');
  await expect(submit).toBeDisabled();
  await expect(submit).toHaveAttribute('aria-busy', 'true');

  await page.evaluate(() => document.querySelector('#restResForm').requestSubmit());
  await expect.poll(() => page.evaluate(() => window.__reservationFlushCalls)).toBe(1);
  await expect.poll(() => page.evaluate(() => window.HesabyarBusiness.restaurantSnapshot().reservations.length)).toBe(1);

  await page.evaluate(() => window.__releaseReservationFlush());
  await expect(submit).toBeEnabled();
  await expect(submit).not.toHaveAttribute('aria-busy', 'true');
  await expect(page.locator('#restReservations')).toContainText('رزرو آزمون جلوگیری از تکرار');
  expect(pageErrors).toEqual([]);
});
