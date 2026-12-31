'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const A = require('../apparel-variants.js');

test('expand builds one row per size and colour with stable names, categories and codes', () => {
  const rows = A.expand({ name: 'تیشرت ساده', sizes: 'S, M،L', colors: 'مشکی;سفید', code: 'TS' });
  assert.equal(rows.length, 6);
  assert.equal(rows[0].name, 'تیشرت ساده · S · مشکی');
  assert.equal(rows[5].name, 'تیشرت ساده · L · سفید');
  assert.ok(rows.every(r => r.category === 'پوشاک · تیشرت ساده'));
  assert.deepEqual(rows.map(r => r.code), ['TS-1', 'TS-2', 'TS-3', 'TS-4', 'TS-5', 'TS-6']);
  assert.equal(A.expand({ name: 'شلوار', sizes: '', colors: 'سرمه‌ای' })[0].name, 'شلوار · سرمه‌ای');
  assert.equal(A.expand({ name: 'کلاه', sizes: 'Free', colors: '' }).length, 1);
  assert.equal(A.expand({ name: 'کلاه', sizes: 'M' })[0].code, '');
});

test('expand deduplicates and rejects invalid input', () => {
  assert.equal(A.expand({ name: 'پیراهن', sizes: 'm, M, m', colors: 'آبی' }).length, 1);
  assert.throws(() => A.expand({ name: 'x', sizes: 'S' }), /نام/);
  assert.throws(() => A.expand({ name: 'پیراهن' }), /حداقل/);
  assert.throws(() => A.expand({ name: 'پیراهن · نو', sizes: 'S' }), /«·»/);
  assert.throws(() => A.expand({ name: 'پیراهن', sizes: 'S · M' }), /«·»/);
  assert.throws(() => A.expand({ name: 'پیراهن', sizes: Array.from({ length: 13 }, (_, i) => 'S' + i).join(',') }), /حداکثر/);
  assert.throws(() => A.expand({ name: 'پیراهن', sizes: Array.from({ length: 10 }, (_, i) => 's' + i).join(','), colors: Array.from({ length: 7 }, (_, i) => 'c' + i).join(',') }), /حداکثر 60/);
  assert.throws(() => A.expand({ name: 'پیراهن', sizes: 'a'.repeat(21) }), /۲۰/);
});

test('matrix groups variants of one base by size and colour with stock and low-stock flags', () => {
  const rows = A.expand({ name: 'تیشرت', sizes: 'S,M', colors: 'مشکی,سفید' });
  const goods = rows.map((r, i) => ({ id: 'g' + i, name: r.name, category: r.category, minStock: 2, active: true }));
  goods.push({ id: 'other', name: 'کفش', category: 'سایر' }, { id: 'old', name: 'تیشرت · XL · مشکی', category: 'پوشاک · تیشرت', active: false });
  const qty = { g0: 5, g1: 2, g2: 0, g3: 7 };
  const m = A.matrix('تیشرت', goods, id => qty[id] || 0);
  assert.deepEqual(m.sizes, ['S', 'M']);
  assert.deepEqual(m.colors, ['مشکی', 'سفید']);
  assert.equal(m.total, 14);
  assert.equal(m.cells['S\u0001مشکی'].qty, 5);
  assert.equal(m.cells['S\u0001سفید'].low, true);
  assert.equal(m.cells['M\u0001مشکی'].low, true);
  assert.equal(m.cells['M\u0001سفید'].low, false);
  assert.deepEqual(A.bases(goods), ['تیشرت']);
});
