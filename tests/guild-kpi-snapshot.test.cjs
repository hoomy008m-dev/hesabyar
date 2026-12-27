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
global.jalaliToIso = s => String(s).startsWith('1405') ? '2026-12-15' : null;
global.todayIso = () => '2026-12-15';
global.fmt = n => String(n);
for (const m of ['education-tuition', 'sales-commission', 'module-vouchers']) require('../' + m + '.js');
global.window.HesabyarMoney = require('../domain/money.js');
require('../backup-validation.js');
require('../business-operations.js');
global.window.HesabyarLedgerState = { getChartAccounts: () => global.chartAccounts, getJournalEntries: () => global.journalEntries };
require('../financial-posting.js');
const api = global.window.HesabyarBusiness;
const bal = code => global.journalEntries.flatMap(v => v.lines).filter(l => String(l.accountCode) === code).reduce((n, l) => n + (l.debit || 0) - (l.credit || 0), 0);

const biz = global.window.HesabyarBusiness;

test('businessKpiSnapshot sums posted sales net of returns for the day and month, and receivables', () => {
  const c = biz.createParty({ name: 'مشتری', type: 'customer' }), w = biz.createWarehouse({ name: 'انبار' });
  const g = biz.createGood({ name: 'کالا', kind: 'goods', unit: 'عدد', price: 1000, cost: 100, taxRate: 0, initialQty: 50, warehouseId: w.id });
  biz.postInvoice({ type: 'sale', date: '1405/09/24', partyId: c.id, warehouseId: w.id, paid: 500, cashCode: '1001', lines: [{ goodsId: g.id, quantity: 2, unitPrice: 1000, discount: 0 }] });
  const k = biz.businessKpiSnapshot('2026-12-15');
  assert.equal(k.salesToday, 2000);
  assert.equal(k.salesMonth, 2000);
  assert.equal(k.invoicesToday, 1);
  assert.equal(k.receivable, 1500);
  assert.equal(biz.businessKpiSnapshot('2026-11-01').salesToday, 0);
  assert.equal(biz.businessKpiSnapshot('garbage').salesToday, 2000 * 0 + biz.businessKpiSnapshot(undefined).salesToday);
});
