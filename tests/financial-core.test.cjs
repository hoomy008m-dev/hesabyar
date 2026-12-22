'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.resolve(__dirname, '..');
const read = (name) => fs.readFileSync(path.join(root, name), 'utf8');
const core = read('app-core.js');

function extractFunction(source, name) {
  const marker = new RegExp('function\\s+' + name + '\\s*\\(');
  const match = marker.exec(source);
  assert.ok(match, 'function ' + name + ' must exist');
  const start = match.index;
  const open = source.indexOf('{', match.index);
  let depth = 0, quote = null, escaped = false, lineComment = false, blockComment = false;
  for (let i = open; i < source.length; i++) {
    const ch = source[i], next = source[i + 1];
    if (lineComment) { if (ch === '\n') lineComment = false; continue; }
    if (blockComment) { if (ch === '*' && next === '/') { blockComment = false; i++; } continue; }
    if (quote) {
      if (escaped) { escaped = false; continue; }
      if (ch === '\\') { escaped = true; continue; }
      if (ch === quote) quote = null;
      continue;
    }
    if (ch === '/' && next === '/') { lineComment = true; i++; continue; }
    if (ch === '/' && next === '*') { blockComment = true; i++; continue; }
    if (ch === "'" || ch === '"' || ch === '`') { quote = ch; continue; }
    if (ch === '{') depth++;
    if (ch === '}' && --depth === 0) return source.slice(start, i + 1);
  }
  throw new Error('Unclosed function ' + name);
}

function addMonth(iso, months = 1, anchorDate = iso) {
  const d = new Date(iso + 'T12:00:00');
  const anchor = new Date(anchorDate + 'T12:00:00');
  const day = anchor.getDate();
  d.setDate(1);
  d.setMonth(d.getMonth() + months);
  const last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  d.setDate(Math.min(day, last));
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}

const rateFn = extractFunction(core, 'loanRateMonthly');
const installmentFn = extractFunction(core, 'loanInstallment');
const scheduleFn = extractFunction(core, 'loanSchedule');
const outstandingFn = extractFunction(core, 'loanOutstanding');
const loanSafeIntegerSumFn = extractFunction(core, 'safeIntegerSum');
const loanSafeSignedIntegerSumFn = extractFunction(core, 'safeSignedIntegerSum');
const categoryMatch = core.match(/function validCategoryName\(value\)\{[^\n]+\}/);
assert.ok(categoryMatch, 'function validCategoryName must exist');
const categoryFn = categoryMatch[0];
const loanApi = new Function('addMonth', 'todayIso', loanSafeIntegerSumFn + ';' + loanSafeSignedIntegerSumFn + ';' + rateFn + ';' + installmentFn + ';' + scheduleFn + ';' + outstandingFn + ';return {loanRateMonthly,loanInstallment,loanSchedule,loanOutstanding};')(addMonth, () => '2026-12-13');
const validCategoryName = new Function(categoryFn + ';return validCategoryName;')();
const calendarSource = read('financial-calendar.js');
const calendarValidatorStart = calendarSource.indexOf('const valid=s=>');
const calendarValidatorEnd = calendarSource.indexOf('\n', calendarValidatorStart);
assert.ok(calendarValidatorStart >= 0 && calendarValidatorEnd > calendarValidatorStart, 'financial calendar ISO date validator must exist');
const calendarValidator = calendarSource.slice(calendarValidatorStart, calendarValidatorEnd);
const isValidCalendarDate = new Function('s', calendarValidator + ';return valid(s);');

test('financial calendar: rejects normalized impossible dates and accepts leap days', () => {
  assert.equal(isValidCalendarDate('2024-02-29'), true);
  assert.equal(isValidCalendarDate('2025-02-29'), false);
  assert.equal(isValidCalendarDate('2026-02-31'), false);
  assert.equal(isValidCalendarDate('2026-13-01'), false);
  assert.equal(isValidCalendarDate('2026-04-00'), false);
  assert.equal(isValidCalendarDate('26-04-12'), false);
});


function loan(overrides = {}) {
  return { id: 1, direction: 'borrowed', principal: 12000000, annualRate: 18, months: 12, startDate: '2026-01-31', interestMethod: 'reducing', payments: [], prepayments: [], ...overrides };
}

test('financial core: loan payment and prepayment identities are collision-safe across nested financial records', () => {
  const allocator = extractFunction(core, 'nextRecordId');
  const helper = extractFunction(core, 'nextFinancialRecordId');
  const allocate = new Function('items', 'loans', 'Date', allocator + ';' + helper + ';return nextFinancialRecordId;')(
    [{ id: 1700000000000 }, { id: 1700000000001 }],
    [{ id: 1700000000002, payments: [{ id: 1700000000003 }], prepayments: [{ id: 1700000000004 }] }],
    { now: () => 1700000000000 }
  );
  assert.equal(allocate(), 1700000000005);
  assert.ok(core.includes('payments:[...(x.payments||[]),payment]'));
  assert.ok(core.includes('prepayments:[...(x.prepayments||[]),{id:nextFinancialRecordId()'));
  assert.ok(core.includes('const nextItems=[...items,...additions]'));
  assert.ok(core.includes("type:l.direction==='borrowed'?'expense':'income'"));
  const accounting = read('app-security.js');
  assert.ok(accounting.includes("loan-payment:'+esc(l.id)+':'+esc(p.id==null?index:p.id)"));
});

test('accounting history: future-dated asset and liability values are excluded from current-period journal generation', () => {
  const security = read('app-security.js');
  const dateValidator = extractFunction(security, 'accountingValidIsoDate');
  const helper = extractFunction(security, 'accountingEffectiveHistory');
  const effective = new Function('todayIso', dateValidator + ';' + helper + ';return accountingEffectiveHistory;')(() => '2026-12-14');
  const history = [
    { date: '2026-12-01', value: 100 },
    { date: '2027-01-01', value: 250 },
    { date: '2026-12-10', value: 150 }
  ];
  assert.deepEqual(effective(history, '2026-12-14'), [
    { date: '2026-12-01', value: 100 },
    { date: '2026-12-10', value: 150 }
  ]);
  assert.deepEqual(effective([{ date: '2027-01-01', value: 250 }], '2026-12-14'), []);
  const sync = extractFunction(security, 'syncAccountingSourcesInternal');
  assert.ok(sync.includes('accountingEffectiveHistory(a.history,assetAsOf)'));
  assert.ok(sync.includes('accountingEffectiveHistory(l.history,asOf)'));
  assert.ok(sync.includes('const asOf=todayIso()'));
});

test('accounting history: malformed history rows are rejected instead of silently discarded', () => {
  const security = read('app-security.js');
  const validator = extractFunction(security, 'accountingValidIsoDate');
  const normalize = extractFunction(security, 'accountingNormalizeHistory');
  const normalizeHistory = new Function('todayIso', validator + ';' + normalize + ';return accountingNormalizeHistory;')(() => '2026-12-15');
  const valid = normalizeHistory([{ date: '2026-12-10', value: '150', note: 'ثبت' }], '2026-12-01', 100, 'دارایی');
  assert.deepEqual(valid, [{ date: '2026-12-10', value: 150, note: 'ثبت' }]);
  assert.deepEqual(normalizeHistory([], '2026-12-01', 100), [{ date: '2026-12-01', value: 100, note: 'ثبت اولیه' }]);
  assert.throws(() => normalizeHistory([{ date: '2026-02-31', value: 100 }], '2026-12-01', 100), /(سابقه قبلی حفظ شد|همگام‌سازی متوقف شد)/);
  assert.throws(() => normalizeHistory([{ date: '2026-12-10', value: 1.5 }], '2026-12-01', 100), /(سابقه قبلی حفظ شد|همگام‌سازی متوقف شد)/);
  assert.throws(() => normalizeHistory([{ date: '2026-12-10', value: -1 }], '2026-12-01', 100), /(سابقه قبلی حفظ شد|همگام‌سازی متوقف شد)/);
});

test('accounting history: future-dated value is not posted early and validated history is persisted', () => {
  const security = read('app-security.js');
  const dateValidator = extractFunction(security, 'accountingValidIsoDate');
  const historyHelper = extractFunction(security, 'accountingEffectiveHistory');
  const helper = extractFunction(security, 'accountingCurrentValue');
  const currentValue = new Function('todayIso', dateValidator + ';' + historyHelper + ';' + helper + ';return accountingCurrentValue;')(() => '2026-12-14');
  const history = [
    { date: '2026-12-01', value: 100 },
    { date: '2026-12-10', value: 150 },
    { date: '2027-01-01', value: 250 }
  ];
  assert.equal(currentValue(250, history, '2026-12-14'), 150);
  assert.equal(currentValue(300, history.slice(0, 2), '2026-12-14'), 300);
  const sync = extractFunction(security, 'syncAccountingSourcesInternal');
  assert.ok(sync.includes('accountingCurrentValue(a.value,a.history,assetAsOf)'));
  assert.ok(sync.includes('accountingCurrentValue(l.value,l.history,asOf)'));
  assert.ok(sync.includes("accountingNormalizeHistory(a.history,a.createdAt,a.value,'دارایی '"));
  assert.ok(sync.includes("accountingNormalizeHistory(l.history,l.createdAt,l.value,'بدهی بلندمدت '"));
});

test('financial core: future-dated principal prepayments do not alter the current loan schedule', () => {
  const l = loan({
    principal: 12000000,
    annualRate: 0,
    months: 12,
    prepayments: [{ id: 2, date: '2027-01-15', amount: 3000000, afterNumber: 0 }]
  });
  const current = loanApi.loanSchedule(l, '2026-12-14');
  const afterPaymentDate = loanApi.loanSchedule(l, '2027-01-15');
  assert.equal(current[0].opening, 12000000);
  assert.equal(current[0].extraPrincipal, 0);
  assert.equal(afterPaymentDate[0].opening, 9000000);
  assert.equal(afterPaymentDate[0].extraPrincipal, 3000000);
});

test('financial calendar: loan schedule uses the calendar end date as its effective cutoff', () => {
  const calendar = core.slice(core.indexOf('function renderFinanceCalendar()'), core.indexOf('function renderAssets()', core.indexOf('function renderFinanceCalendar()')));
  assert.ok(calendar.includes('const schedule=loanSchedule(l,endIso)'), 'calendar must use its end date as the loan schedule cutoff');
  assert.ok(!calendar.includes('const schedule=loanSchedule(l);'), 'calendar must not use the current-date default cutoff');
});

test('financial core: future-dated installment payments do not alter an earlier schedule', () => {
  const l = loan({
    principal: 12000000,
    annualRate: 0,
    months: 12,
    payments: [{ id: 3, number: 1, date: '2027-01-15', principal: 1000000, interest: 0, amount: 1000000 }]
  });
  const current = loanApi.loanSchedule(l, '2026-12-14');
  const afterPaymentDate = loanApi.loanSchedule(l, '2027-01-15');
  assert.equal(current[0].paidAmount, 0);
  assert.equal(current[0].paid, false);
  assert.equal(afterPaymentDate[0].paidAmount, 1000000);
  assert.equal(afterPaymentDate[0].paid, true);
});

test('financial core: loan installment is finite and non-negative for valid inputs', () => {
  for (const method of ['flat', 'reducing']) {
    for (const rate of [0, 1, 12, 18, 36, 100]) {
      const l = loan({ interestMethod: method, annualRate: rate });
      const value = loanApi.loanInstallment(l);
      assert.ok(Number.isFinite(value) && value >= 0, method + ' at ' + rate + '%');
    }
  }
});

test('financial core: schedules preserve installment count, order and non-negative balances', () => {
  for (const method of ['flat', 'reducing']) {
    for (const months of [1, 2, 6, 12, 24, 60, 120]) {
      const l = loan({ interestMethod: method, months, annualRate: 0 });
      const rows = loanApi.loanSchedule(l);
      assert.equal(rows.length, months);
      assert.deepEqual(rows.map(x => x.number), Array.from({length: months}, (_, i) => i + 1));
      for (const row of rows) {
        for (const key of ['opening', 'interest', 'principal', 'total', 'closing', 'remainingDue']) {
          assert.ok(Number.isFinite(row[key]) && row[key] >= 0, key + ' must be non-negative');
        }
        assert.equal(row.total, row.principal + row.interest);
        assert.ok(row.principal <= row.opening);
        assert.ok(row.closing <= row.opening);
      }
      assert.equal(rows.at(-1).closing, 0);
    }
  }
});

test('financial core: zero-interest schedule amortizes principal exactly', () => {
  const l = loan({ principal: 1000000, annualRate: 0, months: 10 });
  const rows = loanApi.loanSchedule(l);
  assert.equal(rows.reduce((sum, row) => sum + row.principal, 0), 1000000);
  assert.ok(rows.every(row => row.interest === 0));
});

test('financial core: prepayment never creates a negative principal balance', () => {
  const l = loan({ principal: 5000000, months: 12, prepayments: [{ id: 2, date: '2026-03-01', amount: 1500000, afterNumber: 2 }] });
  const rows = loanApi.loanSchedule(l);
  assert.ok(rows.length > 0 && rows.length <= 12);
  assert.ok(rows.every(row => row.opening >= 0 && row.closing >= 0 && row.extraPrincipal >= 0));
  assert.equal(rows[2].extraPrincipal, 1500000);
});

test('financial core: partial installment payment keeps an outstanding amount', () => {
  const base = loan();
  const first = loanApi.loanSchedule(base)[0];
  const partial = Math.max(1, Math.floor(first.total / 2));
  const interest = Math.min(partial, first.interest);
  base.payments = [{ number: 1, date: '2026-02-28', amount: partial, principal: partial - interest, interest }];
  const row = loanApi.loanSchedule(base)[0];
  assert.equal(row.paidAmount, partial);
  assert.equal(row.paid, false);
  assert.equal(row.remainingDue, first.total - partial);
  assert.ok(row.closing >= 0);
});

test('financial core: outstanding principal respects payment dates and settlement dates', () => {
  const l = loan({ principal: 10000000, prepayments: [{ date: '2026-12-01', amount: 1000000 }], payments: [{ date: '2026-12-02', principal: 2000000 }] });
  assert.equal(loanApi.loanOutstanding(l, '2026-11-30'), 10000000);
  assert.equal(loanApi.loanOutstanding(l, '2026-12-03'), 7000000);
  l.settlement = { date: '2026-12-05', principal: 7000000 };
  assert.equal(loanApi.loanOutstanding(l, '2026-12-04'), 7000000);
  assert.equal(loanApi.loanOutstanding(l, '2026-12-05'), 0);
});

test('category validation rejects empty, numeric-only and overlong names', () => {
  assert.equal(validCategoryName(''), false);
  assert.equal(validCategoryName('۱۲۳'), false);
  assert.equal(validCategoryName('123'), false);
  assert.equal(validCategoryName('خوراک'), true);
  assert.equal(validCategoryName('Food 2'), true);
  assert.equal(validCategoryName('الف'.repeat(31)), false);
});

test('net worth trend renderer and encrypted daily history key are present', () => {
  assert.ok(core.includes('function renderNetWorthTrend()'));
  assert.ok(core.includes("NET_WORTH_HISTORY_KEY='hesabyar_networth_history_v1'"));
  assert.ok(core.includes('localStorage.setItem(NET_WORTH_HISTORY_KEY'));
});

test('application JavaScript files parse without syntax errors', () => {
  const files = fs.readdirSync(root).filter(name => name.endsWith('.js'));
  assert.ok(files.length >= 5);
  for (const file of files) {
    const source = read(file);
    assert.doesNotThrow(() => new vm.Script(source, { filename: file }), file);
  }
});

test('HTML has unique IDs, balanced CSS and reduced-motion support', () => {
  const html = read('index.html');
  const ids = [...html.matchAll(/\bid=["']([^"']+)["']/g)].map(match => match[1]);
  assert.equal(new Set(ids).size, ids.length, 'duplicate HTML IDs found');
  const styles = [...html.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi)].map(match => match[1]);
  assert.ok(styles.length > 0, 'inline CSS must exist');
  for (const css of styles) {
    let depth = 0;
    for (const char of css) { if (char === '{') depth++; if (char === '}') depth--; assert.ok(depth >= 0, 'CSS closes before opening'); }
    assert.equal(depth, 0, 'unbalanced CSS braces');
  }
  assert.match(html, /prefers-reduced-motion\s*:\s*reduce/i);
});

test('service worker cache version is explicit and includes every app runtime module', () => {
  const sw = read('sw.js');
  assert.match(sw, /const C=['"]hesabyar-pwa-v\d+['"]/);
  for (const file of ['app-core.js', 'app-security.js', 'crypto-backup.js', 'vault-bootstrap.js', 'enhancements.js', 'financial-intelligence.js', 'financial-calendar.js']) {
    assert.ok(sw.includes('./' + file), 'service worker precache missing ' + file);
  }
});


const intelligence = read('financial-intelligence.js');
const goalStatsFn = extractFunction(intelligence, 'goalStats');
const goalSafeSumFn = extractFunction(intelligence, 'safeSum');
const goalStats = new Function(goalSafeSumFn + ';' + goalStatsFn + ';return goalStats;')();

test('financial intelligence: savings goals report accurate progress and ignore malformed rows', () => {
  const result = goalStats([
    { title: 'سفر', target: 1000000, saved: 250000 },
    { title: 'خرید', target: 500000, saved: 600000 },
    { title: 'مبلغ نامعتبر', target: 0, saved: 0 },
    { title: 'داده ناقص', target: 200000 }
  ]);
  assert.equal(result.rows.length, 2);
  assert.equal(result.target, 1500000);
  assert.equal(result.saved, 850000);
  assert.equal(result.remaining, 650000);
  assert.equal(result.percent, 57);
  assert.equal(result.completed, 1);
  assert.equal(result.rows[1].percent, 100);
  assert.equal(result.rows[1].remaining, 0);
});

test('financial intelligence: empty or malformed savings goals return a safe zero state', () => {
  assert.deepEqual(goalStats([]), { rows: [], target: 0, saved: 0, remaining: 0, percent: 0, completed: 0 });
  assert.deepEqual(goalStats(null), { rows: [], target: 0, saved: 0, remaining: 0, percent: 0, completed: 0 });
});

const persistenceSource = read('app-core.js');
const persistenceFunctions = [
  extractFunction(persistenceSource, 'cloneFinancialValue'),
  extractFunction(persistenceSource, 'captureFinancialMemory'),
  extractFunction(persistenceSource, 'restoreFinancialMemory'),
  extractFunction(persistenceSource, 'rollbackPendingAccountingBatch'),
  extractFunction(persistenceSource, 'persistJsonBatch')
].join('\n');
test('financial batch rollback restores every changed store and in-memory collection', () => {
  const keys = {
    KEY:'items',CATKEY:'categories',REMKEY:'reminders',BUDKEY:'budgets',GOALKEY:'goals',
    CHECKKEY:'checks',LOANKEY:'loans',ACCKEY:'accounts',TRANSFERKEY:'transfers',DEBTKEY:'debts',
    RECURKEY:'recurring',ASSETKEY:'assets',LIABILITYKEY:'liabilities',CHARTKEY:'chart',
    JOURNALKEY:'journal',OPENKEY:'opening',OPEN_DATE_KEY:'openingDates'
  };
  const initial = {
    items:[{id:1}],categories:['food'],reminders:[{id:10}],budgets:[{id:11}],goals:[{id:12}],
    checks:[{id:2}],loans:[{id:3}],accounts:['cash'],transfers:[{id:4}],debts:[{id:5}],
    recurring:[{id:6}],assets:[{id:7}],liabilities:[{id:8}],chartAccounts:[{code:'1001'}],
    journalEntries:[{id:9}],openingBalances:{cash:100},openingDates:{cash:'2026-01-01'}
  };
  const fieldForKey = {
    items:'items',categories:'categories',reminders:'reminders',budgets:'budgets',goals:'goals',
    checks:'checks',loans:'loans',accounts:'accounts',transfers:'transfers',debts:'debts',
    recurring:'recurring',assets:'assets',liabilities:'liabilities',chart:'chartAccounts',
    journal:'journalEntries',opening:'openingBalances',openingDates:'openingDates'
  };
  const storage = new Map(Object.entries(keys).map(([field,key])=>[key,JSON.stringify(initial[fieldForKey[key]])]));
  const localStorage = {
    getItem(key){return storage.has(key)?storage.get(key):null;},
    setItem(key,value){storage.set(key,String(value));},
    removeItem(key){storage.delete(key);}
  };
  const names = [
    'items','categories','reminders','budgets','goals','checks','loans','accounts','transfers','debts',
    'recurring','assets','liabilities','chartAccounts','journalEntries','openingBalances','openingDates'
  ];
  const values = names.map(name=>initial[name]);
  const params = [
    'KEY','CATKEY','REMKEY','BUDKEY','GOALKEY','CHECKKEY','LOANKEY','ACCKEY','TRANSFERKEY','DEBTKEY',
    'RECURKEY','ASSETKEY','LIABILITYKEY','CHARTKEY','JOURNALKEY','OPENKEY','OPEN_DATE_KEY',
    ...names,'localStorage','setTimeout','alert','console'
  ];
  const mutate = names.map(name=>name+'='+({
    items:'[{id:101}]',categories:"['new-category']",reminders:'[{id:110}]',budgets:'[{id:111}]',goals:'[{id:112}]',
    checks:'[{id:102}]',loans:'[{id:103}]',accounts:"['renamed']",transfers:'[{id:104}]',debts:'[{id:105}]',
    recurring:'[{id:106}]',assets:'[{id:107}]',liabilities:'[{id:108}]',chartAccounts:"[{code:'9999'}]",
    journalEntries:'[{id:109}]',openingBalances:"{renamed:999}",openingDates:"{renamed:'2026-12-01'}"
  })[name]).join(';');
  const snapshot = 'return {'+names.map(name=>name+':'+name).join(',')+'}';
  const factory = new Function(...params,
    'let pendingAccountingBatch=null;'+persistenceFunctions+
    ';return {persistJsonBatch,rollbackPendingAccountingBatch,mutate(){'+mutate+'},snapshot(){'+snapshot+'}};'
  );
  const api = factory(...Object.values(keys),...values,localStorage,()=>{},()=>{},console);
  api.persistJsonBatch([[keys.KEY,[{id:101}]],[keys.LOANKEY,[{id:103}]],[keys.JOURNALKEY,[{id:109}]]]);
  api.mutate();
  assert.equal(api.rollbackPendingAccountingBatch(),true);
  assert.deepEqual(api.snapshot(),initial);
  assert.equal(localStorage.getItem(keys.KEY),JSON.stringify(initial.items));
  assert.equal(localStorage.getItem(keys.LOANKEY),JSON.stringify(initial.loans));
  assert.equal(localStorage.getItem(keys.JOURNALKEY),JSON.stringify(initial.journalEntries));
});


const balanceFunctions = extractFunction(core, 'moneyValue') + ';' + extractFunction(core, 'safeIntegerSum') + ';' + extractFunction(core, 'safeSignedIntegerSum') + ';' + extractFunction(core, 'loanOutstanding') + ';' + extractFunction(core, 'loanCashForAccount') + ';' + extractFunction(core, 'accountBalance');
function makeBalanceApi(data) {
  const items=data.items||[],transfers=data.transfers||[],loans=data.loans||[],openingBalances=data.openingBalances||{},openingDates=data.openingDates||{};
  const accounts=data.accounts||[...new Set([...Object.keys(openingBalances),...items.map(x=>x.account||'نقدی'),...transfers.flatMap(x=>[x.from,x.to]),...loans.map(x=>x.account)].filter(Boolean))];
  return new Function('items','transfers','loans','openingBalances','openingDates','todayIso','accounts',
    balanceFunctions + ';return {accountBalance,loanCashForAccount};')(
      items, transfers, loans, openingBalances, openingDates, () => data.todayIso || '2026-12-13', accounts
    );
}

function reconcileGeneratedJournal(data) {
  const security=read('app-security.js');
  const sync=extractFunction(security,'syncAccountingSourcesInternal');
  const chartAccounts=[],stored=new Map();
  const ensure=(sourceKey,name,type,base)=>{
    const found=chartAccounts.find(account=>account.sourceKey===sourceKey);
    if(found)return found.code;
    let code=String(base);
    while(chartAccounts.some(account=>String(account.code)===code))code=String(Number(code)+1);
    chartAccounts.push({code,name,type,sourceKey});
    return code;
  };
  const storage={
    getItem(key){return stored.has(key)?stored.get(key):null},
    setItem(key,value){stored.set(key,String(value))}
  };
  const journalEntries=[];
  const syncAccountingSourcesInternal=new Function(
    'chartAccounts','journalEntries','items','transfers','openingBalances','openingDates','debts','accounts','loans','assets','liabilities',
    'todayIso','accountingValidIsoDate','accountingValidateBalanceRecords','accountingGeneratedVoucherId','accountingCashCode','accountingSystemCode','accountingCategoryCode',
    'journalTotal','journalSignedTotal','loanOutstanding','esc','localStorage','ASSETKEY','LIABILITYKEY','DEBTKEY','OPEN_DATE_KEY','JOURNALKEY','CHARTKEY','accountingAssertGeneratedPeriodsOpen','console',
    sync+';syncAccountingSourcesInternal();return {journalEntries,chartAccounts};'
  )(
    chartAccounts,journalEntries,data.items||[],data.transfers||[],data.openingBalances||{},data.openingDates||{},data.debts||[],
    data.accounts||['cash'],data.loans||[],[],[],()=>data.todayIso||'2026-12-15',
    new Function(extractFunction(security,'accountingValidIsoDate')+';return accountingValidIsoDate;')(),
    new Function(extractFunction(security,'accountingValidateBalanceRecords')+';return accountingValidateBalanceRecords;')(),
    new Function(extractFunction(security,'accountingGeneratedVoucherId')+';return accountingGeneratedVoucherId;')(),
    name=>ensure('cash:'+name,'نقد و بانک · '+name,'asset',name==='نقدی'?1001:1010),
    (key,name,type,base)=>ensure(key,name,type,base),
    (type,category)=>ensure('category:'+type+':'+category,category,type==='income'?'revenue':'expense',type==='income'?4200:5200),
    new Function(extractFunction(security,'journalTotal')+';return journalTotal;')(),
    new Function(extractFunction(security,'journalSignedTotal')+';return journalSignedTotal;')(),
    ()=>0,value=>String(value),storage,'assets','liabilities','debts','opening-dates','journal','chart',()=>true,console
  );
  const journalTotal=new Function(extractFunction(security,'journalTotal')+';return journalTotal;')();
  const journalSignedTotal=new Function(extractFunction(security,'journalSignedTotal')+';return journalSignedTotal;')();
  const movements=new Function(
    'journalEntries','chartAccounts','journalSignedTotal',
    extractFunction(security,'fsAccountMovements')+';return fsAccountMovements;'
  )(syncAccountingSourcesInternal.journalEntries,syncAccountingSourcesInternal.chartAccounts,journalSignedTotal);
  const balance=makeBalanceApi(data);
  const reconciliation=new Function(
    'journalEntries','accounts','chartAccounts','journalTotal','journalSignedTotal','fsAccountMovements','accountBalance',
    'openingBalances','openingDates','fsValidIsoDate',
    extractFunction(security,'fsReconciliation')+';return fsReconciliation;'
  )(
    syncAccountingSourcesInternal.journalEntries,data.accounts||['cash'],syncAccountingSourcesInternal.chartAccounts,journalTotal,journalSignedTotal,
    movements,balance.accountBalance,data.openingBalances||{},data.openingDates||{},
    new Function(extractFunction(security,'fsValidIsoDate')+';return fsValidIsoDate;')()
  );
  return {
    journalEntries:syncAccountingSourcesInternal.journalEntries,
    chartAccounts:syncAccountingSourcesInternal.chartAccounts,
    reconciliation:reconciliation(data.todayIso||'2026-12-15')
  };
}

test('account balance: string amounts are added numerically, not concatenated', () => {
  const api = makeBalanceApi({
    openingBalances: { cash: '500' }, openingDates: { cash: '2026-01-01' },
    items: [
      { account: 'cash', type: 'income', amount: '1000', date: '2026-12-01' },
      { account: 'cash', type: 'expense', amount: '250', date: '2026-12-02' }
    ]
  });
  assert.equal(api.accountBalance('cash'), 1250);
});

test('account balance: transfers affect only source and destination and ignore future entries', () => {
  const api = makeBalanceApi({
    openingBalances: { cash: 1000, bank: 200 }, openingDates: { cash: '2026-01-01', bank: '2026-01-01' },
    transfers: [
      { from: 'cash', to: 'bank', amount: '300', date: '2026-12-01' },
      { from: 'cash', to: 'bank', amount: 900, date: '2026-12-20' }
    ]
  });
  assert.equal(api.accountBalance('cash'), 700);
  assert.equal(api.accountBalance('bank'), 500);
});

test('account balance: loan principal and repayments are counted once with correct direction', () => {
  const api = makeBalanceApi({ loans: [
    { account: 'cash', direction: 'borrowed', principal: '1000', startDate: '2026-12-01',
      payments: [{ date: '2026-12-05', principal: '200' }], prepayments: [], settlement: null },
    { account: 'bank', direction: 'lent', principal: 500, startDate: '2026-12-01',
      payments: [{ date: '2026-12-05', principal: 100 }], prepayments: [], settlement: null }
  ]});
  assert.equal(api.accountBalance('cash'), 800);
  assert.equal(api.accountBalance('bank'), -400);
});

test('account balance: invalid legacy amount fails closed instead of poisoning the total', () => {
  const api = makeBalanceApi({ items: [
    { account: 'cash', type: 'income', amount: 'not-a-number', date: '2026-12-01' },
    { account: 'cash', type: 'income', amount: '250', date: '2026-12-02' }
  ]});
  assert.equal(api.accountBalance('cash'), null);
});


const statementFn = extractFunction(core, 'renderStatement');
function renderStatementForTest(data = {}) {
  const elements = {
    statementAccount: { value: data.account || 'cash' },
    statementMonth: { value: data.month || '' },
    statementList: { innerHTML: '' }
  };
  const render = new Function(
    '$','faDigits','todayIso','jalaliToIso','isoToJalali','esc','fmt',
    'openingBalances','openingDates','loans','items','transfers',
    safeSignedIntegerSumFn + ';' + statementFn + ';return renderStatement;'
  )(
    id => elements[id],
    value => String(value),
    () => data.todayIso || '2026-12-13',
    value => value.endsWith('/01') ? (value.startsWith('1405/09') ? '2026-12-01' : '2027-01-01') : null,
    value => value,
    value => String(value ?? ''),
    value => String(value),
    data.openingBalances || {}, data.openingDates || {}, data.loans || [],
    data.items || [], data.transfers || []
  );
  render();
  return elements.statementList.innerHTML;
}

test('account statement: string income, expense and transfer amounts stay numeric', () => {
  const html = renderStatementForTest({
    openingBalances: { cash: '500' }, openingDates: { cash: '2026-01-01' },
    items: [
      { id: 1, account: 'cash', type: 'income', amount: '1000', date: '2026-12-01' },
      { id: 2, account: 'cash', type: 'expense', amount: '250', date: '2026-12-02' },
    ],
    transfers: [{ id: 4, from: 'bank', to: 'cash', amount: '100', date: '2026-12-04' }]
  });
  assert.match(html, /مانده فعلی[\s\S]*?1350/);
  assert.match(html, /مانده: 1350/);
  assert.doesNotMatch(html, /NaN|1000500/);
});

test('account statement: monthly opening balance includes prior string-valued activity', () => {
  const html = renderStatementForTest({
    month: '1405/09',
    openingBalances: { cash: '500' }, openingDates: { cash: '2026-01-01' },
    items: [
      { id: 1, account: 'cash', type: 'income', amount: '1000', date: '2026-11-25' },
      { id: 2, account: 'cash', type: 'expense', amount: '250', date: '2026-12-02' }
    ]
  });
  assert.match(html, /موجودی ابتدای ماه[\s\S]*?1500/);
  assert.match(html, /مانده پایان دوره[\s\S]*?1250/);
  assert.doesNotMatch(html, /NaN/);
});


const moneyValueFn = extractFunction(core, 'moneyValue');
const sumTransactionAmountsFn = extractFunction(core, 'sumTransactionAmounts');
const safeSignedIntegerSumFn = extractFunction(core, 'safeSignedIntegerSum');
const transactionTotalsApi = new Function(
  moneyValueFn + ';' + safeSignedIntegerSumFn + ';' + sumTransactionAmountsFn + ';return {moneyValue,sumTransactionAmounts};'
)();

test('financial summaries: debt settlements are excluded from operating income and expense', () => {
  const rows = [
    { type: 'income', amount: 1000 },
    { type: 'income', amount: 500, debtId: 7 },
    { type: 'expense', amount: 300 },
    { type: 'expense', amount: 200, debtId: 8 }
  ];
  assert.equal(transactionTotalsApi.sumTransactionAmounts(rows, 'income'), 1000);
  assert.equal(transactionTotalsApi.sumTransactionAmounts(rows, 'expense'), 300);
});

test('financial summaries: string and malformed monetary values are normalized safely', () => {
  const rows = [
    { type: 'income', amount: '1000' },
    { type: 'income', amount: '250' },
    { type: 'income', amount: 'invalid' },
    { type: 'expense', amount: '400' },
    { type: 'expense', amount: null }
  ];
  assert.equal(transactionTotalsApi.moneyValue('1250'), 1250);
  assert.equal(transactionTotalsApi.moneyValue('invalid'), 0);
  assert.equal(transactionTotalsApi.sumTransactionAmounts(rows, 'income'), 1250);
  assert.equal(transactionTotalsApi.sumTransactionAmounts(rows, 'expense'), 400);
});

test('financial summaries: dashboard, reports, analytics and budgets use safe amount aggregation', () => {
  const dashboard = extractFunction(core, 'render');
  const reports = extractFunction(core, 'renderReport');
  const annual = extractFunction(core, 'renderAnnualReport');
  const analytics = extractFunction(core, 'renderAnalytics');
  const homeTrend = extractFunction(core, 'renderHomeTrend');
  const periodInsight = extractFunction(core, 'renderDashboardPeriodInsight');
  const budgets = extractFunction(core, 'renderBudgets');
  const period = extractFunction(core, 'renderDashboardPeriodInsight');
  const integrated = extractFunction(core, 'renderIntegratedFinanceReport');
  const accountCards = extractFunction(core, 'renderAccounts');
  assert.match(dashboard, /sumTransactionAmounts\(items,'income'\)/);
  assert.match(dashboard, /sumTransactionAmounts\(items,'expense'\)/);
  assert.match(reports, /moneyValue\(x\.amount\)/);
  assert.match(annual, /moneyValue\(x\.amount\)/);
  assert.match(analytics, /moneyValue\(x\.amount\)/);
  assert.match(analytics, /safeIntegerSum\(\[bucket\.income,moneyValue\(x\.amount\)\]\)/);
  assert.match(analytics, /safeIntegerSum\(\[bucket\.expense,moneyValue\(x\.amount\)\]\)/);
  assert.match(analytics, /avgTotal=safeSignedIntegerSum/);
  assert.match(analytics, /catTotal=safeIntegerSum/);
  assert.match(analytics, /analyticsTotalsInvalid/);
  assert.match(analytics, /safeIntegerSum\(\[cur\.income,cur\.expense\]\)/);
  assert.match(homeTrend, /safeIntegerSum\(\[t\.income,amount\]\)/);
  assert.match(homeTrend, /safeSignedIntegerSum\(\[t\.income,-t\.expense\]\)/);
  assert.match(homeTrend, /points\.some\(p=>p\.net===null\)/);
  assert.match(periodInsight, /safeIntegerSum\(\[bucket\.income,moneyValue\(tx\.amount\)\]\)/);
  assert.match(periodInsight, /safeSignedIntegerSum\(\[current\.income,-current\.expense\]\)/);
  const splitSum = extractFunction(core, 'updateSplitSum');
  assert.match(splitSum, /safeIntegerSum\(vals\)/);
  const smartSuggestions = extractFunction(core, 'renderSmartTxSuggestions');
  const goalAdjust = extractFunction(core, 'goalAdjust');
  const debtRenderer = extractFunction(core, 'renderDebts');
  assert.match(smartSuggestions, /safeIntegerSum\(g\.rows\.map/);
  assert.match(goalAdjust, /safeSignedIntegerSum\(\[Number\(g\.saved\),sign\*amount\]\)/);
  assert.match(goalAdjust, /if\(nextSaved===null\|\|nextSaved<0\)/);
  assert.match(debtRenderer, /nextPaid=linkedTotal===null\?null:safeIntegerSum\(\[basePaid,linkedTotal\]\)/);
  assert.match(debtRenderer, /if\(nextPaid===null\|\|nextPaid>d\.amount\)return alert/);
  assert.match(budgets, /moneyValue\(x\.amount\)/);
  assert.match(period, /moneyValue\(tx\.amount\)/);
  assert.match(integrated, /moneyValue\(x\.value\)/);
  assert.match(integrated, /moneyValue\(x\.amount\)/);
  assert.match(integrated, /debtOutstandingTotal\('receivable'\)/);
  assert.match(accountCards, /opening=moneyValue\(openingBalances\[a\]\)/);
});


test('account reconciliation: balance and statement agree across transactions, debt settlement, transfers and loan cash flows', () => {
  const data = {
    account: 'cash', openingBalances: { cash: '1000' }, openingDates: { cash: '2026-01-01' },
    items: [
      { id: 1, account: 'cash', type: 'income', amount: '500', date: '2026-12-01' },
      { id: 2, account: 'cash', type: 'expense', amount: '100', date: '2026-12-02' },
      { id: 3, account: 'cash', type: 'income', amount: '200', date: '2026-12-03', debtId: 9 }
    ],
    transfers: [{ id: 4, from: 'cash', to: 'bank', amount: '150', date: '2026-12-04' }],
    loans: [{ id: 5, account: 'cash', direction: 'borrowed', principal: '300', startDate: '2026-12-05', payments: [{ date: '2026-12-06', number: 1, principal: '50' }], prepayments: [{ date: '2026-12-07', afterNumber: 1, amount: '25' }], settlement: null }]
  };
  const expected = makeBalanceApi(data).accountBalance('cash');
  const html = renderStatementForTest(data);
  assert.equal(expected, 1675);
  assert.match(html, new RegExp('مانده فعلی[\\s\\S]*?' + expected));
  assert.doesNotMatch(html, /NaN|Infinity/);
});


test('loan settlement: later-dated payments and prepayments cannot change a closed loan balance', () => {
  const data = {
    account: 'cash',
    loans: [{
      id: 77, account: 'cash', direction: 'borrowed', principal: '1000', startDate: '2026-12-01',
      payments: [
        { date: '2026-12-03', number: 1, principal: '200' },
        { date: '2026-12-12', number: 2, principal: '50' }
      ],
      prepayments: [
        { date: '2026-12-05', afterNumber: 1, amount: '100' },
        { date: '2026-12-13', afterNumber: 2, amount: '25' }
      ],
      settlement: { date: '2026-12-10', principal: '700' }
    }]
  };
  assert.equal(makeBalanceApi(data).accountBalance('cash'), 0);
  const html = renderStatementForTest(data);
  assert.match(html, /مانده فعلی[\s\S]*?0/);
  assert.doesNotMatch(html, /قسط 2/);
  assert.equal(html.split('class="tx-title">پرداخت اضافه اصل وام').length - 1, 1);
  assert.doesNotMatch(html, /NaN|Infinity/);
});


test('account opening date: balances and statements exclude earlier activity but retain later loan repayments and both transfer directions', () => {
  const data = {
    account: 'cash', openingBalances: { cash: '500' }, openingDates: { cash: '2026-12-05' },
    items: [
      { id: 1, account: 'cash', type: 'income', amount: '1000', date: '2026-12-01' },
      { id: 2, account: 'cash', type: 'income', amount: '200', date: '2026-12-06' },
      { id: 3, account: 'cash', type: 'expense', amount: '50', date: '2026-12-07' }
    ],
    transfers: [
      { id: 4, from: 'bank', to: 'cash', amount: '300', date: '2026-12-02' },
      { id: 5, from: 'cash', to: 'bank', amount: '100', date: '2026-12-08' },
      { id: 6, from: 'bank', to: 'cash', amount: '40', date: '2026-12-09' }
    ],
    loans: [{
      id: 7, account: 'cash', direction: 'borrowed', principal: '1000', startDate: '2026-12-02',
      payments: [{ date: '2026-12-06', number: 1, principal: '100' }],
      prepayments: [{ date: '2026-12-07', afterNumber: 1, amount: '25' }], settlement: null
    }]
  };
  assert.equal(makeBalanceApi(data).accountBalance('cash'), 465);
  const html = renderStatementForTest(data);
  assert.match(html, /مانده فعلی[\s\S]*?465/);
  assert.doesNotMatch(html, /2026-12-01|2026-12-02|دریافت اصل وام/);
  assert.match(html, /بازپرداخت اصل وام/);
  assert.match(html, /انتقال از bank/);
  assert.match(html, /انتقال به bank/);
  assert.doesNotMatch(html, /NaN|Infinity/);
});

test('account date boundary: future transactions, transfers and loan starts do not affect current or monthly statements', () => {
  const data = {
    account: 'cash', month: '1405/09',
    openingBalances: { cash: '1000' }, openingDates: { cash: '2026-01-01' },
    items: [
      { id: 1, account: 'cash', type: 'income', amount: '250', date: '2026-12-13' },
      { id: 2, account: 'cash', type: 'income', amount: '999', date: '2026-12-14' }
    ],
    transfers: [
      { id: 3, from: 'bank', to: 'cash', amount: '100', date: '2026-12-13' },
      { id: 4, from: 'bank', to: 'cash', amount: '500', date: '2026-12-14' }
    ],
    loans: [
      { id: 5, account: 'cash', direction: 'borrowed', principal: '200', startDate: '2026-12-13', payments: [], prepayments: [], settlement: null },
      { id: 6, account: 'cash', direction: 'borrowed', principal: '700', startDate: '2026-12-14', payments: [], prepayments: [], settlement: null }
    ]
  };
  const expected = 1550;
  assert.equal(makeBalanceApi(data).accountBalance('cash'), expected);
  const html = renderStatementForTest(data);
  assert.match(html, /مانده پایان دوره[\s\S]*?1550/);
  assert.match(html, /درآمد[\s\S]*?250/);
  assert.match(html, /دریافت اصل وام/);
  assert.match(html, /انتقال از bank/);
  assert.doesNotMatch(html, /999|500|700|2026-12-14|NaN|Infinity/);
});


test('account reconciliation matrix: generated transactions, transfers and loan cash flows match statements for every account', () => {
  for (let seed = 1; seed <= 16; seed++) {
    const accounts = ['cash', 'bank', 'wallet'];
    const openingBalances = Object.fromEntries(accounts.map((a, i) => [a, String(1000 + seed * 17 + i * 113)]));
    const openingDates = Object.fromEntries(accounts.map(a => [a, '2026-01-01']));
    const items = [];
    for (let i = 0; i < 9; i++) {
      const account = accounts[(i + seed) % accounts.length];
      items.push({
        id: seed * 100 + i, account,
        type: (i + seed) % 3 === 0 ? 'expense' : 'income',
        amount: String((i + 1) * (seed + 11) * 7),
        date: '2026-12-' + String((i % 12) + 1).padStart(2, '0'),
        ...(i % 4 === 0 ? { debtId: seed * 10 + i } : {})
      });
    }
    const transfers = [];
    for (let i = 0; i < 7; i++) {
      const from = accounts[(i + seed) % 3];
      const to = accounts[(i + seed + 1) % 3];
      transfers.push({
        id: seed * 200 + i, from, to,
        amount: String((i + 2) * (seed + 3) * 5),
        date: '2026-12-' + String((i % 12) + 1).padStart(2, '0')
      });
    }
    const loans = [
      {
        id: seed * 10 + 1, account: 'cash', direction: 'borrowed',
        principal: String(900 + seed), startDate: '2026-12-02',
        payments: [{ number: 1, date: '2026-12-05', principal: String(100 + seed) }],
        prepayments: [{ afterNumber: 1, date: '2026-12-08', amount: String(50 + seed) }],
        settlement: { date: '2026-12-12', principal: String(750 - seed) }
      },
      {
        id: seed * 10 + 2, account: 'bank', direction: 'lent',
        principal: String(600 + seed), startDate: '2026-12-03',
        payments: [{ number: 1, date: '2026-12-06', principal: String(100 + seed) }],
        prepayments: [{ afterNumber: 1, date: '2026-12-09', amount: String(50 + seed) }],
        settlement: null
      },
      {
        id: seed * 10 + 3, account: 'wallet', direction: 'borrowed',
        principal: '999999', startDate: '2026-12-14',
        payments: [], prepayments: [], settlement: null
      }
    ];
    const data = { openingBalances, openingDates, items, transfers, loans, todayIso: '2026-12-13' };
    for (const account of accounts) {
      data.account = account;
      const expected = makeBalanceApi(data).accountBalance(account);
      const html = renderStatementForTest(data);
      assert.ok(html.includes('<small>مانده فعلی</small><strong>' + expected + '</strong>'),
        'seed ' + seed + ', account ' + account + ' must reconcile');
      assert.doesNotMatch(html, /NaN|Infinity/);
    }
  }
});

test('monthly statement boundaries: December closes before January activity and future rows stay excluded', () => {
  const data = {
    account: 'cash', month: '1405/09', todayIso: '2027-01-15',
    openingBalances: { cash: '1000' }, openingDates: { cash: '2026-01-01' },
    items: [
      { id: 1, account: 'cash', type: 'income', amount: '200', date: '2026-12-31' },
      { id: 2, account: 'cash', type: 'income', amount: '300', date: '2027-01-01' }
    ],
    transfers: [
      { id: 3, from: 'bank', to: 'cash', amount: '100', date: '2026-12-31' },
      { id: 4, from: 'bank', to: 'cash', amount: '444', date: '2027-01-01' }
    ],
    loans: [{
      id: 5, account: 'cash', direction: 'borrowed', principal: '400',
      startDate: '2027-01-01', payments: [], prepayments: [], settlement: null
    }]
  };
  const html = renderStatementForTest(data);
  assert.match(html, /موجودی ابتدای ماه[\s\S]*?1000/);
  assert.match(html, /مانده پایان دوره[\s\S]*?1300/);
  assert.match(html, /2026-12-31/);
  assert.ok(!html.includes('2027-01-01') && !html.includes('>+300</div>') && !html.includes('>+444</div>') && !html.includes('دریافت اصل وام'));
  assert.equal(makeBalanceApi(data).accountBalance('cash'), 2444);
});

test('account balance as-of cutoff excludes events after the requested date across all cash-flow types', () => {
  const data = {
    todayIso: '2026-12-10',
    openingBalances: { cash: '1000' }, openingDates: { cash: '2026-01-01' },
    items: [
      { account: 'cash', type: 'income', amount: '100', date: '2026-12-10' },
      { account: 'cash', type: 'income', amount: '900', date: '2026-12-11' }
    ],
    transfers: [
      { from: 'bank', to: 'cash', amount: '50', date: '2026-12-10' },
      { from: 'bank', to: 'cash', amount: '500', date: '2026-12-11' }
    ],
    loans: [
      { account: 'cash', direction: 'borrowed', principal: '200', startDate: '2026-12-10', payments: [], prepayments: [], settlement: null },
      { account: 'cash', direction: 'borrowed', principal: '700', startDate: '2026-12-11', payments: [], prepayments: [], settlement: null }
    ]
  };
  assert.equal(makeBalanceApi(data).accountBalance('cash'), 1350);
  assert.equal(makeBalanceApi({...data, todayIso: '2026-12-11'}).accountBalance('cash'), 3450);
});

const closePreflightSource = read('app-security.js');
const closePreflightFn = extractFunction(closePreflightSource, 'fsClosingPreflight');
const closePreflight = new Function(closePreflightFn + ';return fsClosingPreflight;')();

test('year close: preflight blocks incomplete, unbalanced and unreconciled financial years', () => {
  const range = { from: '2025-03-21', to: '2026-03-20' };
  const clean = { trial: { difference: 0 }, voucherIssues: [], cash: [], openingIssues: [], balanceSheet: { difference: 0, invalid: false } };
  const balanced = { debit: 100, credit: 100, lines: [{ accountCode: '4001', debit: 100, credit: 0 }, { accountCode: '3101', debit: 0, credit: 100 }] };
  assert.equal(closePreflight(range, '2026-03-20', null, [], clean, balanced), '');
  assert.match(closePreflight(null, '2026-03-20', null, [], clean, balanced), /بازه/);
  assert.match(closePreflight(range, '2026-03-19', null, [], clean, balanced), /به پایان/);
  assert.match(closePreflight(range, '2026-03-20', { id: 1 }, [], clean, balanced), /قبلاً/);
  assert.match(closePreflight(range, '2026-03-20', null, [1403], clean, balanced), /سال‌های مالی قبل/);
  assert.match(closePreflight(range, '2026-03-20', null, [], { ...clean, trial: { difference: 10 } }, balanced), /نامتوازن/);
  assert.match(closePreflight(range, '2026-03-20', null, [], { ...clean, voucherIssues: [{ difference: 10 }] }, balanced), /نامتوازن/);
  assert.match(closePreflight(range, '2026-03-20', null, [], { ...clean, cash: [{ difference: 10 }] }, balanced), /مغایرت/);
  assert.match(closePreflight(range, '2026-03-20', null, [], { ...clean, openingIssues: ['invalid'] }, balanced), /مغایرت/);
  assert.match(closePreflight(range, '2026-03-20', null, [], { ...clean, balanceSheet: { difference: 100, invalid: false } }, balanced), /معادله ترازنامه/);
  assert.match(closePreflight(range, '2026-03-20', null, [], { ...clean, balanceSheet: { difference: null, invalid: true } }, balanced), /معادله ترازنامه/);
  assert.match(closePreflight(range, '2026-03-20', null, [], clean, { ...balanced, debit: 90 }), /متوازن/);
  assert.match(closePreflight(range, '2026-03-20', null, [], clean, { ...balanced, lines: [] }), /گردش/);
});

test('year close: closing voucher IDs use the shared collision-safe allocator', () => {
  assert.match(closePreflightSource, /const id=nextRecordId\(journalEntries\);/);
  assert.doesNotMatch(closePreflightSource, /let id=Date\.now\(\);while\(journalEntries\.some/);
});

const reconciliationSource = read('app-security.js');
const reconciliationFn = extractFunction(reconciliationSource, 'fsReconciliation');
const accountMovementsFn = extractFunction(reconciliationSource, 'fsAccountMovements');
const reconciliationJournalTotalFn = extractFunction(reconciliationSource, 'journalTotal');
const reconciliationJournalSignedTotalFn = extractFunction(reconciliationSource, 'journalSignedTotal');
const reconciliationValidDateFn = extractFunction(reconciliationSource, 'fsValidIsoDate');
test('accounting reconciliation: balanced vouchers with unknown account codes are explicitly flagged', () => {
  const journalEntries = [{
    id: 77, date: '2026-03-20', description: 'سند دارای حساب ناموجود',
    lines: [
      { accountCode: '9999', debit: 100, credit: 0 },
      { accountCode: '4001', debit: 0, credit: 100 }
    ]
  }];
  const chartAccounts = [{ code: '4001', name: 'درآمد', type: 'revenue' }];
  const journalTotal = new Function(reconciliationJournalTotalFn + ';return journalTotal;')();
  const journalSignedTotal = new Function(reconciliationJournalSignedTotalFn + ';return journalSignedTotal;')();
  const fsAccountMovements = new Function('journalEntries','chartAccounts','journalSignedTotal',accountMovementsFn+';return fsAccountMovements;')(journalEntries,chartAccounts,journalSignedTotal);
  const fsValidIsoDate = new Function(reconciliationValidDateFn+';return fsValidIsoDate;')();
  const reconcile = new Function(
    'journalEntries','accounts','chartAccounts','journalTotal','journalSignedTotal','fsAccountMovements','accountBalance',
    'openingBalances','openingDates','fsValidIsoDate',
    reconciliationFn+';return fsReconciliation;'
  )(journalEntries,[],chartAccounts,journalTotal,journalSignedTotal,fsAccountMovements,()=>0,{}, {},fsValidIsoDate);
  const result = reconcile('2026-03-20');
  assert.equal(result.trial.difference, 0, 'voucher totals alone remain balanced');
  assert.equal(result.voucherIssues.length, 1);
  assert.deepEqual(result.voucherIssues[0].unknownAccounts, ['9999']);
  assert.match(result.voucherIssues[0].description, /حساب ناموجود/);
  assert.deepEqual(result.balanceSheet, { difference: -100, invalid: false });
});

test('accounting reconciliation flags invalid voucher dates rather than silently skipping them', () => {
  const source = read('app-security.js');
  const fn = extractFunction(source, 'fsReconciliation');
  const validDateFn = extractFunction(source, 'fsValidIsoDate');
  const validDate = new Function(validDateFn+';return fsValidIsoDate;')();
  const reconcile = new Function(
    'journalEntries','accounts','chartAccounts','journalTotal','journalSignedTotal',
    'fsAccountMovements','accountBalance','openingBalances','openingDates','fsValidIsoDate',
    fn+';return fsReconciliation;'
  )([{id:91,date:'2026-99-99',description:'تاریخ خراب',lines:[]}],[],[],()=>0,()=>0,()=>[],()=>0,{}, {},validDate);
  const result = reconcile('2026-12-31');
  assert.equal(result.voucherIssues.length,1);
  assert.match(result.voucherIssues[0].description,/تاریخ سند نامعتبر/);
});

const closeConsistencySource = read('app-security.js');
const closeConsistencyFn = extractFunction(closeConsistencySource, 'fsCloseIsConsistent');
test('fiscal close consistency requires exactly one closing voucher dated at year end', () => {
  const expectedLines = [{ accountCode: '4001', debit: 100, credit: 0 }, { accountCode: '3101', debit: 0, credit: 100 }];
  const expected = { debit: 100, credit: 100, lines: expectedLines };
  const makeCheck = entries => new Function(
    'journalEntries','fsYearRange','fsClosingData',
    closeConsistencyFn+';return fsCloseIsConsistent;'
  )(entries, () => ({ from: '2025-03-21', to: '2026-03-20' }), () => expected);
  assert.equal(makeCheck([{ sourceKey: 'closing:1404', date: '2026-03-20', lines: expectedLines }])(1404), true);
  assert.equal(makeCheck([{ sourceKey: 'closing:1404', date: '2026-03-19', lines: expectedLines }])(1404), false);
  assert.equal(makeCheck([
    { sourceKey: 'closing:1404', date: '2026-03-20', lines: expectedLines },
    { sourceKey: 'closing:1404', date: '2026-03-20', lines: expectedLines }
  ])(1404), false);
});

const validIsoDateFn = extractFunction(read('app-security.js'), 'fsValidIsoDate');
const validIsoDate = new Function('Date', validIsoDateFn + ';return fsValidIsoDate;')(Date);

test('accounting reconciliation: opening date checks use the timezone-independent validator', () => {
  const reconciliation = extractFunction(read('app-security.js'), 'fsReconciliation');
  assert.ok(reconciliation.includes('if(!fsValidIsoDate(date))'));
  assert.ok(!reconciliation.includes("new Date(date+'T00:00:00')"));
  assert.ok(reconciliation.includes('if(!accounts.includes(name))'), 'opening account existence validation must remain active');
});

test('accounting reconciliation: opening dates validate as calendar dates independent of local timezone', () => {
  assert.equal(validIsoDate('2026-12-14'), true);
  assert.equal(validIsoDate('2024-02-29'), true);
  assert.equal(validIsoDate('2025-02-29'), false);
  assert.equal(validIsoDate('2026-02-31'), false);
  assert.equal(validIsoDate('2026-13-01'), false);
  assert.equal(validIsoDate('2026-2-01'), false);
  assert.equal(validIsoDate(''), false);
});

const snapshotSource = read('app-security.js');
const snapshotFn = extractFunction(snapshotSource, 'captureNetWorthSnapshot');
test('net worth snapshot uses the app local date and updates the same day instead of creating a UTC-day duplicate', () => {
  const values = new Map([['hesabyar_networth_history_v1', JSON.stringify([
    { date: '2026-12-13', value: 900 },
    { date: '2026-12-14', value: 1000 }
  ])]]);
  const storage = {
    getItem(key) { return values.has(key) ? values.get(key) : null; },
    setItem(key, value) { values.set(key, String(value)); }
  };
  let netWorth = 1250;
  const capture = new Function('calculateNetWorth', 'todayIso', 'localStorage', 'NETWORTH_HISTORY_KEY',
    snapshotFn + ';return captureNetWorthSnapshot;')(
      () => netWorth, () => '2026-12-14', storage, 'hesabyar_networth_history_v1'
    );
  capture();
  let rows = JSON.parse(values.get('hesabyar_networth_history_v1'));
  assert.deepEqual(rows, [
    { date: '2026-12-13', value: 900 },
    { date: '2026-12-14', value: 1250 }
  ]);
  netWorth = 1300;
  capture();
  rows = JSON.parse(values.get('hesabyar_networth_history_v1'));
  assert.equal(rows.length, 2);
  assert.deepEqual(rows.at(-1), { date: '2026-12-14', value: 1300 });
});


const journalSource = read('app-security.js');
const journalTotalFn = extractFunction(journalSource, 'journalTotal');
const journalTotal = new Function(journalTotalFn + ';return journalTotal;')();

test('manual journal totals reject unsafe integer overflow instead of accepting rounded false balance', () => {
  const max = Number.MAX_SAFE_INTEGER;
  assert.equal(journalTotal([{ debit: '100' }, { debit: '250' }], 'debit'), 350);
  assert.equal(journalTotal([{ credit: 0 }, { credit: '0' }], 'credit'), 0);
  assert.equal(journalTotal([{ debit: max }], 'debit'), max);
  assert.equal(journalTotal([{ debit: max }, { debit: 1 }], 'debit'), null);
  assert.equal(journalTotal([{ credit: max }, { credit: 2 }], 'credit'), null);
  assert.equal(journalTotal([{ debit: '9007199254740992' }], 'debit'), null);
  assert.equal(journalTotal([{ debit: '-1' }], 'debit'), null);
  assert.equal(journalTotal([{ debit: 'not-a-number' }], 'debit'), null);
});

test('manual journal UI and submission both use safe aggregate validation', () => {
  assert.match(journalSource, /function updateJournalTotals\(\)[\s\S]*?journalTotal\(rows,'debit'\)[\s\S]*?journalTotal\(rows,'credit'\)/);
  assert.match(journalSource, /const d=journalTotal\(lines,'debit'\),c=journalTotal\(lines,'credit'\);[\s\S]*?if\(d===null\|\|c===null\)/);
  assert.match(journalSource, /isOperationalCashAccount\(chartAccounts\.find/);
});


const safeIntegerSumFn = extractFunction(read('app-core.js'), 'safeIntegerSum');
const safeIntegerSum = new Function(safeIntegerSumFn + ';return safeIntegerSum;')();
test('backup restore and data audit reject unsafe voucher aggregates', () => {
  const max = Number.MAX_SAFE_INTEGER;
  assert.equal(safeIntegerSum([100, 250]), 350);
  assert.equal(safeIntegerSum([max]), max);
  assert.equal(safeIntegerSum([max, 1]), null);
  assert.equal(safeIntegerSum(['9007199254740992']), null);
  assert.equal(safeIntegerSum([-1]), null);
  assert.equal(safeIntegerSum([NaN]), null);
  const source = read('app-core.js');
  assert.match(source, /safeIntegerSum\(v\.lines\.map\(l=>Number\(l\.debit\)\)\)!==null/);
  assert.match(source, /d===null\|\|cr===null\|\|d!==cr/);
});

test('manual journal signed running balances reject integer overflow', () => {
  const source = read('app-security.js');
  const fn = extractFunction(source, 'journalSignedTotal');
  const total = new Function(fn + ';return journalSignedTotal;')();
  const max = Number.MAX_SAFE_INTEGER;
  assert.equal(total([100, -40, 10]), 70);
  assert.equal(total([max, 1]), null);
  assert.equal(total([-max, -1]), null);
  assert.equal(total([1.5]), null);
});


test('account ledger balances refuse unsafe per-account totals', () => {
  const source = read('app-security.js');
  const totalFn = extractFunction(source, 'journalTotal');
  const total = new Function(totalFn + ';return journalTotal;')();
  const balancesFn = extractFunction(source, 'journalBalances');
  const balances = new Function('chartAccounts', 'journalEntries', 'journalTotal', balancesFn + ';return journalBalances;')(
    [{ code: '1001', name: 'Cash', type: 'asset' }],
    [{ lines: [{ accountCode: '1001', debit: Number.MAX_SAFE_INTEGER, credit: 0 }, { accountCode: '1001', debit: 1, credit: 0 }] }],
    total
  )();
  assert.equal(balances[0].debit, null);
  assert.equal(balances[0].credit, 0);
  assert.match(source, /prior===null\?null:journalSignedTotal/);
});


test('safe financial aggregation: signed sums reject unsafe inputs and precision overflow', () => {
  const helper = extractFunction(core, 'safeSignedIntegerSum');
  const sum = new Function(helper + ';return safeSignedIntegerSum;')();
  assert.equal(sum([100, -40, 25]), 85);
  assert.equal(sum([Number.MAX_SAFE_INTEGER, 1]), null);
  assert.equal(sum([Number.MAX_SAFE_INTEGER, -1]), Number.MAX_SAFE_INTEGER - 1);
  assert.equal(sum([1.5]), null);
  assert.equal(sum([NaN]), null);
  assert.equal(sum([Infinity]), null);
  assert.equal(sum([null]), null);
  assert.equal(sum([]), 0);
});

test('account balances use checked signed aggregation across transactions, transfers and loans', () => {
  const sumFn = extractFunction(core, 'safeSignedIntegerSum');
  const nonNegativeSumFn = extractFunction(core, 'safeIntegerSum');
  const loanFn = extractFunction(core, 'loanCashForAccount');
  const outstandingFn = extractFunction(core, 'loanOutstanding');
  const balanceFn = extractFunction(core, 'accountBalance');
  const moneyFn = extractFunction(core, 'moneyValue');
  const api = new Function('items','transfers','loans','openingDates','openingBalances','todayIso','accounts',
    moneyFn+';'+nonNegativeSumFn+';'+sumFn+';'+outstandingFn+';'+loanFn+';'+balanceFn+';return {loanCashForAccount,accountBalance};')(
      [{account:'cash',date:'2026-01-02',type:'income',amount:80},{account:'cash',date:'2026-01-03',type:'expense',amount:20}],
      [{from:'cash',to:'bank',date:'2026-01-04',amount:15}],
      [{account:'cash',direction:'borrowed',startDate:'2026-01-01',principal:100,payments:[{date:'2026-01-05',principal:10}],prepayments:[]}],
      {cash:'2026-01-01'}, {cash:50}, ()=>'2026-01-10', ['cash','bank']
    );
  assert.equal(api.accountBalance('cash','2026-01-10'), 185);
  const overflow = new Function('items','transfers','loans','openingDates','openingBalances','todayIso','accounts',
    moneyFn+';'+nonNegativeSumFn+';'+sumFn+';'+outstandingFn+';'+loanFn+';'+balanceFn+';return accountBalance;')(
      [{account:'cash',date:'2026-01-02',type:'income',amount:Number.MAX_SAFE_INTEGER},{account:'cash',date:'2026-01-03',type:'income',amount:1}],
      [], [], {cash:'2026-01-01'}, {cash:0}, ()=>'2026-01-10', ['cash']
    );
  assert.equal(overflow('cash','2026-01-10'), null);
});

test('loan outstanding refuses unsafe payment and prepayment aggregates', () => {
  const fn = extractFunction(core, 'loanOutstanding');
  const helper = extractFunction(core, 'safeIntegerSum');
  const sum = values => { let total=0; for (const value of values) { if (!Number.isSafeInteger(value) || !Number.isSafeInteger(total+value)) return null; total+=value; } return total; };
  const outstanding = new Function('safeIntegerSum','safeSignedIntegerSum', helper + ';' + fn + ';return loanOutstanding;')(sum,sum);
  assert.equal(outstanding({principal:100,payments:[{date:'2026-01-01',principal:Number.MAX_SAFE_INTEGER},{date:'2026-01-02',principal:1}],prepayments:[]},'2026-12-14'), null);
  assert.equal(outstanding({principal:100,payments:[{date:'2026-01-01',principal:20}],prepayments:[{date:'2026-01-02',amount:10}]},'2026-12-14'), 70);
});

test('strict stored asset and liability totals reject coercible non-scalar values', () => {
  const helper = extractFunction(read('app-core.js'), 'strictStoredBalanceTotal');
  const sumHelper = extractFunction(read('app-core.js'), 'safeIntegerSum');
  const sum = new Function(sumHelper + ';return safeIntegerSum;')();
  const total = new Function('safeIntegerSum', helper + ';return strictStoredBalanceTotal;')(sum);
  assert.equal(total([{value:100},{value:'250'}]), 350);
  assert.equal(total([{value:true}]), null);
  assert.equal(total([{value:false}]), null);
  assert.equal(total([{value:[]}]), null);
  assert.equal(total([{value:{}}]), null);
  assert.equal(total([{value:'   '}]), null);
  assert.equal(total([{value:-1}]), null);
});

test('net worth returns null rather than a false total when any checked component overflows', () => {
  const helper = extractFunction(core, 'safeSignedIntegerSum');
  const fn = extractFunction(core, 'calculateNetWorth');
  const calculate = new Function('accounts','accountBalance','assets','liabilities','debts','loans','todayIso',
    helper+';'+fn+';return calculateNetWorth;')(
      ['cash'], () => Number.MAX_SAFE_INTEGER + 1, [], [], [], [], ()=>'2026-12-14'
    );
  assert.equal(calculate(), null);
});


test('annual report and financial summaries use checked aggregation and never format overflow as zero', () => {
  const source = read('app-core.js');
  const annual = extractFunction(source, 'renderAnnualReport');
  const integrated = extractFunction(source, 'renderIntegratedFinanceReport');
  const debts = extractFunction(source, 'renderDebts');
  const assets = extractFunction(source, 'renderAssets');
  assert.match(annual, /safeIntegerSum/);
  assert.match(annual, /invalidAggregate/);
  assert.match(integrated, /safeIntegerSum/);
  assert.ok(integrated.includes('safeMoneyDisplay(transferTotal)'));
  assert.match(integrated, /safeSignedIntegerSum/);
  assert.match(debts, /safeIntegerSum/);
  assert.ok(debts.includes('safeMoneyDisplay(rec)'));
  assert.match(assets, /safeIntegerSum/);
  assert.ok(assets.includes('safeMoneyDisplay(receivableTotal)'));
});


test('safe nonnegative aggregation rejects null and missing components instead of coercing them to zero', () => {
  const fn = extractFunction(read('app-core.js'), 'safeIntegerSum');
  const sum = new Function(fn + ';return safeIntegerSum;')();
  assert.equal(sum([100, null]), null);
  assert.equal(sum([100, undefined]), null);
  assert.equal(sum([100, '']), null);
  assert.equal(sum([0, '0']), 0);
});


test('report KPIs, category totals and prior-period comparisons reject unsafe aggregates', () => {
  const source = read('app-core.js');
  const report = extractFunction(source, 'renderReport');
  assert.match(report, /safeIntegerSum\(pnl\.filter/);
  assert.match(report, /Number\.isSafeInteger\(v\)/);
  assert.match(report, /categoryTotalsInvalid/);
  assert.match(report, /priorNet/);
  assert.match(report, /safeIntegerSum\(v\.filter/);
});

test('data audit uses checked sums for linked debt settlements and loan principal repayments', () => {
  const source = read('app-core.js');
  const audit = extractFunction(source, 'runDataAudit');
  const refresh = extractFunction(source, 'refreshLinkedDebt');
  assert.match(audit, /linkedTotal=safeIntegerSum/);
  assert.match(audit, /paidTotal=paidPrincipal===null\|\|prepaid===null\?null:safeIntegerSum\(\[paidPrincipal,prepaid,settled\]\)/);
  assert.match(audit, /جمع بازپرداخت اصل وام از محدوده امن/);
  assert.match(refresh, /sum=values=>/);
  assert.match(refresh, /return false/);
});

test('management CSV export refuses invalid and overflowing report totals', () => {
  const source = read('enhancements.js');
  assert.match(source, /Number\.isSafeInteger\(total\+n\)/);
  assert.match(source, /جمع گزارش قابل صدور نیست/);
  assert.match(source, /جمع یکی از دسته‌بندی‌ها قابل صدور نیست/);
});

test('financial integrity audit allows multiple partial payments for one installment and rejects duplicate nested loan IDs', () => {
  const source = read('app-core.js');
  const fn = extractFunction(source, 'financialRecordIntegrityIssues');
  const audit = new Function(fn + ';return financialRecordIntegrityIssues;')();
  const issues = audit([
    { title: 'وام اول', payments: [{ id: 10, number: 1 }, { id: 11, number: 1 }], prepayments: [{ id: 10 }] },
    { title: 'وام دوم', payments: [{ id: 11, number: 2 }], prepayments: [] }
  ], []);
  assert.equal(issues.filter(x => x.includes('شناسه تکراری')).length, 2);
  assert.equal(issues.filter(x => x.includes('شماره قسط تکراری')).length, 0);
  assert.ok(issues.every(x => !x.includes('شماره قسط تکراری')));
});

test('financial integrity audit detects duplicate auto-generated accounting source keys', () => {
  const source = read('app-core.js');
  const fn = extractFunction(source, 'financialRecordIntegrityIssues');
  const audit = new Function(fn + ';return financialRecordIntegrityIssues;')();
  const issues = audit([], [
    { id: 101, sourceKey: 'loan-payment:4:9' },
    { id: 102, sourceKey: 'loan-payment:4:9' },
    { id: 103, description: 'سند دستی' },
    { id: 104, sourceKey: 'transfer:3' }
  ]);
  assert.deepEqual(issues, ['سند خودکار تکراری برای مرجع مالی: loan-payment:4:9']);
});

test('financial integrity audit rejects missing, unsafe and duplicate journal voucher IDs', () => {
  const source = read('app-core.js');
  const fn = extractFunction(source, 'financialRecordIntegrityIssues');
  const audit = new Function(fn + ';return financialRecordIntegrityIssues;')();
  const issues = audit([], [
    { id: -1, sourceKey: 'tx:1' },
    { id: -1, sourceKey: 'tx:2' },
    { sourceKey: 'tx:3' },
    { id: Number.MAX_SAFE_INTEGER + 1, sourceKey: 'tx:4' },
    { id: null, sourceKey: 'tx:5' },
    { id: '', sourceKey: 'tx:6' },
    { id: -7, description: 'سند دستی با شناسه رزروشده' }
  ]);
  assert.equal(issues.filter(x => x.includes('شناسه سند حسابداری نامعتبر')).length, 4);
  assert.equal(issues.filter(x => x.includes('شناسه سند حسابداری تکراری')).length, 1);
  assert.ok(issues.some(x => x.includes('شناسه سند دستی باید مثبت باشد')));
});

test('financial integrity audit accepts unique loan subrecords and unique generated vouchers', () => {
  const source = read('app-core.js');
  const fn = extractFunction(source, 'financialRecordIntegrityIssues');
  const audit = new Function(fn + ';return financialRecordIntegrityIssues;')();
  assert.deepEqual(audit([
    { payments: [{ id: 20, number: 1 }, { id: 21, number: 2 }], prepayments: [{ id: 22 }] }
  ], [
    { id: -1, sourceKey: 'loan-open:1' },
    { id: -2, sourceKey: 'loan-payment:1:20' },
    { id: -3, sourceKey: 'loan-payment:1:21' }
  ]), []);
});

test('loan installment payment and interest transaction allocate distinct record IDs', () => {
  const source = read('app-core.js');
  assert.match(source, /function nextFinancialRecordId\(count=1\)/);
  assert.match(source, /allocatedId=nextFinancialRecordId\(interest>0\?2:1\)/);
  assert.match(source, /id:allocatedId\+1,type:l\.direction/);
});

test('generated accounting voucher IDs stay isolated from manually allocated positive IDs', () => {
  const source = read('app-security.js');
  const idFactory = extractFunction(source, 'accountingGeneratedVoucherId');
  const makeId = new Function(idFactory + ';return accountingGeneratedVoucherId;')();
  const generated = Array.from({ length: 5000 }, (_, index) => makeId(index));
  assert.equal(new Set(generated).size, generated.length);
  assert.ok(generated.every(id => Number.isSafeInteger(id) && id < 0));
  assert.equal(makeId(-1), null);
  assert.equal(makeId(1.5), null);
  const sync = extractFunction(source, 'syncAccountingSourcesInternal');
  assert.match(sync, /id:accountingGeneratedVoucherId\(generated\.length\)/);
  assert.equal(sync.includes('8000000000000000+generated.length'), false);
});

test('transaction lifecycle: edits and deletions reconcile generated journal vouchers through the shared save path', () => {
  const save = extractFunction(core, 'save');
  assert.match(save, /syncAccountingSources\(\)/, 'every transaction save must regenerate source-linked vouchers');
  assert.ok(save.includes('localStorage.setItem(key,JSON.stringify(value))'), 'transactions must persist before journal reconciliation');
  assert.ok(save.indexOf('localStorage.setItem(key,JSON.stringify(value))') < save.indexOf('syncAccountingSources()'), 'journal reconciliation must run after transaction persistence');

  const editStart = core.indexOf('window.editTx=async id=>');
  const removeStart = core.indexOf('window.removeTx=async id=>', editStart);
  const splitStart = core.indexOf('function addSplitRow()', removeStart);
  assert.ok(editStart >= 0 && removeStart > editStart && splitStart > removeStart, 'transaction edit and removal handlers must exist');
  const editHandler = core.slice(editStart, removeStart);
  const removeHandler = core.slice(removeStart, splitStart);
  const submitStart = core.indexOf("$('txForm').addEventListener('submit'");
  const resetStart = core.indexOf('function resetTransactionForm()', submitStart);
  assert.ok(submitStart >= 0 && resetStart > submitStart, 'transaction form submit handler must exist');
  const submitHandler = core.slice(submitStart, resetStart);
  assert.match(submitHandler, /if\(editingTransactionId!==null\)[\s\S]*?save\(\)/, 'successful edits must use the shared save path');
  assert.match(removeHandler, /save\(\)/, 'successful deletions must use the shared save path');
  assert.match(editHandler, /x\.loanId\|\|x\.debtId\|\|x\.checkId/, 'linked financial transactions must not be edited outside their owning workflow');
  assert.match(removeHandler, /x\.loanId\|\|x\.checkId/, 'loan and check transactions must not be deleted outside their owning workflow');

  const security = read('app-security.js');
  const sync = extractFunction(security, 'syncAccountingSourcesInternal');
  assert.match(sync, /const manual=journalEntries\.filter\(v=>!v\.sourceKey\|\|String\(v\.sourceKey\)\.startsWith\('closing:'\)\|\|String\(v\.sourceKey\)\.startsWith\('business:'\)\|\|String\(v\.sourceKey\)\.startsWith\('financial-posting:'\)\)/, 'manual, closing, business and central posting vouchers must survive source reconciliation');
  assert.match(sync, /const manual=journalEntries\.filter[\s\S]*?next=\[\.\.\.manual,\.\.\.generated\]/, 'source-generated vouchers must be rebuilt from current financial records, removing stale entries after deletion');
});




test('generated journal lines treat an omitted debit or credit side as zero', () => {
  const security = read('app-security.js');
  const blockStart = security.indexOf('const normalized=lines.map(x=>{');
  const returnLine = security.indexOf('return {accountCode,debit,credit};', blockStart);
  const blockEnd = security.indexOf('});', returnLine);
  assert.ok(blockStart >= 0 && returnLine > blockStart && blockEnd > returnLine,
    'generated voucher normalization must be present');
  const normalize = new Function('lines', 'chartAccounts', 'key', 'console',
    security.slice(blockStart, blockEnd + 3) + '; return normalized;');
  const rows = normalize([
    { accountCode: '5200', debit: 450000 },
    { accountCode: '1001', credit: 450000 }
  ], [{ code: '5200' }, { code: '1001' }], 'tx:1', { error() {} });
  assert.deepEqual(rows, [
    { accountCode: '5200', debit: 450000, credit: 0 },
    { accountCode: '1001', debit: 0, credit: 450000 }
  ]);
});

const accountingSecuritySource = read('app-security.js');
const accountingDateValidator = extractFunction(accountingSecuritySource, 'accountingValidIsoDate');
const accountingHistoryFilter = extractFunction(accountingSecuritySource, 'accountingEffectiveHistory');
const validAccountingDate = new Function(accountingDateValidator + ';return accountingValidIsoDate;')();
const filterAccountingHistory = new Function('todayIso', accountingDateValidator + ';' + accountingHistoryFilter + ';return accountingEffectiveHistory;')(() => '2026-12-14');

test('accounting history rejects impossible ISO dates instead of normalizing them into another period', () => {
  assert.equal(validAccountingDate('2026-02-28'), true);
  assert.equal(validAccountingDate('2024-02-29'), true);
  assert.equal(validAccountingDate('2026-02-31'), false);
  assert.equal(validAccountingDate('2026-13-01'), false);
  assert.deepEqual(filterAccountingHistory([
    { date: '2026-02-28', value: 100 },
    { date: '2026-02-31', value: 200 },
    { date: '2026-13-01', value: 300 },
    { date: '2027-01-01', value: 400 }
  ], '2026-12-14'), [{ date: '2026-02-28', value: 100 }]);
});


test('account balance: loan interest cash flow is counted once for borrowed and lent loans', () => {
  for (const direction of ['borrowed','lent']) {
    const loanId=direction==='borrowed'?11:12;
    const income=direction==='lent';
    const api=makeBalanceApi({
      accounts:['cash'],openingBalances:{cash:2000},openingDates:{cash:'2026-01-01'},
      loans:[{
        id:loanId,account:'cash',direction,principal:1000,annualRate:12,months:12,startDate:'2026-12-01',
        payments:[{id:loanId+100,number:1,date:'2026-12-05',principal:80,interest:20,amount:100}],
        prepayments:[],settlement:null
      }],
      items:[{id:loanId+200,account:'cash',type:income?'income':'expense',amount:20,date:'2026-12-05',loanId}]
    });
    assert.equal(api.accountBalance('cash'),income?1100:2900);
  }
});

test('loan interest is posted once in the installment voucher and matches the cash balance', () => {
  const result=reconcileGeneratedJournal({
    accounts:['cash'],openingBalances:{cash:2000},openingDates:{cash:'2026-01-01'},
    loans:[{
      id:8,account:'cash',direction:'borrowed',principal:1000,annualRate:12,months:12,startDate:'2026-12-01',
      payments:[{id:81,number:1,date:'2026-12-05',principal:80,interest:20,amount:100}],
      prepayments:[],settlement:null
    }],
    items:[{id:82,account:'cash',type:'expense',amount:20,date:'2026-12-05',loanId:8}]
  });
  assert.deepEqual(result.reconciliation.cash,[]);
  assert.equal(result.journalEntries.filter(entry=>entry.sourceKey==='loan-payment:8:81').length,1);
  assert.equal(result.journalEntries.some(entry=>entry.sourceKey==='tx:82'),false);
  const cashCode=result.chartAccounts.find(account=>account.sourceKey==='cash:cash').code;
  const cashBalance=result.journalEntries.flatMap(entry=>entry.lines).filter(line=>line.accountCode===cashCode)
    .reduce((sum,line)=>sum+Number(line.debit||0)-Number(line.credit||0),0);
  assert.equal(cashBalance,2900);
});


test('opening-date reconciliation offsets pre-opening cash activity without duplicating it', () => {
  const result = reconcileGeneratedJournal({
    todayIso: '2026-12-15',
    accounts: ['cash'],
    openingBalances: { cash: 500 },
    openingDates: { cash: '2026-12-05' },
    items: [
      { id: 1, account: 'cash', type: 'income', amount: 1000, date: '2026-12-01' },
      { id: 2, account: 'cash', type: 'income', amount: 200, date: '2026-12-06' }
    ]
  });
  assert.deepEqual(result.reconciliation.cash, []);
  assert.equal(result.journalEntries.filter(entry => entry.sourceKey === 'opening-history:cash').length, 1);
  assert.equal(result.journalEntries.filter(entry => entry.sourceKey === 'opening:cash').length, 1);
  assert.deepEqual(result.reconciliation.balanceSheet, { difference: 0, invalid: false });
});

test('opening-date reconciliation preserves loan cash movements after the cutoff', () => {
  const result = reconcileGeneratedJournal({
    todayIso: '2026-12-15',
    accounts: ['cash'],
    openingBalances: { cash: 500 },
    openingDates: { cash: '2026-12-05' },
    loans: [{
      id: 21, account: 'cash', direction: 'borrowed', principal: 1000, annualRate: 12, months: 12,
      startDate: '2026-12-01',
      payments: [{ id: 22, number: 1, date: '2026-12-06', principal: 80, interest: 20, amount: 100 }],
      prepayments: [], settlement: null
    }],
    items: [{ id: 23, account: 'cash', type: 'expense', amount: 20, date: '2026-12-06', loanId: 21 }]
  });
  assert.deepEqual(result.reconciliation.cash, []);
  assert.deepEqual(result.reconciliation.balanceSheet, { difference: 0, invalid: false });
  assert.equal(result.journalEntries.filter(entry => entry.sourceKey === 'opening-history:cash').length, 1);
  assert.equal(result.journalEntries.filter(entry => entry.sourceKey === 'loan-open:21').length, 1);
  assert.equal(result.journalEntries.filter(entry => entry.sourceKey === 'loan-payment:21:22').length, 1);
});

test('opening-date reconciliation keeps transfers balanced when accounts have different opening dates', () => {
  const result = reconcileGeneratedJournal({
    todayIso: '2026-12-15',
    accounts: ['cash', 'bank'],
    openingBalances: { cash: 500, bank: 200 },
    openingDates: { cash: '2026-12-05', bank: '2026-12-07' },
    transfers: [{ id: 9, from: 'cash', to: 'bank', amount: 100, date: '2026-12-03' }]
  });
  assert.deepEqual(result.reconciliation.cash, []);
  assert.deepEqual(result.reconciliation.balanceSheet, { difference: 0, invalid: false });
  assert.equal(result.journalEntries.filter(entry => entry.sourceKey === 'opening-history:cash').length, 1);
  assert.equal(result.journalEntries.filter(entry => entry.sourceKey === 'opening-history:bank').length, 1);
});

test('encrypted vault write failures are surfaced to the user', () => {
  assert.match(core, /addEventListener\(['"]hesabyar-vault-error['"]/);
  assert.match(core, /تغییرات اخیر هنوز در مخزن رمزگذاری‌شده ثبت نشده‌اند/);
  assert.match(core, /فایل پشتیبان رمزگذاری‌شده بگیر/);
});


test('accounting balance records reject malformed identities, values and history before journal generation', () => {
  const security = read('app-security.js');
  const validatorSource = extractFunction(security, 'accountingValidateBalanceRecords');
  const dateValidatorSource = extractFunction(security, 'accountingValidIsoDate');
  const validate = new Function('accountingValidIsoDate', dateValidatorSource + ';' + validatorSource + ';return accountingValidateBalanceRecords;')(
    new Function(dateValidatorSource + ';return accountingValidIsoDate;')()
  );
  const valid = [{ id: 1, title: 'دارایی', value: 100, createdAt: '2026-12-01',
    history: [{ date: '2026-12-01', value: 100 }] }];
  assert.equal(validate(valid, 'دارایی‌ها'), true);
  for (const invalid of [
    [{ id: 1, title: 'الف', value: 100 }, { id: 1, title: 'ب', value: 200 }],
    [{ id: 1, title: ' ', value: 100 }],
    [{ id: 1, title: 'دارایی', value: true }],
    [{ id: 1, title: 'دارایی', value: '' }],
    [{ id: 1, title: 'دارایی', value: -1 }],
    [{ id: 1, title: 'دارایی', value: 100, history: {} }],
    [{ id: 1, title: 'دارایی', value: 100, history: [{ date: '2026-02-31', value: 100 }] }]
  ]) assert.throws(() => validate(invalid, 'دارایی‌ها'));
  assert.throws(() => validate(null, 'بدهی‌ها'));
  assert.throws(() => validate([{ id: 1, title: 'بدهی', value: 100, createdAt: '2026-13-01' }], 'بدهی‌ها'));
});


test('closed fiscal periods reject manual journal creation, edit, and deletion through the shared date guard',()=>{
 const security=read('app-security.js');
 assert.ok(security.includes("accountingAssertPeriodOpen(date,editing?"));
 assert.ok(security.includes("accountingAssertPeriodOpen(date,editing?"));
 const guard=extractFunction(security,'accountingAssertPeriodOpen');
 const closed=[{sourceKey:'closing:1404'}];
 const isoToJalali=date=>date.startsWith('2025-')?'1404/12/29':'1405/01/01';
 const faDigits=value=>String(value);
 const fsValidIsoDate=value=>/^\d{4}-\d{2}-\d{2}$/.test(value)&&!Number.isNaN(Date.parse(value+'T12:00:00'));
 const check=new Function('date','operation','journalEntries','isoToJalali','faDigits','fsValidIsoDate',guard+';return accountingAssertPeriodOpen(date,operation);');
 assert.throws(()=>check('2025-03-20','ثبت سند',closed,isoToJalali,faDigits,fsValidIsoDate),/دوره مالی 1404 بسته است/);
 assert.equal(check('2026-03-21','ثبت سند',closed,isoToJalali,faDigits,fsValidIsoDate),true);
 assert.throws(()=>check('invalid','ثبت سند',closed,isoToJalali,faDigits,fsValidIsoDate),/تاریخ عملیات مالی معتبر نیست/);
});

test('generated ledger reconciliation rejects changes to entries in a closed year',()=>{
 const security=read('app-security.js');
 const guard=extractFunction(security,'accountingAssertPeriodOpen');
 const compare=extractFunction(security,'accountingAssertGeneratedPeriodsOpen');
 const closed=[{sourceKey:'closing:1404'}];
 const isoToJalali=date=>date.startsWith('2025-')?'1404/12/29':'1405/01/01';
 const faDigits=value=>String(value);
 const fsValidIsoDate=value=>/^\d{4}-\d{2}-\d{2}$/.test(value)&&!Number.isNaN(Date.parse(value+'T12:00:00'));
 const run=new Function('previousEntries','nextEntries','journalEntries','isoToJalali','faDigits','fsValidIsoDate',guard+';'+compare+';return accountingAssertGeneratedPeriodsOpen(previousEntries,nextEntries);');
 const before=[{sourceKey:'tx:1',date:'2025-02-01',lines:[{debit:10,credit:0}]}];
 const changed=[{sourceKey:'tx:1',date:'2025-02-01',lines:[{debit:20,credit:0}]}];
 assert.throws(()=>run(before,changed,closed,isoToJalali,faDigits,fsValidIsoDate),/دوره مالی 1404 بسته است/);
 assert.throws(()=>run(before,[],closed,isoToJalali,faDigits,fsValidIsoDate),/دوره مالی 1404 بسته است/);
 assert.equal(run(before,before,closed,isoToJalali,faDigits,fsValidIsoDate),true);
});

test('business voucher persistence delegates to the central closed-period guard',()=>{
 const source=read('business-operations.js');
 assert.ok(source.includes("window.HesabyarAccountingPeriods.assertOpen(next.voucher.date"));
});
