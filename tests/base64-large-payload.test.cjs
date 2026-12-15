'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const files = ['vault-bootstrap.js', 'crypto-backup.js'];

for (const file of files) {
  test(file + ' safely base64-encodes payloads larger than the JS argument limit', () => {
    const source = fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
    const start = source.indexOf('const b64=a=>{');
    assert.notEqual(start, -1, 'chunked base64 helper must be present');
    const endMarker = 'return btoa(s)}';
    const end = source.indexOf(endMarker, start);
    assert.notEqual(end, -1, 'chunked base64 helper must return encoded output');
    const helper = source.slice(start, end + endMarker.length);
    const bytes = Uint8Array.from({ length: 400000 }, (_, i) => i % 251);
    const actual = vm.runInNewContext(helper + '; b64(bytes)', { btoa, bytes });
    assert.equal(actual, Buffer.from(bytes).toString('base64'));
  });
}
