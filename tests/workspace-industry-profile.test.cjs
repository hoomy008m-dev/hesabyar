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
  assert.ok(migration.includes("add column if not exists industry_key text not null default 'general'"));
  assert.match(migration, /check \\(industry_key in \\([\\s\\S]*'restaurant'[\\s\\S]*'retail'[\\s\\S]*'manufacturing'[\\s\\S]*'services'[\\s\\S]*'clinic'[\\s\\S]*'education'/i);
  assert.ok(migration.includes('create or replace function public.create_hesabyar_workspace('));
  assert.ok(migration.includes('workspace_name text,'));
  assert.ok(migration.includes('workspace_industry text'));
  assert.ok(migration.includes('insert into public.workspaces(name, created_by, industry_key)'));
  assert.ok(migration.includes('grant execute on function public.create_hesabyar_workspace(text, text) to authenticated'));
  assert.doesNotMatch(migration, /drop function public\\.create_hesabyar_workspace\\(text\\)/i);
});

test('account UI creates workspaces with explicit industry and reads each workspace industry', () => {
  assert.ok(page.includes('id="createWorkspaceIndustry"'));
  for (const key of ['general', 'restaurant', 'retail', 'manufacturing', 'services', 'clinic', 'education']) {
    assert.ok(page.includes('value="' + key + '"'));
  }
  assert.ok(account.includes('select=id,name,industry_key,created_at'));
  assert.ok(account.includes('workspace_industry:industry'));
  assert.match(account, /industryLabels\\s*=\\s*\\{/);
});
