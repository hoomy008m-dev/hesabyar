'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const W = require('../industry-workspaces.js');
const root = path.join(__dirname, '..');
const headings = [...fs.readFileSync(path.join(root, 'business-operations.js'), 'utf8').matchAll(/<h2>([^<]+)<\/h2>/g)].map(m => m[1]).filter(h => !/مدیریت سالن، سفارش و آشپزخانه/.test(h));

test('ten guild workspaces are defined with unique page ids and an "other" fallback', () => {
  assert.deepEqual([...W.KEYS].sort(), ['apparel', 'autoparts', 'clinic', 'education', 'manufacturing', 'mobile', 'retail', 'services', 'supermarket', 'watch']);
  for (const k of W.KEYS) {
    const ids = W.pagesFor(k).map(p => p.id);
    assert.equal(new Set(ids).size, ids.length, k);
    assert.equal(ids.at(-1), 'other');
    assert.ok(ids.length >= 6, k);
  }
  assert.equal(W.classify('restaurant', 'x'), null);
});

test('each industry puts its own module panel on a dedicated page', () => {
  assert.equal(W.classify('clinic', 'درمانی · نوبت‌دهی و صورتحساب'), 'appointments');
  assert.equal(W.classify('education', 'آموزشی · دوره و شهریه'), 'courses');
  assert.equal(W.classify('manufacturing', 'تولید پیشرفته · ظرفیت و کیفیت'), 'production');
  assert.equal(W.classify('services', 'خدماتی · سفارش کار'), 'work');
  assert.equal(W.classify('retail', 'شیفت صندوق و گزارش Z'), 'sale');
});


test('switching industries reclassifies the same panel instead of retaining a stale page assignment', () => {
  const heading = 'CRM و پیگیری مشتریان';
  assert.equal(W.classify('retail', heading), 'distribution');
  assert.equal(W.classify('services', heading), 'crm');
  const source = fs.readFileSync(path.join(root, 'industry-workspaces.js'), 'utf8');
  assert.match(source, /el\.dataset\.guildPage\s*=\s*classify\(kind,headingOf\(el\)\)/);
  const mode = fs.readFileSync(path.join(root, 'industry-mode.js'), 'utf8');
  assert.match(mode, /HesabyarGuildWorkspaces\?\.refresh\?\.\(\)/);
  // Home KPI rendering must be idempotent under the subtree MutationObserver.
  assert.match(source, /home\.dataset\.kpiSignature===signature/);
});

test('every real business panel heading is claimed by a page in every industry (no silent drift)', () => {
  assert.ok(headings.length >= 20);
  for (const k of W.KEYS) {
    const other = headings.filter(h => W.classify(k, h) === 'other');
    // a panel unrelated to an industry may live under "other"; the core flows must never be there
    for (const h of other) assert.doesNotMatch(h, /ثبت فاکتور|خزانه|گزارش‌های مالی|کارکنان|تعریف طرف حساب|مانده اشخاص/, k + ': ' + h);
  }
});

test('profiles accept guild keys, everything else stays rejected', () => {
  const src = fs.readFileSync(path.join(root, 'industry-profile.js'), 'utf8');
  const store = new Map(), g = { localStorage: { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, v), removeItem: k => store.delete(k) } };
  new Function('window', 'globalThis', src.replace(/\}\)\(typeof window.*$/s, '})(window);'))(g, g);
  const api = g.HesabyarIndustryProfile;
  for (const k of W.KEYS) { api.set(k); assert.equal(api.get().profile, k); assert.equal(api.isRestaurant(), false); }
  assert.throws(() => api.set('bakery'), /نوع پنل/);
});

test('wiring: loaded after business-operations, precached, syntax-checked', () => {
  const vb = fs.readFileSync(path.join(root, 'vault-bootstrap.js'), 'utf8'), sw = fs.readFileSync(path.join(root, 'sw.js'), 'utf8'), pkg = fs.readFileSync(path.join(root, 'package.json'), 'utf8');
  assert.ok(vb.indexOf("loadScript('./business-operations.js')") < vb.indexOf("loadScript('./industry-profile.js')"));
  assert.ok(vb.indexOf("loadScript('./industry-profile.js')") < vb.indexOf("loadScript('./industry-mode.js')"));
  assert.ok(vb.indexOf("loadScript('./industry-mode.js')") < vb.indexOf("loadScript('./industry-workspaces.js')"));
  assert.ok(sw.includes("'./industry-workspaces.js'"));
  assert.ok(pkg.includes('node --check industry-workspaces.js'));
  assert.match(fs.readFileSync(path.join(root, 'industry-workspaces.js'), 'utf8'), /businessKpiSnapshot\s*&&\s*b\.businessKpiSnapshot\(today\)/);
});

test('every guild opens on a home page with industry KPIs computed from module data', () => {
  for (const k of W.KEYS) assert.equal(W.pagesFor(k)[0].id, 'home', k);
  const today = '2026-12-28';
  const clinic = W.kpis('clinic', { today, clinic: { providers: [{}, {}], appointments: [{ date: today, status: 'booked' }, { date: today, status: 'cancelled' }, { date: '2026-12-30', status: 'booked' }] } });
  assert.deepEqual(clinic.map(x => x.value), [1, 1, 2, 2]);
  const edu = W.kpis('education', { edu: { status: { outstanding: 500, overdue: 200 }, courses: [{}], enrollments: [{ status: 'active' }, { status: 'cancelled' }] } });
  assert.deepEqual(edu.map(x => x.value), [1, 1, 500, 200]);
  const svc = W.kpis('services', { crm: { summary: { openCount: 3, weightedValue: 900 }, overdue: [{}] }, workOrders: [{ status: 'open' }, { status: 'done' }, { status: 'in_progress' }], contracts: [{}] });
  assert.deepEqual(svc.map(x => x.value), [3, 900, 1, 2, 1]);
  const retail = W.kpis('retail', { stock: { goods: [{}, {}], stockLevels: [{ reorderNeeded: true }, { reorderNeeded: false }], supplierBalances: [{ payable: 10 }, { payable: 5 }] } });
  assert.deepEqual(retail.map(x => x.value), [0, 0, 0, 0, 1, 2, 15]);
  const r2 = W.kpis('retail', { biz: { salesToday: 50, salesMonth: 700, invoicesToday: 2, receivable: 9 } });
  assert.deepEqual(r2.slice(0, 4).map(x => x.value), [50, 700, 2, 9]);
  const m = W.kpis('manufacturing', { biz: { production: { scheduled: 4, late: 1, unscheduled: 2 }, receivable: 5 } });
  assert.deepEqual(m.slice(0, 4).map(x => x.value), [4, 1, 2, 5]);
  assert.deepEqual(W.kpis('clinic', undefined).map(x => x.value), [0, 0, 0, 0]);
  assert.deepEqual(W.kpis('restaurant', {}), []);
});

test('new guilds get their own panels (variants, serials) and share the drift guard', () => {
  assert.equal(W.classify('apparel', 'پوشاک · تنوع کالا (سایز و رنگ)'), 'variants');
  for (const k of ['retail', 'watch', 'mobile', 'autoparts']) assert.equal(W.classify(k, 'ردیابی سریال و سابقه کالا'), 'serial', k);
  const fs = require('node:fs'), root = require('node:path').join(__dirname, '..');
  const profile = fs.readFileSync(root + '/industry-profile.js', 'utf8');
  const mode = fs.readFileSync(root + '/industry-mode.js', 'utf8');
  const acct = fs.readFileSync(root + '/account.js', 'utf8');
  const mig = fs.readFileSync(root + '/supabase/migrations/202612280003_more_industry_keys.sql', 'utf8');
  for (const k of W.KEYS) {
    assert.ok(profile.includes("'" + k + "'"), 'profile ' + k);
    assert.ok(mode.includes('data-profile="' + k + '"'), 'mode ' + k);
    assert.ok(acct.includes(k), 'account ' + k);
    assert.ok(mig.includes("'" + k + "'"), 'migration ' + k);
  }
  const boot = fs.readFileSync(root + '/vault-bootstrap.js', 'utf8');
  assert.ok(boot.indexOf('apparel-variants.js') < boot.indexOf('business-operations.js'));
  assert.ok(fs.readFileSync(root + '/sw.js', 'utf8').includes('./apparel-variants.js'));
});

test('each guild gets its own hamburger drawer group instead of a top tab bar', () => {
  const src = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'industry-workspaces.js'), 'utf8');
  assert.ok(src.includes("DRAWER_ID='hesabyar-guild-drawer-group'"));
  assert.ok(src.includes("'html[data-hesabyar-guild] #'+BAR_ID+'{display:none!important}'"));
  assert.ok(src.includes("installDrawer(sec,kind,pages,current)"));
  assert.ok(src.includes("dropDrawer()"));
});

test('guild modes hide unrelated drawer entries, the restaurant group and the personal dashboard shortcuts', () => {
  const src = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'industry-workspaces.js'), 'utf8');
  assert.ok(src.includes("const GP='html:is('"));
  assert.ok(src.includes('.restaurant-drawer-group'));
  assert.ok(src.includes('#mobileNav'));
  assert.ok(src.includes("showPage('businessSection')"));
  for (const k of ['accountingSection', 'reportsSection', 'backupSection']) assert.ok(src.includes('[data-target="' + k + '"]'), k);
});

test('sales commission has a dedicated workspace in sales-oriented industries and is excluded from clinic/education', () => {
  for (const k of ['retail','manufacturing','services','apparel','watch','mobile','supermarket','autoparts']) assert.equal(W.classify(k, 'پورسانت فروشندگان'), 'commission', k);
  assert.notEqual(W.classify('clinic', 'پورسانت فروشندگان'), 'commission');
  assert.notEqual(W.classify('education', 'پورسانت فروشندگان'), 'commission');
});
