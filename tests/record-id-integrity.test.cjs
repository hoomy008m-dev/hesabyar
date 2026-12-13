'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const core = fs.readFileSync(path.join(__dirname, '..', 'app-core.js'), 'utf8');
const security = fs.readFileSync(path.join(__dirname, '..', 'app-security.js'), 'utf8');
const match = core.match(/function nextRecordId\\(rows,count=1\\)\\{[\\s\\S]*?\\n\\}/);
assert.ok(match, 'nextRecordId must exist in the application core');

function allocate(rows, count, timestamp = 1800000000000) {
  const sandbox = { Date: { now: () => timestamp }, Number, Set, Array };
  vm.runInNewContext(match[0] + ';this.allocate=nextRecordId;', sandbox);
  return sandbox.allocate(rows, count);
}

test('record IDs remain unique when the clock returns the same millisecond', () => {
  const rows = [{ id: 1800000000000 }, { id: '1800000000001' }];
  const first = allocate(rows, 1);
  assert.equal(first, 1800000000002);
  rows.push({ id: first });
  const second = allocate(rows, 1);
  assert.equal(second, 1800000000003);
});

test('split transaction ID blocks skip every occupied ID in the block', () => {
  const rows = [{ id: 1800000000001 }, { id: 1800000000003 }];
  assert.equal(allocate(rows, 3), 1800000000004);
});

test('ID allocator accounts for legacy fractional IDs and string IDs', () => {
  const rows = [{ id: 1800000000000.5 }, { id: '1800000000000' }];
  assert.equal(allocate(rows, 1), 1800000000001);
});

test('all financial record creation paths use the shared collision-safe allocator', () => {
  const paths = [
    /items\\.push\\(\\{id:nextRecordId\\(items\\)/,
    /transfers\\.push\\(\\{id:nextRecordId\\(transfers\\)/,
    /debts\\.push\\(\\{id:nextRecordId\\(debts\\)/,
    /loans\\.push\\(\\{id:loanId/,
    /checks\\.push\\(\\{id:nextRecordId\\(checks\\)/,
    /assets\\.push\\(\\{id:nextRecordId\\(assets\\)/,
    /liabilities\\.push\\(\\{id:nextRecordId\\(liabilities\\)/,
    /journalEntries\\.push\\(\\{id:nextRecordId\\(journalEntries\\)/
  ];
  for (const pattern of paths.slice(0, -1)) {
    assert.match(core, pattern, 'missing collision-safe creation path: ' + pattern);
  }
  assert.match(security, paths.at(-1), 'manual journal entries must use the shared collision-safe allocator');
  assert.doesNotMatch(core, /id:Date\\.now\\(\\)/, 'no record ID may be a raw millisecond timestamp');
  assert.doesNotMatch(security, /id:Date\\.now\\(\\)/, 'no journal record ID may be a raw millisecond timestamp');
});
