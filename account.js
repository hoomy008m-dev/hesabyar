'use strict';
(()=>{
 const cfg=window.HESABYAR_CLOUD_CONFIG||{};
 const $=id=>document.getElementById(id);
 const status=$('accountStatus');
 const sessionKey='hesabyar_cloud_session_v1';
 let accountLoadGeneration=0,authFlowGeneration=0,resetRequestGeneration=0;
 const beginAuthFlow=()=>{resetRequestGeneration++;return ++authFlowGeneration;};
 const assertAuthFlow=generation=>{if(generation!==authFlowGeneration)throw Error('درخواست احراز هویت قدیمی است؛ نتیجه آن نادیده گرفته شد.');};
 const readSession=()=>{try{return JSON.parse(sessionStorage.getItem(sessionKey)||'null')}catch{return null}};
 const saveSession=s=>s?sessionStorage.setItem(sessionKey,JSON.stringify(s)):sessionStorage.removeItem(sessionKey);
 const configured=()=>/^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(cfg.supabaseUrl||'')&&typeof cfg.supabaseAnonKey==='string'&&cfg.supabaseAnonKey.length>20;
 function message(text,error=false){status.textContent=text;status.dataset.state=error?'error':'ok'}
 const refreshInFlight=new Map();
 async function request(path,{method='GET',body,token,headers={},retry=true}={}){
  if(!configured())throw Error('اتصال ابری هنوز پیکربندی نشده است. ابتدا URL و کلید عمومی پروژه را در cloud-config.js قرار بده.');
  const url=cfg.supabaseUrl.replace(/\/$/,'')+path;
  const initialSession=readSession();
  // Bind authenticated requests to the account that initiated them. Never
  // replay an old account's request with a newly signed-in user's token.
  const boundUserId=token&&initialSession?.access_token===token?initialSession.user?.id:null;
  const makeHeaders=access=>({apikey:cfg.supabaseAnonKey,Authorization:'Bearer '+(access||cfg.supabaseAnonKey),'Content-Type':'application/json',...headers});
  const response=await fetch(url,{method,headers:makeHeaders(token),body:body===undefined?undefined:JSON.stringify(body)});
  const data=await response.json().catch(()=>({}));
  if(response.status===401&&retry&&boundUserId){
   const session=readSession();
   if(session?.user?.id!==boundUserId)throw Error('حساب هنگام اجرای درخواست تغییر کرد؛ برای جلوگیری از جابه‌جایی اطلاعات، عملیات لغو شد.');
   if(session?.access_token&&session.access_token!==token)return request(path,{method,body,token:session.access_token,headers,retry:false});
   if(session?.refresh_token){
    // Share refresh only for the same account/token. A concurrent sign-out or
    // account switch must never lend its replacement token to this request.
    let task=refreshInFlight.get(session.refresh_token);
    if(!task){
     const refreshToken=session.refresh_token,userId=boundUserId;
     const promise=(async()=>{
      const refresh=await fetch(cfg.supabaseUrl.replace(/\/$/,'')+'/auth/v1/token?grant_type=refresh_token',{method:'POST',headers:{apikey:cfg.supabaseAnonKey,'Content-Type':'application/json'},body:JSON.stringify({refresh_token:refreshToken})});
      const renewed=await refresh.json().catch(()=>({}));
      if(refresh.ok&&renewed.access_token){
       const latest=readSession();
       if(latest?.user?.id!==userId||latest?.refresh_token!==refreshToken)return {ok:false,superseded:true,status:refresh.status,data:renewed,refreshToken,userId};
       saveSession(renewed);return {ok:true,session:renewed,userId};
      }
      return {ok:false,status:refresh.status,data:renewed,refreshToken,userId};
     })();
     let tracked;
     task={refreshToken,promise:null};
     tracked=promise.finally(()=>{if(refreshInFlight.get(refreshToken)===task)refreshInFlight.delete(refreshToken)});
     task.promise=tracked;refreshInFlight.set(refreshToken,task);
    }
    const outcome=await task.promise;
    if(outcome.ok){
     if(readSession()?.user?.id!==boundUserId)throw Error('حساب هنگام تمدید نشست تغییر کرد؛ عملیات لغو شد.');
     return request(path,{method,body,token:outcome.session.access_token,headers,retry:false});
    }
    const latest=readSession();
    if(latest?.user?.id!==boundUserId)throw Error('حساب هنگام تمدید نشست تغییر کرد؛ عملیات لغو شد.');
    if(latest?.access_token&&latest.access_token!==token)return request(path,{method,body,token:latest.access_token,headers,retry:false});
    const refreshCode=String(outcome.data.error||outcome.data.code||'').toLowerCase();
    if(outcome.status===400&&['invalid_grant','refresh_token_not_found','invalid_refresh_token'].includes(refreshCode)){
     const stillSame=readSession()?.user?.id===boundUserId&&readSession()?.refresh_token===outcome.refreshToken;
     if(stillSame){saveSession(null);renderSignedOut();}
     throw Error('نشست حساب منقضی شده است؛ دوباره وارد حساب شو.');
    }
   }
  }
  if(!response.ok){const error=Error(data.msg||data.message||data.error_description||data.error||'درخواست ناموفق بود ('+response.status+').');error.status=response.status;throw error;}
  return data;
 }
 const current=()=>readSession()?.access_token||'';
 function assertCloudContext(userId,workspaceId){const session=readSession();if(!userId||session?.user?.id!==userId||!session?.access_token)throw Error('حساب هنگام همگام‌سازی تغییر کرد؛ عملیات متوقف شد.');if(workspaceId&&activeWorkspace()!==workspaceId)throw Error('فضای مالی فعال هنگام همگام‌سازی تغییر کرد؛ عملیات متوقف شد.');return session.access_token;}
 const activeWorkspaceKey='hesabyar_active_workspace_v1', accountUserKey='hesabyar_account_user_v1', pendingInvitationKey='hesabyar_pending_invitation_v1';
 function clearGeneratedInvitation(){ $('inviteResult').hidden=true; $('inviteLink').textContent=''; }
 const activeWorkspace=()=>sessionStorage.getItem(activeWorkspaceKey)||'';
 const workspaceVaultKey=id=>'workspace:'+id;
 function switchTab(tab){beginAuthFlow();document.querySelectorAll('[data-tab]').forEach(b=>b.classList.toggle('active',b.dataset.tab===tab));document.querySelectorAll('[data-panel]').forEach(p=>p.hidden=p.dataset.panel!==tab)}
 document.querySelectorAll('[data-tab]').forEach(b=>b.addEventListener('click',()=>switchTab(b.dataset.tab)));
 $('signUpForm').addEventListener('submit',async e=>{
  e.preventDefault();const button=e.submitter;button.disabled=true;const flow=beginAuthFlow();
  try{
   const inviteUrl=new URL(window.location.href),pendingInvite=inviteUrl.hash.startsWith('#invite=')?new URLSearchParams(inviteUrl.hash.slice(1)).get('invite'):inviteUrl.searchParams.get('invite');
   if(pendingInvite)sessionStorage.setItem(pendingInvitationKey,pendingInvite);
   const signupRedirect=new URL(window.location.pathname,window.location.origin);if(pendingInvite)signupRedirect.searchParams.set('invite',pendingInvite);
   const data=await request('/auth/v1/signup?redirect_to='+encodeURIComponent(signupRedirect.toString()),{method:'POST',body:{email:$('signupEmail').value.trim(),password:$('signupPassword').value, data:{display_name:$('signupName').value.trim()}}});
   assertAuthFlow(flow);
   if(data.access_token){saveSession(data);const loaded=await loadAccount();assertAuthFlow(flow);if(loaded)message('حساب ساخته شد و وارد شدی.')}
   else message('حساب ساخته شد. ایمیل تأیید را باز کن؛ سپس وارد حساب شو.');
  }catch(err){if(flow===authFlowGeneration)message(err.message,true)}finally{button.disabled=false}
 });
 $('signInForm').addEventListener('submit',async e=>{
  e.preventDefault();const button=e.submitter;button.disabled=true;const flow=beginAuthFlow();
  try{const data=await request('/auth/v1/token?grant_type=password',{method:'POST',body:{email:$('loginEmail').value.trim(),password:$('loginPassword').value}});assertAuthFlow(flow);const invitePending=window.location.hash.startsWith('#invite=')||new URLSearchParams(window.location.search).has('invite');saveSession(data);const loaded=await loadAccount();assertAuthFlow(flow);if(loaded&&!invitePending)message('ورود موفق بود.')}
  catch(err){if(flow===authFlowGeneration)message(err.message,true)}finally{button.disabled=false}
 });
 $('resetForm').addEventListener('submit',async e=>{
  e.preventDefault();const button=e.submitter;button.disabled=true;const resetGeneration=++resetRequestGeneration;
  try{await request('/auth/v1/recover?redirect_to='+encodeURIComponent(window.location.origin+window.location.pathname),{method:'POST',body:{email:$('resetEmail').value.trim()}});if(resetGeneration===resetRequestGeneration)message('اگر این ایمیل ثبت شده باشد، لینک بازیابی ارسال می‌شود.')}
  catch(err){if(resetGeneration===resetRequestGeneration)message(err.message,true)}finally{button.disabled=false}
 });
 $('recoveryForm').addEventListener('submit',async e=>{
  e.preventDefault();const button=e.submitter;button.disabled=true;const flow=beginAuthFlow(),session=readSession(),userId=session?.user?.id,accessToken=session?.access_token;
  try{
   if(!accessToken||!userId)throw Error('نشست بازیابی معتبر نیست؛ دوباره از لینک ایمیل وارد شو.');
   await request('/auth/v1/user',{method:'PUT',token:accessToken,body:{password:$('newPassword').value}});
   assertAuthFlow(flow);if(readSession()?.user?.id!==userId)throw Error('حساب هنگام بازیابی تغییر کرد؛ نتیجه قدیمی نادیده گرفته شد.');
   $('recoveryPanel').hidden=true;$('newPassword').value='';
   await loadAccount();assertAuthFlow(flow);message('گذرواژه جدید با موفقیت ذخیره شد.');
  }catch(err){if(flow===authFlowGeneration)message(err.message,true)}finally{button.disabled=false}
 });
 $('profileForm').addEventListener('submit',async e=>{
  e.preventDefault();const button=e.submitter;button.disabled=true;
  try{await request('/rest/v1/profiles?id=eq.'+encodeURIComponent(readSession().user.id),{method:'PATCH',token:current(),headers:{Prefer:'return=minimal'},body:{display_name:$('profileName').value.trim(),updated_at:new Date().toISOString()}});message('پروفایل ذخیره شد.')}
  catch(err){message(err.message,true)}finally{button.disabled=false}
 });
 $('signOut').addEventListener('click',async()=>{
  const signingOutToken=current();
  accountLoadGeneration++;const signingOutGeneration=++authFlowGeneration;
  stopAutomaticSync();
  // Local sign-out must not wait for a network request: a stalled/offline
  // Supabase endpoint must never leave the old account active in this tab.
  saveSession(null);sessionStorage.removeItem(pendingInvitationKey);renderSignedOut();
  if(!signingOutToken)return;
  try{
   await request('/auth/v1/logout?scope=local',{method:'POST',token:signingOutToken,retry:false});
  }catch(err){
   // A later sign-in may already be in progress. Never let this old response
   // alter the newer authentication UI or session.
   if(authFlowGeneration===signingOutGeneration&&!readSession())message('از این دستگاه خارج شدی؛ ارتباط با سرور برای بستن نشست ابری برقرار نشد: '+err.message,true);
  }
 });
 const vaultDatabase=()=>new Promise((resolve,reject)=>{
  const req=indexedDB.open('hesabyar-secure-vault',1);
  req.onupgradeneeded=()=>{if(!req.result.objectStoreNames.contains('vault'))req.result.createObjectStore('vault')};
  req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error||Error('بازکردن مخزن محلی ناموفق بود.'));
 });
 async function vaultRead(key){
  const db=await vaultDatabase();return new Promise((resolve,reject)=>{
   const tx=db.transaction('vault','readonly'),req=tx.objectStore('vault').get(key);
   req.onsuccess=()=>resolve(req.result||null);req.onerror=()=>reject(req.error||Error('خواندن مخزن محلی ناموفق بود.'));
   tx.oncomplete=()=>db.close();tx.onerror=()=>{db.close();reject(tx.error||Error('خواندن مخزن محلی ناموفق بود.'))};
  });
 }
 async function vaultWrite(key,value){
  const db=await vaultDatabase();return new Promise((resolve,reject)=>{
   const tx=db.transaction('vault','readwrite');tx.objectStore('vault').put(value,key);
   tx.oncomplete=()=>{db.close();resolve()};tx.onerror=()=>{db.close();reject(tx.error||Error('ذخیره مخزن محلی ناموفق بود.'))};
   tx.onabort=()=>{db.close();reject(tx.error||Error('ذخیره مخزن محلی لغو شد.'))};
  });
 }
 async function vaultReplaceWithBackup(key,expected,replacement,backupKey){
  const db=await vaultDatabase();
  return new Promise((resolve,reject)=>{
   const tx=db.transaction('vault','readwrite'),store=tx.objectStore('vault');
   let failure=null;
   const req=store.get(key);
   req.onsuccess=()=>{
    const current=req.result||null;
    if(JSON.stringify(current)!==JSON.stringify(expected)){
     failure=Error('نسخه محلی هنگام دریافت از ابر تغییر کرده است؛ برای جلوگیری از حذف تغییرات، دریافت لغو شد.');
     try{tx.abort()}catch{}
     return;
    }
    if(current&&backupKey)store.put(current,backupKey);
    store.put(replacement,key);
   };
   req.onerror=()=>{failure=req.error||Error('بررسی نسخه محلی ناموفق بود.');try{tx.abort()}catch{}};
   tx.oncomplete=()=>{db.close();resolve()};
   tx.onerror=()=>{db.close();reject(failure||tx.error||Error('ذخیره اتمی نسخه ابری ناموفق بود.'))};
   tx.onabort=()=>{db.close();reject(failure||tx.error||Error('ذخیره اتمی نسخه ابری لغو شد.'))};
  });
 }
 function validEnvelope(e){
  if(!e||e.format!=='hesabyar-vault'||e.version!==1||e.algorithm!=='AES-256-GCM'||e.kdf!=='PBKDF2-SHA-256'||!Number.isInteger(e.iterations)||e.iterations<200000||e.iterations>1000000||typeof e.salt!=='string'||typeof e.iv!=='string'||typeof e.ciphertext!=='string')return false;
  try{return atob(e.salt).length===16&&atob(e.iv).length===12&&atob(e.ciphertext).length>=16&&atob(e.ciphertext).length<=50*1024*1024+16}catch{return false}
 }
 async function workspaceId(expectedUserId,expectedWorkspaceId=activeWorkspace()){
  const assertSelection=()=>{
   const session=readSession();
   if(expectedUserId&&session?.user?.id!==expectedUserId)throw Error('حساب هنگام انتخاب فضای مالی تغییر کرد؛ عملیات متوقف شد.');
   if(activeWorkspace()!==expectedWorkspaceId)throw Error('فضای مالی هنگام دریافت فهرست تغییر کرد؛ عملیات متوقف شد.');
   return session;
  };
  const session=assertSelection();
  const rows=await request('/rest/v1/workspaces?select=id&order=created_at.asc',{token:session?.access_token||current()});
  assertSelection();
  if(!rows.length)throw Error('فضای مالی برای این حساب پیدا نشد.');
  const selected=rows.find(w=>w.id===expectedWorkspaceId);
  if(!selected){
   if(expectedWorkspaceId)throw Error('فضای مالی انتخاب‌شده دیگر در دسترس نیست؛ عملیات متوقف شد.');
   sessionStorage.setItem(activeWorkspaceKey,rows[0].id);
   return rows[0].id;
  }
  return selected.id;
 }
 async function activeRole(id){
  const user=readSession()?.user?.id;
  if(!user)throw Error('برای بررسی سطح دسترسی، ابتدا وارد حساب شو.');
  const rows=await request('/rest/v1/workspace_members?select=role&workspace_id=eq.'+encodeURIComponent(id)+'&user_id=eq.'+encodeURIComponent(user)+'&limit=1',{token:current()});
  if(!rows.length)throw Error('عضویت این حساب در فضای مالی تأیید نشد.');
  return rows[0].role;
 }
 const roleLabels={owner:'مالک',admin:'مدیر',editor:'ویرایشگر',viewer:'فقط مشاهده'};
 async function loadWorkspaceMembers(id,role,guard=()=>{}){
  const clearMemberManagement=()=>{
   $('memberManagement').hidden=true;
   $('memberList').replaceChildren();
   $('invitationList').replaceChildren();
  };
  guard();
  role=await activeRole(id);
  guard();
  const manager=role==='owner'||role==='admin';
  if(!manager){clearMemberManagement();return}
  $('memberManagement').hidden=false;
  const [members,invitations]=await Promise.all([
   request('/rest/v1/workspace_members?select=user_id,role,created_at&workspace_id=eq.'+encodeURIComponent(id)+'&order=created_at.asc',{token:current()}),
   request('/rest/v1/workspace_invitations?select=id,email,role,expires_at,accepted_at,revoked_at&workspace_id=eq.'+encodeURIComponent(id)+'&accepted_at=is.null&revoked_at=is.null&expires_at=gt.'+encodeURIComponent(new Date().toISOString())+'&order=created_at.desc',{token:current()})
  ]);
  guard();
  const confirmedRole=await activeRole(id);
  guard();
  if(confirmedRole!=='owner'&&confirmedRole!=='admin'){clearMemberManagement();return}
  role=confirmedRole;
  $('memberManagement').hidden=false;
  $('memberList').replaceChildren();
  members.forEach(member=>{
   const item=document.createElement('div');item.className='workspace';
   const title=document.createElement('strong');title.textContent=member.user_id===readSession().user.id?'حساب شما':('شناسه عضو: '+member.user_id.slice(0,8)+'…');
   const meta=document.createElement('small');meta.textContent='نقش: '+(roleLabels[member.role]||member.role);
   item.append(title,meta);
   if(member.user_id!==readSession().user.id&&member.role!=='owner'&&!(role==='admin'&&member.role==='admin')){
    const select=document.createElement('select');
    ['admin','editor','viewer'].forEach(value=>{const option=document.createElement('option');option.value=value;option.textContent=roleLabels[value];option.selected=value===member.role;if(role==='admin'&&value==='admin')option.disabled=true;select.append(option)});
    select.addEventListener('change',async()=>{
     try{guard();await request('/rest/v1/rpc/set_hesabyar_member_role',{method:'POST',token:current(),body:{target_workspace:id,target_user:member.user_id,new_role:select.value}});guard();message('نقش عضو تغییر کرد.');await loadWorkspaceMembers(id,role,guard)}
     catch(err){try{guard();message(err.message,true);await loadWorkspaceMembers(id,role,guard)}catch(_){/* stale workspace/account: ignore old response */}}
    });
    const remove=document.createElement('button');remove.type='button';remove.className='secondary';remove.textContent='حذف عضو';
    remove.addEventListener('click',async()=>{
     if(!confirm('این عضو از فضای مالی حذف شود؟'))return;
     try{guard();await request('/rest/v1/rpc/remove_hesabyar_member',{method:'POST',token:current(),body:{target_workspace:id,target_user:member.user_id}});guard();message('عضو حذف شد.');await loadWorkspaceMembers(id,role,guard)}
     catch(err){try{guard();message(err.message,true)}catch(_){/* stale workspace/account: ignore old response */}}
    });
    item.append(select,remove);
   }
   $('memberList').append(item);
  });
  $('invitationList').replaceChildren();
  if(!invitations.length){$('invitationList').textContent='دعوت در انتظاری وجود ندارد.';return}
  invitations.forEach(inv=>{
   const item=document.createElement('div');item.className='workspace';
   const title=document.createElement('strong');title.textContent=inv.email;
   const meta=document.createElement('small');meta.textContent='نقش: '+(roleLabels[inv.role]||inv.role)+' · انقضا: '+new Date(inv.expires_at).toLocaleDateString('fa-IR');
   item.append(title,meta);
   if(!(role==='admin'&&inv.role==='admin')){
    const revoke=document.createElement('button');revoke.type='button';revoke.className='secondary';revoke.textContent='لغو دعوت';
    revoke.addEventListener('click',async()=>{
      try{guard();await request('/rest/v1/rpc/revoke_hesabyar_invitation',{method:'POST',token:current(),body:{target_invitation:inv.id}});guard();message('دعوت‌نامه لغو شد.');await loadWorkspaceMembers(id,role,guard)}
      catch(err){try{guard();message(err.message,true)}catch(_){/* stale workspace/account: ignore old response */}}
     });
    item.append(revoke);
   }
   $('invitationList').append(item);
  });
 }
 $('inviteForm').addEventListener('submit',async event=>{
  event.preventDefault();const button=$('inviteButton');button.disabled=true;
  const inviteUserId=readSession()?.user?.id;let inviteWorkspaceId='';
  const assertInviteContext=()=>assertCloudContext(inviteUserId,inviteWorkspaceId);
  try{
   inviteWorkspaceId=await workspaceId(inviteUserId);assertInviteContext();
   const role=$('inviteRole').value,email=$('inviteEmail').value.trim();
   const result=await request('/rest/v1/rpc/create_hesabyar_invitation',{method:'POST',token:current(),body:{target_workspace:inviteWorkspaceId,invite_email:email,invite_role:role}});
   assertInviteContext();
   const invitation=Array.isArray(result)?result[0]:result;
   if(!invitation?.invitation_token)throw Error('دعوت ساخته شد اما توکن آن دریافت نشد.');
   const url=new URL(window.location.href);url.search='';url.hash='invite='+encodeURIComponent(invitation.invitation_token);
   $('inviteLink').textContent=url.toString();$('inviteResult').hidden=false;$('inviteEmail').value='';
   const refreshedRole=await activeRole(inviteWorkspaceId);assertInviteContext();
   await loadWorkspaceMembers(inviteWorkspaceId,refreshedRole,assertInviteContext);assertInviteContext();
   message('دعوت‌نامه ساخته شد؛ لینک را برای همان ایمیل ارسال کن.');
  }catch(err){try{assertInviteContext();message(err.message,true)}catch(_){/* stale workspace/account: do not surface old result */}}finally{button.disabled=false}
 });
 $('copyInvite').addEventListener('click',async()=>{
  const value=$('inviteLink').textContent;
  try{await navigator.clipboard.writeText(value);message('لینک دعوت کپی شد.')}catch(_){prompt('لینک دعوت را کپی کن:',value)}
 });


 let autoSyncTimer=null,autoSyncWakeTimer=null,autoSyncBusy=false,autoSyncPending=false,autoSyncBaseline=null,autoSyncNeedsReview=false;
 const stableValue=value=>Array.isArray(value)?value.map(stableValue):value&&typeof value==='object'?Object.fromEntries(Object.keys(value).sort().map(key=>[key,stableValue(value[key])])):value;
 const fingerprint=value=>value?JSON.stringify(stableValue(value)):'';
 async function automaticSyncTick(){
  if(!autoSyncTimer||document.hidden||!navigator.onLine||!readSession()?.access_token||!configured())return;
  if(autoSyncBusy){autoSyncPending=true;return;}
  autoSyncBusy=true;
  const syncUserId=readSession()?.user?.id,syncWorkspaceId=activeWorkspace();
  try{
   const id=await workspaceId(syncUserId,syncWorkspaceId);assertCloudContext(syncUserId,id);
   const role=await activeRole(id);assertCloudContext(syncUserId,id);
   if(role==='viewer')return;
   const local=await vaultRead(workspaceVaultKey(id));assertCloudContext(syncUserId,id);
   if(!validEnvelope(local))return;
   const remote=await remoteVault(id);assertCloudContext(syncUserId,id);
   const localMark=fingerprint(local),remoteMark=fingerprint(remote?.envelope);
   if(!autoSyncTimer)return;
   if(!autoSyncBaseline||autoSyncBaseline.workspace!==id){
    autoSyncNeedsReview=false;
    autoSyncBaseline={workspace:id,local:localMark,remote:remoteMark,revision:remote?.revision||0};
    if(!remote){
     try{
      assertCloudContext(syncUserId,id);await request('/rest/v1/encrypted_vaults',{method:'POST',token:current(),headers:{Prefer:'return=minimal'},body:{workspace_id:id,envelope:local,revision:1,updated_by:syncUserId}});assertCloudContext(syncUserId,id);
      autoSyncBaseline={workspace:id,local:localMark,remote:localMark,revision:1};
      $('syncStatus').textContent='اولین نسخه این فضا به‌طور خودکار در ابر ذخیره شد.';
     }catch(error){
      assertCloudContext(syncUserId,id);const latest=await remoteVault(id);assertCloudContext(syncUserId,id);
      if(!latest)throw error;
      const latestMark=fingerprint(latest.envelope);autoSyncNeedsReview=localMark!==latestMark;
      autoSyncBaseline={workspace:id,local:localMark,remote:latestMark,revision:latest.revision};
      $('syncStatus').textContent=autoSyncNeedsReview?'دو دستگاه هم‌زمان نسخه‌های متفاوت ساخته‌اند؛ برای جلوگیری از بازنویسی، نسخه موردنظر را دستی انتخاب کن.':'نسخه ابری هم‌زمان ایجاد شد و با نسخه محلی یکسان است.';
     }
     return;
    }
    if(localMark!==remoteMark){autoSyncNeedsReview=true;$('syncStatus').textContent='نسخه محلی و ابری از قبل متفاوت‌اند. برای جلوگیری از بازنویسی ناخواسته، همگام‌سازی خودکار تا انتخاب نسخه موردنظر متوقف شد.';return;}
    $('syncStatus').textContent='نسخه دستگاه و ابر یکسان‌اند؛ پایش تغییرات فعال است.';
    return;
   }
   if(autoSyncNeedsReview){$('syncStatus').textContent='نسخه محلی و ابری متفاوت‌اند؛ ابتدا با ارسال یا دریافت دستی نسخه نهایی را انتخاب کن.';return;}
   const localChanged=localMark!==autoSyncBaseline.local,remoteChanged=remoteMark!==autoSyncBaseline.remote;
   if(localChanged&&remoteChanged){
    $('syncStatus').textContent='تعارض نسخه: هر دو نسخه تغییر کرده‌اند. برای نگهداری نسخه دستگاه «ارسال به ابر» و برای نگهداری نسخه ابری «دریافت از ابر» را انتخاب کن؛ پیش از دریافت، پشتیبان محلی ساخته می‌شود.';
    return;
   }
   if(remoteChanged&&!localChanged){
    $('syncStatus').textContent='نسخه جدیدتری در ابر موجود است؛ برای جلوگیری از جایگزینی ناخواسته، دریافت را دستی انجام بده.';
    return;
   }
   if(!localChanged)return;
   if(!remote){
    try{
     assertCloudContext(syncUserId,id);await request('/rest/v1/encrypted_vaults',{method:'POST',token:current(),headers:{Prefer:'return=minimal'},body:{workspace_id:id,envelope:local,revision:1,updated_by:syncUserId}});assertCloudContext(syncUserId,id);
     autoSyncBaseline={workspace:id,local:localMark,remote:localMark,revision:1};
     $('syncStatus').textContent='نسخه محلی به‌طور خودکار در ابر ذخیره شد.';
    }catch(error){
     assertCloudContext(syncUserId,id);const latest=await remoteVault(id);assertCloudContext(syncUserId,id);
     if(!latest)throw error;
     const latestMark=fingerprint(latest.envelope);autoSyncNeedsReview=localMark!==latestMark;
     autoSyncBaseline={workspace:id,local:localMark,remote:latestMark,revision:latest.revision};
     $('syncStatus').textContent=autoSyncNeedsReview?'نسخه محلی و ابری هم‌زمان ایجاد شده‌اند و متفاوت‌اند؛ نسخه موردنظر را دستی انتخاب کن.':'فضای ابری هم‌زمان ایجاد شد و نسخه‌ها یکسان‌اند.';
    }
    return;
   }
   assertCloudContext(syncUserId,id);const result=await request('/rest/v1/encrypted_vaults?workspace_id=eq.'+encodeURIComponent(id)+'&revision=eq.'+encodeURIComponent(autoSyncBaseline.revision)+'&select=workspace_id,envelope,revision,updated_at',{method:'PATCH',token:current(),headers:{Prefer:'return=representation'},body:{envelope:local,revision:Number(autoSyncBaseline.revision)+1,updated_by:syncUserId,updated_at:new Date().toISOString()}});assertCloudContext(syncUserId,id);
   if(!result.length){
    const latest=await remoteVault(id);assertCloudContext(syncUserId,id);
    autoSyncNeedsReview=true;
    autoSyncBaseline={workspace:id,local:autoSyncBaseline.local,remote:fingerprint(latest?.envelope),revision:latest?.revision||0};
    $('syncStatus').textContent='تعارض نسخه شناسایی شد؛ نسخه ابری تغییر کرده و ارسال خودکار متوقف شد.';
    return;
   }
   autoSyncBaseline={workspace:id,local:localMark,remote:localMark,revision:Number(autoSyncBaseline.revision)+1};
   $('syncStatus').textContent='تغییرات به‌طور خودکار همگام‌سازی شد.';
  }catch(error){if(readSession()?.user?.id===syncUserId&&activeWorkspace()===syncWorkspaceId)$('syncStatus').textContent='همگام‌سازی خودکار موقتاً ناموفق بود: '+(error.message||'خطای نامشخص')}
  finally{
   autoSyncBusy=false;
   if(autoSyncPending){
    autoSyncPending=false;
    if(autoSyncTimer&&!document.hidden&&navigator.onLine){
     if(autoSyncWakeTimer)clearTimeout(autoSyncWakeTimer);
     autoSyncWakeTimer=setTimeout(()=>{autoSyncWakeTimer=null;automaticSyncTick()},250);
    }
   }
  }
 }
 function stopAutomaticSync(){
  if(autoSyncTimer)clearInterval(autoSyncTimer);
  if(autoSyncWakeTimer)clearTimeout(autoSyncWakeTimer);
  autoSyncWakeTimer=null;
  autoSyncTimer=null;
  autoSyncPending=false;
  autoSyncBaseline=null;
  autoSyncNeedsReview=false;
 }
 function startAutomaticSync(){
  if(autoSyncTimer)clearInterval(autoSyncTimer);
  autoSyncTimer=setInterval(automaticSyncTick,10000);
  automaticSyncTick();
 }
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)automaticSyncTick()});
 window.addEventListener('online',automaticSyncTick);
 window.addEventListener('hesabyar:data-changed',()=>{
  if(!autoSyncTimer||document.hidden||!navigator.onLine)return;
  if(autoSyncWakeTimer)clearTimeout(autoSyncWakeTimer);
  autoSyncWakeTimer=setTimeout(()=>{autoSyncWakeTimer=null;automaticSyncTick()},900);
 });
 async function remoteVault(id){
  const rows=await request('/rest/v1/encrypted_vaults?select=workspace_id,envelope,revision,updated_at&workspace_id=eq.'+encodeURIComponent(id)+'&limit=1',{token:current()});
  return rows[0]||null;
 }
 $('createWorkspace').addEventListener('click',async()=>{
  const button=$('createWorkspace');button.disabled=true;const creatingUserId=readSession()?.user?.id,creatingWorkspaceId=activeWorkspace();
  const assertCreatingUser=()=>{assertCloudContext(creatingUserId);if(activeWorkspace()!==creatingWorkspaceId)throw Error('فضای مالی هنگام ساخت فضای جدید تغییر کرد؛ نتیجهٔ قدیمی اعمال نشد.');};
  try{
   const name=prompt('نام فضای مالی جدید را وارد کن:');if(name===null)return;
   if(!name.trim()||name.trim().length>100)throw Error('نام فضا باید بین ۱ تا ۱۰۰ نویسه باشد.');
   const result=await request('/rest/v1/rpc/create_hesabyar_workspace',{method:'POST',token:current(),body:{workspace_name:name.trim()}});
   assertCreatingUser();
   const id=typeof result==='string'?result:result?.create_hesabyar_workspace;
   if(!id)throw Error('فضای جدید ایجاد شد اما شناسه آن دریافت نشد؛ صفحه را تازه‌سازی کن.');
   sessionStorage.setItem(activeWorkspaceKey,id);
   if(await loadAccount())message('فضای مالی جدید ساخته و فعال شد.');
  }catch(err){try{assertCreatingUser();message(err.message,true)}catch(_){/* account changed while workspace creation was pending */}}finally{button.disabled=false}
 });
 $('cloudUpload').addEventListener('click',async()=>{
  const button=$('cloudUpload');button.disabled=true;const syncUserId=readSession()?.user?.id,syncWorkspaceId=activeWorkspace();
  try{
   const id=await workspaceId(syncUserId,syncWorkspaceId);assertCloudContext(syncUserId,id);const role=await activeRole(id);assertCloudContext(syncUserId,id);if(role==='viewer')throw Error('نقش فقط مشاهده اجازه ارسال یا ویرایش نسخه ابری را ندارد.');const envelope=await vaultRead(workspaceVaultKey(id));assertCloudContext(syncUserId,id);
   if(!validEnvelope(envelope))throw Error('مخزن رمزگذاری‌شده این فضای مالی روی دستگاه پیدا نشد. ابتدا همین فضای مالی را در برنامه اصلی باز کن تا مخزن مستقل آن ساخته یا منتقل شود.');
   const remote=await remoteVault(id);assertCloudContext(syncUserId,id);
   if(remote&&fingerprint(remote.envelope)===fingerprint(envelope)){autoSyncNeedsReview=false;autoSyncBaseline={workspace:id,local:fingerprint(envelope),remote:fingerprint(envelope),revision:remote.revision};message('نسخه این دستگاه با نسخه ابری یکسان است.');return}
   if(!remote){
    assertCloudContext(syncUserId,id);await request('/rest/v1/encrypted_vaults',{method:'POST',token:current(),headers:{Prefer:'return=minimal'},body:{workspace_id:id,envelope,revision:1,updated_by:syncUserId}});assertCloudContext(syncUserId,id);
    autoSyncNeedsReview=false;autoSyncBaseline={workspace:id,local:fingerprint(envelope),remote:fingerprint(envelope),revision:1};message('نسخه رمزگذاری‌شده با موفقیت در فضای ابری ذخیره شد.');return;
   }
   if(!confirm('نسخه ابری با revision '+remote.revision+' جایگزین نسخه فعلی این دستگاه شود؟ نسخه فعلی ابر بازنویسی خواهد شد.'))return;
   assertCloudContext(syncUserId,id);const updated=await request('/rest/v1/encrypted_vaults?workspace_id=eq.'+encodeURIComponent(id)+'&revision=eq.'+encodeURIComponent(remote.revision)+'&select=workspace_id,envelope,revision,updated_at',{method:'PATCH',token:current(),headers:{Prefer:'return=representation'},body:{envelope,revision:Number(remote.revision)+1,updated_by:syncUserId,updated_at:new Date().toISOString()}});assertCloudContext(syncUserId,id);
   if(!updated.length)throw Error('نسخه ابری هم‌زمان تغییر کرده است؛ برای جلوگیری از حذف تغییرات، دوباره نسخه را بررسی کن.');
   autoSyncNeedsReview=false;autoSyncBaseline={workspace:id,local:fingerprint(envelope),remote:fingerprint(envelope),revision:Number(remote.revision)+1};message('نسخه رمزگذاری‌شده با موفقیت به‌روزرسانی شد.');
  }catch(err){message(err.message,true)}finally{button.disabled=false}
 });
 $('cloudDownload').addEventListener('click',async()=>{
  const button=$('cloudDownload');button.disabled=true;const syncUserId=readSession()?.user?.id,syncWorkspaceId=activeWorkspace();
  try{
   const id=await workspaceId(syncUserId,syncWorkspaceId);assertCloudContext(syncUserId,id);const remote=await remoteVault(id);assertCloudContext(syncUserId,id);
   if(!remote)throw Error('هنوز نسخه‌ای در فضای ابری این حساب وجود ندارد.');
   if(!validEnvelope(remote.envelope))throw Error('ساختار نسخه ابری معتبر نیست؛ مخزن این دستگاه تغییری نکرد.');
   if(!confirm('نسخه ابری با revision '+remote.revision+' روی این دستگاه جایگزین شود؟ نسخه فعلی دستگاه به‌عنوان پشتیبان محلی نگه داشته می‌شود.'))return;
   const local=await vaultRead(workspaceVaultKey(id));assertCloudContext(syncUserId,id);
   const recoveryKey=local?'pre-cloud-restore:'+id+':'+Date.now():null;
   assertCloudContext(syncUserId,id);
   await vaultReplaceWithBackup(workspaceVaultKey(id),local,remote.envelope,recoveryKey);
   assertCloudContext(syncUserId,id);
   autoSyncNeedsReview=false;autoSyncBaseline={workspace:id,local:fingerprint(remote.envelope),remote:fingerprint(remote.envelope),revision:remote.revision};
   message('نسخه رمزگذاری‌شده دریافت شد. برای بازکردن آن، برنامه اصلی را دوباره بارگذاری و گذرواژه مخزن را وارد کن.');
  }catch(err){message(err.message,true)}finally{button.disabled=false}
 });
 async function loadAccount(){
  const s=readSession();if(!s?.access_token||!s.user?.id){renderSignedOut();return false}
  clearGeneratedInvitation();
  const generation=++accountLoadGeneration;
  const assertCurrent=()=>{const latest=readSession();if(generation!==accountLoadGeneration||latest?.user?.id!==s.user.id)throw Error('نشست یا فضای مالی هنگام بارگذاری تغییر کرد؛ پاسخ قدیمی نادیده گرفته شد.');};
  try{
   sessionStorage.setItem(accountUserKey,s.user.id);
   const inviteUrl=new URL(window.location.href),pendingInvite=inviteUrl.hash.startsWith('#invite=')?new URLSearchParams(inviteUrl.hash.slice(1)).get('invite'):inviteUrl.searchParams.get('invite');
   if(pendingInvite){const accepted=await request('/rest/v1/rpc/accept_hesabyar_invitation',{method:'POST',token:s.access_token,body:{invitation_token:pendingInvite}});assertCurrent();inviteUrl.searchParams.delete('invite');inviteUrl.hash='';history.replaceState({},'',inviteUrl.toString());if(accepted)sessionStorage.setItem(activeWorkspaceKey,typeof accepted==='string'?accepted:accepted.accept_hesabyar_invitation);sessionStorage.removeItem(pendingInvitationKey);message('دعوت‌نامه پذیرفته شد و فضای مالی به حساب تو اضافه شد.');}

   const rows=await request('/rest/v1/profiles?select=display_name&id=eq.'+encodeURIComponent(s.user.id),{token:s.access_token});
   assertCurrent();
   $('accountEmail').textContent=s.user.email||'—';$('profileName').value=rows[0]?.display_name||s.user.user_metadata?.display_name||'';
   const workspaces=await request('/rest/v1/workspaces?select=id,name,created_at&order=created_at.asc',{token:s.access_token});
   assertCurrent();
   $('workspaceList').replaceChildren();
   if(!workspaces.some(w=>w.id===activeWorkspace())&&workspaces[0])sessionStorage.setItem(activeWorkspaceKey,workspaces[0].id);
   const role=workspaces.length?await activeRole(activeWorkspace()):null;
   assertCurrent();
   $('activeRole').textContent=role?('سطح دسترسی: '+(roleLabels[role]||role)):'فضای مالی در دسترس نیست';
   $('cloudUpload').disabled=role==='viewer';$('cloudUpload').title=role==='viewer'?'نقش فقط مشاهده اجازه ارسال نسخه ابری را ندارد':'';
   const adminInviteOption=$('inviteRole').querySelector('option[value="admin"]');
   if(adminInviteOption)adminInviteOption.disabled=role==='admin';
   if(role==='admin'&&$('inviteRole').value==='admin')$('inviteRole').value='editor';
   if(workspaces.length)await loadWorkspaceMembers(activeWorkspace(),role,assertCurrent);
   assertCurrent();
   startAutomaticSync();
   workspaces.forEach(w=>{
    assertCurrent();
    const active=w.id===activeWorkspace(),el=document.createElement('div');el.className='workspace'+(active?' selected':'');
    const title=document.createElement('strong');title.textContent=w.name;
    const meta=document.createElement('small');meta.textContent=active?'فضای مالی فعال':'فضای مالی مستقل';
    const choose=document.createElement('button');choose.type='button';choose.className='secondary';choose.textContent=active?'فعال':'انتخاب این فضا';choose.disabled=active;
    choose.addEventListener('click',()=>{assertCurrent();clearGeneratedInvitation();sessionStorage.setItem(activeWorkspaceKey,w.id);loadAccount().then(loaded=>{if(loaded)message('فضای مالی فعال تغییر کرد.')})});
    el.append(title,meta,choose);
    if(active&&(role==='owner'||role==='admin')){
     const rename=document.createElement('button');rename.type='button';rename.className='secondary';rename.textContent='تغییر نام فضا';
     rename.addEventListener('click',async()=>{
      const name=prompt('نام جدید فضای مالی را وارد کن:',w.name);
      if(name===null)return;
      if(!name.trim()||name.trim().length>100){message('نام فضا باید بین ۱ تا ۱۰۰ نویسه باشد.',true);return}
      rename.disabled=true;
      try{
       await request('/rest/v1/workspaces?id=eq.'+encodeURIComponent(w.id),{method:'PATCH',token:current(),headers:{Prefer:'return=minimal'},body:{name:name.trim(),updated_at:new Date().toISOString()}});
       await loadAccount();message('نام فضای مالی تغییر کرد.');
      }catch(err){message(err.message,true)}finally{rename.disabled=false}
     });
     el.append(rename);
    }
    $('workspaceList').append(el);
   });
   assertCurrent();
   $('authPanel').hidden=true;$('profilePanel').hidden=false;
   return true;
  }catch(err){if(generation!==accountLoadGeneration||readSession()?.user?.id!==s.user.id)return false;if(err.status===401){saveSession(null);renderSignedOut();message('نشست حساب منقضی شده است؛ دوباره وارد شو.',true);return false}$('accountEmail').textContent=s.user.email||'—';$('authPanel').hidden=true;$('profilePanel').hidden=false;message('اطلاعات حساب بارگذاری نشد؛ نشستت حفظ شده است. '+err.message,true);return false}
 }
 function renderSignedOut(){accountLoadGeneration++;stopAutomaticSync();sessionStorage.removeItem(accountUserKey);sessionStorage.removeItem(activeWorkspaceKey);clearGeneratedInvitation();$('authPanel').hidden=false;$('profilePanel').hidden=true}
 async function handleAuthRedirect(){
  const flow=beginAuthFlow();
  const params=new URLSearchParams(window.location.hash.slice(1));
  const query=new URLSearchParams(window.location.search);
  const access=params.get('access_token'),refresh=params.get('refresh_token'),type=params.get('type')||query.get('type');
  const tokenHash=query.get('token_hash');
  const authError=params.get('error')||query.get('error');
  if(authError){history.replaceState({},'',window.location.pathname);message('لینک تأیید یا بازیابی معتبر نیست یا منقضی شده است. دوباره درخواست بده.',true);return false;}
  if(!access&&!tokenHash)return false;
  try{
   let session;
   if(tokenHash){
    session=await request('/auth/v1/verify',{method:'POST',body:{token_hash:tokenHash,type}});
    assertAuthFlow(flow);const redirectInvite=query.get('invite')||sessionStorage.getItem(pendingInvitationKey);history.replaceState({},'',window.location.pathname+(redirectInvite?'#invite='+encodeURIComponent(redirectInvite):''));
   }else{
    const user=await request('/auth/v1/user',{token:access});
    assertAuthFlow(flow);session={access_token:access,refresh_token:refresh||'',user};
    history.replaceState({},'',window.location.pathname+window.location.search);
   }
   assertAuthFlow(flow);saveSession(session);
   if(type==='recovery'){
    $('authPanel').hidden=true;$('profilePanel').hidden=true;$('recoveryPanel').hidden=false;
    message('لینک بازیابی تأیید شد؛ گذرواژه جدید را وارد کن.');
   }else{
    const pendingInvite=type==='signup'?sessionStorage.getItem(pendingInvitationKey):null;
    if(pendingInvite)history.replaceState({},'',window.location.pathname+'#invite='+encodeURIComponent(pendingInvite));
    const loaded=await loadAccount();assertAuthFlow(flow);
    if(loaded)message(type==='signup'?'ایمیل حساب تأیید شد و وارد حساب شدی.':'تأیید حساب با موفقیت انجام شد.');
   }
   return true;
  }catch(err){if(flow===authFlowGeneration)message('لینک ورود یا بازیابی معتبر نیست یا منقضی شده است: '+err.message,true);return false}
 }
 if(!configured())message('برای فعال شدن حساب واقعی، ابتدا URL و کلید عمومی Supabase را در cloud-config.js تنظیم کن.',true);
 handleAuthRedirect().then(handled=>{if(!handled)loadAccount()});

})();
