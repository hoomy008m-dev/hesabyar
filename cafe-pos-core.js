/* حساب‌یار کافه — منطق خالص صندوق سریع (بازطراحی فاز ۲).
 * سبد سفارش، جستجو و دسته‌ها، کلیدهای میان‌بر، نگه‌داشتن (پارک) و ازسرگیری سفارش، تنظیم چاپ خودکار KOT
 * و ساختن ورودی openRestaurantOrder / addRestaurantOrderItems. بدون DOM و بدون دسترسی به دفترکل؛
 * قیمت نهایی، مالیات، تخفیف و کسر موجودی همچنان در restaurant-core / business-operations محاسبه می‌شود. */
(function(root){
'use strict';
const SERVICE_TYPES=Object.freeze(['dine_in','takeaway','delivery']);
const SERVICE_LABELS=Object.freeze({dine_in:'سالن',takeaway:'بیرون‌بر',delivery:'پیک'});
const HELD_KEY='hesabyar_cafe_pos_held_v1';
const SETTINGS_KEY='hesabyar_cafe_pos_settings_v1';
const MAX_HELD=20,MAX_QTY=999,MAX_LINES=200;
const DEFAULT_SETTINGS=Object.freeze({autoPrintKot:false});

const FA='۰۱۲۳۴۵۶۷۸۹',AR='٠١٢٣٤٥٦٧٨٩';
const latin=s=>String(s==null?'':s).replace(/[۰-۹]/g,d=>String(FA.indexOf(d))).replace(/[٠-٩]/g,d=>String(AR.indexOf(d)));
const faDigits=s=>String(s==null?'':s).replace(/[0-9]/g,d=>FA[Number(d)]);
function formatNumber(n){const v=Math.round(Number(n)||0);return new Intl.NumberFormat('fa-IR').format(v)}
/** نرمال‌سازی جستجو: ی/ك عربی، ارقام، نیم‌فاصله و حروف کوچک. */
function normalizeSearch(s){return latin(s).replace(/[يى]/g,'ی').replace(/ك/g,'ک').replace(/[ة]/g,'ه').replace(/[أإآ]/g,'ا').replace(/\u200c/g,' ').replace(/[\u064B-\u065F\u0670]/g,'').toLowerCase().replace(/\s+/g,' ').trim()}
const clean=(s,max)=>String(s==null?'':s).replace(/[\u0000-\u001f\u007f]/g,' ').replace(/\s+/g,' ').trim().slice(0,max);
const money=n=>{const v=Math.round(Number(n)||0);return Number.isFinite(v)&&v>=0?v:0};

/* ---------- منو ---------- */
/** اقلام منو برای صندوق: فقط اقلام فعال (حذف‌نشده)؛ ناموجود (۸۶) با پرچم unavailable می‌ماند تا خاکستری نمایش داده شود. */
function posItems(menu){
 return (Array.isArray(menu)?menu:[]).filter(m=>m&&m.goodsId&&m.active!==false&&clean(m.name,120)).map(m=>({
  goodsId:String(m.goodsId),name:clean(m.name,120),price:money(m.price),category:clean(m.category,60)||'منو',
  available:m.available!==false,unavailableReason:clean(m.unavailableReason,120),
  modifiers:(Array.isArray(m.modifiers)?m.modifiers:[]).filter(x=>x&&x.id&&clean(x.name,60)).map(x=>({id:String(x.id),name:clean(x.name,60),price:money(x.price)}))
 }));
}
/** دسته‌ها به ترتیب نخستین حضور در منو؛ شماره میان‌بر ۱ تا ۹ به همین ترتیب داده می‌شود (۰ = همه). */
function categoriesOf(items){const out=[];for(const it of items||[])if(!out.includes(it.category))out.push(it.category);return out}
function filterItems(items,{category='',query=''}={}){
 const q=normalizeSearch(query);
 return (items||[]).filter(it=>(!category||it.category===category)&&(!q||normalizeSearch(it.name).includes(q)||normalizeSearch(it.category).includes(q)));
}

/* ---------- سبد ---------- */
function emptyCart(serviceType='dine_in'){return {serviceType:SERVICE_TYPES.includes(serviceType)?serviceType:'dine_in',tableId:'',customerName:'',phone:'',address:'',deliveryFee:0,note:'',lines:[]}}
function lineKey(goodsId,modifierIds,note){return String(goodsId)+'|'+[...(modifierIds||[])].map(String).sort().join(',')+'|'+clean(note,240)}
function normalizeCart(c){
 const base=emptyCart(c&&c.serviceType);if(!c||typeof c!=='object')return base;
 base.tableId=base.serviceType==='dine_in'?clean(c.tableId,80):'';
 base.customerName=clean(c.customerName,120);base.phone=clean(c.phone,20);base.address=clean(c.address,300);base.deliveryFee=money(c.deliveryFee);base.note=clean(c.note,240);
 base.lines=(Array.isArray(c.lines)?c.lines:[]).slice(0,MAX_LINES).map(l=>{const modifierIds=(Array.isArray(l.modifierIds)?l.modifierIds:[]).map(String).slice(0,20),note=clean(l.note,240);return {key:lineKey(l.goodsId,modifierIds,note),goodsId:String(l.goodsId||''),name:clean(l.name,120),unitPrice:money(l.unitPrice),modifierIds,modifierNames:(Array.isArray(l.modifierNames)?l.modifierNames:[]).map(x=>clean(x,60)).slice(0,20),modifierPrice:money(l.modifierPrice),note,quantity:Math.min(MAX_QTY,Math.max(1,Math.floor(Number(l.quantity)||1)))}}).filter(l=>l.goodsId);
 return base;
}
/** افزودن قلم؛ قلم هم‌سان (همان کالا، افزودنی و یادداشت) با هم جمع می‌شود. */
function addItem(cart,item,opts={}){
 if(!item||!item.goodsId)throw Error('قلم منو معتبر نیست.');
 if(item.available===false)throw Error('«'+item.name+'» فعلاً ناموجود است.');
 const chosen=(item.modifiers||[]).filter(m=>(opts.modifierIds||[]).map(String).includes(m.id));
 const note=clean(opts.note,240),qty=Math.max(1,Math.floor(Number(opts.quantity)||1)),key=lineKey(item.goodsId,chosen.map(m=>m.id),note);
 const lines=cart.lines.slice(),i=lines.findIndex(l=>l.key===key);
 if(i>=0)lines[i]={...lines[i],quantity:Math.min(MAX_QTY,lines[i].quantity+qty)};
 else{if(lines.length>=MAX_LINES)throw Error('تعداد ردیف‌های سفارش بیش از حد مجاز است.');lines.push({key,goodsId:item.goodsId,name:item.name,unitPrice:money(item.price),modifierIds:chosen.map(m=>m.id),modifierNames:chosen.map(m=>m.name),modifierPrice:chosen.reduce((n,m)=>n+money(m.price),0),note,quantity:Math.min(MAX_QTY,qty)})}
 return {...cart,lines,lastKey:key};
}
function setQuantity(cart,key,quantity){const q=Math.floor(Number(quantity));const lines=q<=0?cart.lines.filter(l=>l.key!==key):cart.lines.map(l=>l.key===key?{...l,quantity:Math.min(MAX_QTY,q)}:l);return {...cart,lines}}
function step(cart,key,delta){const l=cart.lines.find(x=>x.key===key);if(!l)return cart;return setQuantity(cart,key,l.quantity+delta)}
function removeLine(cart,key){return {...cart,lines:cart.lines.filter(l=>l.key!==key)}}
/** جایگزینی افزودنی/یادداشت یک ردیف (ویرایش از سبد)؛ اگر با ردیف دیگری هم‌سان شود ادغام می‌شود. */
function editLine(cart,key,item,{modifierIds=[],note=''}={}){
 const l=cart.lines.find(x=>x.key===key);if(!l)return cart;
 const rest={...cart,lines:cart.lines.filter(x=>x.key!==key)};
 return addItem(rest,item,{modifierIds,note,quantity:l.quantity});
}
function lineTotal(l){return (money(l.unitPrice)+money(l.modifierPrice))*Math.max(0,Number(l.quantity)||0)}
function totals(cart){const lines=cart&&cart.lines||[];return {count:lines.reduce((n,l)=>n+l.quantity,0),rows:lines.length,subtotal:lines.reduce((n,l)=>n+lineTotal(l),0),deliveryFee:cart&&cart.serviceType==='delivery'?money(cart.deliveryFee):0}}
function setService(cart,serviceType){if(!SERVICE_TYPES.includes(serviceType))throw Error('نوع سرویس معتبر نیست.');return {...cart,serviceType,tableId:serviceType==='dine_in'?cart.tableId:''}}
function nextService(s){const i=SERVICE_TYPES.indexOf(s);return SERVICE_TYPES[(i+1)%SERVICE_TYPES.length]}

/* ---------- ساخت درخواست ثبت ---------- */
/** ورودی openRestaurantOrder (سفارش تازه) یا addRestaurantOrderItems (میز اشغال با سفارش باز)؛ قیمت از منو (نه از سبد) خوانده می‌شود. */
function orderRequest(cart,{warehouseId,tables=[],orders=[]}={}){
 const c=normalizeCart(cart);
 if(!c.lines.length)throw Error('سبد خالی است؛ حداقل یک قلم انتخاب کن.');
 const lines=c.lines.map(l=>{const x={goodsId:l.goodsId,quantity:l.quantity};if(l.note)x.note=l.note;if(l.modifierIds.length)x.modifierIds=l.modifierIds.slice();return x});
 if(c.serviceType==='dine_in'){
  if(!c.tableId)throw Error('برای سفارش سالن، میز را انتخاب کن.');
  const table=tables.find(t=>t.id===c.tableId&&t.active!==false);if(!table)throw Error('میز انتخاب‌شده معتبر نیست.');
  if(table.status!=='available'){
   const open=orders.find(o=>o.tableId===table.id&&!o.invoiceId&&!['settled','cancelled','merged'].includes(o.status));
   if(!open)throw Error('میز «'+table.name+'» آزاد نیست و سفارش بازی ندارد.');
   return {mode:'add',orderId:open.id,lines,note:c.note};
  }
 }
 if(!warehouseId)throw Error('انبار سفارش تعریف نشده است؛ ابتدا از «مدیریت» یک انبار بساز.');
 const req={serviceType:c.serviceType,warehouseId:String(warehouseId),lines,notes:c.note};
 if(c.serviceType==='dine_in')req.tableId=c.tableId;
 if(c.customerName)req.customerName=c.customerName;
 if(c.serviceType==='delivery'){req.delivery={phone:latin(c.phone),address:c.address};req.deliveryFee=c.deliveryFee}
 return {mode:'open',request:req};
}

/* ---------- نگه‌داشتن و ازسرگیری ---------- */
function readJson(storage,key,fallback){try{const v=JSON.parse(storage&&storage.getItem(key)||'null');return v==null?fallback:v}catch{return fallback}}
function listHeld(storage){const rows=readJson(storage,HELD_KEY,[]);return Array.isArray(rows)?rows.filter(r=>r&&r.id&&r.cart).map(r=>({id:String(r.id),at:String(r.at||''),label:clean(r.label,80),cart:normalizeCart(r.cart)})).filter(r=>r.cart.lines.length):[]}
function heldLabel(cart,tables){const c=normalizeCart(cart);if(c.serviceType==='dine_in'&&c.tableId){const t=(tables||[]).find(x=>x.id===c.tableId);if(t)return t.name}return c.customerName||SERVICE_LABELS[c.serviceType]}
function holdCart(storage,cart,{tables=[],now=new Date(),idFn}={}){
 const c=normalizeCart(cart);if(!c.lines.length)throw Error('سبد خالی است؛ چیزی برای نگه‌داشتن نیست.');
 const rows=listHeld(storage);if(rows.length>=MAX_HELD)throw Error('حداکثر '+faDigits(MAX_HELD)+' سفارش نگه‌داشته مجاز است؛ ابتدا یکی را ادامه بده یا حذف کن.');
 const row={id:idFn?idFn():'H'+now.getTime().toString(36)+Math.random().toString(36).slice(2,6),at:now.toISOString(),label:heldLabel(c,tables),cart:c};
 storage.setItem(HELD_KEY,JSON.stringify([...rows,row]));return row;
}
function takeHeld(storage,id){const rows=listHeld(storage),row=rows.find(r=>r.id===String(id));if(!row)throw Error('سفارش نگه‌داشته پیدا نشد.');storage.setItem(HELD_KEY,JSON.stringify(rows.filter(r=>r.id!==row.id)));return row}
/** ازسرگیری اتمیک: حذف سفارش انتخابی و پارک سبد جاری در یک نوشتن واحد. اگر setItem شکست بخورد، هیچ‌کدام تغییر نمی‌کنند. */
function swapHeld(storage,id,cart,{tables=[],now=new Date(),idFn}={}){
 const rows=listHeld(storage),row=rows.find(r=>r.id===String(id));
 if(!row)throw Error('سفارش نگه‌داشته پیدا نشد.');
 const current=normalizeCart(cart),remaining=rows.filter(r=>r.id!==row.id);
 let parked=null;
 if(current.lines.length){
  const nextId=()=>idFn?idFn():'H'+now.getTime().toString(36)+Math.random().toString(36).slice(2,6);
  let candidate=String(nextId()),attempts=0;
  while(remaining.some(r=>r.id===candidate)||candidate===row.id){
   if(++attempts>20)throw Error('شناسهٔ یکتای سفارش موقت ساخته نشد.');
   candidate=String(nextId());
  }
  parked={id:candidate,at:now.toISOString(),label:heldLabel(current,tables),cart:current};
  remaining.push(parked);
 }
 storage.setItem(HELD_KEY,JSON.stringify(remaining));
 return {row,parked};
}
function dropHeld(storage,id){const rows=listHeld(storage);storage.setItem(HELD_KEY,JSON.stringify(rows.filter(r=>r.id!==String(id))));return rows.length!==listHeld(storage).length}

/* ---------- تنظیمات ---------- */
function readSettings(storage){const s=readJson(storage,SETTINGS_KEY,{});return {autoPrintKot:!!(s&&s.autoPrintKot===true)}}
function writeSettings(storage,patch){const next={...readSettings(storage),...(patch||{})};next.autoPrintKot=next.autoPrintKot===true;storage.setItem(SETTINGS_KEY,JSON.stringify(next));return next}

/* ---------- کلیدهای میان‌بر ---------- */
const SHORTCUTS=Object.freeze([
 {keys:'F1 یا ؟',action:'help',label:'راهنمای کلیدها'},
 {keys:'F2',action:'service',label:'تغییر نوع سرویس (سالن، بیرون‌بر، پیک)'},
 {keys:'F3 یا /',action:'search',label:'جستجوی قلم'},
 {keys:'۰ تا ۹',action:'category',label:'انتخاب دسته (۰ همه)؛ داخل جستجو با Alt'},
 {keys:'+ و −',action:'qty',label:'افزایش یا کاهش آخرین قلم'},
 {keys:'F4',action:'note',label:'یادداشت سفارش'},
 {keys:'F8',action:'held',label:'سفارش‌های نگه‌داشته'},
 {keys:'F9',action:'hold',label:'نگه‌داشتن سفارش (ثبت موقت)'},
 {keys:'Enter یا F10',action:'send',label:'ارسال به آشپزخانه'},
 {keys:'Esc',action:'escape',label:'بستن پنجره، پاک‌کردن جستجو، سپس خالی‌کردن سبد'}
]);
/**
 * کلید → اقدام. target: 'none' (تمرکز روی صفحه یا خود صندوق)، 'control' (دکمه/کاشی داخل صندوق)، 'text' (فیلد متنی داخل صندوق)،
 * 'foreign' (فرم دیگری خارج از صندوق: هیچ اقدامی). کلید با Ctrl/Meta (به‌جز Ctrl+Enter) به مرورگر سپرده می‌شود.
 */
function resolveKey(e,target='none'){
 if(!e||target==='foreign')return null;
 const key=String(e.key||''),code=String(e.code||'');
 if(e.metaKey)return null;
 if(e.ctrlKey){return key==='Enter'?{action:'send'}:null}
 const fk={F1:'help',F2:'service',F3:'search',F4:'note',F8:'held',F9:'hold',F10:'send'}[key];
 if(fk)return {action:fk};
 if(key==='Escape')return {action:'escape'};
 const digitFromCode=/^(Digit|Numpad)([0-9])$/.exec(code);
 const d=digitFromCode?Number(digitFromCode[2]):(/^[0-9۰-۹٠-٩]$/.test(key)?Number(latin(key)):null);
 if(e.altKey)return d===null?null:{action:'category',index:d};
 if(target==='text')return key==='Enter'?{action:'search-enter'}:null;
 if(d!==null&&!e.shiftKey)return {action:'category',index:d};
 if(key==='+'||(code==='NumpadAdd'))return {action:'inc'};
 if(key==='-'||key==='−'||code==='NumpadSubtract')return {action:'dec'};
 if(key==='/'||(key==='?'||key==='؟'))return {action:key==='/'?'search':'help'};
 if(key==='Enter'&&target==='none')return {action:'send'};
 return null;
}

const api=Object.freeze({SERVICE_TYPES,SERVICE_LABELS,HELD_KEY,SETTINGS_KEY,MAX_HELD,DEFAULT_SETTINGS,SHORTCUTS,
 latin,faDigits,formatNumber,normalizeSearch,posItems,categoriesOf,filterItems,emptyCart,normalizeCart,lineKey,addItem,setQuantity,step,removeLine,editLine,lineTotal,totals,setService,nextService,
 orderRequest,listHeld,holdCart,takeHeld,swapHeld,dropHeld,heldLabel,readSettings,writeSettings,resolveKey});
root.HesabyarCafePosCore=api;
if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
