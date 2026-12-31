const fs = require('node:fs');
const { test, expect } = require('@playwright/test');
const { startFinancialApp, openRestaurantWorkspace } = require('./financial-workflow-helpers.cjs');

const csvFile = (name, text) => ({ name, mimeType: 'text/csv', buffer: Buffer.from('\ufeff' + text, 'utf8') });

const customersWithError = [
  'نام مشتری *,تلفن,کد ملی,نشانی',
  'مشتری ورود یک,09121112233,,تهران',
  ',09121112244,,ردیف بدون نام',
  'مشتری ورود دو,09121112255,,اصفهان'
].join('\n');

const customersValid = [
  'نام مشتری *,تلفن,کد ملی,نشانی',
  'مشتری ورود یک,09121112233,,تهران',
  'مشتری ورود دو,09121112255,,اصفهان'
].join('\n');

async function partyNames(page) {
  return page.evaluate(() => {
    const b = window.HesabyarBusiness;
    const preview = b.previewDataImport('customers', [['نام مشتری *', 'تلفن'], ['مشتری ورود یک', '09121112233'], ['مشتری ورود دو', '09121112255']]);
    return preview.rows.map(r => r.status);
  });
}

test('data import: template download, preview with row errors, commit and duplicate re-import', async ({ page }) => {
  const pageErrors = await startFinancialApp(page);
  await openRestaurantWorkspace(page);
  const panel = page.locator('#diPanel');
  await expect(panel).toBeVisible();
  await expect(panel).toHaveAttribute('data-restaurant-group', 'setup');
  await expect(page.locator('[data-workspace-page="setup"] #diPanel')).toHaveCount(1);
  await page.locator('#diEntity').selectOption('customers');

  // Template download carries the entity's headers with required columns starred.
  const [download] = await Promise.all([page.waitForEvent('download'), page.locator('#diTemplate').click()]);
  expect(download.suggestedFilename()).toBe('hesabyar-import-customers.csv');
  const template = fs.readFileSync(await download.path(), 'utf8');
  expect(template).toContain('نام مشتری *');
  expect(template).toContain('تلفن');

  // A file with an invalid row previews every row, flags the error and blocks commit.
  await page.locator('#diFile').setInputFiles(csvFile('customers-bad.csv', customersWithError));
  await expect(page.locator('#diSummary')).toContainText('customers-bad.csv');
  await expect(page.locator('#diTable tbody tr')).toHaveCount(3);
  await expect(page.locator('#diTable tbody tr.di-err')).toHaveCount(1);
  await expect(page.locator('#diFileErrors')).toContainText('ثبت انجام نمی‌شود');
  await expect(page.locator('#diCommit')).toBeDisabled();
  expect(await partyNames(page)).toEqual(['new', 'new']);

  // A corrected file commits all rows at once.
  await page.locator('#diFile').setInputFiles(csvFile('customers.csv', customersValid));
  await expect(page.locator('#diTable tbody tr.di-new')).toHaveCount(2);
  await expect(page.locator('#diCommit')).toBeEnabled();
  await page.locator('#diCommit').click();
  await expect(page.locator('#diResult')).toContainText('مشتریان');
  await expect(page.locator('#diResult')).toContainText('۲ ردیف جدید');
  await expect(page.locator('#diTable')).toHaveCount(0);
  await expect(page.locator('#diCommit')).toBeDisabled();
  expect(await partyNames(page)).toEqual(['duplicate', 'duplicate']);

  // Re-importing the same file finds duplicates; skip mode leaves nothing to write.
  await page.locator('#diFile').setInputFiles(csvFile('customers-again.csv', customersValid));
  await expect(page.locator('#diTable tbody tr.di-dup')).toHaveCount(2);
  await expect(page.locator('#diCommit')).toBeDisabled();
  await expect(page.locator('#diCommit')).toHaveText('ردیفی برای ثبت نیست');
  // Update mode turns the duplicates into updates without creating new parties.
  await page.locator('#diMode').selectOption('update');
  await expect(page.locator('#diCommit')).toBeEnabled();
  await page.locator('#diCommit').click();
  await expect(page.locator('#diResult')).toContainText('۰ ردیف جدید');
  await expect(page.locator('#diResult')).toContainText('۲ به‌روزرسانی');
  expect(await partyNames(page)).toEqual(['duplicate', 'duplicate']);
  expect(pageErrors, 'browser runtime errors').toEqual([]);
});

test('data import: commit button ignores a second click while the durable write is pending', async ({ page }) => {
  const pageErrors = await startFinancialApp(page);
  await openRestaurantWorkspace(page);
  await page.locator('#diEntity').selectOption('customers');
  await page.locator('#diFile').setInputFiles(csvFile('customers.csv', customersValid));
  await expect(page.locator('#diCommit')).toBeEnabled();
  await page.evaluate(() => {
    const b = window.HesabyarBusiness;
    const original = b.importData;
    let calls = 0;
    b.importData = (...args) => { calls++; return original(...args); };
    window.__diImportCalls = () => calls;
    // Hold every durable flush until released, then let later flushes through normally.
    const originalFlush = window.HesabyarVault.flush.bind(window.HesabyarVault);
    let held = true; const waiting = [];
    window.__diReleaseFlush = () => { held = false; waiting.splice(0).forEach(resolve => resolve()); };
    window.HesabyarVault.flush = (...args) => held ? new Promise(resolve => waiting.push(resolve)).then(() => originalFlush(...args)) : originalFlush(...args);
  });
  const commit = page.locator('#diCommit');
  await commit.evaluate(el => { el.click(); el.click(); });
  await expect.poll(() => page.evaluate(() => window.__diImportCalls())).toBe(1);
  await expect(commit).toHaveAttribute('aria-busy', 'true');
  await expect(page.locator('#diPanel')).toHaveAttribute('aria-busy', 'true');
  await expect(commit).toBeDisabled();
  await page.evaluate(() => window.__diReleaseFlush());
  await expect(commit).not.toHaveAttribute('aria-busy', 'true');
  await expect(page.locator('#diPanel')).not.toHaveAttribute('aria-busy', 'true');
  await expect(page.locator('#diResult')).toContainText('۲ ردیف جدید');
  expect(pageErrors, 'browser runtime errors').toEqual([]);
});

test('mobile layout: data import panel fits the phone viewport and keeps 44px touch targets', async ({ page }) => {
  const pageErrors = await startFinancialApp(page);
  await openRestaurantWorkspace(page);
  await page.locator('#diEntity').selectOption('customers');
  await page.locator('#diFile').setInputFiles(csvFile('customers-bad.csv', customersWithError));
  await expect(page.locator('#diTable tbody tr')).toHaveCount(3);
  const metrics = await page.evaluate(() => {
    const vw = document.documentElement.clientWidth;
    const panel = document.getElementById('diPanel').getBoundingClientRect();
    const controls = ['diEntity', 'diMode', 'diTemplate', 'diFile', 'diCommit'].map(id => {
      const r = document.getElementById(id).getBoundingClientRect();
      return { id, height: r.height, left: r.left, right: r.right };
    });
    return { vw, scrollWidth: document.documentElement.scrollWidth, panelLeft: panel.left, panelRight: panel.right, controls };
  });
  expect(metrics.scrollWidth, 'no horizontal page overflow').toBeLessThanOrEqual(metrics.vw + 1);
  expect(metrics.panelLeft).toBeGreaterThanOrEqual(-1);
  expect(metrics.panelRight).toBeLessThanOrEqual(metrics.vw + 1);
  for (const c of metrics.controls) {
    expect(c.height, c.id + ' touch target').toBeGreaterThanOrEqual(44);
    expect(c.left, c.id + ' inside viewport').toBeGreaterThanOrEqual(-1);
    expect(c.right, c.id + ' inside viewport').toBeLessThanOrEqual(metrics.vw + 1);
  }
  // Wide preview tables scroll inside their own wrapper instead of the page.
  const wrap = await page.locator('.di-table-wrap').evaluate(el => ({ overflowX: getComputedStyle(el).overflowX, width: el.getBoundingClientRect().width }));
  expect(['auto', 'scroll']).toContain(wrap.overflowX);
  expect(wrap.width).toBeLessThanOrEqual(metrics.vw);
  expect(pageErrors, 'browser runtime errors').toEqual([]);
});
