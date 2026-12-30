const { test, expect } = require('@playwright/test');
const { startFinancialApp, selectIndustryProfile, openSection } = require('./financial-workflow-helpers.cjs');

/* بازطراحی کافه فاز ۲ از راه رابط واقعی: صندوق سریع روی صفحه «سفارش» — کاشی اقلام، دسته‌ها با کلید عددی، جستجو،
 * افزودنی و یادداشت، کلیدهای میان‌بر (F1 راهنما، F2 نوع سرویس، F3 جستجو، F9 نگه‌داشتن، Enter ارسال، Esc خالی‌کردن)،
 * نگه‌داشتن و ازسرگیری، چاپ خودکار KOT (پیش‌فرض خاموش) و سبد کشویی پایین صفحه در گوشی. ثبت از همان API سفارش موجود. */

async function seed(page) {
  return page.evaluate(async () => {
    const b = window.HesabyarBusiness;
    const warehouse = b.createWarehouse({ name: 'انبار صندوق' });
    const mk = (name, price, category) => { const g = b.createGood({ name, kind: 'goods', price, cost: Math.round(price / 3), initialQty: 50, warehouseId: warehouse.id }); b.linkRestaurantMenuItem({ goodsId: g.id, category, taxRate: 0 }); return g.id; };
    const espresso = mk('اسپرسو صندوق', 95000, 'نوشیدنی گرم');
    const latte = mk('لاته صندوق', 145000, 'نوشیدنی گرم');
    const iced = mk('آیس لاته صندوق', 155000, 'نوشیدنی سرد');
    const cake = mk('کیک صندوق', 120000, 'دسر');
    b.setRestaurantMenuModifiers(latte, [{ name: 'شیر بادام', price: 30000 }]);
    const table = b.createDiningTable({ name: 'میز صندوق', area: 'سالن', seats: 4 });
    await window.HesabyarVault.flush();
    return { warehouseId: warehouse.id, espresso, latte, iced, cake, tableId: table.id };
  });
}
async function openPos(page) {
  await selectIndustryProfile(page, 'restaurant');
  await openSection(page, 'restaurantSection');
  await expect(page.locator('#cafeToday')).toBeVisible({ timeout: 15000 });
  const bottom = page.locator('#cafeBottomNav button[data-cafe-dest="order"]');
  if (await bottom.isVisible()) await bottom.click();
  else await page.locator('#restaurantSection #restWorkspaceNav button[data-workspace-target="orders"]').click();
  await expect(page.locator('#cafePos')).toBeVisible();
  await expect(page.locator('#cafePosGrid .cafe-pos-tile')).toHaveCount(4);
}
const tile = (page, name) => page.locator('#cafePosGrid .cafe-pos-tile').filter({ hasText: name });
const orders = page => page.evaluate(() => window.HesabyarBusiness.restaurantSnapshot().orders);
const kotPrints = page => page.evaluate(() => window.HesabyarBusiness.restaurantSnapshot().audit.filter(e => e.action === 'print.kot').length);

test('café POS keyboard flow: number-key categories, search, modifiers, steppers, Esc clear + undo, F2 service, Enter sends to the kitchen; auto-print is off by default', async ({ page }) => {
  const pageErrors = await startFinancialApp(page);
  const ids = await seed(page);
  await openPos(page);
  const pos = page.locator('#cafePos');
  // The legacy full order form stays on the same page with its IDs.
  await expect(page.locator('#restOrderForm')).toBeAttached();
  await expect(page.locator('#cafePosAutoPrint')).not.toBeChecked();
  expect(await page.evaluate(() => window.HesabyarCafePosCore.readSettings(localStorage).autoPrintKot)).toBe(false);

  // Help popover lists the shortcuts (F1 opens, Esc closes).
  await page.keyboard.press('F1');
  await expect(page.locator('#cafePosHelp')).toBeVisible();
  await expect(page.locator('#cafePosHelp')).toContainText('F9');
  await expect(page.locator('#cafePosHelp')).toContainText('ارسال به آشپزخانه');
  await page.keyboard.press('Escape');
  await expect(page.locator('#cafePosHelp')).toBeHidden();

  // Number keys pick categories in menu order (0 = all).
  await page.keyboard.press('2');
  await expect(page.locator('#cafePosCats button[data-cat="نوشیدنی سرد"]')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#cafePosGrid .cafe-pos-tile')).toHaveCount(1);
  await page.keyboard.press('0');
  await expect(page.locator('#cafePosGrid .cafe-pos-tile')).toHaveCount(4);
  await page.keyboard.press('1');
  await expect(page.locator('#cafePosGrid .cafe-pos-tile')).toHaveCount(2);

  // Tiles add to the cart and show the quantity badge in Persian digits; prices use Persian digits.
  await expect(tile(page, 'اسپرسو صندوق')).toContainText('۹۵٬۰۰۰ تومان');
  await tile(page, 'اسپرسو صندوق').click();
  await tile(page, 'اسپرسو صندوق').click();
  await expect(tile(page, 'اسپرسو صندوق').locator('.cafe-pos-badge')).toHaveText('۲');
  await expect(page.locator('#cafePosTotal')).toHaveText('۱۹۰٬۰۰۰');

  // F3 search + Enter picks the first match; an item with add-ons opens the modifier/note dialog.
  await page.keyboard.press('F3');
  await expect(page.locator('#cafePosSearch')).toBeFocused();
  await page.keyboard.type('لاته');
  await page.keyboard.press('Enter');
  const dialog = page.locator('#cafePosMod');
  await expect(dialog).toBeVisible();
  await dialog.getByLabel('شیر بادام (+۳۰٬۰۰۰)').check();
  await dialog.locator('#cafePosModNote').fill('کم‌شکر');
  await dialog.locator('#cafePosModAdd').click();
  await expect(dialog).toBeHidden();
  const latteLine = page.locator('#cafePosLines .cafe-pos-line').filter({ hasText: 'لاته صندوق' });
  await expect(latteLine).toContainText('شیر بادام');
  await expect(latteLine).toContainText('یادداشت: کم‌شکر');
  await expect(latteLine.locator('.cafe-pos-linetotal')).toHaveText('۱۷۵٬۰۰۰');
  // "+" adds one more of the last line; the on-screen stepper works too.
  await page.keyboard.press('+');
  await expect(latteLine.locator('.cafe-pos-qty')).toHaveText('۲');
  await latteLine.locator('.cafe-pos-dec').click();
  await expect(latteLine.locator('.cafe-pos-qty')).toHaveText('۱');
  await expect(page.locator('#cafePosTotal')).toHaveText('۳۶۵٬۰۰۰');

  // Esc clears the cart, with one-tap undo.
  await page.keyboard.press('Escape');
  await expect(page.locator('#cafePosLines .cafe-pos-line')).toHaveCount(0);
  await page.locator('#cafePosUndo').click();
  await expect(page.locator('#cafePosLines .cafe-pos-line')).toHaveCount(2);

  // F2 cycles سالن → بیرون‌بر → پیک → سالن.
  const checked = () => pos.locator('#cafePosService [aria-checked="true"]');
  await expect(checked()).toHaveText('سالن');
  await page.keyboard.press('F2');
  await expect(checked()).toHaveText('بیرون‌بر');
  await expect(page.locator('#cafePosTableField')).toBeHidden();
  await page.keyboard.press('F2');
  await expect(page.locator('#cafePosDelivery')).toBeVisible();
  await page.keyboard.press('F2');
  await expect(checked()).toHaveText('سالن');

  // With a table chosen, Enter opens the order through the existing order API and sends it to the kitchen.
  await page.locator('#cafePosTable').selectOption(ids.tableId);
  await pos.focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('#cafePosLines .cafe-pos-line')).toHaveCount(0);
  await expect(page.locator('#cafePosStatus')).toContainText('ارسال شد');
  const list = await orders(page);
  expect(list).toHaveLength(1);
  const order = list[0];
  expect(order.serviceType).toBe('dine_in');
  expect(order.tableId).toBe(ids.tableId);
  expect(order.invoiceId).toBeNull();
  expect(order.lines.map(l => [l.goodsId, l.quantity])).toEqual([[ids.espresso, 2], [ids.latte, 1]]);
  expect(order.lines[1].modifiers).toContain('شیر بادام');
  expect(order.lines[1].note).toBe('کم‌شکر');
  expect(order.lines[1].unitPrice).toBe(175000);
  const tickets = await page.evaluate(id => window.HesabyarBusiness.restaurantSnapshot().tickets.filter(t => t.orderId === id).length, order.id);
  expect(tickets).toBeGreaterThan(0);
  expect(await kotPrints(page)).toBe(0); // auto-print KOT is off by default
  // The open order shows up in the existing order list.
  await expect(page.locator('#restOrders .rest-order-card').filter({ hasText: order.number })).toBeVisible();

  // The same table is now occupied: a second send adds a new round to its open order instead of failing.
  await page.keyboard.press('0');
  await tile(page, 'کیک صندوق').click();
  await page.locator('#cafePosTable').selectOption(ids.tableId);
  await page.locator('#cafePosSend').click();
  await expect(page.locator('#cafePosStatus')).toContainText('ارسال شد');
  const after = await orders(page);
  expect(after).toHaveLength(1);
  expect(after[0].lines.map(l => l.goodsId)).toEqual([ids.espresso, ids.latte, ids.cake]);
  expect(pageErrors, 'browser runtime errors').toEqual([]);
});

test('café POS hold and resume: F9 parks the cart, the held list resumes it and parks the current cart in its place', async ({ page }) => {
  const pageErrors = await startFinancialApp(page);
  const ids = await seed(page);
  await openPos(page);
  await page.locator('#cafePosService [data-service="takeaway"]').click();
  await page.locator('#cafePosCustomer').fill('مینا');
  await tile(page, 'آیس لاته صندوق').click();
  await tile(page, 'آیس لاته صندوق').click();
  await page.locator('#cafePos').focus();
  await page.keyboard.press('F9');
  await expect(page.locator('#cafePosLines .cafe-pos-line')).toHaveCount(0);
  await expect(page.locator('#cafePosHeldCount')).toHaveText('۱');
  await expect(page.locator('#cafePosStatus')).toContainText('مینا');

  // A new cart on another service, then resume the held one.
  await page.locator('#cafePosService [data-service="dine_in"]').click();
  await tile(page, 'اسپرسو صندوق').click();
  await page.keyboard.press('F8');
  const heldList = page.locator('#cafePosHeld');
  await expect(heldList).toBeVisible();
  await expect(heldList.locator('li[data-held]')).toHaveCount(1);
  await expect(heldList).toContainText('۲ قلم');
  await heldList.locator('.cafe-pos-resume').click();
  await expect(heldList).toBeHidden();
  await expect(page.locator('#cafePosService [aria-checked="true"]')).toHaveText('بیرون‌بر');
  await expect(page.locator('#cafePosCustomer')).toHaveValue('مینا');
  const line = page.locator('#cafePosLines .cafe-pos-line');
  await expect(line).toHaveCount(1);
  await expect(line.locator('.cafe-pos-qty')).toHaveText('۲');
  // The espresso cart that was on screen is parked instead of lost.
  await expect(page.locator('#cafePosHeldCount')).toHaveText('۱');
  expect(await page.evaluate(() => window.HesabyarCafePosCore.listHeld(localStorage).map(r => r.cart.lines[0].name))).toEqual(['اسپرسو صندوق']);
  // Held carts are not orders: nothing reached the order book or the ledger yet.
  expect(await orders(page)).toHaveLength(0);

  // Send the resumed takeaway order; then delete the parked one from the list.
  await page.locator('#cafePosSend').click();
  await expect(page.locator('#cafePosStatus')).toContainText('ارسال شد');
  const list = await orders(page);
  expect(list).toHaveLength(1);
  expect(list[0].serviceType).toBe('takeaway');
  expect(list[0].customerName).toBe('مینا');
  expect(list[0].lines[0]).toMatchObject({ goodsId: ids.iced, quantity: 2 });
  await page.locator('#cafePosHeldBtn').click();
  await page.locator('#cafePosHeld .cafe-pos-drop').click();
  await expect(page.locator('#cafePosHeldCount')).toHaveText('۰');
  expect(pageErrors, 'browser runtime errors').toEqual([]);
});

test('café POS auto-print KOT: off by default, when switched on a send opens the existing KOT print and records it', async ({ page }) => {
  const pageErrors = await startFinancialApp(page);
  await seed(page);
  await openPos(page);
  await expect(page.locator('#cafePosAutoPrint')).not.toBeChecked();
  // Off: sending prints nothing.
  await page.locator('#cafePosService [data-service="takeaway"]').click();
  await tile(page, 'کیک صندوق').click();
  await page.locator('#cafePosSend').click();
  await expect(page.locator('#cafePosStatus')).toContainText('ارسال شد');
  expect(await kotPrints(page)).toBe(0);
  // On: the setting persists and the KOT print opens after sending.
  await page.locator('#cafePosAutoPrint').check();
  expect(await page.evaluate(() => window.HesabyarCafePosCore.readSettings(localStorage).autoPrintKot)).toBe(true);
  await tile(page, 'اسپرسو صندوق').click();
  const popupPromise = page.waitForEvent('popup');
  await page.locator('#cafePosSend').click();
  const popup = await popupPromise;
  await expect(popup.locator('body')).toContainText('اسپرسو صندوق');
  await popup.close();
  await expect.poll(() => kotPrints(page)).toBe(1);
  expect(await orders(page)).toHaveLength(2);
  expect(pageErrors, 'browser runtime errors').toEqual([]);
});

test('mobile layout: café POS uses large tiles and a bottom-sheet cart above the bottom bar; sending from the sheet opens the order', async ({ page }) => {
  const pageErrors = await startFinancialApp(page);
  const ids = await seed(page);
  await openPos(page);
  await expect(page.locator('#cafeBottomNav')).toBeVisible();
  // Cart is a closed sheet; the summary bar appears only once something is in the cart.
  await expect(page.locator('#cafePosCart')).toBeHidden();
  await expect(page.locator('#cafePosBar')).toBeHidden();
  const first = tile(page, 'اسپرسو صندوق');
  const box = await first.boundingBox();
  expect(box.height).toBeGreaterThanOrEqual(44);
  expect(box.width).toBeGreaterThanOrEqual(140);
  await first.click();
  await tile(page, 'کیک صندوق').click();
  const bar = page.locator('#cafePosBar');
  await expect(bar).toBeVisible();
  await expect(page.locator('#cafePosBarTotal')).toHaveText('۲۱۵٬۰۰۰ تومان');
  const barBox = await bar.boundingBox(), navBox = await page.locator('#cafeBottomNav').boundingBox();
  expect(barBox.y + barBox.height).toBeLessThanOrEqual(navBox.y + 1); // never covers the bottom bar
  // Text and targets stay readable and tappable.
  const sizes = await page.evaluate(() => [...document.querySelectorAll('#cafePos button:not([hidden]), #cafePos .cafe-pos-tile *')].filter(n => n.getClientRects().length).map(n => parseFloat(getComputedStyle(n).fontSize)));
  expect(Math.min(...sizes)).toBeGreaterThanOrEqual(12);
  // Open the sheet, choose the table, send.
  await page.locator('#cafePosBarOpen').click();
  const sheet = page.locator('#cafePosCart');
  await expect(sheet).toBeVisible();
  await expect(sheet).toHaveAttribute('role', 'dialog');
  await expect(sheet.locator('.cafe-pos-line')).toHaveCount(2);
  const inc = sheet.locator('.cafe-pos-inc').first();
  expect((await inc.boundingBox()).height).toBeGreaterThanOrEqual(44);
  await inc.click();
  await expect(sheet.locator('.cafe-pos-qty').first()).toHaveText('۲');
  await page.locator('#cafePosSheetClose').click();
  await expect(sheet).toBeHidden();
  await page.locator('#cafePosBarOpen').click();
  await sheet.locator('#cafePosTable').selectOption(ids.tableId);
  await sheet.locator('#cafePosSend').click();
  await expect(sheet).toBeHidden();
  await expect(bar).toBeHidden();
  const list = await orders(page);
  expect(list).toHaveLength(1);
  expect(list[0].tableId).toBe(ids.tableId);
  expect(list[0].lines.map(l => [l.goodsId, l.quantity])).toEqual([[ids.espresso, 2], [ids.cake, 1]]);
  expect(pageErrors, 'browser runtime errors').toEqual([]);
});


test('café POS rolls back order and KOT when durable vault flush fails, keeps cart, and retries exactly once', async ({ page }) => {
  const pageErrors = await startFinancialApp(page);
  const ids = await seed(page);
  await openPos(page);
  await tile(page, 'اسپرسو صندوق').click();
  await page.locator('#cafePosTable').selectOption(ids.tableId);
  await page.evaluate(() => {
    const vault = window.HesabyarVault;
    const original = vault.flush.bind(vault);
    let failOnce = true;
    vault.flush = async () => {
      if (failOnce) { failOnce = false; throw new Error('simulated durable flush failure'); }
      return original();
    };
  });
  await page.locator('#cafePosSend').click();
  await expect.poll(async () => (await orders(page)).length).toBe(0);
  await expect(page.locator('#cafePosLines .cafe-pos-line')).toHaveCount(1);
  await expect(page.locator('#cafePosSend')).toBeEnabled();

  // The stable pending request ID is reused; a successful retry creates one order and its KOTs.
  await page.locator('#cafePosSend').click();
  await expect(page.locator('#cafePosLines .cafe-pos-line')).toHaveCount(0);
  await expect(page.locator('#cafePosStatus')).toContainText('ارسال شد');
  const saved = await orders(page);
  expect(saved).toHaveLength(1);
  const ticketCount = await page.evaluate(id => window.HesabyarBusiness.restaurantSnapshot().tickets.filter(t => t.orderId === id).length, saved[0].id);
  expect(ticketCount).toBeGreaterThan(0);
  expect(pageErrors, 'browser runtime errors').toEqual([]);
});

