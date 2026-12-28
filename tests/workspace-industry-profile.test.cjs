'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const account = fs.readFileSync(path.join(root, 'account.js'), 'utf8');
const page = fs.readFileSync(path.join(root, 'account.html'), 'utf8');
const migration = fs.readFileSync(path.join(root, 'supabase/migrations/202612260001_workspace_industry_profile.sql'), 'utf8');
const industryMode = fs.readFileSync(path.join(root, 'industry-mode.js'), 'utf8');

test('workspace industry is stored per tenant with a safe legacy default', () => {
  assert.ok(migration.includes('add column if not exists industry_key text;'));
  assert.ok(migration.includes("alter column industry_key set default 'general'"));
  assert.ok(migration.includes('check (industry_key in ('));
  for (const key of ['restaurant', 'retail', 'manufacturing', 'services', 'clinic', 'education']) {
    assert.ok(migration.includes("'" + key + "'"));
  }
  assert.ok(migration.includes('create or replace function public.create_hesabyar_workspace('));
  assert.ok(migration.includes('workspace_name text,'));
  assert.ok(migration.includes('workspace_industry text'));
  assert.ok(migration.includes('insert into public.workspaces(name, created_by, industry_key)'));
  assert.ok(migration.includes('grant execute on function public.create_hesabyar_workspace(text, text) to authenticated'));
  assert.ok(!migration.includes('drop function public.create_hesabyar_workspace(text)'));
});

test('account UI creates workspaces with explicit industry and reads each workspace industry', () => {
  assert.ok(page.includes('id="createWorkspaceIndustry"'));
  for (const key of ['general', 'restaurant', 'retail', 'manufacturing', 'services', 'clinic', 'education', 'apparel', 'watch', 'mobile', 'supermarket', 'autoparts']) {
    assert.ok(page.includes('value="' + key + '"'));
  }
  assert.ok(account.includes('select=id,name,industry_key,created_at'));
  assert.ok(account.includes('workspace_industry:industry'));
  assert.ok(account.includes('body:{industry_key:industrySelect.value,updated_at:new Date().toISOString()}'));
  assert.ok(account.includes('saveIndustry.addEventListener(\'click\''));
  assert.ok(account.includes('const industryLabels={'));
  assert.ok(account.includes("hesabyar_active_workspace_industry_v1',activeWorkspaceRow.industry_key"));
  assert.ok(account.includes("sessionStorage.removeItem('hesabyar_active_workspace_industry_v1')"));
});

test('the app shell follows the active workspace industry without overriding legacy profiles', () => {
  assert.ok(account.includes('activeWorkspaceRow=workspaces.find(w=>w.id===activeWorkspace())'));
  assert.ok(industryMode.includes("profile.profiles.includes(workspaceIndustry)?workspaceIndustry:'general'"));
  assert.ok(industryMode.includes("profile.set(workspaceProfile)"));
});

test('cloud workspace industry changes are routed through owner-controlled account settings', () => {
  assert.ok(industryMode.includes("function hasCloudWorkspace()"));
  assert.ok(industryMode.includes("root.location.href='./account.html#workspaceList'"));
  assert.ok(industryMode.includes("if(hasCloudWorkspace())openWorkspaceIndustrySettings();else openDialog()"));
  assert.ok(industryMode.includes("if(hasCloudWorkspace()){openWorkspaceIndustrySettings();return}"));
});
