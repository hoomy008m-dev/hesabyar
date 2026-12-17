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
const core = require('../business-operations.js');
const api = global.window.HesabyarBusiness;

const ledgerBalance = code => global.journalEntries.flatMap(v => v.lines)
  .filter(l => String(l.accountCode) === code)
  .reduce((n, l) => n + (l.debit || 0) - (l.credit || 0), 0);

const setup = () => ({
  supplier: api.createParty({ name: 'تأمین‌کننده', type: 'supplier' }),
  customer: api.createParty({ name: 'مشتری', type: 'customer' }),
  warehouse: api.createWarehouse({ name: 'انبار تخفیف' }),
});

test('a discounted purchase values stock at the net cost so inventory returns to zero after selling everything', () => {
  const { supplier, customer, warehouse } = setup();
  const good = api.createGood({ name: 'کالای تخفیفی', kind: 'goods', unit: 'عدد', price: 2000, cost: 0, taxRate: 0, initialQty: 0 });
  const before = ledgerBalance('1301');
  api.postInvoice({ type: 'purchase', date: '1405/09/24', partyId: supplier.id, warehouseId: warehouse.id, paid: 0, cashCode: '1001', lines: [{ goodsId: good.id, quantity: 10, unitPrice: 1000, discount: 2000 }] });
  assert.equal(ledgerBalance('1301') - before, 8000);
  const valuation = core.inventoryValuation([{ id: good.id, name: good.name, kind: 'goods' }], [{ id: warehouse.id, name: warehouse.name }], JSON.parse(storage.get('hesabyar_business_stock_ledger_v1')));
  const row = valuation.find(x => x.goodsId === good.id && x.warehouseId === warehouse.id);
  assert.equal(row.value, 8000);
  assert.equal(row.unitCost, 800);
  api.postInvoice({ type: 'sale', date: '1405/09/24', partyId: customer.id, warehouseId: warehouse.id, paid: 20000, cashCode: '1001', lines: [{ goodsId: good.id, quantity: 10, unitPrice: 2000, discount: 0 }] });
  assert.equal(ledgerBalance('1301') - before, 0);
});

test('a purchase without discount keeps the plain unit price as cost', () => {
  const { supplier, warehouse } = setup();
  const good = api.createGood({ name: 'کالای بدون تخفیف', kind: 'goods', unit: 'عدد', price: 500, cost: 0, taxRate: 0, initialQty: 0 });
  const before = ledgerBalance('1301');
  api.postInvoice({ type: 'purchase', date: '1405/09/24', partyId: supplier.id, warehouseId: warehouse.id, paid: 0, cashCode: '1001', lines: [{ goodsId: good.id, quantity: 4, unitPrice: 250, discount: 0 }] });
  assert.equal(ledgerBalance('1301') - before, 1000);
  const row = core.inventoryValuation([{ id: good.id, name: good.name, kind: 'goods' }], [{ id: warehouse.id, name: warehouse.name }], JSON.parse(storage.get('hesabyar_business_stock_ledger_v1'))).find(x => x.goodsId === good.id);
  assert.equal(row.unitCost, 250);
});

test('a discounted purchase in an alternate unit is costed per base unit net of discount', () => {
  const { supplier, warehouse } = setup();
  const good = api.createGood({ name: 'کالای چندواحدی', kind: 'goods', unit: 'عدد', units: [{ name: 'کارتن', factor: 12 }], price: 100, cost: 0, taxRate: 0, initialQty: 0 });
  const before = ledgerBalance('1301');
  api.postInvoice({ type: 'purchase', date: '1405/09/24', partyId: supplier.id, warehouseId: warehouse.id, paid: 0, cashCode: '1001', lines: [{ goodsId: good.id, quantity: 2, unit: 'کارتن', unitPrice: 1200, discount: 400 }] });
  assert.equal(ledgerBalance('1301') - before, 2000);
  assert.equal(api.stockBalance(good.id, warehouse.id), 24);
  const stockRow = JSON.parse(storage.get('hesabyar_business_stock_ledger_v1')).find(x => x.goodsId === good.id);
  assert.ok(Math.abs(stockRow.unitCost - 2000 / 24) < 1e-9, 'stock unit cost must be net 2000 / 24 base units, got ' + stockRow.unitCost);
});
