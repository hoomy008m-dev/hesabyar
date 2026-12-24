const { test, expect } = require('@playwright/test');

test('core money workflows work in a real Chromium browser', async ({ page }) => {
  const pageErrors = [];
  const promptAnswers = [
    'Hesabyar-E2E-Vault-2026!',
    'Hesabyar-E2E-Vault-2026!',
    'Hesabyar-E2E-Backup-2026!',
    'Hesabyar-E2E-Backup-2026!'
  ];
  page.on('pageerror', error => pageErrors.push(error.message));
  await page.addInitScript((answers) => {
    const queue = [...answers];
    window.prompt = () => queue.shift() || 'Hesabyar-E2E-Backup-2026!';
    window.confirm = () => true;
    window.alert = () => {};
  }, promptAnswers);

  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await expect(page.locator('#quickAdd')).toBeVisible({ timeout: 45000 });
  await expect.poll(() => page.evaluate(() => !!window.HesabyarVault?.enabled), { timeout: 45000 }).toBe(true);
  await expect(page.locator('#netWorthTrend')).not.toBeEmpty();
  await expect(page.locator('#appDrawer')).toHaveAttribute('aria-hidden', 'true');

  // Create an income transaction and verify it appears in the transaction ledger.
  await page.locator('#quickAdd').click();
  await expect(page.locator('#txForm')).toBeVisible();
  await page.locator('#type').selectOption('income');
  await page.locator('#amount').fill('1000000');
  await page.locator('#note').fill('E2E درآمد آزمایشی');
  await page.locator('#txForm button[type="submit"]').click();
  await expect(page.locator('#registrationTxList')).toContainText('E2E درآمد آزمایشی');

  // Edit the transaction, then confirm deletion.
  await page.locator('#registrationTxList [data-edit-tx]').first().click();
  await expect(page.locator('#txForm button[type="submit"]')).toContainText('ذخیره تغییرات');
  await page.locator('#note').fill('E2E درآمد ویرایش‌شده');
  await page.locator('#txForm button[type="submit"]').click();
  await expect(page.locator('#list')).toContainText('E2E درآمد ویرایش‌شده');
  await page.locator('#list [data-remove-tx]').first().click();
  await expect(page.locator('#hesabyarConfirmDialog')).toBeVisible();
  await page.locator('#hesabyarConfirmDialog .app-confirm-accept').click();
  await expect(page.locator('#list')).not.toContainText('E2E درآمد ویرایش‌شده');

  // Replenish the cash account so the transfer scenario has a real available balance.
  await page.locator('#menuToggle').click();
  await page.locator('#appDrawer [data-target="addTransaction"]').click();
  await page.locator('#type').selectOption('income');
  await page.locator('#amount').fill('1000000');
  await page.locator('#note').fill('E2E موجودی انتقال');
  await page.locator('#txForm button[type="submit"]').click();
  await expect(page.locator('#registrationTxList')).toContainText('E2E موجودی انتقال');

  // Split transaction: sum of parts must be preserved and rendered.
  await page.locator('#splitToggle').check();
  const splitAmounts = page.locator('#splitRows .split-amount');
  await splitAmounts.nth(0).fill('120000');
  await splitAmounts.nth(1).fill('80000');
  await expect(page.locator('#amount')).toHaveValue('200000');
  await page.locator('#note').fill('E2E تراکنش چندبخشی');
  await page.locator('#txForm button[type="submit"]').click();
  await expect(page.locator('#registrationTxList')).toContainText('E2E تراکنش چندبخشی');
  await expect(page.locator('#registrationTxList .tx')).toHaveCount(3);

  // Navigate through the real drawer and reject an invalid same-account transfer.
  await page.locator('#menuToggle').click();
  await page.locator('#appDrawer [data-target="transfersSection"]').click();
  await expect(page.locator('#transferForm')).toBeVisible();
  await page.locator('#transferFrom').selectOption('نقدی');
  await page.locator('#transferTo').selectOption('نقدی');
  await page.locator('#transferAmount').fill('50000');
  await page.locator('#transferForm button[type="submit"]').click();
  await expect(page.locator('#appToastRegion')).toContainText('متفاوت');

  // A valid transfer is recorded and shown in the transfer list.
  await page.locator('#transferTo').selectOption('حساب بانکی');
  await page.locator('#transferAmount').fill('50000');
  await page.locator('#transferForm button[type="submit"]').click();
  await expect(page.locator('#transferList')).toContainText('نقدی');
  await expect(page.locator('#transferList')).toContainText('حساب بانکی');

  // Register a receivable and verify the debt list updates.
  await page.locator('#menuToggle').click();
  await page.locator('#appDrawer [data-target="debtsSection"]').click();
  await page.locator('#debtType').selectOption('receivable');
  await page.locator('#debtPerson').fill('E2E طرف حساب');
  await page.locator('#debtAmount').fill('300000');
  await page.locator('#debtForm button[type="submit"]').click();
  await expect(page.locator('#debtList')).toContainText('E2E طرف حساب');

  // Add a loan and verify the schedule is generated.
  await page.locator('#menuToggle').click();
  await page.locator('#appDrawer [data-target="loansSection"]').click();
  await page.locator('#loanTitle').fill('E2E وام آزمایشی');
  await page.locator('#loanPrincipal').fill('1200000');
  await page.locator('#loanRate').fill('0');
  await page.locator('#loanMonths').fill('12');
  await page.locator('#loanStart').fill(await page.locator('#date').inputValue());
  await page.locator('#loanAccount').selectOption('نقدی');
  await page.locator('#loanForm button[type="submit"]').click();
  await expect(page.locator('#loanList')).toContainText('E2E وام آزمایشی');

  // Explicitly flush encrypted storage before the browser context is closed.
  await page.evaluate(() => window.HesabyarVault.flush());
  await page.reload({ waitUntil: 'domcontentloaded' });
  await expect(page.locator('#quickAdd')).toBeVisible({ timeout: 45000 });
  await expect.poll(() => page.evaluate(() => !!window.HesabyarVault?.enabled), { timeout: 45000 }).toBe(true);
  await expect(page.locator('#loanList')).not.toBeEmpty({ timeout: 45000 });
  expect(pageErrors, 'runtime errors after encrypted reload').toEqual([]);
  await expect(page.locator('#menuToggle')).toBeVisible();
  await page.locator('#menuToggle').click();
  await page.locator('#appDrawer [data-target="transactionsSection"]').evaluate(element => element.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, view: window })));
  await expect(page.locator('#list')).toContainText('E2E تراکنش چندبخشی');
  await page.locator('#menuToggle').click();
  await page.locator('#appDrawer [data-target="loansSection"]').click();
  await expect(page.locator('#loanList')).toContainText('E2E وام آزمایشی');
  expect(pageErrors, 'browser runtime errors').toEqual([]);
});

test('partial loan payment and debt over-settlement are guarded', async ({ page }) => {
  const pageErrors = [];
  page.on('pageerror', error => pageErrors.push(error.message));
  await page.addInitScript(() => {
    // First launch provisions a vault password and a DIFFERENT backup password.
    const startupPrompts = [
      'Hesabyar-E2E-Vault-2026!',
      'Hesabyar-E2E-Vault-2026!',
      'Hesabyar-E2E-Backup-2026!',
      'Hesabyar-E2E-Backup-2026!'
    ];
    window.prompt = () => startupPrompts.shift() || 'Hesabyar-E2E-Vault-2026!';
    window.confirm = () => true;
    window.alert = message => { window.__lastAlert = String(message); };
  });
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await expect(page.locator('#quickAdd')).toBeVisible({ timeout: 45000 });
  await expect.poll(() => page.evaluate(() => !!window.HesabyarVault?.enabled), { timeout: 45000 }).toBe(true);

  // A debt settlement larger than the outstanding amount must be rejected.
  await page.locator('#menuToggle').click();
  await expect(page.locator('#appDrawer')).toHaveAttribute('aria-hidden', 'false');
  await page.locator('#appDrawer [data-target="debtsSection"]').click();
  await page.locator('#debtType').selectOption('receivable');
  await page.locator('#debtPerson').fill('E2E کنترل سقف تسویه');
  await page.locator('#debtAmount').fill('50000');
  await page.locator('#debtForm button[type="submit"]').click();
  await page.locator('#debtList [data-debt-pay]').click();
  await page.locator('#hesabyarInputDialog .app-input-control').fill('60000');
  await page.locator('#hesabyarInputDialog .app-input-accept').click();
  await expect(page.locator('#appToastRegion')).toContainText('حداکثر');
  await expect(page.locator('#debtList')).toContainText('تسویه‌شده: ۰');
  await expect(page.locator('#debtList')).toContainText('مانده: ۵۰٬۰۰۰');

  // A partial loan installment must remain partially unpaid, not be marked paid.
  await page.locator('#menuToggle').click();
  await expect(page.locator('#appDrawer')).toHaveAttribute('aria-hidden', 'false');
  await page.locator('#appDrawer [data-target="loansSection"]').click();
  await page.locator('#loanTitle').fill('E2E قسط جزئی');
  await page.locator('#loanPrincipal').fill('1200000');
  await page.locator('#loanRate').fill('0');
  await page.locator('#loanMonths').fill('12');
  await page.locator('#loanStart').fill(await page.locator('#date').inputValue());
  await page.locator('#loanAccount').selectOption('نقدی');
  await page.locator('#loanForm button[type="submit"]').click();
  await expect(page.locator('#loanList')).toContainText('E2E قسط جزئی');
  await page.locator('#loanList [data-loan-pay]').click();
  await page.locator('#hesabyarInputDialog .app-input-control').fill('1000');
  await page.locator('#hesabyarInputDialog .app-input-accept').click();
  await page.locator('#loanList [data-loan-schedule]').click();
  const schedule = page.locator('#loanSchedule-').first();
  await expect(page.locator('#loanList')).toContainText('پرداخت جزئی');
  expect(pageErrors, 'no runtime errors in payment guard scenarios').toEqual([]);
});


test('encrypted backup rejects malformed cryptographic parameters before asking for a password', async ({ page }) => {
  const pageErrors = [];
  page.on('pageerror', error => pageErrors.push(error.message));
  await page.addInitScript(() => {
    // Count prompts, but satisfy the first-run vault + separate backup setup.
    const startupPrompts = [
      'Hesabyar-E2E-Vault-2026!',
      'Hesabyar-E2E-Vault-2026!',
      'Hesabyar-E2E-Backup-2026!',
      'Hesabyar-E2E-Backup-2026!'
    ];
    window.__promptCalls = 0;
    window.prompt = () => {
      window.__promptCalls++;
      return startupPrompts.shift() || 'Hesabyar-E2E-Backup-2026!';
    };
    window.confirm = () => true;
    window.alert = message => { window.__lastAlert = String(message); };
  });
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await expect(page.locator('#quickAdd')).toBeVisible({ timeout: 45000 });
  await expect.poll(() => page.evaluate(() => !!window.HesabyarVault?.enabled), { timeout: 45000 }).toBe(true);
  await expect.poll(() => page.evaluate(() => typeof window.appConfirm === 'function'), { timeout: 45000 }).toBe(true);

  const malformed = {
    format: 'hesabyar-encrypted-backup', version: 2,
    algorithm: 'AES-256-GCM', kdf: 'PBKDF2-SHA-256',
    iterations: 310000, salt: 'AQ==', iv: 'AQ==', ciphertext: 'AQ=='
  };
  await page.locator('#encryptedRestoreFile').setInputFiles({
    name: 'malformed.hesabyar',
    mimeType: 'application/vnd.hesabyar.encrypted+json',
    buffer: Buffer.from(JSON.stringify(malformed))
  });
  await expect(page.locator('#appToastRegion')).toContainText('طول داده');
  // Malformed input must be rejected without requesting an additional password.
  expect(await page.evaluate(() => window.__promptCalls)).toBe(4);
  expect(pageErrors, 'malformed backup must not cause runtime errors').toEqual([]);
});


test('savings goals refresh the financial intelligence dashboard', async ({ page }) => {
  await page.addInitScript(() => {
    const startupPrompts = [
      'Hesabyar-E2E-Vault-2026!',
      'Hesabyar-E2E-Vault-2026!',
      'Hesabyar-E2E-Backup-2026!',
      'Hesabyar-E2E-Backup-2026!'
    ];
    window.prompt = () => startupPrompts.shift() || 'Hesabyar-E2E-Backup-2026!';
    window.confirm = () => true;
    window.alert = () => {};
  });
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await expect(page.locator('#quickAdd')).toBeVisible({ timeout: 45000 });
  await expect.poll(() => page.evaluate(() => !!window.HesabyarVault?.enabled), { timeout: 45000 }).toBe(true);
  await page.locator('#menuToggle').click();
  await expect(page.locator('#appDrawer')).toHaveAttribute('aria-hidden', 'false');
  await page.locator('#appDrawer [data-target="goalsSection"]').click();
  await page.locator('#goalTitle').fill('E2E هدف سفر');
  await page.locator('#goalTarget').fill('10000000');
  await page.locator('#goalSaved').fill('250000');
  const goalFormState = await page.locator('#goalForm').evaluate(form => ({
    valid: form.checkValidity(),
    fields: [...form.querySelectorAll('input')].map(input => ({id: input.id, value: input.value, valid: input.checkValidity(), message: input.validationMessage}))
  }));
  expect(goalFormState, JSON.stringify(goalFormState)).toMatchObject({valid: true});
  await page.locator('#goalForm button[type="submit"]').click();
  const goalSubmitDebug = await page.evaluate(() => ({
    goals: window.HesabyarGoals?.(),
    stored: localStorage.getItem('hesabyar_goals_v1'),
    toast: document.querySelector('#appToastRegion')?.innerText,
    form: {title: document.querySelector('#goalTitle')?.value, target: document.querySelector('#goalTarget')?.value, saved: document.querySelector('#goalSaved')?.value}
  }));
  expect(goalSubmitDebug.goals, JSON.stringify(goalSubmitDebug)).toHaveLength(1);
  await expect(page.locator('#goalList')).toContainText('E2E هدف سفر');
  await expect(page.locator('#fiGoals')).toContainText('E2E هدف سفر');
  await expect(page.locator('#fiGoals')).toContainText('۲۵٪');
  expect(await page.evaluate(() => window.HesabyarIntelligence.snapshot().goalSummary.remaining)).toBe(7500000);
});


test('mobile layout: dashboard and drawer fit an iPhone-width viewport without horizontal scrolling', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'chromium-mobile', 'mobile viewport audit');
  const pageErrors = [];
  page.on('pageerror', error => pageErrors.push(error.message));
  await page.setViewportSize({ width: 375, height: 812 });
  await page.addInitScript(() => {
    const startupPrompts = [
      'Hesabyar-E2E-Vault-2026!',
      'Hesabyar-E2E-Vault-2026!',
      'Hesabyar-E2E-Backup-2026!',
      'Hesabyar-E2E-Backup-2026!'
    ];
    window.prompt = () => startupPrompts.shift() || 'Hesabyar-E2E-Backup-2026!';
    window.confirm = () => true;
    window.alert = () => {};
  });
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await expect(page.locator('#quickAdd')).toBeVisible({ timeout: 45000 });
  await expect.poll(() => page.evaluate(() => !!window.HesabyarVault?.enabled), { timeout: 45000 }).toBe(true);
  const dashboardWidth = await page.evaluate(() => ({
    viewport: document.documentElement.clientWidth,
    document: document.documentElement.scrollWidth,
    body: document.body.scrollWidth
  }));
  expect(dashboardWidth.document, JSON.stringify(dashboardWidth)).toBeLessThanOrEqual(dashboardWidth.viewport);
  expect(dashboardWidth.body, JSON.stringify(dashboardWidth)).toBeLessThanOrEqual(dashboardWidth.viewport);
  await page.locator('#menuToggle').click();
  await expect(page.locator('#appDrawer')).toHaveAttribute('aria-hidden', 'false');
  const drawerWidth = await page.evaluate(() => ({
    viewport: document.documentElement.clientWidth,
    document: document.documentElement.scrollWidth,
    body: document.body.scrollWidth
  }));
  expect(drawerWidth.document, JSON.stringify(drawerWidth)).toBeLessThanOrEqual(drawerWidth.viewport);
  expect(drawerWidth.body, JSON.stringify(drawerWidth)).toBeLessThanOrEqual(drawerWidth.viewport);
  await page.locator('#appDrawer [data-target="transactionsSection"]').evaluate(element => element.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, view: window })));
  await expect(page.locator('#list')).toBeVisible();
  expect(pageErrors, 'mobile layout must not trigger runtime errors').toEqual([]);
});


test('encrypted backup rejects authenticated payloads with invalid stored JSON without replacing current data', async ({ page }) => {
  const pageErrors = [];
  const backupPass = 'Hesabyar-E2E-Backup-2026!';
  await page.addInitScript((pass) => {
    const startupPrompts = [
      'Hesabyar-E2E-Vault-2026!',
      'Hesabyar-E2E-Vault-2026!',
      pass,
      pass,
      pass
    ];
    window.prompt = () => startupPrompts.shift() || pass;
    window.confirm = () => true;
    window.alert = message => { window.__lastAlert = String(message); };
  }, backupPass);
  page.on('pageerror', error => pageErrors.push(error.message));
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await expect(page.locator('#quickAdd')).toBeVisible({ timeout: 45000 });
  await expect.poll(() => page.evaluate(() => !!window.HesabyarVault?.enabled), { timeout: 45000 }).toBe(true);
  const before = await page.evaluate(() => localStorage.getItem('hesabyar_transactions_v1'));
  const envelope = await page.evaluate(async (pass) => {
    const enc = new TextEncoder();
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const material = await crypto.subtle.importKey('raw', enc.encode(pass), 'PBKDF2', false, ['deriveKey']);
    const key = await crypto.subtle.deriveKey(
      { name: 'PBKDF2', salt, iterations: 310000, hash: 'SHA-256' },
      material, { name: 'AES-GCM', length: 256 }, false, ['encrypt']
    );
    const payload = {
      app: 'hesabyar', version: 14, createdAt: new Date().toISOString(),
      storage: { hesabyar_transactions_v1: '{invalid-json', hesabyar_categories_v1: '[]' }
    };
    const ciphertext = await crypto.subtle.encrypt(
      { name: 'AES-GCM', iv, additionalData: enc.encode('hesabyar-backup-v2') },
      key, enc.encode(JSON.stringify(payload))
    );
    const b64 = bytes => btoa(String.fromCharCode(...bytes));
    return {
      format: 'hesabyar-encrypted-backup', version: 2,
      algorithm: 'AES-256-GCM', kdf: 'PBKDF2-SHA-256', iterations: 310000,
      salt: b64(salt), iv: b64(iv), ciphertext: b64(new Uint8Array(ciphertext))
    };
  }, backupPass);
  await page.locator('#encryptedRestoreFile').setInputFiles({
    name: 'authenticated-invalid-data.hesabyar',
    mimeType: 'application/vnd.hesabyar.encrypted+json',
    buffer: Buffer.from(JSON.stringify(envelope))
  });
  await expect(page.locator('#hesabyarInputDialog')).toBeVisible();
  await page.locator('#hesabyarInputDialog .app-input-control').fill(backupPass);
  await page.locator('#hesabyarInputDialog .app-input-accept').click();
  await expect(page.locator('#appToastRegion')).toContainText('خراب است');
  expect(await page.evaluate(() => localStorage.getItem('hesabyar_transactions_v1'))).toBe(before);
  expect(pageErrors, 'invalid encrypted payload must not replace data or throw').toEqual([]);
});


test('category management rejects numeric-only names and safely migrates transaction references on rename', async ({ page }) => {
  const pageErrors = [];
  page.on('pageerror', error => pageErrors.push(error.message));
  await page.addInitScript(() => {
    const startupPrompts = [
      'Hesabyar-E2E-Vault-2026!',
      'Hesabyar-E2E-Vault-2026!',
      'Hesabyar-E2E-Backup-2026!',
      'Hesabyar-E2E-Backup-2026!'
    ];
    window.prompt = () => startupPrompts.shift() || 'Hesabyar-E2E-Backup-2026!';
    window.confirm = () => true;
    window.alert = message => { window.__lastAlert = String(message); };
  });
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await expect(page.locator('#quickAdd')).toBeVisible({ timeout: 45000 });
  await expect.poll(() => page.evaluate(() => !!window.HesabyarVault?.enabled), { timeout: 45000 }).toBe(true);

  await page.locator('#menuToggle').click();
  const categoryNav = page.locator('#appDrawer [data-target="categoriesSection"]');
  await page.locator('#appDrawer').evaluate(drawer => { drawer.scrollTop = drawer.scrollHeight; });
  await categoryNav.evaluate(element => element.scrollIntoView({ block: 'center', inline: 'nearest' }));
  await expect(categoryNav).toBeInViewport();
  await categoryNav.click();
  const initialCount = await page.locator('#categoryList [data-category-row]').count();

  await page.locator('#addCategory').click();
  await page.locator('#hesabyarInputDialog .app-input-control').fill('12345');
  await page.locator('#hesabyarInputDialog .app-input-accept').click();
  await expect(page.locator('#appToastRegion')).toContainText('حداقل یک حرف');
  await expect(page.locator('#categoryList [data-category-row]')).toHaveCount(initialCount);

  await page.locator('#addCategory').click();
  await page.locator('#hesabyarInputDialog .app-input-control').fill('دسته آزمایشی');
  await page.locator('#hesabyarInputDialog .app-input-accept').click();
  await expect(page.locator('#categoryList')).toContainText('دسته آزمایشی');

  await page.locator('#menuToggle').click();
  await page.locator('#appDrawer [data-target="addTransaction"]').click();
  await page.locator('#type').selectOption('expense');
  await page.locator('#amount').fill('25000');
  await page.locator('#category').selectOption({ label: 'دسته آزمایشی' });
  await page.locator('#note').fill('E2E وابستگی دسته');
  await page.locator('#txForm button[type="submit"]').click();
  await expect(page.locator('#registrationTxList')).toContainText('E2E وابستگی دسته');

  await page.locator('#menuToggle').click();
  await categoryNav.evaluate(element => element.scrollIntoView({ block: 'center', inline: 'nearest' }));
  await categoryNav.click();
  await page.locator('#categoryList [data-edit-category]').filter({ hasText: 'ویرایش' }).last().click();
  await page.locator('#hesabyarInputDialog .app-input-control').fill('دسته آزمایشی جدید');
  await page.locator('#hesabyarInputDialog .app-input-accept').click();
  await expect(page.locator('#categoryList')).toContainText('دسته آزمایشی جدید');
  await expect.poll(() => page.evaluate(() => {
    const rows = JSON.parse(localStorage.getItem('hesabyar_transactions_v1') || '[]');
    return rows.find(x => x.note === 'E2E وابستگی دسته')?.category;
  })).toBe('دسته آزمایشی جدید');

  await page.locator('#categoryList [data-delete-category]').last().click();
  await expect(page.locator('#appToastRegion')).toContainText('استفاده شده');
  await expect(page.locator('#categoryList')).toContainText('دسته آزمایشی جدید');
  expect(pageErrors, 'category management must not trigger runtime errors').toEqual([]);
});
