'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
const source=fs.readFileSync(require.resolve('../error-boundary.js'),'utf8');
test('diagnostics redact secrets and keep bounded local entries',()=>{const window={addEventListener(){}};vm.runInNewContext(source,{window,module:{exports:{}},globalThis:window});const api=window.HesabyarErrorBoundary;api.record('error','Bearer abcdefghijklmnop email a@b.com phone 09123456789');const item=api.list()[0];assert.match(item.message,/REDACTED/);assert.doesNotMatch(item.message,/a@b\.com|09123456789/);for(let i=0;i<60;i++)api.record('error','unique error '+i);assert.equal(api.list().length,50);api.clear();assert.equal(api.list().length,0)});
