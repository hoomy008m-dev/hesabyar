const { test, expect } = require('@playwright/test');

test('monthly budget reflects current-month expenses and can be replaced and deleted', async ({ page }) => {
  const errors = [];
  await page.addInitScript(() => {
    const prompts = ['Hesabyar-Budget-Vault-2026!', 'Hesabyar-Budget-Vault-2026!', 'Hesabyar-Budget-Backup-2026!', 'Hesabyar-Budget-Backup-2026!'];
    window.prompt = () => prompts.shift() || 'Hesabyar-Budget-Backup-2026!';
    window.confirm = () => true;
  });
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await expect(page.locator('#quickAdd')).toBeVisible({ timeout: 45000 });
  await expect.poll(() => page.evaluate(() => !!window.HesabyarVault?.enabled), { timeout: 45000 }).toBe(true);

  await page.locator('#quickAdd').click();
  await page.locator('#type').selectOption('expense');
  const category = await page.locator('#category').inputValue();
  await page.locator('#amount').fill('80000');
  await page.locator('#note').fill('E2E هزینه بودجه ماهانه');
  await page.locator('#txForm button[type="submit"]').click();
  await expect(page.locator('#registrationTxList')).toContainText('E2E هزینه بودجه ماهانه');

  await page.locator('#menuToggle').click();
  await page.locator('#appDrawer [data-target="budgetsSection"]').click();
  await page.locator('#budgetCategory').selectOption(category);
  await page.locator('#budgetAmount').fill('200000');
  await page.locator('#budgetForm button[type="submit"]').click();
  await expect(page.locator('#budgetList')).toContainText('مصرف');
  const normalizeDigits = value => value.replace(/[۰-۹]/g, digit => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(digit))).replace(/[٬,]/g, '');
  const budgetText = () => page.locator('#budgetList').innerText().then(normalizeDigits);
  await expect.poll(budgetText).toMatch(/80000/);
  await expect.poll(budgetText).toMatch(/200000/);

  await page.locator('#budgetAmount').fill('300000');
  await page.locator('#budgetForm button[type="submit"]').click();
  await expect.poll(budgetText).toMatch(/300000/);
  await expect.poll(budgetText).not.toMatch(/200000/);

  await page.locator('#budgetList [data-budget]').click();
  await expect(page.locator('#budgetList')).toContainText('برای این ماه هنوز بودجه‌ای تعیین نشده');
  expect(errors, 'budget lifecycle must not cause runtime errors').toEqual([]);
});
