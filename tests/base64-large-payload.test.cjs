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

test('vault envelope refuses data larger than its reader accepts', async () => {
  const source = fs.readFileSync(path.join(__dirname, '..', 'vault-bootstrap.js'), 'utf8');
  const start = source.indexOf('async function seal(obj,key){');
  const end = source.indexOf('\nasync function openEnvelope', start);
  assert.notEqual(start, -1, 'vault seal function must exist');
  assert.notEqual(end, -1, 'vault open function must follow seal');
  const sealSource = source.slice(start, end);
  let encryptCalled = false;
  const seal = vm.runInNewContext('(' + sealSource + ')', {
    enc: { encode: () => new Uint8Array(50 * 1024 * 1024 - 15) },
    rand: size => new Uint8Array(size),
    crypto: { subtle: { encrypt: async () => { encryptCalled = true; return new Uint8Array(1); } } },
    b64: () => '',
    window: { __hesabyarVaultSalt: 'test-salt' }
  });
  await assert.rejects(seal({}, {}), /۵۰ مگابایت/);
  assert.equal(encryptCalled, false, 'oversized vault data must be rejected before encryption');
});

test('encrypted backup importer accepts the size range produced by maximum-size exports', async () => {
  const source = fs.readFileSync(path.join(__dirname, '..', 'crypto-backup.js'), 'utf8');
  const start = source.indexOf('async function decryptFile(file){');
  const end = source.indexOf('\n async function triggerExistingRestore', start);
  assert.notEqual(start, -1, 'backup decrypt function must exist');
  assert.notEqual(end, -1, 'backup restore function must follow decrypt');
  const decryptFile = vm.runInNewContext('(' + source.slice(start, end) + ')');
  await assert.rejects(
    decryptFile({ size: 51 * 1024 * 1024, text: async () => '{}' }),
    /ساختار فایل رمزگذاری‌شده معتبر نیست/
  );
});

test('encrypted backup importer rejects files larger than its documented 70 MB envelope limit', async () => {
  const source = fs.readFileSync(path.join(__dirname, '..', 'crypto-backup.js'), 'utf8');
  const start = source.indexOf('async function decryptFile(file){');
  const end = source.indexOf('\n async function triggerExistingRestore', start);
  const decryptFile = vm.runInNewContext('(' + source.slice(start, end) + ')');
  let fileRead = false;
  await assert.rejects(
    decryptFile({ size: 70 * 1024 * 1024 + 1, text: async () => { fileRead = true; return '{}'; } }),
    /۷۰ مگابایت/
  );
  assert.equal(fileRead, false, 'oversized backup must be rejected before reading it');
});

test('encrypted backup payload limits match the vault ciphertext limit', async () => {
  const backupSource = fs.readFileSync(path.join(__dirname, '..', 'crypto-backup.js'), 'utf8');
  const vaultSource = fs.readFileSync(path.join(__dirname, '..', 'vault-bootstrap.js'), 'utf8');
  assert.match(backupSource, /plain\.length\+16>50\*1024\*1024/);
  assert.match(vaultSource, /plain\.length\+16>50\*1024\*1024/);
  const start = backupSource.indexOf('async function decryptFile(file){');
  const end = backupSource.indexOf('\n async function triggerExistingRestore', start);
  const decryptFile = vm.runInNewContext('(' + backupSource.slice(start, end) + ')', {
    unb64: value => ({ length: value === 'salt' ? 16 : value === 'iv' ? 12 : 50 * 1024 * 1024 + 17 })
  });
  const envelope = {
    format: 'hesabyar-encrypted-backup', version: 2,
    algorithm: 'AES-256-GCM', kdf: 'PBKDF2-SHA-256', iterations: 310000,
    salt: 'salt', iv: 'iv', ciphertext: 'cipher'
  };
  await assert.rejects(
    decryptFile({ size: 60 * 1024 * 1024, text: async () => JSON.stringify(envelope) }),
    /طول داده‌های رمزگذاری‌شده معتبر نیست/
  );
});
