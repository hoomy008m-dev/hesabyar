'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

test('functional E2E keeps service workers blocked; PWA suite allows them', () => {
  const main = read('playwright.config.cjs');
  const pwa = read('playwright.pwa.config.cjs');
  assert.match(main, /serviceWorkers:\\s*'block'/);
  assert.match(pwa, /serviceWorkers:\\s*'allow'/);
  assert.match(pwa, /testDir:\\s*'\\.\\/tests\\/e2e-pwa'/);
});

test('PWA suite has separate desktop and mobile projects', () => {
  const pwa = read('playwright.pwa.config.cjs');
  assert.match(pwa, /name:\\s*'pwa-desktop'/);
  assert.match(pwa, /name:\\s*'pwa-mobile'/);
});
