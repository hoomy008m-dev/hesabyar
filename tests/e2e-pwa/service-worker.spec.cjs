const { test, expect } = require('@playwright/test');

const E2E_PASSWORD = 'Hesabyar-E2E-Vault-2026!';

test.beforeEach(async ({ page }) => {
  await page.addInitScript((password) => {
    const prompts = [password, password, password, password];
    window.prompt = () => prompts.shift() || password;
    window.confirm = () => true;
    window.alert = () => {};
  }, E2E_PASSWORD);
});

async function waitForAppAndController(page) {
  await expect(page.locator('#quickAdd')).toBeVisible({ timeout: 45000 });
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await page.waitForFunction(
    () => !!navigator.serviceWorker.controller &&
      navigator.serviceWorker.controller.scriptURL.endsWith('/sw.js'),
    null,
    { timeout: 30000 }
  );
}

test('service worker caches the shell and the app boots offline', async ({ page, context }) => {
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await waitForAppAndController(page);

  const cacheState = await page.evaluate(async () => {
    const keys = await caches.keys();
    const appCache = keys.find(key => key.startsWith('hesabyar-pwa-v'));
    if (!appCache) return { keys, cache: null, entries: [] };
    const cache = await caches.open(appCache);
    return { keys, cache: appCache, entries: await cache.keys().then(rows => rows.map(row => new URL(row.url).pathname)) };
  });
  expect(cacheState.cache).toBeTruthy();
  expect(cacheState.entries).toContain('/index.html');
  expect(cacheState.entries).toContain('/manifest.webmanifest');

  await context.setOffline(true);
  try {
    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(page.locator('#quickAdd')).toBeVisible({ timeout: 45000 });
    const offlineController = await page.evaluate(() => !!navigator.serviceWorker.controller);
    expect(offlineController).toBe(true);
  } finally {
    await context.setOffline(false);
  }
});

test('two open tabs are controlled by the active service worker', async ({ context }) => {
  const page1 = await context.newPage();
  await page1.goto('/', { waitUntil: 'domcontentloaded' });
  await waitForAppAndController(page1);

  const page2 = await context.newPage();
  await page2.goto('/', { waitUntil: 'domcontentloaded' });
  await waitForAppAndController(page2);

  const controllers = await Promise.all([
    page1.evaluate(() => navigator.serviceWorker.controller?.scriptURL || ''),
    page2.evaluate(() => navigator.serviceWorker.controller?.scriptURL || '')
  ]);
  expect(controllers[0]).toMatch(/\\/sw\\.js$/);
  expect(controllers[1]).toMatch(/\\/sw\\.js$/);
  expect(controllers[0]).toBe(controllers[1]);
});
