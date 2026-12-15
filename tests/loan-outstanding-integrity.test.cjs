'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const core = fs.readFileSync(path.join(__dirname, '..', 'app-core.js'), 'utf8');
const match = core.match(/function loanOutstanding\(l,asOf=todayIso\(\)\)\{[\s\S]*?\n\}/);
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

test('loan outstanding rejects invalid settlement dates and mismatched amounts while ignoring post-settlement movements', () => {
  assert.equal(loanOutstanding({ principal: 1000, payments: [], prepayments: [], settlement: { date: '2026-12-10', principal: 900 } }, '2026-12-14'), null);
  assert.equal(loanOutstanding({ principal: 1000, payments: [{ date: '2026-12-11', principal: 100 }], prepayments: [], settlement: { date: '2026-12-10', principal: 1000 } }, '2026-12-14'), 0);
  assert.equal(loanOutstanding({ principal: 1000, payments: [{ date: 'not-a-date', principal: 100 }], prepayments: [] }, '2026-12-14'), null);
});

test('loan outstanding allows multiple valid partial payments against one installment', () => {
  const loan = { principal: 1000, payments: [
    { id: 1, number: 1, date: '2026-12-02', principal: 100 },
    { id: 2, number: 1, date: '2026-12-03', principal: 150 }
  ], prepayments: [] };
  assert.equal(loanOutstanding(loan, '2026-12-14'), 750);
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

const cashMatch = core.match(/function loanCashForAccount\(a,asOf=todayIso\(\),fromDate='0000-01-01'\)\{[^\n]+\}/);
assert.ok(cashMatch, 'loanCashForAccount must exist');
function loanCash(loans, asOf, fromDate) {
  return new Function('loans', 'moneyValue', 'safeSignedIntegerSum', 'loanOutstanding', 'todayIso',
    cashMatch[0] + '; return loanCashForAccount;'
  )(loans, value => Number(value ?? 0), safeSignedIntegerSum, loanOutstanding, () => asOf)( 'Main', asOf, fromDate);
}
test('loan cash movements reconcile origination, installments, prepayments and settlement', () => {
  const borrowed = [{ account: 'Main', direction: 'borrowed', principal: 1000, startDate: '2026-12-01',
    payments: [{ date: '2026-12-03', principal: 100 }],
    prepayments: [{ date: '2026-12-04', amount: 50 }],
    settlement: { date: '2026-12-10', principal: 850 } }];
  assert.equal(loanCash(borrowed, '2026-12-05', '0000-01-01'), 850);
  assert.equal(loanCash(borrowed, '2026-12-14', '0000-01-01'), 0);
  const lent = [{ account: 'Main', direction: 'lent', principal: 1000, startDate: '2026-12-01',
    payments: [{ date: '2026-12-03', principal: 100 }],
    prepayments: [{ date: '2026-12-04', amount: 50 }],
    settlement: { date: '2026-12-10', principal: 850 } }];
  assert.equal(loanCash(lent, '2026-12-05', '0000-01-01'), -850);
  assert.equal(loanCash(lent, '2026-12-14', '0000-01-01'), 0);
});
test('opening balance cutoff excludes loan history before the opening date', () => {
  const loans = [{ account: 'Main', direction: 'borrowed', principal: 1000, startDate: '2026-12-01',
    payments: [{ date: '2026-12-05', principal: 100 }, { date: '2026-12-12', principal: 200 }],
    prepayments: [], settlement: null }];
  assert.equal(loanCash(loans, '2026-12-14', '2026-12-10'), -200);
});

test('loan cash balance includes interest paid on borrowed-loan installments', () => {
  const loans = [{ account: 'Main', direction: 'borrowed', principal: 1000, startDate: '2026-12-01',
    payments: [{ date: '2026-12-03', principal: 100, interest: 25, amount: 125 }], prepayments: [] }];
  assert.equal(loanCash(loans, '2026-12-14', '0000-01-01'), 875);
});

test('loan cash balance includes interest received on lent-loan installments', () => {
  const loans = [{ account: 'Main', direction: 'lent', principal: 1000, startDate: '2026-12-01',
    payments: [{ date: '2026-12-03', principal: 100, interest: 25, amount: 125 }], prepayments: [] }];
  assert.equal(loanCash(loans, '2026-12-14', '0000-01-01'), -875);
});

test('loan cash balance rejects inconsistent installment cash totals', () => {
  const loans = [{ account: 'Main', direction: 'borrowed', principal: 1000, startDate: '2026-12-01',
    payments: [{ date: '2026-12-03', principal: 100, interest: 25, amount: 120 }], prepayments: [] }];
  assert.equal(loanCash(loans, '2026-12-14', '0000-01-01'), null);
});
