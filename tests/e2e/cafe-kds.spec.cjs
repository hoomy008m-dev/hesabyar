const { test, expect } = require('@playwright/test');
const { startFinancialApp, selectIndustryProfile, openSection } = require('./financial-workflow-helpers.cjs');

/* بازطراحی کافه فاز ۴ از راه رابط واقعی: نمایشگر آشپزخانه روی صفحه «آشپزخانه» — کارت هر سفارش در ستون‌های
 * در صف / در حال آماده‌سازی / آماده تحویل، دکمه بزرگ مرحله بعد، تیک هر قلم، بازگردانی آخرین اقدام، رنگ زمان با آستانه‌های قابل تنظیم،
 * فیلتر ایستگاه، صدای اعلان (پیش‌فرض خاموش)، تمام‌صفحه و تابلوی مشتری در پنجره دوم که با BroadcastChannel همگام می‌شود.
 * فهرست قدیم #restKitchen و چاپ دوباره KOT با printDoc سر جایشان می‌مانند. */

async function seed(page, opts = {}) {
  return page.evaluate(async ({ stations }) => {
    const b = window.HesabyarBusiness;
    const warehouse = b.createWarehouse({ name: 'انبار آشپزخانه' });
    const mk = (name, price, category) => { const g = b.createGood({ name, kind: 'goods', price, cost: Math.round(price / 3), initialQty: 60, warehouseId: warehouse.id }); b.linkRestaurantMenuItem({ goodsId: g.id, category, taxRate: 0 }); return g.id; };
    const latte = mk('لاته نمایشگر', 145000, 'نوشیدنی گرم');
    const burger = mk('برگر نمایشگر', 320000, 'غذا');
    const cake = mk('کیک نمایشگر', 120000, 'دسر');
    let bar = null;
    if (stations) {
      const list = b.ensureRestaurantStations();
      bar = list.find(s => s.name === 'بار/کافه');
      b.saveRestaurantStation({ id: bar.id, name: 'بار/کافه', categories: ['نوشیدنی گرم'] });
    }
    const table = b.createDiningTable({ name: 'میز نمایشگر', area: 'سالن', seats: 4 });
    const o1 = b.openRestaurantOrder({ serviceType: 'dine_in', tableId: table.id, warehouseId: warehouse.id, notes: 'بدون پیاز', lines: [{ goodsId: latte, quantity: 2 }, { goodsId: burger, quantity: 1 }] });
    b.sendRestaurantOrderToKitchen(o1.id);
    const o2 = b.openRestaurantOrder({ serviceType: 'takeaway', warehouseId: warehouse.id, lines: [{ goodsId: cake, quantity: 1 }] });
    b.sendRestaurantOrderToKitchen(o2.id);
    await window.HesabyarVault.flush();
    return { warehouseId: warehouse.id, latte, burger, cake, o1: o1.id, n1: o1.number, o2: o2.id, n2: o2.number, bar: bar && bar.id };
  }, { stations: !!opts.stations });
}
async function openKitchen(page) {
  await selectIndustryProfile(page, 'restaurant');
  await openSection(page, 'restaurantSection');
  await expect(page.locator('#cafeToday')).toBeVisible({ timeout: 15000 });
  const bottom = page.locator('#cafeBottomNav button[data-cafe-dest="kitchen"]');
  if (await bottom.isVisible()) await bottom.click();
  else await page.locator('#restaurantSection #restWorkspaceNav button[data-workspace-target="kitchen"]').click();
  const kds = page.locator('#cafeKds');
  await expect(kds).toBeVisible();
  return kds;
}
const col = (kds, stage) => kds.locator('.cafe-kds-col[data-stage="' + stage + '"]');
const ticketStatuses = (page, orderId) => page.evaluate(id => window.HesabyarBusiness.restaurantSnapshot().tickets.filter(t => t.orderId === id).map(t => t.status).sort(), orderId);
const short = n => String(Number(String(n).replace(/\D/g, ''))).replace(/[0-9]/g, d => '۰۱۲۳۴۵۶۷۸۹'[d]);

test('café KDS status flow: order cards in queued/preparing/ready columns, whole-order bump, single-item tick, undo, legacy kitchen list and KOT reprint kept', async ({ page }) => {
  const pageErrors = await startFinancialApp(page);
  const ids = await seed(page);
  const kds = await openKitchen(page);
  // The legacy kitchen list and its IDs stay on the same page.
  await expect(page.locator('#restKitchen')).toBeAttached();
  await expect(page.locator('#restOpenKds')).toBeAttached();

  const c1 = kds.locator('.cafe-kds-card[data-order="' + ids.o1 + '"]');
  const c2 = kds.locator('.cafe-kds-card[data-order="' + ids.o2 + '"]');
  await expect(col(kds, 'queued').locator('.cafe-kds-card')).toHaveCount(2);
  await expect(c1.locator('.cafe-kds-num')).toHaveText(short(ids.n1));
  await expect(c1).toContainText('میز نمایشگر');
  await expect(c1).toContainText('بدون پیاز');
  await expect(c1.locator('.cafe-kds-item')).toHaveCount(2);
  await expect(c1.locator('.cafe-kds-timer')).toHaveText(/^[۰-۹]{2}:[۰-۹]{2}$/);
  await expect(c2).toContainText('بیرون‌بر');
  // «In queue» all-day strip sums the waiting items.
  await expect(kds.locator('#cafeKdsAllDay')).toContainText('لاته نمایشگر');
  await expect(kds.locator('#cafeKdsAllDay')).toContainText('۲');
  // Big tap targets.
  const go = c1.getByRole('button', { name: 'شروع پخت، سفارش ' + short(ids.n1) });
  const box = await go.boundingBox();
  expect(box.height).toBeGreaterThanOrEqual(44);

  await go.click();
  await expect(col(kds, 'preparing').locator('.cafe-kds-card[data-order="' + ids.o1 + '"]')).toHaveCount(1);
  expect(await ticketStatuses(page, ids.o1)).toEqual(['preparing', 'preparing']);
  // Undo the last action puts the order back in the queue.
  await kds.locator('#cafeKdsUndo').click();
  await expect(col(kds, 'queued').locator('.cafe-kds-card[data-order="' + ids.o1 + '"]')).toHaveCount(1);
  expect(await ticketStatuses(page, ids.o1)).toEqual(['queued', 'queued']);
  await expect(kds.locator('#cafeKdsUndo')).toBeHidden();

  // Tick a single item: it goes straight to ready, the order moves to «preparing» because the other item is not done.
  await c1.getByRole('button', { name: 'علامت آماده برای ۲ لاته نمایشگر، سفارش ' + short(ids.n1) }).click();
  await expect(col(kds, 'preparing').locator('.cafe-kds-card[data-order="' + ids.o1 + '"]')).toHaveCount(0);
  await expect(col(kds, 'queued').locator('.cafe-kds-card[data-order="' + ids.o1 + '"] .cafe-kds-item[data-status="ready"]')).toHaveCount(1);
  // Whole order: start, then all ready, then hand over.
  await c1.getByRole('button', { name: 'شروع پخت، سفارش ' + short(ids.n1) }).click();
  await expect(col(kds, 'preparing').locator('.cafe-kds-card[data-order="' + ids.o1 + '"]')).toHaveCount(1);
  await kds.getByRole('button', { name: 'همه آماده، سفارش ' + short(ids.n1) }).click();
  await expect(col(kds, 'ready').locator('.cafe-kds-card[data-order="' + ids.o1 + '"]')).toHaveCount(1);
  expect(await ticketStatuses(page, ids.o1)).toEqual(['ready', 'ready']);
  expect(await page.evaluate(id => window.HesabyarBusiness.restaurantSnapshot().orders.find(o => o.id === id).status, ids.o1)).toBe('ready');
  // The legacy list reflects the same state.
  await expect(page.locator('#restKitchen')).toContainText('وضعیت: آماده');

  // Reprint goes through the existing printDoc thermal path and is recorded.
  const before = await page.evaluate(() => window.HesabyarBusiness.restaurantSnapshot().audit.filter(e => e.action === 'print.kot').length);
  const popup = page.waitForEvent('popup').catch(() => null);
  await kds.getByRole('button', { name: 'چاپ دوباره سفارش ' + short(ids.n1) }).click();
  await expect.poll(() => page.evaluate(() => window.HesabyarBusiness.restaurantSnapshot().audit.filter(e => e.action === 'print.kot').length)).toBe(before + 1);
  const pw = await popup; if (pw) await pw.close().catch(() => {});

  await kds.getByRole('button', { name: 'تحویل به مشتری، سفارش ' + short(ids.n1) }).click();
  await expect(kds.locator('.cafe-kds-card[data-order="' + ids.o1 + '"]')).toHaveCount(0);
  expect(await ticketStatuses(page, ids.o1)).toEqual(['served', 'served']);
  // Bump and undo are written to the audit trail.
  const actions = await page.evaluate(() => window.HesabyarBusiness.restaurantSnapshot().audit.map(e => e.action));
  expect(actions).toContain('kitchen.tickets.bump');
  expect(actions).toContain('kitchen.tickets.undo');
  expect(pageErrors).toEqual([]);
});

test('café KDS timers: warning and late colours follow the configurable thresholds; settings save through the existing SLA setting', async ({ page }) => {
  const pageErrors = await startFinancialApp(page);
  const ids = await seed(page);
  const kds = await openKitchen(page);
  const c1 = kds.locator('.cafe-kds-card[data-order="' + ids.o1 + '"]');
  await expect(c1).toHaveAttribute('data-level', 'ok');
  // Age the first order's tickets by 11 minutes (default thresholds: warn 10, late 15).
  const age = async (minutes) => {
    await page.evaluate(async ({ id, minutes }) => {
      const key = 'hesabyar_restaurant_kitchen_tickets_v1';
      const rows = JSON.parse(localStorage.getItem(key));
      const at = new Date(Date.now() - minutes * 60000).toISOString();
      localStorage.setItem(key, JSON.stringify(rows.map(t => t.orderId === id ? { ...t, createdAt: at } : t)));
      window.HesabyarBusiness.reloadRestaurantState();
      await window.HesabyarVault.flush();
      window.HesabyarCafeKdsUI.refresh(true);
    }, { id: ids.o1, minutes });
  };
  await age(11);
  await expect(c1).toHaveAttribute('data-level', 'warn');
  await expect(c1.locator('.cafe-kds-timer')).toHaveText(/^۱۱:[۰-۹]{2}$/);
  await age(16);
  await expect(c1).toHaveAttribute('data-level', 'late');
  await expect(kds.locator('#cafeKdsLate')).toHaveText('۱ دیرکرد');
  // Raise the thresholds from the KDS settings: 20 / 30 minutes.
  await kds.locator('#cafeKdsSettingsBtn').click();
  await expect(kds.locator('#cafeKdsSettings')).toBeVisible();
  await expect(kds.locator('#cafeKdsWarn')).toHaveValue('۱۰');
  await kds.locator('#cafeKdsWarn').fill('20');
  await kds.locator('#cafeKdsLateIn').fill('۳۰');
  await kds.locator('#cafeKdsSaveThresholds').click();
  await expect(c1).toHaveAttribute('data-level', 'ok');
  expect(await page.evaluate(() => { const s = window.HesabyarBusiness.restaurantBackofficeSettings(); return [s.warnMinutes, s.lateMinutes]; })).toEqual([20, 30]);
  await expect(kds.locator('#cafeKdsLate')).toBeHidden();
  // An invalid pair is refused with a Persian message and nothing is saved.
  await kds.locator('#cafeKdsWarn').fill('30');
  await kds.locator('#cafeKdsLateIn').fill('10');
  await kds.locator('#cafeKdsSaveThresholds').click();
  await expect(kds.locator('#cafeKdsStatus')).toContainText('آستانه دیرکرد باید بیشتر از آستانه هشدار');
  expect(await page.evaluate(() => window.HesabyarBusiness.restaurantBackofficeSettings().lateMinutes)).toBe(30);
  expect(pageErrors).toEqual([]);
});

test('café KDS station filter, sound off by default (on: a new ticket beeps once), full-screen mode toggles and Esc exits', async ({ page }) => {
  const pageErrors = await startFinancialApp(page);
  const ids = await seed(page, { stations: true });
  const kds = await openKitchen(page);
  // Sound is off by default and stored locally.
  expect(await page.evaluate(() => window.HesabyarCafeKdsCore.readSettings(localStorage).sound)).toBe(false);
  await kds.locator('#cafeKdsSettingsBtn').click();
  await expect(kds.locator('#cafeKdsSound')).not.toBeChecked();
  // New ticket with sound off: no beep.
  const addOrder = () => page.evaluate(async ({ cake, wh }) => { const b = window.HesabyarBusiness; const o = b.openRestaurantOrder({ serviceType: 'takeaway', warehouseId: wh, lines: [{ goodsId: cake, quantity: 1 }] }); b.sendRestaurantOrderToKitchen(o.id); await window.HesabyarVault.flush(); window.HesabyarCafeKdsUI.refresh(); return o.id; }, { cake: ids.cake, wh: ids.warehouseId });
  await addOrder();
  expect(await page.evaluate(() => window.HesabyarCafeKdsUI.state().beeps)).toBe(0);
  await kds.locator('#cafeKdsSound').check();
  expect(await page.evaluate(() => window.HesabyarCafeKdsCore.readSettings(localStorage).sound)).toBe(true);
  await addOrder();
  await expect.poll(() => page.evaluate(() => window.HesabyarCafeKdsUI.state().beeps)).toBe(1);
  await kds.locator('#cafeKdsSound').uncheck();
  await page.keyboard.press('Escape');
  await expect(kds.locator('#cafeKdsSettings')).toBeHidden();

  // Stations: «بار/کافه» shows only the hot drink, and the filter is remembered.
  await expect(kds.locator('#cafeKdsStations')).toBeVisible();
  await kds.locator('#cafeKdsStations button', { hasText: 'بار/کافه' }).click();
  await expect(kds.locator('#cafeKdsStations button', { hasText: 'بار/کافه' })).toHaveAttribute('aria-pressed', 'true');
  await expect(kds.locator('.cafe-kds-card')).toHaveCount(1);
  await expect(kds.locator('.cafe-kds-card')).toContainText('لاته نمایشگر');
  await expect(kds.locator('.cafe-kds-card')).not.toContainText('برگر نمایشگر');
  // Bumping under a station filter moves only that station's tickets.
  await kds.getByRole('button', { name: 'شروع پخت، سفارش ' + short(ids.n1) }).click();
  await expect.poll(() => page.evaluate(id => window.HesabyarBusiness.restaurantSnapshot().tickets.filter(t => t.orderId === id).map(t => t.itemName + ':' + t.status).sort(), ids.o1)).toEqual(['برگر نمایشگر:queued', 'لاته نمایشگر:preparing']);
  expect(await page.evaluate(() => window.HesabyarCafeKdsCore.readSettings(localStorage).station)).toBe(ids.bar);
  await kds.locator('#cafeKdsStations button', { hasText: 'همه ایستگاه‌ها' }).click();
  await expect(kds.locator('.cafe-kds-card')).toHaveCount(4);

  // Full screen: the panel covers the viewport; Esc returns.
  await kds.locator('#cafeKdsFull').click();
  await expect(kds).toHaveClass(/cafe-kds--full/);
  await expect(kds.locator('#cafeKdsFull')).toHaveAttribute('aria-pressed', 'true');
  // Covers the viewport (a page scrollbar may take a few pixels).
  const vp = page.viewportSize();
  const fb = await kds.boundingBox();
  expect(fb.width).toBeGreaterThanOrEqual(vp.width - 20);
  expect(fb.height).toBeGreaterThanOrEqual(vp.height - 20);
  expect(Math.abs(fb.y)).toBeLessThanOrEqual(1);
  await page.keyboard.press('Escape');
  await expect(kds).not.toHaveClass(/cafe-kds--full/);
  expect(pageErrors).toEqual([]);
});

test('café ready board: opens in a second window and stays in sync with the KDS through BroadcastChannel; shows only order numbers in Persian digits', async ({ page, context }) => {
  const pageErrors = await startFinancialApp(page);
  const ids = await seed(page);
  const kds = await openKitchen(page);
  const popupPromise = page.waitForEvent('popup');
  await kds.locator('#cafeKdsBoardBtn').click();
  const board = await popupPromise;
  await board.waitForLoadState('domcontentloaded');
  expect(new URL(board.url()).pathname).toMatch(/ready-board\.html$/);
  await expect(board.locator('#preparingList li')).toHaveCount(2);
  await expect(board.locator('#preparingList')).toContainText(short(ids.n1));
  await expect(board.locator('#preparingList')).toContainText(short(ids.n2));
  await expect(board.locator('#readyList li')).toHaveCount(0);
  await expect(board.locator('#readyEmpty')).toBeVisible();
  // Uses the main theme colours sent with the snapshot.
  const bg = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--bg').trim());
  await expect.poll(() => board.evaluate(() => document.documentElement.style.getPropertyValue('--bg').trim())).toBe(bg);

  // A second, independently opened board page in the same browser also syncs (hello → snapshot).
  const second = await context.newPage();
  await second.goto('./ready-board.html');
  await expect(second.locator('#preparingList li')).toHaveCount(2);

  // Mark order 2 ready on the KDS: both boards move it to «ready».
  await kds.getByRole('button', { name: 'شروع پخت، سفارش ' + short(ids.n2) }).click();
  await kds.getByRole('button', { name: 'همه آماده، سفارش ' + short(ids.n2) }).click();
  for (const b of [board, second]) {
    await expect(b.locator('#readyList li')).toHaveCount(1);
    await expect(b.locator('#readyList li')).toHaveText(short(ids.n2));
    await expect(b.locator('#preparingList li')).toHaveCount(1);
  }
  await expect(board.locator('#readyList li')).not.toHaveText(/[0-9]/);
  // No names, prices or item names reach the board.
  const text = await board.locator('body').innerText();
  for (const leak of ['لاته نمایشگر', 'کیک نمایشگر', 'میز نمایشگر', 'تومان', 'بدون پیاز', ids.n1, ids.n2]) expect(text).not.toContain(leak);
  const stored = await page.evaluate(k => JSON.parse(localStorage.getItem(k)), 'hesabyar-ready-board-v1');
  expect(Object.keys(stored).sort()).toEqual(['at', 'preparing', 'ready', 'theme', 'v']);
  // Board sound is off until someone switches it on there.
  await expect(board.locator('#boardSound')).toHaveAttribute('aria-pressed', 'false');
  // Hand over: the number leaves the board.
  await kds.getByRole('button', { name: 'تحویل به مشتری، سفارش ' + short(ids.n2) }).click();
  await expect(board.locator('#readyList li')).toHaveCount(0);
  await expect(second.locator('#readyList li')).toHaveCount(0);
  await second.close();
  await board.close();
  expect(pageErrors).toEqual([]);
});

test('café KDS tablet layout: at 820px the stage columns become tabs with counts and cards keep ≥44px targets', async ({ page }) => {
  await page.setViewportSize({ width: 820, height: 1180 });
  const pageErrors = await startFinancialApp(page);
  const ids = await seed(page);
  const kds = await openKitchen(page);
  await expect(kds.locator('#cafeKdsTabs')).toBeVisible();
  await expect(kds.locator('#cafeKdsTab-queued')).toHaveAttribute('aria-selected', 'true');
  await expect(kds.locator('#cafeKdsTab-queued')).toContainText('۲');
  await expect(col(kds, 'queued')).toBeVisible();
  await expect(col(kds, 'preparing')).toBeHidden();
  await kds.getByRole('button', { name: 'شروع پخت، سفارش ' + short(ids.n2) }).click();
  await expect(kds.locator('#cafeKdsTab-preparing')).toContainText('۱');
  await kds.locator('#cafeKdsTab-preparing').click();
  await expect(col(kds, 'preparing')).toBeVisible();
  await expect(col(kds, 'queued')).toBeHidden();
  const go = kds.getByRole('button', { name: 'همه آماده، سفارش ' + short(ids.n2) });
  expect((await go.boundingBox()).height).toBeGreaterThanOrEqual(44);
  expect(pageErrors).toEqual([]);
});

test('mobile layout: café KDS on a phone uses stage tabs, full-width cards and large buttons; bump works from the tab', async ({ page }) => {
  const pageErrors = await startFinancialApp(page);
  const ids = await seed(page);
  const kds = await openKitchen(page);
  await expect(page.locator('#cafeBottomNav')).toBeVisible();
  await expect(kds.locator('#cafeKdsTabs')).toBeVisible();
  for (const st of ['queued', 'preparing', 'ready']) expect((await kds.locator('#cafeKdsTab-' + st).boundingBox()).height).toBeGreaterThanOrEqual(44);
  const card = kds.locator('.cafe-kds-card[data-order="' + ids.o1 + '"]');
  await expect(card).toBeVisible();
  const vw = page.viewportSize().width;
  const cb = await card.boundingBox();
  expect(cb.width).toBeGreaterThan(vw * 0.7);
  expect(cb.x + cb.width).toBeLessThanOrEqual(vw + 1);
  const item = card.locator('.cafe-kds-item').first();
  expect((await item.boundingBox()).height).toBeGreaterThanOrEqual(44);
  const fs = await item.locator('.cafe-kds-name').evaluate(e => parseFloat(getComputedStyle(e).fontSize));
  expect(fs).toBeGreaterThanOrEqual(16);
  await card.getByRole('button', { name: 'شروع پخت، سفارش ' + short(ids.n1) }).click();
  await kds.locator('#cafeKdsTab-preparing').click();
  await expect(col(kds, 'preparing').locator('.cafe-kds-card[data-order="' + ids.o1 + '"]')).toBeVisible();
  // No horizontal overflow on the phone.
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
  expect(pageErrors).toEqual([]);
});
