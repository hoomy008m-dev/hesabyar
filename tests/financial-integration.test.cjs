'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const read = file => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');

test('vault loader resolves financial dependencies before their consumers', () => {
  const loader = read('vault-bootstrap.js');
  const ordered = [
    "loadScript('./error-boundary.js')",
    "loadScript('./domain/money.js')",
    "loadScript('./csv-crypto.js')",
    "loadScript('./crypto-backup.js')",
    "loadScript('./csv-export-ui.js')",
    "loadScript('./app-core.js')",
    "loadScript('./financial-reports.js')",
    "loadScript('./financial-reports-ui.js')",
    'window.HesabyarReportsUI?.install()',
    "loadScript('./business-operations.js')",
    "loadScript('./financial-statements.js')",
    'window.HesabyarFinancialStatements?.install()'
  ];
  const positions = ordered.map(token => loader.indexOf(token));
  assert.ok(positions.every(position => position >= 0), 'all financial modules must be loaded');
  assert.deepEqual(positions, [...positions].sort((a, b) => a - b), 'dependencies must load before consumers');
});

test('financial and business CSV exports use the encrypted shared exporter', () => {
  const core = read('app-core.js');
  const business = read('business-operations.js');
  assert.match(core, /HesabyarCsvExport\.exportRows\(data,'hesabyar-report'\)/);
  assert.match(core, /HesabyarCsvExport\.exportRows\(data,'hesabyar-transfers-report'\)/);
  assert.match(core, /HesabyarCsvExport\.exportRows\(lines,'hesabyar-full-export'\)/);
  assert.match(core, /HesabyarCsvCrypto\.decryptText\(raw,password\)/);
  assert.match(core, /csvImportFile'\)\.accept='\.csv,\.ofx,\.qfx,\.enc'/);
  assert.match(business, /HesabyarCsvExport\.exportRows\(rows,'hesabyar-business-invoices'\)/);
  assert.match(business, /HesabyarCsvExport\.exportRows\(data,'hesabyar-bank-reconciliation-audit'\)/);
});

test('extended reports are installed and their offline assets are precached', () => {
  const loader = read('vault-bootstrap.js');
  const sw = read('sw.js');
  assert.match(loader, /HesabyarReportsUI\?\.install\(\)/);
  assert.match(loader, /HesabyarFinancialStatements\?\.install\(\)/);
  assert.match(loader, /loadScript\('\.\/financial-statements\.js'\)/);
  for (const asset of ['./domain/money.js', './csv-crypto.js', './csv-export-ui.js', './financial-reports.js', './financial-reports-ui.js', './financial-statements.js']) {
    assert.ok(sw.includes(asset), 'missing precache asset: ' + asset);
  }
});
