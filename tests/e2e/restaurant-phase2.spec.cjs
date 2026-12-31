const { test, expect } = require('@playwright/test');
const { startFinancialApp, openRestaurantWorkspace, openGeneralSection } = require('./financial-workflow-helpers.cjs');

const ledgerIsBalanced = page => page.evaluate(() => JSON.parse(localStorage.getItem('hesabyar_journal_entries_v1') || '[]').every(v => {
  const d = v.lines.reduce((n, x) => n + Number(x.debit || 0), 0), c = v.lines.reduce((n, x) => n + Number(x.credit || 0), 0);
  return d === c && d > 0 && v.lines.every(x => Number.isSafeInteger(Number(x.debit || 0)) && Number.isSafeInteger(Number(x.credit || 0)));
}));
const snap = page => page.evaluate(() => window.HesabyarBusiness.restaurantSnapshot());
const invoiceByNumber = (page, number) => page.evaluate(n => JSON.parse(localStorage.getItem('hesabyar_business_invoices_v1') || '[]').find(x => x.number === n) || null, number);

/** پایه کافه: انبار، مشتری، مواد اولیه، کیک و لاته با دستور تهیه و افزودنی؛ میز و پیشخدمت. */
async function seedCafe(page, opts = {}) {
  return page.evaluate(async (o) => {
    const b = window.HesabyarBusiness;
    const warehouse = b.createWarehouse({ name: 'انبار کافه فاز دو' });
    const customer = b.createParty({ name: 'مشتری کافه فاز دو', type: 'customer' });
    const milk = b.createGood({ name: 'شیر فاز دو', kind: 'goods', unit: 'لیتر', price: 0, cost: 300, initialQty: 20, warehouseId: warehouse.id });
    const bean = b.createGood({ name: 'قهوه فاز دو', kind: 'goods', unit: 'کیلوگرم', price: 0, cost: 50000, initialQty: 3, warehouseId: warehouse.id });
    const cake = b.createGood({ name: 'کیک فاز دو', kind: 'goods', price: 4000, cost: 1500, initialQty: 10, warehouseId: warehouse.id });
    const latte = await b.createRestaurantMenuItem({ name: 'لاته فاز دو', price: 5000, category: 'نوشیدنی گرم', ingredients: [{ goodsId: milk.id, quantity: 0.2 }, { goodsId: bean.id, quantity: 0.018 }], modifiers: [{ name: 'شات اضافه', price: 1500, ingredients: [{ goodsId: bean.id, quantity: 0.009 }] }] });
    b.linkRestaurantMenuItem({ goodsId: cake.id, category: 'شیرینی' });
    const table = b.createDiningTable({ name: o.table || 'میز فاز دو', area: 'سالن', seats: 4 });
    const waiter = o.waiter ? b.createEmployee({ name: o.waiter }) : null;
    await window.HesabyarVault.flush();
    return { warehouseId: warehouse.id, customerId: customer.id, milkId: milk.id, beanId: bean.id, cakeId: cake.id, latteId: latte.good.id, tableId: table.id, waiterId: waiter && waiter.id };
  }, opts);
}

async function fillOrder(page, { table, items, waiter }) {
  await page.locator('#restService').selectOption('dine_in');
  if (table) await page.locator('#restTable').selectOption({ label: table + ' · سالن' });
  await page.locator('#restParty').selectOption({ label: 'مشتری کافه فاز دو' });
  await page.locator('#restWarehouse').selectOption({ label: 'انبار کافه فاز دو' });
  if (waiter) await page.locator('#restWaiter').selectOption({ label: waiter });
  for (let i = 0; i < items.length; i++) {
    if (i > 0) await page.locator('#restAddLine').click();
    const line = page.locator('#restLines .rest-order-line').nth(i);
    await line.locator('select').selectOption({ label: items[i].name });
    await line.locator('.rest-line-qty').fill(String(items[i].qty));
    for (const m of items[i].mods || []) await line.getByRole('checkbox', { name: 'افزودنی ' + m }).check();
  }
  await page.locator('#restOrderForm button[type="submit"]').click();
}

async function kitchenAllReady(page) {
  await page.evaluate(async () => {
    const b = window.HesabyarBusiness;
    const tickets = b.restaurantSnapshot().tickets.filter(x => ['queued', 'preparing'].includes(x.status));
    for (const t of tickets) {
      if (t.status === 'queued') await b.updateKitchenTicket(t.id, 'preparing');
      await b.updateKitchenTicket(t.id, 'ready');
    }
  });
  await page.locator('#restRefresh').click();
}

test('modifiers, 86 and per-guest split bill: priced add-ons reach KOT and invoice; two guests settle separately', async ({ page }) => {
  const pageErrors = await startFinancialApp(page);
  await seedCafe(page, { table: 'میز تقسیم' });
  await openRestaurantWorkspace(page);
  await expect(page.locator('#restMenuList')).toContainText('شات اضافه');

  // 86 the cake: it disappears from order entry, then comes back.
  await page.getByRole('button', { name: 'ناموجود کردن کیک فاز دو' }).click();
  await expect(page.locator('#restMenuList')).toContainText('ناموجود (۸۶)');
  await expect(page.locator('#restLines .rest-order-line').first().locator('option', { hasText: 'کیک فاز دو' })).toHaveCount(0);
  await page.getByRole('button', { name: 'موجود کردن کیک فاز دو' }).click();
  await expect(page.locator('#restLines .rest-order-line').first().locator('option', { hasText: 'کیک فاز دو' })).toHaveCount(1);

  await fillOrder(page, { table: 'میز تقسیم', items: [{ name: 'لاته فاز دو', qty: 2, mods: ['شات اضافه'] }, { name: 'کیک فاز دو', qty: 1 }] });
  const card = page.locator('.rest-order-card', { hasText: 'R-000001' });
  await expect(card).toContainText('شات اضافه');
  await card.getByRole('button', { name: 'ارسال به آشپزخانه' }).click();
  await expect(page.locator('#restKitchen')).toContainText('شات اضافه');
  await kitchenAllReady(page);
  await expect(card.locator('.rest-bill-summary')).toContainText('۱۷٬۰۰۰');
  // A ready KOT is handed to the guest before cashier split/settlement.
  // The order domain intentionally enables bill splitting only in ready/served states.
  await page.evaluate(async () => {
    const b = window.HesabyarBusiness;
    const order = b.restaurantSnapshot().orders.find(x => x.number === 'R-000001');
    const tickets = b.restaurantSnapshot().tickets.filter(x => x.orderId === order.id);
    for (const ticket of tickets) if (ticket.status === 'ready') await b.updateKitchenTicket(ticket.id, 'served');
  });
  await page.locator('#restRefresh').click();
  await expect.poll(() => page.evaluate(() => window.HesabyarBusiness.restaurantSnapshot().orders.find(x => x.number === 'R-000001')?.status)).toBe('served');

  await card.getByRole('spinbutton', { name: 'تعداد مهمانان' }).fill('2');
  await card.getByRole('combobox', { name: 'روش تقسیم' }).selectOption('items');
  await card.getByRole('spinbutton', { name: 'سهم مهمان 1 از لاته فاز دو' }).fill('1');
  await card.getByRole('spinbutton', { name: 'سهم مهمان 2 از لاته فاز دو' }).fill('1');
  await card.getByRole('spinbutton', { name: 'سهم مهمان 1 از کیک فاز دو' }).fill('0');
  await card.getByRole('spinbutton', { name: 'سهم مهمان 2 از کیک فاز دو' }).fill('1');
  await card.getByRole('button', { name: 'تقسیم صورت‌حساب' }).click();
  await expect(card.locator('.rest-guest')).toHaveCount(2);
  await expect(card.getByRole('button', { name: 'ثبت پرداخت و صدور فاکتور' })).toHaveCount(0);

  await card.getByRole('button', { name: 'تسویه مهمان 1' }).click();
  await expect.poll(() => invoiceByNumber(page, 'REST-R-000001-G1')).toMatchObject({ total: 6500, paid: 6500, due: 0 });
  // The invoice reaches storage before the screen re-renders; wait for the card to show guest 1 as settled
  // so the next interaction targets the rendered guest-2 row, not one about to be replaced.
  await expect(card.locator('.rest-guest[data-guest="1"]')).toContainText('تسویه شد (REST-R-000001-G1)');
  await expect(card.getByRole('button', { name: 'تسویه مهمان 1' })).toHaveCount(0);
  await card.getByRole('combobox', { name: 'حساب مهمان 2' }).selectOption('1002');
  // A re-render (another save, a refresh) must not silently reset the cashier's account choice to the default.
  await page.locator('#restRefresh').click();
  await expect(card.getByRole('combobox', { name: 'حساب مهمان 2' })).toHaveValue('1002');
  await card.getByRole('button', { name: 'تسویه مهمان 2' }).click();
  await expect.poll(() => invoiceByNumber(page, 'REST-R-000001-G2')).toMatchObject({ total: 10500, paid: 10500, cashCode: '1002' });
  await expect(page.locator('#restSettled')).toContainText('تقسیم 2');
  const guestPrint = page.waitForEvent('popup');
  await page.locator('#restSettled').getByRole('button', { name: 'چاپ فاکتور مهمان 1' }).click();
  const guestInvoice = await guestPrint;
  await expect(guestInvoice.locator('body')).toContainText('فاکتور فروش · مهمان 1');
  await expect(guestInvoice.locator('body')).toContainText('REST-R-000001-G1');
  await expect(guestInvoice.locator('body')).toContainText('لاته فاز دو');
  await guestInvoice.close();
  expect(await page.evaluate(() => window.HesabyarBusiness.restaurantSnapshot().audit.some(x => x.action === 'print.invoice'))).toBe(true);
  const g1 = await invoiceByNumber(page, 'REST-R-000001-G1');
  expect(g1.lines[0].modifiers).toEqual(['شات اضافه']);
  const order = (await snap(page)).orders.find(x => x.number === 'R-000001');
  expect(order.status).toBe('settled');
  expect(order.settlement.total).toBe(17000);
  await page.locator('#restReportForm').evaluate(form => form.requestSubmit());
  await expect(page.locator('#restReport')).toContainText('فروش به تفکیک دسته منو');
  await expect(page.locator('#restReport')).toContainText('نوشیدنی گرم');
  await expect(page.locator('#restReport')).toContainText('شیرینی');
  expect(await ledgerIsBalanced(page)).toBe(true);
  expect(pageErrors, 'browser runtime errors').toEqual([]);
});

test('refund and waste: partial refund restores ingredients via sale return; prepared void becomes waste; manual waste', async ({ page }) => {
  const pageErrors = await startFinancialApp(page);
  const ids = await seedCafe(page, { table: 'میز برگشت' });
  await openRestaurantWorkspace(page);
  await fillOrder(page, { table: 'میز برگشت', items: [{ name: 'لاته فاز دو', qty: 2 }, { name: 'کیک فاز دو', qty: 1 }, { name: 'کیک فاز دو', qty: 1 }] });
  const card = page.locator('.rest-order-card', { hasText: 'R-000001' });
  await card.getByRole('button', { name: 'ارسال به آشپزخانه' }).click();
  // the third line was already being prepared when the guest cancelled it
  await page.evaluate(() => { const b = window.HesabyarBusiness; const t = b.restaurantSnapshot().tickets.find(x => x.lineIndex === 2); b.updateKitchenTicket(t.id, 'preparing'); });
  await page.locator('#restRefresh').click();
  await card.getByRole('textbox', { name: 'دلیل ابطال یا مهمانی' }).fill('مشتری منصرف شد');
  await card.getByRole('button', { name: 'ابطال کیک فاز دو' }).nth(1).click();
  await card.getByRole('button', { name: 'ثبت ضایعات کیک فاز دو' }).click();
  await expect(card).toContainText('ضایعات ثبت شد');
  await kitchenAllReady(page);
  await card.getByRole('button', { name: 'ثبت پرداخت و صدور فاکتور' }).click();
  await expect(page.locator('#restSettled')).toContainText('REST-R-000001');

  const before = await page.evaluate(i => ({ milk: window.HesabyarBusiness.stockBalance(i.milkId, i.warehouseId), bean: window.HesabyarBusiness.stockBalance(i.beanId, i.warehouseId) }), ids);
  await page.getByRole('button', { name: 'برگشت سفارش R-000001' }).click();
  const form = page.locator('.rest-refund');
  await form.getByRole('spinbutton', { name: 'مقدار برگشت لاته فاز دو' }).fill('1');
  await form.getByRole('textbox', { name: 'دلیل برگشت' }).fill('سرد بود');
  await form.getByRole('button', { name: 'ثبت برگشت' }).click();
  await expect.poll(() => invoiceByNumber(page, 'RRET-R-000001-1')).toMatchObject({ type: 'sale_return', total: 5000, paid: 5000 });
  const after = await page.evaluate(i => ({ milk: window.HesabyarBusiness.stockBalance(i.milkId, i.warehouseId), bean: window.HesabyarBusiness.stockBalance(i.beanId, i.warehouseId) }), ids);
  expect(Math.round((after.milk - before.milk) * 1000) / 1000).toBe(0.2);
  expect(Math.round((after.bean - before.bean) * 1000) / 1000).toBe(0.018);
  expect(await invoiceByNumber(page, 'REST-R-000001')).toMatchObject({ status: 'posted', total: 14000 });
  await expect(page.locator('#restSettled')).toContainText('برگشت ۵٬۰۰۰');

  // manual waste of spoiled milk
  await page.locator('#restWasteGood').selectOption({ label: 'شیر فاز دو (لیتر)' });
  await page.locator('#restWasteWarehouse').selectOption({ label: 'انبار کافه فاز دو' });
  await page.locator('#restWasteQty').fill('1.5');
  await page.locator('#restWasteReason').selectOption('spoilage');
  await page.locator('#restWasteForm button[type="submit"]').click();
  await expect(page.locator('#restWasteList')).toContainText('۴۵۰');
  await expect(page.locator('#restWasteList')).toContainText('ابطال آماده‌شده');
  const s = await snap(page);
  expect(s.waste.map(w => [w.source, w.total]).sort()).toEqual([['manual', 450], ['void', 1500]]);
  const chart = await page.evaluate(() => JSON.parse(localStorage.getItem('hesabyar_chart_accounts_v1')).find(a => a.code === '5104'));
  expect(chart).toMatchObject({ type: 'expense' });

  await page.locator('#restReportRun').click();
  await expect(page.locator('#restReport')).toContainText('سرد بود');
  await expect(page.locator('#restReport')).toContainText('۱٬۹۵۰');
  expect(await ledgerIsBalanced(page)).toBe(true);
  expect(pageErrors, 'browser runtime errors').toEqual([]);
});

test('waiter and tips: tips go to tips payable, per-waiter report, payout, open cash shift sees restaurant cash', async ({ page }) => {
  const pageErrors = await startFinancialApp(page);
  await seedCafe(page, { table: 'میز انعام', waiter: 'علی پیشخدمت' });
  const shiftId = await page.evaluate(async () => { const s = window.HesabyarBusiness.openCashShift({ cashier: 'صندوقدار آزمون', openingFloat: 0, cashCode: '1001' }); await window.HesabyarVault.flush(); return s.id; });
  await openRestaurantWorkspace(page);
  await fillOrder(page, { table: 'میز انعام', waiter: 'علی پیشخدمت', items: [{ name: 'کیک فاز دو', qty: 2 }] });
  const card = page.locator('.rest-order-card', { hasText: 'R-000001' });
  await expect(card).toContainText('پیشخدمت: علی پیشخدمت');
  await card.getByRole('button', { name: 'ارسال به آشپزخانه' }).click();
  await kitchenAllReady(page);
  await card.getByRole('spinbutton', { name: 'مبلغ انعام' }).fill('1000');
  await card.getByRole('combobox', { name: 'حساب انعام' }).selectOption('1001');
  await card.getByRole('button', { name: 'ثبت پرداخت و صدور فاکتور' }).click();
  await expect(page.locator('#restSettled')).toContainText('انعام ۱٬۰۰۰');
  const tipVoucher = await page.evaluate(() => JSON.parse(localStorage.getItem('hesabyar_journal_entries_v1')).find(v => String(v.sourceKey).startsWith('business:restaurant-tip:')));
  expect(tipVoucher.lines.map(l => [l.accountCode, l.debit, l.credit])).toEqual([['1001', 1000, 0], ['2304', 0, 1000]]);
  await expect(page.locator('#restTipBalances')).toContainText('۱٬۰۰۰');

  await page.locator('#restReportRun').click();
  await expect(page.locator('#restReport')).toContainText('فروش و انعام به تفکیک پیشخدمت');
  await expect(page.locator('#restReport')).toContainText('علی پیشخدمت');
  const report = await page.evaluate(() => window.HesabyarBusiness.restaurantReport({}).byWaiter);
  expect(report[0]).toMatchObject({ name: 'علی پیشخدمت', orderCount: 1, sales: 8000, tips: 1000, tipsCash: 1000 });
  const shift = await page.evaluate(id => window.HesabyarBusiness.currentShiftReport(id), shiftId);
  expect(shift).toMatchObject({ salesCash: 8000, otherCash: 1000, expectedCash: 9000 });

  await page.locator('#restTipWaiter').selectOption({ label: 'علی پیشخدمت' });
  await page.locator('#restTipAmount').fill('1000');
  await page.locator('#restTipAccount').selectOption('1001');
  await page.locator('#restTipForm button[type="submit"]').click();
  await expect.poll(async () => (await snap(page)).tips.filter(t => t.kind === 'payout').length).toBe(1);
  const after = await page.evaluate(id => window.HesabyarBusiness.currentShiftReport(id), shiftId);
  expect(after.expectedCash).toBe(8000);
  expect(await ledgerIsBalanced(page)).toBe(true);
  expect(pageErrors, 'browser runtime errors').toEqual([]);
});

test('reservation → conflict refused → confirm → seat opens a dine-in order that is then served', async ({ page }) => {
  const pageErrors = await startFinancialApp(page);
  await seedCafe(page, { table: 'میز رزرو' });
  await openRestaurantWorkspace(page);
  const reserve = async (name, time) => {
    await page.locator('#restResTime').fill(time);
    await page.locator('#restResParty').fill('3');
    await page.locator('#restResName').fill(name);
    await page.locator('#restResPhone').fill('09121234567');
    await page.locator('#restResTable').selectOption({ label: 'میز رزرو · سالن · 4 نفر' });
    await page.locator('#restResForm button[type="submit"]').click();
  };
  await reserve('خانواده رضایی', '20:00');
  await expect(page.locator('#restReservations')).toContainText('خانواده رضایی');
  await reserve('رزرو تداخلی', '20:30');
  await expect.poll(async () => (await snap(page)).reservations.length).toBe(1);
  await expect(page.locator('#restReservations')).not.toContainText('رزرو تداخلی');
  await page.getByRole('button', { name: 'تأیید رزرو خانواده رضایی' }).click();
  await expect(page.locator('#restReservations')).toContainText('تأیید شده');
  await page.locator('#restWarehouse').selectOption({ label: 'انبار کافه فاز دو' });
  await page.getByRole('button', { name: 'نشاندن رزرو خانواده رضایی' }).click();
  await expect(page.locator('#restReservations')).toContainText('نشسته');
  const card = page.locator('.rest-order-card', { hasText: 'خانواده رضایی' });
  await expect(card).toBeVisible();
  await expect(page.locator('#restTables')).toContainText('اشغال');
  await card.getByRole('combobox', { name: 'قلم دور جدید' }).selectOption({ label: 'کیک فاز دو' });
  await card.getByRole('button', { name: 'افزودن به سفارش (دور جدید)' }).click();
  await card.getByRole('button', { name: 'ارسال به آشپزخانه' }).click();
  await kitchenAllReady(page);
  await card.getByRole('button', { name: 'ثبت پرداخت و صدور فاکتور' }).click();
  await expect(page.locator('#restSettled')).toContainText('۴٬۰۰۰');
  const s = await snap(page);
  const r = s.reservations[0], o = s.orders.find(x => x.id === r.orderId);
  expect(r.status).toBe('seated');
  expect(o).toMatchObject({ status: 'settled', reservationId: r.id, customerName: 'خانواده رضایی' });
  expect(pageErrors, 'browser runtime errors').toEqual([]);
});

test('kitchen display: full-screen KDS groups tickets, changes status and closes with Escape', async ({ page }) => {
  const pageErrors = await startFinancialApp(page);
  await seedCafe(page, { table: 'میز KDS' });
  await openRestaurantWorkspace(page);
  await fillOrder(page, { table: 'میز KDS', items: [{ name: 'لاته فاز دو', qty: 1, mods: ['شات اضافه'] }, { name: 'کیک فاز دو', qty: 2 }] });
  await page.locator('.rest-order-card', { hasText: 'R-000001' }).getByRole('button', { name: 'ارسال به آشپزخانه' }).click();
  await page.locator('#restOpenKds').click();
  const kds = page.getByRole('dialog', { name: 'نمایش آشپزخانه (KDS)' });
  await expect(kds).toBeVisible();
  const card = kds.locator('[data-kds-order]');
  await expect(card).toHaveCount(1);
  await expect(card).toContainText('R-000001 · میز KDS');
  await expect(card).toContainText('شات اضافه');
  await expect(card.locator('.rest-kds-elapsed')).toHaveText(/^\d+:\d{2}$/);
  await kds.getByRole('button', { name: 'شروع آماده‌سازی لاته فاز دو R-000001' }).click();
  await expect.poll(async () => (await snap(page)).tickets.find(t => t.itemName === 'لاته فاز دو').status).toBe('preparing');
  await kds.getByRole('button', { name: 'آماده شد لاته فاز دو R-000001' }).click();
  await expect.poll(async () => (await snap(page)).tickets.find(t => t.itemName === 'لاته فاز دو').status).toBe('ready');
  await expect(kds.locator('.rest-kds-ticket[data-status="ready"]')).toHaveCount(1);
  // another change made outside the KDS shows up on the next refresh tick
  await page.evaluate(() => { const b = window.HesabyarBusiness; const t = b.restaurantSnapshot().tickets.find(x => x.itemName === 'کیک فاز دو'); b.updateKitchenTicket(t.id, 'preparing'); });
  await expect(kds.locator('.rest-kds-ticket[data-status="preparing"]')).toHaveCount(1, { timeout: 5000 });
  await page.keyboard.press('Escape');
  await expect(kds).toHaveCount(0);
  await expect(page.locator('#restKitchen')).toContainText('وضعیت: آماده');
  expect(pageErrors, 'browser runtime errors').toEqual([]);
});

test('cross-tab: a change saved in another tab refreshes the open restaurant screen without overwriting newer data', async ({ page }) => {
  const pageErrors = await startFinancialApp(page);
  await seedCafe(page, { table: 'میز تب اول' });
  await openRestaurantWorkspace(page);
  const second = await page.context().newPage();
  await startFinancialApp(second, { industry: 'restaurant' });
  await second.evaluate(async () => { window.HesabyarBusiness.createDiningTable({ name: 'میز تب دوم', area: 'تراس', seats: 2 }); await window.HesabyarVault.flush(); });
  await expect(page.locator('#restTables')).toContainText('میز تب دوم', { timeout: 15000 });
  // with unsaved input on this screen the tab does not reload; it shows a banner instead
  await page.locator('#restResName').fill('در حال تایپ');
  await second.evaluate(async () => { await window.HesabyarVault.refreshLatest(); window.HesabyarBusiness.reloadRestaurantState(); window.HesabyarBusiness.createDiningTable({ name: 'میز تب سوم', area: 'تراس', seats: 2 }); await window.HesabyarVault.flush(); });
  await expect(page.locator('#restSyncBanner')).toBeVisible({ timeout: 15000 });
  await expect(page.locator('#restTables')).not.toContainText('میز تب سوم');
  await page.locator('#restSyncNow').click();
  await expect(page.locator('#restTables')).toContainText('میز تب سوم');
  await expect(page.locator('#restSyncBanner')).toBeHidden();
  // this tab is now current and can save without a conflict
  await page.locator('#restTableName').fill('میز پس از همگام‌سازی');
  await page.locator('#restTableForm button[type="submit"]').click();
  await expect(page.locator('#restTables')).toContainText('میز پس از همگام‌سازی');
  await expect.poll(() => page.evaluate(() => window.HesabyarVault.dirty)).toBe(false);
  const third = await page.context().newPage();
  await startFinancialApp(third, { industry: 'restaurant' });
  const names = await third.evaluate(() => JSON.parse(localStorage.getItem('hesabyar_restaurant_tables_v1') || '[]').map(t => t.name));
  expect(names).toEqual(expect.arrayContaining(['میز تب اول', 'میز تب دوم', 'میز تب سوم', 'میز پس از همگام‌سازی']));
  expect(pageErrors, 'browser runtime errors').toEqual([]);
});

test('cross-tab: restaurant memory stays current in a tab whose restaurant screen is closed, without touching its stale vault base', async ({ page }) => {
  const pageErrors = await startFinancialApp(page);
  await seedCafe(page, { table: 'میز بسته اول' });
  await openGeneralSection(page, 'businessSection');
  await expect(page.locator('#restaurantSection')).not.toHaveClass(/menu-page-open/);
  const second = await page.context().newPage();
  await startFinancialApp(second);
  await second.evaluate(async () => { window.HesabyarBusiness.createDiningTable({ name: 'میز بسته دوم', area: 'تراس', seats: 2 }); await window.HesabyarVault.flush(); });
  // without opening the restaurant screen, this tab's restaurant memory already sees the other tab's table
  await expect.poll(() => page.evaluate(() => window.HesabyarBusiness.restaurantSnapshot().tables.map(t => t.name).join('|')), { timeout: 15000 }).toContain('میز بسته دوم');
  // the read is read-only: local data is unchanged and a restaurant write on the stale base is refused instead of overwriting
  expect(await page.evaluate(() => localStorage.getItem('hesabyar_restaurant_tables_v1').includes('میز بسته دوم'))).toBe(false);
  const refused = await page.evaluate(() => { try { window.HesabyarBusiness.createDiningTable({ name: 'میز کهنه', area: 'سالن', seats: 2 }); return ''; } catch (e) { return e.message; } });
  expect(refused).toContain('تب یا دستگاه دیگری');
  // switching this stale tab to the restaurant panel (real selector UI) performs the full compare-and-set refresh first; then this tab saves without a conflict
  await openRestaurantWorkspace(page);
  await expect(page.locator('#restTables')).toContainText('میز بسته دوم');
  await page.locator('#restTableName').fill('میز بسته سوم');
  await page.locator('#restTableForm button[type="submit"]').click();
  await expect(page.locator('#restTables')).toContainText('میز بسته سوم');
  await expect.poll(() => page.evaluate(() => window.HesabyarVault.dirty)).toBe(false);
  const third = await page.context().newPage();
  await startFinancialApp(third, { industry: 'restaurant' });
  const names = await third.evaluate(() => JSON.parse(localStorage.getItem('hesabyar_restaurant_tables_v1') || '[]').map(t => t.name));
  expect(names).toEqual(expect.arrayContaining(['میز بسته اول', 'میز بسته دوم', 'میز بسته سوم']));
  expect(names).not.toContain('میز کهنه');
  expect(pageErrors, 'browser runtime errors').toEqual([]);
});
