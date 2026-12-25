const { test, expect } = require('@playwright/test');
const { startFinancialApp } = require('./financial-workflow-helpers.cjs');

test('first-run industry choice activates a focused restaurant workspace and can be changed back', async ({ page }) => {
  const pageErrors = await startFinancialApp(page, { selectIndustry: false });
  const selector = page.locator('#hesabyar-industry-profile-dialog');
  await expect(selector).toBeVisible();
  await selector.locator('[data-profile="restaurant"]').click();

  await expect(page.locator('html')).toHaveAttribute('data-hesabyar-industry', 'restaurant');
  await expect(page.locator('#restaurantSection')).toBeVisible();
  await expect(page.locator('#dashboard')).toBeHidden();
  await expect(page.locator('.nav-link[data-target="restaurantSection"]')).toBeVisible();
  await expect(page.locator('.nav-link[data-target="accountingSection"]')).toBeHidden();
  const restaurantNav = page.locator('#restWorkspaceNav');
  await expect(restaurantNav).toBeVisible();
  await expect(restaurantNav).toContainText('سالن و رزرو');
  await expect(restaurantNav).toContainText('گزارش و چاپ');
  await expect(restaurantNav.locator('[data-workspace-target="menu"]')).toBeVisible();
  await restaurantNav.locator('[data-workspace-target="menu"]').click();
  await expect(page.locator('#restaurantSection [data-workspace-page="menu"]')).toBeVisible();
  await expect(page.locator('#restaurantSection [data-workspace-page="menu"]')).toContainText('منو و رسپی');
  // Exercise every rendered navigation destination, not just the menu tab.
  for (const button of await navButtons.all()) {
    const target = await button.getAttribute('data-workspace-target');
    await button.click();
    await expect(page.locator('#restaurantSection [data-workspace-page="' + target + '"]')).toBeVisible();
    await expect(button).toHaveAttribute('aria-current', 'page');
  }

  await page.locator('#menuToggle').click();
  await page.locator('#hesabyar-industry-profile-switch').click();
  await expect(selector).toBeVisible();
  await selector.locator('[data-profile="general"]').click();

  await expect(page.locator('html')).toHaveAttribute('data-hesabyar-industry', 'general');
  await expect(page.locator('#dashboard')).toBeVisible();
  await expect(page.locator('.nav-link[data-target="accountingSection"]')).toBeVisible();
  await expect(page.locator('.nav-link[data-target="restaurantSection"]')).toBeHidden();
  await expect(page.locator('#restaurantSection')).toBeHidden();
  expect(pageErrors).toEqual([]);
});
