'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const source = fs.readFileSync(require('node:path').join(__dirname, '..', 'sw.js'), 'utf8');
const scope = 'https://example.test/hesabyar/';
const cacheName = source.match(/const C=['"](hesabyar-pwa-v[0-9]+)['"];/)[1];
const appIndex = scope + 'index.html';

function createHarness(fetchImpl, seedIndex = true) {
  const handlers = {};
  const store = new Map();
  let skipWaitingCalls = 0;
  if (seedIndex) store.set(appIndex, new Response('cached app shell', { status: 200 }));
  const cache = {
    async match(key) {
      return store.get(typeof key === 'string' ? key : key.url);
    },
    async put(key, response) {
      store.set(typeof key === 'string' ? key : key.url, response);
    }
  };
  const caches = {
    async open(name) {
      assert.equal(name, cacheName);
      return cache;
    },
    async keys() { return [cacheName]; },
    async delete() { return true; }
  };
  const self = {
    registration: { scope },
    clients: { claim: async () => {} },
    addEventListener(name, callback) { handlers[name] = callback; },
    skipWaiting: async () => { skipWaitingCalls += 1; }
  };
  vm.runInNewContext(source, { self, caches, fetch: fetchImpl, URL, Promise, Response });
  return { handlers, store, skipWaitingCalls: () => skipWaitingCalls };
}

async function requestNavigation(harness) {
  let responsePromise;
  harness.handlers.fetch({
    request: { method: 'GET', mode: 'navigate', url: scope },
    respondWith(value) { responsePromise = value; }
  });
  assert.ok(responsePromise, 'navigation request must be intercepted');
  return responsePromise;
}


test('service worker keeps updates waiting until the app explicitly authorizes activation', async () => {
  const harness = createHarness(async () => new Response('asset', { status: 200 }));
  let installPromise;
  harness.handlers.install({ waitUntil(value) { installPromise = value; } });
  assert.ok(installPromise, 'install must wait for all precache assets');
  await installPromise;
  assert.equal(harness.skipWaitingCalls(), 0, 'install must not force activation');

  harness.handlers.message({ data: { type: 'SKIP_WAITING' } });
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(harness.skipWaitingCalls(), 1, 'explicit app authorization may activate the waiting worker');
});

test('service worker serves the cached app shell when navigation is offline', async () => {
  const harness = createHarness(async () => { throw new Error('offline'); });
  const response = await requestNavigation(harness);
  assert.equal(response.status, 200);
  assert.equal(await response.text(), 'cached app shell');
});

test('service worker falls back to the cached app shell for server errors', async () => {
  const harness = createHarness(async () => new Response('temporarily unavailable', { status: 503 }));
  const response = await requestNavigation(harness);
  assert.equal(response.status, 200);
  assert.equal(await response.text(), 'cached app shell');
});

test('service worker serves fresh navigation and refreshes the offline app shell', async () => {
  const harness = createHarness(async () => new Response('fresh app shell', { status: 200 }));
  const response = await requestNavigation(harness);
  assert.equal(await response.text(), 'fresh app shell');
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(await harness.store.get(scope).text(), 'fresh app shell');
  assert.equal(await harness.store.get(appIndex).text(), 'cached app shell');
});

test('service worker returns a network error when no offline shell exists', async () => {
  const harness = createHarness(async () => { throw new Error('offline'); }, false);
  const response = await requestNavigation(harness);
  assert.equal(response.type, 'error');
});

test('service worker uses a new cache namespace for the updated app shell', () => {
  const match = source.match(/const C=['"]hesabyar-pwa-v(\d+)['"]/);
  assert.ok(match, 'service worker cache namespace must be versioned');
  assert.ok(Number(match[1]) >= 205, 'updated app shell must use the refreshed cache namespace');
});

test('service worker fetches Supabase configuration network-first and refreshes its offline copy', async () => {
  const harness = createHarness(async () => new Response('fresh cloud config', { status: 200 }));
  let responsePromise;
  harness.handlers.fetch({
    request: { method: 'GET', mode: 'cors', url: scope + 'cloud-config.js' },
    respondWith(value) { responsePromise = value; }
  });
  assert.ok(responsePromise, 'cloud config request must be intercepted');
  const response = await responsePromise;
  assert.equal(await response.text(), 'fresh cloud config');
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(await harness.store.get(scope + 'cloud-config.js').text(), 'fresh cloud config');
});

test('service worker falls back to cached Supabase configuration while offline', async () => {
  const harness = createHarness(async () => { throw new Error('offline'); });
  harness.store.set(scope + 'cloud-config.js', new Response('cached cloud config', { status: 200 }));
  let responsePromise;
  harness.handlers.fetch({
    request: { method: 'GET', mode: 'cors', url: scope + 'cloud-config.js' },
    respondWith(value) { responsePromise = value; }
  });
  assert.ok(responsePromise, 'cloud config request must be intercepted');
  const response = await responsePromise;
  assert.equal(await response.text(), 'cached cloud config');
});

test('PWA manifest declares valid 192 and 512 PNG icons and precaches them', () => {
  const manifest = JSON.parse(fs.readFileSync(require('node:path').join(__dirname, '..', 'manifest.webmanifest'), 'utf8'));
  const icon192 = fs.readFileSync(require('node:path').join(__dirname, '..', 'icons', 'icon-192.png'));
  const icon512 = fs.readFileSync(require('node:path').join(__dirname, '..', 'icons', 'icon-512.png'));
  assert.equal(icon192.readUInt32BE(16), 192);
  assert.equal(icon192.readUInt32BE(20), 192);
  assert.equal(icon512.readUInt32BE(16), 512);
  assert.equal(icon512.readUInt32BE(20), 512);
  assert.ok(manifest.icons.some(icon => icon.sizes === '192x192' && icon.src === 'icons/icon-192.png'));
  assert.ok(manifest.icons.some(icon => icon.sizes === '512x512' && icon.purpose === 'maskable'));
  assert.ok(source.includes("'./icons/icon-192.png'"));
  assert.ok(source.includes("'./icons/icon-512.png'"));
});
