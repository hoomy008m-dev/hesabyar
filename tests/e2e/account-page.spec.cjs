const { test, expect } = require('@playwright/test');

test('account page exposes registration, login and graceful unconfigured state', async ({ page }) => {
  await page.goto('/account.html');
  await expect(page).toHaveTitle(/حساب کاربری/);
  await expect(page.locator('#accountStatus')).toContainText('پیکربندی نشده');
  await expect(page.locator('#signInForm')).toBeVisible();
  await page.locator('[data-tab="signup"]').click();
  await expect(page.locator('#signUpForm')).toBeVisible();
  await expect(page.locator('#signInForm')).toBeHidden();
  await page.locator('[data-tab="login"]').click();
  await expect(page.locator('#signInForm')).toBeVisible();
  await expect(page.locator('#signUpForm')).toBeHidden();
});
