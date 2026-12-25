const { test, expect } = require('@playwright/test');
const { startFinancialApp } = require('./financial-workflow-helpers.cjs');

async function collectHorizontalOverflow(page) {
  return page.evaluate(() => {
    const width = document.documentElement.clientWidth;
    return [...document.querySelectorAll('body *')].filter(node => {
      const style = getComputedStyle(node);
      if (style.position === 'fixed' || style.position === 'absolute' || style.display === 'none' || node.hidden) return false;
      // Closed drawers and other inert/aria-hidden overlays may sit off-canvas by design.
      if (node.closest('[inert], [aria-hidden="true"]')) return false;
      // Children of a horizontal scroller may extend beyond the viewport by design;
      // the scroller itself is still measured so a genuinely oversized nav is caught.
      for (let ancestor = node.parentElement; ancestor; ancestor = ancestor.parentElement) {
        const ancestorStyle = getComputedStyle(ancestor);
        if (/(auto|scroll)/.test(ancestorStyle.overflowX) && ancestor.scrollWidth > ancestor.clientWidth + 1) return false;
      }
      const rect = node.getBoundingClientRect();
      return rect.width > 0 && (rect.left < -1 || rect.right > width + 1);
    }).slice(0, 20).map(node => ({
      tag: node.tagName.toLowerCase(),
      id: node.id || '',
      className: typeof node.className === 'string' ? node.className.slice(0, 100) : '',
      left: Math.round(node.getBoundingClientRect().left),
      right: Math.round(node.getBoundingClientRect().right),
      width: Math.round(node.getBoundingClientRect().width)
    }));
  });
}

test('mobile layout: general and restaurant workspaces stay inside a 375px viewport', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  const pageErrors = await startFinancialApp(page, { selectIndustry: false });

  const generalOverflow = await collectHorizontalOverflow(page);
  expect(generalOverflow, 'general workspace elements must not overflow the mobile viewport').toEqual([]);

  const selector = page.locator('#hesabyar-industry-profile-dialog');
  await expect(selector).toBeVisible();
  await selector.locator('[data-profile="restaurant"]').click();
  await expect(page.locator('#restWorkspaceNav')).toBeVisible();

  const restaurantOverflow = await collectHorizontalOverflow(page);
  expect(restaurantOverflow, 'restaurant workspace elements must not overflow the mobile viewport').toEqual([]);

  const duplicateIds = await page.evaluate(() => {
    const ids = [...document.querySelectorAll('[id]')].map(node => node.id);
    return [...new Set(ids.filter((id, index) => ids.indexOf(id) !== index))];
  });
  expect(duplicateIds, 'the rendered workspace must not contain duplicate element IDs').toEqual([]);
  expect(pageErrors).toEqual([]);
});
