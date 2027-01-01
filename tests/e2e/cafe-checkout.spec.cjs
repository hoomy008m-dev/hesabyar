const { test, expect } = require('@playwright/test');
const { startFinancialApp, openRestaurantWorkspace, selectIndustryProfile, openSection } = require('./financial-workflow-helpers.cjs');

/* بازطراحی کافه فاز ۳ از راه رابط واقعی: صفحه تسویه یک‌جا برای هر سفارش — خلاصه صورت‌حساب، تخفیف آماده
 * (با PIN مدیر وقتی دسترسی‌ها فعال است)، نقد با باقی پول و انعام سریع، ترکیبی بر اساس مبلغ (نقد + کارتخوان + کارت‌به‌کارت)،
 * کیف پول مشتری (۲۳۰۸)، تقسیم مساوی و دریافت سهم هر مهمان، چاپ رسید با printDoc و دفتر کل متوازن. */

async function seed(page, opts = {}) {
  return page.evaluate(async ({ qty, withCustomer }) => {
    const b = window.HesabyarBusiness;
    const warehouse = b.createWarehouse({ name: 'انبار تسویه' });
    const g = b.createGood({ name: 'لاته تسویه', kind: 'goods', price: 120000, cost: 40000, initialQty: 80, warehouseId: warehouse.id });
    b.linkRestaurantMenuItem({ goodsId: g.id, category: 'نوشیدنی', taxRate: 0 });
    const bank = b.createBankAccount({ name: 'کارتخوان ملت', accountCode: '1188' });
    const customer = withCustomer ? b.createParty({ name: 'مشتری کیف پول', type: 'customer', phone: '09120000001' }) : null;
    const order = b.openRestaurantOrder({ serviceType: 'takeaway', warehouseId: warehouse.id, partyId: customer ? customer.id : undefined, lines: [{ goodsId: g.id, quantity: qty }] });
    b.sendRestaurantOrderToKitchen(order.id);
    for (const t of b.restaurantSnapshot().tickets.filter(x => x.orderId === order.id)) { await b.updateKitchenTicket(t.id, 'preparing'); await b.updateKitchenTicket(t.id, 'ready'); }
    await window.HesabyarVault.flush();
    return { orderId: order.id, number: order.number, bank: bank.accountCode, partyId: customer ? customer.id : null };
  }, { qty: opts.qty || 2, withCustomer: !!opts.withCustomer });
}
const ledger = page => page.evaluate(() => {
  const rows = journalEntries; let debit = 0, credit = 0, unbalanced = 0; const by = {};
  for (const v of rows) { let d = 0, c = 0; for (const l of v.lines) { d += Number(l.debit || 0); c += Number(l.credit || 0); by[l.accountCode] = (by[l.accountCode] || 0) + Number(l.debit || 0) - Number(l.credit || 0); } if (d !== c) unbalanced++; debit += d; credit += c; }
  return { debit, credit, unbalanced, by };
});
async function openCheckout(page, number, opts = {}) {
  if (opts.mobile) {
    // Phone: reach the order card through the café bottom bar («سفارش»), the way a cashier does.
    await selectIndustryProfile(page, 'restaurant');
    await openSection(page, 'restaurantSection');
    await expect(page.locator('#cafeToday')).toBeVisible({ timeout: 15000 });
    await page.locator('#cafeBottomNav button[data-cafe-dest="order"]').click();
  } else await openRestaurantWorkspace(page);
  const card = page.locator('.rest-order-card', { hasText: number });
  await expect(card).toBeVisible();
  // The legacy payment form stays on the card next to the new opener.
  await expect(card.getByRole('button', { name: 'ثبت پرداخت و صدور فاکتور' })).toBeVisible();
  await card.getByRole('button', { name: 'صفحه تسویه سفارش ' + number }).click();
  const sheet = page.locator('#cafeCheckout');
  await expect(sheet).toBeVisible();
  return sheet;
}

test('café checkout sheet: bill summary, 10% discount preset, cash with change and quick tip, receipt prints through printDoc, ledger balanced', async ({ page }) => {
  const pageErrors = await startFinancialApp(page);
  const ids = await seed(page, { qty: 2 });
  const sheet = await openCheckout(page, ids.number);
  await expect(sheet.locator('#cafeCheckoutTitle')).toContainText('تسویه سفارش');
  await expect(sheet.locator('.co-amount')).toHaveText('۲۴۰٬۰۰۰');
  await expect(sheet.locator('.co-sum')).toContainText('مالیات و عوارض');
  await expect(sheet.locator('.co-lines')).toContainText('لاته تسویه × ۲');

  await sheet.getByRole('button', { name: 'تخفیف ۱۰ درصد' }).click();
  await expect(sheet.locator('.co-amount')).toHaveText('۲۱۶٬۰۰۰');
  await expect(sheet.locator('.co-sum')).toContainText('−۲۴٬۰۰۰ تومان');
  await expect(sheet.getByRole('button', { name: 'تخفیف ۱۰ درصد' })).toHaveAttribute('aria-pressed', 'true');

  await expect(sheet.getByRole('radio', { name: 'نقد' })).toHaveAttribute('aria-checked', 'true');
  await sheet.getByRole('button', { name: 'انعام ۱۰ درصد' }).click();
  await sheet.getByLabel('مبلغ دریافتی نقد').fill('۲۰۰٬۰۰۰');
  await expect(sheet.locator('.co-change')).toContainText('کم است');
  await sheet.getByLabel('مبلغ دریافتی نقد').fill('300000');
  await expect(sheet.locator('.co-change .co-change-amount')).toHaveText('۶۲٬۴۰۰ تومان');
  await sheet.locator('.co-pay').click();
  await expect(sheet.locator('.co-done')).toContainText('پرداخت ثبت شد');
  await expect(sheet.locator('.co-done')).toContainText('REST-' + ids.number);
  await expect(sheet.locator('.co-done .co-change-amount')).toHaveText('۶۲٬۴۰۰ تومان');

  const popup = page.waitForEvent('popup');
  await sheet.getByRole('button', { name: 'چاپ رسید' }).click();
  const bill = await popup;
  await expect(bill.locator('body')).toContainText('REST-' + ids.number);
  await bill.close();

  const s = await page.evaluate(id => window.HesabyarBusiness.restaurantSnapshot().orders.find(o => o.id === id), ids.orderId);
  expect(s.status).toBe('settled');
  expect(s.settlement.total).toBe(216000);
  expect(s.settlement.tip).toBe(21600);
  expect(s.settlement.payments).toEqual([{ cashCode: '1001', amount: 216000 }]);
  const l = await ledger(page);
  expect(l.unbalanced).toBe(0);
  expect(l.debit).toBe(l.credit);
  expect(l.by['2304']).toBe(-21600);

  await sheet.getByRole('button', { name: 'بستن و سفارش بعدی' }).click();
  await expect(page.locator('#cafeCheckout')).toHaveCount(0);
  expect(pageErrors, 'browser runtime errors').toEqual([]);
});

test('café checkout: mixed split by amount (cash + card POS + card-to-card with reference) posts each share to its account', async ({ page }) => {
  const pageErrors = await startFinancialApp(page);
  const ids = await seed(page, { qty: 3 });
  const sheet = await openCheckout(page, ids.number);
  await sheet.getByRole('radio', { name: 'ترکیبی' }).click();
  await sheet.getByLabel('مبلغ ردیف ۱').fill('100000');
  await sheet.getByLabel('مبلغ ردیف ۲').fill('200000');
  await expect(sheet.getByText('مانده تقسیم‌نشده: ۶۰٬۰۰۰ تومان', { exact: false })).toBeVisible();
  await sheet.getByRole('button', { name: 'افزودن ردیف پرداخت' }).click();
  await sheet.getByLabel('روش ردیف ۳').selectOption('card2card');
  await sheet.getByRole('button', { name: 'باقی مبلغ در ردیف ۳' }).click();
  await expect(sheet.getByLabel('مبلغ ردیف ۳')).toHaveValue('۶۰۰۰۰');
  await sheet.getByLabel('پیگیری ردیف ۳').fill('778899');
  await expect(sheet.getByText('همه مبلغ تقسیم شد.')).toBeVisible();
  await sheet.locator('.co-pay').click();
  await expect(sheet.locator('.co-done')).toContainText('پرداخت ثبت شد');
  const s = await page.evaluate(id => window.HesabyarBusiness.restaurantSnapshot().orders.find(o => o.id === id).settlement, ids.orderId);
  expect(s.due).toBe(0);
  expect(s.payments).toEqual([{ cashCode: '1001', amount: 100000 }, { cashCode: '1188', amount: 200000 }, { cashCode: '1188', amount: 60000, method: 'card2card', ref: '778899' }]);
  const l = await ledger(page);
  expect(l.unbalanced).toBe(0);
  expect(l.by['1188']).toBe(260000);
  expect(pageErrors, 'browser runtime errors').toEqual([]);
});

test('café checkout: customer tier badge, wallet top-up on liability 2308 and paying the bill from the wallet', async ({ page }) => {
  const pageErrors = await startFinancialApp(page);
  const ids = await seed(page, { qty: 2, withCustomer: true });
  // An earlier settled visit gives the customer a tier (read-only, from settled sales).
  await page.evaluate(async ({ partyId }) => {
    const b = window.HesabyarBusiness; const wh = b.createWarehouse({ name: 'انبار سابقه' });
    const g = b.createGood({ name: 'کیک سابقه', kind: 'goods', price: 50000, cost: 10000, initialQty: 10, warehouseId: wh.id }); b.linkRestaurantMenuItem({ goodsId: g.id, category: 'دسر', taxRate: 0 });
    const o = b.openRestaurantOrder({ serviceType: 'takeaway', warehouseId: wh.id, partyId, lines: [{ goodsId: g.id, quantity: 1 }] }); b.sendRestaurantOrderToKitchen(o.id);
    for (const t of b.restaurantSnapshot().tickets.filter(x => x.orderId === o.id)) { await b.updateKitchenTicket(t.id, 'preparing'); await b.updateKitchenTicket(t.id, 'ready'); }
    await b.settleRestaurantOrder(o.id, { payments: [{ cashCode: '1001', amount: 50000 }] });
    await window.HesabyarVault.flush();
  }, ids);
  const sheet = await openCheckout(page, ids.number);
  await expect(sheet.locator('.co-cust')).toContainText('مشتری کیف پول');
  await expect(sheet.locator('.co-badge')).toHaveText('سطح برنزی');
  await expect(sheet.locator('.co-cust')).toContainText('کیف پول: ۰ تومان');
  await expect(sheet.getByRole('radio', { name: 'کیف پول' })).toHaveCount(0);

  await sheet.locator('.co-wallet summary').click();
  await sheet.getByLabel('مبلغ کیف پول').fill('۵۰۰٬۰۰۰');
  await sheet.getByRole('button', { name: 'شارژ کیف پول' }).click();
  await expect(sheet.locator('.co-cust')).toContainText('کیف پول: ۵۰۰٬۰۰۰ تومان');
  await sheet.getByRole('radio', { name: 'کیف پول' }).click();
  await sheet.locator('.co-pay').click();
  await expect(sheet.locator('.co-done')).toContainText('پرداخت ثبت شد');
  const r = await page.evaluate(({ orderId, partyId }) => { const b = window.HesabyarBusiness; return { s: b.restaurantSnapshot().orders.find(o => o.id === orderId).settlement, balance: b.restaurantWalletBalance(partyId), chart: chartAccounts.find(a => a.code === '2308') }; }, ids);
  expect(r.s.due).toBe(0);
  // The wallet credit carries its idempotency source key (owner's atomic wallet posting) so a replay never adds it twice.
  expect(r.s.payments).toEqual([{ cashCode: '2308', amount: 240000, sourceKey: expect.stringMatching(/^business:restaurant-wallet-redeem:/) }]);
  expect(r.balance).toBe(260000);
  expect(r.chart && r.chart.type).toBe('liability');
  const l = await ledger(page);
  expect(l.unbalanced).toBe(0);
  expect(l.by['2308']).toBe(-260000);
  expect(pageErrors, 'browser runtime errors').toEqual([]);
});

test('café checkout: with a manager PIN set, a discount preset asks for the manager PIN; a wrong PIN is refused and the right one applies without switching user', async ({ page }) => {
  const pageErrors = await startFinancialApp(page);
  const ids = await seed(page, { qty: 1 });
  await page.evaluate(async () => {
    const b = window.HesabyarBusiness;
    const m = await b.saveRestaurantStaff({ name: 'مدیر تخفیف', role: 'manager', pin: '5172' });
    await b.restaurantSignIn(m.id, '5172');
    const c = await b.saveRestaurantStaff({ name: 'صندوقدار تخفیف', role: 'cashier' });
    await b.restaurantSignIn(c.id, '');
    await window.HesabyarVault.flush();
  });
  const sheet = await openCheckout(page, ids.number);
  await expect(sheet.getByText('تخفیف فقط با تأیید مدیر (PIN) اعمال می‌شود.')).toBeVisible();
  await sheet.getByRole('button', { name: 'تخفیف ۵ درصد' }).click();
  const pin = sheet.getByRole('group', { name: 'تأیید مدیر' });
  await expect(pin).toBeVisible();
  await expect(pin.getByLabel('PIN مدیر')).toBeFocused();
  await pin.getByLabel('PIN مدیر').fill('0000');
  await pin.getByRole('button', { name: 'تأیید مدیر و اعمال تخفیف' }).click();
  await expect(sheet.locator('.co-amount')).toHaveText('۱۲۰٬۰۰۰');
  await expect(pin).toBeVisible();
  await pin.getByLabel('PIN مدیر').fill('5172');
  await pin.getByLabel('PIN مدیر').press('Enter');
  await expect(sheet.locator('.co-amount')).toHaveText('۱۱۴٬۰۰۰');
  await expect(sheet.getByRole('group', { name: 'تأیید مدیر' })).toHaveCount(0);
  const st = await page.evaluate(() => { const b = window.HesabyarBusiness; return { op: b.restaurantOperator(), audit: b.restaurantSnapshot().audit.filter(e => ['discount.approval.failed', 'order.bill.adjusted'].includes(e.action)).map(e => [e.action, e.details.approvedByName || '']) }; });
  expect(st.op.name).toBe('صندوقدار تخفیف');
  expect(st.audit).toEqual([['discount.approval.failed', ''], ['order.bill.adjusted', 'مدیر تخفیف']]);
  expect(pageErrors, 'browser runtime errors').toEqual([]);
});

test('café checkout: equal split inside the sheet, each guest pays by cash or card POS, then the sheet closes after all shares are paid', async ({ page }) => {
  const pageErrors = await startFinancialApp(page);
  const ids = await seed(page, { qty: 2 });
  const sheet = await openCheckout(page, ids.number);
  await sheet.getByLabel('تعداد مهمانان تقسیم مساوی').fill('2');
  await sheet.getByRole('button', { name: 'تقسیم مساوی', exact: true }).click();
  const guests = sheet.locator('.co-guest');
  await expect(guests).toHaveCount(2);
  await guests.nth(1).getByRole('radio', { name: 'کارتخوان' }).click();
  await sheet.locator('.co-guest').nth(0).getByRole('button', { name: /^دریافت سهم مهمان ۱/ }).click();
  await expect(sheet.locator('.co-guest').nth(0)).toContainText('پرداخت شد');
  await sheet.locator('.co-guest').nth(1).getByRole('button', { name: /^دریافت سهم مهمان ۲/ }).click();
  await expect(sheet).toHaveCount(0);
  await expect(page.locator('#restSettled')).toContainText('تقسیم 2');
  const o = await page.evaluate(id => window.HesabyarBusiness.restaurantSnapshot().orders.find(x => x.id === id), ids.orderId);
  expect(o.status).toBe('settled');
  expect(o.split.guests.map(g => g.status)).toEqual(['settled', 'settled']);
  const l = await ledger(page);
  expect(l.unbalanced).toBe(0);
  expect(l.by['1188']).toBe(120000);
  expect(pageErrors, 'browser runtime errors').toEqual([]);
});

test('mobile layout: café checkout sheet fills the phone, keeps ≥44px targets and ≥12px text, and pays by card POS', async ({ page }) => {
  const pageErrors = await startFinancialApp(page);
  const ids = await seed(page, { qty: 1 });
  const sheet = await openCheckout(page, ids.number, { mobile: true });
  const box = await sheet.locator('.co-sheet').boundingBox();
  const vw = page.viewportSize().width;
  expect(Math.round(box.width)).toBeGreaterThanOrEqual(vw - 1);
  const sizes = await sheet.evaluate(root => {
    const small = [], tiny = [];
    for (const b of root.querySelectorAll('button,select,input,summary')) { const r = b.getBoundingClientRect(); if (r.width && r.height < 43.5) small.push((b.textContent || b.getAttribute('aria-label') || '').trim() + ':' + r.height); }
    for (const n of root.querySelectorAll('*')) { if (![...n.childNodes].some(c => c.nodeType === 3 && c.textContent.trim())) continue; const f = parseFloat(getComputedStyle(n).fontSize); if (f < 12) tiny.push(n.textContent.trim().slice(0, 20) + ':' + f); }
    return { small, tiny };
  });
  expect(sizes.small).toEqual([]);
  expect(sizes.tiny).toEqual([]);
  await sheet.getByRole('radio', { name: 'کارتخوان' }).click();
  await expect(sheet.getByLabel('حساب بانکی کارتخوان')).toHaveValue('1188');
  await sheet.locator('.co-pay').click();
  await expect(sheet.locator('.co-done')).toContainText('پرداخت ثبت شد');
  const s = await page.evaluate(id => window.HesabyarBusiness.restaurantSnapshot().orders.find(o => o.id === id).settlement, ids.orderId);
  expect(s.payments).toEqual([{ cashCode: '1188', amount: 120000 }]);
  expect(pageErrors, 'browser runtime errors').toEqual([]);
});
