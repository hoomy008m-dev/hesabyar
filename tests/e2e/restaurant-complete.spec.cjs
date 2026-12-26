const { test, expect } = require('@playwright/test');
const { startFinancialApp, openRestaurantWorkspace } = require('./financial-workflow-helpers.cjs');

/* تکمیل پنل کافه/رستوران از راه رابط واقعی فضای کاری: ارسال و پیک (منتقل‌شده از #190)، امتیاز باشگاه روی صورت‌حساب
 * تقسیم‌شده و بازگشت امتیاز با برگشت فروش، تنظیم انقضای امتیاز، و نشست PIN مدیر که پس از تازه‌سازی می‌ماند و با بی‌کاری قفل می‌شود. */

const snap = page => page.evaluate(() => window.HesabyarBusiness.restaurantSnapshot());
const toasts = page => page.locator('#appToastRegion');
const accountBalance = (page, code) => page.evaluate(c => JSON.parse(localStorage.getItem('hesabyar_journal_entries_v1') || '[]').reduce((n, v) => n + v.lines.filter(x => String(x.accountCode) === c).reduce((m, x) => m + Number(x.debit || 0) - Number(x.credit || 0), 0), 0), code);
const ledgerIsBalanced = page => page.evaluate(() => JSON.parse(localStorage.getItem('hesabyar_journal_entries_v1') || '[]').every(v => {
  const d = v.lines.reduce((n, x) => n + Number(x.debit || 0), 0), c = v.lines.reduce((n, x) => n + Number(x.credit || 0), 0);
  return d === c && d > 0;
}));
const orderCard = (page, number) => page.locator('#restOrders .rest-order-card').filter({ has: page.locator('strong', { hasText: number }) }).first();

async function seed(page, suffix) {
  return page.evaluate(async s => {
    const b = window.HesabyarBusiness;
    const warehouse = b.createWarehouse({ name: 'انبار تکمیل' + s });
    const party = b.createParty({ name: 'مشتری تکمیل' + s, type: 'customer' });
    const cake = b.createGood({ name: 'کیک تکمیل' + s, kind: 'goods', price: 4000, cost: 1500, initialQty: 40, warehouseId: warehouse.id });
    b.linkRestaurantMenuItem({ goodsId: cake.id, category: 'شیرینی' });
    await window.HesabyarVault.flush();
    return { warehouse: 'انبار تکمیل' + s, party: 'مشتری تکمیل' + s, cake: 'کیک تکمیل' + s };
  }, suffix);
}

async function newOrder(page, ids, { service = 'takeaway', qty = 1, delivery } = {}) {
  await page.locator('#restService').selectOption(service);
  await page.locator('#restParty').selectOption({ label: ids.party });
  await page.locator('#restWarehouse').selectOption({ label: ids.warehouse });
  if (delivery) {
    await page.locator('#restCustomer').fill(delivery.name);
    await page.locator('#restDeliveryPhone').fill(delivery.phone);
    await page.locator('#restDeliveryAddress').fill(delivery.address);
  }
  const line = page.locator('#restLines .rest-order-line').nth(0);
  await line.locator('.rest-line-good').selectOption({ label: ids.cake });
  await line.locator('.rest-line-qty').fill(String(qty));
  await page.locator('#restOrderForm button[type="submit"]').click();
}

async function readyFromKitchenList(page, orderNumber) {
  const kitchen = page.locator('#restKitchen');
  await expect(kitchen.locator('.actions', { hasText: orderNumber }).filter({ hasText: 'وضعیت: در صف' }).first()).toBeVisible();
  for (const label of ['شروع آماده‌سازی', 'آماده شد']) {
    const buttons = kitchen.getByRole('button', { name: label, exact: true });
    for (let guard = 0; guard < 12; guard++) {
      const before = await buttons.count();
      if (before === 0) break;
      await buttons.first().click();
      await expect.poll(() => buttons.count()).toBeLessThan(before);
    }
  }
  await expect(kitchen.getByRole('button', { name: 'آماده شد', exact: true })).toHaveCount(0);
}

test('delivery dispatch: assign a staff or outside courier in the orders workspace, leave → delivered, leave → failed with a reason, courier report', async ({ page }) => {
  const pageErrors = await startFinancialApp(page);
  const ids = await seed(page, ' پیک');
  await openRestaurantWorkspace(page);
  // the dispatch panel lives on the «صندوق و سفارش» workspace page, beside the pickup queue
  await expect(page.locator('#restaurantSection [data-workspace-page="orders"] #rpDispatchPanel')).toHaveCount(1);
  await expect(page.locator('#restWorkspaceNav button[data-workspace-target="orders"]')).toBeVisible();

  await page.locator('#rpStaffName').fill('پیک داخلی آزمون');
  await page.locator('#rpStaffRole').selectOption('waiter');
  await page.locator('#rpStaffForm button[type="submit"]').click();
  await expect(page.locator('#rpStaffList')).toContainText('پیک داخلی آزمون');

  const address = { name: 'سارا محمدی', phone: '09121112233', address: 'تهران، ولیعصر، کوچه ۵، پلاک ۸' };
  await newOrder(page, ids, { service: 'delivery', delivery: address });
  await expect(orderCard(page, 'R-000001')).toBeVisible();
  await newOrder(page, ids, { service: 'delivery', delivery: { ...address, name: 'رضا کریمی' } });
  await expect(orderCard(page, 'R-000002')).toBeVisible();

  const panel = page.locator('#rpDispatchPanel');
  await expect(panel.locator('#rpDispatchOrder option')).toHaveCount(3);
  await panel.locator('#rpDispatchOrder').selectOption({ index: 1 });
  await panel.locator('#rpDispatchStaff').selectOption({ label: 'پیک داخلی آزمون · پیشخدمت' });
  await panel.getByRole('button', { name: 'تخصیص پیک' }).click();
  await expect(toasts(page)).toContainText('پیک پیک داخلی آزمون برای سفارش');
  await panel.locator('#rpDispatchOrder').selectOption({ index: 1 });
  await panel.locator('#rpDispatchCourier').fill('پیک بیرونی');
  await panel.getByRole('button', { name: 'تخصیص پیک' }).click();
  await expect(panel.locator('#rpDispatchList [data-status="assigned"]')).toHaveCount(2);
  await expect(panel.locator('#rpDispatchOrder option')).toHaveCount(1);
  await expect(orderCard(page, 'R-000001').locator('.rp-dispatch-chip')).toContainText('تخصیص‌یافته');
  await expect(orderCard(page, 'R-000001')).toContainText('پیک: پیک داخلی آزمون');

  const r1 = panel.locator('#rpDispatchList [data-dispatch="R-000001"]');
  const r2 = panel.locator('#rpDispatchList [data-dispatch="R-000002"]');
  await r1.getByRole('button', { name: 'خروج از رستوران R-000001' }).click();
  await expect(r1).toHaveAttribute('data-status', 'out_for_delivery');
  await r1.getByRole('button', { name: 'تحویل شد R-000001' }).click();
  await expect(r1).toHaveAttribute('data-status', 'delivered');
  await r2.getByRole('button', { name: 'خروج از رستوران R-000002' }).click();
  await expect(r2).toHaveAttribute('data-status', 'out_for_delivery');
  await r2.getByRole('button', { name: 'ناموفق R-000002' }).click();
  await expect(toasts(page)).toContainText('برای ارسال ناموفق دلیل');
  await expect(r2).toHaveAttribute('data-status', 'out_for_delivery');
  await r2.getByRole('textbox', { name: 'دلیل ارسال ناموفق R-000002' }).fill('مشتری پاسخ نداد');
  await r2.getByRole('button', { name: 'ناموفق R-000002' }).click();
  await expect(r2).toHaveAttribute('data-status', 'failed');
  await expect(r2).toContainText('دلیل: مشتری پاسخ نداد');
  await expect(orderCard(page, 'R-000002').locator('.rp-dispatch-chip')).toContainText('ناموفق');
  // a failed delivery is offered again for a new courier
  await expect(panel.locator('#rpDispatchOrder option', { hasText: 'R-000002' })).toHaveCount(1);

  await panel.getByRole('button', { name: 'گزارش پیک‌ها' }).click();
  const report = panel.locator('#rpCourierReport');
  await expect(report.locator('tr', { hasText: 'پیک داخلی آزمون' })).toContainText('۱۰۰');
  await expect(report.locator('tr', { hasText: 'پیک بیرونی' })).toBeVisible();

  const s = await snap(page);
  const actions = s.audit.filter(e => e.action.startsWith('dispatch.')).map(e => e.action);
  expect(actions).toEqual(expect.arrayContaining(['dispatch.assigned', 'dispatch.out_for_delivery', 'dispatch.delivered', 'dispatch.failed']));
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('hesabyar_restaurant_dispatches_v1') || '[]'));
  expect(stored.map(d => d.status).sort()).toEqual(['delivered', 'failed']);
  expect(pageErrors, 'browser runtime errors').toEqual([]);
});

test('loyalty on a split bill: points land on the chosen guest invoice, refunding that guest returns them (Dr 4012 / Cr 2305), expiry is configurable', async ({ page }) => {
  const pageErrors = await startFinancialApp(page);
  const ids = await seed(page, ' باشگاه');
  await openRestaurantWorkspace(page);
  await page.locator('#rpLoyaltyEvery').fill('1000');
  await page.locator('#rpLoyaltyPoints').fill('1');
  await page.locator('#rpLoyaltyValue').fill('10');
  await page.locator('#rpLoyaltyMin').fill('0');
  await page.locator('#rpLoyaltyForm button[type="submit"]').click();
  await expect(toasts(page)).toContainText('قواعد باشگاه مشتریان ذخیره شد');

  // Visit 1 earns 20 points (5 × 4000).
  await newOrder(page, ids, { qty: 5 });
  const c1 = orderCard(page, 'R-000001');
  await c1.getByRole('textbox', { name: 'تلفن مشتری باشگاه R-000001' }).fill('09125554433');
  await c1.getByRole('textbox', { name: 'نام مشتری جدید R-000001' }).fill('عضو تقسیم');
  await c1.getByRole('button', { name: 'پیوند مشتری R-000001' }).click();
  await expect(toasts(page)).toContainText('مشتری تازه عضو باشگاه شد');
  await orderCard(page, 'R-000001').getByRole('button', { name: 'ارسال به آشپزخانه' }).click();
  await readyFromKitchenList(page, 'R-000001');
  await orderCard(page, 'R-000001').getByRole('button', { name: 'ثبت پرداخت و صدور فاکتور' }).click();
  await expect(page.locator('#restSettled')).toContainText('R-000001');
  expect(await accountBalance(page, '2305')).toBe(-200);

  // Visit 2: two cakes, redeem 6 points, split equally with the points on guest 2.
  await newOrder(page, ids, { qty: 2 });
  await orderCard(page, 'R-000002').getByRole('textbox', { name: 'تلفن مشتری باشگاه R-000002' }).fill('09125554433');
  await orderCard(page, 'R-000002').getByRole('button', { name: 'پیوند مشتری R-000002' }).click();
  await expect(orderCard(page, 'R-000002').locator('.rp-member')).toContainText('عضو تقسیم');
  await orderCard(page, 'R-000002').getByRole('spinbutton', { name: 'امتیاز قابل استفاده R-000002' }).fill('6');
  await orderCard(page, 'R-000002').getByRole('button', { name: 'استفاده از امتیاز R-000002' }).click();
  await expect(orderCard(page, 'R-000002')).toContainText('امتیاز استفاده‌شده');
  await orderCard(page, 'R-000002').getByRole('button', { name: 'ارسال به آشپزخانه' }).click();
  await readyFromKitchenList(page, 'R-000002');
  const card = orderCard(page, 'R-000002');
  await card.getByRole('spinbutton', { name: 'تعداد مهمانان' }).fill('2');
  await card.getByRole('combobox', { name: 'مهمان استفاده‌کننده از امتیاز' }).selectOption('2');
  await card.getByRole('button', { name: 'تقسیم صورت‌حساب' }).click();
  await expect(card.locator('.rest-guest')).toHaveCount(2);
  await expect(card.locator('.rest-guest[data-guest="2"]')).toContainText('امتیاز باشگاه');
  await expect(card.getByRole('combobox', { name: 'مهمان استفاده‌کننده از امتیاز R-000002' })).toHaveValue('2');
  await card.getByRole('button', { name: 'تسویه مهمان 2' }).click();
  await expect.poll(() => page.evaluate(() => (JSON.parse(localStorage.getItem('hesabyar_business_invoices_v1') || '[]').find(x => x.number === 'REST-R-000002-G2') || {}).total)).toBe(3940);
  await card.getByRole('button', { name: 'تسویه مهمان 1' }).click();
  await expect(page.locator('#restSettled')).toContainText('تقسیم 2');
  let s = await snap(page);
  const o2 = s.orders.find(x => x.number === 'R-000002');
  expect(o2.settlement).toMatchObject({ loyaltyDiscount: 60, pointsRedeemed: 6, loyaltyGuest: 2 });
  const redeem = s.loyalty.find(x => x.kind === 'redeem' && x.orderId === o2.id);
  const g2 = o2.split.guests.find(g => g.guest === 2);
  expect(redeem.invoiceId).toBe(g2.invoiceId);

  // Refund guest 2 in full from the settled list: the 6 redeemed points come back.
  await page.getByRole('button', { name: 'برگشت سفارش R-000002' }).click();
  const form = page.locator('.rest-refund');
  await form.getByRole('combobox', { name: 'فاکتور مبدأ برگشت' }).selectOption({ label: 'مهمان 2 · REST-R-000002-G2' });
  await form.getByRole('textbox', { name: 'دلیل برگشت' }).fill('مهمان دوم منصرف شد');
  await form.getByRole('button', { name: 'برگشت کامل باقیمانده' }).click();
  await expect(toasts(page)).toContainText('امتیاز استفاده‌شده به مشتری برگشت');
  s = await snap(page);
  const restore = s.loyalty.find(x => x.kind === 'restore' && x.orderId === o2.id);
  expect(restore).toMatchObject({ points: 6, value: 60 });
  const v = await page.evaluate(id => JSON.parse(localStorage.getItem('hesabyar_journal_entries_v1') || '[]').find(x => String(x.sourceKey || '').startsWith('business:restaurant-loyalty-restore:' + id)), o2.id);
  expect(v.lines.map(l => [l.accountCode, l.debit, l.credit])).toEqual([['4012', 60, 0], ['2305', 0, 60]]);
  const liability = await page.evaluate(() => window.HesabyarBusiness.restaurantLoyaltyOverview().liability);
  expect(await accountBalance(page, '2305')).toBe(-liability);
  await expect(page.locator('#rpLoyaltySummary')).toContainText('امتیاز بازگشته به مشتری');
  expect(await ledgerIsBalanced(page)).toBe(true);

  // Expiry: off by default, switched on with a month count; nothing is due today.
  await expect(page.locator('#rpLoyaltyExpiryNote')).toContainText('انقضای امتیاز خاموش است');
  await page.locator('#rpLoyaltyExpiry').fill('6');
  await page.locator('#rpLoyaltyForm button[type="submit"]').click();
  await expect(page.locator('#rpLoyaltyExpiryNote')).toContainText('امتیاز پس از ۶ ماه');
  await page.locator('#rpLoyaltyExpire').click();
  await expect(toasts(page)).toContainText('امتیاز سررسیده‌ای نیست');
  expect(pageErrors, 'browser runtime errors').toEqual([]);
});

test('manager PIN session survives a page reload in this tab, then auto-locks after the configured idle minutes', async ({ page }) => {
  const pageErrors = await startFinancialApp(page);
  await openRestaurantWorkspace(page);
  await page.locator('#rpStaffName').fill('مدیر نشست');
  await page.locator('#rpStaffRole').selectOption('manager');
  await page.locator('#rpStaffPin').fill('2468');
  await page.locator('#rpStaffForm button[type="submit"]').click();
  await expect(page.locator('#rpStaffList')).toContainText('مدیر نشست · مدیر · PIN دارد');
  await page.locator('#rpSignInStaff').selectOption({ label: 'مدیر نشست · مدیر 🔒' });
  await page.locator('#rpSignInPin').fill('2468');
  await page.locator('#rpSignInForm button[type="submit"]').click();
  await expect(page.locator('#rpOperatorBadge')).toHaveText('مدیر نشست · مدیر');
  await page.locator('#rpPinSessionMinutes').fill('2');
  await page.locator('#rpPinSessionForm button[type="submit"]').click();
  await expect(toasts(page)).toContainText('قفل خودکار پس از ۲ دقیقه');
  await expect(page.locator('#rpOperatorTimer')).toContainText('قفل خودکار در');
  const stored = await page.evaluate(() => ({ session: sessionStorage.getItem('hesabyar_restaurant_operator_session_v1'), local: Object.keys(localStorage).filter(k => k.includes('operator_session')) }));
  expect(stored.session).not.toContain('2468');
  expect(stored.local).toEqual([]);

  await page.evaluate(() => window.HesabyarVault.flush());
  await page.reload({ waitUntil: 'domcontentloaded' });
  await expect(page.locator('#quickAdd')).toBeVisible({ timeout: 45000 });
  await expect.poll(() => page.evaluate(() => !!window.HesabyarVault?.enabled), { timeout: 45000 }).toBe(true);
  await openRestaurantWorkspace(page);
  await expect(page.locator('#rpOperatorBadge')).toHaveText('مدیر نشست · مدیر');
  await expect(page.locator('#rpPinSessionMinutes')).toHaveValue('2');

  // two minutes without activity: the idle check locks the session and says so
  await page.evaluate(() => { const k = 'hesabyar_restaurant_operator_session_v1', v = JSON.parse(sessionStorage.getItem(k)); sessionStorage.setItem(k, JSON.stringify({ ...v, lastActive: Date.now() - 125000 })); });
  await expect(toasts(page)).toContainText('به دلیل بی‌کاری', { timeout: 15000 });
  await expect(page.locator('#rpOperatorBadge')).toHaveText('بدون ورود');
  expect(await page.evaluate(() => sessionStorage.getItem('hesabyar_restaurant_operator_session_v1'))).toBeNull();
  const s = await snap(page);
  expect(s.audit.some(e => e.action === 'staff.autolock' && e.details.reason === 'idle')).toBe(true);
  expect(pageErrors, 'browser runtime errors').toEqual([]);
});

test('existing backend features now in the UI: rename a floor zone (tables follow) and edit a reservation (conflict still refused)', async ({ page }) => {
  const pageErrors = await startFinancialApp(page);
  await openRestaurantWorkspace(page);
  await page.locator('#rpZoneName').fill('حیاط');
  await page.locator('#rpZoneForm button[type="submit"]').click();
  await expect(page.locator('#rpZoneList')).toContainText('حیاط');
  await page.locator('#restTableName').fill('میز حیاط');
  await page.locator('#restTableArea').fill('حیاط');
  await page.locator('#restTableSeats').fill('4');
  await page.locator('#restTableForm button[type="submit"]').click();
  await expect(page.locator('#rpTableMap [data-zone="حیاط"]')).toContainText('میز حیاط');
  const chip = page.locator('#rpZoneList .rest-chip', { hasText: 'حیاط' });
  await chip.locator('summary').click();
  await chip.getByRole('textbox', { name: 'نام تازه بخش حیاط' }).fill('باغ');
  await chip.getByRole('button', { name: 'ذخیره نام بخش حیاط' }).click();
  await expect(page.locator('#rpZoneList')).toContainText('باغ');
  await expect(page.locator('#rpTableMap [data-zone="باغ"]')).toContainText('میز حیاط');

  const reserve = async (name, time) => {
    await page.locator('#restResTime').fill(time);
    await page.locator('#restResParty').fill('2');
    await page.locator('#restResName').fill(name);
    await page.locator('#restResPhone').fill('09121234567');
    await page.locator('#restResTable').selectOption({ label: 'میز حیاط · باغ · 4 نفر' });
    await page.locator('#restResForm button[type="submit"]').click();
    await expect(page.locator('#restReservations')).toContainText(name);
  };
  await reserve('رزرو اول', '19:00');
  await reserve('رزرو دوم', '21:00');
  const row = page.locator('#restReservations .rest-reservation[data-reservation="رزرو اول"]');
  await row.locator('summary', { hasText: 'ویرایش' }).click();
  await row.getByRole('textbox', { name: 'ساعت رزرو رزرو اول' }).fill('20:30');
  await row.getByRole('button', { name: 'ذخیره ویرایش رزرو رزرو اول' }).click();
  await expect(toasts(page)).toContainText('رزرو دیگری دارد');
  let s = await snap(page);
  expect(s.reservations.find(r => r.name === 'رزرو اول').time).toBe('19:00');
  const row2 = page.locator('#restReservations .rest-reservation[data-reservation="رزرو اول"]');
  if (!(await row2.locator('details').evaluate(d => d.open))) await row2.locator('summary', { hasText: 'ویرایش' }).click();
  await row2.getByRole('textbox', { name: 'ساعت رزرو رزرو اول' }).fill('17:00');
  await row2.getByRole('spinbutton', { name: 'تعداد نفرات رزرو رزرو اول' }).fill('3');
  await row2.getByRole('button', { name: 'ذخیره ویرایش رزرو رزرو اول' }).click();
  await expect(toasts(page)).toContainText('رزرو به‌روز شد');
  s = await snap(page);
  expect(s.reservations.find(r => r.name === 'رزرو اول')).toMatchObject({ time: '17:00', partySize: 3 });
  expect(s.audit.some(e => e.action === 'reservation.updated') && s.audit.some(e => e.action === 'zone.renamed')).toBe(true);
  expect(pageErrors, 'browser runtime errors').toEqual([]);
});
