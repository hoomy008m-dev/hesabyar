const { test, expect } = require('@playwright/test');
const { startFinancialApp, createIncome } = require('../e2e/financial-workflow-helpers.cjs');

test('PWA registers a real service worker and restores encrypted finance data after offline reload', async ({ page, context }) => {
  const pageErrors = await startFinancialApp(page);

  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker?.controller), { timeout: 45000 }).toBe(true);
  const registration = await page.evaluate(async () => {
    const reg = await navigator.serviceWorker.getRegistration('./');
    const manifestResponse = await fetch('./manifest.webmanifest');
    const manifest = await manifestResponse.json();
    return {
      scope: reg?.scope || '',
      activeState: reg?.active?.state || '',
      scriptURL: reg?.active?.scriptURL || '',
      display: manifest.display,
      startUrl: manifest.start_url,
      cacheNames: await caches.keys()
    };
  });
  expect(registration.scope).toContain('/');
  expect(registration.activeState).toBe('activated');
  expect(registration.scriptURL).toContain('/sw.js');
  expect(registration.display).toBe('standalone');
  expect(registration.startUrl).toBe('./');
  expect(registration.cacheNames.some(name => name.startsWith('hesabyar-pwa-'))).toBe(true);

  const note = 'E2E PWA offline encrypted persistence';
  await createIncome(page, 43210, note);
  await expect(page.locator('#registrationTxList')).toContainText(note);
  // The vault batches localStorage mutations; force an encrypted durable commit before going offline.
  await page.evaluate(() => window.HesabyarVault.flush());

  await context.setOffline(true);
  await page.goto('/?pwa-offline-check=1', { waitUntil: 'domcontentloaded' });
  await expect(page.locator('#quickAdd')).toBeVisible({ timeout: 45000 });
  await expect.poll(() => page.evaluate(() => !!window.HesabyarVault?.enabled), { timeout: 45000 }).toBe(true);
  await expect(page.locator('#registrationTxList')).toContainText(note, { timeout: 30000 });
  expect(pageErrors, 'offline PWA reload must not cause runtime errors').toEqual([]);
});
