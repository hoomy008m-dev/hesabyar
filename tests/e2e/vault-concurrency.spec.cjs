const { test, expect } = require('@playwright/test');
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
