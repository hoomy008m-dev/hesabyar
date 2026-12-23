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
require('../education-tuition.js');
require('../backup-validation.js');
require('../business-operations.js');
const api = global.window.HesabyarBusiness;

test('courses, enrollment, payment and cancellation persist under vaulted keys with Persian digits accepted', () => {
  const student = api.createParty({ name: 'هنرجوی نمونه', type: 'customer' });
  const supplier = api.createParty({ name: 'تأمین‌کننده نمونه', type: 'supplier' });
  const course = api.addCourse({ name: 'زبان آلمانی', fee: '۱٬۰۰۰٬۰۰۰', capacity: '۲' });
  assert.equal(course.fee, 1000000); assert.equal(course.capacity, 2);
  assert.throws(() => api.enrollStudent({ studentId: supplier.id, courseId: course.id, firstDue: '2026-12-30' }), /مشتریان/);
  const enr = api.enrollStudent({ studentId: student.id, courseId: course.id, discount: '۱۰۰۰۰۰', installmentCount: '۳', firstDue: '2026-12-30' });
  assert.equal(enr.total, 900000); assert.deepEqual(enr.installments.map(i => i.amount), [300000, 300000, 300000]);
  assert.throws(() => api.enrollStudent({ studentId: student.id, courseId: course.id, firstDue: '2026-12-30' }), /قبلاً/);
  const paid = api.payTuition(enr.id, '۴۰۰۰۰۰');
  assert.deepEqual(paid.installments.map(i => i.paid), [300000, 100000, 0]);
  assert.throws(() => api.payTuition(enr.id, '600000'), /مانده/);
  const o = api.eduOverview();
  assert.equal(o.status.outstanding, 500000); assert.equal(o.enrollments[0].studentName, 'هنرجوی نمونه');
  const cancelled = api.cancelTuition(enr.id);
  assert.equal(cancelled.refundDue, 400000);
  assert.equal(JSON.parse(storage.get('hesabyar_business_edu_enrollments_v1')).length, 1);
  assert.equal(JSON.parse(storage.get('hesabyar_business_edu_courses_v1')).length, 1);
});

test('a failed save leaves enrollments untouched; keys validated in backups; panel wired', () => {
  const student = api.createParty({ name: 'هنرجوی دوم', type: 'customer' });
  const course = api.eduOverview().courses[0];
  const before = storage.get('hesabyar_business_edu_enrollments_v1');
  const realSet = global.localStorage.setItem;
  globalThis.__failedOnce = false;
  global.localStorage.setItem = function (k, v) { if (k === 'hesabyar_business_edu_enrollments_v1' && !globalThis.__failedOnce) { globalThis.__failedOnce = true; throw Error('disk full') }; return realSet.call(this, k, v) };
  assert.throws(() => api.enrollStudent({ studentId: student.id, courseId: course.id, firstDue: '2026-12-30' }), /disk full/);
  global.localStorage.setItem = realSet;
  assert.equal(storage.get('hesabyar_business_edu_enrollments_v1'), before);
  for (const k of ['hesabyar_business_edu_courses_v1', 'hesabyar_business_edu_enrollments_v1'])
    assert.throws(() => global.window.HesabyarBackupValidation.validateStorage({ [k]: '{"a":1}' }), /باید فهرست باشد/);
  const src = fs.readFileSync(require('node:path').join(__dirname, '..', 'business-operations.js'), 'utf8');
  assert.match(src, /id="bizEnrollForm"/); assert.match(src, /\$\('bizCourseForm'\)\.onsubmit/);
});
