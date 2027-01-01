'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const platform = fs.readFileSync(path.join(root, 'types/platform.ts'), 'utf8');
const manifest = fs.readFileSync(path.join(root, 'types/industry-manifest.ts'), 'utf8');
const expected = [
  'general', 'restaurant', 'retail', 'manufacturing', 'services', 'clinic',
  'education', 'apparel', 'watch', 'mobile', 'supermarket', 'autoparts'
];

test('typed manifest covers every supported industry profile exactly once', () => {
  const union = platform.match(/export type IndustryKey =([\\s\\S]*?);/);
  assert.ok(union, 'IndustryKey contract must exist');
  const platformKeys = [...union[1].matchAll(/"([a-z]+)"/g)].map(match => match[1]);
  assert.deepEqual(platformKeys, expected);
  const keys = [...manifest.matchAll(/^  ([a-z]+): \\{/gm)].map(match => match[1]);
  assert.deepEqual(keys, expected);
});

test('each industry declares shell, navigation, workflows, forms, KPIs, reports, permissions and modules', () => {
  for (const key of expected) {
    const start = manifest.indexOf('  ' + key + ': {');
    const next = manifest.indexOf('\\n  },', start);
    assert.notEqual(start, -1, key + ' manifest is missing');
    const block = manifest.slice(start, next === -1 ? manifest.length : next);
    assert.match(block, new RegExp('key: "' + key + '"'));
    for (const field of ['routeBase:', 'shell:', 'navigation:', 'workflows:', 'forms:', 'kpis:', 'reports:', 'permissions:', 'modules:', 'tenantIsolation:']) {
      assert.ok(block.includes(field), key + ' missing ' + field);
    }
    assert.match(block, /tenantIsolation: "(unverified|partially-tested|verified)"/, key);
  }
});

test('tenant isolation is not overstated and unfinished capabilities remain visible', () => {
  assert.doesNotMatch(manifest, /tenantIsolation: "verified"/);
  assert.match(manifest, /state: "planned"/);
  assert.match(manifest, /state: "partial"/);
  assert.match(manifest, /complete industry shell/i);
});

test('restaurant manifest explicitly tracks KOT, thermal printing and reprint audit', () => {
  const start = manifest.indexOf('  restaurant: {');
  const next = manifest.indexOf('\\n  },', start);
  const block = manifest.slice(start, next);
  for (const capability of ['آشپزخانه و KOT', 'چاپ حرارتی', 'چاپ مجدد و ثبت رویداد']) {
    assert.ok(block.includes(capability), 'restaurant manifest missing ' + capability);
  }
});
