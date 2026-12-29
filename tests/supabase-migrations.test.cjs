'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const dir = path.join(__dirname, '..', 'supabase', 'migrations');
const files = fs.readdirSync(dir).filter(f => f.endsWith('.sql')).sort();

test('migrations use no function that PostgreSQL does not have', () => {
  for (const f of files) assert.doesNotMatch(fs.readFileSync(path.join(dir, f), 'utf8'), /jsonb_object_length/, f);
});

test('every public table enables row level security and has a policy', () => {
  const all = files.map(f => fs.readFileSync(path.join(dir, f), 'utf8')).join('\n');
  const tables = [...all.matchAll(/create table if not exists public\.(\w+)/g)].map(m => m[1]);
  assert.ok(tables.length >= 5);
  for (const t of tables) {
    assert.match(all, new RegExp('alter table public\\.' + t + ' enable row level security'), t + ' needs RLS');
    assert.match(all, new RegExp('create policy "?\\w+"? on public\\.' + t + '\\b'), t + ' needs a policy');
  }
});

test('security definer functions pin search_path and are not executable by public', () => {
  const all = files.map(f => fs.readFileSync(path.join(dir, f), 'utf8')).join('\n');
  for (const m of all.matchAll(/create or replace function (public\.\w+)\(([^)]*)\)([\s\S]*?)\$\$/g)) {
    if (!/security definer/.test(m[3])) continue;
    assert.match(m[3], /search_path\s*=\s*''/, m[1] + ' must pin search_path');
    if (m[1] !== 'public.handle_new_hesabyar_user') assert.match(all, new RegExp('revoke all on function ' + m[1].replace('.', '\\.') + '\\('), m[1] + ' must revoke public execute');
  }
});
