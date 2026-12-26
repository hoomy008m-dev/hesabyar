const { test, expect } = require('@playwright/test');

async function stubWorkspaceAdministration(page, base, userId) {
  await page.route(base + '/rest/v1/workspace_members**', async route => {
    const url = new URL(route.request().url());
    if (url.searchParams.get('select') === 'role') {
      return route.fulfill({ json: [{ role: 'owner' }] });
    }
    return route.fulfill({ json: [{ user_id: userId, role: 'owner', created_at: '2026-01-01T00:00:00.000Z' }] });
  });
  await page.route(base + '/rest/v1/workspace_invitations**', route => route.fulfill({ json: [] }));
}

test('account page exposes registration, login and graceful unconfigured state', async ({ page }) => {
  await page.goto('/account.html');
  await expect(page).toHaveTitle(/حساب کاربری/);
  await expect(page.locator('#accountStatus')).toContainText('کلید عمومی Supabase');
  await expect(page.locator('#signInForm')).toBeVisible();
  await page.locator('[data-tab="signup"]').click();
  await expect(page.locator('#signUpForm')).toBeVisible();
  await expect(page.locator('#signInForm')).toBeHidden();
  await page.locator('[data-tab="login"]').click();
  await expect(page.locator('#signInForm')).toBeVisible();
  await expect(page.locator('#signUpForm')).toBeHidden();
});

test('signed-in user can sync only encrypted vault envelopes with revision checks', async ({ page }) => {
  const base = 'https://demo.supabase.co';
  const user = { id: 'user-1', email: 'owner@example.test', user_metadata: { display_name: 'Owner' } };
  const session = { access_token: 'access-token', refresh_token: 'refresh-token', user };
  const envelope = { format: 'hesabyar-vault', version: 1, algorithm: 'AES-256-GCM', kdf: 'PBKDF2-SHA-256', iterations: 310000, salt: 'AAAAAAAAAAAAAAAAAAAAAA==', iv: 'AAAAAAAAAAAAAAAA', ciphertext: 'AAAAAAAAAAAAAAAAAAAAAA==' };
  let remote = null;
  let revision = 0;
  let uploadedBody = null;

  await page.route('**/cloud-config.js', route => route.fulfill({
    contentType: 'application/javascript',
    body: "window.HESABYAR_CLOUD_CONFIG = { supabaseUrl: 'https://demo.supabase.co', supabaseAnonKey: 'public-anon-key-for-tests' };"
  }));
  await page.route(base + '/auth/v1/token?grant_type=password', route => route.fulfill({ json: session }));
  await page.route(base + '/rest/v1/profiles**', route => route.fulfill({ json: [{ display_name: 'Owner' }] }));
  await stubWorkspaceAdministration(page, base, user.id);
  await page.route(base + '/rest/v1/workspaces**', route => route.fulfill({ json: [{ id: '11111111-1111-4111-8111-111111111111', name: 'فضای مالی من' }] }));
  await page.route(base + '/rest/v1/encrypted_vaults**', async route => {
    const request = route.request();
    if (request.method() === 'GET') { const row = remote ? { ...remote, envelope: Object.fromEntries(Object.entries(remote.envelope).sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0)) } : null; return route.fulfill({ json: row ? [row] : [] }); }
    if (request.method() === 'POST') {
      uploadedBody = request.postDataJSON();
      remote = { ...uploadedBody, updated_at: new Date().toISOString() };
      revision = 1;
      return route.fulfill({ status: 201, body: '' });
    }
    if (request.method() === 'PATCH') {
      if (!remote || !request.url().includes('revision=eq.' + revision)) return route.fulfill({ json: [] });
      const patch = request.postDataJSON();
      remote = { ...remote, ...patch };
      revision = patch.revision;
      return route.fulfill({ json: [remote] });
    }
    return route.fulfill({ status: 405, body: 'method not allowed' });
  });

  await page.goto('/account.html');
  await page.locator('#loginEmail').fill(user.email);
  await page.locator('#loginPassword').fill('correct horse battery');
  await page.locator('#signInForm button[type=submit]').click();
  await expect(page.locator('#profilePanel')).toBeVisible();

  await page.evaluate(async env => {
    const db = await new Promise((resolve, reject) => {
      const req = indexedDB.open('hesabyar-secure-vault', 1);
      req.onupgradeneeded = () => req.result.createObjectStore('vault');
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    await new Promise((resolve, reject) => {
      const tx = db.transaction('vault', 'readwrite');
      tx.objectStore('vault').put(env, 'workspace:11111111-1111-4111-8111-111111111111');
      tx.oncomplete = resolve;
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  }, envelope);

  await page.locator('#cloudUpload').click();
  await expect(page.locator('#accountStatus')).toContainText('با موفقیت در فضای ابری ذخیره شد');
  expect(uploadedBody.envelope).toEqual(envelope);
  expect(uploadedBody.workspace_id).toBe('11111111-1111-4111-8111-111111111111');

  const changedEnvelope = { ...envelope, ciphertext: 'AQEBAQEBAQEBAQEBAQEBAQ==' };
  await page.evaluate(async env => {
    const db = await new Promise((resolve, reject) => {
      const req = indexedDB.open('hesabyar-secure-vault', 1);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    await new Promise((resolve, reject) => {
      const tx = db.transaction('vault', 'readwrite');
      tx.objectStore('vault').put(env, 'workspace:11111111-1111-4111-8111-111111111111');
      tx.oncomplete = resolve;
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  }, changedEnvelope);

  page.on('dialog', dialog => dialog.accept());
  await page.locator('#cloudUpload').click();
  await expect(page.locator('#accountStatus')).toContainText('به‌روزرسانی شد');
  expect(revision).toBe(2);

  const downloaded = { ...envelope, ciphertext: 'AQEBAQEBAQEBAQEBAQEBAQ==' };
  remote = { workspace_id: '11111111-1111-4111-8111-111111111111', envelope: downloaded, revision, updated_at: new Date().toISOString() };
  await page.locator('#cloudDownload').click();
  await expect(page.locator('#accountStatus')).toContainText('دریافت شد');
  const stored = await page.evaluate(async () => {
    const db = await new Promise((resolve, reject) => {
      const req = indexedDB.open('hesabyar-secure-vault', 1);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    const value = await new Promise((resolve, reject) => {
      const tx = db.transaction('vault', 'readonly');
      const req = tx.objectStore('vault').get('workspace:11111111-1111-4111-8111-111111111111');
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
      tx.oncomplete = () => db.close();
    });
    return value;
  });
  expect(stored).toEqual(downloaded);
});

test('user can create and select an isolated financial workspace', async ({ page }) => {
  const base = 'https://demo.supabase.co';
  const user = { id: 'user-2', email: 'multi@example.test', user_metadata: { display_name: 'Multi' } };
  const session = { access_token: 'access-token', refresh_token: 'refresh-token', user };
  let workspaces = [{ id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', name: 'فضای مالی من', industry_key: 'general' }];
  await page.route('**/cloud-config.js', route => route.fulfill({
    contentType: 'application/javascript',
    body: "window.HESABYAR_CLOUD_CONFIG = { supabaseUrl: 'https://demo.supabase.co', supabaseAnonKey: 'public-anon-key-for-tests' };"
  }));
  await page.route(base + '/auth/v1/token?grant_type=password', route => route.fulfill({ json: session }));
  await page.route(base + '/rest/v1/profiles**', route => route.fulfill({ json: [{ display_name: 'Multi' }] }));
  await stubWorkspaceAdministration(page, base, user.id);
  await page.route(base + '/rest/v1/workspaces**', route => route.fulfill({ json: workspaces }));
  await page.route(base + '/rest/v1/rpc/create_hesabyar_workspace', async route => {
    const payload = route.request().postDataJSON();
    workspaces.push({ id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', name: payload.workspace_name, industry_key: payload.workspace_industry });
    await route.fulfill({ json: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb' });
  });
  await page.goto('/account.html');
  await page.locator('#loginEmail').fill(user.email);
  await page.locator('#loginPassword').fill('correct horse battery');
  await page.locator('#signInForm button[type=submit]').click();
  await expect(page.locator('#profilePanel')).toBeVisible();
  page.on('dialog', dialog => dialog.accept('دفتر دوم'));
  await page.locator('#createWorkspace').click();
  await expect(page.locator('#accountStatus')).toContainText('فضای مالی جدید ساخته و فعال شد');
  await expect(page.locator('#workspaceList')).toContainText('دفتر دوم');
  await expect(page.locator('#workspaceList')).toContainText('عمومی · فضای فعال');
});


test('cloud upload reads only the selected workspace local vault', async ({ page }) => {
  const base = 'https://demo.supabase.co';
  const user = { id: 'user-isolation', email: 'isolation@example.test', user_metadata: { display_name: 'Isolation' } };
  const session = { access_token: 'access-token', refresh_token: 'refresh-token', user };
  const workspaces = [
    { id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', name: 'دفتر اول' },
    { id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', name: 'دفتر دوم' }
  ];
  let uploaded = null;
  await page.route('**/cloud-config.js', route => route.fulfill({
    contentType: 'application/javascript',
    body: "window.HESABYAR_CLOUD_CONFIG = { supabaseUrl: 'https://demo.supabase.co', supabaseAnonKey: 'public-anon-key-for-tests' };"
  }));
  await page.route(base + '/auth/v1/token?grant_type=password', route => route.fulfill({ json: session }));
  await page.route(base + '/rest/v1/profiles**', route => route.fulfill({ json: [{ display_name: 'Isolation' }] }));
  await stubWorkspaceAdministration(page, base, user.id);
  await page.route(base + '/rest/v1/workspaces**', route => route.fulfill({ json: workspaces }));
  await page.route(base + '/rest/v1/encrypted_vaults**', async route => {
    if (route.request().method() === 'GET') return route.fulfill({ json: [] });
    if (route.request().method() === 'POST') {
      uploaded = route.request().postDataJSON();
      return route.fulfill({ status: 201, body: '' });
    }
    return route.fulfill({ status: 405, body: 'method not allowed' });
  });

  await page.goto('/account.html');
  await page.locator('#loginEmail').fill(user.email);
  await page.locator('#loginPassword').fill('correct horse battery');
  await page.locator('#signInForm button[type=submit]').click();
  await expect(page.locator('#profilePanel')).toBeVisible();
  await page.locator('.workspace').filter({ hasText: 'دفتر دوم' }).locator('button').click();

  const envelopes = {
    a: { format: 'hesabyar-vault', version: 1, algorithm: 'AES-256-GCM', kdf: 'PBKDF2-SHA-256', iterations: 310000, salt: 'AAAAAAAAAAAAAAAAAAAAAA==', iv: 'AAAAAAAAAAAAAAAA', ciphertext: 'AAAAAAAAAAAAAAAAAAAAAA==' },
    b: { format: 'hesabyar-vault', version: 1, algorithm: 'AES-256-GCM', kdf: 'PBKDF2-SHA-256', iterations: 310000, salt: 'AQEBAQEBAQEBAQEBAQEBAQ==', iv: 'AQEBAQEBAQEBAQEB', ciphertext: 'AQEBAQEBAQEBAQEBAQEBAQ==' }
  };
  await page.evaluate(async values => {
    const db = await new Promise((resolve, reject) => {
      const req = indexedDB.open('hesabyar-secure-vault', 1);
      req.onupgradeneeded = () => req.result.createObjectStore('vault');
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    await new Promise((resolve, reject) => {
      const tx = db.transaction('vault', 'readwrite');
      tx.objectStore('vault').put(values.a, 'workspace:aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa');
      tx.objectStore('vault').put(values.b, 'workspace:bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb');
      tx.oncomplete = resolve;
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  }, envelopes);

  await page.locator('#cloudUpload').click();
  await expect(page.locator('#accountStatus')).toContainText('با موفقیت در فضای ابری ذخیره شد');
  expect(uploaded.workspace_id).toBe('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb');
  expect(uploaded.envelope).toEqual(envelopes.b);
});


test('owner can create a seven-day invitation without exposing its token in the URL query', async ({ page }) => {
  const base = 'https://demo.supabase.co';
  const user = { id: 'invite-owner', email: 'owner-invite@example.test', user_metadata: { display_name: 'Owner' } };
  const session = { access_token: 'access-token', refresh_token: 'refresh-token', user };
  await page.route('**/cloud-config.js', route => route.fulfill({
    contentType: 'application/javascript',
    body: "window.HESABYAR_CLOUD_CONFIG = { supabaseUrl: 'https://demo.supabase.co', supabaseAnonKey: 'public-anon-key-for-tests' };"
  }));
  await page.route(base + '/auth/v1/token?grant_type=password', route => route.fulfill({ json: session }));
  await page.route(base + '/rest/v1/profiles**', route => route.fulfill({ json: [{ display_name: 'Owner' }] }));
  await page.route(base + '/rest/v1/workspaces**', route => route.fulfill({ json: [{ id: '11111111-1111-4111-8111-111111111111', name: 'فضای مالی من' }] }));
  await stubWorkspaceAdministration(page, base, user.id);
  await page.route(base + '/rest/v1/rpc/create_hesabyar_invitation', route => route.fulfill({
    json: [{ invitation_id: 'inv-1', invitation_token: 'secret-one-time-token', invitation_email: 'member@example.test', invitation_expires_at: '2026-12-22T00:00:00.000Z' }]
  }));

  await page.goto('/account.html');
  await page.locator('#loginEmail').fill(user.email);
  await page.locator('#loginPassword').fill('correct horse battery');
  await page.locator('#signInForm button[type=submit]').click();
  await expect(page.locator('#profilePanel')).toBeVisible();
  await page.locator('#inviteEmail').fill('member@example.test');
  await page.locator('#inviteButton').click();
  await expect(page.locator('#inviteResult')).toBeVisible();
  await expect(page.locator('#inviteLink')).toContainText('#invite=secret-one-time-token');
  expect(new URL(page.url()).search).toBe('');
  expect(new URL(page.url()).hash).toBe('');
});

test('invitee accepts an invitation using the matching account and the token is removed from the address', async ({ page }) => {
  const base = 'https://demo.supabase.co';
  const workspaceId = '22222222-2222-4222-8222-222222222222';
  const user = { id: 'invite-member', email: 'member@example.test', user_metadata: { display_name: 'Member' } };
  const session = { access_token: 'access-token', refresh_token: 'refresh-token', user };
  let acceptedToken = null;
  await page.route('**/cloud-config.js', route => route.fulfill({
    contentType: 'application/javascript',
    body: "window.HESABYAR_CLOUD_CONFIG = { supabaseUrl: 'https://demo.supabase.co', supabaseAnonKey: 'public-anon-key-for-tests' };"
  }));
  await page.route(base + '/auth/v1/token?grant_type=password', route => route.fulfill({ json: session }));
  await page.route(base + '/rest/v1/rpc/accept_hesabyar_invitation', async route => {
    acceptedToken = route.request().postDataJSON().invitation_token;
    await route.fulfill({ json: workspaceId });
  });
  await page.route(base + '/rest/v1/profiles**', route => route.fulfill({ json: [{ display_name: 'Member' }] }));
  await page.route(base + '/rest/v1/workspaces**', route => route.fulfill({ json: [{ id: workspaceId, name: 'فضای دعوت‌شده' }] }));
  await page.route(base + '/rest/v1/workspace_members**', async route => {
    const url = new URL(route.request().url());
    if (url.searchParams.get('select') === 'role') return route.fulfill({ json: [{ role: 'editor' }] });
    return route.fulfill({ json: [{ user_id: user.id, role: 'editor', created_at: '2026-01-01T00:00:00.000Z' }] });
  });

  await page.goto('/account.html#invite=secret-one-time-token');
  await page.locator('#loginEmail').fill(user.email);
  await page.locator('#loginPassword').fill('correct horse battery');
  await page.locator('#signInForm button[type=submit]').click();
  await expect(page.locator('#profilePanel')).toBeVisible();
  await expect(page.locator('#accountStatus')).toContainText('دعوت‌نامه پذیرفته شد');
  expect(acceptedToken).toBe('secret-one-time-token');
  expect(new URL(page.url()).hash).toBe('');
  await expect(page.locator('#workspaceList')).toContainText('فضای دعوت‌شده');
});


test('password recovery callback opens reset form and updates the authenticated account', async ({ page }) => {
  const base = 'https://demo.supabase.co';
  const user = { id: 'recovery-user', email: 'recover@example.test', user_metadata: { display_name: 'Recover' } };
  const session = { access_token: 'recovery-access', refresh_token: 'recovery-refresh', user };
  let updatedPassword = null;
  await page.route('**/cloud-config.js', route => route.fulfill({
    contentType: 'application/javascript',
    body: "window.HESABYAR_CLOUD_CONFIG = { supabaseUrl: 'https://demo.supabase.co', supabaseAnonKey: 'public-anon-key-for-tests' };"
  }));
  await page.route(base + '/auth/v1/user', async route => {
    if (route.request().method() === 'PUT') {
      updatedPassword = route.request().postDataJSON().password;
      return route.fulfill({ json: user });
    }
    return route.fulfill({ json: user });
  });
  await page.route(base + '/rest/v1/profiles**', route => route.fulfill({ json: [{ display_name: 'Recover' }] }));
  await page.route(base + '/rest/v1/workspaces**', route => route.fulfill({ json: [{ id: '33333333-3333-4333-8333-333333333333', name: 'دفتر بازیابی' }] }));
  await page.route(base + '/rest/v1/workspace_members**', route => route.fulfill({ json: [{ role: 'editor' }] }));

  await page.goto('/account.html#access_token=recovery-access&refresh_token=recovery-refresh&type=recovery');
  await expect(page.locator('#recoveryPanel')).toBeVisible();
  await expect(page.locator('#accountStatus')).toContainText('لینک بازیابی تأیید شد');
  expect(new URL(page.url()).hash).toBe('');
  await page.locator('#newPassword').fill('new secure password 123');
  await page.locator('#recoveryForm button[type=submit]').click();
  await expect(page.locator('#accountStatus')).toContainText('گذرواژه جدید با موفقیت ذخیره شد');
  expect(updatedPassword).toBe('new secure password 123');
  await expect(page.locator('#profilePanel')).toBeVisible();
});

test('email token-hash verification exchanges the confirmation token before loading the account', async ({ page }) => {
  const base = 'https://demo.supabase.co';
  const user = { id: 'verify-user', email: 'verified@example.test', user_metadata: { display_name: 'Verified' } };
  let verified = null;
  await page.route('**/cloud-config.js', route => route.fulfill({
    contentType: 'application/javascript',
    body: "window.HESABYAR_CLOUD_CONFIG = { supabaseUrl: 'https://demo.supabase.co', supabaseAnonKey: 'public-anon-key-for-tests' };"
  }));
  await page.route(base + '/auth/v1/verify', async route => {
    verified = route.request().postDataJSON();
    await route.fulfill({ json: { access_token: 'verified-access', refresh_token: 'verified-refresh', user } });
  });
  await page.route(base + '/rest/v1/profiles**', route => route.fulfill({ json: [{ display_name: 'Verified' }] }));
  await page.route(base + '/rest/v1/workspaces**', route => route.fulfill({ json: [{ id: '44444444-4444-4444-8444-444444444444', name: 'دفتر تأیید' }] }));
  await page.route(base + '/rest/v1/workspace_members**', route => route.fulfill({ json: [{ role: 'editor' }] }));

  await page.goto('/account.html?token_hash=one-time-hash&type=signup');
  await expect(page.locator('#profilePanel')).toBeVisible();
  await expect(page.locator('#accountStatus')).toContainText('ایمیل حساب تأیید شد و وارد حساب شدی');
  expect(verified).toEqual({ token_hash: 'one-time-hash', type: 'signup' });
  expect(new URL(page.url()).search).toBe('');
});


test('signup verification preserves and accepts a pending invitation from the same browser session', async ({ page }) => {
  const base = 'https://demo.supabase.co';
  const workspaceId = '88888888-8888-4888-8888-888888888888';
  const user = { id: 'new-invite-user', email: 'new-member@example.test', user_metadata: { display_name: 'New member' } };
  const session = { access_token: 'access-token', refresh_token: 'refresh-token', user };
  let acceptedToken = null;
  await page.addInitScript(() => sessionStorage.setItem('hesabyar_pending_invitation_v1', 'signup-invite-token'));
  await page.route('**/cloud-config.js', route => route.fulfill({
    contentType: 'application/javascript',
    body: "window.HESABYAR_CLOUD_CONFIG = { supabaseUrl: 'https://demo.supabase.co', supabaseAnonKey: 'public-anon-key-for-tests' };"
  }));
  await page.route(base + '/auth/v1/verify', route => route.fulfill({ json: session }));
  await page.route(base + '/rest/v1/rpc/accept_hesabyar_invitation', async route => {
    acceptedToken = route.request().postDataJSON().invitation_token;
    return route.fulfill({ json: workspaceId });
  });
  await page.route(base + '/rest/v1/profiles**', route => route.fulfill({ json: [{ display_name: 'New member' }] }));
  await page.route(base + '/rest/v1/workspaces**', route => route.fulfill({ json: [{ id: workspaceId, name: 'فضای دعوت‌شده پس از ثبت‌نام' }] }));
  await stubWorkspaceAdministration(page, base, user.id);

  await page.goto('/account.html?token_hash=verified-signup-token&type=signup');
  await expect(page.locator('#profilePanel')).toBeVisible();
  await expect(page.locator('#workspaceList')).toContainText('فضای دعوت‌شده پس از ثبت‌نام');
  expect(acceptedToken).toBe('signup-invite-token');
  expect(new URL(page.url()).hash).toBe('');
  expect(await page.evaluate(() => sessionStorage.getItem('hesabyar_pending_invitation_v1'))).toBeNull();
});

test('workspace owner can rename the active workspace and the name persists on reload', async ({ page }) => {
  const base = 'https://demo.supabase.co';
  const user = { id: 'rename-owner', email: 'rename@example.test', user_metadata: { display_name: 'Rename' } };
  const session = { access_token: 'access-token', refresh_token: 'refresh-token', user };
  let workspaceName = 'دفتر اصلی';
  await page.route('**/cloud-config.js', route => route.fulfill({
    contentType: 'application/javascript',
    body: "window.HESABYAR_CLOUD_CONFIG = { supabaseUrl: 'https://demo.supabase.co', supabaseAnonKey: 'public-anon-key-for-tests' };"
  }));
  await page.route(base + '/auth/v1/token?grant_type=password', route => route.fulfill({ json: session }));
  await page.route(base + '/rest/v1/profiles**', route => route.fulfill({ json: [{ display_name: 'Rename' }] }));
  await page.route(base + '/rest/v1/workspaces**', async route => {
    if (route.request().method() === 'PATCH') {
      workspaceName = route.request().postDataJSON().name;
      return route.fulfill({ status: 204 });
    }
    return route.fulfill({ json: [{ id: '55555555-5555-4555-8555-555555555555', name: workspaceName }] });
  });
  await stubWorkspaceAdministration(page, base, user.id);

  await page.goto('/account.html');
  await page.locator('#loginEmail').fill(user.email);
  await page.locator('#loginPassword').fill('correct horse battery');
  await page.locator('#signInForm button[type=submit]').click();
  await expect(page.locator('#profilePanel')).toBeVisible();
  page.on('dialog', dialog => dialog.accept('دفتر سرمایه‌گذاری'));
  await page.locator('#workspaceList').getByRole('button', { name: 'تغییر نام فضا' }).click();
  await expect(page.locator('#workspaceList')).toContainText('دفتر سرمایه‌گذاری');
  expect(workspaceName).toBe('دفتر سرمایه‌گذاری');
});


test('automatic sync bootstraps a local vault, uploads local-only edits and stops on conflicts', async ({ page }) => {
  test.setTimeout(120000);
  const base = 'https://demo.supabase.co';
  const workspaceId = '66666666-6666-4666-8666-666666666666';
  const user = { id: 'auto-sync-user', email: 'sync@example.test', user_metadata: { display_name: 'Sync' } };
  const session = { access_token: 'access-token', refresh_token: 'refresh-token', user };
  const envelope = { format: 'hesabyar-vault', version: 1, algorithm: 'AES-256-GCM', kdf: 'PBKDF2-SHA-256', iterations: 310000, salt: 'AAAAAAAAAAAAAAAAAAAAAA==', iv: 'AAAAAAAAAAAAAAAA', ciphertext: 'AAAAAAAAAAAAAAAAAAAAAA==' };
  let remote = null;
  let patchCount = 0;
  await page.route('**/cloud-config.js', route => route.fulfill({
    contentType: 'application/javascript',
    body: "window.HESABYAR_CLOUD_CONFIG = { supabaseUrl: 'https://demo.supabase.co', supabaseAnonKey: 'public-anon-key-for-tests' };"
  }));
  await page.route(base + '/auth/v1/token?grant_type=password', route => route.fulfill({ json: session }));
  await page.route(base + '/rest/v1/profiles**', route => route.fulfill({ json: [{ display_name: 'Sync' }] }));
  await page.route(base + '/rest/v1/workspaces**', route => route.fulfill({ json: [{ id: workspaceId, name: 'دفتر همگام‌سازی' }] }));
  await stubWorkspaceAdministration(page, base, user.id);
  await page.route(base + '/rest/v1/encrypted_vaults**', async route => {
    const request = route.request();
    if (request.method() === 'GET') { const row = remote ? { ...remote, envelope: Object.fromEntries(Object.entries(remote.envelope).sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0)) } : null; return route.fulfill({ json: row ? [row] : [] }); }
    if (request.method() === 'POST') {
      const body = request.postDataJSON();
      remote = { ...body, revision: 1, updated_at: new Date().toISOString() };
      return route.fulfill({ status: 201, body: '' });
    }
    if (request.method() === 'PATCH') {
      patchCount++;
      const body = request.postDataJSON();
      if (!remote || !request.url().includes('revision=eq.' + remote.revision)) return route.fulfill({ json: [] });
      remote = { ...remote, ...body };
      return route.fulfill({ json: [remote] });
    }
    return route.fulfill({ status: 405, body: 'method not allowed' });
  });

  await page.goto('/account.html');
  await page.locator('#loginEmail').fill(user.email);
  await page.locator('#loginPassword').fill('correct horse battery');
  await page.locator('#signInForm button[type=submit]').click();
  await expect(page.locator('#profilePanel')).toBeVisible();
  await page.evaluate(async ({ key, value }) => {
    const db = await new Promise((resolve, reject) => {
      const req = indexedDB.open('hesabyar-secure-vault', 1);
      req.onupgradeneeded = () => req.result.createObjectStore('vault');
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    await new Promise((resolve, reject) => {
      const tx = db.transaction('vault', 'readwrite');
      tx.objectStore('vault').put(value, key);
      tx.oncomplete = resolve;
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  }, { key: 'workspace:' + workspaceId, value: envelope });

  await expect.poll(() => remote?.revision || 0, { timeout: 20000 }).toBe(1);
  expect(remote.envelope).toEqual(envelope);
  const localEdit = { ...envelope, ciphertext: 'AQEBAQEBAQEBAQEBAQEBAQ==' };
  await page.evaluate(async ({ key, value }) => {
    const db = await new Promise((resolve, reject) => {
      const req = indexedDB.open('hesabyar-secure-vault', 1);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    await new Promise((resolve, reject) => {
      const tx = db.transaction('vault', 'readwrite');
      tx.objectStore('vault').put(value, key);
      tx.oncomplete = resolve;
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  }, { key: 'workspace:' + workspaceId, value: localEdit });
  await expect.poll(() => remote?.revision || 0, { timeout: 20000 }).toBe(2);
  expect(remote.envelope).toEqual(localEdit);
  expect(patchCount).toBe(1);

  remote = { ...remote, envelope: { ...localEdit, ciphertext: 'AgICAgICAgICAgICAgICAg==' }, revision: 3 };
  await expect(page.locator('#syncStatus')).toContainText('نسخه جدیدتری در ابر موجود است', { timeout: 20000 });
  expect(patchCount).toBe(1);
  const concurrentEdit = { ...localEdit, ciphertext: 'AwMDAwMDAwMDAwMDAwMDAw==' };
  await page.evaluate(async ({ key, value }) => {
    const db = await new Promise((resolve, reject) => {
      const req = indexedDB.open('hesabyar-secure-vault', 1);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    await new Promise((resolve, reject) => {
      const tx = db.transaction('vault', 'readwrite');
      tx.objectStore('vault').put(value, key);
      tx.oncomplete = resolve;
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  }, { key: 'workspace:' + workspaceId, value: concurrentEdit });
  await expect(page.locator('#syncStatus')).toContainText('تعارض نسخه', { timeout: 20000 });
  expect(patchCount).toBe(1);
});


test('automatic sync requires an explicit choice when local and cloud vaults differ at startup', async ({ page }) => {
  test.setTimeout(120000);
  const base = 'https://demo.supabase.co';
  const workspaceId = '77777777-7777-4777-8777-777777777777';
  const user = { id: 'diverged-user', email: 'diverged@example.test', user_metadata: { display_name: 'Diverged' } };
  const session = { access_token: 'access-token', refresh_token: 'refresh-token', user };
  const localEnvelope = { format: 'hesabyar-vault', version: 1, algorithm: 'AES-256-GCM', kdf: 'PBKDF2-SHA-256', iterations: 310000, salt: 'AAAAAAAAAAAAAAAAAAAAAA==', iv: 'AAAAAAAAAAAAAAAA', ciphertext: 'AAAAAAAAAAAAAAAAAAAAAA==' };
  const remoteEnvelope = { ...localEnvelope, ciphertext: 'AQEBAQEBAQEBAQEBAQEBAQ==' };
  let writeCount = 0;
  await page.route('**/cloud-config.js', route => route.fulfill({
    contentType: 'application/javascript',
    body: "window.HESABYAR_CLOUD_CONFIG = { supabaseUrl: 'https://demo.supabase.co', supabaseAnonKey: 'public-anon-key-for-tests' };"
  }));
  await page.route(base + '/auth/v1/token?grant_type=password', route => route.fulfill({ json: session }));
  await page.route(base + '/rest/v1/profiles**', route => route.fulfill({ json: [{ display_name: 'Diverged' }] }));
  await page.route(base + '/rest/v1/workspaces**', route => route.fulfill({ json: [{ id: workspaceId, name: 'دفتر دارای تعارض' }] }));
  await stubWorkspaceAdministration(page, base, user.id);
  await page.route(base + '/rest/v1/encrypted_vaults**', async route => {
    const method = route.request().method();
    if (method === 'GET') return route.fulfill({ json: [{ workspace_id: workspaceId, envelope: remoteEnvelope, revision: 8 }] });
    writeCount++;
    return route.fulfill({ status: 500, body: 'unexpected write' });
  });

  await page.goto('/account.html');
  await page.evaluate(async ({ key, value }) => {
    const db = await new Promise((resolve, reject) => {
      const req = indexedDB.open('hesabyar-secure-vault', 1);
      req.onupgradeneeded = () => req.result.createObjectStore('vault');
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    await new Promise((resolve, reject) => {
      const tx = db.transaction('vault', 'readwrite');
      tx.objectStore('vault').put(value, key);
      tx.oncomplete = resolve;
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  }, { key: 'workspace:' + workspaceId, value: localEnvelope });

  await page.locator('#loginEmail').fill(user.email);
  await page.locator('#loginPassword').fill('correct horse battery');
  await page.locator('#signInForm button[type=submit]').click();
  await expect(page.locator('#profilePanel')).toBeVisible();
  await expect(page.locator('#syncStatus')).toContainText('نسخه محلی و ابری از قبل متفاوت‌اند');
  await page.waitForTimeout(11000);
  expect(writeCount).toBe(0);
});
