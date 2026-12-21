const { test, expect } = require('@playwright/test');

test('legacy v1 encrypted backup migrates into the current app data model', async ({ page }) => {
  const pageErrors = [];
  const vaultPass = 'Hesabyar-E2E-Vault-2026!';
  const backupPass = 'Hesabyar-Legacy-Backup-2026!';
  page.on('pageerror', error => pageErrors.push(error.message));
  let vaultStartupReady = false;
  const startupPrompts = [vaultPass, vaultPass, backupPass, backupPass];
  let startupPromptIndex = 0;
  // First-run vault creation uses native prompts before app-core replaces prompt().
  // The startup sequence asks for the vault password twice, then the independent
  // backup password twice, followed by a native confirmation after backup download.
  page.on('dialog', async dialog => {
    if (dialog.type() === 'prompt') {
      // crypto-backup.js uses the native prompt for the encrypted-file password,
      // even after app-core has initialized its separate in-app dialogs.
      await dialog.accept(vaultStartupReady ? backupPass : (startupPrompts[startupPromptIndex++] || backupPass));
      return;
    }
    if (vaultStartupReady) {
      await dialog.dismiss();
      return;
    }
    if (dialog.type() === 'confirm') {
      await dialog.accept();
      return;
    }
    await dialog.dismiss();
  });
  await page.addInitScript(() => {
    // app-core replaces native prompt() with an accessible in-app dialog.
    // The test must interact with that dialog instead of overriding window.prompt.
    window.alert = () => {};
  });

  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await expect(page.locator('#quickAdd')).toBeVisible({ timeout: 45000 });
  await expect.poll(() => page.evaluate(() => !!window.HesabyarVault?.enabled), { timeout: 45000 }).toBe(true);
  vaultStartupReady = true;

  const legacyEnvelope = await page.evaluate(async (password) => {
    const accounts = JSON.parse(localStorage.getItem('hesabyar_accounts_v1') || '["نقدی"]');
    const category = 'نسخه قدیمی E2E';
    const transaction = {
      id: 987654321,
      type: 'income',
      amount: 43210,
      category,
      account: accounts[0] || 'نقدی',
      date: '2026-12-14',
      note: 'بازیابی نسخه قدیمی'
    };
    const legacyPayload = {
      app: 'hesabyar',
      version: 14,
      createdAt: '2025-01-01T00:00:00.000Z',
      hesabyar_transactions_v1: [transaction],
      hesabyar_categories_v1: [category, 'سایر'],
      hesabyar_accounts_v1: accounts
    };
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
    // Version 1 intentionally has no additional authenticated data.
    const ciphertext = new Uint8Array(await crypto.subtle.encrypt(
      { name: 'AES-GCM', iv, tagLength: 128 },
      key,
      encoder.encode(JSON.stringify(legacyPayload))
    ));
    const toBase64 = bytes => btoa(String.fromCharCode(...bytes));
    return {
      format: 'hesabyar-encrypted-backup',
      version: 1,
      algorithm: 'AES-256-GCM',
      kdf: 'PBKDF2-SHA-256',
      iterations: 200000,
      salt: toBase64(salt),
      iv: toBase64(iv),
      ciphertext: toBase64(ciphertext)
    };
  }, backupPass);

  await page.locator('#menuToggle').click();
  await page.locator('#appDrawer [data-target="backupSection"]').click();
  await page.locator('#encryptedRestoreBtn').click();
  await page.locator('#encryptedRestoreFile').setInputFiles({
    name: 'legacy-v1.hesabyar',
    mimeType: 'application/vnd.hesabyar.encrypted+json',
    buffer: Buffer.from(JSON.stringify(legacyEnvelope), 'utf8')
  });

  const passwordDialog = page.locator('#hesabyarInputDialog');
  await expect(passwordDialog).toBeVisible({ timeout: 15000 });
  await expect(passwordDialog.locator('.app-input-label')).toContainText('هنگام ساخت این فایل');
  await passwordDialog.locator('.app-input-control').fill(backupPass);
  await passwordDialog.locator('.app-input-accept').click();

  await expect(page.locator('#hesabyarConfirmDialog')).toBeVisible({ timeout: 15000 });
  await page.locator('#hesabyarConfirmDialog .app-confirm-accept').click();

  await expect.poll(() => page.evaluate(() => {
    try {
      return {
        transactions: JSON.parse(localStorage.getItem('hesabyar_transactions_v1') || '[]'),
        categories: JSON.parse(localStorage.getItem('hesabyar_categories_v1') || '[]'),
        accounts: JSON.parse(localStorage.getItem('hesabyar_accounts_v1') || '[]')
      };
    } catch { return null; }
  })).toMatchObject({
    transactions: [expect.objectContaining({
      amount: 43210,
      category: 'نسخه قدیمی E2E',
      note: 'بازیابی نسخه قدیمی'
    })],
    categories: ['نسخه قدیمی E2E', 'سایر']
  });

  await page.evaluate(() => window.HesabyarVault?.flush?.());
  await page.reload({ waitUntil: 'domcontentloaded' });
  await expect(page.locator('#quickAdd')).toBeVisible({ timeout: 45000 });
  await expect.poll(() => page.evaluate(() => !!window.HesabyarVault?.enabled), { timeout: 45000 }).toBe(true);
  await expect.poll(() => page.evaluate(() => {
    try { return JSON.parse(localStorage.getItem('hesabyar_transactions_v1') || '[]').map(x => x.note); }
    catch { return null; }
  })).toEqual(['بازیابی نسخه قدیمی']);
  expect(pageErrors, 'legacy encrypted restore must not cause runtime errors').toEqual([]);
});
