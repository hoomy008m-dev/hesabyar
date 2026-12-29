const { test, expect } = require('@playwright/test');
const { startFinancialApp } = require('./financial-workflow-helpers.cjs');

test('security lock remains scrollable and reachable on a short mobile viewport', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 320 });
  const pageErrors = await startFinancialApp(page);
  const lock = page.locator('#securityLock');
  await page.evaluate(() => { document.getElementById('securityLock').hidden = false; });
  await expect(lock).toBeVisible();

  const metrics = await lock.evaluate(element => {
    const card = element.querySelector('.lock-card');
    const style = getComputedStyle(element);
    element.scrollTop = element.scrollHeight;
    return {
      overflowY: style.overflowY,
      clientHeight: element.clientHeight,
      scrollHeight: element.scrollHeight,
      scrollTop: element.scrollTop,
      cardTop: card.getBoundingClientRect().top,
      cardBottom: card.getBoundingClientRect().bottom
    };
  });

  expect(metrics.overflowY).toBe('auto');
  expect(metrics.scrollHeight).toBeGreaterThan(metrics.clientHeight);
  expect(metrics.scrollTop).toBeGreaterThan(0);
  expect(pageErrors).toEqual([]);
});
