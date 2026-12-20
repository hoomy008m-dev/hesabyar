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


test('failed IndexedDB commit rolls back replacement in memory and preserves the durable snapshot', async ({ page }) => {
  await startFinancialApp(page);
  await page.evaluate(async () => {
    localStorage.setItem('hesabyar_restore_failure_baseline_v1', 'original-value');
    await window.HesabyarVault.flush();
  });

  const result = await page.evaluate(async () => {
    const before = localStorage.getItem('hesabyar_restore_failure_baseline_v1');
    const proto = IDBDatabase.prototype;
    const originalTransaction = proto.transaction;
    let failNextVaultWrite = true;

    proto.transaction = function (storeNames, mode, ...rest) {
      const tx = originalTransaction.call(this, storeNames, mode, ...rest);
      const includesVault = Array.isArray(storeNames)
        ? storeNames.includes('vault')
        : storeNames === 'vault';
      if (failNextVaultWrite && mode === 'readwrite' && includesVault) {
        const originalObjectStore = tx.objectStore.bind(tx);
        tx.objectStore = name => {
          const store = originalObjectStore(name);
          if (name === 'vault') {
            const originalPut = store.put.bind(store);
            store.put = (...args) => {
              const request = originalPut(...args);
              if (failNextVaultWrite) {
                failNextVaultWrite = false;
                queueMicrotask(() => {
                  try { tx.abort(); } catch {}
                });
              }
              return request;
            };
          }
          return store;
        };
      }
      return tx;
    };

    let failed = false;
    try {
      const replacement = Object.fromEntries(
        Array.from({ length: localStorage.length }, (_, i) => localStorage.key(i))
          .filter(key => key && key.startsWith('hesabyar_') && key !== 'hesabyar_security_pin_v1')
          .map(key => [key, localStorage.getItem(key)])
      );
      replacement.hesabyar_restore_failure_baseline_v1 = 'replacement-value';
      replacement.hesabyar_restore_failure_probe_v1 = 'must-not-persist';
      await window.HesabyarVault.replaceStorage(replacement);
    } catch {
      failed = true;
    } finally {
      proto.transaction = originalTransaction;
    }

    const afterFailure = {
      failed,
      baseline: localStorage.getItem('hesabyar_restore_failure_baseline_v1'),
      probe: localStorage.getItem('hesabyar_restore_failure_probe_v1'),
      conflicted: window.HesabyarVault.conflicted
    };

    // Do not manually flush: the failed replacement must re-arm the pending
    // debounce write so the restored pre-attempt snapshot becomes durable.
    return { before, afterFailure };
  });

  expect(result.before).toBe('original-value');
  expect(result.afterFailure).toEqual({
    failed: true,
    baseline: 'original-value',
    probe: null,
    conflicted: false
  });

  await page.waitForTimeout(600); // allow the restored pending snapshot retry to commit
  await page.reload({ waitUntil: 'domcontentloaded' });
  await expect(page.locator('#quickAdd')).toBeVisible({ timeout: 45000 });
  await expect.poll(() => page.evaluate(() => !!window.HesabyarVault?.enabled), { timeout: 45000 }).toBe(true);
  const durable = await page.evaluate(() => ({
    baseline: localStorage.getItem('hesabyar_restore_failure_baseline_v1'),
    probe: localStorage.getItem('hesabyar_restore_failure_probe_v1')
  }));
  expect(durable).toEqual({ baseline: 'original-value', probe: null });
});


test('vault rejects financial writes while an atomic restore is committing', async ({ page }) => {
  await startFinancialApp(page);
  await page.evaluate(async () => {
    localStorage.setItem('hesabyar_restore_lock_baseline_v1', 'before');
    await window.HesabyarVault.flush();
  });

  const result = await page.evaluate(async () => {
    const replacement = Object.fromEntries(
      Array.from({ length: localStorage.length }, (_, i) => localStorage.key(i))
        .filter(key => key && key.startsWith('hesabyar_') && key !== 'hesabyar_security_pin_v1')
        .map(key => [key, localStorage.getItem(key)])
    );
    replacement.hesabyar_restore_lock_baseline_v1 = 'after';
    const restoring = window.HesabyarVault.replaceStorage(replacement);
    let concurrentWriteBlocked = false;
    try {
      localStorage.setItem('hesabyar_restore_during_commit_v1', 'must-be-rejected');
    } catch {
      concurrentWriteBlocked = true;
    }
    await restoring;
    return {
      concurrentWriteBlocked,
      baseline: localStorage.getItem('hesabyar_restore_lock_baseline_v1'),
      concurrentValue: localStorage.getItem('hesabyar_restore_during_commit_v1')
    };
  });

  expect(result).toEqual({
    concurrentWriteBlocked: true,
    baseline: 'after',
    concurrentValue: null
  });

  await page.reload({ waitUntil: 'domcontentloaded' });
  await expect(page.locator('#quickAdd')).toBeVisible({ timeout: 45000 });
  await expect.poll(() => page.evaluate(() => !!window.HesabyarVault?.enabled), { timeout: 45000 }).toBe(true);
  expect(await page.evaluate(() => ({
    baseline: localStorage.getItem('hesabyar_restore_lock_baseline_v1'),
    concurrentValue: localStorage.getItem('hesabyar_restore_during_commit_v1')
  }))).toEqual({ baseline: 'after', concurrentValue: null });
});


test('internal backup restore conflict preserves the stale tab snapshot for encrypted recovery', async ({ page, context }) => {
  await startFinancialApp(page);
  const staleBaseline = await page.evaluate(async () => {
    localStorage.setItem('hesabyar_internal_restore_conflict_probe_v1', 'stale-tab-current-value');
    await window.HesabyarVault.flush();
    if (typeof window.createInternalBackup !== 'function' || typeof window.restoreInternalBackup !== 'function') {
      throw new Error('Internal backup restore functions are not exposed');
    }
    if (!window.createInternalBackup('E2E internal restore conflict baseline')) {
      throw new Error('Could not create internal restore baseline');
    }
    const backups = JSON.parse(localStorage.getItem('hesabyar_internal_backups_v1') || '[]');
    const baseline = backups.find(item => item.reason === 'E2E internal restore conflict baseline');
    if (!baseline) throw new Error('Internal restore baseline was not found');
    localStorage.setItem('hesabyar_internal_restore_conflict_probe_v1', 'stale-tab-unsaved-current-value');
    await window.HesabyarVault.flush();
    return {
      id: baseline.id,
      current: localStorage.getItem('hesabyar_internal_restore_conflict_probe_v1')
    };
  });

  const second = await context.newPage();
  await startFinancialApp(second);
  await expect.poll(() => second.evaluate(() => localStorage.getItem('hesabyar_internal_restore_conflict_probe_v1')))
    .toBe(staleBaseline.current);

  // The second tab commits a newer snapshot after the first tab loaded its baseline.
  await second.evaluate(async () => {
    localStorage.setItem('hesabyar_internal_restore_conflict_winner_v1', 'winning-tab-value');
    await window.HesabyarVault.flush();
  });

  await page.evaluate(id => window.restoreInternalBackup(id), staleBaseline.id);
  await expect.poll(() => page.evaluate(() => window.HesabyarVault.conflicted)).toBe(true);
  await expect(page.locator('#hesabyarVaultConflict')).toBeVisible();
  const staleState = await page.evaluate(() => ({
    current: localStorage.getItem('hesabyar_internal_restore_conflict_probe_v1'),
    winner: localStorage.getItem('hesabyar_internal_restore_conflict_winner_v1'),
    backups: JSON.parse(localStorage.getItem('hesabyar_internal_backups_v1') || '[]')
  }));
  expect(staleState.current).toBe(staleBaseline.current);
  expect(staleState.winner).toBeNull();
  expect(staleState.backups.some(item => item.reason === 'E2E internal restore conflict baseline')).toBe(true);
  expect(staleState.backups.some(item => item.reason === 'پیش از بازیابی')).toBe(true);

  // The conflict recovery export must contain the preserved pre-restore snapshot,
  // not the historical snapshot that the user had attempted to restore.
  page.once('dialog', dialog => dialog.accept('internal-restore-conflict-passphrase-2026'));
  const downloadPromise = page.waitForEvent('download');
  await page.locator('#hesabyarConflictBackup').click();
  const download = await downloadPromise;
  const backupText = await fs.readFile(await download.path(), 'utf8');
  const envelope = JSON.parse(backupText);
  expect(envelope).toMatchObject({
    format: 'hesabyar-encrypted-backup',
    version: 2,
    algorithm: 'AES-256-GCM',
    kdf: 'PBKDF2-SHA-256'
  });
  const salt = Buffer.from(envelope.salt, 'base64');
  const iv = Buffer.from(envelope.iv, 'base64');
  const ciphertext = Buffer.from(envelope.ciphertext, 'base64');
  const material = await webcrypto.subtle.importKey('raw', new TextEncoder().encode('internal-restore-conflict-passphrase-2026'), 'PBKDF2', false, ['deriveKey']);
  const key = await webcrypto.subtle.deriveKey(
    { name: 'PBKDF2', salt, iterations: envelope.iterations, hash: 'SHA-256' },
    material,
    { name: 'AES-GCM', length: 256 },
    false,
    ['decrypt']
  );
  const plaintext = await webcrypto.subtle.decrypt(
    { name: 'AES-GCM', iv, additionalData: new TextEncoder().encode('hesabyar-backup-v2'), tagLength: 128 },
    key,
    ciphertext
  );
  const recovered = JSON.parse(new TextDecoder().decode(plaintext));
  expect(recovered.storage.hesabyar_internal_restore_conflict_probe_v1).toBe(staleBaseline.current);
  expect(recovered.storage.hesabyar_internal_restore_conflict_winner_v1).toBeUndefined();
  expect(recovered.storage.hesabyar_internal_backups_v1).toBeTruthy();
  await fs.rm(await download.path(), { force: true });

  // Reload the winning tab and ensure the winner's durable state was not overwritten.
  await second.reload({ waitUntil: 'domcontentloaded' });
  await expect(second.locator('#quickAdd')).toBeVisible({ timeout: 45000 });
  await expect.poll(() => second.evaluate(() => !!window.HesabyarVault?.enabled), { timeout: 45000 }).toBe(true);
  await expect.poll(() => second.evaluate(() => localStorage.getItem('hesabyar_internal_restore_conflict_winner_v1')))
    .toBe('winning-tab-value');
  await second.close();
});
