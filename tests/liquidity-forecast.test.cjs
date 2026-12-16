'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.resolve(__dirname, '..', 'financial-intelligence.js'), 'utf8');
const hook = "'use strict';";
assert.ok(source.includes(hook), 'IIFE marker must exist');
const instrumented = source.replace(hook, hook + 'window.__fi={snapshot,answer};');

const TODAY = '2026-01-31';

function run({ items = [], checks = [], loans = [], loanRows = {}, cash = 5000000 } = {}) {
  const context = {
    items, checks, loans, reminders: [], accounts: ['نقدی'], console,
    localStorage: { getItem: () => '[]' },
    document: { readyState: 'loading', addEventListener() {}, getElementById: () => null },
  };
  context.window = context;
  context.todayIso = () => TODAY;
  context.fmt = n => String(Math.round(n));
  context.accountBalance = () => cash;
  context.loanSchedule = l => loanRows[l.id] || [];
  vm.createContext(context);
  vm.runInContext(instrumented, context);
  return { snapshot: context.__fi.snapshot(), answer: context.__fi.answer };
}

const tx = (id, type, amount, extra = {}) => ({ id, type, amount, category: 'x', account: 'نقدی', date: '2026-01-15', ...extra });
const baseItems = [tx(1, 'income', 3000000), tx(2, 'expense', 1000000)];

test('without scheduled items the forecast is cash plus the recent net trend', () => {
  const { snapshot } = run({ items: baseItems });
  assert.equal(snapshot.error, undefined);
  assert.equal(snapshot.projection, 7000000);
  assert.equal(snapshot.scheduled.incoming, 0);
  assert.equal(snapshot.scheduled.outgoing, 0);
});

test('pending checks inside the next 30 days are added, later or settled ones are not', () => {
  const checks = [
    { id: 1, status: 'pending', direction: 'received', amount: 500000, date: '2026-02-10' },
    { id: 2, status: 'pending', direction: 'issued', amount: 300000, date: '2026-02-05' },
    { id: 3, status: 'pending', direction: 'issued', amount: 900000, date: '2026-03-12' },
    { id: 4, status: 'cleared', direction: 'issued', amount: 800000, date: '2026-02-02' },
  ];
  const { snapshot } = run({ items: baseItems, checks });
  assert.equal(snapshot.scheduled.incoming, 500000);
  assert.equal(snapshot.scheduled.outgoing, 300000);
  assert.equal(snapshot.scheduled.checks30, 2);
  assert.equal(snapshot.projection, 7200000);
});

test('unpaid loan installments count by loan direction, paid and far-future ones do not', () => {
  const loans = [{ id: 10, direction: 'borrowed' }, { id: 11, direction: 'lent' }, { id: 12, direction: 'borrowed', settlement: { date: '2026-01-01' } }];
  const loanRows = {
    10: [
      { number: 1, date: '2026-01-20', remainingDue: 100000, paid: false },
      { number: 2, date: '2026-02-10', remainingDue: 400000, paid: false },
      { number: 3, date: '2026-03-10', remainingDue: 400000, paid: false },
      { number: 4, date: '2025-12-10', remainingDue: 0, paid: true },
    ],
    11: [{ number: 1, date: '2026-02-20', remainingDue: 250000, paid: false }],
    12: [{ number: 1, date: '2026-02-01', remainingDue: 999999, paid: false }],
  };
  const { snapshot } = run({ items: baseItems, loans, loanRows });
  assert.equal(snapshot.scheduled.outgoing, 500000);
  assert.equal(snapshot.scheduled.incoming, 250000);
  assert.equal(snapshot.scheduled.installments30, 3);
  assert.equal(snapshot.scheduled.overdueOutgoing, 100000);
  assert.equal(snapshot.scheduled.overdueIncoming, 0);
  assert.equal(snapshot.scheduled.overdueInstallments, 1);
  assert.equal(snapshot.scheduled.futureInstallments, 2);
  assert.equal(snapshot.projection, 7000000 - 500000 + 250000);
});

test('loan payments and check settlements already in history are not counted twice', () => {
  const items = [
    ...baseItems,
    tx(3, 'expense', 400000, { loanId: 10 }),
    tx(4, 'expense', 300000, { checkId: 2 }),
    tx(5, 'income', 200000, { checkId: 1 }),
  ];
  const { snapshot } = run({ items });
  assert.equal(snapshot.projection, 7000000);
  assert.equal(snapshot.expense, 1700000);
});

test('an invalid pending check amount stops the forecast instead of returning a partial number', () => {
  const checks = [{ id: 1, status: 'pending', direction: 'issued', amount: -5, date: '2026-02-05' }];
  const { snapshot } = run({ items: baseItems, checks });
  assert.ok(snapshot.error);
});

test('the answer explains the three parts of the forecast', () => {
  const checks = [{ id: 1, status: 'pending', direction: 'received', amount: 500000, date: '2026-02-10' }];
  const { answer } = run({ items: baseItems, checks });
  const text = answer('پیش‌بینی ماه بعد');
  assert.match(text, /7500000/);
  assert.match(text, /500000/);
  assert.match(text, /چک/);
  assert.match(text, /اقساط معوق پرداخت‌نشده/);
});
