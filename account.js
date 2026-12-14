'use strict';
(()=>{
 const cfg=window.HESABYAR_CLOUD_CONFIG||{};
 const $=id=>document.getElementById(id);
 const status=$('accountStatus');
 const sessionKey='hesabyar_cloud_session_v1';
 const readSession=()=>{try{return JSON.parse(sessionStorage.getItem(sessionKey)||'null')}catch{return null}};
 const saveSession=s=>s?sessionStorage.setItem(sessionKey,JSON.stringify(s)):sessionStorage.removeItem(sessionKey);
 const configured=()=>/^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(cfg.supabaseUrl||'')&&typeof cfg.supabaseAnonKey==='string'&&cfg.supabaseAnonKey.length>20;
 function message(text,error=false){status.textContent=text;status.dataset.state=error?'error':'ok'}
 async function request(path,{method='GET',body,token,headers={}}={}){
  if(!configured())throw Error('اتصال ابری هنوز پیکربندی نشده است. ابتدا URL و کلید عمومی پروژه را در cloud-config.js قرار بده.');
  const response=await fetch(cfg.supabaseUrl.replace(/\/$/,'')+path,{method,headers:{apikey:cfg.supabaseAnonKey,Authorization:'Bearer '+(token||cfg.supabaseAnonKey),'Content-Type':'application/json',...headers},body:body===undefined?undefined:JSON.stringify(body)});
  const data=await response.json().catch(()=>({}));
  if(!response.ok)throw Error(data.msg||data.message||data.error_description||data.error||'درخواست ناموفق بود ('+response.status+').');
  return data;
 }
 const current=()=>readSession()?.access_token||'';
 function switchTab(tab){document.querySelectorAll('[data-tab]').forEach(b=>b.classList.toggle('active',b.dataset.tab===tab));document.querySelectorAll('[data-panel]').forEach(p=>p.hidden=p.dataset.panel!==tab)}
 document.querySelectorAll('[data-tab]').forEach(b=>b.addEventListener('click',()=>switchTab(b.dataset.tab)));
 $('signUpForm').addEventListener('submit',async e=>{
  e.preventDefault();const button=e.submitter;button.disabled=true;
  try{
   const data=await request('/auth/v1/signup',{method:'POST',body:{email:$('signupEmail').value.trim(),password:$('signupPassword').value, data:{display_name:$('signupName').value.trim()}}});
   if(data.access_token){saveSession(data);await loadAccount();message('حساب ساخته شد و وارد شدی.')}
   else message('حساب ساخته شد. ایمیل تأیید را باز کن؛ سپس وارد حساب شو.');
  }catch(err){message(err.message,true)}finally{button.disabled=false}
 });
 $('signInForm').addEventListener('submit',async e=>{
  e.preventDefault();const button=e.submitter;button.disabled=true;
  try{const data=await request('/auth/v1/token?grant_type=password',{method:'POST',body:{email:$('loginEmail').value.trim(),password:$('loginPassword').value}});saveSession(data);await loadAccount();message('ورود موفق بود.')}
  catch(err){message(err.message,true)}finally{button.disabled=false}
 });
 $('resetForm').addEventListener('submit',async e=>{
  e.preventDefault();const button=e.submitter;button.disabled=true;
  try{await request('/auth/v1/recover',{method:'POST',body:{email:$('resetEmail').value.trim()}});message('اگر این ایمیل ثبت شده باشد، لینک بازیابی ارسال می‌شود.')}
  catch(err){message(err.message,true)}finally{button.disabled=false}
 });
 $('profileForm').addEventListener('submit',async e=>{
  e.preventDefault();const button=e.submitter;button.disabled=true;
  try{await request('/rest/v1/profiles?id=eq.'+encodeURIComponent(readSession().user.id),{method:'PATCH',token:current(),headers:{Prefer:'return=minimal'},body:{display_name:$('profileName').value.trim(),updated_at:new Date().toISOString()}});message('پروفایل ذخیره شد.')}
  catch(err){message(err.message,true)}finally{button.disabled=false}
 });
 $('signOut').addEventListener('click',async()=>{
  try{if(current())await request('/auth/v1/logout',{method:'POST',token:current()})}catch(err){message('نشست محلی بسته شد؛ سرور پاسخ نداد: '+err.message,true)}
  finally{saveSession(null);renderSignedOut()}
 });
 async function loadAccount(){
  const s=readSession();if(!s?.access_token||!s.user?.id){renderSignedOut();return}
  try{
   const rows=await request('/rest/v1/profiles?select=display_name&id=eq.'+encodeURIComponent(s.user.id),{token:s.access_token});
   $('accountEmail').textContent=s.user.email||'—';$('profileName').value=rows[0]?.display_name||s.user.user_metadata?.display_name||'';
   const workspaces=await request('/rest/v1/workspaces?select=id,name,created_at&order=created_at.asc',{token:s.access_token});
   $('workspaceList').replaceChildren();
   workspaces.forEach(w=>{const el=document.createElement('div');el.className='workspace';const title=document.createElement('strong');title.textContent=w.name;const meta=document.createElement('small');meta.textContent='فضای مالی مستقل';el.append(title,meta);$('workspaceList').append(el)});
   $('authPanel').hidden=true;$('profilePanel').hidden=false;
  }catch(err){saveSession(null);renderSignedOut();message(err.message,true)}
 }
 function renderSignedOut(){$('authPanel').hidden=false;$('profilePanel').hidden=true}
 if(!configured())message('برای فعال شدن حساب واقعی، ابتدا URL و کلید عمومی Supabase را در cloud-config.js تنظیم کن.',true);
 loadAccount();
})();
