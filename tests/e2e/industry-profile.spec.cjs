const { test, expect } = require('@playwright/test');
const { startFinancialApp } = require('./financial-workflow-helpers.cjs');

test('first-run industry choice activates a focused restaurant workspace and can be changed back', async ({ page }) => {
  const pageErrors = await startFinancialApp(page, { selectIndustry: false });
  const selector = page.locator('#hesabyar-industry-profile-dialog');
  await expect(selector).toBeVisible();
  await selector.locator('[data-profile="restaurant"]').click();

  await expect(page.locator('html')).toHaveAttribute('data-hesabyar-industry', 'restaurant');
  await expect(page.locator('#restaurantSection')).toBeVisible();
  const restaurantNav = page.locator('#restWorkspaceNav');
  await expect(restaurantNav).toBeVisible();
  const navButtons = restaurantNav.locator('button');
  expect(await navButtons.count()).toBeGreaterThan(0);
  await expect(restaurantNav.locator('button svg')).toHaveCount(await navButtons.count());
  await expect(page.locator('[data-workspace-page="setup"]')).toContainText('اطلاعات پایه رستوران');

  const routedPanels = {
    orders: ['ثبت سفارش جدید', 'سفارش‌های باز و گردش آشپزخانه', 'سفارش‌های تسویه‌شده اخیر', 'سفارش منوی ست', 'سفارش QR مهمان', 'صف تحویل بیرون‌بر و پیشخوان'],
    floor: ['تعریف میز', 'رزرو میز', 'نقشه سالن و میزها', 'بیعانه رزرو'],
    menu: ['منو و دستور تهیه', 'کنترل بهای تمام‌شده منو', 'برنامه زمانی منو', 'منوی دیجیتال و QR'],
    kitchen: ['تیکت‌های آشپزخانه (KOT)', 'ایستگاه‌های آشپزخانه', 'زمان‌بندی آشپزخانه (SLA)'],
    stock: ['رسپی تولید و ثبت تولید واقعی', 'ضایعات مواد اولیه', 'انبارگردانی (شمارش فیزیکی)', 'سطح نگهداری و پیشنهاد خرید'],
    procurement: ['خرید و تأمین مواد اولیه'],
    people: ['انعام پیشخدمت‌ها', 'صندوق و شیفت کاری', 'کارکنان کافه و رستوران', 'صندوق انعام', 'کاربران، نقش‌ها و PIN مدیر'],
    reports: ['چاپگر حرارتی (ESC/POS)', 'گزارش روزانه رستوران', 'تطبیق فروش کارت‌خوان و واریزی بانک', 'داشبورد فروش روزانه', 'چک‌لیست پایان روز', 'گزارش Z پایان روز'],
    club: ['کارت هدیه', 'قیمت‌گذاری، ساعت خوش و کد تخفیف', 'باشگاه مشتریان'],
  };
  for (const [target, headings] of Object.entries(routedPanels)) {
    const workspacePage = page.locator('#restaurantSection [data-workspace-page="' + target + '"]');
    await expect(workspacePage).toBeAttached();
    for (const heading of headings) await expect(workspacePage).toContainText(heading);
  }
  await expect(page.locator('#rbTerminalForm')).toBeAttached();
  await expect(page.locator('#rbTerminalAccount')).toBeAttached();
  await expect(page.locator('#rbTerminalBank')).toBeAttached();
  await expect(page.locator('#rbTerminalBankLinks')).toBeAttached();
  await expect(page.locator('#rbTerminalFrom')).toBeAttached();
  await expect(page.locator('#rbTerminalTo')).toBeAttached();
  const moreToggle = restaurantNav.locator('[data-workspace-more-toggle]');
  await expect(moreToggle).toHaveAttribute('aria-expanded', 'false');
  await moreToggle.click();
  await expect(moreToggle).toHaveAttribute('aria-expanded', 'true');
  await expect(restaurantNav.locator('.rest-workspace-more')).toBeVisible();
  await restaurantNav.locator('[data-workspace-target="reports"]').click();
  await expect(page.locator('[data-workspace-page="reports"]')).toBeVisible();
  await expect(moreToggle).toHaveAttribute('aria-expanded', 'true');
  await restaurantNav.locator('[data-workspace-target="orders"]').click();
  await expect(page.locator('[data-workspace-page="orders"]')).toBeVisible();
  await expect(moreToggle).toHaveAttribute('aria-expanded', 'false');
  await expect(page.locator('#restaurantSection [data-workspace-page="other"]')).toHaveCount(0);
  // Every restaurant panel must declare stable routing metadata; titles are presentation only.
  const allRestaurantPanels = page.locator('#restaurantSection .rest-workspace-page .panel');
  const panelCount = await allRestaurantPanels.count();
  const pageIds = new Set();
  for (const panel of await allRestaurantPanels.all()) {
    const pageId = await panel.getAttribute('data-restaurant-page');
    const groupId = await panel.getAttribute('data-restaurant-group');
    expect(pageId, 'every panel needs a stable page identifier').toBeTruthy();
    expect(groupId, 'every panel needs an explicit group').toBeTruthy();
    expect(pageIds.has(pageId), 'page identifiers must be unique: ' + pageId).toBe(false);
    pageIds.add(pageId);
    await expect(panel.locator('xpath=ancestor::*[@data-workspace-page][1]')).toHaveAttribute('data-workspace-page', groupId);
  }
  expect(pageIds.size).toBe(panelCount);
  // A legacy renderer can append a node and assign .panel afterward. The
  // workspace observer must still give it stable, unique routing metadata.
  await page.evaluate(() => {
    const host = document.querySelector('#restaurantSection [data-workspace-page="orders"]');
    const latePanel = document.createElement('div');
    latePanel.dataset.testLatePanel = 'yes';
    host.append(latePanel);
    latePanel.className = 'panel';
  });
  const latePanel = page.locator('#restaurantSection [data-test-late-panel="yes"]');
  await expect(latePanel).toHaveAttribute('data-restaurant-page', /^restaurant-orders-panel-/);
  await expect(latePanel).toHaveAttribute('data-restaurant-group', 'orders');
  expect(pageIds.has(await latePanel.getAttribute('data-restaurant-page'))).toBe(false);
  await latePanel.evaluate(node => node.remove());
  await expect(page.locator('#restaurantSection [data-workspace-page="other"] .panel')).toHaveCount(0);

  const restaurantPanels = page.locator('#restaurantSection .rest-workspace-page .panel');
  await expect(restaurantPanels).toHaveCount(await page.locator('#restaurantSection .panel').count());
  await expect(page.locator('#dashboard')).toBeHidden();
  await expect(page.locator('.nav-link[data-target="restaurantSection"]')).toBeVisible();
  await expect(page.locator('.nav-link[data-target="accountingSection"]')).toBeHidden();

  const buttons = restaurantNav.locator('button[data-workspace-target]');
  expect(await buttons.count()).toBeGreaterThan(0);
  for (const button of await buttons.all()) {
    const target = await button.getAttribute('data-workspace-target');
    expect(target).toBeTruthy();
    if (!(await button.isVisible())) {
      await moreToggle.click();
      await expect(button).toBeVisible();
    }
    await button.click();
    await expect(page.locator('#restaurantSection [data-workspace-page="' + target + '"]')).toBeVisible();
    await expect(button).toHaveAttribute('aria-current', 'page');
  }

  await expect(page.locator('#appDrawer > .drawer-group-label:visible')).toHaveCount(0);
  await expect(page.locator('#hesabyar-restaurant-drawer-group > .drawer-group-label:visible')).toHaveCount(1);
  await expect(page.locator('#appDrawer > .drawer-group-label:visible')).toHaveCount(0);
  await expect(page.locator('#hesabyar-restaurant-drawer-group > .drawer-group-label:visible')).toHaveCount(1);
  const drawerTargets = page.locator('#hesabyar-restaurant-drawer-group button[data-workspace-target]');
  await expect(drawerTargets).toHaveCount(await buttons.count());
  const visibleDrawerLinks = page.locator('#appDrawer .nav-link:visible');
  for (const link of await visibleDrawerLinks.all()) {
    const id = await link.getAttribute('id');
    const target = await link.getAttribute('data-target');
    const workspaceTarget = await link.getAttribute('data-workspace-target');
    expect(id === 'hesabyar-industry-profile-switch' || target === 'restaurantSection' || !!workspaceTarget,
      'unexpected general navigation link is visible in restaurant mode').toBe(true);
  }
  for (const item of await drawerTargets.all()) {
    expect((await item.innerText()).trim().length, 'drawer item must have a readable Persian label').toBeGreaterThan(2);
    await expect(item.locator('.rest-nav-icon')).toHaveCount(1);
  }
  for (const item of await drawerTargets.all()) {
    const target = await item.getAttribute('data-workspace-target');
    await page.locator('#menuToggle').click();
    await expect(item).toBeVisible();
    await item.click();
    await expect(page.locator('#restaurantSection [data-workspace-page="' + target + '"]')).toBeVisible();
    await expect(restaurantNav.locator('button[data-workspace-target="' + target + '"]')).toHaveAttribute('aria-current', 'page');
  }

  await page.locator('#menuToggle').click();
  await page.locator('#hesabyar-industry-profile-switch').click();
  await expect(selector).toBeVisible();
  await selector.locator('[data-profile="general"]').click();

  await expect(page.locator('html')).toHaveAttribute('data-hesabyar-industry', 'general');
  await expect(page.locator('#dashboard')).toBeVisible();
  await expect(page.locator('#restaurantSection')).toBeHidden();
  await expect(page.locator('.nav-link[data-target="restaurantSection"]')).toBeHidden();
  await expect(page.locator('.nav-link[data-target="accountingSection"]')).toBeVisible();
  await expect(page.locator('#hesabyar-restaurant-drawer-group')).toBeHidden();
  await expect(page.locator('#hesabyar-restaurant-drawer-group .restaurant-drawer-link:visible')).toHaveCount(0);
  expect(pageErrors).toEqual([]);
});

test('restaurant operational dashboard exposes real work queues and stays within a mobile viewport', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const pageErrors = await startFinancialApp(page, { selectIndustry: false });
  const selector = page.locator('#hesabyar-industry-profile-dialog');
  await expect(selector).toBeVisible();
  await selector.locator('[data-profile="restaurant"]').click();

  const dashboard = page.locator('#restaurantSection .rest-live-dashboard');
  await expect(dashboard).toBeVisible();
  await expect(dashboard.locator('.rest-live-tasks-head')).toContainText('کارهای نیازمند رسیدگی');
  await expect(dashboard.locator('.rest-live-task-list')).toBeVisible();
  await expect(dashboard.locator('.rest-live-kpis .rest-live-kpi')).toHaveCount(6);

  const dimensions = await page.evaluate(() => ({
    viewport: document.documentElement.clientWidth,
    document: document.documentElement.scrollWidth,
    body: document.body.scrollWidth,
    nav: document.querySelector('#restWorkspaceNav')?.scrollWidth || 0,
    navClient: document.querySelector('#restWorkspaceNav')?.clientWidth || 0,
  }));
  expect(dimensions.document, 'restaurant page must not create horizontal page overflow').toBeLessThanOrEqual(dimensions.viewport);
  expect(dimensions.body, 'body must not overflow horizontally').toBeLessThanOrEqual(dimensions.viewport);
  expect(dimensions.nav, 'the workspace navigation may scroll internally on mobile').toBeGreaterThanOrEqual(dimensions.navClient);
  expect(pageErrors).toEqual([]);
});
