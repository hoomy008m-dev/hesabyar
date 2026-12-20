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
require('../retail-shifts.js');
require('../business-operations.js');
const api = global.window.HesabyarBusiness;
const read = f => fs.readFileSync(require('node:path').join(__dirname, '..', f), 'utf8');

test('shifts persist under the vaulted key and survive reload of the list', () => {
  const shift = api.openCashShift({ cashier: 'علی احمدی', openingFloat: '۱۰۰۰' });
  assert.equal(shift.openingFloat, 1000);
  assert.equal(JSON.parse(storage.get('hesabyar_business_shifts_v1')).length, 1);
  assert.throws(() => api.openCashShift({ cashier: 'رضا', openingFloat: 0 }), /شیفت باز/);
});

test('closing a shift uses real invoices from the shared core and records the variance', () => {
  const customer = api.createParty({ name: 'مشتری شیفت', type: 'customer' });
  const warehouse = api.createWarehouse({ name: 'انبار شیفت' });
  const good = api.createGood({ name: 'کالای شیفت', kind: 'goods', unit: 'عدد', price: 3000, cost: 1000, taxRate: 0, initialQty: 10, warehouseId: warehouse.id });
  const open = api.cashShifts().find(s => s.status === 'open');
  api.postInvoice({ type: 'sale', date: '1405/09/24', partyId: customer.id, warehouseId: warehouse.id, paid: 3000, cashCode: '1001', lines: [{ goodsId: good.id, quantity: 1, unitPrice: 3000, discount: 0 }] });
  assert.equal(api.currentShiftReport(open.id).expectedCash, 1000 + 3000);
  const closed = api.closeCashShift(open.id, { countedCash: '3900' });
  assert.equal(closed.variance, -100);
  assert.equal(closed.status, 'closed');
  assert.throws(() => api.closeCashShift(open.id, { countedCash: 1 }), /قبلاً بسته/);
  assert.throws(() => api.openCashShift({ cashier: 'علی احمدی', openingFloat: -5 }), /نامنفی/);
});

test('shift module is loaded, cached offline and validated in backups', () => {
  const loader = read('vault-bootstrap.js');
  assert.match(loader, /function loadIndustryModules\(\)/);
  assert.match(loader, /loadScript\('\.\/retail-shifts\.js'\)/);
  assert.match(loader, /await loadIndustryModules\(\);[\s\S]*await loadScript\('\.\/business-operations\.js'\)/);
  const sw = read('sw.js');
  assert.ok(sw.includes("'./retail-shifts.js'"));
  assert.ok(sw.includes("'./business-operations.js'"));
  assert.ok(sw.indexOf("'./retail-shifts.js'") < sw.indexOf("'./business-operations.js'"));
  assert.match(read('backup-validation.js'), /hesabyar_business_shifts_v1/);
  require('../backup-validation.js');
  assert.throws(() => global.window.HesabyarBackupValidation.validateStorage({ hesabyar_business_shifts_v1: '{"a":1}' }), /باید فهرست باشد/);
});
