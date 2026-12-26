(function(root){
'use strict';
const DAY=/^\d{4}-\d{2}-\d{2}$/;
function integer(value,label){const n=Number(value);if(!Number.isSafeInteger(n)||n<0)throw new Error((label||'مبلغ')+' باید عدد صحیح نامنفی باشد.');return n}
function dateOf(order){const raw=String(order?.settlement?.businessDate||order?.settlement?.settledAt||order?.settledAt||'').slice(0,10);return DAY.test(raw)?raw:null}
function summarize(orders,accountCode,range={}){
 const code=String(accountCode||'').trim();if(!code)throw new Error('حساب پایانه فروش انتخاب نشده است.');
 const from=String(range.from||''),to=String(range.to||'');if(from&&to&&from>to)throw new Error('بازه تاریخ نامعتبر است.');
 const days=new Map();
 for(const order of Array.isArray(orders)?orders:[]){
  const settlement=order&&order.settlement;if(!settlement||order.status!=='settled')continue;
  const date=dateOf(order);if(!date||(from&&date<from)||(to&&date>to))continue;
  for(const payment of Array.isArray(settlement.payments)?settlement.payments:[]){
   if(String(payment.cashCode)!==code)continue;
   const amount=integer(payment.amount,'مبلغ تراکنش کارت‌خوان');if(!amount)continue;
   const current=days.get(date)||{date,accountCode:code,gross:0,transactionCount:0,orderIds:[]};
   const next=current.gross+amount;if(!Number.isSafeInteger(next))throw new Error('جمع فروش کارت‌خوان از محدوده عدد امن خارج شد.');
   current.gross=next;current.transactionCount++;
   if(order.id&&!current.orderIds.includes(String(order.id)))current.orderIds.push(String(order.id));
   days.set(date,current);
  }
 }
 return [...days.values()].sort((a,b)=>a.date.localeCompare(b.date)).map(x=>({...x,orderCount:x.orderIds.length}));
}
function compareDeposit(grossValue,netValue){
 const gross=integer(grossValue,'فروش ناخالص'),net=integer(netValue,'واریزی خالص');
 return {gross,net,difference:gross-net,withheld:gross>=net?gross-net:0,excess:net>gross?net-gross:0,status:gross===net?'equal':gross>net?'net_below_gross':'net_above_gross'};
}
const api={summarize,compareDeposit};
if(typeof module!=='undefined'&&module.exports)module.exports=api;
root.HesabyarRestaurantTerminalReconciliation=api;
})(typeof window!=='undefined'?window:globalThis);
