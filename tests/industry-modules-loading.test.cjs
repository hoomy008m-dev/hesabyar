'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const modules = ['retail-shifts', 'sales-commission', 'hr-attendance', 'crm-pipeline', 'education-tuition', 'contracting-progress', 'service-workorders', 'report-builder', 'distribution-routes', 'production-planning', 'clinic-appointments', 'restaurant-core', 'restaurant-ops', 'restaurant-escpos', 'restaurant-plus', 'restaurant-plus-ui'];

test('every industry module exists, is loaded before business-operations, precached offline and syntax-checked', () => {
  const boot = read('vault-bootstrap.js'), sw = read('sw.js'), pkg = JSON.parse(read('package.json'));
  const businessAt = boot.indexOf("loadScript('./business-operations.js')");
  assert.ok(businessAt > 0);
  for (const m of modules) {
    assert.ok(fs.existsSync(path.join(__dirname, '..', m + '.js')), m + ' file');
    const at = boot.indexOf("loadScript('./" + m + ".js')");
    assert.ok(at > 0 && at < businessAt, m + ' must load before business-operations');
    assert.ok(sw.includes("'./" + m + ".js'"), m + ' must be precached');
    assert.ok(pkg.scripts['test:syntax'].includes('node --check ' + m + '.js'), m + ' must be syntax-checked');
  }
});

test('every precached file exists on disk', () => {
  const sw = read('sw.js');
  const list = sw.match(/const A=\[(.*?)\];/s)[1].match(/'\.\/[^']*'/g).map(x => x.slice(3, -1)).filter(x => x && !x.endsWith('/'));
  for (const f of list) assert.ok(fs.existsSync(path.join(__dirname, '..', f)), f + ' is precached but missing');
});
