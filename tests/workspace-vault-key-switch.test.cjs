'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '..', 'vault-bootstrap.js'), 'utf8');
const start = source.indexOf("const ACCOUNT_USER_KEY='hesabyar_account_user_v1'");
const end = source.indexOf('const ITER=', start);
assert.ok(start >= 0 && end > start, 'workspace vault key selectors must exist');
const selectors = source.slice(start, end);

function createSelectors(user, workspace) {
  const values = new Map([
    ['hesabyar_account_user_v1', user],
    ['hesabyar_active_workspace_v1', workspace]
  ]);
  const context = {
    sessionStorage: { getItem: key => values.get(key) || null }
  };
  vm.runInNewContext(selectors + '\nglobalThis.result = { selectedWorkspaceId, currentVaultKey, currentDeviceKey };', context);
  return context.result;
}

const workspaceA = '11111111-1111-4111-8111-111111111111';
const workspaceB = '22222222-2222-4222-8222-222222222222';

test('switching active workspace selects isolated vault and device-key namespaces', () => {
  const a = createSelectors('user-a', workspaceA);
  const b = createSelectors('user-a', workspaceB);
  assert.equal(a.selectedWorkspaceId(), workspaceA);
  assert.equal(b.selectedWorkspaceId(), workspaceB);
  assert.equal(a.currentVaultKey(), 'workspace:' + workspaceA);
  assert.equal(b.currentVaultKey(), 'workspace:' + workspaceB);
  assert.equal(a.currentDeviceKey(), 'device-key:' + workspaceA);
  assert.equal(b.currentDeviceKey(), 'device-key:' + workspaceB);
  assert.notEqual(a.currentVaultKey(), b.currentVaultKey());
  assert.notEqual(a.currentDeviceKey(), b.currentDeviceKey());
});

test('missing account identity or malformed workspace id cannot select another workspace vault', () => {
  assert.equal(createSelectors('', workspaceA).currentVaultKey(), 'primary');
  assert.equal(createSelectors('user-a', 'not-a-uuid').currentVaultKey(), 'primary');
  assert.equal(createSelectors('user-a', 'not-a-uuid').currentDeviceKey(), 'device-key');
});

test('switching account with a different workspace cannot reuse the previous workspace namespace', () => {
  const previous = createSelectors('user-a', workspaceA);
  const next = createSelectors('user-b', workspaceB);
  assert.notEqual(previous.currentVaultKey(), next.currentVaultKey());
  assert.notEqual(previous.currentDeviceKey(), next.currentDeviceKey());
});
