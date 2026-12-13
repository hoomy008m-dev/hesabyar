'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const core = fs.readFileSync(path.join(__dirname, '..', 'app-core.js'), 'utf8');
const security = fs.readFileSync(path.join(__dirname, '..', 'app-security.js'), 'utf8');
const helperStart = core.indexOf('function nextRecordId(');
const helperEnd = core.indexOf('\n}', helperStart);
assert.ok(helperStart >= 0 && helperEnd > helperStart, 'nextRecordId must exist in the application core');
const helper = core.slice(helperStart, helperEnd + 2);

function allocate(rows, count, timestamp = 1800000000000) {
  const sandbox = { Date: { now: () => timestamp }, Number, Set, Array };
  vm.runInNewContext(helper + ';this.allocate=nextRecordId;', sandbox);
  return sandbox.allocate(rows, count);
}

test('record IDs remain unique when the clock returns the same millisecond', () => {
  const rows = [{ id: 1800000000000 }, { id: '1800000000001' }];
  const first = allocate(rows, 1);
  assert.equal(first, 1800000000002);
  rows.push({ id: first });
  assert.equal(allocate(rows, 1), 1800000000003);
});

test('split transaction ID blocks skip every occupied ID in the block', () => {
  const rows = [{ id: 1800000000001 }, { id: 1800000000003 }];
  assert.equal(allocate(rows, 3), 1800000000004);
});

test('ID allocator accounts for legacy fractional IDs and string IDs', () => {
  const rows = [{ id: 1800000000000.5 }, { id: '1800000000000' }];
  assert.equal(allocate(rows, 1), 1800000000001);
});

test('transaction IDs are allocated after asynchronous duplicate confirmation', () => {
  const confirm = core.indexOf('if(records.some(r=>items.some');
  const allocation = core.indexOf('if(records.length>1&&records.every(r=>r.splitGroupId!==undefined))', confirm);
  const append = core.indexOf('items.push(...records)', confirm);
  assert.ok(confirm >= 0 && allocation > confirm && append > allocation,
    'IDs must be reallocated after the duplicate-confirmation await and immediately before append');
});

test('all financial record creation paths use the shared collision-safe allocator', () => {
  for (const fragment of [
    'items.push({id:nextRecordId(items)',
    'transfers.push({id:nextRecordId(transfers)',
    'debts.push({id:nextRecordId(debts)',
    'loans.push({id:loanId',
    'checks.push({id:nextRecordId(checks)',
    'assets.push({id:nextRecordId(assets)',
    'liabilities.push({id:nextRecordId(liabilities)'
  ]) assert.ok(core.includes(fragment), 'missing collision-safe creation path: ' + fragment);
  assert.ok(security.includes('journalEntries.push({id:nextRecordId(journalEntries)'), 'manual journal entries must use the shared allocator');
  assert.ok(security.includes('list.unshift({id:nextRecordId(list)'), 'internal backup entries must use the shared allocator');
  assert.equal(core.includes('id:loanId+0.5'), false, 'loan fee transaction IDs must use the shared allocator');
  assert.equal(core.includes('id:Date.now()'), false, 'no record ID may be a raw millisecond timestamp');
});
