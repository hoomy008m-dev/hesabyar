/* CRM: سرنخ، فرصت فروش و پیگیری. ماژول خالص و مستقل؛ ذخیره‌سازی و UI با فراخواننده است. */
(function(root){
'use strict';
const STAGES=['lead','qualified','proposal','negotiation','won','lost'];
const PROBABILITY={lead:10,qualified:30,proposal:50,negotiation:75,won:100,lost:0};
const NEXT={lead:['qualified','lost'],qualified:['proposal','lost'],proposal:['negotiation','lost'],negotiation:['won','lost'],won:[],lost:[]};
const DATE=/^\d{4}-\d{2}-\d{2}$/;
const validDate=d=>DATE.test(d)&&new Date(d+'T00:00:00Z').toISOString().slice(0,10)===d;
let counter=0;const makeId=()=>'crm-'+Date.now().toString(36)+(counter++).toString(36)+Math.random().toString(36).slice(2,5);

function createLead(leads,d){
  const list=Array.isArray(leads)?leads:[];
  const name=String(d?.name||'').trim();
  if(name.length<2||name.length>120)throw Error('نام سرنخ باید بین ۲ تا ۱۲۰ نویسه باشد.');
  const value=d.value===undefined?0:d.value;
  if(!Number.isSafeInteger(value)||value<0)throw Error('ارزش فرصت باید عدد صحیح نامنفی باشد.');
  if(d.nextFollowUp&&!validDate(d.nextFollowUp))throw Error('تاریخ پیگیری معتبر نیست.');
  const phone=String(d.phone||'').trim().slice(0,30);
  if(phone&&list.some(x=>x.phone===phone&&x.stage!=='lost'))throw Error('سرنخ فعال دیگری با همین تلفن وجود دارد.');
  const row={id:makeId(),name,phone,source:String(d.source||'').trim().slice(0,60),value,stage:'lead',partyId:d.partyId||null,nextFollowUp:d.nextFollowUp||null,history:[{stage:'lead',at:d.at||null}],closedAt:null,lostReason:null};
  return {leads:[...list,row],lead:row};
}
function moveStage(leads,id,stage,opts={}){
  const lead=leads.find(x=>x.id===id);
  if(!lead)throw Error('سرنخ پیدا نشد.');
  if(!STAGES.includes(stage))throw Error('مرحله‌ی معتبر نیست.');
  if(!NEXT[lead.stage].includes(stage))throw Error('انتقال از «'+lead.stage+'» به «'+stage+'» مجاز نیست.');
  if(stage==='lost'&&!String(opts.reason||'').trim())throw Error('برای از‌دست‌رفتن باید دلیل ثبت شود.');
  if(opts.value!==undefined&&(!Number.isSafeInteger(opts.value)||opts.value<0))throw Error('ارزش فرصت معتبر نیست.');
  const closing=stage==='won'||stage==='lost';
  const next={...lead,stage,value:opts.value??lead.value,history:[...lead.history,{stage,at:opts.at||null}],closedAt:closing?(opts.at||null):null,lostReason:stage==='lost'?String(opts.reason).trim().slice(0,200):null,nextFollowUp:closing?null:lead.nextFollowUp};
  return {leads:leads.map(x=>x.id===id?next:x),lead:next};
}
function scheduleFollowUp(leads,id,date){
  const lead=leads.find(x=>x.id===id);
  if(!lead)throw Error('سرنخ پیدا نشد.');
  if(lead.stage==='won'||lead.stage==='lost')throw Error('برای سرنخ بسته‌شده پیگیری ثبت نمی‌شود.');
  if(!validDate(date))throw Error('تاریخ پیگیری معتبر نیست.');
  const next={...lead,nextFollowUp:date};
  return {leads:leads.map(x=>x.id===id?next:x),lead:next};
}
function overdueFollowUps(leads,today){
  if(!validDate(today))throw Error('تاریخ امروز معتبر نیست.');
  return (Array.isArray(leads)?leads:[]).filter(x=>x.nextFollowUp&&x.nextFollowUp<today&&x.stage!=='won'&&x.stage!=='lost').sort((a,b)=>a.nextFollowUp.localeCompare(b.nextFollowUp));
}
function pipelineSummary(leads){
  const stages=Object.fromEntries(STAGES.map(s=>[s,{count:0,value:0}]));
  for(const x of Array.isArray(leads)?leads:[]){const s=stages[x.stage];if(!s)continue;s.count++;s.value+=x.value||0}
  const open=['lead','qualified','proposal','negotiation'];
  const weighted=Math.round(open.reduce((n,s)=>n+stages[s].value*PROBABILITY[s]/100,0));
  const closed=stages.won.count+stages.lost.count;
  return {stages,openCount:open.reduce((n,s)=>n+stages[s].count,0),openValue:open.reduce((n,s)=>n+stages[s].value,0),weightedValue:weighted,wonValue:stages.won.value,winRate:closed?Math.round(stages.won.count/closed*1000)/10:null};
}
const api={STAGES,PROBABILITY,createLead,moveStage,scheduleFollowUp,overdueFollowUps,pipelineSummary};
root.HesabyarCrmPipeline=api;
if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
