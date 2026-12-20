'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const source = fs.readFileSync(path.join(__dirname, '..', 'vault-bootstrap.js'), 'utf8');

test('re-sealing an existing vault preserves the KDF iteration count used to derive its key', () => {
  assert.match(source, /activeIterations=env\.iterations/);
  assert.match(source, /iterations:activeIterations/);
  assert.match(source, /activeIterations=ITER;const key=await derive\(pass,salt,activeIterations\)/);
});
