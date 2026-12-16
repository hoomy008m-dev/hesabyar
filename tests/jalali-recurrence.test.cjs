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

const names = ['isoToJalali', 'jalaliToIso', 'jalaliMonthShift', 'jalaliMonthLength', 'addMonth', 'addMonthGregorian', 'nextRecurringDate'];
const faDigitsLine = /const faDigits=[^\n]+/.exec(core);
assert.ok(faDigitsLine, 'faDigits must exist');
const api = new Function(
  "const persianDateFmt=new Intl.DateTimeFormat('en-u-ca-persian',{year:'numeric',month:'numeric',day:'numeric'});" +
  faDigitsLine[0] + ';' +
  names.map(n => extractFunction(core, n)).join(';') +
  ';return {' + names.join(',') + '};'
)();

const series = (start, step, count, anchor = start) => {
  const out = [start];
  for (let i = 1; i < count; i++) out.push(step(out[i - 1], anchor));
  return out.map(api.isoToJalali);
};

test('monthly recurrence keeps the same Jalali day from the first of Farvardin', () => {
  const start = api.jalaliToIso('1405/01/01');
  assert.deepEqual(series(start, d => api.nextRecurringDate(d, 'monthly', start), 5),
    ['1405/01/01', '1405/02/01', '1405/03/01', '1405/04/01', '1405/05/01']);
});

test('day 31 is clamped to the length of each Jalali month and never skips a month', () => {
  const start = api.jalaliToIso('1405/06/31');
  assert.deepEqual(series(start, d => api.nextRecurringDate(d, 'monthly', start), 4),
    ['1405/06/31', '1405/07/30', '1405/08/30', '1405/09/30']);
  const anchor = api.jalaliToIso('1405/01/31');
  assert.equal(api.isoToJalali(api.addMonth(anchor, 6, anchor)), '1405/07/30');
});

test('Esfand length follows the Jalali leap year and the anchor day is restored', () => {
  assert.equal(api.jalaliMonthLength(1403, 12), 30);
  assert.equal(api.jalaliMonthLength(1404, 12), 29);
  const anchor = api.jalaliToIso('1405/11/30');
  assert.equal(api.isoToJalali(api.addMonth(anchor, 1, anchor)), '1405/12/29');
  assert.equal(api.isoToJalali(api.addMonth(anchor, 2, anchor)), '1406/01/30');
});

test('yearly recurrence stays on the same Jalali month and day', () => {
  const start = api.jalaliToIso('1405/03/15');
  assert.deepEqual(series(start, d => api.nextRecurringDate(d, 'yearly', start), 3),
    ['1405/03/15', '1406/03/15', '1407/03/15']);
  const leap = api.jalaliToIso('1403/12/30');
  assert.equal(api.isoToJalali(api.nextRecurringDate(leap, 'yearly', leap)), '1404/12/29');
});

test('negative offsets and loan-length spans stay on the Jalali calendar', () => {
  const start = api.jalaliToIso('1405/07/10');
  assert.equal(api.isoToJalali(api.addMonth(start, -7, start)), '1404/12/10');
  assert.equal(api.isoToJalali(api.addMonth(start, 120, start)), '1415/07/10');
});

test('jalaliToIso agrees with isoToJalali for every day of several years', () => {
  const day = new Date(2024, 0, 1, 12);
  for (let i = 0; i < 365 * 4; i++, day.setDate(day.getDate() + 1)) {
    const iso = day.getFullYear() + '-' + String(day.getMonth() + 1).padStart(2, '0') + '-' + String(day.getDate()).padStart(2, '0');
    assert.equal(api.jalaliToIso(api.isoToJalali(iso)), iso);
  }
  assert.equal(api.jalaliToIso('1404/12/30'), null);
  assert.ok(api.jalaliToIso('1403/12/30'));
});
