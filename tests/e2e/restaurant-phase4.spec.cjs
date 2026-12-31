const fs = require('node:fs');
const { test, expect } = require('@playwright/test');
const { startFinancialApp, openRestaurantWorkspace } = require('./financial-workflow-helpers.cjs');

/* فاز چهارم کافه/رستوران از راه رابط کاربری واقعی فضای کاری: نقشه سالن، ایستگاه، ساعت خوش، کد تخفیف، باشگاه مشتریان،
 * صف تحویل، برگشت، PIN مدیر، گزارش Z، سطح نگهداری و پیش‌نویس خرید، منوی دیجیتال و QR. */

const ledgerIsBalanced = page => page.evaluate(() => JSON.parse(localStorage.getItem('hesabyar_journal_entries_v1') || '[]').every(v => {
  const d = v.lines.reduce((n, x) => n + Number(x.debit || 0), 0), c = v.lines.reduce((n, x) => n + Number(x.credit || 0), 0);
  return d === c && d > 0 && v.lines.every(x => Number.isSafeInteger(Number(x.debit || 0)) && Number.isSafeInteger(Number(x.credit || 0)));
}));
const accountBalance = (page, code) => page.evaluate(c => JSON.parse(localStorage.getItem('hesabyar_journal_entries_v1') || '[]').reduce((n, v) => n + v.lines.filter(x => String(x.accountCode) === c).reduce((m, x) => m + Number(x.debit || 0) - Number(x.credit || 0), 0), 0), code);
const snap = page => page.evaluate(() => window.HesabyarBusiness.restaurantSnapshot());
const faNum = (page, n) => page.evaluate(v => typeof window.fmt === 'function' ? window.fmt(Math.round(v)) : new Intl.NumberFormat('fa-IR').format(Math.round(v)), n);
const toasts = page => page.locator('#appToastRegion');
/** مانند openRestaurantWorkspace همه صفحه‌های فضای کاری را پس از ناوبری واقعی (دکمه‌های نقشه سالن/پیش‌نویس) دوباره نمایش می‌دهد. */
const revealAll = page => page.evaluate(() => document.querySelectorAll('#restaurantSection [data-workspace-page]').forEach(n => { n.hidden = false; }));
const orderCard = (page, number) => page.locator('#restOrders .rest-order-card').filter({ has: page.locator('strong', { hasText: number }) }).first();

async function seed(page, suffix) {
  return page.evaluate(async s => {
    const b = window.HesabyarBusiness;
    const warehouse = b.createWarehouse({ name: 'انبار فاز چهار' + s });
    const milk = b.createGood({ name: 'شیر فاز چهار' + s, kind: 'goods', unit: 'لیتر', price: 0, cost: 300, initialQty: 20, warehouseId: warehouse.id });
    const bean = b.createGood({ name: 'قهوه فاز چهار' + s, kind: 'goods', unit: 'کیلوگرم', price: 0, cost: 50000, initialQty: 3, warehouseId: warehouse.id });
    const cake = b.createGood({ name: 'کیک فاز چهار' + s, kind: 'goods', price: 4000, cost: 1500, initialQty: 30, warehouseId: warehouse.id });
    const latte = await b.createRestaurantMenuItem({ name: 'لاته فاز چهار' + s, price: 5000, taxRate: 0, category: 'نوشیدنی گرم', ingredients: [{ goodsId: milk.id, quantity: 0.2 }, { goodsId: bean.id, quantity: 0.018 }] });
    b.linkRestaurantMenuItem({ goodsId: cake.id, category: 'شیرینی' });
    await window.HesabyarVault.flush();
    return { warehouseId: warehouse.id, warehouse: 'انبار فاز چهار' + s, milkId: milk.id, cakeId: cake.id, latteId: latte.good.id, latte: 'لاته فاز چهار' + s, cake: 'کیک فاز چهار' + s, milk: 'شیر فاز چهار' + s };
  }, suffix);
}

async function fillOrder(page, ids, { service, items }) {
  await page.locator('#restService').selectOption(service);
  await page.locator('#restWarehouse').selectOption({ label: ids.warehouse });
  for (let i = 0; i < items.length; i++) {
    if (i > 0) await page.locator('#restAddLine').click();
    const line = page.locator('#restLines .rest-order-line').nth(i);
    await line.locator('.rest-line-good').selectOption({ label: items[i].name });
    await line.locator('.rest-line-qty').fill(String(items[i].qty));
    if (items[i].hold) await line.locator('.rest-line-hold').check();
  }
  await page.locator('#restOrderForm button[type="submit"]').click();
}

/** همه تیکت‌های باز را از فهرست تیکت آشپزخانه (KOT) با دکمه‌های همان صفحه آماده می‌کند. */
async function readyFromKitchenList(page, orderNumber) {
  const kitchen = page.locator('#restKitchen');
  // the send/fire write re-renders the ticket list asynchronously: wait for this order's queued tickets first
  await expect(kitchen.locator('.actions', { hasText: orderNumber }).filter({ hasText: 'وضعیت: در صف' }).first()).toBeVisible();
  for (const label of ['شروع آماده‌سازی', 'آماده شد']) {
    const buttons = kitchen.getByRole('button', { name: label, exact: true });
    for (let guard = 0; guard < 12; guard++) {
      const before = await buttons.count();
      if (before === 0) break;
      await buttons.first().click();
      // wait for the durable write + re-render before the next click (the clicked ticket's button disappears)
      await expect.poll(() => buttons.count()).toBeLessThan(before);
    }
  }
  await expect(kitchen.getByRole('button', { name: 'شروع آماده‌سازی', exact: true })).toHaveCount(0);
  await expect(kitchen.getByRole('button', { name: 'آماده شد', exact: true })).toHaveCount(0);
}

async function payCard(page, number) {
  const card = orderCard(page, number);
  await card.getByRole('button', { name: 'ثبت پرداخت و صدور فاکتور' }).click();
  await expect(page.locator('#restSettled')).toContainText(number);
}

test('table map → station routing → happy hour + promo → loyalty earn/redeem with queue pickup → refund reverses points (IFRS 15 ledger)', async ({ page }) => {
  // The longest café scenario (floor, stations, promos, loyalty, queue, refund) — give it the slow-test budget on loaded CI runners.
  test.slow();
  const pageErrors = await startFinancialApp(page);
  const ids = await seed(page, ' الف');
  await openRestaurantWorkspace(page);

  // Floor: default zones, a VIP table on the live table map.
  await page.locator('#rpZoneDefaults').click();
  await expect(page.locator('#rpZoneList')).toContainText('VIP');
  await page.locator('#restTableName').fill('میز هفت');
  await page.locator('#restTableArea').fill('VIP');
  await page.locator('#restTableSeats').fill('6');
  await page.locator('#restTableForm button[type="submit"]').click();
  const tableCard = page.locator('#rpTableMap section[data-zone="VIP"] .rp-table[data-table="میز هفت"]');
  await expect(tableCard).toHaveAttribute('data-status', 'free');

  // Stations: defaults, then route hot drinks to the bar.
  await page.locator('#rpStationDefaults').click();
  await page.getByRole('button', { name: 'ویرایش ایستگاه بار/کافه' }).click();
  await page.locator('#rpStationCategories').fill('نوشیدنی گرم');
  await page.locator('#rpStationPrinter').selectOption('escpos');
  await page.locator('#rpStationForm button[type="submit"]').click();
  await expect(page.locator('#rpStationList')).toContainText('دسته‌ها: نوشیدنی گرم');

  // Club rules, happy hour for hot drinks all day, and a 10% promo code.
  await page.locator('#rpLoyaltyEvery').fill('1000');
  await page.locator('#rpLoyaltyPoints').fill('1');
  await page.locator('#rpLoyaltyValue').fill('10');
  await page.locator('#rpLoyaltyMin').fill('0');
  await page.locator('#rpLoyaltyForm button[type="submit"]').click();
  await expect(toasts(page)).toContainText('قواعد باشگاه مشتریان ذخیره شد');
  await page.locator('#rpRuleName').fill('ساعت خوش آزمون');
  await page.locator('#rpRuleValue').fill('20');
  await page.locator('#rpRuleFrom').fill('00:00');
  await page.locator('#rpRuleTo').fill('23:59');
  await page.locator('#rpRuleCategories').fill('نوشیدنی گرم');
  await page.locator('#rpRuleForm button[type="submit"]').click();
  await page.locator('#rpPromoCode').fill('welcome10');
  await page.locator('#rpPromoValue').fill('10');
  await page.locator('#rpPromoForm button[type="submit"]').click();
  await expect(page.locator('#rpPricingList')).toContainText('کد WELCOME10');
  await expect(page.locator('#rpPricingList')).toContainText('ساعت خوش آزمون');

  // Order from the table map; the cake is held for a later course.
  await tableCard.getByRole('button', { name: 'سفارش جدید میز میز هفت' }).click();
  await expect(page.locator('#restWorkspaceNav [data-workspace-target="orders"]')).toHaveAttribute('aria-current', 'page');
  await expect(page.locator('[data-workspace-page="floor"]')).toBeHidden();
  await expect(page.locator('#restService')).toHaveValue('dine_in');
  await expect(page.locator('#restTable option:checked')).toHaveText('میز هفت · VIP');
  await revealAll(page);
  await page.locator('#restWarehouse').selectOption({ label: ids.warehouse });
  await page.locator('#restLines .rest-order-line').first().locator('.rest-line-good').selectOption({ label: ids.latte });
  await page.locator('#restLines .rest-order-line').first().locator('.rest-line-qty').fill('2');
  await page.locator('#restAddLine').click();
  const second = page.locator('#restLines .rest-order-line').nth(1);
  await second.locator('.rest-line-good').selectOption({ label: ids.cake });
  await second.locator('.rest-line-hold').check();
  await page.locator('#restOrderForm button[type="submit"]').click();
  const card = orderCard(page, 'R-000001');
  await expect(card).toContainText('ساعت خوش آزمون');
  await expect(tableCard).toHaveAttribute('data-status', 'occupied');
  await expect(tableCard).toContainText('R-000001');

  await card.getByRole('button', { name: 'ارسال به آشپزخانه' }).click();
  await page.locator('#rpStationView').selectOption({ label: 'بار/کافه' });
  await expect(page.locator('#rpStationBoard')).toContainText(ids.latte);
  await expect(page.locator('#rpStationBoard')).not.toContainText(ids.cake);
  // Full-screen KDS filtered by station.
  await page.locator('#restOpenKds').click();
  const kds = page.getByRole('dialog', { name: 'نمایش آشپزخانه (KDS)' });
  await kds.locator('#restKdsStation').selectOption({ label: 'بار/کافه' });
  await expect(kds).toContainText(ids.latte);
  await expect(kds).not.toContainText(ids.cake);
  await kds.getByRole('button', { name: 'بستن نمایش آشپزخانه' }).click();
  // Fire the held course: it lands on the default kitchen station.
  await orderCard(page, 'R-000001').getByRole('button', { name: 'ارسال اقلام نگه‌داشته R-000001' }).click();
  await page.locator('#rpStationView').selectOption({ label: 'آشپزخانه' });
  await expect(page.locator('#rpStationBoard')).toContainText(ids.cake);
  await readyFromKitchenList(page, 'R-000001');

  // Club member by phone, promo code, then pay.
  const c1 = orderCard(page, 'R-000001');
  await c1.getByRole('textbox', { name: 'تلفن مشتری باشگاه R-000001' }).fill('09121234567');
  await c1.getByRole('textbox', { name: 'نام مشتری جدید R-000001' }).fill('مهمان باشگاه آزمون');
  await c1.getByRole('button', { name: 'پیوند مشتری R-000001' }).click();
  await expect(toasts(page)).toContainText('مشتری تازه عضو باشگاه شد');
  await orderCard(page, 'R-000001').getByRole('textbox', { name: 'کد تخفیف R-000001' }).fill('WELCOME10');
  await orderCard(page, 'R-000001').getByRole('button', { name: 'اعمال کد تخفیف R-000001' }).click();
  await expect(orderCard(page, 'R-000001')).toContainText('کد WELCOME10');
  const bill1 = await page.evaluate(() => { const b = window.HesabyarBusiness, o = b.restaurantSnapshot().orders.find(x => x.number === 'R-000001'); return b.restaurantBill(o.id); });
  expect(bill1.lineDiscounts).toBe(2000);           // 20% happy hour on 2 × 5000
  expect(bill1.promoDiscount).toBe(1200);           // 10% of 12000
  expect(bill1.total).toBe(10800);
  await payCard(page, 'R-000001');
  await expect(tableCard).toHaveAttribute('data-status', 'free');

  let s = await snap(page);
  const o1 = s.orders.find(x => x.number === 'R-000001');
  expect(o1.settlement).toMatchObject({ promoCode: 'WELCOME10', promoDiscount: 1200, pointsEarned: 10 });
  expect(await accountBalance(page, '2305')).toBe(-100);
  expect(await accountBalance(page, '4012')).toBe(100);

  // Second visit: counter/takeaway queue number, redeem 5 points as a discount.
  await fillOrder(page, ids, { service: 'takeaway', items: [{ name: ids.cake, qty: 1 }] });
  const c2 = orderCard(page, 'R-000002');
  await expect(c2.locator('.rp-badge')).toHaveText('شماره صف 1');
  await c2.getByRole('button', { name: 'ارسال به آشپزخانه' }).click();
  await expect(page.locator('#rpPickup section.preparing')).toContainText('R-000002');
  await readyFromKitchenList(page, 'R-000002');
  await orderCard(page, 'R-000002').getByRole('textbox', { name: 'تلفن مشتری باشگاه R-000002' }).fill('+989121234567');
  await orderCard(page, 'R-000002').getByRole('button', { name: 'پیوند مشتری R-000002' }).click();
  await expect(orderCard(page, 'R-000002').locator('.rp-member')).toContainText('مهمان باشگاه آزمون');
  await orderCard(page, 'R-000002').getByRole('spinbutton', { name: 'امتیاز قابل استفاده R-000002' }).fill('5');
  await orderCard(page, 'R-000002').getByRole('button', { name: 'استفاده از امتیاز R-000002' }).click();
  await expect(orderCard(page, 'R-000002')).toContainText('امتیاز استفاده‌شده');
  await payCard(page, 'R-000002');
  s = await snap(page);
  const o2 = s.orders.find(x => x.number === 'R-000002');
  expect(o2.settlement).toMatchObject({ total: 3950, loyaltyDiscount: 50, pointsRedeemed: 5, pointsEarned: 3 });
  await expect(page.locator('#rpPickup section.ready')).toContainText('R-000002');
  await page.getByRole('button', { name: 'تحویل سفارش شماره 1' }).click();
  await expect(page.locator('#rpPickup section.ready')).not.toContainText('R-000002');

  // Profile via the club panel: 10 − 5 + 3 = 8 points.
  await page.locator('#rpCustomerPhone').fill('09121234567');
  await page.locator('#rpCustomerLookup button[type="submit"]').click();
  await expect(page.locator('#rpCustomerProfile .rp-points')).toHaveText(await faNum(page, 8));
  expect(await accountBalance(page, '2305')).toBe(-80);

  // Full refund of the first visit reverses its points (capped at the 8 still held) and clears the liability.
  await page.getByRole('button', { name: 'برگشت سفارش R-000001' }).click();
  const refund = page.locator('.rest-refund').filter({ hasText: 'R-000001' });
  await refund.getByRole('textbox', { name: 'دلیل برگشت' }).fill('مشتری ناراضی بود');
  await refund.getByRole('button', { name: 'برگشت کامل باقیمانده' }).click();
  await expect(toasts(page)).toContainText('برگشت');
  s = await snap(page);
  const refunded = s.orders.find(x => x.number === 'R-000001').refunds[0];
  expect(refunded).toMatchObject({ total: 10800, pointsReversed: 8, pointsShortfall: 2 });
  await page.locator('#rpCustomerLookup button[type="submit"]').click();
  await expect(page.locator('#rpCustomerProfile .rp-points')).toHaveText(await faNum(page, 0));
  expect(await accountBalance(page, '2305')).toBe(0);
  await expect(page.locator('#rpLoyaltySummary')).toContainText('امتیاز برگشتی');
  expect(await ledgerIsBalanced(page)).toBe(true);
  expect(pageErrors, 'browser runtime errors').toEqual([]);
});

test('manager PIN gates a void: denied for a signed-in waiter, wrong PIN rejected, allowed for the manager and audited with who did it', async ({ page }) => {
  const pageErrors = await startFinancialApp(page);
  const ids = await seed(page, ' ب');
  await openRestaurantWorkspace(page);
  await expect(page.locator('#rpOperator')).toContainText('حالت تک‌کاربره');

  await page.locator('#rpStaffName').fill('مدیر آزمون');
  await page.locator('#rpStaffRole').selectOption('manager');
  await page.locator('#rpStaffPin').fill('2468');
  await page.locator('#rpStaffForm button[type="submit"]').click();
  await expect(page.locator('#rpStaffList')).toContainText('مدیر آزمون · مدیر · PIN دارد');
  await expect(page.locator('#rpOperator')).toContainText('کنترل دسترسی فعال است');
  // Only a signed-in manager may add more staff.
  await page.locator('#rpStaffName').fill('پیشخدمت آزمون');
  await page.locator('#rpStaffRole').selectOption('waiter');
  await page.locator('#rpStaffForm button[type="submit"]').click();
  await expect(toasts(page)).toContainText('مدیریت کارکنان');
  await page.locator('#rpSignInStaff').selectOption({ label: 'مدیر آزمون · مدیر 🔒' });
  await page.locator('#rpSignInPin').fill('2468');
  await page.locator('#rpSignInForm button[type="submit"]').click();
  await expect(page.locator('#rpOperatorBadge')).toHaveText('مدیر آزمون · مدیر');
  await page.locator('#rpStaffName').fill('پیشخدمت آزمون');
  await page.locator('#rpStaffRole').selectOption('waiter');
  await page.locator('#rpStaffForm button[type="submit"]').click();
  await expect(page.locator('#rpStaffList')).toContainText('پیشخدمت آزمون · پیشخدمت · بدون PIN');
  await expect(page.locator('#restWaiter option', { hasText: 'پیشخدمت آزمون' })).toHaveCount(1);
  await page.locator('#rpSignOut').click();

  // The waiter owns order entry and kitchen dispatch; sign in before creating/sending the order.
  await page.locator('#rpSignInStaff').selectOption({ label: 'پیشخدمت آزمون · پیشخدمت' });
  await page.locator('#rpSignInForm button[type="submit"]').click();
  await expect(page.locator('#rpOperatorBadge')).toHaveText('پیشخدمت آزمون · پیشخدمت');
  await fillOrder(page, ids, { service: 'takeaway', items: [{ name: ids.cake, qty: 2 }, { name: ids.latte, qty: 1 }] });
  await orderCard(page, 'R-000001').getByRole('button', { name: 'ارسال به آشپزخانه' }).click();
  const voidLine = async () => {
    const c = orderCard(page, 'R-000001');
    await c.getByRole('textbox', { name: 'دلیل ابطال یا مهمانی' }).fill('اشتباه در ثبت');
    await c.locator('tbody tr').first().getByRole('button', { name: /^ابطال/ }).click();
  };
  await voidLine();
  await expect(toasts(page)).toContainText('فقط برای مدیر مجاز است (کاربر فعلی: پیشخدمت آزمون)');
  let s = await snap(page);
  expect(s.orders.find(x => x.number === 'R-000001').lines[0].state || 'active').not.toBe('void');

  await page.locator('#rpSignInStaff').selectOption({ label: 'مدیر آزمون · مدیر 🔒' });
  await page.locator('#rpSignInPin').fill('1111');
  await page.locator('#rpSignInForm button[type="submit"]').click();
  await expect(toasts(page)).toContainText('PIN واردشده درست نیست');
  await page.locator('#rpSignInPin').fill('2468');
  await page.locator('#rpSignInForm button[type="submit"]').click();
  await expect(page.locator('#rpOperatorBadge')).toHaveText('مدیر آزمون · مدیر');
  await voidLine();
  await expect(toasts(page)).toContainText('قلم ابطال شد');
  s = await snap(page);
  const order = s.orders.find(x => x.number === 'R-000001');
  expect(order.lines[0].state).toBe('void');
  const denied = s.audit.filter(e => e.action === 'permission.denied' && e.details.action === 'void');
  expect(denied.some(e => e.actor && e.actor.name === 'پیشخدمت آزمون' && e.actor.role === 'waiter')).toBe(true);
  const voided = s.audit.find(e => e.action === 'order.line.void' && e.entityId === order.id);
  expect(voided.actor).toMatchObject({ name: 'مدیر آزمون', role: 'manager' });
  expect(s.audit.some(e => e.action === 'staff.signin.failed')).toBe(true);
  const stored = await page.evaluate(() => ({ staff: JSON.parse(localStorage.getItem('hesabyar_restaurant_staff_v1') || '[]'), emps: JSON.parse(localStorage.getItem('hesabyar_business_employees_v1') || '[]') }));
  expect(stored.staff.every(x => !('role' in x) && (!x.pinHash || /^[0-9a-f]{64}$/.test(x.pinHash)))).toBe(true);
  expect(JSON.stringify(s.staff)).not.toContain('2468');
  expect(stored.emps.find(e => e.name === 'مدیر آزمون').restaurantRole).toBe('manager');
  expect(pageErrors, 'browser runtime errors').toEqual([]);
});

test('Z-report: shown from the reports page, printed at 80 mm and exported as CSV', async ({ page }) => {
  const pageErrors = await startFinancialApp(page);
  const ids = await seed(page, ' ج');
  await page.evaluate(async i => {
    const b = window.HesabyarBusiness;
    const o = b.openRestaurantOrder({ serviceType: 'takeaway', warehouseId: i.warehouseId, lines: [{ goodsId: i.cakeId, quantity: 2 }] });
    b.sendRestaurantOrderToKitchen(o.id);
    for (const t of b.restaurantSnapshot().tickets.filter(x => x.orderId === o.id)) { await b.updateKitchenTicket(t.id, 'preparing'); await b.updateKitchenTicket(t.id, 'ready'); }
    await b.settleRestaurantOrder(o.id, { payments: [{ cashCode: '1001', amount: 8000 }], tip: { amount: 500, cashCode: '1001' } });
    b.openRestaurantOrder({ serviceType: 'takeaway', warehouseId: i.warehouseId, lines: [{ goodsId: i.cakeId, quantity: 1 }] });
    await window.HesabyarVault.flush();
  }, ids);
  await openRestaurantWorkspace(page);
  await page.locator('#rpZForm button[type="submit"]').click();
  const z = page.locator('#rpZ');
  await expect(z).toContainText('جمع فروش');
  await expect(z).toContainText(await faNum(page, 8000));
  await expect(z).toContainText('سفارش باز');

  const [popup] = await Promise.all([page.waitForEvent('popup'), page.locator('#rpZPrint80').click()]);
  await expect(popup.locator('body')).toHaveAttribute('data-print-width', '80');
  await expect(popup.locator('body')).toContainText('گزارش Z');
  await popup.close();

  const [download] = await Promise.all([page.waitForEvent('download'), page.locator('#rpZCsv').click()]);
  expect(download.suggestedFilename()).toMatch(/^z-report-.*\.csv$/);
  const csv = fs.readFileSync(await download.path(), 'utf8');
  expect(csv.charCodeAt(0)).toBe(0xfeff);
  expect(csv).toContain('8000');
  expect(csv).toContain('انعام');
  const audit = (await snap(page)).audit.filter(e => e.action === 'report.z');
  expect(audit.length).toBeGreaterThanOrEqual(1);
  expect(pageErrors, 'browser runtime errors').toEqual([]);
});

test('par level → low-stock alert → purchase suggestion → shared draft → posted purchase restocks and clears the alert', async ({ page }) => {
  const pageErrors = await startFinancialApp(page);
  const ids = await page.evaluate(async () => {
    const b = window.HesabyarBusiness;
    const warehouse = b.createWarehouse({ name: 'انبار سطح نگهداری' });
    const supplier = b.createParty({ name: 'لبنیات آزمون', type: 'supplier' });
    const milk = b.createGood({ name: 'شیر سطح نگهداری', kind: 'goods', unit: 'لیتر', price: 0, cost: 300, initialQty: 2, warehouseId: warehouse.id });
    await window.HesabyarVault.flush();
    return { warehouseId: warehouse.id, supplierId: supplier.id, milkId: milk.id };
  });
  await openRestaurantWorkspace(page);
  await page.locator('#rpParGood').selectOption({ label: 'شیر سطح نگهداری (لیتر)' });
  await page.locator('#rpParWarehouse').selectOption(ids.warehouseId);
  await page.locator('#rpParLevel').fill('10');
  await page.locator('#rpParLead').fill('0');
  await page.locator('#rpParSupplier').selectOption(ids.supplierId);
  await page.locator('#rpParForm button[type="submit"]').click();
  await expect(page.locator('#rpParList')).toContainText('شیر سطح نگهداری');
  await expect(page.locator('#rpLowStock')).toContainText('کمبود: شیر سطح نگهداری');
  // The procurement panel reads the same reorder level.
  await expect(page.locator('#restPurchaseStockLevels')).toContainText('شیر سطح نگهداری');

  await page.locator('#rpSuggestRun').click();
  await expect(page.locator('#rpSuggest')).toContainText('شیر سطح نگهداری');
  await page.locator('#rpSuggestSupplier').selectOption(ids.supplierId);
  await page.locator('#rpSuggestWarehouse').selectOption(ids.warehouseId);
  await page.locator('#rpSuggestForm button[type="submit"]').click();
  await expect(page.locator('#rpDrafts')).toContainText('لبنیات آزمون');
  await page.locator('#rpDrafts').getByRole('button', { name: 'انتقال به فرم خرید' }).click();
  await expect(page.locator('#restPurchaseSupplier')).toHaveValue(ids.supplierId);
  await expect(page.locator('#restPurchaseLines .rest-purchase-line input').first()).toHaveValue('8');
  await revealAll(page);

  await page.locator('#rpDrafts').getByRole('button', { name: 'ثبت قطعی پیش‌نویس خرید' }).click();
  await expect(page.locator('#rpDrafts')).toContainText('پیش‌نویس خریدی وجود ندارد');
  const after = await page.evaluate(i => ({
    balance: window.HesabyarBusiness.stockBalance(i.milkId, i.warehouseId),
    purchase: JSON.parse(localStorage.getItem('hesabyar_business_invoices_v1') || '[]').find(x => x.type === 'purchase'),
    low: window.HesabyarBusiness.restaurantLowStock()
  }), ids);
  expect(after.balance).toBe(10);
  expect(after.purchase).toMatchObject({ status: 'posted', partyId: ids.supplierId, total: 2400 });
  expect(after.low.length).toBe(0);
  await expect(page.locator('#rpLowStock')).not.toContainText('کمبود');
  expect(await ledgerIsBalanced(page)).toBe(true);
  expect(pageErrors, 'browser runtime errors').toEqual([]);
});

test('digital menu: preview with categories, prices, 86 status and a local QR; HTML download has no external resources', async ({ page }) => {
  const pageErrors = await startFinancialApp(page);
  const ids = await seed(page, ' د');
  await page.evaluate(async i => { window.HesabyarBusiness.setRestaurantMenuAvailability(i.cakeId, false, 'تمام شد'); await window.HesabyarVault.flush(); }, ids);
  await openRestaurantWorkspace(page);
  await page.locator('#rpMenuTitle').fill('منوی کافه آزمون');
  await page.locator('#rpMenuUrl').fill('https://cafe.example/menu');
  await page.locator('#rpMenuForm button[type="submit"]').click();
  const frame = page.frameLocator('#rpMenuPreview');
  await expect(frame.locator('body')).toContainText('منوی کافه آزمون');
  await expect(frame.locator('body')).toContainText(ids.latte);
  await expect(frame.locator('body')).toContainText('نوشیدنی گرم');
  await expect(frame.locator('body')).toContainText('ناموجود');
  await expect(frame.locator('svg path')).toHaveCount(1);
  const [download] = await Promise.all([page.waitForEvent('download'), page.locator('#rpMenuDownload').click()]);
  const html = fs.readFileSync(await download.path(), 'utf8');
  expect(html).toContain('<svg');
  expect(html).not.toMatch(/\s(src|href)=["']?https?:/i);
  await page.locator('#rpMenuUrl').fill('javascript:alert(1)');
  await page.locator('#rpMenuForm button[type="submit"]').click();
  await expect(toasts(page)).toContainText('http');
  expect(pageErrors, 'browser runtime errors').toEqual([]);
});
