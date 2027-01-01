'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const manifest = fs.readFileSync(path.join(root, 'types/industry-manifests.ts'), 'utf8');
const profiles = fs.readFileSync(path.join(root, 'industry-profile.js'), 'utf8');
const expected = ['general','restaurant','retail','manufacturing','services','clinic','education','apparel','watch','mobile','supermarket','autoparts'];

test('typed industry manifest covers every accepted industry profile exactly once', () => {
  const keys = [...manifest.matchAll(/^  ([a-z]+): \{/gm)].map(match => match[1]);
  assert.deepEqual(keys, expected);
  for (const key of expected) assert.match(profiles, new RegExp("'" + key + "'"));
});

test('every manifest declares the complete panel contract and an honest non-complete status', () => {
  for (const key of expected) {
    const start = manifest.indexOf('  ' + key + ': {');
    const next = manifest.indexOf('\n  },', start);
    assert.notEqual(start, -1, key);
    const block = manifest.slice(start, next === -1 ? manifest.length : next);
    for (const field of ['routeBase:', 'shell:', 'navigation:', 'workflows:', 'forms:', 'kpis:', 'reports:', 'permissions:', 'modules:', 'implementationStatus:', 'limitations:']) {
      assert.ok(block.includes(field), key + ' missing ' + field);
    }
    assert.match(block, /implementationStatus: "(partial|planned)"/, key);
    assert.doesNotMatch(block, /implementationStatus: "complete"/, key);
  }
});

test('manifest explicitly refuses to equate module wiring with a completed independent shell', () => {
  assert.match(manifest, /do not prove a complete independent shell/i);
  assert.match(manifest, /Tenant isolation and complete end-to-end workflows are not yet certified/);
  for (const key of ['watch', 'mobile', 'supermarket', 'autoparts']) {
    const start = manifest.indexOf('  ' + key + ': {');
    const next = manifest.indexOf('\n  },', start);
    assert.match(manifest.slice(start, next), /implementationStatus: "planned"/, key);
  }
});
