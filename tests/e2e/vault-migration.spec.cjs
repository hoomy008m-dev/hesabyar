const { test, expect } = require('@playwright/test');

const workspaceId = '11111111-1111-4111-8111-111111111111';

test('declining legacy-vault migration blocks new-workspace initialization without touching old data', async ({ page }) => {
  let downloads = 0;
  page.on('download', () => { downloads += 1; });
  await page.addInitScript(({ workspaceId }) => {
    sessionStorage.setItem('hesabyar_account_user_v1', 'legacy-user');
    sessionStorage.setItem('hesabyar_active_workspace_v1', workspaceId);
    window.confirm = () => false;
    window.prompt = () => 'Migration-Test-Passphrase-2026!';
  }, { workspaceId });

  // Pause the bootstrap script so the old encrypted primary vault and legacy
  // plaintext residue can be seeded before initialization inspects storage.
  await page.route('**/vault-bootstrap.js', async route => {
    await page.evaluate(async () => {
      localStorage.setItem('hesabyar_transactions_v1', JSON.stringify([{ id: 8801, amount: 1500, note: 'legacy plaintext residue' }]));
      const db = await new Promise((resolve, reject) => {
        const request = indexedDB.open('hesabyar-secure-vault', 1);
        request.onupgradeneeded = () => {
          if (!request.result.objectStoreNames.contains('vault')) request.result.createObjectStore('vault');
        };
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
      await new Promise((resolve, reject) => {
        const tx = db.transaction('vault', 'readwrite');
        tx.objectStore('vault').put({ format: 'legacy-primary-sentinel', payload: 'must-remain-untouched' }, 'primary');
        tx.oncomplete = resolve;
        tx.onerror = () => reject(tx.error);
        tx.onabort = () => reject(tx.error || new Error('seed transaction aborted'));
      });
      db.close();
    });
    await route.continue();
  });

  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await expect(page.locator('#vaultBlockMessage')).toContainText('انتقال مخزن قدیمی به فضای مالی جدید رد شد');

  const state = await page.evaluate(async workspaceId => {
    const db = await new Promise((resolve, reject) => {
      const request = indexedDB.open('hesabyar-secure-vault', 1);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const records = await new Promise((resolve, reject) => {
      const tx = db.transaction('vault', 'readonly');
      const store = tx.objectStore('vault');
      const result = {};
      const primary = store.get('primary');
      const workspace = store.get('workspace:' + workspaceId);
      primary.onsuccess = () => { result.primary = primary.result || null; };
      workspace.onsuccess = () => { result.workspace = workspace.result || null; };
      tx.oncomplete = () => resolve(result);
      tx.onerror = () => reject(tx.error);
    });
    db.close();
    return {
      records,
      legacyPlaintext: localStorage.getItem('hesabyar_transactions_v1')
    };
  }, workspaceId);

  expect(state.records.primary).toEqual({ format: 'legacy-primary-sentinel', payload: 'must-remain-untouched' });
  expect(state.records.workspace).toBeNull();
  expect(state.legacyPlaintext).toContain('legacy plaintext residue');
  expect(downloads).toBe(0);
});
