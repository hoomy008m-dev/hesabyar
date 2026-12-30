const { test, expect } = require('@playwright/test');
const fs = require('node:fs/promises');

async function enterPassword(page, password) {
  const dialog = page.locator('#hesabyarInputDialog');
  await expect(dialog).toBeVisible({ timeout: 15000 });
  await dialog.locator('.app-input-control').fill(password);
  await dialog.locator('.app-input-accept').click();
}

test('encrypted backup round-trip restores the exact stored data after local changes', async ({ page }) => {
  const pageErrors = [];
  const backupPass = 'Hesabyar-E2E-Roundtrip-2026!';
  page.on('pageerror', error => pageErrors.push(error.message));
  await page.addInitScript((pass) => {
    const prompts = [
      'Hesabyar-E2E-Vault-2026!',
      'Hesabyar-E2E-Vault-2026!',
      pass,
      pass,
      pass,
      pass,
      pass
    ];
    window.prompt = () => prompts.shift() || pass;
    window.confirm = () => true;
    window.alert = () => {};
  }, backupPass);
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await expect(page.locator('#quickAdd')).toBeVisible({ timeout: 45000 });
  await expect.poll(() => page.evaluate(() => !!window.HesabyarVault?.enabled), { timeout: 45000 }).toBe(true);
  await expect.poll(() => page.evaluate(() => window.__hesabyarAppReady === true), { timeout: 45000 }).toBe(true);
  await expect.poll(() => page.evaluate(() => window.__hesabyarAppReady === true), { timeout: 45000 }).toBe(true);

  const originalCategories = ['خوراک', 'حمل‌ونقل', 'E2E نسخه پشتیبان'];
  await page.evaluate(async (categories) => {
    localStorage.setItem('hesabyar_categories_v1', JSON.stringify(categories));
    await window.HesabyarVault?.flush?.();
  }, originalCategories);

  await page.locator('#menuToggle').click();
  await expect(page.locator('#appDrawer')).toHaveAttribute('aria-hidden', 'false');
  await expect(page.locator('#menuToggle')).toHaveAttribute('aria-expanded', 'true');
  const backupNav = page.locator('#appDrawer [data-target="backupSection"]');
  await page.locator('#appDrawer').evaluate(drawer => { drawer.scrollTop = drawer.scrollHeight; });
  await expect(backupNav).toBeInViewport();
  await backupNav.click();
  const downloadPromise = page.waitForEvent('download');
  await page.locator('#backup').click();
  await enterPassword(page, backupPass);
  await enterPassword(page, backupPass);
  const download = await downloadPromise;
  const backupPath = await download.path();
  expect(backupPath).toBeTruthy();
  const backupBytes = await fs.readFile(backupPath);
  const envelope = JSON.parse(backupBytes.toString('utf8'));
  expect(envelope).toMatchObject({
    format: 'hesabyar-encrypted-backup',
    version: 2,
    algorithm: 'AES-256-GCM',
    kdf: 'PBKDF2-SHA-256'
  });

  // Simulate subsequent edits and prove restore returns to the saved snapshot.
  const changedCategories = ['فقط تغییر آزمایشی'];
  await page.evaluate(async (categories) => {
    localStorage.setItem('hesabyar_categories_v1', JSON.stringify(categories));
    await window.HesabyarVault?.flush?.();
  }, changedCategories);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('hesabyar_categories_v1')))).toEqual(changedCategories);

  await page.locator('#encryptedRestoreBtn').click();
  await page.locator('#encryptedRestoreFile').setInputFiles({
    name: 'roundtrip.hesabyar',
    mimeType: 'application/vnd.hesabyar.encrypted+json',
    buffer: backupBytes
  });
  await enterPassword(page, backupPass);
  await expect(page.locator('#hesabyarConfirmDialog')).toBeVisible({ timeout: 15000 });
  await page.locator('#hesabyarConfirmDialog .app-confirm-accept').click();
  await expect(page.locator('#quickAdd')).toBeVisible({ timeout: 45000 });
  await expect.poll(() => page.evaluate(() => !!window.HesabyarVault?.enabled), { timeout: 45000 }).toBe(true);
  await expect.poll(() => page.evaluate(() => {
    try { return JSON.parse(localStorage.getItem('hesabyar_categories_v1') || 'null'); }
    catch { return null; }
  })).toEqual(originalCategories);
  expect(pageErrors, 'backup round-trip must not cause runtime errors').toEqual([]);
});
