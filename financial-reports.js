/* Pure report calculations. Input amounts use HesabYar app base unit (Toman); dates are ISO YYYY-MM-DD. */
(function(root){
 'use strict';
 const money=()=>root.HesabyarMoney||((typeof require==='function')?require('./domain/money.js'):null);
 function integer(v,label){if(!Number.isSafeInteger(v))throw new TypeError(label+' نامعتبر است.');return v}
 function date(v,label){if(typeof v!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(v)||Number.isNaN(Date.parse(v+'T12:00:00Z'))||new Date(v+'T12:00:00Z').toISOString().slice(0,10)!==v)throw new TypeError(label+' باید تاریخ معتبر ISO باشد.');return v}
 function monthKey(v){date(v,'تاریخ');const converted=typeof root.isoToJalali==='function'?root.isoToJalali(v):v;return String(converted).slice(0,7)}
 function localIsoDate(){const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')}
 function buildCashFlow(transactions,options={}){
  if(!Array.isArray(transactions))throw new TypeError('تراکنش‌ها باید آرایه باشند.');
  const from=options.from?date(options.from,'از تاریخ'):null,to=options.to?date(options.to,'تا تاریخ'):null;
  if(from&&to&&from>to)throw new RangeError('بازه گزارش معکوس است.');
  const m=money(),groups=new Map();
  for(const tx of transactions){
   if(!tx||!['income','expense'].includes(tx.type))continue;
   const d=date(tx.date,'تاریخ تراکنش');if(from&&d<from||to&&d>to)continue;
   if(options.operationalOnly&&tx.debtId!=null)continue;
   const amount=integer(tx.amount,'مبلغ تراکنش');if(amount<0)throw new RangeError('مبلغ تراکنش نمی‌تواند منفی باشد.');
   const key=monthKey(d),g=groups.get(key)||{month:key,income:0,expense:0,net:0,count:0};
   g[tx.type]=m.add(g[tx.type],amount);g.net=m.sub(g.income,g.expense);g.count++;groups.set(key,g);
  }
  return [...groups.values()].sort((a,b)=>a.month.localeCompare(b.month));
 }
 function buildDebtAging(debts,options={}){
  if(!Array.isArray(debts))throw new TypeError('بدهی‌ها باید آرایه باشند.');
  const asOf=date(options.asOf||localIsoDate(),'تاریخ مبنا'),buckets={current:0,due1to30:0,due31to60:0,due61to90:0,dueOver90:0,missingDueDate:0};
  const rows=[];
  for(const debt of debts){
   if(!debt||debt.status==='settled'||debt.status==='paid')continue;
   const gross=integer(Number(debt.amount??debt.remaining),'مبلغ بدهی'),paid=integer(Number(debt.paid??0),'مبلغ تسویه');const amount=debt.remaining!==undefined?integer(Number(debt.remaining),'مانده بدهی'):root.HesabyarMoney.sub(gross,paid);if(amount<0||paid<0||paid>gross)throw new RangeError('مانده یا تسویه بدهی معتبر نیست.');
   if(!debt.dueDate&&!debt.due){buckets.missingDueDate=root.HesabyarMoney.add(buckets.missingDueDate,amount);rows.push({id:debt.id,amount,age:null,bucket:'missingDueDate'});continue}
   const due=date(debt.dueDate||debt.due,'سررسید'),days=Math.floor((Date.parse(asOf+'T00:00:00Z')-Date.parse(due+'T00:00:00Z'))/86400000);
   const bucket=days<=0?'current':days<=30?'due1to30':days<=60?'due31to60':days<=90?'due61to90':'dueOver90';
   buckets[bucket]=root.HesabyarMoney.add(buckets[bucket],amount);rows.push({id:debt.id,amount,age:Math.max(0,days),bucket});
  }
  for(const k of Object.keys(buckets))integer(buckets[k],'جمع سنی بدهی');
  return {asOf,buckets,rows};
 }
 function normalizeMonth(v){if(typeof v!=='string')throw new TypeError('ماه نامعتبر است.');if(/^1[34]\d{2}-(0[1-9]|1[0-2])$/.test(v))return v.replace('-','/');if(/^\d{4}-(0[1-9]|1[0-2])$/.test(v)||/^1[34]\d{2}\/(0[1-9]|1[0-2])$/.test(v))return v;throw new TypeError('ماه نامعتبر است.');}
 function jalaliMonthLength(inputMonth){
  const m=normalizeMonth(inputMonth);if(!/^1[34]\d{2}\/(0[1-9]|1[0-2])$/.test(m))throw new TypeError('ماه شمسی معتبر نیست.');
  const month=Number(m.slice(5));if(month<=6)return 31;if(month<=11)return 30;
  const jy=Number(m.slice(0,4)),breaks=[-61,9,38,199,426,686,756,818,1111,1181,1210,1635,2060,2097,2192,2262,2324,2394,2456,3178];
  if(jy<breaks[0]||jy>=breaks[breaks.length-1])throw new RangeError('سال خارج از محدوده محاسبه تقویم شمسی است.');
  const gy=jy+621;let leapJ=-14,jp=breaks[0],jm=0,jump=0;
  for(let i=1;i<breaks.length;i++){jm=breaks[i];jump=jm-jp;if(jy<jm)break;leapJ+=Math.floor(jump/33)*8+Math.floor((jump%33)/4);jp=jm}
  let n=jy-jp;leapJ+=Math.floor(n/33)*8+Math.floor(((n%33)+3)/4);
  if(jump%33===4&&jump-n===4)leapJ++;
  const leapG=Math.floor(gy/4)-Math.floor((Math.floor(gy/100)+1)*3/4)-150;
  const march=20+leapJ-leapG;
  if(jump-n<6)n=n-jump+Math.floor((jump+4)/33)*33;
  let leap=((n+1)%33-1)%4;if(leap===-1)leap=4;
  return leap===0?30:29;
 }
 function buildBudgetForecast(transactions,budgets,options={}){
  if(!Array.isArray(transactions)||!Array.isArray(budgets))throw new TypeError('تراکنش‌ها و بودجه‌ها باید آرایه باشند.');
  const today=localIsoDate(),todayMonth=typeof root.todayJalali==='function'?root.todayJalali().slice(0,7):today.slice(0,7),month=normalizeMonth(options.month||todayMonth);
  const jalali=/^1[34]\d{2}\/(0[1-9]|1[0-2])$/.test(month),gregorian=/^\d{4}-(0[1-9]|1[0-2])$/.test(month);
  if(!jalali&&!gregorian)throw new TypeError('ماه بودجه باید شمسی یا میلادی معتبر باشد.');
  const days=jalali?jalaliMonthLength(month):new Date(Date.UTC(Number(month.slice(0,4)),Number(month.slice(5,7)),0)).getUTCDate();
  const asOf=options.asOf?date(options.asOf,'تاریخ مبنا'):today;
  // Keep the selected calendar system consistent throughout the forecast.
  // Gregorian month keys must not be compared with Jalali-converted dates.
  const reportMonthKey=iso=>jalali?monthKey(iso):iso.slice(0,7);
  const asOfMonth=reportMonthKey(asOf);
  if(asOfMonth!==month)throw new RangeError('تاریخ مبنا باید در ماه انتخاب‌شده باشد.');
  const asOfJalali=jalali&&typeof root.isoToJalali==='function'?String(root.isoToJalali(asOf)):asOf;
  const day=options.day??Number(asOfJalali.slice(-2));
  if(!Number.isInteger(day)||day<1||day>days)throw new RangeError('روز گزارش خارج از ماه است.');
  const m=money(),spent=new Map();
  for(const tx of transactions){if(!tx||tx.type!=='expense')continue;const txDate=date(tx.date,'تاریخ هزینه');if(txDate>asOf||reportMonthKey(txDate)!==month)continue;const category=String(tx.category||'بدون دسته‌بندی'),amount=integer(tx.amount,'مبلغ هزینه');if(amount<0)throw new RangeError('مبلغ هزینه نمی‌تواند منفی باشد.');spent.set(category,m.add(spent.get(category)||0,amount))}
  const budgetMap=new Map();for(const b of budgets){if(!b||normalizeMonth(String(b.month))!==month)continue;const cat=String(b.category||'').trim();if(!cat)continue;if(budgetMap.has(cat))throw new TypeError('بودجه تکراری برای دسته '+cat);const amount=integer(Number(b.amount),'بودجه');if(amount<0)throw new RangeError('بودجه منفی مجاز نیست.');budgetMap.set(cat,amount)}
  const categories=new Set([...budgetMap.keys(),...spent.keys()]);
  return [...categories].sort().map(category=>{const budget=budgetMap.get(category)??0,actual=spent.get(category)||0,projected=m.mulRatio(actual,days,day),variance=m.sub(budget,actual);return {category,budget,spent:actual,projected,variance,unbudgeted:!budgetMap.has(category),overBudget:actual>budget}});
 }
 const api=Object.freeze({buildCashFlow,buildDebtAging,buildBudgetForecast,jalaliMonthLength,normalizeMonth});
 if(typeof module!=='undefined'&&module.exports)module.exports=api;
 root.HesabyarReports=api;
})(typeof window!=='undefined'?window:globalThis);
