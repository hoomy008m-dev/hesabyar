/* Role-based visibility for the app shell.
 * IMPORTANT: this is a usability guard only. Real data protection is Supabase RLS
 * (workspace_members.role) and the encrypted vault; never rely on this file for secrecy. */
(function(root){
 'use strict';
 const KEY='hesabyar_active_workspace_role_v1';
 const KNOWN=['owner','admin','editor','viewer'];
 /* Pages inside a guild workspace that each limited role may NOT open. */
 const DENY_PAGES={editor:['treasury','payroll','attendance','costs'],viewer:['treasury','payroll','attendance','costs','sale','variants','serial','parties','crm','work','invoice','production','distribution','appointments','courses','other']};
 /* App sections (drawer data-target values) a limited role may open. */
 const ALLOW_TARGETS={editor:['businessSection','reportsSection','restaurantSection'],viewer:['businessSection','reportsSection']};
 const normalize=r=>r==null||r===''?null:(KNOWN.includes(r)?r:'viewer');
 function get(){try{return normalize(root.localStorage.getItem(KEY))}catch{return null}}
 function set(role){try{if(role)root.localStorage.setItem(KEY,String(role));else root.localStorage.removeItem(KEY)}catch{}}
 const full=r=>r==null||r==='owner'||r==='admin';
 const canPage=(role,pageId)=>{const r=normalize(role);return full(r)||!(DENY_PAGES[r]||[]).includes(pageId)};
 const canTarget=(role,target)=>{const r=normalize(role);return full(r)||(ALLOW_TARGETS[r]||[]).includes(target)};
 const canWrite=role=>{const r=normalize(role);return r!=='viewer'};
 const filterPages=(role,pages)=>pages.filter(p=>p.id==='home'||canPage(role,p.id));
 const api=Object.freeze({KEY,get,set,normalize,canPage,canTarget,canWrite,filterPages});
 root.HesabyarRoleAccess=api;
 if(typeof module!=='undefined'&&module.exports)module.exports=api;
 const doc=root.document;if(!doc||!doc.documentElement)return;
 const STYLE='hesabyar-role-style';
 function apply(){
  const role=get(),html=doc.documentElement;
  if(role&&!full(role))html.setAttribute('data-hesabyar-role',role);else html.removeAttribute('data-hesabyar-role');
  if(!doc.getElementById(STYLE)&&doc.head){
   const s=doc.createElement('style');s.id=STYLE;
   const hide=(roles)=>roles.map(r=>'html[data-hesabyar-role="'+r+'"] .nav-link:not('+ALLOW_TARGETS[r].map(t=>'[data-target="'+t+'"]').join('):not(')+'):not(.guild-drawer-link):not([href]):not(#hesabyar-industry-profile-switch){display:none!important}').join('');
   s.textContent=hide(['editor','viewer'])+'html[data-hesabyar-role="viewer"] form[data-role-locked]{opacity:.65}html[data-hesabyar-role] #mobileNav .nav-link[data-target="addTransaction"]{display:none!important}';
   doc.head.appendChild(s);
  }
  if(role==='viewer')for(const f of doc.querySelectorAll('form:not([data-role-locked])')){f.setAttribute('data-role-locked','1');f.setAttribute('inert','');f.title='نقش شما فقط مشاهده است.'}
  else for(const f of doc.querySelectorAll('form[data-role-locked]')){f.removeAttribute('data-role-locked');f.removeAttribute('inert')}
 }
 function guardShowPage(){
  const original=root.showPage;if(typeof original!=='function'||original.__roleGuarded)return;
  const guarded=function(id){if(!canTarget(get(),id)&&id!=='dashboard'){return original.call(this,root.HesabyarIndustryProfile?.get?.()?'businessSection':'dashboard')}return original.apply(this,arguments)};
  guarded.__roleGuarded=true;root.showPage=guarded;
 }
 function init(){apply();guardShowPage();new MutationObserver(apply).observe(doc.body,{childList:true,subtree:true});root.addEventListener?.('storage',apply)}
 if(doc.readyState==='loading')doc.addEventListener('DOMContentLoaded',init,{once:true});else init();
})(typeof window!=='undefined'?window:globalThis);
