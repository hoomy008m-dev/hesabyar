'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const core = fs.readFileSync(path.resolve(__dirname, '..', 'app-core.js'), 'utf8');

function extractFunction(source, name) {
  const match = new RegExp('function\\s+' + name + '\\s*\\(').exec(source);
  assert.ok(match, 'function ' + name + ' must exist');
  const open = source.indexOf('{', match.index);
  let depth = 0, quote = null, escaped = false;
  for (let i = open; i < source.length; i++) {
    const ch = source[i];
    if (quote) {
      if (escaped) { escaped = false; continue; }
      if (ch === '\\') { escaped = true; continue; }
      if (ch === quote) quote = null;
      continue;
    }
    if (ch === "'" || ch === '"' || ch === '`') { quote = ch; continue; }
    if (ch === '{') depth++;
    if (ch === '}' && --depth === 0) return source.slice(match.index, i + 1);
  }
  throw new Error('Unclosed function ' + name);
}

const limitLine = /const RECURRING_CATCHUP_LIMIT=\d+;/.exec(core);
assert.ok(limitLine, 'RECURRING_CATCHUP_LIMIT must exist');
const processSource = extractFunction(core, 'processRecurring');

const iso = d => d.getUTCFullYear() + '-' + String(d.getUTCMonth() + 1).padStart(2, '0') + '-' + String(d.getUTCDate()).padStart(2, '0');
const shiftDays = (date, n) => { const d = new Date(date + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return iso(d); };

function harness({ today, items = [], recurring, next }) {
  const state = { items, recurring, persisted: 0, saved: 0 };
  const run = new Function('state', 'today', 'next',
    'let items=state.items,recurring=state.recurring;const KEY="items",RECURKEY="recurring";' +
    'const todayIso=()=>today;const nextRecordId=list=>list.reduce((m,x)=>Math.max(m,Number(x.id)||0),0)+1;' +
    'const nextRecurringDate=next;const persistJsonBatch=()=>{state.persisted++};const save=()=>{state.saved++};' +
    limitLine[0] + processSource + ';processRecurring();state.items=items;state.recurring=recurring;return state;');
  return run(state, today, next);
}

const daily = (date, n = 1) => shiftDays(date, n);
const rule = (overrides = {}) => ({ id: 7, active: true, type: 'expense', amount: 1000, category: 'x', account: 'نقدی', title: 't', frequency: 'daily', startDate: '2025-01-01', nextDate: '2025-01-01', ...overrides });

test('a long absence is caught up in a single run, beyond the old 240-item cap', () => {
  const today = '2026-01-31';
  const state = harness({ today, recurring: [rule()], next: d => daily(d) });
  const posted = state.items.filter(x => x.recurringId === 7);
  assert.equal(posted.length, 396);
  assert.equal(state.recurring[0].nextDate, '2026-02-01');
  assert.equal(new Set(posted.map(x => x.recurringDate)).size, 396);
});

test('running again posts nothing new and never duplicates existing entries', () => {
  const today = '2025-03-10';
  const first = harness({ today, recurring: [rule()], next: d => daily(d) });
  const count = first.items.length;
  const again = harness({ today, items: first.items, recurring: first.recurring.map(r => ({ ...r, nextDate: '2025-01-01' })), next: d => daily(d) });
  assert.equal(again.items.length, count);
});

test('a rule whose next date cannot advance does not loop or post twice', () => {
  const state = harness({ today: '2025-06-01', recurring: [rule()], next: d => d });
  assert.equal(state.items.length, 1);
});

test('inactive rules and future rules are left alone', () => {
  const state = harness({ today: '2025-06-01', recurring: [rule({ active: false }), rule({ id: 8, nextDate: '2025-07-01' })], next: d => daily(d) });
  assert.equal(state.items.length, 0);
});


// This integration case deliberately uses the real Jalali date functions from
// app-core.js instead of the injected daily-step stub used by the unit cases.
const jalaliNames = ['isoToJalali', 'jalaliToIso', 'jalaliMonthShift', 'jalaliMonthLength', 'addMonth', 'addMonthGregorian', 'nextRecurringDate'];
const faDigitsLine = /const faDigits=[^\\n]+/.exec(core);
assert.ok(faDigitsLine, 'faDigits must exist for Jalali recurrence integration');
const jalaliApi = new Function(
  "const persianDateFmt=new Intl.DateTimeFormat('en-u-ca-persian',{year:'numeric',month:'numeric',day:'numeric'});" +
  faDigitsLine[0] + ';' +
  jalaliNames.map(name => extractFunction(core, name)).join(';') +
  ';return {' + jalaliNames.join(',') + '};'
)();

test('catch-up advances monthly occurrences with the real Jalali calendar and original anchor day', () => {
  const anchor = jalaliApi.jalaliToIso('1405/01/31');
  const today = jalaliApi.jalaliToIso('1405/08/01');
  const state = harness({
    today,
    recurring: [rule({ frequency: 'monthly', startDate: anchor, nextDate: anchor })],
    next: (date, frequency, startDate) => jalaliApi.nextRecurringDate(date, frequency, startDate)
  });
  const posted = state.items.filter(x => x.recurringId === 7);
  assert.deepEqual(posted.map(x => jalaliApi.isoToJalali(x.recurringDate)),
    ['1405/01/31', '1405/02/31', '1405/03/31', '1405/04/31', '1405/05/31', '1405/06/31', '1405/07/30']);
  assert.equal(jalaliApi.isoToJalali(state.recurring[0].nextDate), '1405/08/31');
});
