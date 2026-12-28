'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const src = fs.readFileSync(path.join(__dirname, '..', 'supabase', 'functions', '_shared', 'payments.js'), 'utf8');
const load = () => import('data:text/javascript;base64,' + Buffer.from(src).toString('base64'));
const W = '11111111-1111-4111-8111-111111111111', U = '22222222-2222-4222-8222-222222222222';
const env = { SUPABASE_URL: 'https://x.supabase.co', SUPABASE_ANON_KEY: 'anon', SUPABASE_SERVICE_ROLE_KEY: 'srv', ZARINPAL_MERCHANT_ID: 'm-id', PAYMENT_CALLBACK_URL: 'https://x.supabase.co/functions/v1/payment-verify', PAYMENT_RETURN_URL: 'https://app.example/account.html', ALLOWED_ORIGIN: 'https://app.example' };
const ok = (b, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { 'content-type': 'application/json' } });
function fake(handlers) { const calls = []; const f = async (url, init = {}) => { calls.push({ url: String(url), body: init.body ? JSON.parse(init.body) : null, headers: init.headers }); for (const [m, h] of handlers) if (String(url).includes(m)) return h(init, calls); throw new Error('unexpected ' + url); }; f.calls = calls; return f; }
const post = body => new Request('https://f/payment-start', { method: 'POST', headers: { authorization: 'Bearer tok', 'content-type': 'application/json' }, body: JSON.stringify(body) });

test('start: amount comes from the database, never from the browser', async () => {
  const { startPayment } = await load();
  const f = fake([['/auth/v1/user', () => ok({ id: U })], ['start_payment_intent', () => ok([{ intent_id: 'i1', amount_toman: 150000 }])], ['request.json', () => ok({ data: { code: 100, authority: 'A00000000000000000000000000000001' } })], ['attach_payment_authority', () => ok(true)]]);
  const r = await startPayment(post({ workspaceId: W, planCode: 'pm', amount: 1 }), env, f);
  assert.equal(r.status, 200);
  assert.equal((await r.json()).url, 'https://payment.zarinpal.com/pg/StartPay/A00000000000000000000000000000001');
  const gw = f.calls.find(c => c.url.includes('request.json')).body;
  assert.deepEqual([gw.amount, gw.currency, gw.merchant_id], [150000, 'IRT', 'm-id']);
  assert.equal(f.calls.find(c => c.url.includes('start_payment_intent')).body.p_user, U);
  const attachFailed = fake([['/auth/v1/user', () => ok({ id: U })], ['start_payment_intent', () => ok([{ intent_id: 'i3', amount_toman: 5 }])], ['request.json', () => ok({ data: { code: 100, authority: 'A00000000000000000000000000000003' } })], ['attach_payment_authority', () => ok(false)], ['fail_payment_intent', () => ok(null)]]);
  assert.equal((await startPayment(post({ workspaceId: W, planCode: 'pm' }), env, attachFailed)).status, 502);
  assert.ok(attachFailed.calls.some(c => c.url.includes('fail_payment_intent')), 'unattached authority closes the intent and never returns a checkout URL');
});

test('start: rejects anonymous callers, bad input, unconfigured gateway, non-admin members and gateway refusals', async () => {
  const { startPayment } = await load();
  assert.equal((await startPayment(post({ workspaceId: W, planCode: 'pm' }), { ...env, ZARINPAL_MERCHANT_ID: '' }, fake([]))).status, 503);
  assert.equal((await startPayment(post({ workspaceId: W, planCode: 'pm' }), env, fake([['/auth/v1/user', () => ok({}, 401)]]))).status, 401);
  assert.equal((await startPayment(post({ workspaceId: 'bad', planCode: 'pm' }), env, fake([['/auth/v1/user', () => ok({ id: U })]]))).status, 400);
  const denied = fake([['/auth/v1/user', () => ok({ id: U })], ['start_payment_intent', () => ok({ code: '42501', message: 'x' }, 403)]]);
  assert.equal((await startPayment(post({ workspaceId: W, planCode: 'pm' }), env, denied)).status, 403);
  const refused = fake([['/auth/v1/user', () => ok({ id: U })], ['start_payment_intent', () => ok([{ intent_id: 'i1', amount_toman: 5 }])], ['request.json', () => ok({ errors: { code: -9 } })], ['fail_payment_intent', () => ok(null)]]);
  assert.equal((await startPayment(post({ workspaceId: W, planCode: 'pm' }), env, refused)).status, 502);
  assert.ok(refused.calls.some(c => c.url.includes('fail_payment_intent')));
  const unavailable = fake([['/auth/v1/user', () => ok({ id: U })], ['start_payment_intent', () => ok([{ intent_id: 'i2', amount_toman: 5 }])], ['request.json', () => { throw new Error('network down'); }], ['fail_payment_intent', () => ok(null)]]);
  assert.equal((await startPayment(post({ workspaceId: W, planCode: 'pm' }), env, unavailable)).status, 502);
  assert.ok(unavailable.calls.some(c => c.url.includes('fail_payment_intent')), 'network failure closes the orphaned intent');
  const preflight = await startPayment(new Request('https://f', { method: 'OPTIONS' }), env, fake([]));
  assert.equal(preflight.headers.get('access-control-allow-origin'), 'https://app.example');
  assert.equal(preflight.headers.get('access-control-allow-methods'), 'POST, OPTIONS');
});

const cb = q => new Request('https://f/payment-verify?' + q);
const AUTH = 'A00000000000000000000000000000001';

test('verify: activates only after a server-to-server verify with the stored amount', async () => {
  const { verifyPayment } = await load();
  const f = fake([['payment_intent_by_authority', () => ok([{ intent_id: 'i1', amount_toman: 150000, status: 'pending' }])], ['verify.json', () => ok({ data: { code: 100, ref_id: 98765 } })], ['activate_paid_subscription', () => ok('sub-1')]]);
  const r = await verifyPayment(cb('Authority=' + AUTH + '&Status=OK'), env, f);
  assert.equal(r.status, 303);
  assert.equal(r.headers.get('location'), 'https://app.example/account.html?payment=success');
  assert.deepEqual(f.calls.find(c => c.url.includes('verify.json')).body, { merchant_id: 'm-id', amount: 150000, authority: AUTH });
  assert.deepEqual(f.calls.find(c => c.url.includes('activate_paid_subscription')).body, { p_authority: AUTH, p_ref_id: '98765' });
});

test('verify: a forged Status=OK without gateway confirmation never activates', async () => {
  const { verifyPayment } = await load();
  const f = fake([['payment_intent_by_authority', () => ok([{ intent_id: 'i1', amount_toman: 1, status: 'pending' }])], ['verify.json', () => ok({ data: { code: -50 } })], ['fail_payment_intent', () => ok(null)], ['activate_paid_subscription', () => { throw new Error('must not activate'); }]]);
  const r = await verifyPayment(cb('Authority=' + AUTH + '&Status=OK'), env, f);
  assert.match(r.headers.get('location'), /payment=failed$/);
  assert.ok(!f.calls.some(c => c.url.includes('activate_paid_subscription')));
});

test('verify: cancelled, replayed, unknown and unreachable-gateway callbacks are handled safely', async () => {
  const { verifyPayment } = await load();
  const pending = [['payment_intent_by_authority', () => ok([{ intent_id: 'i1', amount_toman: 1, status: 'pending' }])], ['fail_payment_intent', () => ok(null)]];
  const cancelled = fake([...pending, ['verify.json', () => ok({ data: { code: -51 } })]]);
  assert.match((await verifyPayment(cb('Authority=' + AUTH + '&Status=NOK'), env, cancelled)).headers.get('location'), /payment=failed$/);
  assert.ok(cancelled.calls.some(c => c.url.includes('verify.json')), 'NOK redirects are checked with the gateway before failing');
  const forgedNok = fake([['payment_intent_by_authority', () => ok([{ intent_id: 'i1', amount_toman: 1, status: 'pending' }])], ['verify.json', () => ok({ data: { code: 100, ref_id: 98766 } })], ['activate_paid_subscription', () => ok('sub-2')]]);
  assert.match((await verifyPayment(cb('Authority=' + AUTH + '&Status=NOK'), env, forgedNok)).headers.get('location'), /payment=success$/);
  const paid = fake([['payment_intent_by_authority', () => ok([{ intent_id: 'i1', amount_toman: 1, status: 'paid' }])]]);
  assert.match((await verifyPayment(cb('Authority=' + AUTH + '&Status=OK'), env, paid)).headers.get('location'), /payment=success$/);
  assert.ok(!paid.calls.some(c => c.url.includes('verify.json')), 'a paid intent is never re-verified');
  assert.match((await verifyPayment(cb('Authority=bad!&Status=OK'), env, fake([]))).headers.get('location'), /payment=failed$/);
  assert.match((await verifyPayment(cb('Authority=' + AUTH + '&Status=OK'), env, fake([['payment_intent_by_authority', () => ok([])]]))).headers.get('location'), /payment=failed$/);
  const rejected = fake([...pending, ['verify.json', () => ok({ data: [], errors: { code: -51, message: 'failed' } })]]);
  assert.match((await verifyPayment(cb('Authority=' + AUTH + '&Status=OK'), env, rejected)).headers.get('location'), /payment=failed$/);
  const networkDown = fake([...pending, ['verify.json', () => { throw new Error('network down'); }]]);
  assert.match((await verifyPayment(cb('Authority=' + AUTH + '&Status=OK'), env, networkDown)).headers.get('location'), /payment=pending_review$/);
  assert.ok(!networkDown.calls.some(c => c.url.includes('fail_payment_intent')));
  const down = fake([...pending, ['verify.json', () => ok({})]]);
  assert.match((await verifyPayment(cb('Authority=' + AUTH + '&Status=OK'), env, down)).headers.get('location'), /payment=pending_review$/);
  assert.ok(!down.calls.some(c => c.url.includes('fail_payment_intent')), 'an unreachable gateway keeps the intent pending');
});

test('functions never expose secrets', () => {
  assert.doesNotMatch(src, /console\./);
  for (const f of ['payment-start', 'payment-verify']) assert.doesNotMatch(fs.readFileSync(path.join(__dirname, '..', 'supabase', 'functions', f, 'index.ts'), 'utf8'), /service_role|merchant/i);
});
