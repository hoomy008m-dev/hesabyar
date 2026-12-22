'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
global.window = { HesabyarVault: { flush: async () => {} }, alert: () => {} };
const storage = new Map();
global.localStorage = { getItem(k) { return storage.has(k) ? storage.get(k) : null }, setItem(k, v) { storage.set(k, String(v)) }, removeItem(k) { storage.delete(k) } };
global.document = { readyState: 'loading', addEventListener() {} };
global.chartAccounts = [{ code: '1001', name: 'صندوق', type: 'asset' }, { code: '1101', name: 'د', type: 'asset' }, { code: '2002', name: 'پ', type: 'liability' }, { code: '3001', name: 'س', type: 'equity' }, { code: '4001', name: 'ف', type: 'revenue' }, { code: '5001', name: 'ه', type: 'expense' }];
global.journalEntries = [];
global.syncAccountingSources = () => true;
global.todayJalali = () => '1405/09/24';
global.jalaliToIso = () => '2026-12-15';
global.todayIso = () => '2026-12-15';
global.fmt = n => String(n);
require('../hr-attendance.js');
require('../backup-validation.js');
require('../business-operations.js');
const api = global.window.HesabyarBusiness;

test('attendance and leave persist under vaulted keys, validate the employee and reject overlaps', () => {
  const emp = api.createEmployee({ name: 'کارمند نمونه', baseSalary: 1000 });
  assert.throws(() => api.addAttendance({ employeeId: 'nobody', date: '2026-12-01', in: '08:00', out: '16:00' }), /کارکن فعال/);
  api.addAttendance({ employeeId: emp.id, date: '2026-12-01', in: '08:00', out: '18:00' });
  assert.throws(() => api.addAttendance({ employeeId: emp.id, date: '2026-12-01', in: '17:00', out: '19:00' }), /هم‌پوشانی/);
  assert.throws(() => api.addAttendance({ employeeId: emp.id, date: '2026-12-02', in: '08:00', out: '08:00' }), /یکسان/);
  assert.equal(JSON.parse(storage.get('hesabyar_business_attendance_v1')).length, 1);
  const leave = api.requestEmployeeLeave({ employeeId: emp.id, type: 'annual', from: '2026-12-10', to: '2026-12-14' });
  assert.equal(leave.days, 5);
  assert.throws(() => api.requestEmployeeLeave({ employeeId: emp.id, type: 'annual', from: '2026-12-12', to: '2026-12-13' }), /هم‌پوشانی/);
  assert.equal(JSON.parse(storage.get('hesabyar_business_leaves_v1')).length, 1);
});

test('overview reports overtime and leave balance; February month ends do not break the range; cancelling frees days', () => {
  const emp = api.createEmployee({ name: 'کارمند دوم', baseSalary: 1 });
  api.addAttendance({ employeeId: emp.id, date: '2026-02-03', in: '08:00', out: '18:00' });
  const rows = api.hrOverview('2026-02-01', '2026-02-28');
  const r = rows.find(x => x.employeeId === emp.id);
  assert.equal(r.days, 1); assert.equal(r.overtimeMinutes, 120); assert.equal(r.leave.remainingDays, 26);
  const leave = api.requestEmployeeLeave({ employeeId: emp.id, type: 'annual', from: '2026-02-10', to: '2026-02-12' });
  assert.equal(api.hrOverview('2026-02-01', '2026-02-28').find(x => x.employeeId === emp.id).leave.remainingDays, 23);
  api.cancelEmployeeLeave(leave.id);
  assert.equal(api.hrOverview('2026-02-01', '2026-02-28').find(x => x.employeeId === emp.id).leave.remainingDays, 26);
});

test('a failed save leaves earlier attendance untouched; keys are validated in backups; the panel is wired', () => {
  const emp = api.hrOverview('2026-01-01', '2026-01-31')[0];
  const before = storage.get('hesabyar_business_attendance_v1');
  const realSet = global.localStorage.setItem;
  globalThis.__failedOnce = false;
  global.localStorage.setItem = function (k, v) { if (k === 'hesabyar_business_attendance_v1' && !globalThis.__failedOnce) { globalThis.__failedOnce = true; throw Error('disk full') }; return realSet.call(this, k, v) };
  assert.throws(() => api.addAttendance({ employeeId: emp.employeeId, date: '2026-01-05', in: '08:00', out: '16:00' }), /disk full/);
  global.localStorage.setItem = realSet;
  assert.equal(storage.get('hesabyar_business_attendance_v1'), before);
  for (const k of ['hesabyar_business_attendance_v1', 'hesabyar_business_leaves_v1'])
    assert.throws(() => global.window.HesabyarBackupValidation.validateStorage({ [k]: '{"a":1}' }), /باید فهرست باشد/);
  const src = fs.readFileSync(require('node:path').join(__dirname, '..', 'business-operations.js'), 'utf8');
  assert.match(src, /id="bizAttendanceForm"/); assert.match(src, /\$\('bizLeaveForm'\)\.onsubmit/);
});
