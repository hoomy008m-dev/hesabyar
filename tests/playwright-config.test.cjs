'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

test('functional E2E keeps service workers blocked; PWA suite allows them', () => {
  const main = read('playwright.config.cjs');
  const pwa = read('playwright.pwa.config.cjs');
  assert.ok(main.includes("serviceWorkers: 'block'"));
  assert.ok(pwa.includes("serviceWorkers: 'allow'"));
  assert.ok(pwa.includes("testDir: './tests/e2e-pwa'"));
});

test('PWA suite has separate desktop and mobile projects', () => {
  const pwa = read('playwright.pwa.config.cjs');
  assert.ok(pwa.includes("name: 'pwa-desktop'"));
  assert.ok(pwa.includes("name: 'pwa-mobile'"));
});
