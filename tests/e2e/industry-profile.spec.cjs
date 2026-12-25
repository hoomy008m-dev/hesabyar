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

  // The current workspace navigation is a real panel-jump menu, not a tab/page shell.
  const restaurantNav = page.locator('#restaurantWorkspaceNav');
  await expect(restaurantNav).toBeVisible();
  const buttons = restaurantNav.locator('.restaurant-workspace-link');
  expect(await buttons.count()).toBeGreaterThan(0);
  for (const button of await buttons.all()) {
    const target = await button.getAttribute('data-panel');
    expect(target).toBeTruthy();
    await expect(page.locator('#restaurantSection #' + target)).toHaveCount(1);
    await button.click();
    await expect(button).toHaveClass(/active/);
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
