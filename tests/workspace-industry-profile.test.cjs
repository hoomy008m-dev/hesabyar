'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const account = fs.readFileSync(path.join(root, 'account.js'), 'utf8');
const page = fs.readFileSync(path.join(root, 'account.html'), 'utf8');
const migration = fs.readFileSync(path.join(root, 'supabase/migrations/202612260001_workspace_industry_profile.sql'), 'utf8');

test('workspace industry is stored per tenant with a safe legacy default', () => {
  assert.match(migration, /alter table public\.workspaces[\s\S]*add column if not exists industry_key text not null default 'general'/i);
  assert.match(migration, /check \(industry_key in \([\s\S]*'restaurant'[\s\S]*'retail'[\s\S]*'manufacturing'[\s\S]*'services'[\s\S]*'clinic'[\s\S]*'education'/i);
  assert.match(migration, /create or replace function public\.create_hesabyar_workspace\(\s*workspace_name text,\s*workspace_industry text\)/i);
  assert.match(migration, /insert into public\.workspaces\(name, created_by, industry_key\)/i);
  assert.match(migration, /grant execute on function public\.create_hesabyar_workspace\(text, text\) to authenticated/i);
  assert.doesNotMatch(migration, /drop function public\.create_hesabyar_workspace\(text\)/i);
});

test('account UI creates workspaces with explicit industry and reads each workspace industry', () => {
  assert.match(page, /id="createWorkspaceIndustry"/);
  for (const key of ['general', 'restaurant', 'retail', 'manufacturing', 'services', 'clinic', 'education']) {
    assert.match(page, new RegExp('value="' + key + '"'));
  }
  assert.match(account, /select=id,name,industry_key,created_at/);
  assert.match(account, /workspace_industry:industry/);
  assert.match(account, /industryLabels\s*=\s*\{/);
});
