'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

test('workspace invitation crypto resolves the installed pgcrypto schema safely', () => {
  const migration = fs.readFileSync(path.join(__dirname, '..', 'supabase/migrations/202612150001_workspace_invitations.sql'), 'utf8');
  assert.match(migration, /create or replace function public\.hesabyar_pgcrypto_random_bytes\(byte_count integer\)/i);
  assert.match(migration, /create or replace function public\.hesabyar_pgcrypto_digest\(data text, algorithm text\)/i);
  assert.match(migration, /from pg_catalog\.pg_extension e\s+join pg_catalog\.pg_namespace n on n\.oid = e\.extnamespace/i);
  assert.match(migration, /pg_catalog\.format\('select %I\.gen_random_bytes\(\$1\)'/i);
  assert.match(migration, /pg_catalog\.format\('select %I\.digest\(\$1, \$2\)'/i);
  assert.match(migration, /revoke all on function public\.hesabyar_pgcrypto_random_bytes\(integer\) from public, anon, authenticated/i);
  assert.match(migration, /public\.hesabyar_pgcrypto_random_bytes\(32\)/i);
  assert.match(migration, /public\.hesabyar_pgcrypto_digest\(raw_token,'sha256'\)/i);
  assert.doesNotMatch(migration, /extensions\.(?:gen_random_bytes|digest)\s*\(/i);
  assert.equal((migration.match(/\$hesabyar\$/g) || []).length, 4, 'both helper bodies must use balanced dollar-quote delimiters');
});
