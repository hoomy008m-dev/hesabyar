'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const source = fs.readFileSync(path.join(__dirname, '..', 'app-core.js'), 'utf8');

test('transaction rows expose a working edit action and disable unsafe split-group edits', () => {
  assert.match(source, /data-edit-tx="\$\{esc\(x\.id\)\}"/);
  assert.match(source, /\$\{x\.splitGroupId\?["']disabled["']:["']["']\}/);
  assert.match(source, /window\.editTx=async id=>/);
});

test('edit actions are handled through delegated clicks, including dynamically rendered rows', () => {
  assert.match(source, /document\.addEventListener\(['"]click['"],event=>\{/);
  assert.match(source, /target\?\.closest\('\[data-detail-tx\],\[data-edit-tx\],\[data-remove-tx\]'\)/);
  assert.match(source, /button\.hasAttribute\(['"]data-edit-tx['"]\)\)window\.editTx\(Number\(button\.dataset\.editTx\)\)/);
  assert.match(source, /\},true\);/);
});

test('opening an edit preloads all editable transaction fields and switches to the form', () => {
  const start = source.indexOf('window.editTx=async id=>');
  const end = source.indexOf('window.removeTx=async id=>', start);
  assert.ok(start >= 0 && end > start, 'transaction editor must be defined before removal handler');
  const editor = source.slice(start, end);
  for (const fragment of [
    "$('type').value=x.type",
    "$('amount').value=String(x.amount)",
    "$('category').value=x.category",
    "$('account').value=x.account",
    "$('date').value=isoToJalali(x.date)",
    "$('note').value=x.note||''",
    "showPage('addTransaction')",
    "textContent='ذخیره تغییرات'"
  ]) assert.ok(editor.includes(fragment), fragment);
});

test('saving an edit updates the existing record instead of inserting a duplicate', () => {
  const start = source.indexOf("if(editingTransactionId!==null){");
  const end = source.indexOf('\nlet records=[];', start);
  assert.ok(start >= 0 && end > start, 'edit-save branch must exist before create flow');
  const branch = source.slice(start, end);
  for (const fragment of [
    'items.find(t=>Number(t.id)===Number(editingTransactionId))',
    'Number.isSafeInteger(amount)',
    'items=items.map(t=>t===x?updated:t)',
    'if(!save())return',
    'editingTransactionId=null',
    'resetTransactionForm()'
  ]) assert.ok(branch.includes(fragment), fragment);
  assert.doesNotMatch(branch, /items\.push\(/, 'edit path must not append another transaction');
});

test('edit cancellation restores the normal transaction form without changing stored data', () => {
  assert.match(source, /function cancelTransactionEdit\(\)\{resetTransactionForm\(\);showPage\('transactionsSection'\)\}/);
  assert.match(source, /data-cancel-tx-edit/);
  assert.match(source, /editingTransactionId=null;\$\('txForm'\)\.reset\(\)/);
});

test('financially linked transactions remain protected from unsafe generic edits', () => {
  assert.match(source, /if\(x\.splitGroupId\)return alert\(/);
  assert.match(source, /if\(x\.loanId\|\|x\.debtId\|\|x\.checkId\)return alert\(/);
});
