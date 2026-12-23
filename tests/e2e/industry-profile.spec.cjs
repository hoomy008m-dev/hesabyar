const { test, expect } = require('@playwright/test');
const { startFinancialApp } = require('./financial-workflow-helpers.cjs');

test('first-run industry choice activates a focused restaurant workspace and can be changed back', async ({ page }) => {
  const pageErrors = await startFinancialApp(page);
  await expect(page.locator('html')).toHaveAttribute('data-hesabyar-industry', 'general');

  await page.locator('#menuToggle').click();
  await page.locator('#hesabyar-industry-profile-switch').click();
  const selector = page.locator('#hesabyar-industry-profile-dialog');
  await expect(selector).toBeVisible();
  await selector.locator('[data-profile="restaurant"]').click();

  await expect(page.locator('html')).toHaveAttribute('data-hesabyar-industry', 'restaurant');
  await expect(page.locator('#restaurantSection')).toBeVisible();
  await expect(page.locator('#dashboard')).toBeHidden();
  await expect(page.locator('.nav-link[data-target="restaurantSection"]')).toBeVisible();
  await expect(page.locator('.nav-link[data-target="accountingSection"]')).toBeHidden();

  await page.locator('#menuToggle').click();
  await page.locator('#hesabyar-industry-profile-switch').click();
  await expect(selector).toBeVisible();
  await selector.locator('[data-profile="general"]').click();

  await expect(page.locator('html')).toHaveAttribute('data-hesabyar-industry', 'general');
  await expect(page.locator('#dashboard')).toBeVisible();
  await expect(page.locator('.nav-link[data-target="accountingSection"]')).toBeVisible();
  expect(pageErrors).toEqual([]);
});
