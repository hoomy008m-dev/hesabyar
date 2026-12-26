const { test, expect } = require('@playwright/test');
const { startFinancialApp, openRestaurantWorkspace, openGeneralSection } = require('./financial-workflow-helpers.cjs');

test('restaurant floor, multi-item KOT and tax-inclusive settlement work in the browser', async ({ page }) => {
  await page.context().addInitScript(() => { window.print = () => { document.documentElement.dataset.printInvoked = 'yes'; }; });
  const pageErrors = await startFinancialApp(page);
  await openRestaurantWorkspace(page);
  await expect(page.locator('#restPrintWidth')).toHaveValue('80');
  await page.locator('#restPrintWidth').selectOption('58');

  await page.locator('#restSetupWarehouseName').fill('انبار آزمون رستوران');
  await page.locator('#restSetupWarehouseForm button[type="submit"]').click();
  await page.locator('#restSetupPartyName').fill('مشتری آزمون رستوران');
  await page.locator('#restSetupPartyForm button[type="submit"]').click();

  await page.locator('#restEmployeeName').fill('صندوقدار آزمون');
  await page.locator('#restEmployeeRole').selectOption('cashier');
  await page.locator('#restEmployeeSalary').fill('0');
  await page.locator('#restEmployeeForm button[type="submit"]').click();
  await page.locator('#restShiftCashier').selectOption({ label: 'صندوقدار آزمون' });
  await page.locator('#restShiftOpening').fill('500');
  await page.locator('#restShiftCashCode').selectOption('1001');
  await page.locator('#restShiftOpenForm button[type="submit"]').click();
  await expect(page.locator('#restShiftList')).toContainText('موجودی اول ۵۰۰');

  await page.locator('#restSetupGoodName').fill('غذای آزمون');
  await page.locator('#restSetupGoodRole').selectOption('finished');
  await page.locator('#restSetupGoodPrice').fill('1200');
  await page.locator('#restSetupGoodCost').fill('400');
  await page.locator('#restSetupGoodTax').fill('0');
  await page.locator('#restSetupGoodQty').fill('8');
  await page.locator('#restSetupGoodWarehouse').selectOption({ label: 'انبار آزمون رستوران' });
  await page.locator('#restSetupGoodForm button[type="submit"]').click();

  await page.locator('#restSetupGoodName').fill('نوشیدنی آزمون');
  await page.locator('#restSetupGoodRole').selectOption('finished');
  await page.locator('#restSetupGoodPrice').fill('500');
  await page.locator('#restSetupGoodCost').fill('100');
  await page.locator('#restSetupGoodTax').fill('9');
  await page.locator('#restSetupGoodQty').fill('8');
  await page.locator('#restSetupGoodWarehouse').selectOption({ label: 'انبار آزمون رستوران' });
  await page.locator('#restSetupGoodForm button[type="submit"]').click();

  await page.locator('#restSetupGoodName').fill('مواد اولیه آزمون');
  await page.locator('#restSetupGoodRole').selectOption('raw');
  await page.locator('#restSetupGoodPrice').fill('0');
  await page.locator('#restSetupGoodCost').fill('100');
  await page.locator('#restSetupGoodTax').fill('0');
  await page.locator('#restSetupGoodQty').fill('30');
  await page.locator('#restSetupGoodWarehouse').selectOption({ label: 'انبار آزمون رستوران' });
  await page.locator('#restSetupGoodForm button[type="submit"]').click();

  await page.locator('#restRecipeName').fill('رسپی غذای آزمون');
  await page.locator('#restRecipeOutput').selectOption({ label: 'غذای آزمون' });
  await page.locator('#restRecipeOutputQty').fill('1');
  await page.locator('.rest-recipe-line select').first().selectOption({ label: 'مواد اولیه آزمون' });
  await page.locator('.rest-recipe-line input').first().fill('2');
  await page.locator('#restRecipeForm button[type="submit"]').click();
  await linkMenuGood(page, 'غذای آزمون', 'رسپی غذای آزمون');
  await linkMenuGood(page, 'نوشیدنی آزمون');
  await expect(page.locator('#restMenuCost')).toContainText('رسپی غذای آزمون');
  await page.locator('#restProductionRecipe').selectOption({ label: 'رسپی غذای آزمون · غذای آزمون' });
  await page.locator('#restProductionWarehouse').selectOption({ label: 'انبار آزمون رستوران' });
  await page.locator('#restProductionForm button[type="submit"]').click();
  await expect(page.locator('#restProductionList')).toContainText('P-000001');
  await expect(page.locator('#restaurantSection')).toContainText('مدیریت سالن، سفارش و آشپزخانه');
  await expect(page.locator('#restOverview')).toContainText('فروش امروز');
  await expect(page.locator('#restMenuCost')).toContainText('Food Cost');
  await page.locator('#restTableName').fill('میز آزمون');
  await page.locator('#restTableForm button[type="submit"]').click();
  await expect(page.locator('#restTables')).toContainText('میز آزمون');

  await page.locator('#restService').selectOption('dine_in');
  await page.locator('#restTable').selectOption({ label: 'میز آزمون · سالن' });
  await page.locator('#restParty').selectOption({ label: 'مشتری آزمون رستوران' });
  await page.locator('#restWarehouse').selectOption({ label: 'انبار آزمون رستوران' });
  await page.locator('#restLines select').first().selectOption({ label: 'غذای آزمون' });
  await page.locator('#restLines input[type="number"]').nth(0).fill('2');
  await page.locator('#restAddLine').click();
  await page.locator('#restLines select').nth(1).selectOption({ label: 'نوشیدنی آزمون' });
  await page.locator('#restOrderForm button[type="submit"]').click();
  await expect(page.locator('#restOrders')).toContainText('R-000001');
  const orderCard = page.locator('.rest-order-card', { hasText: 'R-000001' });
  await page.getByRole('searchbox', { name: 'جست‌وجوی سفارش‌های باز' }).fill('مشتری‌ای که وجود ندارد');
  await expect(orderCard).toBeHidden();
  await page.getByRole('searchbox', { name: 'جست‌وجوی سفارش‌های باز' }).fill('R-000001');
  await expect(orderCard).toBeVisible();
  await page.getByRole('combobox', { name: 'فیلتر وضعیت سفارش' }).selectOption('preparing');
  await expect(orderCard).toBeHidden();
  await page.getByRole('combobox', { name: 'فیلتر وضعیت سفارش' }).selectOption('open');
  await expect(orderCard).toBeVisible();
  await page.getByRole('combobox', { name: 'فیلتر وضعیت سفارش' }).selectOption('all');
  await expect(orderCard.locator('.rest-order-progress [data-step="registered"]')).toHaveClass(/is-current/);
  await expect(orderCard.locator('.rest-order-progress [data-step="settlement"]')).toBeAttached();
  await expect(orderCard.locator('.rest-bill-summary')).toContainText('قابل پرداخت:');
  expect(await orderCard.locator('.rest-bill-summary').evaluate(summary => summary.compareDocumentPosition(summary.parentElement.querySelector('.table-wrap')) & Node.DOCUMENT_POSITION_FOLLOWING)).toBeTruthy();
  await expect(page.locator('#restTables')).toContainText('اشغال');

  await page.getByRole('button', { name: 'ارسال به آشپزخانه' }).click();
  await expect(orderCard.locator('.rest-order-progress [data-step="kitchen"]')).toHaveClass(/is-current/);
  await expect(page.locator('#restKitchen')).toContainText('queued');
  const kotPopupPromise = page.waitForEvent('popup');
  await page.getByRole('button', { name: 'چاپ فیش آشپزخانه' }).nth(1).click();
  const kotPopup = await kotPopupPromise;
  await expect(kotPopup.locator('body')).toContainText('غذای آزمون');
  expect(await kotPopup.locator('style').evaluate(element => element.textContent)).toContain('@page{size:58mm');
  await expect(kotPopup.locator('body')).toHaveAttribute('data-print-ready', 'yes');
  expect(await page.evaluate(() => window.HesabyarBusiness.restaurantSnapshot().audit.some(x => x.action === 'print.kot'))).toBe(true);
  const duplicateKitchenSendRejected = await page.evaluate(() => {
    try {
      window.HesabyarBusiness.sendRestaurantOrderToKitchen(
        window.HesabyarBusiness.restaurantSnapshot().orders.find(x => x.number === 'R-000001').id
      );
      return false;
    } catch (error) {
      return error.message.includes('فقط سفارش باز');
    }
  });
  expect(duplicateKitchenSendRejected).toBe(true);
  expect(await page.evaluate(() => window.HesabyarBusiness.restaurantSnapshot().tickets.length)).toBe(2);
  await page.evaluate(async () => {
    const ticket = window.HesabyarBusiness.restaurantSnapshot().tickets[0];
    window.HesabyarBusiness.updateKitchenTicket(ticket.id, 'cancelled');
    await window.HesabyarVault.flush();
  });
  await page.locator('#restRefresh').click();
  await expect(page.locator('#restKitchen')).toContainText('cancelled');
  await page.getByRole('button', { name: 'بازگردانی به صف آشپزخانه' }).click();
  await expect(page.locator('#restKitchen')).toContainText('queued');
  expect(await page.evaluate(() => window.HesabyarBusiness.restaurantSnapshot().orders.find(x => x.number === 'R-000001').status)).toBe('preparing');
  await page.getByRole('button', { name: 'شروع آماده‌سازی' }).nth(0).click();
  await page.getByRole('button', { name: 'شروع آماده‌سازی' }).nth(0).click();
  await page.getByRole('button', { name: 'آماده شد' }).nth(0).click();
  await page.getByRole('button', { name: 'آماده شد' }).nth(0).click();
  await expect(page.locator('#restOrders')).toContainText('ready');
  await expect(orderCard.locator('.rest-order-progress [data-step="ready"]')).toHaveClass(/is-current/);
  await expect(page.locator('.rest-settlement-panel')).toContainText('تسویه و دریافت وجه');
  await expect(page.locator('.rest-settlement-panel')).toContainText('واریز به حساب');
  await page.getByRole('spinbutton', { name: 'مبلغ دریافتی به تومان' }).fill('1000');
  await expect(page.locator('.rest-payment-preview')).toContainText('جمع دریافتی: ۱٬۰۰۰ تومان');
  await expect(page.locator('.rest-payment-preview')).toContainText('مانده فاکتور: ۱٬۹۴۵ تومان');
  await page.getByRole('combobox', { name: 'حساب دریافت وجه' }).selectOption('1002');
  await page.getByRole('spinbutton', { name: 'مبلغ دریافتی به تومان' }).fill('3000');
  await expect(page.locator('.rest-payment-preview')).toContainText('اضافه‌دریافت: ۵۵ تومان');
  await page.getByRole('button', { name: 'ثبت پرداخت و صدور فاکتور' }).click();
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('hesabyar_business_invoices_v1') || '[]').some(x => x.number === 'REST-R-000001'))).toBe(false);
  // The shift opened on صندوق اصلی (1001); explicitly settle this invoice to that same cash account.
  await page.getByRole('combobox', { name: 'حساب دریافت وجه' }).selectOption('1001');
  await page.getByRole('spinbutton', { name: 'مبلغ دریافتی به تومان' }).fill('1000');
  await page.getByRole('button', { name: 'ثبت پرداخت و صدور فاکتور' }).click();
  const settlement = await page.evaluate(() => JSON.parse(localStorage.getItem('hesabyar_business_invoices_v1') || '[]').find(x => x.number === 'REST-R-000001'));
  expect(settlement).toMatchObject({ total: 2945, paid: 1000, due: 1945, cashCode: '1001' });
  const duplicateSettlementRejected = await page.evaluate(async () => {
    const order = window.HesabyarBusiness.restaurantSnapshot().orders.find(x => x.number === 'R-000001');
    try {
      await window.HesabyarBusiness.settleRestaurantOrder(order.id, { date: '1405/10/02', paid: 1000, cashCode: '1002' });
      return false;
    } catch (error) {
      return error.message.includes('قبلاً');
    }
  });
  expect(duplicateSettlementRejected).toBe(true);
  await expect(page.locator('#restOrders')).not.toContainText('R-000001');
  await expect(page.locator('#restInvoiceArchive')).toContainText('R-000001');
  const openShiftRow = page.locator('#restShiftList [data-shift-row]');
  await expect(openShiftRow).toContainText('فروش نقدی ۱٬۰۰۰');
  await expect(openShiftRow).toContainText('فروش به تفکیک حساب: صندوق اصلی ۱٬۰۰۰');
  await expect(openShiftRow).toContainText('نقد مورد انتظار: ۱٬۵۰۰ تومان');
  await openShiftRow.locator('[data-shift-count]').fill('1490');
  await expect(openShiftRow.locator('[data-shift-preview]')).toContainText('کسری صندوق: ۱۰ تومان');
  await openShiftRow.locator('[data-shift-close]').click();
  // Amounts use the app's shared fa-IR formatter, which renders a negative value with LRM + U+2212 (not ASCII '-').
  const minusTen = await page.evaluate(() => new Intl.NumberFormat('fa-IR').format(-10));
  await expect(page.locator('#restShiftList')).toContainText('اختلاف: ' + minusTen + ' تومان');
  await page.locator('#restPrintWidth').selectOption('80');
  const receiptPopupPromise = page.waitForEvent('popup');
  await page.getByRole('button', { name: 'چاپ رسید دریافت' }).click();
  const receiptPopup = await receiptPopupPromise;
  await expect(receiptPopup.locator('body')).toContainText('رسید دریافت وجه');
  await expect(receiptPopup.locator('body')).toContainText('۱٬۰۰۰ تومان');
  await expect(receiptPopup.locator('html')).toHaveAttribute('dir', 'rtl');
  expect(await page.evaluate(() => window.HesabyarBusiness.restaurantSnapshot().audit.some(x => x.action === 'print.receipt'))).toBe(true);
  await receiptPopup.close();
  const invoicePopupPromise = page.waitForEvent('popup');
  await page.getByRole('button', { name: 'چاپ مجدد فاکتور' }).click();
  const invoicePopup = await invoicePopupPromise;
  await expect(invoicePopup.locator('body')).toContainText('غذای آزمون');
  await expect(invoicePopup.locator('body')).toContainText('فاکتور فروش');
  await expect(invoicePopup.locator('html')).toHaveAttribute('data-print-invoked', 'yes');
  expect(await page.evaluate(() => window.HesabyarBusiness.restaurantSnapshot().audit.some(x => x.action === 'print.invoice'))).toBe(true);
  await expect(page.locator('#restTables')).toContainText('آزاد');
  await expect(page.locator('#restOverview')).toContainText('۲٬۹۴۵');

  await openGeneralSection(page, 'businessSection');
  await expect(page.locator('#bizInvoiceList')).toContainText('REST-R-000001');
  await expect(page.locator('#bizInvoiceList')).toContainText('۲٬۹۴۵');
  await expect(page.locator('#bizStockList')).toContainText('۷');
  await expect(page.locator('#bizStockList')).toContainText('۲۴');

  await page.evaluate(() => window.HesabyarVault.flush());
  await page.reload({ waitUntil: 'domcontentloaded' });
  await expect(page.locator('#quickAdd')).toBeVisible({ timeout: 45000 });
  await expect.poll(() => page.evaluate(() => !!window.HesabyarVault?.enabled), { timeout: 45000 }).toBe(true);
  await openRestaurantWorkspace(page);
  await expect(page.locator('#restTables')).toContainText('میز آزمون');
  await expect(page.locator('#restOrders')).not.toContainText('R-000001');
  expect(pageErrors, 'browser runtime errors').toEqual([]);
});

async function linkMenuGood(page, name, recipe = '') {
  await page.locator('#restLinkGood').selectOption({ label: name });
  if (recipe) await page.locator('#restLinkRecipe').selectOption({ label: recipe });
  await page.locator('#restLinkForm button[type="submit"]').click();
  await expect(page.locator('#restMenuList')).toContainText(name);
}

async function addGood(page, { name, price, cost, tax = '0', opening, unit = 'عدد', warehouse }) {
  await page.locator('#bizGoodName').fill(name);
  await page.locator('#bizGoodKind').selectOption('goods');
  await page.locator('#bizGoodUnit').fill(unit);
  await page.locator('#bizGoodPrice').fill(String(price));
  await page.locator('#bizGoodCost').fill(String(cost));
  await page.locator('#bizGoodTax').fill(String(tax));
  await page.locator('#bizGoodOpening').fill(String(opening));
  await page.locator('#bizGoodWarehouse').selectOption({ label: warehouse });
  await page.locator('#bizGoodForm button[type="submit"]').click();
  await expect.poll(() => page.evaluate(n => JSON.parse(localStorage.getItem('hesabyar_business_goods_v1') || '[]').some(g => g.name === n), name)).toBe(true);
}

async function setupBusiness(page, warehouse, customer) {
  await openGeneralSection(page, 'businessSection');
  await page.locator('#bizWarehouseName').fill(warehouse);
  await page.locator('#bizWarehouseForm button[type="submit"]').click();
  await page.locator('#bizPartyName').fill(customer);
  await page.locator('#bizPartyType').selectOption('customer');
  await page.locator('#bizPartyForm button[type="submit"]').click();
}

async function processKitchen(page) {
  const pending = () => page.evaluate(() => window.HesabyarBusiness.restaurantSnapshot().tickets.filter(t => ['queued', 'preparing'].includes(t.status)).map(t => t.id + ':' + t.status).join());
  for (let i = 0; i < 30; i++) {
    const before = await pending();
    if (!before) return;
    await page.locator('#restKitchen').getByRole('button', { name: /^(شروع آماده‌سازی|آماده شد)$/ }).first().click();
    await expect.poll(pending).not.toBe(before);
  }
  throw new Error('kitchen tickets did not finish');
}

const orderState = (page, number) => page.evaluate(n => { const o = window.HesabyarBusiness.restaurantSnapshot().orders.find(x => x.number === n); return o ? { lines: o.lines.length, states: o.lines.map(l => l.state).join(), status: o.status, table: o.tableName, discount: (o.discount || {}).type, service: o.serviceChargePercent } : null; }, number);

const ledgerIsBalanced = page => page.evaluate(() => JSON.parse(localStorage.getItem('hesabyar_journal_entries_v1') || '[]').every(v => {
  const d = v.lines.reduce((n, x) => n + Number(x.debit || 0), 0), c = v.lines.reduce((n, x) => n + Number(x.credit || 0), 0);
  return d === c && d > 0 && v.lines.every(x => Number.isSafeInteger(Number(x.debit || 0)) && Number.isSafeInteger(Number(x.credit || 0)));
}));

test('café flow: recipe menu, rounds, void/comp, discount and service charge, split payment, food cost, report, print and reload', async ({ page }) => {
  const pageErrors = await startFinancialApp(page);
  await setupBusiness(page, 'انبار کافه آزمون', 'مشتری کافه آزمون');
  await addGood(page, { name: 'شیر آزمون', price: 0, cost: 300, opening: 10, unit: 'لیتر', warehouse: 'انبار کافه آزمون' });
  await addGood(page, { name: 'قهوه آزمون', price: 0, cost: 50000, opening: 2, unit: 'کیلوگرم', warehouse: 'انبار کافه آزمون' });
  await addGood(page, { name: 'کیک آزمون', price: 4000, cost: 1500, opening: 5, warehouse: 'انبار کافه آزمون' });
  await page.evaluate(async () => { await window.HesabyarBusiness.refreshFromVault(); });

  await openRestaurantWorkspace(page);
  // Menu item linked to a recipe of raw ingredients.
  await page.locator('#restMenuName').fill('لاته آزمون');
  await page.locator('#restMenuPrice').fill('5000');
  await page.locator('#restMenuAddIngredient').click();
  await page.locator('#restMenuAddIngredient').click();
  await page.locator('#restMenuIngredients .rest-ing-line select').nth(0).selectOption({ label: 'شیر آزمون (لیتر)' });
  await page.getByRole('spinbutton', { name: 'مقدار مصرف' }).nth(0).fill('0.2');
  await page.locator('#restMenuIngredients .rest-ing-line select').nth(1).selectOption({ label: 'قهوه آزمون (کیلوگرم)' });
  await page.getByRole('spinbutton', { name: 'مقدار مصرف' }).nth(1).fill('0.018');
  await page.locator('#restMenuForm button[type="submit"]').click();
  await expect(page.locator('#restMenuList')).toContainText('لاته آزمون');
  await expect(page.locator('#restMenuList')).toContainText('شیر آزمون');
  await linkMenuGood(page, 'کیک آزمون');

  await page.locator('#restTableName').fill('میز کافه');
  await page.locator('#restTableForm button[type="submit"]').click();
  await page.locator('#restTableName').fill('میز دوم کافه');
  await page.locator('#restTableForm button[type="submit"]').click();
  await expect(page.locator('#restTables')).toContainText('میز دوم کافه');

  await page.locator('#restService').selectOption('dine_in');
  await page.locator('#restTable').selectOption({ label: 'میز کافه · سالن' });
  await page.locator('#restParty').selectOption({ label: 'مشتری کافه آزمون' });
  await page.locator('#restWarehouse').selectOption({ label: 'انبار کافه آزمون' });
  const line1 = page.locator('#restLines .rest-order-line').nth(0);
  await line1.locator('select').selectOption({ label: 'لاته آزمون' });
  await line1.locator('.rest-line-qty').fill('2');
  await line1.locator('.rest-line-note').fill('کم‌شکر');
  await line1.locator('.rest-line-mods').fill('شات اضافه');
  await page.locator('#restAddLine').click();
  await page.locator('#restLines .rest-order-line').nth(1).locator('select').selectOption({ label: 'کیک آزمون' });
  await page.locator('#restOrderForm button[type="submit"]').click();
  const card = page.locator('.rest-order-card', { hasText: 'R-000001' });
  await expect(card).toBeVisible();

  // Transfer to the second table, then send round 1.
  await card.getByRole('combobox', { name: 'میز مقصد انتقال' }).selectOption({ label: 'میز دوم کافه · سالن' });
  await card.getByRole('button', { name: 'انتقال میز' }).click();
  await expect.poll(async () => (await orderState(page, 'R-000001')).table).toBe('میز دوم کافه');
  await expect(card).toContainText('R-000001 · میز دوم کافه');
  await card.getByRole('button', { name: 'ارسال به آشپزخانه' }).click();
  await expect(page.locator('#restKitchen')).toContainText('کم‌شکر');
  await expect(page.locator('#restKitchen')).toContainText('شات اضافه');
  const kotPopup = page.waitForEvent('popup');
  await card.getByRole('button', { name: 'چاپ KOT' }).click();
  const kot = await kotPopup;
  await expect(kot.locator('body')).toContainText('KOT');
  await expect(kot.locator('body')).toContainText('کم‌شکر');
  expect(await kot.evaluate(() => document.documentElement.dir)).toBe('rtl');
  await kot.close();
  await processKitchen(page);
  await expect(card).toContainText('ready');

  // Round 2 on an order already in the kitchen: only the new lines get tickets.
  await card.getByRole('combobox', { name: 'قلم دور جدید' }).selectOption({ label: 'لاته آزمون' });
  await card.getByRole('button', { name: 'افزودن به سفارش (دور جدید)' }).click();
  await expect.poll(async () => (await orderState(page, 'R-000001')).lines).toBe(3);
  await expect(card.getByRole('button', { name: 'ارسال به آشپزخانه' })).toBeVisible();
  await card.getByRole('combobox', { name: 'قلم دور جدید' }).selectOption({ label: 'کیک آزمون' });
  await card.getByRole('button', { name: 'افزودن به سفارش (دور جدید)' }).click();
  await expect.poll(async () => (await orderState(page, 'R-000001')).lines).toBe(4);
  await expect(card).toContainText('لاته آزمون × 2، کیک آزمون × 1، لاته آزمون × 1، کیک آزمون × 1');
  await card.getByRole('button', { name: 'ارسال به آشپزخانه' }).click();
  await expect.poll(() => page.evaluate(() => window.HesabyarBusiness.restaurantSnapshot().tickets.length)).toBe(4);

  // Void the second cake and comp the first one, both with a mandatory reason.
  await card.getByRole('textbox', { name: 'دلیل ابطال یا مهمانی' }).fill('مشتری منصرف شد');
  await card.getByRole('button', { name: 'ابطال کیک آزمون' }).nth(1).click();
  await expect.poll(async () => (await orderState(page, 'R-000001')).states).toBe('active,active,active,void');
  await card.getByRole('textbox', { name: 'دلیل ابطال یا مهمانی' }).fill('مهمان مدیر');
  await card.getByRole('button', { name: 'مهمانی کیک آزمون' }).first().click();
  await expect.poll(async () => (await orderState(page, 'R-000001')).states).toBe('active,comp,active,void');
  await expect(card).toContainText('ابطال‌شده · مشتری منصرف شد');
  await expect(card).toContainText('مهمانی (رایگان) · مهمان مدیر');
  await processKitchen(page);
  await expect(card).toContainText('ready');

  await card.getByRole('combobox', { name: 'نوع تخفیف سفارش' }).selectOption('percent');
  await card.getByRole('spinbutton', { name: 'مقدار تخفیف سفارش' }).fill('10');
  await card.getByRole('spinbutton', { name: 'درصد حق سرویس' }).fill('10');
  await card.getByRole('button', { name: 'اعمال تخفیف و سرویس' }).click();
  await expect.poll(async () => (await orderState(page, 'R-000001')).service).toBe(10);
  await expect(card.locator('.rest-bill-summary')).toContainText('۱۴٬۸۵۰');

  await card.getByRole('spinbutton', { name: 'مبلغ دریافتی به تومان' }).fill('8000');
  await card.getByRole('combobox', { name: 'حساب دریافت وجه' }).selectOption('1001');
  await card.getByRole('button', { name: '＋ افزودن روش پرداخت' }).click();
  await card.getByRole('spinbutton', { name: 'مبلغ پرداخت 2' }).fill('5000');
  await card.getByRole('combobox', { name: 'حساب پرداخت 2' }).selectOption('1002');
  await card.getByRole('button', { name: 'ثبت پرداخت و صدور فاکتور' }).click();
  await expect(page.locator('#restSettled')).toContainText('REST-R-000001');
  await expect(page.locator('#restOrders')).not.toContainText('R-000001');

  const invoice = await page.evaluate(() => JSON.parse(localStorage.getItem('hesabyar_business_invoices_v1') || '[]').find(x => x.number === 'REST-R-000001'));
  expect(invoice).toMatchObject({ total: 14850, paid: 13000, due: 1850, cashCode: '1001' });
  const payments = await page.evaluate(id => JSON.parse(localStorage.getItem('hesabyar_business_payments_v1') || '[]').filter(x => x.invoiceId === id).map(x => [x.cashCode, x.amount]), invoice.id);
  expect(payments).toEqual([['1002', 5000]]);
  const stock = await page.evaluate(() => { const g = JSON.parse(localStorage.getItem('hesabyar_business_goods_v1')); const id = n => g.find(x => x.name === n).id; const b = window.HesabyarBusiness; return { milk: Math.round(b.stockBalance(id('شیر آزمون')) * 1000) / 1000, coffee: Math.round(b.stockBalance(id('قهوه آزمون')) * 1000) / 1000, cake: b.stockBalance(id('کیک آزمون')), latte: b.stockBalance(id('لاته آزمون')) }; });
  expect(stock).toEqual({ milk: 9.4, coffee: 1.946, cake: 4, latte: 0 });
  const foodCost = await page.evaluate(id => JSON.parse(localStorage.getItem('hesabyar_journal_entries_v1')).find(v => v.sourceKey === 'business:invoice:' + id).lines.filter(x => x.accountCode === '5102').reduce((n, x) => n + x.debit, 0), invoice.id);
  expect(foodCost).toBe(180 + 2700 + 1500);
  expect(await ledgerIsBalanced(page)).toBe(true);

  const billPopup = page.waitForEvent('popup');
  await page.locator('#restSettled').getByRole('button', { name: 'چاپ مجدد صورت‌حساب' }).click();
  const bill = await billPopup;
  await expect(bill.locator('body')).toContainText('REST-R-000001');
  await expect(bill.locator('body')).toContainText('حق سرویس');
  await expect(bill.locator('body')).toContainText('مانده (نسیه)');
  await bill.close();

  await page.locator('#restReportRun').click();
  await expect(page.locator('#restReport')).toContainText('لاته آزمون');
  await expect(page.locator('#restReport')).toContainText('مشتری منصرف شد');
  await expect(page.locator('#restReport')).toContainText('۴٬۳۸۰');

  await page.evaluate(() => window.HesabyarVault.flush());
  await page.reload({ waitUntil: 'domcontentloaded' });
  await expect(page.locator('#quickAdd')).toBeVisible({ timeout: 45000 });
  await expect.poll(() => page.evaluate(() => !!window.HesabyarVault?.enabled), { timeout: 45000 }).toBe(true);
  await openRestaurantWorkspace(page);
  await expect(page.locator('#restSettled')).toContainText('REST-R-000001');
  await expect(page.locator('#restMenuList')).toContainText('لاته آزمون');
  const after = await page.evaluate(() => { const o = window.HesabyarBusiness.restaurantSnapshot().orders.find(x => x.number === 'R-000001'); return { status: o.status, foodCost: o.settlement.foodCost, due: o.settlement.due, payments: o.settlement.payments.length }; });
  expect(after).toEqual({ status: 'settled', foodCost: 4380, due: 1850, payments: 2 });
  expect(pageErrors, 'browser runtime errors').toEqual([]);
});

test('delivery flow: customer, phone, address, courier and delivery fee without a table', async ({ page }) => {
  const pageErrors = await startFinancialApp(page);
  await setupBusiness(page, 'انبار ارسال آزمون', 'مشتری ارسال آزمون');
  await addGood(page, { name: 'پیتزا آزمون', price: 20000, cost: 8000, opening: 5, warehouse: 'انبار ارسال آزمون' });
  await openRestaurantWorkspace(page);
  await linkMenuGood(page, 'پیتزا آزمون');
  await page.locator('#restService').selectOption('delivery');
  await expect(page.locator('#restTable')).toBeDisabled();
  await expect(page.locator('#restDeliveryFields')).toBeVisible();
  await page.locator('#restParty').selectOption({ label: 'مشتری ارسال آزمون' });
  await page.locator('#restWarehouse').selectOption({ label: 'انبار ارسال آزمون' });
  await page.locator('#restCustomer').fill('سارا محمدی');
  await page.locator('#restDeliveryPhone').fill('09121112233');
  await page.locator('#restDeliveryAddress').fill('تهران، ولیعصر، کوچه ۵، پلاک ۸');
  await page.locator('#restCourier').fill('پیک علی');
  await page.locator('#restDeliveryFee').fill('30000');
  const line = page.locator('#restLines .rest-order-line').nth(0);
  await line.locator('select').selectOption({ label: 'پیتزا آزمون' });
  await line.locator('.rest-line-qty').fill('2');
  await page.locator('#restOrderForm button[type="submit"]').click();
  const card = page.locator('.rest-order-card', { hasText: 'R-000001' });
  await expect(card).toContainText('ارسال به: تهران، ولیعصر');
  await expect(card).toContainText('پیک: پیک علی');
  await expect(card.locator('.rest-bill-summary')).toContainText('۷۰٬۰۰۰');
  await card.getByRole('button', { name: 'ارسال به آشپزخانه' }).click();
  await processKitchen(page);
  await expect(card).toContainText('ready');
  await card.getByRole('combobox', { name: 'حساب دریافت وجه' }).selectOption('1002');
  await card.getByRole('button', { name: 'ثبت پرداخت و صدور فاکتور' }).click();
  await expect(page.locator('#restSettled')).toContainText('REST-R-000001');
  const invoice = await page.evaluate(() => JSON.parse(localStorage.getItem('hesabyar_business_invoices_v1') || '[]').find(x => x.number === 'REST-R-000001'));
  expect(invoice).toMatchObject({ total: 70000, paid: 70000, due: 0, cashCode: '1002' });
  expect(invoice.lines.some(l => l.kind === 'service' && l.unitPrice === 30000)).toBe(true);
  const order = await page.evaluate(() => window.HesabyarBusiness.restaurantSnapshot().orders.find(x => x.number === 'R-000001'));
  expect(order).toMatchObject({ serviceType: 'delivery', tableId: null, customerName: 'سارا محمدی', deliveryFee: 30000, status: 'settled' });
  expect(order.delivery).toEqual({ phone: '09121112233', address: 'تهران، ولیعصر، کوچه ۵، پلاک ۸', courier: 'پیک علی' });
  expect(await ledgerIsBalanced(page)).toBe(true);
  expect(pageErrors, 'browser runtime errors').toEqual([]);
});

test('restaurant live dashboard shows daily sales and average settled invoice alongside operations', async ({ page }) => {
  const pageErrors = await startFinancialApp(page);
  await openRestaurantWorkspace(page);
  const dashboard = page.locator('#restaurantSection .rest-live-dashboard');
  await expect(dashboard).toBeVisible();
  await expect(dashboard).toContainText('فروش امروز');
  await expect(dashboard).toContainText('میانگین فاکتور');
  await expect(dashboard.locator('.rest-live-kpi')).toHaveCount(6);
  expect(pageErrors, 'browser runtime errors').toEqual([]);
});


test('restaurant initial setup separates warehouse, customers and goods into focused cards', async ({ page }) => {
  await startFinancialApp(page);
  await openRestaurantWorkspace(page);
  const setup = page.locator('#restaurantSection #restSetupWarehouseForm').locator('xpath=ancestor::section[contains(@class,"rest-setup-card")]');
  await expect(setup).toContainText('انبارها');
  await expect(page.locator('#restaurantSection #restSetupPartyForm').locator('xpath=ancestor::section[contains(@class,"rest-setup-card")]')).toContainText('مشتریان');
  await expect(page.locator('#restaurantSection #restSetupGoodForm').locator('xpath=ancestor::section[contains(@class,"rest-setup-card")]')).toContainText('کالاها و مواد اولیه');
  await expect(page.locator('#restaurantSection [data-setup-cards="yes"] .rest-setup-cards .rest-setup-card')).toHaveCount(3);
  await expect(page.locator('#restSetupWarehouseForm')).toBeVisible();
  await expect(page.locator('#restSetupPartyForm')).toBeVisible();
  await expect(page.locator('#restSetupGoodForm')).toBeVisible();
});
