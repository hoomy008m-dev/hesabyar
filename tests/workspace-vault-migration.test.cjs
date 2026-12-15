'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '..', 'vault-bootstrap.js'), 'utf8');
const start = source.indexOf('async function migrateLegacyVaultToWorkspace(){');
const end = source.indexOf('\nasync function derive', start);
assert.ok(start >= 0 && end > start, 'workspace migration function must exist');
const migration = source.slice(start, end);

async function runMigration(accept) {
  const primary = { format: 'legacy-vault' };
  const deviceKey = { format: 'legacy-device-key' };
  const values = { primary, 'device-key': deviceKey };
  let transaction;
  let pending = 0;
  const store = {
    get(key) {
      const request = {};
      pending++;
      queueMicrotask(() => {
        request.result = values[key] ?? null;
        request.onsuccess?.();
        pending--;
        if (pending === 0) queueMicrotask(() => transaction.oncomplete?.());
      });
      return request;
    },
    put(value, key) { values[key] = value; },
    delete(key) { delete values[key]; }
  };
  const db = {
    close() {},
    transaction() {
      transaction = { objectStore: () => store, oncomplete: null, onerror: null, onabort: null };
      return transaction;
    }
  };
  const context = {
    vaultDb: async () => db,
    currentVaultKey: () => 'workspace:target',
    currentDeviceKey: () => 'device-key:target',
    confirm: () => accept,
    queueMicrotask
  };
  vm.runInNewContext(migration, context);
  const result = await context.migrateLegacyVaultToWorkspace();
  return { result, values, primary, deviceKey };
}

test('declining legacy vault migration keeps the old vault and continues without aborting', async () => {
  const state = await runMigration(false);
  assert.equal(state.result, null);
  assert.equal(state.values.primary, state.primary);
  assert.equal(state.values['device-key'], state.deviceKey);
  assert.equal(state.values['workspace:target'], undefined);
});

test('accepting legacy vault migration moves the vault and device key atomically', async () => {
  const state = await runMigration(true);
  assert.equal(state.result, state.primary);
  assert.equal(state.values['workspace:target'], state.primary);
  assert.equal(state.values['device-key:target'], state.deviceKey);
  assert.equal(state.values.primary, undefined);
  assert.equal(state.values['device-key'], undefined);
});
