const { test, expect } = require('@playwright/test');
// This spec covers account-page selectors and IndexedDB namespaces, not teardown of another tab's decrypted app memory.

test('logout clears identity and workspace selectors before a different account signs in', async ({ page }) => {
  const base = 'https://demo.supabase.co';
  const userA = { id: 'account-a', email: 'a@example.test', user_metadata: { display_name: 'Account A' } };
  const userB = { id: 'account-b', email: 'b@example.test', user_metadata: { display_name: 'Account B' } };
  const workspaceA = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  const workspaceB = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
  let activeUser = userA;

  await page.route('**/cloud-config.js', route => route.fulfill({
    contentType: 'application/javascript',
    body: "window.HESABYAR_CLOUD_CONFIG = { supabaseUrl: 'https://demo.supabase.co', supabaseAnonKey: 'public-anon-key-for-tests' };"
  }));
  await page.route(base + '/auth/v1/token?grant_type=password', async route => {
    const email = route.request().postDataJSON().email;
    activeUser = email === userA.email ? userA : userB;
    await route.fulfill({ json: { access_token: 'access-' + activeUser.id, refresh_token: 'refresh-' + activeUser.id, user: activeUser } });
  });
  await page.route(base + '/auth/v1/logout', route => route.fulfill({ status: 204, body: '' }));
  await page.route(base + '/rest/v1/profiles**', route => route.fulfill({ json: [{ display_name: activeUser.user_metadata.display_name }] }));
  await page.route(base + '/rest/v1/workspaces**', route => route.fulfill({ json: [{
    id: activeUser.id === userA.id ? workspaceA : workspaceB,
    name: activeUser.id === userA.id ? 'دفتر A' : 'دفتر B',
    industry_key: 'general'
  }] }));
  await page.route(base + '/rest/v1/workspace_members**', route => route.fulfill({ json: [{ user_id: activeUser.id, role: 'owner' }] }));
  await page.route(base + '/rest/v1/workspace_invitations**', route => route.fulfill({ json: [] }));
  await page.route(base + '/rest/v1/encrypted_vaults**', route => route.fulfill({ json: [] }));

  await page.goto('/account.html');
  await page.locator('#loginEmail').fill(userA.email);
  await page.locator('#loginPassword').fill('account-a-password');
  await page.locator('#signInForm button[type=submit]').click();
  await expect(page.locator('#profilePanel')).toBeVisible();
  await expect(page.locator('#workspaceList')).toContainText('دفتر A');

  await page.evaluate(async ({ workspaceA }) => {
    const db = await new Promise((resolve, reject) => {
      const req = indexedDB.open('hesabyar-secure-vault', 1);
      req.onupgradeneeded = () => req.result.createObjectStore('vault');
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    await new Promise((resolve, reject) => {
      const tx = db.transaction('vault', 'readwrite');
      tx.objectStore('vault').put({ format: 'test-envelope-A' }, 'workspace:' + workspaceA);
      tx.oncomplete = resolve;
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  }, { workspaceA });

  await page.locator('#signOut').click();
  await expect(page.locator('#signInForm')).toBeVisible();
  const signedOutState = await page.evaluate(() => ({
    session: sessionStorage.getItem('hesabyar_cloud_session_v1'),
    userId: sessionStorage.getItem('hesabyar_account_user_v1'),
    workspaceId: sessionStorage.getItem('hesabyar_active_workspace_v1'),
    industry: sessionStorage.getItem('hesabyar_active_workspace_industry_v1'),
    role: localStorage.getItem('hesabyar_active_workspace_role_v1')
  }));
  expect(signedOutState).toEqual({ session: null, userId: null, workspaceId: null, industry: null, role: null });

  await page.locator('#loginEmail').fill(userB.email);
  await page.locator('#loginPassword').fill('account-b-password');
  await page.locator('#signInForm button[type=submit]').click();
  await expect(page.locator('#profilePanel')).toBeVisible();
  await expect(page.locator('#workspaceList')).toContainText('دفتر B');

  const vaultState = await page.evaluate(async ({ workspaceA, workspaceB }) => {
    const db = await new Promise((resolve, reject) => {
      const req = indexedDB.open('hesabyar-secure-vault', 1);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    const values = await new Promise((resolve, reject) => {
      const tx = db.transaction('vault', 'readonly');
      const store = tx.objectStore('vault');
      const a = store.get('workspace:' + workspaceA);
      const b = store.get('workspace:' + workspaceB);
      tx.oncomplete = () => { db.close(); resolve({ a: a.result || null, b: b.result || null }); };
      tx.onerror = () => reject(tx.error);
    });
    return values;
  }, { workspaceA, workspaceB });
  expect(vaultState.a).toEqual({ format: 'test-envelope-A' });
  expect(vaultState.b).toBeNull();
  const activeIdentity = await page.evaluate(() => ({
    userId: sessionStorage.getItem('hesabyar_account_user_v1'),
    workspaceId: sessionStorage.getItem('hesabyar_active_workspace_v1')
  }));
  expect(activeIdentity).toEqual({ userId: userB.id, workspaceId: workspaceB });
});

test('signing out in the account tab locks the other app tab and clears its workspace identity', async ({ browser }) => {
  const accountId = '11111111-1111-4111-8111-111111111111';
  const workspaceA = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  const userA = { id: accountId, email: 'a@example.test', user_metadata: { display_name: 'Account A' } };
  const base = 'https://demo.supabase.co';
  const context = await browser.newContext();
  const appPage = await context.newPage();
  await appPage.addInitScript(({ accountId, workspaceA }) => {
    // Playwright init scripts run again after location.reload(); seed only the first document,
    // otherwise this fixture silently restores the revoked identity after the logout test reload.
    const seededKey = '__hesabyar_test_account_identity_seeded';
    if (sessionStorage.getItem(seededKey) === '1') return;
    sessionStorage.setItem('hesabyar_account_user_v1', accountId);
    sessionStorage.setItem('hesabyar_active_workspace_v1', workspaceA);
    sessionStorage.setItem(seededKey, '1');
  }, { accountId, workspaceA });
  const { startFinancialApp, createIncome } = require('./financial-workflow-helpers.cjs');
  const appErrors = await startFinancialApp(appPage);
  await createIncome(appPage, 12345, 'cross-tab-private-A');

  const accountPage = await context.newPage();
  let activeUser = userA;
  await accountPage.route('**/cloud-config.js', route => route.fulfill({
    contentType: 'application/javascript',
    body: "window.HESABYAR_CLOUD_CONFIG = { supabaseUrl: 'https://demo.supabase.co', supabaseAnonKey: 'public-anon-key-for-tests' };"
  }));
  await accountPage.route(base + '/auth/v1/token?grant_type=password', async route => {
    activeUser = userA;
    await route.fulfill({ json: { access_token: 'access-' + activeUser.id, refresh_token: 'refresh-' + activeUser.id, user: activeUser } });
  });
  let remoteLogoutFinished = false;
  await accountPage.route(base + '/auth/v1/logout', async route => {
    await new Promise(resolve => setTimeout(resolve, 1800));
    remoteLogoutFinished = true;
    await route.fulfill({ status: 204, body: '' });
  });
  await accountPage.route(base + '/rest/v1/profiles**', route => route.fulfill({ json: [{ display_name: 'Account A' }] }));
  await accountPage.route(base + '/rest/v1/workspaces**', route => route.fulfill({ json: [{ id: workspaceA, name: 'دفتر A', industry_key: 'general' }] }));
  await accountPage.route(base + '/rest/v1/workspace_members**', route => route.fulfill({ json: [{ user_id: accountId, role: 'owner' }] }));
  await accountPage.route(base + '/rest/v1/workspace_invitations**', route => route.fulfill({ json: [] }));
  await accountPage.route(base + '/rest/v1/encrypted_vaults**', route => route.fulfill({ json: [] }));

  await accountPage.goto('/account.html');
  await accountPage.locator('#loginEmail').fill(userA.email);
  await accountPage.locator('#loginPassword').fill('account-a-password');
  await accountPage.locator('#signInForm button[type=submit]').click();
  await expect(accountPage.locator('#profilePanel')).toBeVisible();
  // The storage event locks and reloads the app tab. Observe that navigation directly;
  // polling page.evaluate during the reload can lose its execution context.
  const appReload = appPage.waitForNavigation({ waitUntil: 'load', timeout: 45000 });
  await accountPage.locator('#signOut').click();
  await appReload;
  // Local revocation and vault lock must finish before the deliberately delayed server response.
  expect(remoteLogoutFinished).toBe(false);
  await expect(accountPage.locator('#signInForm')).toBeVisible();

  const revokedIdentity = await appPage.evaluate(() => ({
    userId: sessionStorage.getItem('hesabyar_account_user_v1'),
    workspaceId: sessionStorage.getItem('hesabyar_active_workspace_v1')
  }));
  expect(revokedIdentity).toEqual({ userId: null, workspaceId: null });
  await expect.poll(() => appPage.evaluate(() => window.__hesabyarAppReady === true && window.HesabyarVault?.enabled), { timeout: 45000 }).toBe(true);
  const isolatedState = await appPage.evaluate(() => ({
    transactions: JSON.parse(localStorage.getItem('hesabyar_transactions_v1') || '[]'),
    cloudSession: sessionStorage.getItem('hesabyar_cloud_session_v1'),
    role: localStorage.getItem('hesabyar_active_workspace_role_v1')
  }));
  expect(isolatedState).toEqual({ transactions: [], cloudSession: null, role: null });
  const retainedWorkspaceEnvelope = await appPage.evaluate(async workspaceA => {
    const db = await new Promise((resolve, reject) => {
      const req = indexedDB.open('hesabyar-secure-vault', 1);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    const value = await new Promise((resolve, reject) => {
      const tx = db.transaction('vault', 'readonly');
      const req = tx.objectStore('vault').get('workspace:' + workspaceA);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error);
      tx.oncomplete = () => db.close();
    });
    return value;
  }, workspaceA);
  expect(retainedWorkspaceEnvelope).not.toBeNull();
  expect(appErrors).toEqual([]);
  await context.close();
});
