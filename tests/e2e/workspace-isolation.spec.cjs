const { test, expect } = require('@playwright/test');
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
        store; // keep the transaction scope explicit for the setup below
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
});
