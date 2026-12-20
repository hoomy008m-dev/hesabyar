const { test, expect } = require('@playwright/test');

const vaultPass = 'Hesabyar-E2E-Vault-2026!';
const backupPass = 'Hesabyar-Failure-Backup-2026!';

async function start(page, restorePassword = backupPass) {
  const pageErrors = [];
  page.on('pageerror', error => pageErrors.push(error.message));
  await page.addInitScript(({ vaultPass, restorePassword }) => {
    const prompts = [vaultPass, vaultPass, restorePassword];
    window.prompt = () => prompts.shift() || restorePassword;
    window.confirm = () => true;
    window.__testAlerts = [];
    window.alert = message => window.__testAlerts.push(String(message));
  }, { vaultPass, restorePassword });
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await expect(page.locator('#quickAdd')).toBeVisible({ timeout: 45000 });
  await expect.poll(() => page.evaluate(() => !!window.HesabyarVault?.enabled), { timeout: 45000 }).toBe(true);
  return pageErrors;
}

async function makeEnvelope(page, password, storage) {
  return page.evaluate(async ({ password, storage }) => {
    const encoder = new TextEncoder();
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const material = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveKey']);
    const key = await crypto.subtle.deriveKey(
      { name: 'PBKDF2', salt, iterations: 200000, hash: 'SHA-256' },
      material,
      { name: 'AES-GCM', length: 256 },
      false,
      ['encrypt']
    );
    const ciphertext = new Uint8Array(await crypto.subtle.encrypt(
      { name: 'AES-GCM', iv, tagLength: 128, additionalData: encoder.encode('hesabyar-backup-v2') },
      key,
      encoder.encode(JSON.stringify({ app: 'hesabyar', version: 14, createdAt: new Date().toISOString(), storage }))
    ));
    const toBase64 = bytes => btoa(String.fromCharCode(...bytes));
    return {
      format: 'hesabyar-encrypted-backup',
      version: 2,
      algorithm: 'AES-256-GCM',
      kdf: 'PBKDF2-SHA-256',
      iterations: 200000,
      salt: toBase64(salt),
      iv: toBase64(iv),
      ciphertext: toBase64(ciphertext)
    };
  }, { password, storage });
}

async function openRestore(page, envelope) {
  await page.locator('#menuToggle').click();
  const drawer = page.locator('#appDrawer');
  const backupLink = drawer.locator('[data-target="backupSection"]');
  await expect(drawer).toHaveClass(/open/);
  // The desktop drawer can be taller than the viewport. Scroll its own
  // overflow container before clicking the lower navigation entries.
  await drawer.evaluate(element => { element.scrollTop = element.scrollHeight; });
  await backupLink.evaluate(element => element.scrollIntoView({ block: 'center', inline: 'nearest' }));
  await expect(backupLink).toBeInViewport();
  await backupLink.click();
  await page.locator('#encryptedRestoreBtn').click();
  await page.locator('#encryptedRestoreFile').setInputFiles({
    name: 'integrity-test.hesabyar',
    mimeType: 'application/vnd.hesabyar.encrypted+json',
    buffer: Buffer.from(JSON.stringify(envelope), 'utf8')
  });
}

async function readState(page) {
  return page.evaluate(() => ({
    transactions: localStorage.getItem('hesabyar_transactions_v1'),
    categories: localStorage.getItem('hesabyar_categories_v1'),
    accounts: localStorage.getItem('hesabyar_accounts_v1')
  }));
}

test('wrong password leaves all existing financial data unchanged', async ({ page }) => {
  const errors = await start(page, 'Definitely-Wrong-Password-2026!');
  const before = await page.evaluate(() => {
    localStorage.setItem('hesabyar_transactions_v1', JSON.stringify([{ id: 7001, type: 'income', amount: 125000, date: '2026-12-14', category: 'حقوق و درآمد', account: 'نقدی', note: 'داده اصلی' }]));
    localStorage.setItem('hesabyar_categories_v1', JSON.stringify(['دسته اصلی']));
    return {
      transactions: localStorage.getItem('hesabyar_transactions_v1'),
      categories: localStorage.getItem('hesabyar_categories_v1')
    };
  });
  const envelope = await makeEnvelope(page, backupPass, {
    hesabyar_transactions_v1: JSON.stringify([{ id: 9001, type: 'income', amount: 999, note: 'نباید وارد شود' }]),
    hesabyar_categories_v1: JSON.stringify(['دسته جایگزین'])
  });

  await openRestore(page, envelope);
  await expect.poll(() => page.locator('#appToastRegion .app-toast-message').last().textContent()).toContain('گذرواژه اشتباه');
  const after = await readState(page);
  expect(after.transactions).toBe(before.transactions);
  expect(after.categories).toBe(before.categories);
  expect(errors).toEqual([]);
});

test('malformed JSON inside an authenticated backup is rejected before replacement', async ({ page }) => {
  const errors = await start(page);
  const before = await page.evaluate(() => {
    localStorage.setItem('hesabyar_transactions_v1', JSON.stringify([{ id: 7101, type: 'expense', amount: 45000, date: '2026-12-10', category: 'هزینه متفرقه', account: 'نقدی', note: 'تراکنش محفوظ' }]));
    localStorage.setItem('hesabyar_categories_v1', JSON.stringify(['دسته محفوظ']));
    return {
      transactions: localStorage.getItem('hesabyar_transactions_v1'),
      categories: localStorage.getItem('hesabyar_categories_v1')
    };
  });
  const envelope = await makeEnvelope(page, backupPass, {
    hesabyar_transactions_v1: '{broken-json',
    hesabyar_categories_v1: JSON.stringify(['داده جدید'])
  });

  await openRestore(page, envelope);
  await expect.poll(() => page.locator('#appToastRegion .app-toast-message').last().textContent()).toContain('اطلاعات فایل پشتیبان خراب');
  const after = await readState(page);
  expect(after.transactions).toBe(before.transactions);
  expect(after.categories).toBe(before.categories);
  await expect(page.locator('#hesabyarConfirmDialog')).toBeHidden();
  expect(errors).toEqual([]);
});

test('failed IndexedDB commit keeps encrypted restore atomic and preserves the durable snapshot', async ({ page }) => {
  const errors = await start(page);
  const before = await page.evaluate(async () => {
    localStorage.setItem('hesabyar_transactions_v1', JSON.stringify([{ id: 7201, type: 'income', amount: 250000, date: '2026-12-10', category: 'درآمد متفرقه', account: 'نقدی', note: 'تراکنش قبل از بازیابی' }]));
    localStorage.setItem('hesabyar_categories_v1', JSON.stringify(['دسته قبل از بازیابی']));
    localStorage.setItem('hesabyar_accounts_v1', JSON.stringify(['نقدی', 'حساب بانکی']));
    await window.HesabyarVault.flush();
    return {
      transactions: localStorage.getItem('hesabyar_transactions_v1'),
      categories: localStorage.getItem('hesabyar_categories_v1'),
      accounts: localStorage.getItem('hesabyar_accounts_v1')
    };
  });
  const envelope = await makeEnvelope(page, backupPass, {
    hesabyar_transactions_v1: JSON.stringify([{ id: 9901, type: 'expense', amount: 1, note: 'نباید وارد شود' }]),
    hesabyar_categories_v1: JSON.stringify(['دسته جایگزین']),
    hesabyar_accounts_v1: JSON.stringify(['حساب جایگزین'])
  });

  // Abort the next Vault IndexedDB write after its put is queued.
  await page.evaluate(() => {
    const original = IDBDatabase.prototype.transaction;
    let failed = false;
    IDBDatabase.prototype.transaction = function(storeNames, mode, options) {
      const tx = original.call(this, storeNames, mode, options);
      if (!failed && mode === 'readwrite' && (storeNames === 'vault' || (Array.isArray(storeNames) && storeNames.includes('vault')))) {
        failed = true;
        const originalObjectStore = tx.objectStore.bind(tx);
        tx.objectStore = name => {
          const store = originalObjectStore(name);
          if (name === 'vault') {
            const originalPut = store.put.bind(store);
            store.put = (...args) => {
              const request = originalPut(...args);
              queueMicrotask(() => { try { tx.abort(); } catch {} });
              return request;
            };
          }
          return store;
        };
      }
      return tx;
    };
  });

  await openRestore(page, envelope);
  await expect(page.locator('#hesabyarConfirmDialog')).toBeVisible({ timeout: 15000 });
  await page.locator('#hesabyarConfirmDialog .app-confirm-accept').click();
  await expect.poll(() => page.evaluate(() => window.__testAlerts || [])).toContainEqual(
    expect.stringContaining('مخزن قبلی دست‌نخورده باقی ماند')
  );

  expect(await readState(page)).toEqual(before);
  await page.reload({ waitUntil: 'domcontentloaded' });
  await expect(page.locator('#quickAdd')).toBeVisible({ timeout: 45000 });
  await expect.poll(() => page.evaluate(() => !!window.HesabyarVault?.enabled), { timeout: 45000 }).toBe(true);
  expect(await readState(page)).toEqual(before);
  expect(errors).toEqual([]);
});


test('internal backup restore atomically replaces the vault and preserves the recovery list', async ({ page }) => {
  const errors = await start(page);
  const fixture = await page.evaluate(async () => {
    localStorage.setItem('hesabyar_transactions_v1', JSON.stringify([{ id: 7301, type: 'income', amount: 125000, note: 'نسخه اصلی' }]));
    localStorage.setItem('hesabyar_categories_v1', JSON.stringify(['دسته اصلی']));
    await window.HesabyarVault.flush();
    if (typeof window.createInternalBackup !== 'function' || typeof window.restoreInternalBackup !== 'function') {
      throw new Error('Internal backup functions are not exposed to the page');
    }
    if (!window.createInternalBackup('E2E atomic restore baseline')) throw new Error('Could not create baseline backup');
    const list = JSON.parse(localStorage.getItem('hesabyar_internal_backups_v1') || '[]');
    const baseline = list.find(item => item.reason === 'E2E atomic restore baseline');
    if (!baseline) throw new Error('Baseline backup was not created');
    localStorage.setItem('hesabyar_transactions_v1', JSON.stringify([{ id: 7399, type: 'expense', amount: 1, note: 'تغییر بعدی' }]));
    localStorage.setItem('hesabyar_categories_v1', JSON.stringify(['دسته جدید']));
    await window.HesabyarVault.flush();
    return { id: baseline.id };
  });

  await page.evaluate(id => window.restoreInternalBackup(id), fixture.id);
  await expect(page.locator('#quickAdd')).toBeVisible({ timeout: 45000 });
  await expect.poll(() => page.evaluate(() => !!window.HesabyarVault?.enabled), { timeout: 45000 }).toBe(true);
  const restored = await page.evaluate(() => ({
    transactions: JSON.parse(localStorage.getItem('hesabyar_transactions_v1') || 'null'),
    categories: JSON.parse(localStorage.getItem('hesabyar_categories_v1') || 'null'),
    backups: JSON.parse(localStorage.getItem('hesabyar_internal_backups_v1') || '[]')
  }));
  expect(restored.transactions).toEqual([{ id: 7301, type: 'income', amount: 125000, note: 'نسخه اصلی' }]);
  expect(restored.categories).toEqual(['دسته اصلی']);
  expect(restored.backups.some(item => item.reason === 'E2E atomic restore baseline')).toBe(true);
  expect(restored.backups.some(item => item.reason === 'پیش از بازیابی')).toBe(true);
  expect(errors).toEqual([]);
});


test('failed IndexedDB commit keeps internal restore atomic and preserves the current recovery snapshot', async ({ page }) => {
  const errors = await start(page);
  const before = await page.evaluate(async () => {
    localStorage.setItem('hesabyar_transactions_v1', JSON.stringify([{ id: 7401, type: 'income', amount: 315000, note: 'وضعیت فعلی پیش از بازیابی داخلی' }]));
    localStorage.setItem('hesabyar_categories_v1', JSON.stringify(['دسته فعلی']));
    localStorage.setItem('hesabyar_accounts_v1', JSON.stringify(['نقدی', 'حساب بانکی']));
    await window.HesabyarVault.flush();
    if (typeof window.createInternalBackup !== 'function' || typeof window.restoreInternalBackup !== 'function') {
      throw new Error('Internal backup functions are not exposed to the page');
    }
    if (!window.createInternalBackup('E2E internal failure baseline')) throw new Error('Could not create baseline backup');
    const list = JSON.parse(localStorage.getItem('hesabyar_internal_backups_v1') || '[]');
    const baseline = list.find(item => item.reason === 'E2E internal failure baseline');
    if (!baseline) throw new Error('Baseline backup was not created');

    localStorage.setItem('hesabyar_transactions_v1', JSON.stringify([{ id: 7499, type: 'expense', amount: 9, note: 'وضعیت جاری که باید حفظ شود' }]));
    localStorage.setItem('hesabyar_categories_v1', JSON.stringify(['دسته جاری']));
    await window.HesabyarVault.flush();
    return {
      id: baseline.id,
      transactions: localStorage.getItem('hesabyar_transactions_v1'),
      categories: localStorage.getItem('hesabyar_categories_v1'),
      accounts: localStorage.getItem('hesabyar_accounts_v1')
    };
  });

  // Abort the next Vault IndexedDB write after its put is queued.
  await page.evaluate(() => {
    const original = IDBDatabase.prototype.transaction;
    let failed = false;
    IDBDatabase.prototype.transaction = function(storeNames, mode, options) {
      const tx = original.call(this, storeNames, mode, options);
      if (!failed && mode === 'readwrite' && (storeNames === 'vault' || (Array.isArray(storeNames) && storeNames.includes('vault')))) {
        failed = true;
        const originalObjectStore = tx.objectStore.bind(tx);
        tx.objectStore = name => {
          const store = originalObjectStore(name);
          if (name === 'vault') {
            const originalPut = store.put.bind(store);
            store.put = (...args) => {
              const request = originalPut(...args);
              queueMicrotask(() => { try { tx.abort(); } catch {} });
              return request;
            };
          }
          return store;
        };
      }
      return tx;
    };
  });

  await page.evaluate(id => window.restoreInternalBackup(id), before.id);
  await expect.poll(() => page.evaluate(() => window.__testAlerts || [])).toContainEqual(
    expect.stringContaining('مخزن قبلی دست‌نخورده باقی ماند')
  );

  const failedRestore = await page.evaluate(() => ({
    transactions: localStorage.getItem('hesabyar_transactions_v1'),
    categories: localStorage.getItem('hesabyar_categories_v1'),
    accounts: localStorage.getItem('hesabyar_accounts_v1'),
    backups: JSON.parse(localStorage.getItem('hesabyar_internal_backups_v1') || '[]')
  }));
  expect(failedRestore.transactions).toBe(before.transactions);
  expect(failedRestore.categories).toBe(before.categories);
  expect(failedRestore.accounts).toBe(before.accounts);
  expect(failedRestore.backups.some(item => item.reason === 'E2E internal failure baseline')).toBe(true);
  expect(failedRestore.backups.some(item => item.reason === 'پیش از بازیابی')).toBe(true);

  await page.reload({ waitUntil: 'domcontentloaded' });
  await expect(page.locator('#quickAdd')).toBeVisible({ timeout: 45000 });
  await expect.poll(() => page.evaluate(() => !!window.HesabyarVault?.enabled), { timeout: 45000 }).toBe(true);
  const afterReload = await page.evaluate(() => ({
    transactions: localStorage.getItem('hesabyar_transactions_v1'),
    categories: localStorage.getItem('hesabyar_categories_v1'),
    accounts: localStorage.getItem('hesabyar_accounts_v1'),
    backups: JSON.parse(localStorage.getItem('hesabyar_internal_backups_v1') || '[]')
  }));
  expect(afterReload.transactions).toBe(before.transactions);
  expect(afterReload.categories).toBe(before.categories);
  expect(afterReload.accounts).toBe(before.accounts);
  expect(afterReload.backups.some(item => item.reason === 'E2E internal failure baseline')).toBe(true);
  expect(afterReload.backups.some(item => item.reason === 'پیش از بازیابی')).toBe(true);
  expect(errors).toEqual([]);
});
