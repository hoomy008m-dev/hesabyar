'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'..');
const read=p=>fs.readFileSync(path.join(root,p),'utf8');

test('account page provides real sign-up, sign-in, password recovery and sign-out controls',()=>{
 const html=read('account.html'),js=read('account.js');
 for(const id of ['signUpForm','signInForm','resetForm','profileForm','signOut','workspaceList'])assert.match(html,new RegExp('id="'+id+'"'));
 for(const endpoint of ['/auth/v1/signup','/auth/v1/token?grant_type=password','/auth/v1/recover','/auth/v1/logout','/rest/v1/profiles','/rest/v1/workspaces'])assert.ok(js.includes(endpoint),endpoint);
 assert.match(html,/connect-src[^"]*https:\/\/\*\.supabase\.co/);
});

test('public cloud configuration contains placeholders only and no privileged key',()=>{
 const config=read('cloud-config.js');
 assert.match(config,/supabaseUrl:\s*""/);
 assert.match(config,/supabaseAnonKey:\s*""/);
 assert.doesNotMatch(config,/service_role|secret_key/i);
});

test('main app links to account page and PWA precaches account assets',()=>{\n const index=read('index.html'),sw=read('sw.js');\n assert.match(index,/href=\"\\.\\/account\\.html\"/);\n for(const asset of ['./account.html','./account.js','./cloud-config.js'])assert.ok(sw.includes(asset),asset);\n});\n\ntest('account database enforces workspace isolation and encrypted-only vault payloads',()=>{
 const sql=read('supabase/migrations/202612140001_secure_user_accounts.sql');
 for(const fragment of ['enable row level security','public.is_workspace_member(id)','public.has_workspace_role(workspace_id','AES-256-GCM','hesabyar-vault','references auth.users(id)'])assert.ok(sql.includes(fragment),fragment);
 assert.match(sql,/revoke all on public\.profiles, public\.workspaces, public\.workspace_members, public\.encrypted_vaults from anon/i);
 assert.match(sql,/grant update \(display_name, updated_at\) on public\.profiles/i);
});
