const { test, expect } = require('@playwright/test');
const { pbkdf2Sync, createDecipheriv } = require('node:crypto');
const { startFinancialApp } = require('./financial-workflow-helpers.cjs');

const workspaceId = '22222222-2222-4222-8222-222222222222';

test('existing workspace refuses origin-wide plaintext residue instead of importing another workspace data', async ({ page }) => {
  await startFinancialApp(page);

  const originalEnvelope = await page.evaluate(async workspaceId => {
    const db = await new Promise((resolve, reject) => {
      const request = indexedDB.open('hesabyar-secure-vault', 1);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const copied = await new Promise((resolve, reject) => {
      const tx = db.transaction('vault', 'readwrite');
      const store = tx.objectStore('vault');
      const primary = store.get('primary');
      const device = store.get('device-key');
      const values = {};
      primary.onsuccess = () => { values.envelope = primary.result; };
      device.onsuccess = () => { values.deviceKey = device.result; };
      tx.oncomplete = () => {
        if (!values.envelope) return reject(new Error('primary envelope missing'));
        resolve(values);
      };
      tx.onerror = () => reject(tx.error);
    });
    await new Promise((resolve, reject) => {
      const tx = db.transaction('vault', 'readwrite');
      const store = tx.objectStore('vault');
      store.put(copied.envelope, 'workspace:' + workspaceId);
      if (copied.deviceKey) store.put(copied.deviceKey, 'device-key:' + workspaceId);
      store.delete('primary');
      store.delete('device-key');
      tx.oncomplete = resolve;
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error || new Error('workspace setup aborted'));
    });
    db.close();
    return copied.envelope;
  }, workspaceId);

  await page.addInitScript(({ workspaceId }) => {
    sessionStorage.setItem('hesabyar_account_user_v1', 'workspace-owner-test');
    sessionStorage.setItem('hesabyar_active_workspace_v1', workspaceId);
    localStorage.setItem('hesabyar_transactions_v1', JSON.stringify([
      { id: 8802, amount: 99000, note: 'must not cross workspace boundary' }
    ]));
    window.prompt = () => 'Orphan-Recovery-Test-2026!';
  }, { workspaceId });

  await page.reload({ waitUntil: 'domcontentloaded' });
  await expect(page.locator('#vaultBlockMessage')).toContainText('داده‌های قدیمیِ خارج از فضای مالی شناسایی شد', { timeout: 45000 });

  const state = await page.evaluate(async workspaceId => {
    const db = await new Promise((resolve, reject) => {
      const request = indexedDB.open('hesabyar-secure-vault', 1);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const result = await new Promise((resolve, reject) => {
      const tx = db.transaction('vault', 'readonly');
      const store = tx.objectStore('vault');
      const req = store.get('workspace:' + workspaceId);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
      tx.oncomplete = () => db.close();
    });
    return {
      envelope: result,
      plaintext: localStorage.getItem('hesabyar_transactions_v1')
    };
  }, workspaceId);

  expect(state.envelope).toEqual(originalEnvelope);
  expect(state.plaintext).toContain('must not cross workspace boundary');

  const downloadPromise = page.waitForEvent('download');
  await page.locator('#vaultOrphanBackup').click();
  const download = await downloadPromise;
  const stream = await download.createReadStream();
  const chunks = [];
  for await (const chunk of stream) chunks.push(chunk);
  const envelope = JSON.parse(Buffer.concat(chunks).toString('utf8'));
  expect(envelope.format).toBe('hesabyar-encrypted-backup');
  expect(envelope.version).toBe(2);
  const salt = Buffer.from(envelope.salt, 'base64');
  const iv = Buffer.from(envelope.iv, 'base64');
  const packed = Buffer.from(envelope.ciphertext, 'base64');
  const key = pbkdf2Sync('Orphan-Recovery-Test-2026!', salt, envelope.iterations, 32, 'sha256');
  const decipher = createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAAD(Buffer.from('hesabyar-backup-v2'));
  decipher.setAuthTag(packed.subarray(packed.length - 16));
  const clear = Buffer.concat([decipher.update(packed.subarray(0, -16)), decipher.final()]);
  const backup = JSON.parse(clear.toString('utf8'));
  expect(backup.storage.hesabyar_transactions_v1).toContain('must not cross workspace boundary');
  expect(await page.locator('#vaultOrphanStatus').textContent()).toContain('فضای مالی فعلی تغییر نکرد');
});

test('an unlocked tab cannot persist stale data after its account or workspace identity changes', async ({ page }) => {
  await startFinancialApp(page);

  const baseline = await page.evaluate(async () => {
    localStorage.setItem('hesabyar_transactions_v1', JSON.stringify([
      { id: 'before-switch', amount: 125000, note: 'original workspace record' }
    ]));
    await window.HesabyarVault.flush();
    const db = await new Promise((resolve, reject) => {
      const request = indexedDB.open('hesabyar-secure-vault', 1);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const envelope = await new Promise((resolve, reject) => {
      const tx = db.transaction('vault', 'readonly');
      const request = tx.objectStore('vault').get('primary');
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
      tx.oncomplete = () => db.close();
    });
    return envelope;
  });

  await page.evaluate(() => {
    sessionStorage.setItem('hesabyar_account_user_v1', 'different-account-after-unlock');
    sessionStorage.setItem('hesabyar_active_workspace_v1', '33333333-3333-4333-8333-333333333333');
    localStorage.setItem('hesabyar_transactions_v1', JSON.stringify([
      { id: 'after-switch', amount: 990000, note: 'must remain only in stale tab memory' }
    ]));
  });

  await expect(page.locator('#hesabyarVaultConflict')).toBeVisible({ timeout: 10000 });
  await expect(page.locator('#hesabyarVaultConflict')).toContainText('حساب یا فضای مالی');

  const result = await page.evaluate(async () => {
    const db = await new Promise((resolve, reject) => {
      const request = indexedDB.open('hesabyar-secure-vault', 1);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const values = await new Promise((resolve, reject) => {
      const tx = db.transaction('vault', 'readonly');
      const store = tx.objectStore('vault');
      const primary = store.get('primary');
      const workspace = store.get('workspace:33333333-3333-4333-8333-333333333333');
      const out = {};
      primary.onsuccess = () => { out.primary = primary.result; };
      workspace.onsuccess = () => { out.workspace = workspace.result; };
      tx.oncomplete = () => { db.close(); resolve(out); };
      tx.onerror = () => reject(tx.error);
    });
    return {
      ...values,
      memory: JSON.parse(localStorage.getItem('hesabyar_transactions_v1') || '[]')
    };
  });

  expect(result.primary).toEqual(baseline);
  expect(result.workspace).toBeUndefined();
  expect(result.memory).toContainEqual({
    id: 'after-switch', amount: 990000, note: 'must remain only in stale tab memory'
  });
});
