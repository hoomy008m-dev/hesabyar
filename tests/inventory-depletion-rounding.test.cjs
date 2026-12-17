'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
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
const bal = code => global.journalEntries.flatMap(v => v.lines).filter(l => String(l.accountCode) === code).reduce((n, l) => n + (l.debit || 0) - (l.credit || 0), 0);
const world = () => ({ s: api.createParty({ name: 'تأمین‌کننده رند', type: 'supplier' }), c: api.createParty({ name: 'مشتری رند', type: 'customer' }), w: api.createWarehouse({ name: 'انبار رند' }) });
const mk = name => api.createGood({ name, kind: 'goods', unit: 'عدد', price: 5000, cost: 0, taxRate: 0, initialQty: 0 });

test('selling the whole stock leaves no residue in the inventory account (24 units, net 2000)', () => {
  const { s, c, w } = world(), g = mk('کالای رند الف'), before = bal('1301');
  api.postInvoice({ type: 'purchase', date: '1405/09/24', partyId: s.id, warehouseId: w.id, paid: 0, cashCode: '1001', lines: [{ goodsId: g.id, quantity: 24, unitPrice: 100, discount: 400 }] });
  api.postInvoice({ type: 'sale', date: '1405/09/24', partyId: c.id, warehouseId: w.id, paid: 0, cashCode: '1001', lines: [{ goodsId: g.id, quantity: 24, unitPrice: 5000, discount: 0 }] });
  assert.equal(bal('1301') - before, 0);
});

test('stock-ledger value is also zero after depleting (valuation agrees with the GL)', () => {
  const { s, c, w } = world(), g = mk('کالای رند ب');
  api.postInvoice({ type: 'purchase', date: '1405/09/24', partyId: s.id, warehouseId: w.id, paid: 0, cashCode: '1001', lines: [{ goodsId: g.id, quantity: 1000, unitPrice: 1000, discount: 999 }] });
  api.postInvoice({ type: 'sale', date: '1405/09/24', partyId: c.id, warehouseId: w.id, paid: 0, cashCode: '1001', lines: [{ goodsId: g.id, quantity: 1000, unitPrice: 5000, discount: 0 }] });
  const rows = JSON.parse(storage.get('hesabyar_business_stock_ledger_v1')).filter(x => x.goodsId === g.id);
  const value = rows.reduce((n, x) => n + x.quantity * x.unitCost, 0);
  assert.ok(Math.abs(value) < 1e-6, 'ledger value ' + value);
});

test('partial sales still use the rounded average cost (behaviour unchanged)', () => {
  const { s, c, w } = world(), g = mk('کالای رند ج'), before = bal('1301');
  api.postInvoice({ type: 'purchase', date: '1405/09/24', partyId: s.id, warehouseId: w.id, paid: 0, cashCode: '1001', lines: [{ goodsId: g.id, quantity: 10, unitPrice: 100, discount: 0 }] });
  api.postInvoice({ type: 'sale', date: '1405/09/24', partyId: c.id, warehouseId: w.id, paid: 0, cashCode: '1001', lines: [{ goodsId: g.id, quantity: 4, unitPrice: 5000, discount: 0 }] });
  assert.equal(bal('1301') - before, 600);
});

test('invoice form wires the original-invoice selector into postInvoice', () => {
  const src = fs.readFileSync(require.resolve('../business-operations.js'), 'utf8');
  assert.match(src, /id="bizInvoiceOriginal"/);
  assert.match(src, /originalInvoiceId:\$\('bizInvoiceOriginal'\)\.value\|\|undefined/);
  assert.match(src, /function refreshOriginalInvoices\(\)/);
  assert.match(src, /\$\('bizInvoiceParty'\)\.onchange=\(\)=>\{updateLinePrices\(\);refreshOriginalInvoices\(\)\}/);
});
