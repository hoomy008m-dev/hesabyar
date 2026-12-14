'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'..');
const read=p=>fs.readFileSync(path.join(root,p),'utf8');

test('account page provides real sign-up, sign-in, password recovery and sign-out controls',()=>{
 const html=read('account.html'),js=read('account.js');
 for(const id of ['signUpForm','signInForm','resetForm','profileForm','signOut','workspaceList','createWorkspace'])assert.match(html,new RegExp('id="'+id+'"'));
 for(const endpoint of ['/auth/v1/signup','/auth/v1/token?grant_type=password','/auth/v1/recover?redirect_to=','/auth/v1/verify','/auth/v1/user','/auth/v1/logout','/rest/v1/profiles','/rest/v1/workspaces'])assert.ok(js.includes(endpoint),endpoint);
 assert.match(html,/connect-src[^"]*https:\/\/\*\.supabase\.co/);
});

test('administrator invitation controls cannot create or revoke administrator invitations',()=>{
 const js=read('account.js');
 assert.ok(js.includes("adminInviteOption.disabled=role==='admin'"));
 assert.ok(js.includes("if(!(role==='admin'&&inv.role==='admin'))"));
});
test('signup verification redirects to the account page and expired invitations are not shown as pending',()=>{
 const js=read('account.js');
 assert.ok(js.includes("pendingInvitationKey='hesabyar_pending_invitation_v1'"));
 assert.ok(js.includes("if(pendingInvite)sessionStorage.setItem(pendingInvitationKey,pendingInvite)"));
 assert.ok(js.includes("type==='signup'?sessionStorage.getItem(pendingInvitationKey):null"));
 assert.ok(js.includes("if(loaded)message(type==='signup'"));
 assert.ok(js.includes("/auth/v1/signup?redirect_to="));
 assert.ok(js.includes("expires_at=gt.'+encodeURIComponent(new Date().toISOString())"));
});

test('password recovery supports redirect callbacks and setting a new password',()=>{
 const html=read('account.html'),js=read('account.js');
 assert.ok(html.includes('id="recoveryPanel"'));
 assert.ok(html.includes('id="recoveryForm"'));
 assert.ok(js.includes('/auth/v1/recover?redirect_to='));
 assert.ok(js.includes("request('/auth/v1/user',{method:'PUT',token:current(),body:{password:$('newPassword').value}})"));
 assert.ok(js.includes("params.get('access_token')"));
 assert.ok(js.includes("type==='recovery'"));
 assert.ok(js.includes("history.replaceState({},'',window.location.pathname+window.location.search)"));
});

test('public cloud configuration contains placeholders only and no privileged key',()=>{
 const config=read('cloud-config.js');
 assert.match(config,/supabaseUrl:\s*""/);
 assert.match(config,/supabaseAnonKey:\s*""/);
 assert.doesNotMatch(config,/service_role|secret_key/i);
});

test('main app links to account page and PWA precaches account assets',()=>{
 const index=read('index.html'),sw=read('sw.js');
 assert.match(index,/href="\.\/account\.html"/);
 for(const asset of ['./account.html','./account.js','./cloud-config.js'])assert.ok(sw.includes(asset),asset);
});

test('cloud sync transfers only the encrypted vault envelope and uses revision compare-and-swap',()=>{
 const js=read('account.js');
 for(const fragment of ["indexedDB.open('hesabyar-secure-vault',1)","workspaceVaultKey(id)","put(value,key)","/rest/v1/encrypted_vaults","revision=eq.","AES-256-GCM","pre-cloud-restore:"])assert.ok(js.includes(fragment),fragment);
 assert.match(js,/نسخه ابری هم‌زمان تغییر کرده است/);
 assert.match(js,/نسخه فعلی دستگاه به‌عنوان پشتیبان محلی نگه داشته می‌شود/);
});
test('account client refreshes expired access tokens without exposing privileged credentials',()=>{
 const js=read('account.js');
 assert.ok(js.includes('/auth/v1/token?grant_type=refresh_token'));
 assert.ok(js.includes('session.refresh_token'));
 assert.doesNotMatch(js,/service_role|secret_key/i);
});

test('account database enforces workspace isolation and encrypted-only vault payloads',()=>{
 const sql=read('supabase/migrations/202612140001_secure_user_accounts.sql');
 for(const fragment of ['enable row level security','public.is_workspace_member(id)','public.has_workspace_role(workspace_id','AES-256-GCM','hesabyar-vault','references auth.users(id)'])assert.ok(sql.includes(fragment),fragment);
 assert.match(sql,/constraint encrypted_vault_envelope_format check \(\s*\(/i);
 assert.match(sql,/\) is true\s*\)/i);
 assert.match(sql,/trunc\(\(envelope->>'iterations'\)::numeric\)/i);
 assert.equal(sql.split('create or replace function public.has_workspace_role').length-1,1,'base migration must not contain duplicated function blocks');
 assert.ok(sql.includes("envelope->>'salt' ~ '^[A-Za-z0-9+/]{22}==$'"),'salt base64 validation must be complete');
 assert.ok(sql.includes("envelope->>'iv' ~ '^[A-Za-z0-9+/]{16}$'"),'IV base64 validation must be complete');
 assert.ok(sql.includes("envelope->>'ciphertext' ~ '^[A-Za-z0-9+/]+={0,2}$'"),'ciphertext base64 validation must be complete');
 assert.match(sql,/revoke all on public\.profiles, public\.workspaces, public\.workspace_members, public\.encrypted_vaults from anon/i);
 assert.match(sql,/grant update \(display_name, updated_at\) on public\.profiles/i);
 const hardening=read('supabase/migrations/202612150002_harden_encrypted_vault_constraint.sql');
 assert.match(hardening,/drop constraint if exists encrypted_vault_envelope_format/i);
 assert.match(hardening,/add constraint encrypted_vault_envelope_format check \([\s\S]*\) is true/i);
 assert.match(hardening,/jsonb_object_length\(envelope\) = 8/i);
 assert.match(hardening,/length\(envelope->>'salt'\) = 24/i);
 assert.match(hardening,/length\(envelope->>'iv'\) = 16/i);
 assert.match(hardening,/mod\(length\(envelope->>'ciphertext'\),4\) = 0/i);
 const revisionGuard=read('supabase/migrations/202612150003_guard_vault_revision.sql');
 assert.match(revisionGuard,/new\.revision is distinct from old\.revision \+ 1/i);
 assert.match(revisionGuard,/new\.workspace_id is distinct from old\.workspace_id/i);
 assert.match(revisionGuard,/revoke insert, update on public\.encrypted_vaults from authenticated/i);
 assert.match(revisionGuard,/grant update \(envelope, revision, updated_by, updated_at\)/i);
});


test('expired account sessions are cleared while transient failures are preserved',()=>{
 const js=read('account.js');
 assert.match(js,/error\.status=response\.status/);
 assert.match(js,/if\(err\.status===401\)\{saveSession\(null\);renderSignedOut\(\)/);
 assert.match(js,/نشست حساب منقضی شده است/);
 assert.match(js,/اطلاعات حساب بارگذاری نشد؛ نشستت حفظ شده است/);
});

test('temporary account API failures do not erase the authenticated session',()=>{
 const js=read('account.js');
 assert.match(js,/اطلاعات حساب بارگذاری نشد؛ نشستت حفظ شده است/);
 assert.doesNotMatch(js,/catch\(err\)\{saveSession\(null\);renderSignedOut\(\)/);
 assert.match(js,/saveSession\(null\);renderSignedOut\(\)/);
});

test('workspace role is displayed and viewers cannot upload cloud vault changes',()=>{
 const js=read('account.js'),html=read('account.html');
 assert.ok(js.includes('/rest/v1/workspace_members?select=role'));
 assert.ok(js.includes("if(role==='viewer')throw Error"));
 assert.ok(js.includes("$('cloudUpload').disabled=role==='viewer'"));
 assert.match(html,/id="activeRole"/);
});

test('workspace rename is restricted to the active owner or administrator workspace',()=>{
 const js=read('account.js');
 assert.ok(js.includes("if(active&&(role==='owner'||role==='admin'))"));
 assert.ok(js.includes("method:'PATCH',token:current(),headers:{Prefer:'return=minimal'}"));
 assert.ok(js.includes("تغییر نام فضا"));
});
test('workspace invitations use hashed expiring tokens and guarded role management',()=>{
 const sql=read('supabase/migrations/202612150001_workspace_invitations.sql'),js=read('account.js'),html=read('account.html');
 for(const fragment of ['token_hash text not null unique','expires_at timestamptz not null','accepted_at timestamptz','revoked_at timestamptz','extensions.digest(raw_token,\'sha256\')','auth.jwt()->>\'email\'','u.email_confirmed_at is not null','actor_role is null or actor_role not in (\'owner\',\'admin\')','حذف مالک اصلی مجاز نیست','فقط مالک می‌تواند مدیر جدید دعوت کند'])assert.ok(sql.includes(fragment),fragment);
 for(const fragment of ['create_hesabyar_invitation','accept_hesabyar_invitation','set_hesabyar_member_role','remove_hesabyar_member','revoke_hesabyar_invitation','loadWorkspaceMembers'])assert.ok(js.includes(fragment),fragment);
 for(const fragment of ['id="inviteForm"','id="memberList"','id="invitationList"','id="copyInvite"'])assert.ok(html.includes(fragment),fragment);
});

test('background cloud sync only uploads local-only changes and stops on conflicts',()=>{
 const js=read('account.js'),html=read('account.html');
 for(const fragment of ['automaticSyncTick','setInterval(automaticSyncTick,10000)','localChanged&&remoteChanged','تعارض نسخه','revision=eq.','document.hidden','visibilitychange'])assert.ok(js.includes(fragment),fragment);
 assert.match(html,/id="syncStatus"/);
});

test('automatic sync pauses while offline, stops after sign-out and keeps workspace baselines',()=>{
 const js=read('account.js');
 assert.ok(js.includes("!navigator.onLine"));
 assert.ok(js.includes("function stopAutomaticSync()"));
 assert.ok(js.includes("autoSyncTimer=null;"));
 assert.ok(js.includes("function renderSignedOut(){stopAutomaticSync();"));
 assert.ok(js.includes("autoSyncTimer=setInterval(automaticSyncTick,10000);"));
 assert.doesNotMatch(js,/function startAutomaticSync\(\)\{\s*if\(autoSyncTimer\)clearInterval\(autoSyncTimer\);\s*autoSyncBaseline=null;/);
});

test('automatic sync pauses when local and remote vaults already differ at startup',()=>{
 const js=read('account.js');
 assert.ok(js.includes("autoSyncNeedsReview=false"));
 assert.ok(js.includes("if(localMark!==remoteMark){autoSyncNeedsReview=true;"));
 assert.ok(js.includes("if(autoSyncNeedsReview){"));
 assert.ok(js.includes("Object.keys(value).sort()"));
 assert.ok(js.includes("fingerprint(remote.envelope)===fingerprint(envelope)"));
 assert.ok(js.includes("autoSyncNeedsReview=localMark!==latestMark"));
 assert.ok(js.includes("دو دستگاه هم‌زمان نسخه‌های متفاوت ساخته‌اند"));
 assert.ok(js.includes("ابتدا با ارسال یا دریافت دستی نسخه نهایی را انتخاب کن"));
 assert.ok(js.includes("autoSyncNeedsReview=false;autoSyncBaseline={workspace:id,local:fingerprint(remote.envelope)"));
});

test('automatic sync bootstraps a missing remote vault without overwriting existing cloud data',()=>{
 const js=read('account.js');
 assert.ok(js.includes("if(!autoSyncBaseline||autoSyncBaseline.workspace!==id)"));
 assert.ok(js.includes("if(!remote){"));
 assert.ok(js.includes("اولین نسخه این فضا به‌طور خودکار در ابر ذخیره شد."));
 assert.ok(js.includes("برای نگهداری نسخه دستگاه"));
});

test('workspace invitation RPCs enforce least privilege and one-time acceptance',()=>{
 const sql=read('supabase/migrations/202612150001_workspace_invitations.sql');
 assert.match(sql,/for update/i);
 assert.match(sql,/inv\.expires_at<=now\(\)/i);
 assert.match(sql,/inv\.accepted_at is not null/i);
 assert.match(sql,/inv\.revoked_at is not null/i);
 assert.match(sql,/create unique index if not exists workspace_invitations_one_pending_email_idx/i);
 assert.match(sql,/invite_role is null or invite_role not in/i);
 assert.match(sql,/new_role is null or new_role not in/i);
 assert.match(sql,/actor_role='admin' and exists\(select 1 from public\.workspace_invitations where id=target_invitation and role='admin'\)/i);
 assert.match(sql,/revoke all on function public\.accept_hesabyar_invitation\(text\) from public/i);
 assert.match(sql,/grant execute on function public\.accept_hesabyar_invitation\(text\) to authenticated/i);
 assert.match(sql,/where id=target_invitation and accepted_at is null and revoked_at is null/i);
});
test('workspace membership cannot be changed through direct client table writes',()=>{
 const sql=read('supabase/migrations/202612140001_secure_user_accounts.sql');
 assert.match(sql,/grant select on public\.workspace_members to authenticated/i);
 assert.doesNotMatch(sql,/grant[^;]*insert[^;]*public\.workspace_members/is);
 assert.doesNotMatch(sql,/grant[^;]*delete[^;]*public\.workspace_members/is);
 assert.match(sql,/create policy "membership_read_self_or_admin"/i);
});

test('invitation tokens are placed in URL fragments and removed after acceptance',()=>{
 const js=read('account.js');
 assert.ok(js.includes("url.hash='invite='+encodeURIComponent(invitation.invitation_token)"));
 assert.ok(js.includes("inviteUrl.hash.startsWith('#invite=')"));
 assert.ok(js.includes("inviteUrl.hash='';history.replaceState"));
});

test('local encrypted vault and device key are scoped to the authenticated workspace',()=>{
 const js=read('vault-bootstrap.js'),account=read('account.js');
 for(const fragment of ["function currentVaultKey(){const id=selectedWorkspaceId();return id?'workspace:'+id:'primary'}","function currentDeviceKey(){const id=selectedWorkspaceId();return id?'device-key:'+id:'device-key'}","migrateLegacyVaultToWorkspace","store.put(moved,target)","store.delete('primary')"])assert.ok(js.includes(fragment),fragment);
 for(const fragment of ['activeVaultKey=currentVaultKey();activeDeviceKey=currentDeviceKey();','await vaultSet(env,activeVaultKey||currentVaultKey())',"window.addEventListener('pageshow',event=>{if(event.persisted)"])assert.ok(js.includes(fragment),fragment);
 for(const fragment of ["sessionStorage.setItem(accountUserKey,s.user.id)","vaultRead(workspaceVaultKey(id))","vaultWrite(workspaceVaultKey(id),remote.envelope)","sessionStorage.removeItem(accountUserKey)"])assert.ok(account.includes(fragment),fragment);
});
/i);
 assert.match(sql,/envelope->>'iv' ~ '\^\[A-Za-z0-9\+\/\]\{16\}\
 assert.match(sql,/revoke all on public\.profiles, public\.workspaces, public\.workspace_members, public\.encrypted_vaults from anon/i);
 assert.match(sql,/grant update \(display_name, updated_at\) on public\.profiles/i);
 const hardening=read('supabase/migrations/202612150002_harden_encrypted_vault_constraint.sql');
 assert.match(hardening,/drop constraint if exists encrypted_vault_envelope_format/i);
 assert.match(hardening,/add constraint encrypted_vault_envelope_format check \([\s\S]*\) is true/i);
 assert.match(hardening,/jsonb_object_length\(envelope\) = 8/i);
 assert.match(hardening,/length\(envelope->>'salt'\) = 24/i);
 assert.match(hardening,/length\(envelope->>'iv'\) = 16/i);
 assert.match(hardening,/mod\(length\(envelope->>'ciphertext'\),4\) = 0/i);
 const revisionGuard=read('supabase/migrations/202612150003_guard_vault_revision.sql');
 assert.match(revisionGuard,/new\.revision is distinct from old\.revision \+ 1/i);
 assert.match(revisionGuard,/new\.workspace_id is distinct from old\.workspace_id/i);
 assert.match(revisionGuard,/revoke insert, update on public\.encrypted_vaults from authenticated/i);
 assert.match(revisionGuard,/grant update \(envelope, revision, updated_by, updated_at\)/i);
});


test('expired account sessions are cleared while transient failures are preserved',()=>{
 const js=read('account.js');
 assert.match(js,/error\.status=response\.status/);
 assert.match(js,/if\(err\.status===401\)\{saveSession\(null\);renderSignedOut\(\)/);
 assert.match(js,/نشست حساب منقضی شده است/);
 assert.match(js,/اطلاعات حساب بارگذاری نشد؛ نشستت حفظ شده است/);
});

test('temporary account API failures do not erase the authenticated session',()=>{
 const js=read('account.js');
 assert.match(js,/اطلاعات حساب بارگذاری نشد؛ نشستت حفظ شده است/);
 assert.doesNotMatch(js,/catch\(err\)\{saveSession\(null\);renderSignedOut\(\)/);
 assert.match(js,/saveSession\(null\);renderSignedOut\(\)/);
});

test('workspace role is displayed and viewers cannot upload cloud vault changes',()=>{
 const js=read('account.js'),html=read('account.html');
 assert.ok(js.includes('/rest/v1/workspace_members?select=role'));
 assert.ok(js.includes("if(role==='viewer')throw Error"));
 assert.ok(js.includes("$('cloudUpload').disabled=role==='viewer'"));
 assert.match(html,/id="activeRole"/);
});

test('workspace rename is restricted to the active owner or administrator workspace',()=>{
 const js=read('account.js');
 assert.ok(js.includes("if(active&&(role==='owner'||role==='admin'))"));
 assert.ok(js.includes("method:'PATCH',token:current(),headers:{Prefer:'return=minimal'}"));
 assert.ok(js.includes("تغییر نام فضا"));
});
test('workspace invitations use hashed expiring tokens and guarded role management',()=>{
 const sql=read('supabase/migrations/202612150001_workspace_invitations.sql'),js=read('account.js'),html=read('account.html');
 for(const fragment of ['token_hash text not null unique','expires_at timestamptz not null','accepted_at timestamptz','revoked_at timestamptz','extensions.digest(raw_token,\'sha256\')','auth.jwt()->>\'email\'','u.email_confirmed_at is not null','actor_role is null or actor_role not in (\'owner\',\'admin\')','حذف مالک اصلی مجاز نیست','فقط مالک می‌تواند مدیر جدید دعوت کند'])assert.ok(sql.includes(fragment),fragment);
 for(const fragment of ['create_hesabyar_invitation','accept_hesabyar_invitation','set_hesabyar_member_role','remove_hesabyar_member','revoke_hesabyar_invitation','loadWorkspaceMembers'])assert.ok(js.includes(fragment),fragment);
 for(const fragment of ['id="inviteForm"','id="memberList"','id="invitationList"','id="copyInvite"'])assert.ok(html.includes(fragment),fragment);
});

test('background cloud sync only uploads local-only changes and stops on conflicts',()=>{
 const js=read('account.js'),html=read('account.html');
 for(const fragment of ['automaticSyncTick','setInterval(automaticSyncTick,10000)','localChanged&&remoteChanged','تعارض نسخه','revision=eq.','document.hidden','visibilitychange'])assert.ok(js.includes(fragment),fragment);
 assert.match(html,/id="syncStatus"/);
});

test('automatic sync pauses while offline, stops after sign-out and keeps workspace baselines',()=>{
 const js=read('account.js');
 assert.ok(js.includes("!navigator.onLine"));
 assert.ok(js.includes("function stopAutomaticSync()"));
 assert.ok(js.includes("autoSyncTimer=null;"));
 assert.ok(js.includes("function renderSignedOut(){stopAutomaticSync();"));
 assert.ok(js.includes("autoSyncTimer=setInterval(automaticSyncTick,10000);"));
 assert.doesNotMatch(js,/function startAutomaticSync\(\)\{\s*if\(autoSyncTimer\)clearInterval\(autoSyncTimer\);\s*autoSyncBaseline=null;/);
});

test('automatic sync pauses when local and remote vaults already differ at startup',()=>{
 const js=read('account.js');
 assert.ok(js.includes("autoSyncNeedsReview=false"));
 assert.ok(js.includes("if(localMark!==remoteMark){autoSyncNeedsReview=true;"));
 assert.ok(js.includes("if(autoSyncNeedsReview){"));
 assert.ok(js.includes("Object.keys(value).sort()"));
 assert.ok(js.includes("fingerprint(remote.envelope)===fingerprint(envelope)"));
 assert.ok(js.includes("autoSyncNeedsReview=localMark!==latestMark"));
 assert.ok(js.includes("دو دستگاه هم‌زمان نسخه‌های متفاوت ساخته‌اند"));
 assert.ok(js.includes("ابتدا با ارسال یا دریافت دستی نسخه نهایی را انتخاب کن"));
 assert.ok(js.includes("autoSyncNeedsReview=false;autoSyncBaseline={workspace:id,local:fingerprint(remote.envelope)"));
});

test('automatic sync bootstraps a missing remote vault without overwriting existing cloud data',()=>{
 const js=read('account.js');
 assert.ok(js.includes("if(!autoSyncBaseline||autoSyncBaseline.workspace!==id)"));
 assert.ok(js.includes("if(!remote){"));
 assert.ok(js.includes("اولین نسخه این فضا به‌طور خودکار در ابر ذخیره شد."));
 assert.ok(js.includes("برای نگهداری نسخه دستگاه"));
});

test('workspace invitation RPCs enforce least privilege and one-time acceptance',()=>{
 const sql=read('supabase/migrations/202612150001_workspace_invitations.sql');
 assert.match(sql,/for update/i);
 assert.match(sql,/inv\.expires_at<=now\(\)/i);
 assert.match(sql,/inv\.accepted_at is not null/i);
 assert.match(sql,/inv\.revoked_at is not null/i);
 assert.match(sql,/create unique index if not exists workspace_invitations_one_pending_email_idx/i);
 assert.match(sql,/invite_role is null or invite_role not in/i);
 assert.match(sql,/new_role is null or new_role not in/i);
 assert.match(sql,/actor_role='admin' and exists\(select 1 from public\.workspace_invitations where id=target_invitation and role='admin'\)/i);
 assert.match(sql,/revoke all on function public\.accept_hesabyar_invitation\(text\) from public/i);
 assert.match(sql,/grant execute on function public\.accept_hesabyar_invitation\(text\) to authenticated/i);
 assert.match(sql,/where id=target_invitation and accepted_at is null and revoked_at is null/i);
});
test('workspace membership cannot be changed through direct client table writes',()=>{
 const sql=read('supabase/migrations/202612140001_secure_user_accounts.sql');
 assert.match(sql,/grant select on public\.workspace_members to authenticated/i);
 assert.doesNotMatch(sql,/grant[^;]*insert[^;]*public\.workspace_members/is);
 assert.doesNotMatch(sql,/grant[^;]*delete[^;]*public\.workspace_members/is);
 assert.match(sql,/create policy "membership_read_self_or_admin"/i);
});

test('invitation tokens are placed in URL fragments and removed after acceptance',()=>{
 const js=read('account.js');
 assert.ok(js.includes("url.hash='invite='+encodeURIComponent(invitation.invitation_token)"));
 assert.ok(js.includes("inviteUrl.hash.startsWith('#invite=')"));
 assert.ok(js.includes("inviteUrl.hash='';history.replaceState"));
});

test('local encrypted vault and device key are scoped to the authenticated workspace',()=>{
 const js=read('vault-bootstrap.js'),account=read('account.js');
 for(const fragment of ["function currentVaultKey(){const id=selectedWorkspaceId();return id?'workspace:'+id:'primary'}","function currentDeviceKey(){const id=selectedWorkspaceId();return id?'device-key:'+id:'device-key'}","migrateLegacyVaultToWorkspace","store.put(moved,target)","store.delete('primary')"])assert.ok(js.includes(fragment),fragment);
 for(const fragment of ['activeVaultKey=currentVaultKey();activeDeviceKey=currentDeviceKey();','await vaultSet(env,activeVaultKey||currentVaultKey())',"window.addEventListener('pageshow',event=>{if(event.persisted)"])assert.ok(js.includes(fragment),fragment);
 for(const fragment of ["sessionStorage.setItem(accountUserKey,s.user.id)","vaultRead(workspaceVaultKey(id))","vaultWrite(workspaceVaultKey(id),remote.envelope)","sessionStorage.removeItem(accountUserKey)"])assert.ok(account.includes(fragment),fragment);
});
/i);
 assert.match(sql,/envelope->>'ciphertext' ~ '\^\[A-Za-z0-9\+\/\]\+\=\{0,2\}\
 assert.match(sql,/revoke all on public\.profiles, public\.workspaces, public\.workspace_members, public\.encrypted_vaults from anon/i);
 assert.match(sql,/grant update \(display_name, updated_at\) on public\.profiles/i);
 const hardening=read('supabase/migrations/202612150002_harden_encrypted_vault_constraint.sql');
 assert.match(hardening,/drop constraint if exists encrypted_vault_envelope_format/i);
 assert.match(hardening,/add constraint encrypted_vault_envelope_format check \([\s\S]*\) is true/i);
 assert.match(hardening,/jsonb_object_length\(envelope\) = 8/i);
 assert.match(hardening,/length\(envelope->>'salt'\) = 24/i);
 assert.match(hardening,/length\(envelope->>'iv'\) = 16/i);
 assert.match(hardening,/mod\(length\(envelope->>'ciphertext'\),4\) = 0/i);
 const revisionGuard=read('supabase/migrations/202612150003_guard_vault_revision.sql');
 assert.match(revisionGuard,/new\.revision is distinct from old\.revision \+ 1/i);
 assert.match(revisionGuard,/new\.workspace_id is distinct from old\.workspace_id/i);
 assert.match(revisionGuard,/revoke insert, update on public\.encrypted_vaults from authenticated/i);
 assert.match(revisionGuard,/grant update \(envelope, revision, updated_by, updated_at\)/i);
});


test('expired account sessions are cleared while transient failures are preserved',()=>{
 const js=read('account.js');
 assert.match(js,/error\.status=response\.status/);
 assert.match(js,/if\(err\.status===401\)\{saveSession\(null\);renderSignedOut\(\)/);
 assert.match(js,/نشست حساب منقضی شده است/);
 assert.match(js,/اطلاعات حساب بارگذاری نشد؛ نشستت حفظ شده است/);
});

test('temporary account API failures do not erase the authenticated session',()=>{
 const js=read('account.js');
 assert.match(js,/اطلاعات حساب بارگذاری نشد؛ نشستت حفظ شده است/);
 assert.doesNotMatch(js,/catch\(err\)\{saveSession\(null\);renderSignedOut\(\)/);
 assert.match(js,/saveSession\(null\);renderSignedOut\(\)/);
});

test('workspace role is displayed and viewers cannot upload cloud vault changes',()=>{
 const js=read('account.js'),html=read('account.html');
 assert.ok(js.includes('/rest/v1/workspace_members?select=role'));
 assert.ok(js.includes("if(role==='viewer')throw Error"));
 assert.ok(js.includes("$('cloudUpload').disabled=role==='viewer'"));
 assert.match(html,/id="activeRole"/);
});

test('workspace rename is restricted to the active owner or administrator workspace',()=>{
 const js=read('account.js');
 assert.ok(js.includes("if(active&&(role==='owner'||role==='admin'))"));
 assert.ok(js.includes("method:'PATCH',token:current(),headers:{Prefer:'return=minimal'}"));
 assert.ok(js.includes("تغییر نام فضا"));
});
test('workspace invitations use hashed expiring tokens and guarded role management',()=>{
 const sql=read('supabase/migrations/202612150001_workspace_invitations.sql'),js=read('account.js'),html=read('account.html');
 for(const fragment of ['token_hash text not null unique','expires_at timestamptz not null','accepted_at timestamptz','revoked_at timestamptz','extensions.digest(raw_token,\'sha256\')','auth.jwt()->>\'email\'','u.email_confirmed_at is not null','actor_role is null or actor_role not in (\'owner\',\'admin\')','حذف مالک اصلی مجاز نیست','فقط مالک می‌تواند مدیر جدید دعوت کند'])assert.ok(sql.includes(fragment),fragment);
 for(const fragment of ['create_hesabyar_invitation','accept_hesabyar_invitation','set_hesabyar_member_role','remove_hesabyar_member','revoke_hesabyar_invitation','loadWorkspaceMembers'])assert.ok(js.includes(fragment),fragment);
 for(const fragment of ['id="inviteForm"','id="memberList"','id="invitationList"','id="copyInvite"'])assert.ok(html.includes(fragment),fragment);
});

test('background cloud sync only uploads local-only changes and stops on conflicts',()=>{
 const js=read('account.js'),html=read('account.html');
 for(const fragment of ['automaticSyncTick','setInterval(automaticSyncTick,10000)','localChanged&&remoteChanged','تعارض نسخه','revision=eq.','document.hidden','visibilitychange'])assert.ok(js.includes(fragment),fragment);
 assert.match(html,/id="syncStatus"/);
});

test('automatic sync pauses while offline, stops after sign-out and keeps workspace baselines',()=>{
 const js=read('account.js');
 assert.ok(js.includes("!navigator.onLine"));
 assert.ok(js.includes("function stopAutomaticSync()"));
 assert.ok(js.includes("autoSyncTimer=null;"));
 assert.ok(js.includes("function renderSignedOut(){stopAutomaticSync();"));
 assert.ok(js.includes("autoSyncTimer=setInterval(automaticSyncTick,10000);"));
 assert.doesNotMatch(js,/function startAutomaticSync\(\)\{\s*if\(autoSyncTimer\)clearInterval\(autoSyncTimer\);\s*autoSyncBaseline=null;/);
});

test('automatic sync pauses when local and remote vaults already differ at startup',()=>{
 const js=read('account.js');
 assert.ok(js.includes("autoSyncNeedsReview=false"));
 assert.ok(js.includes("if(localMark!==remoteMark){autoSyncNeedsReview=true;"));
 assert.ok(js.includes("if(autoSyncNeedsReview){"));
 assert.ok(js.includes("Object.keys(value).sort()"));
 assert.ok(js.includes("fingerprint(remote.envelope)===fingerprint(envelope)"));
 assert.ok(js.includes("autoSyncNeedsReview=localMark!==latestMark"));
 assert.ok(js.includes("دو دستگاه هم‌زمان نسخه‌های متفاوت ساخته‌اند"));
 assert.ok(js.includes("ابتدا با ارسال یا دریافت دستی نسخه نهایی را انتخاب کن"));
 assert.ok(js.includes("autoSyncNeedsReview=false;autoSyncBaseline={workspace:id,local:fingerprint(remote.envelope)"));
});

test('automatic sync bootstraps a missing remote vault without overwriting existing cloud data',()=>{
 const js=read('account.js');
 assert.ok(js.includes("if(!autoSyncBaseline||autoSyncBaseline.workspace!==id)"));
 assert.ok(js.includes("if(!remote){"));
 assert.ok(js.includes("اولین نسخه این فضا به‌طور خودکار در ابر ذخیره شد."));
 assert.ok(js.includes("برای نگهداری نسخه دستگاه"));
});

test('workspace invitation RPCs enforce least privilege and one-time acceptance',()=>{
 const sql=read('supabase/migrations/202612150001_workspace_invitations.sql');
 assert.match(sql,/for update/i);
 assert.match(sql,/inv\.expires_at<=now\(\)/i);
 assert.match(sql,/inv\.accepted_at is not null/i);
 assert.match(sql,/inv\.revoked_at is not null/i);
 assert.match(sql,/create unique index if not exists workspace_invitations_one_pending_email_idx/i);
 assert.match(sql,/invite_role is null or invite_role not in/i);
 assert.match(sql,/new_role is null or new_role not in/i);
 assert.match(sql,/actor_role='admin' and exists\(select 1 from public\.workspace_invitations where id=target_invitation and role='admin'\)/i);
 assert.match(sql,/revoke all on function public\.accept_hesabyar_invitation\(text\) from public/i);
 assert.match(sql,/grant execute on function public\.accept_hesabyar_invitation\(text\) to authenticated/i);
 assert.match(sql,/where id=target_invitation and accepted_at is null and revoked_at is null/i);
});
test('workspace membership cannot be changed through direct client table writes',()=>{
 const sql=read('supabase/migrations/202612140001_secure_user_accounts.sql');
 assert.match(sql,/grant select on public\.workspace_members to authenticated/i);
 assert.doesNotMatch(sql,/grant[^;]*insert[^;]*public\.workspace_members/is);
 assert.doesNotMatch(sql,/grant[^;]*delete[^;]*public\.workspace_members/is);
 assert.match(sql,/create policy "membership_read_self_or_admin"/i);
});

test('invitation tokens are placed in URL fragments and removed after acceptance',()=>{
 const js=read('account.js');
 assert.ok(js.includes("url.hash='invite='+encodeURIComponent(invitation.invitation_token)"));
 assert.ok(js.includes("inviteUrl.hash.startsWith('#invite=')"));
 assert.ok(js.includes("inviteUrl.hash='';history.replaceState"));
});

test('local encrypted vault and device key are scoped to the authenticated workspace',()=>{
 const js=read('vault-bootstrap.js'),account=read('account.js');
 for(const fragment of ["function currentVaultKey(){const id=selectedWorkspaceId();return id?'workspace:'+id:'primary'}","function currentDeviceKey(){const id=selectedWorkspaceId();return id?'device-key:'+id:'device-key'}","migrateLegacyVaultToWorkspace","store.put(moved,target)","store.delete('primary')"])assert.ok(js.includes(fragment),fragment);
 for(const fragment of ['activeVaultKey=currentVaultKey();activeDeviceKey=currentDeviceKey();','await vaultSet(env,activeVaultKey||currentVaultKey())',"window.addEventListener('pageshow',event=>{if(event.persisted)"])assert.ok(js.includes(fragment),fragment);
 for(const fragment of ["sessionStorage.setItem(accountUserKey,s.user.id)","vaultRead(workspaceVaultKey(id))","vaultWrite(workspaceVaultKey(id),remote.envelope)","sessionStorage.removeItem(accountUserKey)"])assert.ok(account.includes(fragment),fragment);
});
/i);
 assert.match(sql,/revoke all on public\.profiles, public\.workspaces, public\.workspace_members, public\.encrypted_vaults from anon/i);
 assert.match(sql,/grant update \(display_name, updated_at\) on public\.profiles/i);
 const hardening=read('supabase/migrations/202612150002_harden_encrypted_vault_constraint.sql');
 assert.match(hardening,/drop constraint if exists encrypted_vault_envelope_format/i);
 assert.match(hardening,/add constraint encrypted_vault_envelope_format check \([\s\S]*\) is true/i);
 assert.match(hardening,/jsonb_object_length\(envelope\) = 8/i);
 assert.match(hardening,/length\(envelope->>'salt'\) = 24/i);
 assert.match(hardening,/length\(envelope->>'iv'\) = 16/i);
 assert.match(hardening,/mod\(length\(envelope->>'ciphertext'\),4\) = 0/i);
 const revisionGuard=read('supabase/migrations/202612150003_guard_vault_revision.sql');
 assert.match(revisionGuard,/new\.revision is distinct from old\.revision \+ 1/i);
 assert.match(revisionGuard,/new\.workspace_id is distinct from old\.workspace_id/i);
 assert.match(revisionGuard,/revoke insert, update on public\.encrypted_vaults from authenticated/i);
 assert.match(revisionGuard,/grant update \(envelope, revision, updated_by, updated_at\)/i);
});


test('expired account sessions are cleared while transient failures are preserved',()=>{
 const js=read('account.js');
 assert.match(js,/error\.status=response\.status/);
 assert.match(js,/if\(err\.status===401\)\{saveSession\(null\);renderSignedOut\(\)/);
 assert.match(js,/نشست حساب منقضی شده است/);
 assert.match(js,/اطلاعات حساب بارگذاری نشد؛ نشستت حفظ شده است/);
});

test('temporary account API failures do not erase the authenticated session',()=>{
 const js=read('account.js');
 assert.match(js,/اطلاعات حساب بارگذاری نشد؛ نشستت حفظ شده است/);
 assert.doesNotMatch(js,/catch\(err\)\{saveSession\(null\);renderSignedOut\(\)/);
 assert.match(js,/saveSession\(null\);renderSignedOut\(\)/);
});

test('workspace role is displayed and viewers cannot upload cloud vault changes',()=>{
 const js=read('account.js'),html=read('account.html');
 assert.ok(js.includes('/rest/v1/workspace_members?select=role'));
 assert.ok(js.includes("if(role==='viewer')throw Error"));
 assert.ok(js.includes("$('cloudUpload').disabled=role==='viewer'"));
 assert.match(html,/id="activeRole"/);
});

test('workspace rename is restricted to the active owner or administrator workspace',()=>{
 const js=read('account.js');
 assert.ok(js.includes("if(active&&(role==='owner'||role==='admin'))"));
 assert.ok(js.includes("method:'PATCH',token:current(),headers:{Prefer:'return=minimal'}"));
 assert.ok(js.includes("تغییر نام فضا"));
});
test('workspace invitations use hashed expiring tokens and guarded role management',()=>{
 const sql=read('supabase/migrations/202612150001_workspace_invitations.sql'),js=read('account.js'),html=read('account.html');
 for(const fragment of ['token_hash text not null unique','expires_at timestamptz not null','accepted_at timestamptz','revoked_at timestamptz','extensions.digest(raw_token,\'sha256\')','auth.jwt()->>\'email\'','u.email_confirmed_at is not null','actor_role is null or actor_role not in (\'owner\',\'admin\')','حذف مالک اصلی مجاز نیست','فقط مالک می‌تواند مدیر جدید دعوت کند'])assert.ok(sql.includes(fragment),fragment);
 for(const fragment of ['create_hesabyar_invitation','accept_hesabyar_invitation','set_hesabyar_member_role','remove_hesabyar_member','revoke_hesabyar_invitation','loadWorkspaceMembers'])assert.ok(js.includes(fragment),fragment);
 for(const fragment of ['id="inviteForm"','id="memberList"','id="invitationList"','id="copyInvite"'])assert.ok(html.includes(fragment),fragment);
});

test('background cloud sync only uploads local-only changes and stops on conflicts',()=>{
 const js=read('account.js'),html=read('account.html');
 for(const fragment of ['automaticSyncTick','setInterval(automaticSyncTick,10000)','localChanged&&remoteChanged','تعارض نسخه','revision=eq.','document.hidden','visibilitychange'])assert.ok(js.includes(fragment),fragment);
 assert.match(html,/id="syncStatus"/);
});

test('automatic sync pauses while offline, stops after sign-out and keeps workspace baselines',()=>{
 const js=read('account.js');
 assert.ok(js.includes("!navigator.onLine"));
 assert.ok(js.includes("function stopAutomaticSync()"));
 assert.ok(js.includes("autoSyncTimer=null;"));
 assert.ok(js.includes("function renderSignedOut(){stopAutomaticSync();"));
 assert.ok(js.includes("autoSyncTimer=setInterval(automaticSyncTick,10000);"));
 assert.doesNotMatch(js,/function startAutomaticSync\(\)\{\s*if\(autoSyncTimer\)clearInterval\(autoSyncTimer\);\s*autoSyncBaseline=null;/);
});

test('automatic sync pauses when local and remote vaults already differ at startup',()=>{
 const js=read('account.js');
 assert.ok(js.includes("autoSyncNeedsReview=false"));
 assert.ok(js.includes("if(localMark!==remoteMark){autoSyncNeedsReview=true;"));
 assert.ok(js.includes("if(autoSyncNeedsReview){"));
 assert.ok(js.includes("Object.keys(value).sort()"));
 assert.ok(js.includes("fingerprint(remote.envelope)===fingerprint(envelope)"));
 assert.ok(js.includes("autoSyncNeedsReview=localMark!==latestMark"));
 assert.ok(js.includes("دو دستگاه هم‌زمان نسخه‌های متفاوت ساخته‌اند"));
 assert.ok(js.includes("ابتدا با ارسال یا دریافت دستی نسخه نهایی را انتخاب کن"));
 assert.ok(js.includes("autoSyncNeedsReview=false;autoSyncBaseline={workspace:id,local:fingerprint(remote.envelope)"));
});

test('automatic sync bootstraps a missing remote vault without overwriting existing cloud data',()=>{
 const js=read('account.js');
 assert.ok(js.includes("if(!autoSyncBaseline||autoSyncBaseline.workspace!==id)"));
 assert.ok(js.includes("if(!remote){"));
 assert.ok(js.includes("اولین نسخه این فضا به‌طور خودکار در ابر ذخیره شد."));
 assert.ok(js.includes("برای نگهداری نسخه دستگاه"));
});

test('workspace invitation RPCs enforce least privilege and one-time acceptance',()=>{
 const sql=read('supabase/migrations/202612150001_workspace_invitations.sql');
 assert.match(sql,/for update/i);
 assert.match(sql,/inv\.expires_at<=now\(\)/i);
 assert.match(sql,/inv\.accepted_at is not null/i);
 assert.match(sql,/inv\.revoked_at is not null/i);
 assert.match(sql,/create unique index if not exists workspace_invitations_one_pending_email_idx/i);
 assert.match(sql,/invite_role is null or invite_role not in/i);
 assert.match(sql,/new_role is null or new_role not in/i);
 assert.match(sql,/actor_role='admin' and exists\(select 1 from public\.workspace_invitations where id=target_invitation and role='admin'\)/i);
 assert.match(sql,/revoke all on function public\.accept_hesabyar_invitation\(text\) from public/i);
 assert.match(sql,/grant execute on function public\.accept_hesabyar_invitation\(text\) to authenticated/i);
 assert.match(sql,/where id=target_invitation and accepted_at is null and revoked_at is null/i);
});
test('workspace membership cannot be changed through direct client table writes',()=>{
 const sql=read('supabase/migrations/202612140001_secure_user_accounts.sql');
 assert.match(sql,/grant select on public\.workspace_members to authenticated/i);
 assert.doesNotMatch(sql,/grant[^;]*insert[^;]*public\.workspace_members/is);
 assert.doesNotMatch(sql,/grant[^;]*delete[^;]*public\.workspace_members/is);
 assert.match(sql,/create policy "membership_read_self_or_admin"/i);
});

test('invitation tokens are placed in URL fragments and removed after acceptance',()=>{
 const js=read('account.js');
 assert.ok(js.includes("url.hash='invite='+encodeURIComponent(invitation.invitation_token)"));
 assert.ok(js.includes("inviteUrl.hash.startsWith('#invite=')"));
 assert.ok(js.includes("inviteUrl.hash='';history.replaceState"));
});

test('local encrypted vault and device key are scoped to the authenticated workspace',()=>{
 const js=read('vault-bootstrap.js'),account=read('account.js');
 for(const fragment of ["function currentVaultKey(){const id=selectedWorkspaceId();return id?'workspace:'+id:'primary'}","function currentDeviceKey(){const id=selectedWorkspaceId();return id?'device-key:'+id:'device-key'}","migrateLegacyVaultToWorkspace","store.put(moved,target)","store.delete('primary')"])assert.ok(js.includes(fragment),fragment);
 for(const fragment of ['activeVaultKey=currentVaultKey();activeDeviceKey=currentDeviceKey();','await vaultSet(env,activeVaultKey||currentVaultKey())',"window.addEventListener('pageshow',event=>{if(event.persisted)"])assert.ok(js.includes(fragment),fragment);
 for(const fragment of ["sessionStorage.setItem(accountUserKey,s.user.id)","vaultRead(workspaceVaultKey(id))","vaultWrite(workspaceVaultKey(id),remote.envelope)","sessionStorage.removeItem(accountUserKey)"])assert.ok(account.includes(fragment),fragment);
});
