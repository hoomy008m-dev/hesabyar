const { test, expect } = require('@playwright/test');
const fs = require('node:fs/promises');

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

  const originalCategories = ['خوراک', 'حمل‌ونقل', 'E2E نسخه پشتیبان'];
  await page.evaluate(async (categories) => {
    localStorage.setItem('hesabyar_categories_v1', JSON.stringify(categories));
    await window.HesabyarVault?.flush?.();
  }, originalCategories);

  await page.locator('#menuToggle').click();
  const drawer = page.locator('#appDrawer');
  await expect(drawer).toHaveClass(/open/);
  // The backup entry is near the bottom of the tall desktop drawer. Scroll
  // the drawer itself so the browser can interact with the clipped nav item.
  await drawer.evaluate(element => { element.scrollTop = element.scrollHeight; });
  const backupNav = drawer.locator('[data-target="backupSection"]');
  await backupNav.scrollIntoViewIfNeeded();
  await backupNav.click();
  const downloadPromise = page.waitForEvent('download');
  await page.locator('#backup').click();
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
  await page.locator('.app-confirm-accept').click();
  await expect(page.locator('#quickAdd')).toBeVisible({ timeout: 45000 });
  await expect.poll(() => page.evaluate(() => !!window.HesabyarVault?.enabled), { timeout: 45000 }).toBe(true);
  await expect.poll(() => page.evaluate(() => {
    try { return JSON.parse(localStorage.getItem('hesabyar_categories_v1') || 'null'); }
    catch { return null; }
  })).toEqual(originalCategories);
  expect(pageErrors, 'backup round-trip must not cause runtime errors').toEqual([]);
});
