'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

test('accounting source sync preserves centralized financial posting vouchers', () => {
  const source = fs.readFileSync(path.join(__dirname, '..', 'app-security.js'), 'utf8');
  const start = source.indexOf('function syncAccountingSourcesInternal()');
  assert.notEqual(start, -1, 'accounting sync implementation must exist');
  const end = source.indexOf('\nfunction syncAccountingSources()', start);
  assert.notEqual(end, -1, 'accounting sync boundary must exist');
  const sync = source.slice(start, end);
  assert.match(
    sync,
    /journalEntries\.filter\(v=>!v\.sourceKey\|\|String\(v\.sourceKey\)\.startsWith\('closing:'\)\|\|String\(v\.sourceKey\)\.startsWith\('business:'\)\|\|String\(v\.sourceKey\)\.startsWith\('financial-posting:'\)\)/,
    'financial-posting vouchers must be retained alongside manual, closing, and business vouchers'
  );
});
