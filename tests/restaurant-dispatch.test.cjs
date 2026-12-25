const test = require('node:test');
const assert = require('node:assert/strict');
const D = require('../restaurant-dispatch.js');
const order = { id: 'o1', number: 'R-000001', serviceType: 'delivery', status: 'ready', delivery: { phone: '09120000000', address: 'تهران، خیابان نمونه ۱۲' } };
const T = m => Date.parse('2026-12-25T10:00:00Z') + m * 60000;

test('only delivery orders get one active dispatch and the flow is enforced', () => {
  assert.throws(() => D.assign([], { ...order, serviceType: 'dine_in' }, { courier: 'علی' }, T(0)), /ارسالی/);
  assert.throws(() => D.assign([], { ...order, status: 'cancelled' }, { courier: 'علی' }, T(0)), /لغو/);
  assert.throws(() => D.assign([], order, { courier: 'ع' }, T(0)), /پیک/);
  let { dispatches, dispatch } = D.assign([], order, { courier: 'علی' }, T(0));
  assert.equal(dispatch.address, 'تهران، خیابان نمونه ۱۲');
  assert.throws(() => D.assign(dispatches, order, { courier: 'رضا' }, T(1)), /فعال/);
  assert.throws(() => D.advance(dispatches, dispatch.id, 'delivered', T(5)), /مجاز نیست/);
  ({ dispatches, dispatch } = D.advance(dispatches, dispatch.id, 'out_for_delivery', T(5)));
  assert.equal(dispatch.outAt, new Date(T(5)).toISOString());
  assert.throws(() => D.advance(dispatches, dispatch.id, 'failed', T(20)), /دلیل/);
  ({ dispatches, dispatch } = D.advance(dispatches, dispatch.id, 'failed', T(20), 'مشتری در دسترس نبود'));
  assert.equal(dispatch.failedReason, 'مشتری در دسترس نبود');
  assert.throws(() => D.advance(dispatches, dispatch.id, 'delivered', T(21)), /مجاز نیست/);
  assert.equal(D.assign(dispatches, order, { courier: 'رضا' }, T(30)).dispatches.length, 2);
  assert.throws(() => D.advance(dispatches, 'nope', 'delivered', T(1)), /پیدا نشد/);
});

test('courier report counts outcomes and average delivery minutes', () => {
  let d = [];
  const run = (id, courier, minutes, final, reason) => {
    const o = { ...order, id, number: id };
    let r = D.assign(d, o, { courier }, T(0)); d = r.dispatches;
    r = D.advance(d, r.dispatch.id, 'out_for_delivery', T(2)); d = r.dispatches;
    r = D.advance(d, r.dispatch.id, final, T(minutes), reason); d = r.dispatches;
  };
  run('a', 'علی', 20, 'delivered'); run('b', 'علی', 40, 'delivered'); run('c', 'علی', 30, 'failed', 'آدرس اشتباه'); run('d', 'رضا', 10, 'delivered');
  d = D.assign(d, { ...order, id: 'e', number: 'e' }, { courier: 'رضا' }, T(0)).dispatches;
  const r = D.courierReport(d, '2026-12-25', '2026-12-25');
  const ali = r.find(x => x.courier === 'علی'), reza = r.find(x => x.courier === 'رضا');
  assert.deepEqual([ali.total, ali.delivered, ali.failed, ali.avgMinutes, ali.successPct], [3, 2, 1, 30, 66.7]);
  assert.deepEqual([reza.delivered, reza.active, reza.avgMinutes], [1, 1, 10]);
  assert.equal(D.courierReport(d, '2026-12-26', '2026-12-27').length, 0);
  assert.throws(() => D.courierReport(d, '2026-12-27', '2026-12-26'), /بازه/);
});
