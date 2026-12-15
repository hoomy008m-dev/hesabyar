'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const core = fs.readFileSync(path.join(__dirname, '..', 'app-core.js'), 'utf8');
const refreshDebt = core.match(/function refreshLinkedDebt\(d(?:,sourceItems=items)?\)\{[^\n]+\}/)?.[0];
const removeStart = core.indexOf('window.removeTx=async id=>{');
const removeEnd = core.indexOf('\nfunction addSplitRow()', removeStart);
const removeTx = removeStart >= 0 && removeEnd > removeStart ? core.slice(removeStart, removeEnd).trim() : null;
const saveStart = core.indexOf('function save(extraEntries=[]){');
const saveEnd = core.indexOf('\nfunction saveReminders()', saveStart);
const save = saveStart >= 0 && saveEnd > saveStart ? core.slice(saveStart, saveEnd).trim() : null;
const editStart = core.indexOf('window.editTx=async id=>{');
const editEnd = core.indexOf('\nwindow.removeTx=', editStart);
const editTx = editStart >= 0 && editEnd > editStart ? core.slice(editStart, editEnd).trim() : null;

assert.ok(refreshDebt, 'refreshLinkedDebt must exist');
assert.ok(removeTx, 'removeTx must exist');
assert.ok(save, 'save must exist');
assert.ok(editTx, 'editTx must exist');

function makeHarness({ items, debts, failSave = false }) {
  const alerts = [];
  const renderedDebtStates = [];
  const persisted = { items: JSON.stringify(items), debts: JSON.stringify(debts) };
  let saveCalls = 0;
  let confirmCalls = 0;
  let context;
  const window = {};
  context = {
    window, items, debts, removingTransactionIds: new Set(), KEY: 'items', DEBTKEY: 'debts',
    moneyValue: value => Number(value) || 0,
    appConfirm: async () => { confirmCalls++; return true; },
    alert: message => alerts.push(String(message)),
    syncAccountingSources: () => { if (failSave) throw new Error('injected accounting failure'); },
    render: () => { renderedDebtStates.push(JSON.stringify(context.debts)); },
    renderSmartTxSuggestions: () => {},
    queueSecondaryRefresh: () => {},
    console: { error: () => {} },
    localStorage: {
      getItem: key => persisted[key] ?? null,
      setItem: (key, value) => { persisted[key] = value; },
      removeItem: key => { delete persisted[key]; }
    }
  };
  vm.runInNewContext(refreshDebt + '\n' + save + '\n' + removeTx + '\n' + editTx, context);
  const actualSave = context.save;
  context.save = (...args) => { saveCalls++; return actualSave(...args); };
  return {
    window, get items() { return context.items; }, get debts() { return context.debts; }, alerts, persisted, renderedDebtStates,
    get saveCalls() { return saveCalls; },
    get confirmCalls() { return confirmCalls; }
  };
}

test('deleting a debt settlement recalculates paid amount from remaining linked settlements and basePaid', async () => {
  const items = [
    { id: 1, debtId: 7, amount: 200, type: 'income' },
    { id: 2, debtId: 7, amount: 300, type: 'income' },
    { id: 3, debtId: 8, amount: 900, type: 'income' }
  ];
  const debts = [
    { id: 7, amount: 1000, paid: 600, basePaid: 100 },
    { id: 8, amount: 1200, paid: 900 }
  ];
  const h = makeHarness({ items, debts });

  await h.window.removeTx(1);

  assert.equal(h.items.some(item => item.id === 1), false);
  assert.equal(h.items.some(item => item.id === 2), true);
  assert.equal(h.debts[0].paid, 400, 'basePaid 100 plus remaining linked settlement 300');
  assert.equal(h.debts[1].paid, 900, 'unrelated debt must remain unchanged');
  assert.deepEqual(JSON.parse(h.persisted.debts), JSON.parse(JSON.stringify(h.debts)));
  assert.equal(h.saveCalls, 1);
  assert.equal(h.confirmCalls, 1);
  assert.deepEqual(h.alerts, []);
});

test('unsafe linked debt totals abort deletion without mutating either record set', async () => {
  const items = [
    { id: 21, debtId: 9, amount: 5 },
    { id: 22, debtId: 9, amount: Number.MAX_SAFE_INTEGER },
    { id: 23, debtId: 9, amount: 1 }
  ];
  const debts = [{ id: 9, amount: Number.MAX_SAFE_INTEGER, paid: 123 }];
  const h = makeHarness({ items, debts });

  await h.window.removeTx(21);

  assert.equal(h.items.length, 3, 'no transaction may be removed when recalculation is unsafe');
  assert.equal(h.items.some(item => item.id === 21), true, 'requested transaction must remain');
  assert.equal(h.debts[0].paid, 123, 'debt paid amount must remain unchanged');
  assert.equal(h.persisted.debts, JSON.stringify(debts), 'debt storage must remain unchanged');
  assert.equal(h.saveCalls, 0, 'transactions must not be saved');
  assert.equal(h.alerts.length, 1);
  assert.match(h.alerts[0], /محدوده امن/);
});

test('failed accounting save rolls back transaction deletion and linked debt state', async () => {
  const items = [
    { id: 31, debtId: 10, amount: 200, type: 'income' },
    { id: 32, debtId: 10, amount: 300, type: 'income' }
  ];
  const debts = [{ id: 10, amount: 1000, paid: 500, basePaid: 0 }];
  const h = makeHarness({ items, debts, failSave: true });

  await h.window.removeTx(31);

  assert.equal(JSON.stringify(h.items), JSON.stringify(items), 'failed accounting reconciliation must preserve transactions');
  assert.equal(JSON.stringify(h.debts), JSON.stringify(debts), 'failed accounting reconciliation must preserve the linked debt');
  assert.equal(h.persisted.items, JSON.stringify(items), 'stored transactions must roll back');
  assert.equal(h.persisted.debts, JSON.stringify(debts), 'stored debt must roll back');
  assert.equal(JSON.parse(h.renderedDebtStates.at(-1))[0].paid, debts[0].paid, 'the final UI render must reflect the restored debt state');
  assert.equal(h.saveCalls, 1);
});

test('deleting a debt-linked settlement without basePaid preserves only remaining linked payments', async () => {
  const items = [
    { id: 10, debtId: 4, amount: 250 },
    { id: 11, debtId: 4, amount: 150 }
  ];
  const debts = [{ id: 4, amount: 700, paid: 400 }];
  const h = makeHarness({ items, debts });

  await h.window.removeTx(10);

  assert.equal(h.debts[0].paid, 150);
  assert.deepEqual(JSON.parse(h.persisted.debts), JSON.parse(JSON.stringify(h.debts)));
});

const checkLinkGuardStart = core.indexOf('function checkHasLinkedTransactions');
const checkLinkGuardEnd = core.indexOf('}', checkLinkGuardStart) + 1;
const checkLinkGuardSource = core.slice(checkLinkGuardStart, checkLinkGuardEnd);
assert.ok(checkLinkGuardStart >= 0 && checkLinkGuardEnd > checkLinkGuardStart, 'checkHasLinkedTransactions must exist');
const checkHasLinkedTransactions = new Function('items', checkLinkGuardSource + ';return checkHasLinkedTransactions;')([]);

test('bounced checks with accounting entries remain protected from deletion', () => {
  assert.equal(checkHasLinkedTransactions(7, []), false);
  assert.equal(checkHasLinkedTransactions(7, [{ checkId: 7 }]), true);
  assert.equal(checkHasLinkedTransactions(7, [{ reversalOfCheckId: 7 }]), true);
  assert.equal(checkHasLinkedTransactions(8, [{ checkId: 7 }, { reversalOfCheckId: 7 }]), false);
  assert.ok(core.includes('if(checkHasLinkedTransactions(x.id))return alert('));
});

test('loan- and check-linked transactions cannot be deleted or edited through ordinary transaction actions', async () => {
  for (const link of [{ loanId: 12 }, { checkId: 13 }]) {
    const original = { id: 20, amount: 500, ...link };
    const h = makeHarness({ items: [original], debts: [] });

    await h.window.removeTx(20);
    await h.window.editTx(20);

    assert.equal(h.items.length, 1, 'linked transaction must remain');
    assert.equal(h.items[0], original);
    assert.equal(h.saveCalls, 0, 'guarded actions must not persist changes');
    assert.equal(h.confirmCalls, 0, 'guarded deletion must not ask for confirmation');
    assert.equal(h.alerts.length, 2, 'both edit and delete must explain the restriction');
  }
});

test('debt-linked transactions cannot be edited through ordinary transaction editor', async () => {
  const original = { id: 30, amount: 800, debtId: 14 };
  const h = makeHarness({ items: [original], debts: [{ id: 14, amount: 1000, paid: 800 }] });

  await h.window.editTx(30);

  assert.equal(h.items[0], original);
  assert.equal(h.saveCalls, 0);
  assert.equal(h.alerts.length, 1);
});
