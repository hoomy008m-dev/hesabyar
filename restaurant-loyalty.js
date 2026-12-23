/* HesabYar restaurant loyalty ledger.
 * Pure domain module: awards are tied to settled shared sales invoices, never orders or payment attempts.
 * The caller persists the returned append-only ledger with the restaurant vault transaction. */
(function(root){
'use strict';
const copy=value=>JSON.parse(JSON.stringify(value));
function normalizeRules(input={}){
 const earnEveryToman=Number(input.earnEveryToman??10000),pointsPerStep=Number(input.pointsPerStep??1);
 if(!Number.isSafeInteger(earnEveryToman)||earnEveryToman<1||earnEveryToman>1000000000)throw Error('آستانه کسب امتیاز باید عدد صحیح مثبت باشد.');
 if(!Number.isSafeInteger(pointsPerStep)||pointsPerStep<1||pointsPerStep>1000000)throw Error('تعداد امتیاز هر آستانه معتبر نیست.');
 return {enabled:input.enabled!==false,earnEveryToman,pointsPerStep};
}
function award(ledger,invoice,rules={}){
 if(!Array.isArray(ledger))throw Error('دفتر امتیاز مشتریان معتبر نیست.');
 if(!invoice||invoice.status!=='posted'||invoice.type!=='sale'||!invoice.id||!invoice.partyId)throw Error('فقط فاکتور فروش ثبت‌شده مشتری واجد امتیاز است.');
 if(!Number.isSafeInteger(invoice.total)||invoice.total<=0||invoice.due!==0||invoice.paid!==invoice.total)throw Error('امتیاز فقط پس از تسویه کامل فاکتور صادر می‌شود.');
 const key='earn:'+String(invoice.id),prior=ledger.find(x=>x.idempotencyKey===key);
 if(prior)return {ledger:copy(ledger),entry:copy(prior),replay:true};
 const config=normalizeRules(rules);
 if(!config.enabled)return {ledger:copy(ledger),entry:null,replay:false,disabled:true};
 const points=Math.floor(invoice.total/config.earnEveryToman)*config.pointsPerStep;
 if(!Number.isSafeInteger(points)||points<0)throw Error('محاسبه امتیاز فاکتور معتبر نیست.');
 if(!points)return {ledger:copy(ledger),entry:null,replay:false,belowThreshold:true};
 const entry={id:key,idempotencyKey:key,kind:'earn',invoiceId:String(invoice.id),partyId:String(invoice.partyId),invoiceNumber:String(invoice.number||''),amount:invoice.total,points,createdAt:new Date().toISOString()};
 return {ledger:[...copy(ledger),entry],entry:copy(entry),replay:false};
}
function reverse(ledger,invoice,points,reason='refund'){
 if(!Array.isArray(ledger)||!invoice||!invoice.id)throw Error('اطلاعات برگشت امتیاز معتبر نیست.');
 const earned=ledger.filter(x=>x.kind==='earn'&&x.invoiceId===String(invoice.id));
 const already=ledger.filter(x=>x.kind==='reverse'&&x.invoiceId===String(invoice.id)).reduce((n,x)=>n+Math.abs(x.points),0);
 const total=earned.reduce((n,x)=>n+x.points,0),remaining=total-already;
 const amount=Number(points);
 if(!Number.isSafeInteger(amount)||amount<=0||amount>remaining)throw Error('تعداد امتیاز قابل برگشت از مانده امتیاز فاکتور بیشتر است یا معتبر نیست.');
 const idempotencyKey='reverse:'+String(invoice.id)+':'+String(reason)+':'+String(amount);
 const prior=ledger.find(x=>x.idempotencyKey===idempotencyKey);
 if(prior)return {ledger:copy(ledger),entry:copy(prior),replay:true};
 const entry={id:idempotencyKey,idempotencyKey,kind:'reverse',invoiceId:String(invoice.id),partyId:String(invoice.partyId),points:-amount,reason:String(reason).slice(0,80),createdAt:new Date().toISOString()};
 return {ledger:[...copy(ledger),entry],entry:copy(entry),replay:false};
}
function balance(ledger,partyId){
 if(!Array.isArray(ledger)||!partyId)return 0;
 return ledger.filter(x=>x.partyId===String(partyId)).reduce((n,x)=>n+Number(x.points||0),0);
}
function summary(ledger){
 const rows=Array.isArray(ledger)?ledger:[];
 const ids=[...new Set(rows.map(x=>x.partyId).filter(Boolean))];
 return {customers:ids.length,pointsIssued:rows.filter(x=>x.kind==='earn').reduce((n,x)=>n+x.points,0),pointsReversed:-rows.filter(x=>x.kind==='reverse').reduce((n,x)=>n+x.points,0),balances:ids.map(partyId=>({partyId,points:balance(rows,partyId)}))};
}
const api={normalizeRules,award,reverse,balance,summary};
if(typeof module!=='undefined'&&module.exports)module.exports=api;
root.HesabyarRestaurantLoyalty=api;
})(typeof window!=='undefined'?window:globalThis);
