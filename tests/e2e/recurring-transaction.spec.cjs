const { test, expect } = require('@playwright/test');

test('recurring item is generated once and can be paused and removed without deleting its transaction', async ({ page }) => {
  const errors = [];
  await page.addInitScript(() => {
    const prompts = ['E2E' + '-Vault-2026!', 'E2E' + '-Vault-2026!', 'E2E' + '-Backup-2026!', 'E2E' + '-Backup-2026!'];
    window.prompt = () => prompts.shift() || 'E2E' + '-Backup-2026!';
    window.confirm = () => true;
    window.alert = () => {};
  });
  page.on('pageerror', e => errors.push(e.message));
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await expect(page.locator('#quickAdd')).toBeVisible({ timeout: 45000 });
  await expect.poll(() => page.evaluate(() => !!window.HesabyarVault?.enabled), { timeout: 45000 }).toBe(true);

  await expect(page.locator('#recCategory option')).not.toHaveCount(0, { timeout: 15000 });
  await expect(page.locator('#recAccount option')).not.toHaveCount(0, { timeout: 15000 });
  const due = await page.locator('#date').inputValue();
  expect(due).not.toBe('');
  await page.locator('#menuToggle').click();
  await page.locator('#appDrawer [data-target="recurringSection"]').click();
  await page.locator('#recTitle').fill('E2E recurring rent');
  await page.locator('#recAmount').fill('450000');
  await page.locator('#recCategory').selectOption({ index: 0 });
  await page.locator('#recAccount').selectOption({ index: 0 });
  await page.locator('#recStart').fill(due);
  await page.locator('#recurringForm button[type="submit"]').click();

  await expect(page.locator('#recurringList')).toContainText('E2E recurring rent');
  const count = () => page.evaluate(() => JSON.parse(localStorage.getItem('hesabyar_transactions_v1') || '[]').filter(x => x.note === 'E2E recurring rent').length);
  await expect.poll(count).toBe(1);
  const id = await page.evaluate(() => JSON.parse(localStorage.getItem('hesabyar_recurring_v1') || '[]').find(x => x.title === 'E2E recurring rent')?.id);
  await page.evaluate(() => window.HesabyarVault.flush());
  await page.reload({ waitUntil: 'domcontentloaded' });
  await expect(page.locator('#quickAdd')).toBeVisible({ timeout: 45000 });
  await expect.poll(() => page.evaluate(() => !!window.HesabyarVault?.enabled), { timeout: 45000 }).toBe(true);
  await expect.poll(count).toBe(1);

  await page.locator('#menuToggle').click();
  await page.locator('#appDrawer [data-target="recurringSection"]').click();
  await page.locator('#recurringList [data-rec-toggle]').click();
  await expect.poll(() => page.evaluate(id => JSON.parse(localStorage.getItem('hesabyar_recurring_v1') || '[]').find(x => x.id === id)?.active, id)).toBe(false);
  await page.locator('#recurringList [data-rec-delete]').click();
  await page.locator('#hesabyarConfirmDialog .app-confirm-accept').click();
  await expect.poll(count).toBe(1);
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('hesabyar_recurring_v1') || '[]').length)).toBe(0);
  expect(errors).toEqual([]);
});
