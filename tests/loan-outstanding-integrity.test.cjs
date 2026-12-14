'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const core = fs.readFileSync(path.join(__dirname, '..', 'app-core.js'), 'utf8');
const match = core.match(/function loanOutstanding\(l,asOf=todayIso\(\)\)\{[^\n]+\}/);
assert.ok(match, 'loanOutstanding must exist');

function safeIntegerSum(values) {
  let total = 0;
  for (const value of values) {
    if (!Number.isSafeInteger(value) || value < 0 || !Number.isSafeInteger(total + value)) return null;
    total += value;
  }
  return total;
}
function safeSignedIntegerSum(values) {
  let total = 0;
  for (const value of values) {
    if (!Number.isSafeInteger(value) || !Number.isSafeInteger(total + value)) return null;
    total += value;
  }
  return total;
}
const loanOutstanding = new Function(
  'safeIntegerSum', 'safeSignedIntegerSum', 'todayIso',
  match[0] + '; return loanOutstanding;'
)(safeIntegerSum, safeSignedIntegerSum, () => '2026-12-14');

test('loan outstanding subtracts only principal paid by the requested date', () => {
  const loan = {
    principal: 100000,
    payments: [
      { date: '2026-12-01', principal: 12000, interest: 3000, amount: 15000 },
      { date: '2026-12-20', principal: 8000, interest: 1000, amount: 9000 }
    ],
    prepayments: [{ date: '2026-12-05', amount: 10000 }]
  };
  assert.equal(loanOutstanding(loan, '2026-12-14'), 78000);
  assert.equal(loanOutstanding(loan, '2026-12-31'), 70000);
});

test('loan outstanding rejects principal reductions greater than original principal', () => {
  const loan = {
    principal: 100000,
    payments: [{ date: '2026-12-01', principal: 70000 }],
    prepayments: [{ date: '2026-12-02', amount: 30001 }]
  };
  assert.equal(loanOutstanding(loan, '2026-12-14'), null);
});

test('loan outstanding rejects double-counted settlement and prior principal payments', () => {
  const loan = {
    principal: 100000,
    payments: [{ date: '2026-12-01', principal: 60000 }],
    prepayments: [{ date: '2026-12-02', amount: 10000 }],
    settlement: { date: '2026-12-03', principal: 40000 }
  };
  assert.equal(loanOutstanding(loan, '2026-12-14'), null);
});

test('loan outstanding rejects negative, fractional, or unsafe principal movements', () => {
  assert.equal(loanOutstanding({ principal: 100, payments: [{ date: '2026-12-01', principal: -1 }] }), null);
  assert.equal(loanOutstanding({ principal: 100, prepayments: [{ date: '2026-12-01', amount: 1.5 }] }), null);
  assert.equal(loanOutstanding({ principal: Number.MAX_SAFE_INTEGER + 1 }), null);
});

test('future settlement and future principal payments do not reduce current outstanding', () => {
  const loan = {
    principal: 50000,
    payments: [{ date: '2026-12-30', principal: 10000 }],
    settlement: { date: '2026-12-31', principal: 50000 }
  };
  assert.equal(loanOutstanding(loan, '2026-12-14'), 50000);
});
