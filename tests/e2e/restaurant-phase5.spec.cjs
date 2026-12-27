const fs = require('node:fs');
const { test, expect } = require('@playwright/test');
const { startFinancialApp, openRestaurantWorkspace } = require('./financial-workflow-helpers.cjs');

/* فاز پنجم کافه/رستوران (بک‌آفیس) از راه رابط کاربری واقعی پنل کافه: منوی ست، برنامه زمانی منو، سفارش QR مهمان
 * (صفحه مهمان → کد → چسباندن → تأیید)، انبارگردانی، کارت هدیه، بیعانه رزرو، صندوق انعام، داشبورد، چک‌لیست پایان روز
 * و خروجی CSV مودیان. داده پایه (کالا، انبار، میز، کارکنان) مثل سایر سناریوهای رستوران با API ساخته می‌شود؛
 * هر قابلیت فاز پنج با فرم‌ها و دکمه‌های خود صفحه اجرا و با دفتر کل و وضعیت ذخیره‌شده کنترل می‌شود. */

const ledgerIsBalanced = page => page.evaluate(() => JSON.parse(localStorage.getItem('hesabyar_journal_entries_v1') || '[]').every(v => {
  const d = v.lines.reduce((n, x) => n + Number(x.debit || 0), 0), c = v.lines.reduce((n, x) => n + Number(x.credit || 0), 0);
  return d === c && d > 0 && v.lines.every(x => Number.isSafeInteger(Number(x.debit || 0)) && Number.isSafeInteger(Number(x.credit || 0)));
}));
const accountBalance = (page, code) => page.evaluate(c => JSON.parse(localStorage.getItem('hesabyar_journal_entries_v1') || '[]').reduce((n, v) => n + v.lines.filter(x => String(x.accountCode) === c).reduce((m, x) => m + Number(x.debit || 0) - Number(x.credit || 0), 0), 0), code);
const snap = page => page.evaluate(() => window.HesabyarBusiness.restaurantSnapshot());
const toasts = page => page.locator('#appToastRegion');
const orderCard = (page, number) => page.locator('#restOrders .rest-order-card').filter({ has: page.locator('strong', { hasText: number }) }).first();
const lastOrderNumber = async page => { const s = await snap(page); return s.orders[s.orders.length - 1].number; };

async function seed(page, suffix, opts = {}) {
  return page.evaluate(async ({ s, o }) => {
    const b = window.HesabyarBusiness;
    const warehouse = b.createWarehouse({ name: 'انبار فاز پنج' + s });
    const milk = b.createGood({ name: 'شیر فاز پنج' + s, kind: 'goods', unit: 'لیتر', price: 0, cost: 300, initialQty: 20, warehouseId: warehouse.id });
    const bean = b.createGood({ name: 'قهوه فاز پنج' + s, kind: 'goods', unit: 'کیلوگرم', price: 0, cost: 50000, initialQty: 3, warehouseId: warehouse.id });
    const cake = b.createGood({ name: 'کیک فاز پنج' + s, kind: 'goods', price: 4000, cost: 1500, initialQty: 30, warehouseId: warehouse.id });
    const latte = await b.createRestaurantMenuItem({ name: 'لاته فاز پنج' + s, price: 5000, taxRate: 0, category: 'نوشیدنی گرم', ingredients: [{ goodsId: milk.id, quantity: 0.2 }, { goodsId: bean.id, quantity: 0.018 }] });
    b.linkRestaurantMenuItem({ goodsId: cake.id, category: 'شیرینی', taxRate: 0 });
    const table = b.createDiningTable({ name: 'میز فاز پنج' + s, area: 'سالن', seats: 6 });
    const staff = [];
    for (const [name, role] of o.staff || []) { const e = b.createEmployee({ name: name + s, baseSalary: 0 }); await b.saveRestaurantStaff({ employeeId: e.id, role }); staff.push({ id: e.id, name: name + s, role }); }
    await window.HesabyarVault.flush();
    return { warehouseId: warehouse.id, warehouse: 'انبار فاز پنج' + s, milkId: milk.id, beanId: bean.id, cakeId: cake.id, latteId: latte.good.id, latte: 'لاته فاز پنج' + s, cake: 'کیک فاز پنج' + s, milk: 'شیر فاز پنج' + s, bean: 'قهوه فاز پنج' + s, tableId: table.id, table: 'میز فاز پنج' + s, staff };
  }, { s: suffix, o: opts });
}

async function fillOrder(page, ids, { service = 'takeaway', items, waiter }) {
  await page.locator('#restService').selectOption(service);
  await page.locator('#restWarehouse').selectOption({ label: ids.warehouse });
  if (waiter) await page.locator('#restWaiter').selectOption({ label: waiter });
  for (let i = 0; i < items.length; i++) {
    if (i > 0) await page.locator('#restAddLine').click();
    const line = page.locator('#restLines .rest-order-line').nth(i);
    await line.locator('.rest-line-good').selectOption({ label: items[i].name });
    await line.locator('.rest-line-qty').fill(String(items[i].qty));
  }
  await page.locator('#restOrderForm button[type="submit"]').click();
}

/** همه تیکت‌های باز را از فهرست تیکت آشپزخانه (KOT) با دکمه‌های همان صفحه آماده می‌کند. */
async function readyFromKitchenList(page, orderNumber) {
  const kitchen = page.locator('#restKitchen');
  await expect(kitchen.locator('.actions', { hasText: orderNumber }).filter({ hasText: 'queued' }).first()).toBeVisible();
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

/** سفارشِ ارسال‌نشده را به آشپزخانه می‌فرستد، آماده می‌کند و با مبلغ دلخواه (پیش‌فرض: کامل) تسویه می‌کند. */
async function sendReadyPay(page, number, { amount, tip } = {}) {
  const card = orderCard(page, number);
  // The order is stored before the screen re-renders: wait for the rendered card's send button, then use it.
  const send = card.getByRole('button', { name: 'ارسال به آشپزخانه' });
  await expect(send).toBeVisible();
  await send.click();
  await readyFromKitchenList(page, number);
  const pay = card.getByRole('button', { name: 'ثبت پرداخت و صدور فاکتور' });
  await expect(pay).toBeVisible();
  if (amount !== undefined) await card.getByRole('spinbutton', { name: 'مبلغ دریافتی به تومان' }).fill(String(amount));
  if (tip) await card.getByRole('spinbutton', { name: 'مبلغ انعام' }).fill(String(tip));
  await pay.click();
  await expect(page.locator('#restSettled')).toContainText(number);
}

const optionValueContaining = (page, selector, text) => page.locator(selector).evaluate((sel, t) => ([...sel.options].find(o => o.textContent.includes(t)) || {}).value || '', text);

test('combo set sold through the combo panel (IFRS 15 allocation), a menu time window refuses an out-of-hours item, and the sales dashboard shows it', async ({ page }) => {
  const pageErrors = await startFinancialApp(page);
  const ids = await seed(page, ' ست');
  await openRestaurantWorkspace(page);

  // Combo: latte (5,000) + cake (4,000) for 8,000.
  await page.locator('#rbComboName').fill('ست عصرانه آزمون');
  await page.locator('#rbComboPrice').fill('8000');
  const comps = page.locator('#rbComboComps .rb-comp');
  await comps.nth(0).locator('.rbc-good').selectOption(ids.latteId);
  await comps.nth(1).locator('.rbc-good').selectOption(ids.cakeId);
  await page.locator('#rbComboForm button[type="submit"]').click();
  await expect(page.locator('#rbComboList')).toContainText('ست عصرانه آزمون');
  await expect(page.locator('#rbComboList')).toContainText('صرفه مشتری ۱٬۰۰۰');

  const rev0 = await accountBalance(page, '4001');
  const before = (await snap(page)).orders.length;
  await page.locator('#rbComboOrderCombo').selectOption({ label: 'ست عصرانه آزمون · ۸٬۰۰۰' });
  await page.locator('#rbComboOrderQty').fill('2');
  await page.locator('#rbComboOrderTarget').selectOption('new');
  await page.locator('#rbComboOrderForm button[type="submit"]').click();
  await expect.poll(async () => (await snap(page)).orders.length).toBe(before + 1);
  const number = await lastOrderNumber(page);
  await expect(orderCard(page, number)).toBeVisible();
  await sendReadyPay(page, number);
  const order = (await snap(page)).orders.find(o => o.number === number);
  expect(order.settlement.total).toBe(16000);
  expect(order.lines.every(l => l.combo && l.combo.name === 'ست عصرانه آزمون')).toBe(true);
  expect(order.lines.map(l => l.quantity * l.unitPrice - l.discount).reduce((n, x) => n + x, 0)).toBe(16000);
  expect(rev0 - await accountBalance(page, '4001')).toBe(16000);

  // Time window: cake only on a day that is not today → refused with a clear message, nothing is opened.
  const otherDay = await page.evaluate(() => String((new Date().getDay() + 3) % 7));
  await page.locator('#rbSchGood').selectOption(ids.cakeId);
  await page.locator('#rbSchLabel').fill('صبحانه');
  await page.locator('#rbSchFrom').fill('07:00');
  await page.locator('#rbSchTo').fill('07:30');
  await page.locator('.rb-sch-day[value="' + otherDay + '"]').check();
  await page.locator('#rbSchForm button[type="submit"]').click();
  await expect(page.locator('#rbSchList')).toContainText(ids.cake);
  const count = (await snap(page)).orders.length;
  await fillOrder(page, ids, { items: [{ name: ids.cake, qty: 1 }] });
  await expect(toasts(page)).toContainText('الان سرو نمی‌شود');
  expect((await snap(page)).orders.length).toBe(count);
  await page.locator('#rbSchGood').selectOption(ids.cakeId);
  await page.locator('#rbSchClear').click();
  await expect(page.locator('#rbSchList')).not.toContainText(ids.cake);

  // Dashboard: today's settled order, total and top items; heatmap has a filled cell.
  await page.locator('#rbDashForm button[type="submit"]').click();
  const dash = page.locator('#rbDashOut');
  await expect(dash).toContainText('سفارش تسویه‌شده');
  await expect(dash).toContainText('۱۶٬۰۰۰');
  await expect(dash).toContainText(ids.latte);
  await expect(dash.locator('table.rb-heat td[title^="1 سفارش"]')).toHaveCount(1);
  expect(await ledgerIsBalanced(page)).toBe(true);
  expect(pageErrors, 'browser runtime errors').toEqual([]);
});

test('QR self-ordering: guest page from the panel → code → pasted at the till → pending until staff accept it into the table order; tampered code refused', async ({ page }) => {
  const pageErrors = await startFinancialApp(page);
  const ids = await seed(page, ' کیوآر');
  await openRestaurantWorkspace(page);

  await page.locator('#rbQrTable').selectOption({ label: ids.table + ' · سالن' });
  const dl = page.waitForEvent('download');
  await page.locator('#rbQrPage button[type="submit"]').click();
  const download = await dl;
  const html = fs.readFileSync(await download.path(), 'utf8');
  expect(html).toContain(ids.table);
  expect(html).not.toMatch(/<script[^>]+src=/i);

  const guest = await page.context().newPage();
  await guest.setContent(html);
  await guest.getByRole('button', { name: 'افزودن ' + ids.cake }).click();
  await guest.getByRole('button', { name: 'افزودن ' + ids.cake }).click();
  await guest.getByRole('button', { name: 'افزودن ' + ids.latte }).click();
  await guest.locator('#note').fill('بدون شکر');
  await guest.locator('#go').click();
  await expect(guest.locator('#out svg')).toBeVisible();
  const code = (await guest.locator('#code').textContent()).trim();
  expect(code).toMatch(/^HY1;T=/);
  await guest.close();

  // A tampered code is refused.
  await page.locator('#rbQrCode').fill(code.replace(/x2/, 'x9'));
  await page.locator('#rbQrForm button[type="submit"]').click();
  await expect(toasts(page)).toContainText('دست‌کاری');

  const before = (await snap(page)).orders.length;
  await page.locator('#rbQrCode').fill(code);
  await page.locator('#rbQrForm button[type="submit"]').click();
  const inbox = page.locator('#rbQrInbox');
  await expect(inbox).toContainText(ids.table);
  await expect(inbox).not.toContainText('میز میز');
  await expect(inbox).toContainText('در انتظار تأیید');
  await expect(inbox).toContainText(ids.cake + ' × 2');
  expect((await snap(page)).orders.length, 'nothing reaches the kitchen before staff accept').toBe(before);

  await inbox.getByRole('button', { name: 'تأیید و ارسال' }).click();
  await expect(inbox).toContainText('سفارش QR در انتظاری نیست');
  await expect.poll(async () => (await snap(page)).orders.length).toBe(before + 1);
  const order = (await snap(page)).orders.slice(-1)[0];
  expect(order.tableId).toBe(ids.tableId);
  expect(order.lines.find(l => l.goodsId === ids.cakeId).quantity).toBe(2);
  await expect(orderCard(page, order.number)).toContainText(ids.cake);

  // The same code cannot be submitted twice.
  await page.locator('#rbQrCode').fill(code);
  await page.locator('#rbQrForm button[type="submit"]').click();
  await expect(toasts(page)).toContainText('قبلاً');
  expect(pageErrors, 'browser runtime errors').toEqual([]);
});

test('stock-take posts the shortage to 5105 against inventory; end-of-day checklist refuses closing while incomplete; Moadian CSV export downloads the day\'s invoices', async ({ page }) => {
  const pageErrors = await startFinancialApp(page);
  const ids = await seed(page, ' شمارش');
  await openRestaurantWorkspace(page);

  await page.locator('#rbCountWarehouse').selectOption({ label: ids.warehouse });
  await page.locator('#rbCountStart button[type="submit"]').click();
  const open = page.locator('#rbCountOpen');
  await expect(open).toContainText('شمارش باز');
  // Every line of the warehouse must be counted (posting refuses a partial count); milk is one litre short.
  const counted = { [ids.milk]: '19', [ids.bean]: '3', [ids.cake]: '30', [ids.latte]: '0' };
  await expect(open.getByRole('spinbutton')).toHaveCount(Object.keys(counted).length);
  for (const [name, qty] of Object.entries(counted)) await open.getByRole('spinbutton', { name: 'شمارش ' + name }).fill(qty);
  const v0 = await accountBalance(page, '5105');
  await open.getByRole('button', { name: 'ثبت انبارگردانی و سند' }).click();
  await expect(page.locator('#rbCountList')).toContainText('کسری ۳۰۰');
  await expect(open).not.toContainText('شمارش باز');
  expect(await accountBalance(page, '5105') - v0).toBe(300);
  expect(await page.evaluate(([g, w]) => window.HesabyarBusiness.stockBalance(g, w), [ids.milkId, ids.warehouseId])).toBe(19);

  // A sale today for the CSV export.
  await fillOrder(page, ids, { items: [{ name: ids.cake, qty: 1 }] });
  const number = await lastOrderNumber(page);
  await sendReadyPay(page, number);

  await page.locator('#rbEodForm button[type="submit"]').click();
  const eod = page.locator('#rbEodOut');
  await expect(eod).toContainText('مورد انجام شده');
  await page.locator('#rbEodClose').click();
  await expect(toasts(page)).toContainText('کامل نیست');
  const manual = eod.locator('[data-eod]').first();
  const manualId = await manual.getAttribute('data-eod');
  await manual.check();
  await expect.poll(() => page.evaluate(id => window.HesabyarBusiness.restaurantEodStatus({}).items.find(i => i.id === id).ok, manualId)).toBe(true);

  const dl = page.waitForEvent('download');
  await page.locator('#rbTaxForm button[type="submit"]').click();
  const download = await dl;
  expect(download.suggestedFilename()).toMatch(/^moadian-export-\d+\.csv$/);
  const csv = fs.readFileSync(await download.path(), 'utf8');
  expect(csv).toContain('شماره صورتحساب');
  expect(csv).toContain('REST-' + number);
  expect(await ledgerIsBalanced(page)).toBe(true);
  expect(pageErrors, 'browser runtime errors').toEqual([]);
});

test('gift card: sold as a 2306 liability, redeemed on a part-paid restaurant invoice with proportional breakage to 4014, remaining balance refunded', async ({ page }) => {
  const pageErrors = await startFinancialApp(page);
  const ids = await seed(page, ' هدیه');
  await openRestaurantWorkspace(page);

  await page.locator('#rbGiftBreakage').fill('10');
  await page.locator('#rbGiftExpiry').fill('12');
  await page.locator('#rbGiftSettings button[type="submit"]').click();
  await expect(toasts(page)).toContainText('تنظیمات کارت هدیه ذخیره شد');

  const l0 = await accountBalance(page, '2306'), b0 = await accountBalance(page, '4014'), c0 = await accountBalance(page, '1001');
  await page.locator('#rbGiftAmount').fill('20000');
  await page.locator('#rbGiftCash').selectOption('1001');
  await page.locator('#rbGiftName').fill('نگار');
  await page.locator('#rbGiftIssue button[type="submit"]').click();
  const list = page.locator('#rbGiftList');
  await expect(list.locator('.rb-item')).toHaveCount(1);
  const code = (await list.locator('b[dir="ltr"]').first().textContent()).trim();
  expect(await accountBalance(page, '2306') - l0).toBe(-20000);
  expect(await accountBalance(page, '1001') - c0).toBe(20000);

  // 3 cakes = 12,000; the guest pays 3,000 in cash and the rest (9,000) with the card.
  await fillOrder(page, ids, { items: [{ name: ids.cake, qty: 3 }] });
  const number = await lastOrderNumber(page);
  await sendReadyPay(page, number, { amount: 3000 });
  await page.locator('#rbGiftCode').fill(code);
  await page.locator('#rbGiftInvoice').selectOption(await optionValueContaining(page, '#rbGiftInvoice', 'REST-' + number));
  await page.locator('#rbGiftRedeem button[type="submit"]').click();
  await expect(list).toContainText('۱۱٬۰۰۰');
  const order = (await snap(page)).orders.find(o => o.number === number);
  expect(order.settlement.due).toBe(0);
  expect(await accountBalance(page, '4014') - b0, '10% expected breakage recognised in proportion: 9,000 × 10/90').toBe(-1000);
  expect(await accountBalance(page, '2306') - l0).toBe(-20000 + 9000 + 1000);

  await list.getByRole('textbox', { name: 'دلیل استرداد کارت ' + code }).fill('درخواست مشتری');
  await list.getByRole('button', { name: 'استرداد مانده' }).click();
  await expect(list).toContainText('مسترد');
  expect(await accountBalance(page, '2306') - l0).toBe(0);
  expect(await accountBalance(page, '4014') - b0, 'refund reverses recognised breakage').toBe(0);
  expect(await ledgerIsBalanced(page)).toBe(true);
  expect(pageErrors, 'browser runtime errors').toEqual([]);
});

test('reservation deposit applied to the seated order and forfeited on a no-show; tip pool shares undistributed tips by hours without moving 2304', async ({ page }) => {
  const pageErrors = await startFinancialApp(page);
  const ids = await seed(page, ' بیعانه', { staff: [['پیشخدمت ف۵', 'waiter'], ['آشپز ف۵', 'cook']] });
  await openRestaurantWorkspace(page);
  const waiter = ids.staff[0], cook = ids.staff[1];

  const reserve = async (name, time) => {
    await page.locator('#restResTime').fill(time);
    await page.locator('#restResParty').fill('4');
    await page.locator('#restResName').fill(name);
    await page.locator('#restResPhone').fill('09121234567');
    await page.locator('#restResTable').selectOption({ label: ids.table + ' · سالن · 6 نفر' });
    await page.locator('#restResForm button[type="submit"]').click();
    await expect(page.locator('#restReservations')).toContainText(name);
  };
  const deposit = async (name, amount) => {
    await expect.poll(() => optionValueContaining(page, '#rbDepRes', name)).not.toBe('');
    await page.locator('#rbDepRes').selectOption(await optionValueContaining(page, '#rbDepRes', name));
    await page.locator('#rbDepAmount').fill(String(amount));
    await page.locator('#rbDepCash').selectOption('1001');
    await page.locator('#rbDepForm button[type="submit"]').click();
    await expect(page.locator('#rbDepList .rb-item', { hasText: name })).toContainText('مانده');
  };
  const d0 = await accountBalance(page, '2307'), f0 = await accountBalance(page, '4015');
  await reserve('خانواده بیعانه', '20:00');
  await deposit('خانواده بیعانه', 3000);
  expect(await accountBalance(page, '2307') - d0).toBe(-3000);

  await page.getByRole('button', { name: 'تأیید رزرو خانواده بیعانه' }).click();
  await page.locator('#restWarehouse').selectOption({ label: ids.warehouse });
  await page.getByRole('button', { name: 'نشاندن رزرو خانواده بیعانه' }).click();
  const card = page.locator('.rest-order-card', { hasText: 'خانواده بیعانه' });
  await expect(card).toBeVisible();
  await card.getByRole('combobox', { name: 'قلم دور جدید' }).selectOption({ label: ids.cake });
  await card.getByRole('spinbutton', { name: 'تعداد دور جدید' }).fill('2');
  await card.getByRole('button', { name: 'افزودن به سفارش (دور جدید)' }).click();
  const number = (await snap(page)).orders.find(o => o.customerName === 'خانواده بیعانه').number;
  const total = await page.evaluate(n => { const b = window.HesabyarBusiness, o = b.restaurantSnapshot().orders.find(x => x.number === n); return b.restaurantBill(o.id).total; }, number);
  await sendReadyPay(page, number, { amount: total - 3000 });
  const depRow = page.locator('#rbDepList .rb-item', { hasText: 'خانواده بیعانه' });
  await depRow.getByRole('button', { name: 'اعمال روی فاکتور' }).click();
  await expect(depRow).not.toContainText('اعمال روی فاکتور');
  expect((await snap(page)).orders.find(o => o.number === number).settlement.due).toBe(0);
  expect(await accountBalance(page, '2307') - d0).toBe(0);

  await reserve('مهمان غایب', '13:00');
  await deposit('مهمان غایب', 2000);
  await page.getByRole('button', { name: 'عدم حضور مهمان غایب' }).click();
  await expect(page.locator('#restReservations')).toContainText('مهمان غایب');
  const noShow = page.locator('#rbDepList .rb-item', { hasText: 'مهمان غایب' });
  await noShow.getByRole('button', { name: 'ضبط' }).click();
  await expect(toasts(page)).toContainText('دلیل');
  await noShow.getByRole('textbox', { name: 'دلیل بیعانه مهمان غایب' }).fill('عدم حضور');
  await noShow.getByRole('button', { name: 'ضبط' }).click();
  await expect(noShow.getByRole('button', { name: 'ضبط' })).toHaveCount(0);
  expect(await accountBalance(page, '4015') - f0).toBe(-2000);
  expect(await accountBalance(page, '2307') - d0).toBe(0);

  // Tip pool: a takeaway sale with a 6,000 tip for the waiter, then pooled 8h/8h with the cook.
  await fillOrder(page, ids, { items: [{ name: ids.cake, qty: 1 }], waiter: waiter.name });
  const tipped = await lastOrderNumber(page);
  await sendReadyPay(page, tipped, { tip: 6000 });
  const t0 = await accountBalance(page, '2304'), j0 = await page.evaluate(() => JSON.parse(localStorage.getItem('hesabyar_journal_entries_v1') || '[]').length);
  const people = page.locator('#rbPoolPeople');
  for (const p of [waiter, cook]) {
    const row = people.locator('.rb-item[data-emp="' + p.id + '"]');
    await row.locator('.rb-pool-on').check();
    await row.getByRole('spinbutton', { name: 'ساعت کار ' + p.name }).fill('8');
  }
  await page.locator('#rbPoolPreview').click();
  await expect(page.locator('#rbPoolOut')).toContainText('پیش‌نمایش');
  await page.locator('#rbPoolForm button[type="submit"]').click();
  await expect(page.locator('#rbPoolOut')).toContainText('ثبت شد');
  await expect(page.locator('#rbPoolOut')).toContainText(cook.name);
  expect(await accountBalance(page, '2304')).toBe(t0);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('hesabyar_journal_entries_v1') || '[]').length)).toBe(j0);
  const balances = await page.evaluate(() => window.HesabyarBusiness.restaurantTipBalances());
  expect(balances.find(b => b.waiterId === cook.id).balance).toBeGreaterThan(0);
  expect(balances.reduce((n, b) => n + b.balance, 0)).toBe(-t0);
  expect(await ledgerIsBalanced(page)).toBe(true);
  expect(pageErrors, 'browser runtime errors').toEqual([]);
});

test('back-office QR intake ignores a second submit while the first write is pending and restores the form', async ({ page }) => {
  const pageErrors = await startFinancialApp(page);
  const ids = await seed(page, ' قفل ثبت بک‌آفیس');
  await openRestaurantWorkspace(page);

  const code = await page.evaluate(({ tableId, cakeId }) => {
    const b = window.HesabyarBusiness;
    const html = b.restaurantSelfOrderHtml(tableId, { title: 'کافه' });
    const tableCode = html.match(/var T="([0-9a-z]{5})"/)[1];
    const item = b.restaurantSelfOrderCatalog().find(x => x.goodsId === cakeId);
    return window.HesabyarRestaurantBackoffice.encodeSelfOrder({ table: tableCode, items: [{ code: item.code, quantity: 1 }] });
  }, { tableId: ids.tableId, cakeId: ids.cakeId });

  await page.locator('#rbQrCode').fill(code);
  await page.evaluate(() => {
    const b = window.HesabyarBusiness;
    const original = b.submitRestaurantSelfOrder.bind(b);
    let calls = 0;
    b.submitRestaurantSelfOrder = (...args) => { calls++; return original(...args); };
    window.__rbSubmitCalls = () => calls;
    let release;
    window.__rbReleaseFlush = () => release?.();
    window.HesabyarVault.flush = () => new Promise(resolve => { release = resolve; });
  });
  const form = page.locator('#rbQrForm');
  await form.evaluate(el => {
    el.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    el.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  });
  await expect.poll(() => page.evaluate(() => window.__rbSubmitCalls())).toBe(1);
  await expect(form).toHaveAttribute('aria-busy', 'true');
  await expect(form.locator('button[type="submit"]')).toBeDisabled();
  await page.evaluate(() => window.__rbReleaseFlush());
  await expect(form).not.toHaveAttribute('aria-busy', 'true');
  await expect(form.locator('button[type="submit"]')).toBeEnabled();
  await expect(page.locator('#rbQrInbox')).toContainText('در انتظار تأیید');
  expect((await snap(page)).orders.length).toBe(0);
  expect(pageErrors, 'browser runtime errors').toEqual([]);
});

});