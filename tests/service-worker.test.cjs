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
  let skipWaitingCalls = 0;
  const self = {
    registration: { scope },
    clients: { claim: async () => {}, matchAll: async () => [{ id: 'tab-1' }] },
    addEventListener(name, callback) { handlers[name] = callback; },
    skipWaiting: async () => { skipWaitingCalls++; }
  };
  vm.runInNewContext(source, { self, caches, fetch: fetchImpl, URL, Promise, Response });
  return { handlers, store, self, get skipWaitingCalls() { return skipWaitingCalls; } };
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
  assert.ok(manifest.icons.some(icon => icon.sizes === '512x512' && String(icon.purpose).includes('maskable')));
  assert.ok(source.includes("'./icons/icon-192.png'"));
  assert.ok(source.includes("'./icons/icon-512.png'"));
});


test('install does not force activation and failed precache removes only the new cache', () => {
  const start = source.indexOf("addEventListener('install'");
  const end = source.indexOf("addEventListener('message'", start);
  assert.ok(start >= 0 && end > start, 'install handler must exist before message handler');
  const install = source.slice(start, end);
  assert.ok(!install.includes('skipWaiting('), 'install must not call skipWaiting');
  assert.ok(install.includes('caches.delete(C)'), 'failed precache must discard the new cache');
});

test('SKIP_WAITING activates only when one app tab is open', async () => {
  const harness = createHarness(async () => new Response('ok'));
  let completion;
  harness.handlers.message({
    data: { type: 'SKIP_WAITING' },
    source: { postMessage() {} },
    waitUntil(promise) { completion = promise; }
  });
  await completion;
  assert.equal(harness.skipWaitingCalls, 1);
});

test('SKIP_WAITING is refused when multiple app tabs are open', async () => {
  const harness = createHarness(async () => new Response('ok'));
  harness.self.clients.matchAll = async () => [{ id: 'tab-1' }, { id: 'tab-2' }];
  const messages = [];
  let completion;
  harness.handlers.message({
    data: { type: 'SKIP_WAITING' },
    source: { postMessage(message) { messages.push(message); } },
    waitUntil(promise) { completion = promise; }
  });
  await completion;
  assert.equal(harness.skipWaitingCalls, 0);
  assert.equal(messages.length, 1);
  assert.equal(messages[0].type, 'UPDATE_BLOCKED_MULTITAB');
  assert.equal(messages[0].openTabs, 2);
});

test('GET_VERSION message reports version and cache name', () => {
  assert.match(source, /GET_VERSION/);
  assert.match(source, /type:['"]VERSION['"]/);
  assert.match(source, /version:APP_VERSION/);
  assert.match(source, /cache:C/);
});

test('activate deletes only old Hesabyar caches and then claims clients', () => {
  assert.ok(source.includes('key.startsWith(CACHE_PREFIX)'));
  assert.ok(source.includes('key !== C'));
  assert.ok(source.includes('self.clients.claim()'));
});

test('version and cache name are explicit constants', () => {
  assert.ok(source.includes("const APP_VERSION='1.1.6'"));
  assert.ok(source.includes("const C='hesabyar-pwa-v220'"));
});
