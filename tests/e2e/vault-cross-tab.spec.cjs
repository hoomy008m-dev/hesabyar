const { test, expect } = require('@playwright/test');
const { startFinancialApp } = require('./financial-workflow-helpers.cjs');

test('two tabs cannot overwrite a newer encrypted vault revision', async ({ page }) => {
  await startFinancialApp(page);
  const second = await page.context().newPage();
  await startFinancialApp(second);
  await page.evaluate(() => window.HesabyarVault.refreshLatest());

  await page.evaluate(() => {
    localStorage.setItem('hesabyar_cross_tab_probe_v1', JSON.stringify({ writer: 'first-tab' }));
    return window.HesabyarVault.flush();
  });

  await second.evaluate(() => {
    localStorage.setItem('hesabyar_cross_tab_probe_v1', JSON.stringify({ writer: 'second-tab' }));
  });
  const conflict = await second.evaluate(async () => {
    try {
      await window.HesabyarVault.flush();
      return '';
    } catch (error) {
      return String(error.message || error);
    }
  });
  expect(conflict).toContain('تعارض نوشتن هم‌زمان');

  const verification = await page.context().newPage();
  await startFinancialApp(verification);
  const persisted = await verification.evaluate(() => JSON.parse(localStorage.getItem('hesabyar_cross_tab_probe_v1') || 'null'));
  expect(persisted).toEqual({ writer: 'first-tab' });
});


test('a shared encrypted draft can commit only once across two independent tabs', async ({ page }) => {
  await startFinancialApp(page);
  const second = await page.context().newPage();
  await startFinancialApp(second);
  await page.evaluate(() => window.HesabyarVault.refreshLatest());
  const options = {
    draftId: 'draft-shared-20261222-01',
    operation: 'invoice',
    requestKey: 'invoice:shared-draft-20261222-01',
    requestHash: JSON.stringify({ partyId: 'customer-1', amount: 125000, date: '1405/09/24' }),
    collectionKey: 'hesabyar_business_invoices_v1'
  };
  const execute = currentPage => currentPage.evaluate(async input => {
    return window.HesabyarVault.withSharedBusinessOperation(input, async () => {
      const key = input.collectionKey;
      const rows = JSON.parse(localStorage.getItem(key) || '[]');
      const row = { id: 'shared-invoice-0001', requestKey: input.requestKey, requestHash: input.requestHash };
      rows.push(row);
      localStorage.setItem(key, JSON.stringify(rows));
      await window.HesabyarVault.flush();
      return row;
    });
  }, options);
  const results = await Promise.all([execute(page), execute(second)]);
  expect(results.map(x => x.result.id)).toEqual(['shared-invoice-0001', 'shared-invoice-0001']);
  expect(results.filter(x => x.recovered === false)).toHaveLength(1);
  expect(results.filter(x => x.recovered === true)).toHaveLength(1);
  const verification = await page.context().newPage();
  await startFinancialApp(verification);
  const persisted = await verification.evaluate(() => JSON.parse(localStorage.getItem('hesabyar_business_invoices_v1') || '[]'));
  expect(persisted.filter(x => x.requestKey === options.requestKey)).toHaveLength(1);
});

test('a retry recovers a document flushed before the operation registry was finalized', async ({ page }) => {
  await startFinancialApp(page);
  const options = {
    draftId: 'draft-crash-20261222-01',
    operation: 'invoice',
    requestKey: 'invoice:crash-recovery-20261222-01',
    requestHash: JSON.stringify({ partyId: 'customer-2', amount: 75000 }),
    collectionKey: 'hesabyar_business_invoices_v1'
  };
  const failed = await page.evaluate(async input => {
    try {
      await window.HesabyarVault.withSharedBusinessOperation(input, async () => {
        const rows = JSON.parse(localStorage.getItem(input.collectionKey) || '[]');
        rows.push({ id: 'crash-recovered-invoice', requestKey: input.requestKey, requestHash: input.requestHash });
        localStorage.setItem(input.collectionKey, JSON.stringify(rows));
        await window.HesabyarVault.flush();
        throw new Error('simulated interruption after durable document flush');
      });
      return '';
    } catch (error) { return String(error.message || error); }
  }, options);
  expect(failed).toContain('simulated interruption');
  await page.reload({ waitUntil: 'domcontentloaded' });
  await expect(page.locator('#quickAdd')).toBeVisible({ timeout: 45000 });
  await expect.poll(() => page.evaluate(() => !!window.HesabyarVault?.enabled), { timeout: 45000 }).toBe(true);
  const recovered = await page.evaluate(async input => {
    window.__sharedRetryExecuted = false;
    return window.HesabyarVault.withSharedBusinessOperation(input, async () => {
      window.__sharedRetryExecuted = true;
      throw new Error('duplicate execution must not happen');
    });
  }, options);
  expect(recovered.recovered).toBe(true);
  expect(recovered.result.id).toBe('crash-recovered-invoice');
  expect(await page.evaluate(() => window.__sharedRetryExecuted)).toBe(false);
});

test('different shared draft IDs allow two legitimate identical business payloads', async ({ page }) => {
  await startFinancialApp(page);
  const create = async (draftId, requestId) => page.evaluate(async input => {
    const options = {
      draftId: input.draftId,
      operation: 'invoice',
      requestKey: 'invoice:' + input.requestId,
      requestHash: JSON.stringify({ partyId: 'same-customer', amount: 99000 }),
      collectionKey: 'hesabyar_business_invoices_v1'
    };
    return window.HesabyarVault.withSharedBusinessOperation(options, async () => {
      const rows = JSON.parse(localStorage.getItem(options.collectionKey) || '[]');
      const row = { id: input.requestId, requestKey: options.requestKey, requestHash: options.requestHash };
      rows.push(row);
      localStorage.setItem(options.collectionKey, JSON.stringify(rows));
      await window.HesabyarVault.flush();
      return row;
    });
  }, { draftId, requestId });
  await create('draft-independent-01', 'independent-invoice-01');
  await create('draft-independent-02', 'independent-invoice-02');
  const rows = await page.evaluate(() => JSON.parse(localStorage.getItem('hesabyar_business_invoices_v1') || '[]'));
  expect(rows.filter(x => x.requestKey.startsWith('invoice:independent-invoice-'))).toHaveLength(2);
});


test('a stale tab fails closed instead of posting against an outdated financial snapshot', async ({ page }) => {
  await startFinancialApp(page);
  const second = await page.context().newPage();
  await startFinancialApp(second);
  await page.evaluate(() => window.HesabyarVault.refreshLatest());
  await page.evaluate(async () => {
    localStorage.setItem('hesabyar_shared_operation_stale_probe_v1', JSON.stringify({ revision: 'newer' }));
    await window.HesabyarVault.flush();
  });
  const result = await second.evaluate(async () => {
    window.__staleOperationExecuted = false;
    try {
      await window.HesabyarVault.withSharedBusinessOperation({
        draftId: 'draft-stale-20261222',
        operation: 'invoice',
        requestKey: 'invoice:stale-tab-20261222',
        requestHash: JSON.stringify({ amount: 5000 }),
        collectionKey: 'hesabyar_business_invoices_v1'
      }, async () => {
        window.__staleOperationExecuted = true;
        return {};
      });
      return '';
    } catch (error) { return String(error.message || error); }
  });
  expect(result).toContain('عقب‌تر');
  expect(await second.evaluate(() => window.__staleOperationExecuted)).toBe(false);
});
