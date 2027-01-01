const { test, expect } = require('@playwright/test');
// This spec proves workspace-key isolation in one app tab; it does not claim account logout or cloud-sync coverage.
const { startFinancialApp } = require('./financial-workflow-helpers.cjs');

const accountId = '11111111-1111-4111-8111-111111111111';
const workspaceA = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const workspaceB = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const probeKey = 'hesabyar_workspace_isolation_probe_v1';

async function restartWithWorkspace(page, workspaceId) {
  await page.evaluate(({ accountId, workspaceId }) => {
    sessionStorage.setItem('hesabyar_account_user_v1', accountId);
    sessionStorage.setItem('hesabyar_active_workspace_v1', workspaceId);
  }, { accountId, workspaceId });
  await page.reload({ waitUntil: 'domcontentloaded' });
  await expect(page.locator('#quickAdd')).toBeVisible({ timeout: 45000 });
  await expect.poll(() => page.evaluate(() => !!window.HesabyarVault?.enabled), { timeout: 45000 }).toBe(true);
  await expect.poll(() => page.evaluate(() => window.__hesabyarAppReady === true), { timeout: 45000 }).toBe(true);
}

async function writeProbe(page, value) {
  await page.evaluate(async ({ probeKey, value }) => {
    localStorage.setItem(probeKey, JSON.stringify(value));
    await window.HesabyarVault.flush();
  }, { probeKey, value });
}

async function readProbe(page) {
  return page.evaluate(() => {
    const value = localStorage.getItem('hesabyar_workspace_isolation_probe_v1');
    return value === null ? null : JSON.parse(value);
  });
}

test('switching workspace UUIDs in one browser tab isolates encrypted local vault data', async ({ page }) => {
  const pageErrors = await startFinancialApp(page);

  await restartWithWorkspace(page, workspaceA);
  await writeProbe(page, { workspace: 'A', marker: 'private-to-A' });
  await expect.poll(() => readProbe(page)).toEqual({ workspace: 'A', marker: 'private-to-A' });

  await restartWithWorkspace(page, workspaceB);
  expect(await readProbe(page)).toBeNull();
  await writeProbe(page, { workspace: 'B', marker: 'private-to-B' });
  await expect.poll(() => readProbe(page)).toEqual({ workspace: 'B', marker: 'private-to-B' });

  await restartWithWorkspace(page, workspaceA);
  expect(await readProbe(page)).toEqual({ workspace: 'A', marker: 'private-to-A' });

  await restartWithWorkspace(page, workspaceB);
  expect(await readProbe(page)).toEqual({ workspace: 'B', marker: 'private-to-B' });
  expect(pageErrors, 'workspace switching must not create runtime errors').toEqual([]);
});
