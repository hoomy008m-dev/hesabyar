'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const S = require('../subscription-status.js');
const now = Date.parse('2026-12-28T00:00:00Z'), day = 86400000, iso = ms => new Date(ms).toISOString();

test('describes active, trial, grace, expired and missing subscriptions', () => {
  assert.equal(S.describe(null, now).state, 'none');
  const act = S.describe({ status: 'active', has_access: true, period_end: iso(now + 10 * day) }, now);
  assert.deepEqual([act.state, act.daysLeft, act.locked], ['active', 10, false]);
  assert.equal(S.describe({ status: 'trialing', has_access: true, period_end: iso(now + 3 * day) }, now).state, 'trial');
  const grace = S.describe({ status: 'past_due', has_access: true, period_end: iso(now - day), grace_until: iso(now + 2 * day) }, now);
  assert.deepEqual([grace.state, grace.locked, grace.daysLeft], ['grace', false, 2]);
  const exp = S.describe({ status: 'trialing', has_access: false, period_end: iso(now - 5 * day) }, now);
  assert.deepEqual([exp.state, exp.locked], ['expired', true]);
  assert.match(exp.label, /داده‌های شما نگهداری می‌شود/);
});

test('server flag wins: has_access=false never reads as active even with a future date', () => {
  assert.equal(S.describe({ status: 'active', has_access: false, period_end: iso(now + 5 * day) }, now).state, 'expired');
});

test('expired workspaces can still view, export and back up but not use other features', () => {
  const exp = S.describe({ status: 'expired', has_access: false, period_end: iso(now - day) }, now);
  for (const f of ['view', 'export', 'backup']) assert.equal(S.canUse(exp, f), true);
  assert.equal(S.canUse(exp, 'newInvoice'), false);
  assert.equal(S.canUse(null, 'newInvoice'), true);
});

test('wiring: loaded by the bootstrap, precached and syntax-checked; never writes subscriptions', () => {
  const root = path.join(__dirname, '..');
  const src = fs.readFileSync(path.join(root, 'subscription-status.js'), 'utf8');
  assert.doesNotMatch(src, /method:'(PATCH|PUT|DELETE)'|\/rest\/v1\/subscriptions/);
  assert.match(fs.readFileSync(path.join(root, 'vault-bootstrap.js'), 'utf8'), /subscription-status\.js/);
  assert.match(fs.readFileSync(path.join(root, 'sw.js'), 'utf8'), /subscription-status\.js/);
  assert.match(fs.readFileSync(path.join(root, 'package.json'), 'utf8'), /node --check subscription-status\.js/);
});

test('only paid monthly/yearly active plans are offered for purchase, cheapest first', () => {
  const rows = [{ code: 'trial', period: 'trial', price_toman: 0, active: true }, { code: 'y', period: 'yearly', price_toman: 1500, active: true }, { code: 'm', period: 'monthly', price_toman: 150, active: true }, { code: 'off', period: 'monthly', price_toman: 9, active: false }, { code: 'free', period: 'monthly', price_toman: 0, active: true }];
  assert.deepEqual(S.purchasable(rows).map(p => p.code), ['m', 'y']);
  assert.deepEqual(S.purchasable(null), []);
});

test('checkout only starts through the server function and only follows a ZarinPal https URL', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'subscription-status.js'), 'utf8');
  assert.match(src, /functions\/v1\/payment-start/);
  assert.match(src, /\^https:\\\/\\\/payment\\\.zarinpal\\\.com\\\//);
  assert.doesNotMatch(src, /amount/i);
});
