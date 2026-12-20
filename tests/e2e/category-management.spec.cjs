const { test, expect } = require('@playwright/test');

test('unused categories can be deleted and category order survives reload', async ({ page }) => {
  const pageErrors = [];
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
  page.on('pageerror', error => pageErrors.push(error.message));

  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await expect(page.locator('#quickAdd')).toBeVisible({ timeout: 45000 });
  await expect.poll(() => page.evaluate(() => !!window.HesabyarVault?.enabled), { timeout: 45000 }).toBe(true);

  await page.locator('#menuToggle').click();
  const categoriesNav = page.locator('#appDrawer [data-target="categoriesSection"]');
  await categoriesNav.evaluate(el => {
    const drawer = el.closest('.drawer');
    if (!drawer) throw new Error('Application drawer is missing');
    const item = el.getBoundingClientRect();
    const panel = drawer.getBoundingClientRect();
    drawer.scrollTop += item.top - panel.top - Math.max(0, (drawer.clientHeight - el.offsetHeight) / 2);
  });
  await expect(categoriesNav).toBeInViewport();
  await categoriesNav.click();

  const addCategory = async name => {
    await page.locator('#addCategory').click();
    await page.locator('#hesabyarInputDialog .app-input-control').fill(name);
    await page.locator('#hesabyarInputDialog .app-input-accept').click();
    await expect(page.locator('#categoryList')).toContainText(name);
  };
  await addCategory('E2E دسته قابل حذف');
  await addCategory('E2E دسته جابه‌جایی');

  const categoryRows = () => page.locator('#categoryList [data-category-row]');
  const names = async () => categoryRows().evaluateAll(rows =>
    rows.map(row => decodeURIComponent(row.getAttribute('data-category-row')))
  );

  const beforeMove = await names();
  const movingName = 'E2E دسته جابه‌جایی';
  const movingRow = page.locator('#categoryList [data-category-row]').filter({ has: page.locator('.category-drag-handle') }).filter({ hasText: movingName });
  await movingRow.locator('.category-drag-handle').focus();
  await page.keyboard.press('ArrowUp');
  const afterMove = await names();
  expect(afterMove.indexOf(movingName)).toBe(beforeMove.indexOf(movingName) - 1);

  // The keyboard reorder must be persisted, not just reflected in the current DOM.
  await page.evaluate(() => window.HesabyarVault.flush());
  await page.reload({ waitUntil: 'domcontentloaded' });
  await expect(page.locator('#quickAdd')).toBeVisible({ timeout: 45000 });
  await expect.poll(() => page.evaluate(() => !!window.HesabyarVault?.enabled), { timeout: 45000 }).toBe(true);
  await page.locator('#menuToggle').click();
  const categoriesNavAfterReload = page.locator('#appDrawer [data-target="categoriesSection"]');
  await categoriesNavAfterReload.evaluate(el => {
    const drawer = el.closest('.drawer');
    if (!drawer) throw new Error('Application drawer is missing');
    const item = el.getBoundingClientRect();
    const panel = drawer.getBoundingClientRect();
    drawer.scrollTop += item.top - panel.top - Math.max(0, (drawer.clientHeight - el.offsetHeight) / 2);
  });
  await expect(categoriesNavAfterReload).toBeInViewport();
  await categoriesNavAfterReload.click();
  await expect.poll(names).toEqual(afterMove);

  // An unused category should be deletable after explicit confirmation.
  const deletableRow = page.locator('#categoryList [data-category-row]').filter({ hasText: 'E2E دسته قابل حذف' });
  await deletableRow.locator('[data-delete-category]').click();
  await expect(page.locator('#hesabyarConfirmDialog')).toBeVisible();
  await page.locator('#hesabyarConfirmDialog .app-confirm-accept').click();
  await expect(page.locator('#categoryList')).not.toContainText('E2E دسته قابل حذف');
  expect(pageErrors, 'category deletion and ordering must not cause runtime errors').toEqual([]);
});
