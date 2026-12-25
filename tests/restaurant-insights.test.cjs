const test = require('node:test');
const assert = require('node:assert/strict');
const I = require('../restaurant-insights.js');

const order = (date, hour, total, lines, extra = {}) => ({ status: 'settled', settledAt: new Date(2026, 0, 1, hour).toISOString(), settlement: { businessDate: date, settledAt: new Date(2026, 0, 1, hour).toISOString(), total, lines: lines.map(([goodsId, name, state]) => ({ goodsId, name, state: state || 'active' })) }, ...extra });

test('menu engineering classifies stars, plowhorses, puzzles and dogs', () => {
  const r = I.menuEngineering([
    { goodsId: 'a', name: 'برگر', quantity: 100, net: 10000000, unitCost: 30000 },
    { goodsId: 'b', name: 'نوشابه', quantity: 100, net: 1000000, unitCost: 8000 },
    { goodsId: 'c', name: 'استیک', quantity: 10, net: 2000000, unitCost: 60000 },
    { goodsId: 'd', name: 'سوپ', quantity: 5, net: 100000, unitCost: 19000 },
  ]);
  const cls = Object.fromEntries(r.items.map(x => [x.goodsId, x.class]));
  assert.deepEqual(cls, { a: 'star', b: 'plowhorse', c: 'puzzle', d: 'dog' });
  assert.equal(r.items.find(x => x.goodsId === 'a').unitMargin, 70000);
  assert.equal(r.items[0].goodsId, 'a');
  assert.ok(I.ADVICE.star && I.ADVICE.dog);
  assert.deepEqual(I.menuEngineering([]), { items: [], avgMargin: 0, popularityThreshold: 0 });
  assert.throws(() => I.menuEngineering([{ goodsId: 'x', quantity: 1, net: 1.5, unitCost: 1 }]), /فروش/);
  assert.throws(() => I.menuEngineering([{ goodsId: 'x', quantity: 1, net: 10, unitCost: -1 }]), /بهای/);
});

test('demand profile averages per weekday and forecasts by observed history', () => {
  // 2026-12-14 and 2026-12-21 are Mondays; 2026-12-15 is Tuesday
  const orders = [
    order('2026-12-14', 13, 100000, [['a', 'برگر']]), order('2026-12-14', 13, 50000, [['a', 'برگر']]),
    order('2026-12-21', 13, 150000, [['a', 'برگر']]),
    order('2026-12-14', 20, 80000, [['b', 'نوشابه']]), order('2026-12-15', 13, 999999, [['a', 'برگر']]),
    { status: 'open', settlement: null }, order('2026-12-14', 13, 1, [['a', 'برگر']], { status: 'cancelled' }),
  ];
  const p = I.demandProfile(orders, { hourOf: iso => new Date(iso).getHours() });
  const monday13 = p.rows.find(r => r.weekday === 1 && r.hour === 13);
  assert.equal(monday13.orders, 3);
  assert.equal(monday13.days, 2);
  assert.equal(monday13.avgOrders, 1.5);
  assert.equal(monday13.avgTotal, 150000);
  const f = I.forecast(p, '2026-12-28');
  assert.equal(f.weekday, 1);
  assert.equal(f.peakHour, 13);
  assert.equal(f.expectedSales, 150000 + 40000);
  assert.equal(f.confidence, 'low');
  assert.equal(I.forecast(p, '2026-12-19').confidence, 'none');
  assert.throws(() => I.forecast(p, '1405/10/10'), /معتبر نیست/);
  assert.throws(() => I.demandProfile(orders, { from: '2026-12-20', to: '2026-12-01' }), /بازه/);
  assert.equal(I.demandProfile(orders, { from: '2026-12-15', to: '2026-12-15' }).observedDays, 1);
});

test('basket pairs ignore voided lines and respect support', () => {
  const orders = [
    order('2026-12-14', 13, 1, [['a', 'برگر'], ['b', 'نوشابه']]),
    order('2026-12-14', 14, 1, [['a', 'برگر'], ['b', 'نوشابه'], ['c', 'سیب‌زمینی', 'void']]),
    order('2026-12-15', 14, 1, [['a', 'برگر'], ['c', 'سیب‌زمینی']]),
  ];
  const r = I.basketPairs(orders);
  assert.equal(r.orderCount, 3);
  assert.equal(r.pairs.length, 1);
  assert.deepEqual([r.pairs[0].a, r.pairs[0].b, r.pairs[0].orders], ['a', 'b', 2]);
  assert.equal(r.pairs[0].supportPct, 66.67);
  assert.equal(I.basketPairs(orders, { minSupport: 1 }).pairs.length, 2);
  assert.throws(() => I.basketPairs(orders, { top: 0 }), /تعداد/);
});
