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

test('cloud restore atomically verifies the local envelope, preserves it, and replaces it in one IndexedDB transaction',()=>{
 const js=read('account.js');
 const helper=js.slice(js.indexOf('async function vaultReplaceWithBackup'),js.indexOf('function validEnvelope'));
 assert.ok(helper.includes("db.transaction('vault','readwrite')"));
 assert.ok(helper.includes('store.get(key)'));
 assert.ok(helper.includes('JSON.stringify(current)!==JSON.stringify(expected)'));
 assert.ok(helper.includes('store.put(current,backupKey)'));
 assert.ok(helper.includes('store.put(replacement,key)'));
 assert.ok(helper.includes('tx.oncomplete'));
 assert.match(js,/await vaultReplaceWithBackup\(workspaceVaultKey\(id\),local,remote\.envelope,recoveryKey\)/);
 assert.doesNotMatch(js,/if\(local\)await vaultWrite\('pre-cloud-restore:/);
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
 assert.match(js,/if\(stillSame\)\{saveSession\(null\);renderSignedOut\(\)\}/);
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
 for(const fragment of ['token_hash text not null unique','expires_at timestamptz not null','accepted_at timestamptz','revoked_at timestamptz','public.hesabyar_pgcrypto_digest(raw_token,\'sha256\')','auth.jwt()->>\'email\'','u.email_confirmed_at is not null','actor_role is null or actor_role not in (\'owner\',\'admin\')','حذف مالک اصلی مجاز نیست','فقط مالک می‌تواند مدیر جدید دعوت کند'])assert.ok(sql.includes(fragment),fragment);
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
 assert.match(js,/if\(!result\.length\)\{\s*const latest=await remoteVault\(id\);\s*autoSyncNeedsReview=true;/);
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

test('vault writes stop and preserve local recovery data if account or workspace identity changes after unlock',()=>{
 const js=read('vault-bootstrap.js');
 assert.match(js,/function assertVaultIdentity\(\)[\s\S]*?currentVaultKey\(\),device=currentDeviceKey\(\)/);
 assert.match(js,/selected!==activeVaultKey\|\|device!==activeDeviceKey/);
 assert.match(js,/enterVaultConflict\(activeVaultKey\|\|selected,reason\)/);
 const persist=js.slice(js.indexOf('async function persistNow'),js.indexOf('function schedule'));
 assert.match(persist,/assertVaultIdentity\(\);[\s\S]*?const target=revision/);
 assert.match(persist,/await seal\([\s\S]*?assertVaultIdentity\(\);[\s\S]*?vaultCompareAndSet\(env,key,expected\)/);
 assert.match(js,/حساب یا فضای مالی این تب پس از بازشدن مخزن تغییر کرده است/);
});

test('local encrypted vault and device key are scoped to the authenticated workspace',()=>{
 const js=read('vault-bootstrap.js'),account=read('account.js');
 for(const fragment of ["function currentVaultKey(){const id=selectedWorkspaceId();return id?'workspace:'+id:'primary'}","function currentDeviceKey(){const id=selectedWorkspaceId();return id?'device-key:'+id:'device-key'}","migrateLegacyVaultToWorkspace","store.put(moved,target)","store.delete('primary')"])assert.ok(js.includes(fragment),fragment);
 for(const fragment of ['activeVaultKey=currentVaultKey();activeDeviceKey=currentDeviceKey();','await vaultCompareAndSet(env,key,expected)','lastPersistedEnvelope=copy(env)',"window.addEventListener('pageshow',event=>{if(event.persisted)"])assert.ok(js.includes(fragment),fragment);
 assert.ok(js.includes("new CustomEvent('hesabyar-vault-conflict'"),'cross-tab vault conflict event');
 assert.ok(js.includes("pre-recovery:'+targetKey"),'previous vault backup before recovery replacement');
 assert.ok(js.includes('if(hasExisting&&!confirm('),'explicit confirmation before replacing an existing vault');
 assert.ok(js.includes('legacyVault=rawGet(VAULT_KEY)'),'legacy localStorage vault is included in recovery confirmation');
 assert.ok(js.includes('vaultCompareAndSet(vaultEnv,targetKey,existingVault||null)'),'recovery uses atomic compare-and-set');
 assert.ok(js.includes('vaultCompareAndSet(env,activeVaultKey,null)'),'first vault creation cannot overwrite another tab');
 assert.ok(js.includes('catch(deviceError){await vaultDeleteDeviceKey(activeDeviceKey);throw Error('),'device-key failure must preserve the newly encrypted vault');
 for(const fragment of ["sessionStorage.setItem(accountUserKey,s.user.id)","vaultRead(workspaceVaultKey(id))","vaultWrite(workspaceVaultKey(id),remote.envelope)","sessionStorage.removeItem(accountUserKey)"])assert.ok(account.includes(fragment),fragment);
});


test('workspace RPCs use a locked search path and least-privilege execute grants',()=>{
 const migrations=[
  ['supabase/migrations/202612140001_secure_user_accounts.sql',['is_workspace_member','has_workspace_role','create_hesabyar_workspace']],
  ['supabase/migrations/202612150001_workspace_invitations.sql',['create_hesabyar_invitation','accept_hesabyar_invitation','set_hesabyar_member_role','remove_hesabyar_member','revoke_hesabyar_invitation']]
 ];
 for(const [file,names] of migrations){
  const sql=read(file);
  for(const name of names){
   const match=sql.match(new RegExp('create or replace function public\\.'+name+'\\b[\\s\\S]*?\\$\\$;','i'));
   assert.ok(match,'missing RPC/function definition: '+name);
   assert.match(match[0],/security definer/i,name+' must execute with controlled privileges');
   assert.match(match[0],/set search_path\s*=\s*''/i,name+' must use an empty search_path');
   assert.match(sql,new RegExp('revoke all on function public\\.'+name+'\\s*\\(','i'),'PUBLIC execute must be revoked for '+name);
   assert.match(sql,new RegExp('grant execute on function public\\.'+name+'\\s*\\([^;]*\\) to authenticated','i'),'only authenticated users should receive execute for '+name);
  }
 }
 const invitations=read('supabase/migrations/202612150001_workspace_invitations.sql');
 assert.match(invitations,/revoke all on public\.workspace_invitations from anon, authenticated/i);
 assert.match(invitations,/grant select on public\.workspace_invitations to authenticated/i);
 assert.doesNotMatch(invitations,/grant[^;]*(?:insert|update|delete)[^;]*public\.workspace_invitations/is);
});

test('authenticated API retries stay bound to the initiating account during account switches',()=>{
 const js=read('account.js');
 assert.ok(js.includes("const boundUserId=token&&initialSession?.access_token===token?initialSession.user?.id:null"));
 assert.ok(js.includes("if(response.status===401&&retry&&boundUserId)"));
 assert.ok(js.includes("session?.user?.id!==boundUserId"));
 assert.ok(js.includes("latest?.user?.id!==boundUserId"));
 assert.ok(js.includes("const stillSame=readSession()?.user?.id===boundUserId&&readSession()?.refresh_token===outcome.refreshToken"));
 assert.ok(js.includes("const refreshInFlight=new Map()"));
 assert.ok(js.includes("let task=refreshInFlight.get(session.refresh_token)"));
 assert.ok(js.includes("task={refreshToken,promise:null}"));
 assert.ok(js.includes("refreshInFlight.set(refreshToken,task)"));
 assert.ok(js.includes("if(refreshInFlight.get(refreshToken)===task)refreshInFlight.delete(refreshToken)"));
});


test('cloud sync binds each operation to the workspace selected when the user clicked',()=>{
 const js=read('account.js');
 assert.ok(js.includes('function assertCloudContext(userId,workspaceId)'));
 assert.ok(js.includes('async function workspaceId(expectedUserId,expectedWorkspaceId=activeWorkspace())'));
 assert.ok(js.includes('if(activeWorkspace()!==expectedWorkspaceId)throw Error'));
 assert.ok(js.includes('const session=assertSelection()'));
 assert.ok(js.includes('const rows=await request(\'/rest/v1/workspaces?select=id&order=created_at.asc\''));
 assert.ok(js.includes('assertSelection();'));
 assert.ok(js.includes('const syncUserId=readSession()?.user?.id,syncWorkspaceId=activeWorkspace()'));
 assert.equal((js.match(/workspaceId\(syncUserId,syncWorkspaceId\)/g)||[]).length,2,'upload and restore must use the initiating workspace snapshot');
 assert.match(js,/await remoteVault\(id\);assertCloudContext\(syncUserId,id\)/);
 assert.match(js,/await vaultRead\(workspaceVaultKey\(id\)\);assertCloudContext\(syncUserId,id\)/);
 assert.ok(js.includes('updated_by:syncUserId'));
});
 
test('automatic sync also aborts when the selected workspace changes during workspace lookup',()=>{
 const js=read('account.js');
 const tick=js.slice(js.indexOf('async function automaticSyncTick'),js.indexOf('function stopAutomaticSync'));
 assert.match(tick,/const syncUserId=readSession\(\)\?\.user\?\.id,syncWorkspaceId=activeWorkspace\(\)/);
 assert.match(tick,/await workspaceId\(syncUserId,syncWorkspaceId\);assertCloudContext\(syncUserId,id\)/);
 assert.match(tick,/activeWorkspace\(\)===syncWorkspaceId/);
});

 
test('member-management UI rechecks the live role and clears stale member and invitation data after demotion',()=>{
 const js=read('account.js');
 const loader=js.slice(js.indexOf('async function loadWorkspaceMembers'),js.indexOf("$('inviteForm').addEventListener"));
 assert.match(loader,/role=await activeRole\(id\);\s*guard\(\)/);
 assert.match(loader,/const confirmedRole=await activeRole\(id\);\s*guard\(\)/);
 assert.match(loader,/if\(confirmedRole!=='owner'&&confirmedRole!=='admin'\)\{clearMemberManagement\(\);return\}/);
 assert.match(loader,/\$\('memberList'\)\.replaceChildren\(\)/);
 assert.match(loader,/\$\('invitationList'\)\.replaceChildren\(\)/);
 assert.match(loader,/\$\('memberManagement'\)\.hidden=true/);
});


test('membership role changes and removals lock actor and target rows during authorization',()=>{
 const sql=read('supabase/migrations/202612200001_serialize_workspace_membership_admin.sql');
 const roleFn=sql.split('create or replace function public.set_hesabyar_member_role')[1].split('create or replace function public.remove_hesabyar_member')[0];
 const removeFn=sql.split('create or replace function public.remove_hesabyar_member')[1];
 for(const fn of [roleFn,removeFn]){
  assert.match(fn,/where workspace_id=target_workspace and user_id=auth\.uid\(\)\s+for update/i,'actor membership must be locked');
  assert.match(fn,/where workspace_id=target_workspace and user_id=target_user\s+for update/i,'target membership must be locked');
  assert.match(fn,/security definer set search_path=''/i);
 }
 assert.match(sql,/revoke all on function public\.remove_hesabyar_member\(uuid,uuid\) from public/i);
 assert.match(sql,/grant execute on function public\.remove_hesabyar_member\(uuid,uuid\) to authenticated/i);
});


test('cloud vault writes lock the membership row against concurrent demotion or removal',()=>{
 const sql=read('supabase/migrations/202612200001_serialize_workspace_membership_admin.sql');
 assert.match(sql,/create or replace function public\\.guard_hesabyar_vault_membership/i);
 assert.match(sql,/returns trigger language plpgsql security definer set search_path=''/i);
 assert.match(sql,/where workspace_id=new\\.workspace_id and user_id=\\(select auth\\.uid\\(\\)\\)\\s+for share/i);
 assert.match(sql,/member_role not in \\('owner','admin','editor'\\)/i);
 assert.match(sql,/new\\.updated_by is distinct from \\(select auth\\.uid\\(\\)\\)/i);
 assert.match(sql,/create trigger guard_hesabyar_vault_membership\\s+before insert or update on public\\.encrypted_vaults/i);
});


test('account loading ignores stale profile, workspace, and member-list responses after account or workspace switches',()=>{
 const js=read('account.js');
 assert.match(js,/let accountLoadGeneration=0/);
 assert.match(js,/const generation=\+\+accountLoadGeneration/);
 assert.match(js,/generation!==accountLoadGeneration\|\|latest\?\.user\?\.id!==s\.user\.id/);
 assert.match(js,/await request\('\/rest\/v1\/profiles[\s\S]*?assertCurrent\(\)/);
 assert.match(js,/await request\('\/rest\/v1\/workspaces[\s\S]*?assertCurrent\(\)/);
 assert.match(js,/await activeRole\(activeWorkspace\(\)\):null;\s*assertCurrent\(\)/);
 assert.match(js,/await loadWorkspaceMembers\(activeWorkspace\(\),role,assertCurrent\);\s*assertCurrent\(\)/);
 assert.match(js,/Promise\.all\(\[[\s\S]*?\]\);\s*guard\(\);\s*\$\('memberList'\)\.replaceChildren\(\)/);
 assert.match(js,/function renderSignedOut\(\)\{accountLoadGeneration\+\+/);
 assert.match(js,/\$\('signOut'\)\.addEventListener\('click',async\(\)=>\{\s*accountLoadGeneration\+\+;const signingOutGeneration=\+\+authFlowGeneration/);
 assert.match(js,/const signingOutUserId=readSession\(\)\?\.user\?\.id/);
 assert.match(js,/authFlowGeneration===signingOutGeneration\)message\('نشست محلی بسته شد/);
 assert.match(js,/if\(readSession\(\)\?\.user\?\.id!==signingOutUserId\|\|authFlowGeneration!==signingOutGeneration\)return/);
});


test('invitation administration locks the initiating membership against concurrent role changes',()=>{
 const sql=read('supabase/migrations/202612200002_serialize_invitation_admin.sql');
 const create=sql.split('create or replace function public.create_hesabyar_invitation')[1].split('create or replace function public.revoke_hesabyar_invitation')[0];
 const revoke=sql.split('create or replace function public.revoke_hesabyar_invitation')[1];
 for(const fn of [create,revoke]){
  assert.match(fn,/security definer set search_path=''/i);
  assert.match(fn,/where m\.workspace_id=[^;\n]+and m\.user_id=auth\.uid\(\)\s+for share/i,'actor membership must be locked before invitation writes');
 }
 assert.match(revoke,/select workspace_id into invitation_workspace[\s\S]*?for share[\s\S]*?from public\.workspace_invitations where id=target_invitation for update/i,'revocation must lock membership before invitation row');
 assert.match(revoke,/actor_role='admin' and inv\.role='admin'/i);
 assert.match(sql,/revoke all on function public\.create_hesabyar_invitation\(uuid,text,text\) from public/i);
 assert.match(sql,/grant execute on function public\.create_hesabyar_invitation\(uuid,text,text\) to authenticated/i);
 assert.match(sql,/revoke all on function public\.revoke_hesabyar_invitation\(uuid\) from public/i);
 assert.match(sql,/grant execute on function public\.revoke_hesabyar_invitation\(uuid\) to authenticated/i);
});

test('workspace invitation, member administration, and workspace creation UI ignore stale account or workspace responses',()=>{
 const js=read('account.js');
 assert.match(js,/const inviteUserId=readSession\(\)\?\.user\?\.id;let inviteWorkspaceId=''/);
 assert.match(js,/await workspaceId\(inviteUserId\);assertInviteContext\(\)/);
 assert.match(js,/await request\('\/rest\/v1\/rpc\/create_hesabyar_invitation'[\s\S]*?assertInviteContext\(\)/);
 assert.match(js,/await loadWorkspaceMembers\(inviteWorkspaceId,refreshedRole,assertInviteContext\);assertInviteContext\(\)/);
 assert.match(js,/select\.addEventListener\('change',async\(\)=>\{\s*try\{guard\(\);[\s\S]*?guard\(\);message\('نقش عضو تغییر کرد/);
 assert.match(js,/remove\.addEventListener\('click',async\(\)=>\{[\s\S]*?try\{guard\(\);[\s\S]*?guard\(\);message\('عضو حذف شد/);
 assert.match(js,/revoke\.addEventListener\('click',async\(\)=>\{[\s\S]*?guard\(\);[\s\S]*?guard\(\);message\('دعوت‌نامه لغو شد/);
 assert.match(js,/const creatingUserId=readSession\(\)\?\.user\?\.id,creatingWorkspaceId=activeWorkspace\(\)/);
 assert.match(js,/if\(activeWorkspace\(\)!==creatingWorkspaceId\)throw Error/);
 assert.match(js,/await request\('\/rest\/v1\/rpc\/create_hesabyar_workspace'[\s\S]*?assertCreatingUser\(\)/);
});

test('sign-in, sign-up, password recovery, and auth redirects ignore stale asynchronous responses',()=>{
 const js=read('account.js');
 assert.match(js,/let accountLoadGeneration=0,authFlowGeneration=0,resetRequestGeneration=0/);
 assert.match(js,/const beginAuthFlow=\(\)=>\{resetRequestGeneration\+\+;return \+\+authFlowGeneration;\}/);
 assert.match(js,/function switchTab\(tab\)\{beginAuthFlow\(\);/);
 assert.match(js,/const flow=beginAuthFlow\(\)/);
 assert.match(js,/assertAuthFlow\(flow\)/);
 assert.match(js,/if\(flow===authFlowGeneration\)message\(err\.message,true\)/);
 assert.match(js,/if\(resetGeneration===resetRequestGeneration\)message/);
 assert.match(js,/const flow=beginAuthFlow\(\),session=readSession\(\),userId=session\?\.user\?\.id,accessToken=session\?\.access_token/);
 assert.match(js,/assertAuthFlow\(flow\);saveSession\(session\)/);
 assert.match(js,/accountLoadGeneration\+\+;authFlowGeneration\+\+/);
});

test('changing authentication tabs invalidates pending sign-in and sign-up responses',()=>{
 const js=read('account.js');
 assert.match(js,/function switchTab\(tab\)\{beginAuthFlow\(\);/);
 assert.match(js,/const beginAuthFlow=\(\)=>\{resetRequestGeneration\+\+;return \+\+authFlowGeneration;\}/);
});

test('invalid refresh-token responses clear the session and render the signed-out state together',()=>{
 const js=read('account.js');
 assert.match(js,/if\(stillSame\)\{saveSession\(null\);renderSignedOut\(\)\}/);
 assert.match(js,/function renderSignedOut\(\)\{accountLoadGeneration\+\+;stopAutomaticSync\(\);sessionStorage\.removeItem\(accountUserKey\);sessionStorage\.removeItem\(activeWorkspaceKey\);\$\('authPanel'\)\.hidden=false;\$\('profilePanel'\)\.hidden=true\}/);
});

test('account sign-out revokes only the current Supabase session, not every device session',()=>{
 const js=read('account.js');
 assert.ok(js.includes("request('/auth/v1/logout?scope=local',{method:'POST',token:signingOutToken,retry:false})"));
 assert.match(js,/saveSession\\(null\\);sessionStorage\\.removeItem\\(pendingInvitationKey\\);renderSignedOut\\(\\);\\s*if\\(!signingOutToken\\)return/);
 assert.doesNotMatch(js,/request\('\/auth\/v1\/logout'\s*,/);
});

test('refresh requests are deduplicated independently for each refresh token',()=>{
 const js=read('account.js');
 assert.match(js,/const refreshInFlight=new Map\(\)/);
 assert.match(js,/let task=refreshInFlight\.get\(session\.refresh_token\)/);
 assert.match(js,/refreshInFlight\.set\(refreshToken,task\)/);
 assert.match(js,/if\(refreshInFlight\.get\(refreshToken\)===task\)refreshInFlight\.delete\(refreshToken\)/);
});

test('late sign-out responses cannot clear a newer sign-in to the same account',()=>{
 const js=read('account.js');
 assert.match(js,/const signingOutGeneration=\+\+authFlowGeneration/);
 assert.match(js,/if\(readSession\(\)\?\.user\?\.id!==signingOutUserId\|\|authFlowGeneration!==signingOutGeneration\)return/);
 assert.match(js,/authFlowGeneration===signingOutGeneration\)message\('نشست محلی بسته شد/);
});

test('Supabase auth error redirects are sanitized and surfaced instead of silently ignored',()=>{
 const js=read('account.js');
 assert.match(js,/const authError=params\.get\('error'\)\|\|query\.get\('error'\)/);
 assert.match(js,/if\(authError\)\{history\.replaceState\(\{\},'',window\.location\.pathname\);message\('لینک تأیید یا بازیابی معتبر نیست یا منقضی شده است/);
});

test('account tables enforce explicit least-privilege column grants',()=>{
 const sql=read('supabase/migrations/202612200003_least_privilege_account_tables.sql');
 assert.match(sql,/revoke all on table[\s\S]*public\.workspace_invitations[\s\S]*from anon, authenticated/i);
 assert.match(sql,/grant select \(id, display_name\) on public\.profiles to authenticated/i);
 assert.match(sql,/grant update \(display_name, updated_at\) on public\.profiles to authenticated/i);
 assert.match(sql,/grant select \(id, name, created_at\) on public\.workspaces to authenticated/i);
 assert.match(sql,/grant update \(name, updated_at\) on public\.workspaces to authenticated/i);
 assert.match(sql,/grant select \(workspace_id, user_id, role, created_at\)[\s\S]*on public\.workspace_members to authenticated/i);
 assert.match(sql,/grant select \(workspace_id, envelope, revision, updated_at\)[\s\S]*on public\.encrypted_vaults to authenticated/i);
 assert.match(sql,/grant insert \(workspace_id, envelope, revision, updated_by\)[\s\S]*on public\.encrypted_vaults to authenticated/i);
 assert.match(sql,/grant update \(envelope, revision, updated_by, updated_at\)[\s\S]*on public\.encrypted_vaults to authenticated/i);
 assert.match(sql,/grant select \(id, workspace_id, email, role, created_at, expires_at, accepted_at, revoked_at\)[\s\S]*on public\.workspace_invitations to authenticated/i);
 assert.doesNotMatch(sql,/grant\s+(?:select|insert|update|delete|all)[^;]*on public\.workspace_invitations to authenticated/i);
});


test('vault PATCH responses request only columns granted to authenticated users',()=>{
 const js=read('account.js');
 const patchUrls=[...js.matchAll(/request\('(\/rest\/v1\/encrypted_vaults\?[^']+)'\s*,\{method:'PATCH'/g)].map(match=>match[1]);
 assert.equal(patchUrls.length,2,'automatic and manual vault updates must both be covered');
 for(const url of patchUrls){
  assert.match(url,/&select=workspace_id,envelope,revision,updated_at/);
  assert.doesNotMatch(url,/select=\*/);
 }
});


test('account tables and the auth bootstrap trigger revoke inherited PUBLIC privileges',()=>{
 const sql=read('supabase/migrations/202612200004_revoke_public_account_privileges.sql');
 assert.match(sql,/revoke all on table[\\s\\S]*public\\.profiles[\\s\\S]*public\\.workspace_invitations[\\s\\S]*from public/i);
 assert.match(sql,/revoke all on function public\\.handle_new_hesabyar_user\\(\\) from public/i);
});


test('invitation create, accept, and revoke serialize on the same workspace/email scope',()=>{
 const sql=read('supabase/migrations/202612200005_serialize_invitation_lifecycle.sql');
 const create=sql.split('create or replace function public.create_hesabyar_invitation')[1].split('create or replace function public.accept_hesabyar_invitation')[0];
 const accept=sql.split('create or replace function public.accept_hesabyar_invitation')[1].split('create or replace function public.revoke_hesabyar_invitation')[0];
 const revoke=sql.split('create or replace function public.revoke_hesabyar_invitation')[1];
 const lock="pg_advisory_xact_lock(pg_catalog.hashtextextended(";
 for(const fn of [create,accept,revoke]){
  assert.ok(fn.includes(lock),'each lifecycle RPC must take the shared workspace/email lock');
  assert.match(fn,/security definer set search_path=''/i);
 }
 assert.ok(create.indexOf(lock)<create.indexOf('from public.workspace_members'),'create locks the invitation scope before checking membership');
 assert.ok(accept.indexOf(lock)<accept.indexOf('for update'),'accept locks the invitation scope before locking the invitation row');
 assert.ok(revoke.indexOf(lock)<revoke.indexOf('for share'),'revoke locks the invitation scope before locking actor membership');
 assert.match(accept,/insert into public\.workspace_members[\s\S]*?on conflict\(workspace_id,user_id\) do nothing[\s\S]*?if not found then raise exception/i);
 assert.match(create,/exists\(select 1 from public\.workspace_members[\s\S]*?lower\(u\.email\)=clean_email/);
});


test('email verification preserves a pending invitation token across a new browser tab',()=>{
 const js=read('account.js');
 assert.match(js,/signupRedirect=new URL\(window\.location\.pathname,window\.location\.origin\)/);
 assert.match(js,/signupRedirect\.searchParams\.set\('invite',pendingInvite\)/);
 assert.match(js,/const redirectInvite=query\.get\('invite'\)\|\|sessionStorage\.getItem\(pendingInvitationKey\)/);
 assert.match(js,/window\.location\.pathname\+\(redirectInvite\?'#invite='/);
});


test('generated invitation link is cleared when account or active workspace changes',()=>{
 const js=read('account.js');
 assert.match(js,/function clearGeneratedInvitation\(\)\s*\{\s*\$\('inviteResult'\)\.hidden=true;\s*\$\('inviteLink'\)\.textContent='';\s*\}/);
 assert.match(js,/async function loadAccount\(\)\s*\{\s*const s=readSession\(\);if\(!s\?\.access_token\|\|!s\.user\?\.id\)\{renderSignedOut\(\);return false\}\s*clearGeneratedInvitation\(\)/);
 assert.match(js,/function renderSignedOut\(\)[^\n]*clearGeneratedInvitation\(\)/);
 assert.match(js,/choose\.addEventListener\('click',\(\)=>\{assertCurrent\(\);clearGeneratedInvitation\(\);sessionStorage\.setItem\(activeWorkspaceKey,w\.id\)/);
});
