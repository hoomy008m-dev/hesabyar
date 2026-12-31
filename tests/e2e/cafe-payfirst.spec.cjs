const { test, expect } = require('@playwright/test');
const { startFinancialApp, openRestaurantWorkspace, selectIndustryProfile, openSection } = require('./financial-workflow-helpers.cjs');

/* بازطراحی کافه فاز ۵ از راه رابط واقعی: «پرداخت پیش از آماده‌شدن» برای پیشخوان و بیرون‌بر (پیش‌فرض خاموش) و کیوسک تمام‌صفحه.
 * پرداخت وقتی سفارش هنوز در صف آشپزخانه است → نشان «پرداخت‌شده» روی کارت KDS → سفارش همچنان مسیر KDS و تابلوی تحویل را طی می‌کند؛
 * برگشت کامل سفارشِ اول‌پرداخت آن را از صف آشپزخانه خارج می‌کند؛ با گزینه خاموش همان رفتار قبلی می‌ماند؛
 * سفارش کیوسک از تب دوم همان مرورگر با شماره صف به صندوق می‌رسد، تأیید و پرداخت می‌شود. */

const fa = n => String(n).replace(/[0-9]/g, d => '۰۱۲۳۴۵۶۷۸۹'[d]);
const short = n => fa(String(Number(String(n).replace(/\D/g, ''))));

async function seed(page, opts = {}) {
  return page.evaluate(async ({ payFirst, sendToKitchen, qty }) => {
    const b = window.HesabyarBusiness;
    const warehouse = b.createWarehouse({ name: 'انبار اول پرداخت' });
    const g = b.createGood({ name: 'لاته اول پرداخت', kind: 'goods', price: 120000, cost: 40000, initialQty: 80, warehouseId: warehouse.id });
    b.linkRestaurantMenuItem({ goodsId: g.id, category: 'نوشیدنی', taxRate: 0 });
    const cake = b.createGood({ name: 'کیک اول پرداخت', kind: 'goods', price: 90000, cost: 30000, initialQty: 80, warehouseId: warehouse.id });
    b.linkRestaurantMenuItem({ goodsId: cake.id, category: 'دسر', taxRate: 0 });
    if (payFirst) b.setRestaurantPayFirst(true);
    let order = null;
    if (qty) {
      order = b.openRestaurantOrder({ serviceType: 'takeaway', warehouseId: warehouse.id, lines: [{ goodsId: g.id, quantity: qty }] });
      if (sendToKitchen) b.sendRestaurantOrderToKitchen(order.id);
    }
    await window.HesabyarVault.flush();
    return { warehouseId: warehouse.id, latte: g.id, cake: cake.id, orderId: order && order.id, number: order && order.number };
  }, { payFirst: !!opts.payFirst, sendToKitchen: opts.sendToKitchen !== false, qty: opts.qty === undefined ? 2 : opts.qty });
}
const snap = page => page.evaluate(() => window.HesabyarBusiness.restaurantSnapshot());
const ticketStatuses = (page, orderId) => page.evaluate(id => window.HesabyarBusiness.restaurantSnapshot().tickets.filter(t => t.orderId === id).map(t => t.status).sort(), orderId);
const ledger = page => page.evaluate(() => {
  let unbalanced = 0; const by = {};
  for (const v of journalEntries) { let d = 0, c = 0; for (const l of v.lines) { d += Number(l.debit || 0); c += Number(l.credit || 0); by[l.accountCode] = (by[l.accountCode] || 0) + Number(l.debit || 0) - Number(l.credit || 0); } if (d !== c) unbalanced++; }
  return { unbalanced, by, count: journalEntries.length };
});
async function openSheet(page, number) {
  const card = page.locator('.rest-order-card', { hasText: number });
  await expect(card).toBeVisible();
  await card.getByRole('button', { name: 'صفحه تسویه سفارش ' + number }).click();
  const sheet = page.locator('#cafeCheckout');
  await expect(sheet).toBeVisible();
  return sheet;
}
async function gotoKitchen(page) {
  const bottom = page.locator('#cafeBottomNav button[data-cafe-dest="kitchen"]');
  if (await bottom.isVisible()) await bottom.click();
  else await page.locator('#restaurantSection #restWorkspaceNav button[data-workspace-target="kitchen"]').click();
  const kds = page.locator('#cafeKds');
  await expect(kds).toBeVisible();
  return kds;
}
const col = (kds, stage) => kds.locator('.cafe-kds-col[data-stage="' + stage + '"]');

test('café pay-first: switched on in the kiosk settings panel, a queued takeaway order is paid before the kitchen finishes; KDS shows the paid chip and the order still moves to the ready board and hand-over', async ({ page }) => {
  const pageErrors = await startFinancialApp(page);
  const ids = await seed(page, { qty: 2 });
  await openRestaurantWorkspace(page);

  // Default off; the manager switches it on in the kiosk / pay-first panel.
  expect(await page.evaluate(() => window.HesabyarBusiness.restaurantPayFirstEnabled())).toBe(false);
  await expect(page.locator('#rbPayFirst')).not.toBeChecked();
  await page.locator('#rbPayFirst').check();
  await page.locator('#rbKioskForm').getByRole('button', { name: 'ذخیره تنظیمات کیوسک' }).click();
  await expect.poll(() => page.evaluate(() => window.HesabyarBusiness.restaurantPayFirstEnabled())).toBe(true);

  expect(await ticketStatuses(page, ids.orderId)).toEqual(['queued']);
  const before = await ledger(page);
  const sheet = await openSheet(page, ids.number);
  await expect(sheet.locator('.co-payfirst')).toContainText('اول پرداخت');
  await expect(sheet.locator('.co-amount')).toHaveText('۲۴۰٬۰۰۰');
  await sheet.locator('.co-pay').click();
  await expect(sheet.locator('.co-done')).toContainText('پرداخت ثبت شد');
  await expect(sheet.locator('.co-payfirst-done')).toContainText('تابلوی تحویل');
  await sheet.getByRole('button', { name: 'بستن و سفارش بعدی' }).click();
  await expect(sheet).toBeHidden();

  let s = await snap(page);
  let order = s.orders.find(o => o.id === ids.orderId);
  expect(order.status).toBe('settled');
  expect(order.payFirst).toBe(true);
  expect(order.invoiceId).toBeTruthy();
  // Paid, but the kitchen has not started: the ticket is still queued.
  expect(await ticketStatuses(page, ids.orderId)).toEqual(['queued']);
  const after = await ledger(page);
  expect(after.unbalanced).toBe(0);
  expect(after.count).toBeGreaterThan(before.count);

  // KDS: the card is in the queue with the «پرداخت‌شده» chip.
  await page.evaluate(() => document.querySelectorAll('#restaurantSection [data-workspace-page]').forEach(n => { if (n.dataset.workspacePage !== 'kitchen') n.hidden = true; }));
  const kds = await gotoKitchen(page);
  const card = col(kds, 'queued').locator('.cafe-kds-card[data-order="' + ids.orderId + '"]');
  await expect(card).toHaveCount(1);
  await expect(card.locator('.cafe-kds-paid')).toHaveText('پرداخت‌شده');

  // Ready board in a second window follows the paid order through the normal kitchen flow.
  const popupPromise = page.waitForEvent('popup');
  await kds.locator('#cafeKdsBoardBtn').click();
  const board = await popupPromise;
  await board.waitForLoadState('domcontentloaded');
  await expect(board.locator('#preparingList')).toContainText(short(ids.number));
  await kds.getByRole('button', { name: 'شروع پخت، سفارش ' + short(ids.number) }).click();
  await kds.getByRole('button', { name: 'همه آماده، سفارش ' + short(ids.number) }).click();
  await expect(col(kds, 'ready').locator('.cafe-kds-card[data-order="' + ids.orderId + '"] .cafe-kds-paid')).toHaveText('پرداخت‌شده');
  await expect(board.locator('#readyList li')).toHaveText([short(ids.number)]);
  await kds.getByRole('button', { name: 'تحویل به مشتری، سفارش ' + short(ids.number) }).click();
  await expect(board.locator('#readyList li')).toHaveCount(0);
  await expect(kds.locator('.cafe-kds-card[data-order="' + ids.orderId + '"]')).toHaveCount(0);
  await board.close();

  s = await snap(page);
  order = s.orders.find(o => o.id === ids.orderId);
  expect(order.status, 'a paid-first order stays settled through the kitchen flow').toBe('settled');
  expect(await ticketStatuses(page, ids.orderId)).toEqual(['served']);
  expect((await ledger(page)).count, 'moving through the kitchen posts nothing more').toBe(after.count);
  expect(pageErrors, 'browser runtime errors').toEqual([]);
});

test('café pay-first: a full refund of an order paid while still queued takes it off the kitchen display; ledger stays balanced', async ({ page }) => {
  const pageErrors = await startFinancialApp(page);
  const ids = await seed(page, { qty: 1, payFirst: true });
  const r = await page.evaluate(async ({ orderId }) => {
    const b = window.HesabyarBusiness;
    const res = await b.settleRestaurantOrder(orderId, { payments: [{ cashCode: '1001', amount: 120000 }], requestId: 'pf-refund-e2e' });
    await window.HesabyarVault.flush();
    return { payFirst: res.payFirst, invoice: res.invoice.number };
  }, ids);
  expect(r.payFirst).toBe(true);
  expect(await ticketStatuses(page, ids.orderId)).toEqual(['queued']);
  await openRestaurantWorkspace(page);
  await expect(page.locator('#cafeKds .cafe-kds-card[data-order="' + ids.orderId + '"] .cafe-kds-paid')).toHaveText('پرداخت‌شده');

  await page.getByRole('button', { name: 'برگشت سفارش ' + ids.number }).click();
  const refund = page.locator('.rest-refund').filter({ hasText: ids.number });
  await refund.getByRole('textbox', { name: 'دلیل برگشت' }).fill('مشتری منصرف شد');
  await refund.getByRole('button', { name: 'برگشت کامل باقیمانده' }).click();
  await expect.poll(async () => ((await snap(page)).orders.find(o => o.id === ids.orderId).refunds || []).length).toBe(1);
  const tickets = await page.evaluate(id => window.HesabyarBusiness.restaurantSnapshot().tickets.filter(t => t.orderId === id).map(t => ({ status: t.status, voided: !!t.voided })), ids.orderId);
  expect(tickets).toEqual([{ status: 'cancelled', voided: true }]);
  await expect(page.locator('#cafeKds .cafe-kds-card[data-order="' + ids.orderId + '"]')).toHaveCount(0);
  const l = await ledger(page);
  expect(l.unbalanced).toBe(0);
  // Sale (Cr 4001) and its full sales return (Dr 4010) net the order's revenue back to zero.
  expect(l.by['4001']).toBe(-120000);
  expect((l.by['4001'] || 0) + (l.by['4010'] || 0), 'refunded sale nets revenue back to zero').toBe(0);
  // A paid-first ticket cannot be cancelled outside a refund.
  const err = await page.evaluate(async ({ warehouseId, latte }) => {
    const b = window.HesabyarBusiness;
    const o = b.openRestaurantOrder({ serviceType: 'counter', warehouseId, lines: [{ goodsId: latte, quantity: 1 }] });
    b.sendRestaurantOrderToKitchen(o.id);
    await b.settleRestaurantOrder(o.id, { payments: [{ cashCode: '1001', amount: 120000 }] });
    const t = b.restaurantSnapshot().tickets.find(x => x.orderId === o.id);
    try { await b.updateKitchenTicket(t.id, 'cancelled'); return ''; } catch (e) { return e.message; }
  }, ids).catch(e => 'setup:' + e.message);
  expect(err).toContain('برگشت فروش');
  expect(pageErrors, 'browser runtime errors').toEqual([]);
});

test('café pay-first off (default): a queued order cannot be paid yet, the sheet says why; once ready it pays the old way and the kitchen tickets close as served', async ({ page }) => {
  const pageErrors = await startFinancialApp(page);
  const ids = await seed(page, { qty: 1 });
  await openRestaurantWorkspace(page);
  await expect(page.locator('#rbPayFirst')).not.toBeChecked();
  let sheet = await openSheet(page, ids.number);
  await expect(sheet.locator('.co-payfirst')).toHaveCount(0);
  await expect(sheet).toContainText('پرداخت پس از آماده‌شدن همه اقلام در آشپزخانه فعال می‌شود');
  await expect(sheet.locator('.co-pay')).toHaveCount(0);
  const refused = await page.evaluate(async id => { try { await window.HesabyarBusiness.settleRestaurantOrder(id, { payments: [{ cashCode: '1001', amount: 120000 }] }); return ''; } catch (e) { return e.message; } }, ids.orderId);
  expect(refused).toContain('تا آماده‌شدن همه اقلام');
  await page.keyboard.press('Escape');
  await expect(sheet).toBeHidden();
  // The kitchen finishes the order through the KDS.
  const kds = page.locator('#cafeKds');
  await kds.getByRole('button', { name: 'شروع پخت، سفارش ' + short(ids.number) }).click();
  await kds.getByRole('button', { name: 'همه آماده، سفارش ' + short(ids.number) }).click();
  await expect(col(kds, 'ready').locator('.cafe-kds-card[data-order="' + ids.orderId + '"] .cafe-kds-paid')).toHaveCount(0);
  sheet = await openSheet(page, ids.number);
  await expect(sheet.locator('.co-payfirst')).toHaveCount(0);
  await sheet.locator('.co-pay').click();
  await expect(sheet.locator('.co-done')).toContainText('پرداخت ثبت شد');
  await expect(sheet.locator('.co-payfirst-done')).toHaveCount(0);
  const order = (await snap(page)).orders.find(o => o.id === ids.orderId);
  expect(order.status).toBe('settled');
  expect(order.payFirst).toBeFalsy();
  expect(await ticketStatuses(page, ids.orderId)).toEqual(['served']);
  expect((await ledger(page)).unbalanced).toBe(0);
  expect(pageErrors, 'browser runtime errors').toEqual([]);
});

test('café kiosk: an order placed on the kiosk in a second tab of the same browser reaches the till with its queue number, is approved and paid first; the kiosk exits without a PIN when none is set', async ({ page }) => {
  const pageErrors = await startFinancialApp(page);
  const ids = await seed(page, { qty: 0, payFirst: true });
  await openRestaurantWorkspace(page);
  const before = (await snap(page)).orders.length;

  const kiosk = await page.context().newPage();
  const kioskErrors = await startFinancialApp(kiosk, { industry: 'restaurant' });
  await kiosk.evaluate(() => { location.hash = '#kiosk'; });
  const k = kiosk.locator('#cafeKiosk');
  await expect(k).toBeVisible({ timeout: 15000 });
  await expect(k.locator('#cafeKioskTitle')).toHaveText('سفارش از کیوسک');
  await k.locator('[data-kiosk-service="takeaway"]').click();
  const latte = k.locator('.ck-tile', { hasText: 'لاته اول پرداخت' });
  await latte.click();
  await latte.click();
  await k.locator('.ck-tile', { hasText: 'کیک اول پرداخت' }).click();
  await expect(k.locator('#cafeKioskTotal')).toContainText('۳۳۰٬۰۰۰');
  await k.locator('#cafeKioskNote').fill('بدون شکر');
  await k.locator('#cafeKioskSubmit').click();
  await expect(k.locator('#cafeKioskNumber')).toHaveText('۱');
  await expect(k.locator('.ck-done')).toContainText('بیرون‌بر');
  expect((await snap(page)).orders.length, 'nothing reaches the kitchen before the till approves it').toBe(before);

  // The till tab picks the kiosk order up through the shared vault.
  const row = page.locator('#rbQrInbox [data-kiosk-queue="1"]');
  await expect(row).toContainText('کیوسک، شماره ۱، بیرون‌بر', { timeout: 20000 });
  await expect(row).toContainText('در انتظار تأیید');
  await row.getByRole('button', { name: 'تأیید و ارسال' }).click();
  await expect.poll(async () => (await snap(page)).orders.length).toBe(before + 1);
  const order = (await snap(page)).orders.slice(-1)[0];
  expect(order.serviceType).toBe('takeaway');
  expect(order.queueNumber).toBe(1);
  expect(order.lines.find(l => l.goodsId === ids.latte).quantity).toBe(2);

  const sheet = await openSheet(page, order.number);
  await expect(sheet.locator('.co-payfirst')).toContainText('اقلام به آشپزخانه فرستاده می‌شوند');
  await expect(sheet.locator('.co-amount')).toHaveText('۳۳۰٬۰۰۰');
  await sheet.locator('.co-pay').click();
  await expect(sheet.locator('.co-payfirst-done')).toContainText('شماره صف ۱');
  const paid = (await snap(page)).orders.find(o => o.id === order.id);
  expect(paid.status).toBe('settled');
  expect(paid.payFirst).toBe(true);
  expect(await ticketStatuses(page, order.id)).toEqual(['queued', 'queued']);
  expect((await ledger(page)).unbalanced).toBe(0);

  // The next kiosk order gets the next number; with no manager PIN the kiosk closes from its exit button.
  await k.locator('#cafeKioskNew').click();
  await expect(k.locator('[data-kiosk-service="counter"]')).toBeVisible();
  await k.locator('#cafeKioskExit').click();
  await expect(k).toHaveCount(0);
  await kiosk.close();
  expect(pageErrors, 'browser runtime errors').toEqual([]);
  expect(kioskErrors, 'kiosk tab runtime errors').toEqual([]);
});

test('mobile layout: café kiosk on a phone keeps big service buttons and item tiles, no sideways scrolling, readable text, and an order still gets its queue number', async ({ page }) => {
  const pageErrors = await startFinancialApp(page);
  await seed(page, { qty: 0 });
  await selectIndustryProfile(page, 'restaurant');
  await openSection(page, 'restaurantSection');
  await expect(page.locator('#cafeToday')).toBeVisible({ timeout: 15000 });
  await page.evaluate(() => { location.hash = '#kiosk'; });
  const k = page.locator('#cafeKiosk');
  await expect(k).toBeVisible();
  const check = () => page.evaluate(() => {
    const host = document.getElementById('cafeKiosk');
    const vis = e => { const r = e.getBoundingClientRect(), cs = getComputedStyle(e); return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none'; };
    const small = [], tiny = [];
    for (const el of host.querySelectorAll('*')) {
      if (!vis(el)) continue;
      if ([...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim()) && parseFloat(getComputedStyle(el).fontSize) < 12) tiny.push(el.tagName + ':' + el.textContent.trim().slice(0, 20));
      if (el.matches('button,select,input:not([type=checkbox]):not([type=radio])')) { const r = el.getBoundingClientRect(); if (r.height < 44 || r.width < 44) small.push(el.tagName + ':' + (el.textContent || el.getAttribute('aria-label') || '').trim().slice(0, 20)); }
    }
    return { overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth, hostOverflow: host.scrollWidth - host.clientWidth, small, tiny };
  });
  let r = await check();
  expect(r.overflow).toBeLessThanOrEqual(0);
  expect(r.hostOverflow).toBeLessThanOrEqual(0);
  expect(r.small, 'start screen: controls under 44px').toEqual([]);
  expect(r.tiny, 'start screen: text under 12px').toEqual([]);
  await k.locator('[data-kiosk-service="counter"]').click();
  await k.locator('.ck-tile', { hasText: 'لاته اول پرداخت' }).click();
  r = await check();
  expect(r.overflow).toBeLessThanOrEqual(0);
  expect(r.hostOverflow).toBeLessThanOrEqual(0);
  expect(r.small, 'menu screen: controls under 44px').toEqual([]);
  expect(r.tiny, 'menu screen: text under 12px').toEqual([]);
  await expect(k.locator('#cafeKioskTotal')).toContainText('۱۲۰٬۰۰۰');
  await k.locator('#cafeKioskSubmit').scrollIntoViewIfNeeded();
  await k.locator('#cafeKioskSubmit').click();
  await expect(k.locator('#cafeKioskNumber')).toHaveText('۱');
  await expect(k.locator('.ck-done')).toContainText('اینجا می‌خورم');
  r = await check();
  expect(r.overflow).toBeLessThanOrEqual(0);
  expect(r.small, 'done screen: controls under 44px').toEqual([]);
  expect(pageErrors, 'browser runtime errors').toEqual([]);
});
