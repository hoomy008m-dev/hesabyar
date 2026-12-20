const { test, expect } = require('@playwright/test');
const fs = require('node:fs/promises');
const { webcrypto } = require('node:crypto');
const { startFinancialApp } = require('./financial-workflow-helpers.cjs');

test('encrypted vault compare-and-set rejects a stale concurrent tab without overwriting the winner', async ({ page, context }) => {
  await startFinancialApp(page);
  const second = await context.newPage();
  await startFinancialApp(second);

  // Both pages have loaded the same encrypted-vault envelope.
  await page.evaluate(() => localStorage.setItem('hesabyar_concurrency_probe_tab_a_v1', 'tab-a'));
  await second.evaluate(() => localStorage.setItem('hesabyar_concurrency_probe_tab_b_v1', 'tab-b'));

  const outcomes = await Promise.all([
    page.evaluate(async () => {
      try { await window.HesabyarVault.flush(); return 'saved'; }
      catch (error) { return 'conflict'; }
    }),
    second.evaluate(async () => {
      try { await window.HesabyarVault.flush(); return 'saved'; }
      catch (error) { return 'conflict'; }
    })
  ]);

  expect(outcomes.filter(value => value === 'saved')).toHaveLength(1);
  expect(outcomes.filter(value => value === 'conflict')).toHaveLength(1);

  const staleTab = outcomes[0] === 'conflict' ? page : second;
  await expect(staleTab.locator('#hesabyarVaultConflict')).toBeVisible();
  expect(await staleTab.evaluate(() => window.HesabyarVault.conflicted)).toBe(true);
  const blockedWrite = await staleTab.evaluate(() => {
    try { localStorage.setItem('hesabyar_after_conflict_must_not_write_v1', 'blocked'); return false; }
    catch { return true; }
  });
  expect(blockedWrite, 'a stale tab must reject further financial writes').toBe(true);
  expect(await staleTab.evaluate(() => localStorage.getItem('hesabyar_after_conflict_must_not_write_v1'))).toBeNull();

  // The recovery export must contain the stale tab's unsaved data, encrypted.
  staleTab.once('dialog', dialog => dialog.accept('conflict-recovery-passphrase-2026'));
  const downloadPromise = staleTab.waitForEvent('download');
  await staleTab.locator('#hesabyarConflictBackup').click();
  const download = await downloadPromise;
  const backupText = await fs.readFile(await download.path(), 'utf8');
  const backup = JSON.parse(backupText);
  expect(backup).toMatchObject({
    format: 'hesabyar-encrypted-backup',
    version: 2,
    algorithm: 'AES-256-GCM',
    kdf: 'PBKDF2-SHA-256',
    iterations: 310000
  });
  const salt = Buffer.from(backup.salt, 'base64');
  const iv = Buffer.from(backup.iv, 'base64');
  const ciphertext = Buffer.from(backup.ciphertext, 'base64');
  const material = await webcrypto.subtle.importKey('raw', new TextEncoder().encode('conflict-recovery-passphrase-2026'), 'PBKDF2', false, ['deriveKey']);
  const key = await webcrypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: backup.iterations, hash: 'SHA-256' }, material, { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
  const plaintext = await webcrypto.subtle.decrypt({ name: 'AES-GCM', iv, additionalData: new TextEncoder().encode('hesabyar-backup-v2'), tagLength: 128 }, key, ciphertext);
  const recovered = JSON.parse(new TextDecoder().decode(plaintext));
  expect(recovered.app).toBe('hesabyar');
  expect(recovered.version).toBe(2);
  expect(recovered.storage.hesabyar_concurrency_probe_tab_a_v1 || recovered.storage.hesabyar_concurrency_probe_tab_b_v1).toMatch(/^tab-[ab]$/);
  expect(recovered.storage.hesabyar_after_conflict_must_not_write_v1).toBeUndefined();
  await fs.rm(await download.path(), { force: true });

  // Reload one tab to read the winning encrypted snapshot from IndexedDB.
  await page.reload({ waitUntil: 'domcontentloaded' });
  await expect(page.locator('#quickAdd')).toBeVisible({ timeout: 45000 });
  await expect.poll(() => page.evaluate(() => !!window.HesabyarVault?.enabled), { timeout: 45000 }).toBe(true);
  const persisted = await page.evaluate(() => ({
    tabA: localStorage.getItem('hesabyar_concurrency_probe_tab_a_v1'),
    tabB: localStorage.getItem('hesabyar_concurrency_probe_tab_b_v1')
  }));
  expect([persisted.tabA, persisted.tabB].filter(value => value !== null)).toHaveLength(1);
  expect(persisted.tabA === 'tab-a' || persisted.tabB === 'tab-b').toBe(true);
  await second.close();
});


test('atomic restore keeps the stale tab snapshot when a concurrent vault write wins', async ({ page, context }) => {
  await startFinancialApp(page);
  await page.evaluate(async () => {
    localStorage.setItem('hesabyar_atomic_restore_baseline_v1', 'preserve-this-snapshot');
    await window.HesabyarVault.flush();
  });
  const second = await context.newPage();
  await startFinancialApp(second);
  await expect.poll(() => second.evaluate(() => localStorage.getItem('hesabyar_atomic_restore_baseline_v1'))).toBe('preserve-this-snapshot');

  const outcomes = await Promise.all([
    page.evaluate(async () => {
      const storage = Object.fromEntries(Array.from({ length: localStorage.length }, (_, i) => localStorage.key(i)).filter(key => key && key.startsWith('hesabyar_') && key !== 'hesabyar_security_pin_v1').map(key => [key, localStorage.getItem(key)]));
      try {
        await window.HesabyarVault.replaceStorage({ ...storage, hesabyar_restore_attempt_tab_a_v1: 'replacement-a' });
        return 'saved';
      } catch { return 'conflict'; }
    }),
    second.evaluate(async () => {
      const storage = Object.fromEntries(Array.from({ length: localStorage.length }, (_, i) => localStorage.key(i)).filter(Boolean).map(key => [key, localStorage.getItem(key)]));
      try {
        await window.HesabyarVault.replaceStorage({ ...storage, hesabyar_restore_attempt_tab_b_v1: 'replacement-b' });
        return 'saved';
      } catch { return 'conflict'; }
    })
  ]);

  expect(outcomes.filter(value => value === 'saved')).toHaveLength(1);
  expect(outcomes.filter(value => value === 'conflict')).toHaveLength(1);
  const staleTab = outcomes[0] === 'conflict' ? page : second;
  const staleState = await staleTab.evaluate(() => ({
    baseline: localStorage.getItem('hesabyar_atomic_restore_baseline_v1'),
    a: localStorage.getItem('hesabyar_restore_attempt_tab_a_v1'),
    b: localStorage.getItem('hesabyar_restore_attempt_tab_b_v1'),
    conflicted: window.HesabyarVault.conflicted
  }));
  expect(staleState.baseline).toBe('preserve-this-snapshot');
  expect(staleState.a).toBeNull();
  expect(staleState.b).toBeNull();
  expect(staleState.conflicted).toBe(true);
  await expect(staleTab.locator('#hesabyarVaultConflict')).toBeVisible();
  await second.close();
});
