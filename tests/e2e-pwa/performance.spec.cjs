const { test, expect } = require('@playwright/test');

const E2E_PASSWORD = 'Hesabyar-E2E-Vault-2026!';

async function unlock(page) {
  await page.addInitScript((password) => {
    const prompts = [password, password, password, password];
    window.prompt = () => prompts.shift() || password;
    window.confirm = () => true;
    window.alert = () => {};
  }, E2E_PASSWORD);
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('#quickAdd', { state: 'visible', timeout: 45000 });
}

async function measure(page, label, testInfo) {
  const metrics = await page.evaluate(() => {
    const nav = performance.getEntriesByType('navigation')[0];
    const resources = performance.getEntriesByType('resource');
    return {
      domContentLoaded: nav ? Math.round(nav.domContentLoadedEventEnd) : null,
      loadEvent: nav && nav.loadEventEnd ? Math.round(nav.loadEventEnd) : null,
      now: Math.round(performance.now()),
      scriptResources: resources.filter(r => /\\.js(?:\\?|$)/.test(r.name)).length,
      heapUsedMB: performance.memory
        ? Math.round(performance.memory.usedJSHeapSize / 1048576 * 10) / 10
        : null
    };
  });
  testInfo.annotations.push({ type: 'perf', description: JSON.stringify({ label, ...metrics }) });
  return metrics;
}

test('initial load and dashboard readiness — small data', async ({ page }, testInfo) => {
  await unlock(page);
  const metrics = await measure(page, 'small-data', testInfo);
  expect(metrics.now).toBeGreaterThan(0);
  expect(metrics.domContentLoaded).not.toBeNull();
});

test('initial load and dashboard readiness — 10k transactions', async ({ page }, testInfo) => {
  await unlock(page);

  // Seed the test dataset before reloading. This measures the app's startup
  // against a realistic localStorage payload; it does not alter production data.
  await page.evaluate((count) => {
    const transactions = [];
    for (let i = 0; i < count; i++) {
      transactions.push({
        id: Date.now() + i,
        type: i % 2 ? 'income' : 'expense',
        amount: 1000 + i,
        category: 'سایر',
        account: 'نقدی',
        date: '2026-12-12',
        note: 'perf ' + i
      });
    }
    localStorage.setItem('hesabyar_transactions_v1', JSON.stringify(transactions));
  }, 10000);

  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForSelector('#quickAdd', { state: 'visible', timeout: 60000 });
  const metrics = await measure(page, '10k-transactions', testInfo);
  expect(metrics.now).toBeGreaterThan(0);
  expect(metrics.domContentLoaded).not.toBeNull();
});
