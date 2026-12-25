const test = require('node:test');
const assert = require('node:assert/strict');
const S = require('../restaurant-stations.js');

test('stations map each menu category to one station and reject duplicates', () => {
  let st = [];
  st = S.addStation(st, { name: 'گریل', categories: ['غذای اصلی', 'کباب'] }).stations;
  st = S.addStation(st, { name: 'بار', categories: ['نوشیدنی گرم'] }).stations;
  assert.equal(S.stationOf(st, 'کباب').name, 'گریل');
  assert.equal(S.stationOf(st, 'دسر').id, 'default');
  assert.throws(() => S.addStation(st, { name: 'گریل', categories: ['x'] }), /تکراری/);
  assert.throws(() => S.addStation(st, { name: 'سرد', categories: ['کباب'] }), /قبلاً/);
  assert.throws(() => S.addStation(st, { name: 'سرد', categories: [] }), /دسته/);
  assert.throws(() => S.addStation(st, { name: 'س', categories: ['a'] }), /نام/);
  assert.equal(S.removeStation(st, st[1].id).length, 1);
  assert.throws(() => S.removeStation(st, 'nope'), /پیدا نشد/);
});

test('station board shows only active tickets of its categories, oldest first', () => {
  const st = S.addStation(S.addStation([], { name: 'گریل', categories: ['کباب'] }).stations, { name: 'بار', categories: ['نوشیدنی'] }).stations;
  const menu = [{ goodsId: 'k', category: 'کباب' }, { goodsId: 'n', category: 'نوشیدنی' }, { goodsId: 'd', category: 'دسر' }];
  const now = Date.parse('2026-12-25T10:30:00Z');
  const t = (id, goodsId, status, createdAt) => ({ id, orderNumber: 'R-' + id, goodsId, itemName: goodsId, quantity: 1, status, createdAt });
  const tickets = [t('1', 'k', 'queued', '2026-12-25T10:20:00Z'), t('2', 'k', 'preparing', '2026-12-25T10:10:00Z'), t('3', 'k', 'ready', '2026-12-25T10:00:00Z'), t('4', 'n', 'queued', '2026-12-25T10:29:00Z'), t('5', 'd', 'queued', '2026-12-25T10:25:00Z')];
  const g = S.board(tickets, menu, st, st[0].id, now);
  assert.deepEqual(g.rows.map(r => r.ticketId), ['2', '1']);
  assert.equal(g.rows[0].waitingMinutes, 20);
  assert.deepEqual([g.queued, g.preparing], [1, 1]);
  assert.equal(S.board(tickets, menu, st, 'default', now).rows[0].ticketId, '5');
  assert.throws(() => S.board(tickets, menu, st, 'x', now), /پیدا نشد/);
  const sum = S.loadSummary(tickets, menu, st, now);
  assert.equal(sum.length, 3);
  assert.equal(sum.find(x => x.name === 'گریل').oldestMinutes, 20);
});
