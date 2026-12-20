'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
global.window = { HesabyarVault: { flush: async () => {} }, alert: () => {} };
const storage = new Map();
global.localStorage = { getItem(k) { return storage.has(k) ? storage.get(k) : null }, setItem(k, v) { storage.set(k, String(v)) }, removeItem(k) { storage.delete(k) } };
global.document = { readyState: 'loading', addEventListener() {} };
global.chartAccounts = [{ code: '1001', name: 'صندوق', type: 'asset' }, { code: '1002', name: 'بانک', type: 'asset' }, { code: '1101', name: 'دریافتنی', type: 'asset' }, { code: '2002', name: 'پرداختنی', type: 'liability' }, { code: '3001', name: 'سرمایه', type: 'equity' }, { code: '4001', name: 'فروش', type: 'revenue' }, { code: '5001', name: 'هزینه', type: 'expense' }];
global.journalEntries = [];
global.syncAccountingSources = () => true;
global.todayJalali = () => '1405/09/24';
global.jalaliToIso = () => '2026-12-15';
global.todayIso = () => '2026-12-15';
global.fmt = n => String(n);
require('../business-operations.js');
const api = global.window.HesabyarBusiness;
const stockOf = (goodsId) => JSON.parse(storage.get('hesabyar_business_stock_ledger_v1')).filter(x => x.goodsId === goodsId).reduce((n, x) => n + x.quantity, 0);

const setup = () => {
  const customer = api.createParty({ name: 'مشتری بازگشتی', type: 'customer' });
  const other = api.createParty({ name: 'مشتری دیگر', type: 'customer' });
  const warehouse = api.createWarehouse({ name: 'انبار برگشت' });
  const good = api.createGood({ name: 'کالای برگشتی', kind: 'goods', unit: 'عدد', price: 2000, cost: 1000, taxRate: 0, initialQty: 5, warehouseId: warehouse.id });
  const sale = api.postInvoice({ type: 'sale', date: '1405/09/24', partyId: customer.id, warehouseId: warehouse.id, paid: 4000, cashCode: '1001', lines: [{ goodsId: good.id, quantity: 2, unitPrice: 2000, discount: 0 }] });
  const ret = (qty, over = {}) => api.postInvoice({ type: 'sale_return', date: '1405/09/24', partyId: customer.id, warehouseId: warehouse.id, paid: 0, cashCode: '1001', originalInvoiceId: sale.id, lines: [{ goodsId: good.id, quantity: qty, unitPrice: 2000, discount: 0 }], ...over });
  return { customer, other, warehouse, good, sale, ret };
};

test('a return linked to its sale cannot exceed the quantity sold (over-return leaves stock untouched)', () => {
  const { good, ret } = setup();
  assert.equal(stockOf(good.id), 3);
  assert.throws(() => ret(10), /بیش از مقدار فاکتور اصلی/);
  assert.equal(stockOf(good.id), 3);
  const row = ret(2);
  assert.equal(row.originalInvoiceId !== null, true);
  assert.equal(stockOf(good.id), 5);
});

test('cumulative partial returns are capped by what was sold', () => {
  const { ret } = setup();
  ret(1);
  ret(1);
  assert.throws(() => ret(1), /بیش از مقدار فاکتور اصلی/);
});

test('return must match the original invoice type, party and goods', () => {
  const { other, ret, sale, warehouse, good } = setup();
  assert.throws(() => ret(1, { partyId: other.id }), /یکی نیست/);
  assert.throws(() => ret(1, { originalInvoiceId: 'missing' }), /پیدا نشد/);
  assert.throws(() => api.postInvoice({ type: 'sale', date: '1405/09/24', partyId: sale.partyId, warehouseId: warehouse.id, paid: 0, cashCode: '1001', originalInvoiceId: sale.id, lines: [{ goodsId: good.id, quantity: 1, unitPrice: 2000, discount: 0 }] }), /فقط برای برگشت/);
  const unrelated = api.createGood({ name: 'کالای بی‌ربط', kind: 'goods', unit: 'عدد', price: 10, cost: 5, taxRate: 0, initialQty: 3, warehouseId: warehouse.id });
  assert.throws(() => api.postInvoice({ type: 'sale_return', date: '1405/09/24', partyId: sale.partyId, warehouseId: warehouse.id, paid: 0, cashCode: '1001', originalInvoiceId: sale.id, lines: [{ goodsId: unrelated.id, quantity: 1, unitPrice: 10, discount: 0 }] }), /در فاکتور اصلی نبوده/);
});

test('returns without originalInvoiceId keep working (backward compatible)', () => {
  const { customer, warehouse, good } = setup();
  const row = api.postInvoice({ type: 'sale_return', date: '1405/09/24', partyId: customer.id, warehouseId: warehouse.id, paid: 0, cashCode: '1001', lines: [{ goodsId: good.id, quantity: 1, unitPrice: 2000, discount: 0 }] });
  assert.equal(row.originalInvoiceId, null);
});
