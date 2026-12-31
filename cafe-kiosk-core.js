/* حساب‌یار کافه — منطق خالص کیوسک سفارش (بازطراحی فاز ۵، الهام از finosa A1).
 * سبد، گروه‌بندی منو، جمع، شماره صف و زمان بازگشت خودکار؛ هیچ چیزی ذخیره نمی‌کند.
 * ثبت سفارش همان submitRestaurantKioskOrder در business-operations.js است که سفارش را در صندوق «در انتظار تأیید» می‌گذارد. */
(function(root){
'use strict';
const FA='۰۱۲۳۴۵۶۷۸۹';
const faDigits=v=>String(v===undefined||v===null?'':v).replace(/[0-9]/g,d=>FA[d]);
function fmt(n){const v=Math.round(Number(n)||0),neg=v<0;const s=String(Math.abs(v)).replace(/\B(?=(\d{3})+(?!\d))/g,'٬');return (neg?'−':'')+faDigits(s)}
const SERVICE=Object.freeze({counter:'اینجا می‌خورم',takeaway:'بیرون‌بر'});
const DEFAULT_IDLE_SECONDS=60;
const MAX_QTY=99;
const HASH='#kiosk';

/** گروه‌بندی کاتالوگ به ترتیب اولین ظهور دسته؛ اقلام ناموجود در انتهای هر دسته. */
function groupCatalog(items){
 const groups=[];
 for(const it of Array.isArray(items)?items:[]){
  if(!it||!it.goodsId)continue;
  const cat=String(it.category||'منو');let g=groups.find(x=>x.category===cat);
  if(!g){g={category:cat,items:[]};groups.push(g)}
  g.items.push({goodsId:String(it.goodsId),name:String(it.name||''),price:Math.max(0,Math.round(Number(it.price)||0)),available:it.available!==false});
 }
 for(const g of groups)g.items.sort((a,b)=>Number(b.available)-Number(a.available));
 return groups;
}
/** سبد تغییرناپذیر: { goodsId: quantity }؛ مقدار بین ۰ تا ۹۹ و صفر حذف می‌شود. */
function cartAdd(cart,goodsId,delta){
 const next={...(cart||{})},id=String(goodsId||'');if(!id)return next;
 const q=Math.max(0,Math.min(MAX_QTY,(Number(next[id])||0)+Math.round(Number(delta)||0)));
 if(q>0)next[id]=q;else delete next[id];
 return next;
}
function cartLines(cart,catalog){
 const byId=new Map((Array.isArray(catalog)?catalog:[]).map(i=>[String(i.goodsId),i]));
 return Object.entries(cart||{}).filter(([id,q])=>q>0&&byId.has(id)).map(([id,q])=>{const it=byId.get(id),price=Math.max(0,Math.round(Number(it.price)||0));return {goodsId:id,name:String(it.name||''),price,quantity:q,total:price*q,available:it.available!==false}});
}
function cartCount(cart){return Object.values(cart||{}).reduce((n,q)=>n+(Number(q)||0),0)}
function cartTotal(lines){return (lines||[]).reduce((n,l)=>n+l.total,0)}
/** ردیف‌های ارسال به submitRestaurantKioskOrder؛ قلم ناموجود مانع ثبت است. */
function orderItems(lines){
 const list=(lines||[]).filter(l=>l.quantity>0);
 if(!list.length)throw Error('سبد سفارش خالی است.');
 const na=list.find(l=>!l.available);if(na)throw Error('«'+na.name+'» الان موجود نیست؛ آن را از سبد بردار.');
 return list.map(l=>({goodsId:l.goodsId,quantity:l.quantity}));
}
function idleSeconds(v){const n=Number(v);return Number.isInteger(n)&&n>=15&&n<=600?n:DEFAULT_IDLE_SECONDS}
/** ثانیه‌های باقی‌مانده تا بازگشت خودکار به صفحه شروع. */
function idleRemaining(lastActivity,now,seconds){return Math.max(0,idleSeconds(seconds)-Math.floor((Number(now)-Number(lastActivity))/1000))}
function idleExpired(lastActivity,now,seconds){return idleRemaining(lastActivity,now,seconds)<=0}
/** خروج از کیوسک فقط با PIN مدیر وقتی PIN تعریف شده است. */
function exitNeedsPin(permissionState){return !!(permissionState&&permissionState.enforced)}
function requestId(now,rand){return 'kiosk-'+Number(now||Date.now()).toString(36)+'-'+String(rand===undefined?Math.random().toString(36).slice(2,8):rand)}
function isKioskHash(hash){return String(hash||'')===HASH}

const api=Object.freeze({faDigits,fmt,SERVICE,DEFAULT_IDLE_SECONDS,MAX_QTY,HASH,groupCatalog,cartAdd,cartLines,cartCount,cartTotal,orderItems,idleSeconds,idleRemaining,idleExpired,exitNeedsPin,requestId,isKioskHash});
root.HesabyarCafeKioskCore=api;
if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
