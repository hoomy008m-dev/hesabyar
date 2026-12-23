'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const source = fs.readFileSync(path.join(__dirname, '..', 'business-operations.js'), 'utf8');

test('restaurant printer exposes persistent 58mm and 80mm roll selection', () => {
  assert.equal((source.match(/id="restPrintWidth"/g) || []).length, 1, 'printer width selector must have one unique id');
  assert.match(source, /value="58">۵۸ میلی‌متر/);
  assert.match(source, /value="80">۸۰ میلی‌متر/);
  assert.match(source, /localStorage\.getItem\(PRINT_WIDTH_KEY\)/);
  assert.match(source, /localStorage\.setItem\(PRINT_WIDTH_KEY,widthSelect\.value\)/);
});

test('ESC/POS raster width follows the selected roll size', () => {
  assert.match(source, /width:printWidth\(\)==='58'\?384:576/);
  assert.match(source, /const sizedHtml=\(html\)=>\{const w=printWidth\(\)/);
});
