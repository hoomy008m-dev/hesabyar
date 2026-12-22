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
require('../crm-pipeline.js');
require('../backup-validation.js');
require('../business-operations.js');
const api = global.window.HesabyarBusiness;
const read = f => fs.readFileSync(require('node:path').join(__dirname, '..', f), 'utf8');

test('leads persist under the vaulted CRM key and move through the funnel with Persian digits accepted', () => {
  const lead = api.addLead({ name: 'مشتری بالقوه', phone: '0912', value: '۵۰۰۰', source: 'اینستاگرام' });
  assert.equal(lead.value, 5000);
  assert.equal(JSON.parse(storage.get('hesabyar_business_crm_leads_v1')).length, 1);
  assert.throws(() => api.addLead({ name: 'کس دیگر', phone: '0912' }), /همین تلفن/);
  assert.throws(() => api.moveLead(lead.id, 'won'), /مجاز نیست/);
  api.moveLead(lead.id, 'qualified'); api.moveLead(lead.id, 'proposal'); api.moveLead(lead.id, 'negotiation');
  const won = api.moveLead(lead.id, 'won');
  assert.equal(won.stage, 'won');
  assert.equal(api.crmOverview().summary.winRate, 100);
});

test('lost leads need a reason, follow-ups validate, and a failed save leaves earlier leads untouched', () => {
  const lead = api.addLead({ name: 'سرنخ دوم', phone: '0933', value: '0' });
  assert.throws(() => api.moveLead(lead.id, 'lost', {}), /دلیل/);
  assert.equal(api.followUpLead(lead.id, '2020-01-01').nextFollowUp, '2020-01-01');
  assert.equal(api.crmOverview().overdue.length, 1);
  assert.throws(() => api.followUpLead(lead.id, '2026-02-30'), /پیگیری/);
  const before = storage.get('hesabyar_business_crm_leads_v1');
  const realSet = global.localStorage.setItem;
  globalThis.__failedOnce = false;
  global.localStorage.setItem = function (k, v) { if (k === 'hesabyar_business_crm_leads_v1' && !globalThis.__failedOnce) { globalThis.__failedOnce = true; throw Error('disk full') }; return realSet.call(this, k, v) };
  assert.throws(() => api.addLead({ name: 'سرنخ سوم', phone: '0944' }), /disk full/);
  global.localStorage.setItem = realSet;
  assert.equal(storage.get('hesabyar_business_crm_leads_v1'), before);
  assert.equal(api.crmLeads().length, 2);
});

test('CRM key is validated in backups and the panel is wired', () => {
  assert.throws(() => global.window.HesabyarBackupValidation.validateStorage({ hesabyar_business_crm_leads_v1: '{"a":1}' }), /باید فهرست باشد/);
  const src = read('business-operations.js');
  assert.match(src, /id="bizLeadForm"/);
  assert.match(src, /\$\('bizLeadForm'\)\.onsubmit/);
});
