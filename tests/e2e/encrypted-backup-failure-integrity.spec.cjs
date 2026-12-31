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
    window.alert = () => {};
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
  // Vault activation can finish before app-core binds the drawer handler.
  await page.waitForFunction(() => typeof document.querySelector('#menuToggle')?.onclick === 'function');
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


async function enterRestorePassword(page, password) {
  const dialog = page.locator('#hesabyarInputDialog');
  await expect(dialog).toBeVisible({ timeout: 15000 });
  await dialog.locator('.app-input-control').fill(password);
  await dialog.locator('.app-input-accept').click();
  await expect(dialog).toBeHidden();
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
  await enterRestorePassword(page, 'Definitely-Wrong-Password-2026!');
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
  await enterRestorePassword(page, backupPass);
  await expect.poll(() => page.locator('#appToastRegion .app-toast-message').last().textContent()).toContain('اطلاعات فایل پشتیبان خراب');
  const after = await readState(page);
  expect(after.transactions).toBe(before.transactions);
  expect(after.categories).toBe(before.categories);
  await expect(page.locator('#hesabyarConfirmDialog')).toBeHidden();
  expect(errors).toEqual([]);
});

test('failed storage write rolls back the entire encrypted restore to the exact prior state', async ({ page }) => {
  const errors = await start(page);
  const before = await page.evaluate(() => {
    localStorage.setItem('hesabyar_transactions_v1', JSON.stringify([{ id: 7201, type: 'income', amount: 250000, date: '2026-12-10', category: 'درآمد متفرقه', account: 'نقدی', note: 'تراکنش قبل از بازیابی' }]));
    localStorage.setItem('hesabyar_categories_v1', JSON.stringify(['دسته قبل از بازیابی']));
    localStorage.setItem('hesabyar_accounts_v1', JSON.stringify(['نقدی', 'حساب بانکی']));
    return {
      transactions: localStorage.getItem('hesabyar_transactions_v1'),
      categories: localStorage.getItem('hesabyar_categories_v1'),
      accounts: localStorage.getItem('hesabyar_accounts_v1')
    };
  });
  const envelope = await makeEnvelope(page, backupPass, {
    hesabyar_transactions_v1: JSON.stringify([{ id: 9901, type: 'expense', amount: 1, date: '2026-12-11', category: 'هزینه آزمایشی', account: 'حساب جایگزین', note: 'نباید باقی بماند' }]),
    hesabyar_categories_v1: JSON.stringify(['دسته جایگزین']),
    hesabyar_accounts_v1: JSON.stringify(['حساب جایگزین'])
  });

  // Fail exactly once during the replacement phase. The rollback writes must then work.
  await page.evaluate(() => {
    const original = Storage.prototype.setItem;
    let failed = false;
    Storage.prototype.setItem = function(key, value) {
      if (!failed && key === 'hesabyar_categories_v1' && String(value).includes('دسته جایگزین')) {
        failed = true;
        throw new Error('E2E injected storage write failure');
      }
      return original.call(this, key, value);
    };
  });

  await openRestore(page, envelope);
  await enterRestorePassword(page, backupPass);
  const confirmDialog = page.locator('#hesabyarConfirmDialog');
  await expect(confirmDialog).toBeVisible({ timeout: 15000 });
  await confirmDialog.locator('.app-confirm-accept').click();
  await expect.poll(() => page.locator('#appToastRegion .app-toast-message').last().textContent()).toContain('اطلاعات قبلی با موفقیت بازگردانده شد');

  const after = await readState(page);
  expect(after).toEqual(before);
  await expect(page.locator('#hesabyarConfirmDialog')).toBeHidden();
  expect(errors).toEqual([]);
});
