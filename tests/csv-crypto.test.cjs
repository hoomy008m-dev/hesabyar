'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const C=require('../csv-crypto.js');
test('CSV quotes fields, preserves rows and blocks formula injection in text cells',()=>{const csv=C.buildCsv([['نام','مبلغ'],['=1+1',10],['  @SUM(A1:A2)','-20'],['a,b','x"y']]);assert.match(csv,/\uFEFF/);assert.match(csv,/'=1\+1/);assert.match(csv,/"'  @SUM/);assert.match(csv,/"a,b"/);assert.match(csv,/'?x""y/);assert.match(csv,/\r\n/)});
test('encrypt/decrypt roundtrip and wrong-password rejection',async()=>{const value=C.buildCsv([['نام','مبلغ'],['حساب‌یار',250000]]),enc=await C.encryptText(value,'a-very-long-test-password');assert.match(enc,/^HESABYAR-CSV-V1\n/);assert.equal(await C.decryptText(enc,'a-very-long-test-password'),value);await assert.rejects(C.decryptText(enc,'another-wrong-password'),/گذرواژه اشتباه/)});
test('rejects malformed envelopes and invalid base64',async()=>{await assert.rejects(C.decryptText('HESABYAR-CSV-V1\na\nb\nc','a-very-long-test-password'));await assert.rejects(C.decryptText('bad','a-very-long-test-password'))});
test('filename sanitization removes path and control characters',()=>{assert.equal(C.safeFilename('../a\\b:c'),'a-b-c')});
