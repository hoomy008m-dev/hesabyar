const { test, expect } = require('@playwright/test');
const { startFinancialApp, selectIndustryProfile, openSection } = require('./financial-workflow-helpers.cjs');

/* بازطراحی کافه (فاز ۰ و ۱) از راه رابط واقعی: پوسته پنج‌مقصدی، صفحه «امروز» با کارت فروش و سود واقعی، هاب مدیریت و مشتریان،
 * تم تیره، فونت و ارقام فارسی، نمایش صفحه‌ها بر اساس نقش پس از ورود با PIN، پرداخت کارت‌به‌کارت و حداقل اندازه متن/لمس. */

const toasts = page => page.locator('#appToastRegion');
const orderCard = (page, number) => page.locator('#restOrders .rest-order-card').filter({ has: page.locator('strong', { hasText: number }) }).first();
const ledgerIsBalanced = page => page.evaluate(() => JSON.parse(localStorage.getItem('hesabyar_journal_entries_v1') || '[]').every(v => {
  const d = v.lines.reduce((n, x) => n + Number(x.debit || 0), 0), c = v.lines.reduce((n, x) => n + Number(x.credit || 0), 0);
  return d === c && d > 0;
}));
const accountBalance = (page, code) => page.evaluate(c => JSON.parse(localStorage.getItem('hesabyar_journal_entries_v1') || '[]').reduce((n, v) => n + v.lines.filter(x => String(x.accountCode) === c).reduce((m, x) => m + Number(x.debit || 0) - Number(x.credit || 0), 0), 0), code);

async function seed(page) {
  return page.evaluate(async () => {
    const b = window.HesabyarBusiness;
    const warehouse = b.createWarehouse({ name: 'انبار بازطراحی' });
    const customer = b.createParty({ name: 'مشتری بازطراحی', type: 'customer', phone: '09121234567' });
    const cake = b.createGood({ name: 'کیک بازطراحی', kind: 'goods', price: 4000, cost: 1500, initialQty: 30, warehouseId: warehouse.id });
    b.linkRestaurantMenuItem({ goodsId: cake.id, category: 'شیرینی', taxRate: 0 });
    const bank = b.createBankAccount({ name: 'بانک کارت‌به‌کارت', accountCode: '1181' });
    const table = b.createDiningTable({ name: 'میز ۹', area: 'سالن', seats: 4 });
    await window.HesabyarVault.flush();
    return { warehouseId: warehouse.id, customerId: customer.id, cakeId: cake.id, bank: bank.accountCode, tableId: table.id };
  });
}
async function readyOrder(page, ids, quantity) {
  return page.evaluate(async ({ ids, quantity }) => {
    const b = window.HesabyarBusiness;
    const o = b.openRestaurantOrder({ serviceType: 'takeaway', warehouseId: ids.warehouseId, partyId: ids.customerId, lines: [{ goodsId: ids.cakeId, quantity }] });
    b.sendRestaurantOrderToKitchen(o.id);
    for (const t of b.restaurantSnapshot().tickets.filter(x => x.orderId === o.id)) { await b.updateKitchenTicket(t.id, 'preparing'); await b.updateKitchenTicket(t.id, 'ready'); }
    await window.HesabyarVault.flush();
    b.refresh?.();
    return o.number;
  }, { ids, quantity });
}
async function openCafe(page) {
  await selectIndustryProfile(page, 'restaurant');
  await openSection(page, 'restaurantSection');
  await expect(page.locator('#cafeToday')).toBeVisible({ timeout: 15000 });
}

test('café shell on the main theme: rail with five destinations, Today page with the main live KPIs and real-profit card, management hub, customers, Persian digits', async ({ page }) => {
  const pageErrors = await startFinancialApp(page);
  const ids = await seed(page);
  await openCafe(page);
  const rail = page.locator('#restaurantSection #restWorkspaceNav');
  await expect(rail).toBeVisible();
  expect(await rail.evaluate(n => getComputedStyle(n).position)).toBe('fixed');
  expect(await rail.evaluate(n => getComputedStyle(n).backgroundColor)).toBe('rgb(8, 38, 74)'); // main drawer colour #08264a
  for (const [target, label] of [['home', 'امروز'], ['floor', 'میزها'], ['orders', 'سفارش'], ['kitchen', 'آشپزخانه'], ['manage', 'مدیریت']])
    await expect(rail.locator('button[data-workspace-target="' + target + '"]')).toHaveText(label);
  await expect(page.locator('#cafeBottomNav')).toBeHidden();
  // One KPI block: the main live dashboard is reused inside the café Today page (no competing café hero/KPI block).
  const live = page.locator('#cafeToday .rest-live-dashboard');
  await expect(live).toContainText('فروش امروز');
  await expect(live).toContainText('میانگین فاکتور');
  await expect(live.locator('.rest-live-kpi')).toHaveCount(6);
  await expect(page.locator('#restaurantSection .rest-live-kpis')).toHaveCount(1);
  await expect(page.locator('#cafeSalesHero, #cafeKpis')).toHaveCount(0);
  await expect(page.locator('#cafeProfitCard')).toContainText('سود واقعی امروز');
  // The personal finance dashboard intro does not leak into the café Today page.
  await expect(page.locator('.brand-intro')).toBeHidden();
  await expect(page.locator('#dashboardPeriodInsight')).toBeHidden();

  // Settle one order and the live KPIs + profit card follow the ledger-backed numbers, formatted with Persian digits.
  const number = await readyOrder(page, ids, 2);
  await page.evaluate(async n => { const b = window.HesabyarBusiness; const o = b.restaurantSnapshot().orders.find(x => x.number === n); await b.settleRestaurantOrder(o.id, { payments: [{ cashCode: '1001', amount: 8000 }] }); b.refresh?.(); }, number);
  await page.evaluate(() => window.HesabyarCafeShell.renderToday());
  await expect(live).toContainText('۸٬۰۰۰ تومان');
  for (const i of [2, 3, 4, 5]) await expect(live.locator('.rest-live-kpi b').nth(i)).not.toHaveText(/[0-9]/); // counts use Persian digits too
  await expect(page.locator('#cafeProfitCard [data-profit="sales"]')).toHaveText('۸٬۰۰۰ تومان');
  await expect(page.locator('#cafeProfitCard [data-profit="food"]')).toHaveText('−۳٬۰۰۰ تومان');
  // The café keeps the main theme: the main font stack, background and text colours.
  const font = await page.evaluate(() => getComputedStyle(document.body).fontFamily);
  expect(font).not.toMatch(/Vazirmatn|HesabyarDigits/);
  expect(font).toMatch(/Tahoma/);
  expect(await page.evaluate(() => [getComputedStyle(document.documentElement).backgroundColor, /linear-gradient/.test(getComputedStyle(document.body).backgroundImage)])).toEqual(['rgb(6, 29, 59)', true]);
  expect(await page.locator('#cafeProfitCard').evaluate(n => getComputedStyle(n).color)).toBe('rgb(244, 248, 255)');

  // Management hub → menu page, and the customers page.
  await rail.locator('button[data-workspace-target="manage"]').click();
  await expect(page.locator('#cafeHub [data-hub-page="menu"]')).toBeVisible();
  await page.locator('#cafeManageSearch').fill('مشتری');
  await expect(page.locator('#cafeHub [data-hub-page="customers"]')).toBeVisible();
  await expect(page.locator('#cafeHub [data-hub-page="menu"]')).toBeHidden();
  await expect(page.locator('#cafeManageNoResults')).toBeHidden();
  await page.locator('#cafeManageSearch').fill('عبارت ناموجود');
  await expect(page.locator('#cafeManageNoResults')).toBeVisible();
  await page.locator('#cafeManageSearch').press('Escape');
  await expect(page.locator('#cafeManageSearch')).toHaveValue('');
  await expect(page.locator('#cafeManageNoResults')).toBeHidden();
  await expect(page.locator('#cafeHub [data-hub-page="menu"]')).toBeVisible();
  await page.locator('#cafeHub [data-hub-page="customers"]').click();
  await expect(page.locator('[data-workspace-page="customers"]')).toBeVisible();
  await expect(rail.locator('button[data-workspace-target="customers"]')).toHaveAttribute('aria-current', 'page');
  await expect(page.locator('#cafeCustomerList')).toContainText('مشتری بازطراحی');
  await expect(page.locator('#cafeCustomerList')).toContainText('۱ مراجعه');
  await page.locator('#cafeCustomerSearch').fill('۰۹۱۲۱۲۳');
  await expect(page.locator('#cafeCustomerList li[data-customer]')).toHaveCount(1);
  await expect(page.locator('#cafeCrumb')).toContainText('مشتریان');

  // No separate café light/dark theme: no switch, no theme attribute, the page stays on the main theme.
  await expect(page.locator('#cafeThemeToggle, #cafeThemeChoice')).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.hasAttribute('data-cafe-theme'))).toBe(false);
  expect(await page.evaluate(() => [getComputedStyle(document.documentElement).backgroundColor, /linear-gradient/.test(getComputedStyle(document.body).backgroundImage)])).toEqual(['rgb(6, 29, 59)', true]);
  expect(pageErrors, 'browser runtime errors').toEqual([]);
});

test('role-scoped café after PIN sign-in: the cook sees only the kitchen, the manager sees everything again', async ({ page }) => {
  const pageErrors = await startFinancialApp(page);
  await seed(page);
  await page.evaluate(async () => {
    const b = window.HesabyarBusiness;
    const m = await b.saveRestaurantStaff({ name: 'مدیر نقش', role: 'manager', pin: '2468' });
    await b.restaurantSignIn(m.id, '2468');
    await b.saveRestaurantStaff({ name: 'آشپز نقش', role: 'cook' });
    await b.saveRestaurantStaff({ name: 'پیشخدمت نقش', role: 'waiter' });
    b.restaurantSignOut();
    await window.HesabyarVault.flush();
  });
  await openCafe(page);
  const rail = page.locator('#restaurantSection #restWorkspaceNav');
  await expect(page.locator('#cafeOperatorChip')).toContainText('ورود کاربر');
  await expect(page.locator('#cafeSignInNudge')).toBeVisible();

  const signIn = async (label, pin) => {
    await page.locator('#cafeOperatorChip').click();
    const dialog = page.locator('#cafeSignInDialog');
    await expect(dialog).toBeVisible();
    await dialog.locator('#cafeSignInStaff').selectOption({ label });
    await dialog.locator('#cafeSignInPin').fill(pin || '');
    await dialog.locator('#cafeSignInForm button[type="submit"]').click();
    await expect(dialog).toBeHidden();
  };
  await signIn('آشپز نقش | آشپز');
  await expect(page.locator('#cafeOperatorChip')).toContainText('آشپز نقش');
  await expect(page.locator('[data-workspace-page="kitchen"]')).toBeVisible();
  await expect(page.locator('[data-workspace-page="home"]')).toBeHidden();
  await expect(rail.locator('button[data-workspace-target]:visible')).toHaveCount(1);
  await expect(rail.locator('button[data-workspace-target="kitchen"]')).toBeVisible();
  await expect(rail.locator('button[data-workspace-target="reports"]')).toBeHidden();
  // Even a direct navigation request to a page outside the role lands back on the role's page.
  await page.evaluate(() => window.HesabyarCafeShell.go('reports'));
  await expect(page.locator('[data-workspace-page="kitchen"]')).toBeVisible();
  await expect(page.locator('[data-workspace-page="reports"]')).toBeHidden();
  await page.locator('#menuToggle').click();
  await expect(page.locator('#hesabyar-restaurant-drawer-group button[data-workspace-target]:visible')).toHaveCount(1);
  await page.keyboard.press('Escape');

  await signIn('پیشخدمت نقش | پیشخدمت');
  await expect(page.locator('[data-workspace-page="floor"]')).toBeVisible();
  await expect(rail.locator('button[data-workspace-target]:visible')).toHaveCount(3);

  await page.locator('#cafeOperatorChip').click();
  await expect(page.locator('#cafeSignInDialog')).toBeVisible();
  await page.locator('#cafeSignInStaff').selectOption({ label: 'مدیر نقش | مدیر 🔒' });
  await page.locator('#cafeSignInPin').fill('1111');
  await page.locator('#cafeSignInForm button[type="submit"]').click();
  await expect(page.locator('#cafeSignInHint')).toHaveAttribute('role', 'alert');
  await expect(page.locator('#cafeSignInDialog')).toBeVisible();
  await page.locator('#cafeSignInPin').fill('2468');
  await page.locator('#cafeSignInForm button[type="submit"]').click();
  await expect(page.locator('#cafeSignInDialog')).toBeHidden();
  await expect(page.locator('#cafeOperatorChip')).toContainText('مدیر نقش');
  expect(await rail.locator('button[data-workspace-target]:visible').count()).toBeGreaterThan(8);
  await rail.locator('button[data-workspace-target="home"]').click();
  await expect(page.locator('#cafeProfitCard')).toBeVisible();
  const audit = await page.evaluate(() => window.HesabyarBusiness.restaurantSnapshot().audit.filter(e => e.action === 'staff.signin.failed').length);
  expect(audit).toBeGreaterThan(0);
  expect(pageErrors, 'browser runtime errors').toEqual([]);
});

test('card-to-card payment from the order card: bank account, tracking reference, balanced ledger and Z-report row', async ({ page }) => {
  const pageErrors = await startFinancialApp(page);
  const ids = await seed(page);
  const number = await readyOrder(page, ids, 3);
  await openCafe(page);
  await page.locator('#restaurantSection #restWorkspaceNav button[data-workspace-target="orders"]').click();
  const card = orderCard(page, number);
  await expect(card).toContainText('وضعیت: آماده');
  await card.locator('.rest-c2c-label').click();
  await expect(card.getByRole('spinbutton', { name: 'مبلغ کارت‌به‌کارت' })).toHaveValue('12000');
  await expect(card.getByRole('spinbutton', { name: 'مبلغ دریافتی به تومان' })).toHaveValue('0');
  await card.getByRole('combobox', { name: 'حساب بانکی کارت‌به‌کارت' }).selectOption(ids.bank);
  await card.getByRole('textbox', { name: 'شماره پیگیری یا چهار رقم آخر کارت' }).fill('4321');
  const bankBefore = await accountBalance(page, ids.bank);
  await card.getByRole('button', { name: 'ثبت پرداخت و صدور فاکتور' }).click();
  await expect(toasts(page)).toContainText('پرداخت کامل');
  const settlement = await page.evaluate(n => window.HesabyarBusiness.restaurantSnapshot().orders.find(o => o.number === n).settlement, number);
  expect(settlement.payments).toEqual([{ cashCode: ids.bank, amount: 12000, method: 'card2card', ref: '4321' }]);
  expect(await accountBalance(page, ids.bank) - bankBefore).toBe(12000);
  expect(await ledgerIsBalanced(page)).toBe(true);
  const z = await page.evaluate(() => window.HesabyarBusiness.restaurantZReport(window.todayJalali()));
  expect(z.payments.some(p => p.label.startsWith('کارت‌به‌کارت') && p.amount === 12000)).toBe(true);
  expect(pageErrors, 'browser runtime errors').toEqual([]);
});

test('mobile layout: café bottom bar with five destinations, no sideways scrolling and readable, tappable controls on the main pages', async ({ page }) => {
  const pageErrors = await startFinancialApp(page);
  await seed(page);
  await openCafe(page);
  const bar = page.locator('#cafeBottomNav');
  await expect(bar).toBeVisible();
  await expect(bar.locator('button[data-cafe-dest]')).toHaveText(['امروز', 'میزها', 'سفارش', 'آشپزخانه', 'مدیریت']);
  await expect(page.locator('#restaurantSection #restWorkspaceNav')).toBeHidden();
  await expect(bar.locator('button[data-cafe-dest="today"]')).toHaveAttribute('aria-current', 'page');
  const check = () => page.evaluate(() => {
    const vis = e => { const r = e.getBoundingClientRect(), cs = getComputedStyle(e); return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none'; };
    const scope = document.querySelector('#restaurantSection [data-workspace-page]:not([hidden])');
    const small = [], tiny = [];
    for (const el of scope.querySelectorAll('*')) {
      if (!vis(el)) continue;
      if ([...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim()) && parseFloat(getComputedStyle(el).fontSize) < 12) tiny.push(el.tagName + ':' + el.textContent.trim().slice(0, 20));
      if (el.matches('button,select,input:not([type=checkbox]):not([type=radio]):not([type=hidden])') && el.getBoundingClientRect().height < 44) small.push(el.tagName + '#' + el.id + ':' + (el.textContent || el.getAttribute('aria-label') || '').trim().slice(0, 20));
    }
    for (const b of document.querySelectorAll('#cafeBottomNav button:not([hidden])')) if (b.getBoundingClientRect().height < 44) small.push('bottom:' + b.textContent);
    return { overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth, small, tiny };
  });
  for (const [dest, page_] of [['today', 'home'], ['order', 'orders'], ['tables', 'floor'], ['kitchen', 'kitchen']]) {
    await bar.locator('button[data-cafe-dest="' + dest + '"]').click();
    await expect(page.locator('#restaurantSection [data-workspace-page="' + page_ + '"]')).toBeVisible();
    const r = await check();
    expect(r.overflow, dest + ' must not scroll sideways').toBeLessThanOrEqual(0);
    expect(r.small, dest + ': controls under 44px').toEqual([]);
    expect(r.tiny, dest + ': text under 12px').toEqual([]);
  }
  await bar.locator('button[data-cafe-dest="manage"]').click();
  await page.locator('#cafeHub [data-hub-page="stock"]').click();
  await expect(page.locator('#restaurantSection [data-workspace-page="stock"]')).toBeVisible();
  await expect(bar.locator('button[data-cafe-dest="manage"]')).toHaveAttribute('aria-current', 'page');
  const stock = await check();
  expect(stock.overflow, 'stock page must not scroll sideways').toBeLessThanOrEqual(0);
  expect(stock.small).toEqual([]);
  expect(stock.tiny).toEqual([]);
  expect(pageErrors, 'browser runtime errors').toEqual([]);
});
