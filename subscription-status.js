/* Hesabyar subscription status: pure description of a workspace entitlement plus a small non-blocking banner.
 * It never deletes or hides financial data: an expired subscription only shows a notice and exposes canUse().
 * The server (RLS + workspace_entitlement) stays the only authority; this file is presentation. */
(function(root){
 'use strict';
 const DAY=86400000;
 const t=v=>{const n=Date.parse(v);return Number.isFinite(n)?n:null};
 /* ent: row from workspace_entitlement (plan_code,status,has_access,period_end,grace_until) or null. now: ms. */
 function describe(ent,now){
  const at=Number.isFinite(now)?now:Date.now();
  if(!ent||!ent.status)return {state:'none',locked:false,daysLeft:null,label:'اشتراکی برای این فضا ثبت نشده است.'};
  const end=t(ent.period_end),grace=t(ent.grace_until);
  const days=end===null?null:Math.ceil((end-at)/DAY);
  if(ent.has_access&&end!==null&&at<end){
   const trial=ent.status==='trialing';
   return {state:trial?'trial':'active',locked:false,daysLeft:days,label:(trial?'دوره آزمایشی':'اشتراک فعال')+' · '+days+' روز باقی‌مانده'};
  }
  if(ent.has_access&&grace!==null&&at<grace){
   return {state:'grace',locked:false,daysLeft:Math.ceil((grace-at)/DAY),label:'مهلت تمدید · '+Math.ceil((grace-at)/DAY)+' روز تا قطع امکانات اشتراکی'};
  }
  return {state:'expired',locked:true,daysLeft:0,label:'اشتراک تمام شده است. داده‌های شما نگهداری می‌شود؛ برای ادامه‌ی امکانات اشتراکی تمدید کنید.'};
 }
 /* Free features stay usable for expired workspaces: viewing and exporting data is never locked. */
 const ALWAYS=new Set(['view','export','backup']);
 function canUse(state,feature){return !state||!state.locked||ALWAYS.has(feature)}
 /* Plans that can be bought online (free/trial plans are not purchasable). */
 function purchasable(rows){return (Array.isArray(rows)?rows:[]).filter(p=>p&&p.active!==false&&(p.period==='monthly'||p.period==='yearly')&&Number(p.price_toman)>0).sort((a,b)=>Number(a.price_toman)-Number(b.price_toman))}
 const PERIOD_FA={monthly:'ماهانه',yearly:'سالانه'};
 const api={describe,canUse,purchasable,ALWAYS:[...ALWAYS]};
 root.HesabyarSubscription=api;
 if(typeof module!=='undefined'&&module.exports)module.exports=api;

 const doc=root.document;
 if(!doc||!root.sessionStorage)return;
 const cfg=root.HESABYAR_CLOUD_CONFIG||{};
 const ok=()=>/^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(cfg.supabaseUrl||'')&&typeof cfg.supabaseAnonKey==='string'&&cfg.supabaseAnonKey.length>20;
 async function load(){
  let session=null,ws='';
  try{session=JSON.parse(root.sessionStorage.getItem('hesabyar_cloud_session_v1')||'null');ws=root.sessionStorage.getItem('hesabyar_active_workspace_v1')||''}catch{return null}
  if(!ok()||!session||!session.access_token||!ws)return null;
  const r=await root.fetch(cfg.supabaseUrl.replace(/\/$/,'')+'/rest/v1/rpc/workspace_entitlement',{method:'POST',headers:{apikey:cfg.supabaseAnonKey,Authorization:'Bearer '+session.access_token,'Content-Type':'application/json'},body:JSON.stringify({target_workspace:ws})});
  if(!r.ok)return null;
  const rows=await r.json();return Array.isArray(rows)&&rows[0]?rows[0]:{};
 }
 const fa=n=>String(n).replace(/\B(?=(\d{3})+(?!\d))/g,'٬').replace(/\d/g,x=>'۰۱۲۳۴۵۶۷۸۹'[x]);
 function ctx(){
  let session=null,ws='';
  try{session=JSON.parse(root.sessionStorage.getItem('hesabyar_cloud_session_v1')||'null');ws=root.sessionStorage.getItem('hesabyar_active_workspace_v1')||''}catch{return null}
  return ok()&&session&&session.access_token&&ws?{token:session.access_token,ws}:null;
 }
 async function plans(c){
  const r=await root.fetch(cfg.supabaseUrl.replace(/\/$/,'')+'/rest/v1/plans?select=code,name,period,price_toman,active&order=price_toman.asc',{headers:{apikey:cfg.supabaseAnonKey,Authorization:'Bearer '+c.token}});
  return r.ok?purchasable(await r.json()):[];
 }
 async function checkout(planCode){
  const c=ctx();if(!c)throw Error('ابتدا وارد حساب ابری شوید.');
  const r=await root.fetch(cfg.supabaseUrl.replace(/\/$/,'')+'/functions/v1/payment-start',{method:'POST',headers:{apikey:cfg.supabaseAnonKey,Authorization:'Bearer '+c.token,'Content-Type':'application/json'},body:JSON.stringify({workspaceId:c.ws,planCode})});
  const body=await r.json().catch(()=>({}));
  if(!r.ok||!/^https:\/\/payment\.zarinpal\.com\//.test(body.url||''))throw Error(r.status===403?'فقط مالک یا مدیر فضا می‌تواند اشتراک بخرد.':r.status===503?'پرداخت آنلاین هنوز فعال نشده است.':'شروع پرداخت ناموفق بود.');
  root.location.assign(body.url);
 }
 async function offer(b){
  if(b.querySelector('[data-plans]'))return;
  const c=ctx(),box=doc.createElement('span');box.dataset.plans='1';box.style.marginInlineStart='12px';b.append(box);
  try{const list=c?await plans(c):[];
   if(!list.length){box.textContent='پلن قابل خرید تعریف نشده است.';return}
   for(const p of list){const x=doc.createElement('button');x.type='button';x.textContent=(PERIOD_FA[p.period]||p.name)+' · '+fa(p.price_toman)+' تومان';x.style.cssText='margin:0 4px;padding:4px 10px;cursor:pointer';x.addEventListener('click',async()=>{x.disabled=true;try{await checkout(p.code)}catch(e){box.textContent=e.message}});box.append(x)}
  }catch{box.textContent='دریافت پلن‌ها ناموفق بود.'}
 }
 function banner(state){
  let b=doc.getElementById('hesabyar-subscription-banner');
  if(state.state==='none'||state.state==='active'&&state.daysLeft>7){b?.remove();return}
  if(!b){b=doc.createElement('div');b.id='hesabyar-subscription-banner';b.setAttribute('role','status');b.style.cssText='margin:0;padding:10px 16px;text-align:center;font-size:13px;background:#fff4d6;color:#5a4300;border-bottom:1px solid #e6cf8a';doc.body.insertBefore(b,doc.body.firstChild)}
  if(state.locked){b.style.background='#fde8e8';b.style.color='#7a1f1f';b.style.borderColor='#e7b4b4'}
  b.textContent=state.label;
  if(state.state==='expired'||state.state==='grace'||state.state==='trial'||state.state==='active'){const renew=doc.createElement('button');renew.type='button';renew.textContent='تمدید اشتراک';renew.style.cssText='margin-inline-start:12px;padding:4px 12px;cursor:pointer';renew.addEventListener('click',()=>{renew.remove();offer(b)});b.append(renew)}
 }
 async function refresh(){
  try{const ent=await load();if(ent===null)return;const s=describe(ent,Date.now());doc.documentElement.dataset.hesabyarSubscription=s.state;banner(s);api.current=s}catch{}
 }
 api.refresh=refresh;api.checkout=checkout;
 function returned(){
  try{const v=new URL(root.location.href).searchParams.get('payment');if(!v)return;
   const m={success:'پرداخت انجام شد و اشتراک شما فعال شد.',failed:'پرداخت ناموفق یا لغو شد.',pending_review:'پرداخت در حال بررسی است؛ اگر مبلغ کسر شده، چند دقیقه بعد دوباره صفحه را باز کنید.'}[v];
   if(!m)return;const n=doc.createElement('div');n.setAttribute('role','status');n.textContent=m;n.style.cssText='padding:10px 16px;text-align:center;background:'+(v==='success'?'#e3f6e8':'#fff4d6');doc.body.insertBefore(n,doc.body.firstChild)}catch{}
 }
 returned();
 if(doc.readyState==='loading')doc.addEventListener('DOMContentLoaded',refresh,{once:true});else refresh();
})(typeof window!=='undefined'?window:globalThis);
