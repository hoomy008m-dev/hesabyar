const { test, expect } = require('@playwright/test');
const { startFinancialApp, openSection, answerInput, acceptConfirmation } = require('./financial-workflow-helpers.cjs');

test('non-cash assets, long-term liabilities and dynamic finance pages survive encrypted reload', async ({ page }) => {
  const pageErrors = [];
  await page.addInitScript(() => {
    const startupPrompts = [
      'Hesabyar-E2E-Vault-2026!',
      'Hesabyar-E2E-Vault-2026!',
      'Hesabyar-E2E-Backup-2026!',
      'Hesabyar-E2E-Backup-2026!'
    ];
    window.prompt = () => startupPrompts.shift() || 'Hesabyar-E2E-Backup-2026!';
    window.confirm = () => true;
    window.alert = () => {};
  });
  page.on('pageerror', error => pageErrors.push(error.message));

  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await expect(page.locator('#quickAdd')).toBeVisible({ timeout: 45000 });
  await expect.poll(() => page.evaluate(() => !!window.HesabyarVault?.enabled), { timeout: 45000 }).toBe(true);

  await page.locator('#menuToggle').click();
  await page.locator('#appDrawer [data-target="assetsSection"]').click();
  await page.locator('#assetTitle').fill('E2E دارایی غیرنقدی');
  await page.locator('#assetValue').fill('750000');
  await page.locator('#assetNote').fill('ثبت آزمون کیفیت');
  await page.locator('#assetForm button[type="submit"]').click();
  await expect(page.locator('#assetList')).toContainText('E2E دارایی غیرنقدی');

  await page.locator('#liabilityTitle').fill('E2E بدهی بلندمدت');
  await page.locator('#liabilityValue').fill('150000');
  await page.locator('#liabilityForm button[type="submit"]').click();
  await expect(page.locator('#liabilityList')).toContainText('E2E بدهی بلندمدت');

  await page.evaluate(() => window.HesabyarVault.flush());
  await page.reload({ waitUntil: 'domcontentloaded' });
  await expect(page.locator('#quickAdd')).toBeVisible({ timeout: 45000 });
  await expect.poll(() => page.evaluate(() => !!window.HesabyarVault?.enabled), { timeout: 45000 }).toBe(true);

  await page.locator('#menuToggle').click();
  await page.locator('#appDrawer [data-target="assetsSection"]').click();
  await expect(page.locator('#assetList')).toContainText('E2E دارایی غیرنقدی');
  await expect(page.locator('#liabilityList')).toContainText('E2E بدهی بلندمدت');

  await page.locator('#menuToggle').click();
  await page.locator('#appDrawer [data-target="financialCalendarSection"]').click();
  await expect(page.locator('#calMonthTitle')).not.toBeEmpty();
  await expect(page.locator('#calDays [data-cal-date]').first()).toBeVisible();

  await page.locator('#menuToggle').click();
  await page.locator('#appDrawer [data-target="financialIntelligenceSection"]').click();
  await expect(page.locator('#fiTitle')).toBeVisible();
  await expect(page.locator('#fiQuestion')).toBeVisible();
  expect(pageErrors, 'finance pages must not cause runtime errors').toEqual([]);
});


test('assets and long-term liabilities can reach zero without deleting their history', async ({ page }) => {
  const pageErrors = await startFinancialApp(page);
  await openSection(page, 'assetsSection');

  await page.locator('#assetTitle').fill('E2E دارایی صفرشونده');
  await page.locator('#assetValue').fill('1000');
  await page.locator('#assetForm button[type="submit"]').click();
  await expect(page.locator('#assetList')).toContainText('E2E دارایی صفرشونده');

  await page.locator('#liabilityTitle').fill('E2E بدهی صفرشونده');
  await page.locator('#liabilityValue').fill('500');
  await page.locator('#liabilityForm button[type="submit"]').click();
  await expect(page.locator('#liabilityList')).toContainText('E2E بدهی صفرشونده');

  const answerInput = async value => {
    const dialog = page.locator('#hesabyarInputDialog');
    await expect(dialog).toBeVisible();
    await dialog.locator('.app-input-control').fill(String(value));
    await dialog.locator('.app-input-accept').click();
  };

  await page.locator('#assetList [data-aedit]').click();
  await answerInput('E2E دارایی صفرشونده');
  await answerInput('0');

  await page.locator('#liabilityList [data-ledit]').click();
  await answerInput('E2E بدهی صفرشونده');
  await answerInput('0');
  await expect(page.locator('#liabilityList [data-lhistory]')).toHaveCount(1);
  await expect(page.locator('#assetList [data-ahistory]')).toHaveCount(1);
  await expect(page.locator('#assetList [data-adel], #liabilityList [data-ldel]')).toHaveCount(0);

  const state = await page.evaluate(() => ({
    assets: JSON.parse(localStorage.getItem('hesabyar_assets_v1') || '[]'),
    liabilities: JSON.parse(localStorage.getItem('hesabyar_liabilities_v1') || '[]'),
    journal: JSON.parse(localStorage.getItem('hesabyar_journal_entries_v1') || '[]')
  }));
  expect(state.assets[0].value).toBe(0);
  expect(state.assets[0].history.at(-1).value).toBe(0);
  expect(state.liabilities[0].value).toBe(0);
  expect(state.liabilities[0].history.at(-1).value).toBe(0);
  expect(state.journal.some(entry => String(entry.sourceKey || '').startsWith('asset-adjust:'))).toBe(true);
  expect(state.journal.some(entry => String(entry.sourceKey || '').startsWith('liability-adjust:'))).toBe(true);

  await page.evaluate(() => window.HesabyarVault.flush());
  await page.reload({ waitUntil: 'domcontentloaded' });
  await expect(page.locator('#quickAdd')).toBeVisible({ timeout: 45000 });
  await expect.poll(() => page.evaluate(() => !!window.HesabyarVault?.enabled), { timeout: 45000 }).toBe(true);
  await page.locator('#menuToggle').click();
  await page.locator('#appDrawer [data-target="assetsSection"]').click();
  await expect(page.locator('#assetList')).toContainText('E2E دارایی صفرشونده');
  await expect(page.locator('#liabilityList')).toContainText('E2E بدهی صفرشونده');
  expect(pageErrors, 'zero-balance lifecycle must not create runtime errors').toEqual([]);
});


test('straight-line asset depreciation posts balanced monthly vouchers and respects salvage value', async ({ page }) => {
  await page.clock.install({ time: new Date('2025-04-30T12:00:00') });
  const pageErrors = await startFinancialApp(page);
  await openSection(page, 'assetsSection');

  await page.locator('#assetTitle').fill('E2E دارایی مستهلک‌شونده');
  await page.locator('#assetValue').fill('1000');
  await page.locator('#assetLifeMonths').fill('3');
  await page.locator('#assetSalvageValue').fill('');
  await page.locator('#assetSalvageValue').pressSequentially('100');
  await page.locator('#assetForm button[type="submit"]').click();
  await expect(page.locator('#assetList')).toContainText('E2E دارایی مستهلک‌شونده');

  await page.clock.setFixedTime(new Date('2025-05-31T12:00:00'));
  await page.evaluate(() => window.HesabyarVault.flush());
  await page.reload({ waitUntil: 'domcontentloaded' });
  await expect(page.locator('#quickAdd')).toBeVisible({ timeout: 45000 });
  await expect.poll(() => page.evaluate(() => !!window.HesabyarVault?.enabled), { timeout: 45000 }).toBe(true);
  // Opening the assets workspace runs the accounting reconciliation for the current period.
  await openSection(page, 'assetsSection');
  await page.evaluate(() => window.HesabyarVault.flush());

  const result = await page.evaluate(() => {
    const journal = JSON.parse(localStorage.getItem('hesabyar_journal_entries_v1') || '[]');
    const chart = JSON.parse(localStorage.getItem('hesabyar_chart_accounts_v1') || '[]');
    const rows = journal.filter(x => String(x.sourceKey || '').startsWith('asset-depreciation:'));
    return {
      rows,
      expense: chart.find(x => x.code === '5201'),
      accumulated: chart.find(x => x.code === '1291')
    };
  });

  expect(result.rows).toHaveLength(2);
  expect(result.rows.map(x => x.date)).toEqual(['2025-04-30', '2025-05-31']);
  for (const voucher of result.rows) {
    expect(voucher.lines).toEqual([
      { accountCode: '5201', debit: 300, credit: 0 },
      { accountCode: '1291', debit: 0, credit: 300 }
    ]);
    expect(voucher.lines.reduce((sum, line) => sum + line.debit, 0))
      .toBe(voucher.lines.reduce((sum, line) => sum + line.credit, 0));
  }
  expect(result.expense?.type).toBe('expense');
  expect(result.accumulated?.type).toBe('asset');
  expect(pageErrors, 'depreciation must not cause runtime errors').toEqual([]);
});


test('fixed asset disposal stops future depreciation and posts proceeds, accumulated depreciation and gain/loss once', async ({ page }) => {
  await page.clock.install({ time: new Date('2025-04-30T12:00:00') });
  const pageErrors = await startFinancialApp(page);
  await page.evaluate(() => { window.__testAlerts = []; window.alert = message => window.__testAlerts.push(String(message)); });
  await openSection(page, 'assetsSection');
  await page.locator('#assetTitle').fill('E2E دارایی واگذارشدنی');
  await page.locator('#assetValue').fill('1000');
  await page.locator('#assetLifeMonths').fill('3');
  await page.locator('#assetSalvageValue').fill('');
  await page.locator('#assetSalvageValue').pressSequentially('100');
  await page.locator('#assetForm button[type="submit"]').click();
  try {
    await expect(page.locator('#assetList')).toContainText('E2E دارایی واگذارشدنی');
  } catch (error) {
    const alerts = await page.evaluate(() => window.__testAlerts || []);
    throw new Error('Asset creation did not complete. Alerts: ' + alerts.join(' | ') + ' · ' + error.message);
  }
  const beforeFlush = await page.evaluate(() => JSON.parse(localStorage.getItem('hesabyar_assets_v1') || '[]'));
  expect(beforeFlush.some(asset => asset.title === 'E2E دارایی واگذارشدنی'), 'asset must exist in the active vault state before flush').toBe(true);
  await page.clock.setFixedTime(new Date('2025-05-31T12:00:00'));
  await page.evaluate(() => window.HesabyarVault.flush());
  const afterFlush = await page.evaluate(() => JSON.parse(localStorage.getItem('hesabyar_assets_v1') || '[]'));
  expect(afterFlush.some(asset => asset.title === 'E2E دارایی واگذارشدنی'), 'asset must remain in the active vault state after flush').toBe(true);
  await page.reload({ waitUntil: 'domcontentloaded' });
  await expect(page.locator('#quickAdd')).toBeVisible({ timeout: 45000 });
  await expect.poll(() => page.evaluate(() => !!window.HesabyarVault?.enabled), { timeout: 45000 }).toBe(true);
  await openSection(page, 'assetsSection');
  await page.locator('[data-adispose]').click();
  await answerInput(page, '500');
  await answerInput(page, 'نقدی');
  await acceptConfirmation(page);
  await expect(page.locator('#assetList')).toContainText('واگذار شده');
  const result = await page.evaluate(() => {
    const journal = JSON.parse(localStorage.getItem('hesabyar_journal_entries_v1') || '[]');
    const assets = JSON.parse(localStorage.getItem('hesabyar_assets_v1') || '[]');
    return { asset: assets[0], depreciation: journal.filter(x => String(x.sourceKey || '').startsWith('asset-depreciation:')), disposal: journal.filter(x => String(x.sourceKey || '').startsWith('asset-disposal:')) };
  });
  expect(result.asset.disposal.proceeds).toBe(500);
  expect(result.depreciation).toHaveLength(2);
  expect(result.disposal).toHaveLength(1);
  const voucher = result.disposal[0];
  expect(voucher.lines.reduce((sum, line) => sum + line.debit, 0)).toBe(1100);
  expect(voucher.lines.reduce((sum, line) => sum + line.credit, 0)).toBe(1100);
  expect(voucher.lines.some(line => line.debit === 500)).toBe(true);
  expect(voucher.lines.some(line => line.credit === 100)).toBe(true);
  expect(pageErrors).toEqual([]);
});
