/* حساب‌یار کافه — صفحه تسویه یک‌جا برای هر سفارش (بازطراحی فاز ۳).
 * خلاصه صورت‌حساب (اقلام، تخفیف، حق سرویس، ارسال، مالیات)، تخفیف آماده با تأیید PIN مدیر، روش پرداخت
 * (نقد با باقی پول، کارتخوان، کارت‌به‌کارت، کیف پول مشتری، ترکیبی بر اساس مبلغ)، انعام سریع، تقسیم مساوی و
 * دریافت سهم هر مهمان، سطح مشتری و چاپ رسید با printDoc موجود.
 * فقط رابط کاربری است: ثبت مالی با settleRestaurantOrder / settleRestaurantGuest / payRestaurantInvoiceFromWallet،
 * تخفیف با setRestaurantBillAdjustments یا applyRestaurantDiscountWithPin. ظاهر فقط با متغیرهای تم اصلی برنامه.
 * کارت سفارش قدیم (فرم «ثبت پرداخت و صدور فاکتور» و تقسیم) دست‌نخورده می‌ماند. */
(function(root){
'use strict';
const doc=root.document;if(!doc)return;
const K=root.HesabyarCafeCheckoutCore;if(!K)return;
const CC=root.HesabyarCafeCore;

const CSS=`
#cafeCheckout{position:fixed;inset:0;z-index:60;display:flex;justify-content:flex-end;background:rgba(0,0,0,.45)}
#cafeCheckout .co-sheet{width:min(560px,100%);height:100%;overflow:auto;display:flex;flex-direction:column;gap:12px;padding:16px;background:var(--bg);color:var(--text);border-inline-start:1px solid var(--line)}
#cafeCheckout button{font:inherit}
#cafeCheckout .co-head{display:flex;align-items:center;gap:10px;justify-content:space-between}
#cafeCheckout .co-head h2{margin:0;font-size:19px}
#cafeCheckout .co-head small{display:block;color:var(--muted);font-size:13px;margin-top:2px}
#cafeCheckout .co-x{min-width:44px;min-height:44px;border-radius:12px;border:1px solid var(--line);background:var(--panel2);color:var(--text);font-size:18px;cursor:pointer}
#cafeCheckout .co-card{padding:14px;border:1px solid var(--line);border-radius:16px;background:var(--panel)}
#cafeCheckout .co-card h3{margin:0 0 8px;font-size:15px}
#cafeCheckout .co-total{display:flex;align-items:baseline;justify-content:space-between;gap:8px}
#cafeCheckout .co-total b{font-size:28px;font-weight:800;color:var(--gold-bright,var(--gold));font-variant-numeric:tabular-nums}
#cafeCheckout .co-total span{font-size:14px;color:var(--muted)}
#cafeCheckout .co-lines{list-style:none;margin:0;padding:0}
#cafeCheckout .co-lines li,#cafeCheckout .co-sum div{display:flex;justify-content:space-between;gap:8px;padding:6px 0;font-size:14px}
#cafeCheckout .co-lines li{border-bottom:1px solid var(--line)}
#cafeCheckout .co-lines li s{color:var(--muted)}
#cafeCheckout .co-sum{margin-top:6px;color:var(--muted)}
#cafeCheckout .co-sum .co-sum-total{color:var(--text);font-weight:800;font-size:16px;border-top:1px dashed var(--line);margin-top:4px;padding-top:8px}
#cafeCheckout .co-chips{display:flex;flex-wrap:wrap;gap:8px}
#cafeCheckout .co-chip{min-height:44px;min-width:44px;padding:0 14px;border-radius:12px;border:1px solid var(--line);background:var(--panel2);color:var(--text);font-size:14px;font-weight:700;cursor:pointer}
#cafeCheckout .co-chip[aria-pressed="true"],#cafeCheckout .co-chip[aria-checked="true"]{border-color:var(--gold);box-shadow:inset 0 0 0 1px var(--gold);color:var(--gold-bright,var(--gold))}
#cafeCheckout .co-chip[disabled]{opacity:.5;cursor:not-allowed}
#cafeCheckout .co-methods{display:grid;grid-template-columns:repeat(auto-fill,minmax(96px,1fr));gap:8px}
#cafeCheckout .co-methods .co-chip{min-height:56px;padding:0 6px}
#cafeCheckout .co-row{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-top:8px}
#cafeCheckout .co-row label{display:flex;flex-direction:column;gap:4px;font-size:13px;color:var(--muted);flex:1;min-width:140px}
#cafeCheckout input,#cafeCheckout select{min-height:44px;font-size:15px}
#cafeCheckout .co-change{display:flex;justify-content:space-between;gap:8px;margin-top:8px;padding:10px 12px;border-radius:12px;background:var(--panel2);font-size:15px;font-weight:700}
#cafeCheckout .co-change[data-short="true"]{color:var(--red)}
#cafeCheckout .co-note{font-size:13px;color:var(--muted);margin:6px 0 0}
#cafeCheckout .co-warn{font-size:13px;color:var(--red);margin:6px 0 0}
#cafeCheckout .co-badge{display:inline-flex;align-items:center;padding:4px 10px;border-radius:999px;border:1px solid var(--gold);color:var(--gold-bright,var(--gold));font-size:12px;font-weight:800}
#cafeCheckout .co-cust{display:flex;flex-wrap:wrap;gap:8px;align-items:center;justify-content:space-between;font-size:14px}
#cafeCheckout .co-guest{display:flex;flex-direction:column;gap:8px;padding:10px 0;border-bottom:1px solid var(--line)}
#cafeCheckout .co-guest:last-child{border-bottom:0}
#cafeCheckout .co-guest-head{display:flex;justify-content:space-between;gap:8px;font-size:15px}
#cafeCheckout .co-paid{color:var(--green);font-weight:800;font-size:13px}
#cafeCheckout .co-foot{position:sticky;bottom:0;display:flex;flex-direction:column;gap:8px;padding:12px 0 4px;background:var(--bg)}
#cafeCheckout .co-foot button{min-height:52px;border-radius:14px;font-size:16px;font-weight:800;cursor:pointer}
#cafeCheckout .co-pin{display:flex;flex-direction:column;gap:8px;margin-top:8px;padding:12px;border:1px dashed var(--gold);border-radius:12px}
#cafeCheckout .co-done{text-align:center;display:flex;flex-direction:column;gap:10px;align-items:center}
#cafeCheckout .co-done b{font-size:20px}
.cafe-co-open{min-height:44px;font-weight:800}
@media (max-width:640px){#cafeCheckout .co-sheet{width:100%;border:0;padding:12px}#cafeCheckout .co-total b{font-size:24px}}
`;
function injectCss(){if(doc.getElementById('cafeCheckoutCss'))return;const st=doc.createElement('style');st.id='cafeCheckoutCss';st.textContent=CSS;doc.head.append(st)}
function h(tag,props={},kids=[]){const e=doc.createElement(tag);for(const [k,v] of Object.entries(props||{})){if(v===undefined||v===null||v===false)continue;if(k==='text')e.textContent=v;else if(k==='className')e.className=v;else if(k==='aria')e.setAttribute('aria-label',v);else if(k==='dataset')Object.assign(e.dataset,v);else if(k.startsWith('on')&&typeof v==='function')e.addEventListener(k.slice(2),v);else if(k in e&&typeof v!=='string')e[k]=v;else e.setAttribute(k,v===true?'':String(v))}for(const c of [].concat(kids))if(c!==null&&c!==undefined&&c!==false)e.append(c&&c.nodeType?c:doc.createTextNode(String(c)));return e}
const T=n=>K.fmt(n)+' تومان';

function mount(ctx){
 const {api,notify,run}=ctx;
 injectCss();
 let current=null,host=null,opener=null;
 const S={}; // انتخاب‌های صفحه برای سفارش باز: روش، انعام، دریافتی نقد، ردیف‌های ترکیبی
 const reset=()=>{Object.assign(S,{method:'cash',cashCode:'1001',cardCode:'',c2cCode:'',ref:'',tendered:'',tip:0,tipCustom:'',rows:[{method:'cash',amount:'',ref:''},{method:'card',amount:'',ref:''}],guests:2,pin:null,done:null,guestMethod:{},guestTip:{},requestId:'co-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,8)})};
 reset();
 const banks=()=>(ctx.accounts?ctx.accounts():[]).filter(a=>!ctx.isCashBox(a.id));
 const cashBoxes=()=>(ctx.accounts?ctx.accounts():[]).filter(a=>ctx.isCashBox(a.id));
 const snapOrder=id=>{try{return api.restaurantSnapshot().orders.find(o=>o.id===id)||null}catch{return null}};
 const settleState=o=>{if(!o||typeof api.restaurantSettleState!=='function')return null;try{return api.restaurantSettleState(o.id)}catch{return null}};
 // «اول پرداخت» (فاز ۵): سفارش پیشخوان/بیرون‌بر با روشن بودن گزینه پیش از آماده‌شدن هم قابل پرداخت است.
 const payable=o=>{if(!o)return false;if(['ready','served'].includes(o.status))return true;const st=settleState(o);return !!(st&&st.payable)};
 const perm=()=>{try{return api.restaurantPermissionState()}catch{return {enforced:false}}};
 const managers=()=>{try{return api.restaurantStaff().filter(s=>s.role==='manager'&&s.hasPin)}catch{return []}};
 const walletOf=o=>{if(!o||!o.partyId||typeof api.restaurantWalletBalance!=='function')return 0;try{return api.restaurantWalletBalance(o.partyId)}catch{return 0}};
 const customerName=o=>{if(o.customerName)return o.customerName;try{return api.restaurantCustomerProfile(o.partyId).name||'مشتری'}catch{return 'مشتری'}};
 const tierOf=o=>{if(!o||!o.partyId||typeof api.restaurantCustomerTier!=='function')return null;try{return api.restaurantCustomerTier(o.partyId)}catch{return null}};

 function openerFor(order){
  const b=h('button',{type:'button',className:'primary cafe-co-open',text:'صفحه تسویه',aria:'صفحه تسویه سفارش '+order.number,dataset:{checkoutOrder:order.id}});
  b.addEventListener('click',()=>open(order.id,b));
  return b;
 }
 function open(orderId,from){
  if(current!==orderId)reset();
  current=orderId;opener=from||null;
  if(!host){host=h('div',{id:'cafeCheckout',role:'dialog','aria-modal':'true','aria-labelledby':'cafeCheckoutTitle'});host.addEventListener('click',e=>{if(e.target===host)close()});doc.body.append(host)}
  render();host.querySelector('.co-x')?.focus();
 }
 function close(){if(!host)return;host.remove();host=null;const o=current;current=null;reset();if(opener&&opener.isConnected)opener.focus();else{const b=doc.querySelector('[data-checkout-order="'+o+'"]');b?.focus()}}
 doc.addEventListener('keydown',e=>{if(e.key==='Escape'&&host){e.preventDefault();if(S.pin){S.pin=null;render()}else close()}});

 // قفل ارسال مشترک (همان قرارداد #237/#239): تا پایان ذخیره، دکمه‌های برگه غیرفعال و aria-busy‌اند و کلیک دوباره نوشتن دوم نمی‌سازد.
 const writeLock=CC.createSubmitLock();
 async function act(fn,ok){
  if(writeLock.isPending())return undefined;
  const r=await writeLock.run(host?[...host.querySelectorAll('button')]:[],()=>run(fn,ok));
  if(host)render();return r;
 }

 function render(){
  if(!host)return;
  const sheet=h('div',{className:'co-sheet'});
  if(S.done){host.replaceChildren(sheet);sheet.append(header(S.done.title,S.done.where),doneView());return}
  const order=snapOrder(current);
  if(!order||['settled','cancelled','merged'].includes(order.status)){host.replaceChildren(sheet);sheet.append(header('تسویه سفارش',''),h('p',{className:'co-note',text:'این سفارش دیگر باز نیست.'}));return}
  let bill=null;try{bill=ctx.billOf(order.id)}catch(e){sheet.append(h('p',{className:'co-warn',role:'alert',text:e.message}))}
  const where=order.tableName||({dine_in:'سالن',takeaway:'بیرون‌بر',delivery:'پیک',counter:'پیشخوان'}[order.serviceType]||'');
  sheet.append(header('تسویه سفارش '+K.faDigits(order.number),where));
  if(order.partyId)sheet.append(customerCard(order));
  if(bill)sheet.append(billCard(order,bill));
  const hasSplit=!!(order.split&&order.split.guests&&order.split.guests.length);
  if(bill&&!payable(order)){sheet.append(h('div',{className:'co-card'},[h('p',{className:'co-note',role:'status',text:'پرداخت پس از آماده‌شدن همه اقلام در آشپزخانه فعال می‌شود. تا آن زمان می‌توانی تخفیف را تنظیم یا پیش‌صورت‌حساب چاپ کنی.'})]));sheet.append(footer([printButton(order,'چاپ پیش‌صورت‌حساب')]));host.replaceChildren(sheet);return}
  if(bill&&hasSplit){sheet.append(guestsCard(order));host.replaceChildren(sheet);return}
  {const st=settleState(order);if(bill&&st&&st.payFirst)sheet.append(h('div',{className:'co-card co-payfirst',role:'status'},[h('b',{text:'اول پرداخت'}),h('p',{className:'co-note',text:st.needsSend?'با ثبت پرداخت، اقلام به آشپزخانه فرستاده می‌شوند و سفارش روی تابلوی تحویل اعلام می‌شود.':'سفارش پس از پرداخت در آشپزخانه آماده و روی تابلوی تحویل اعلام می‌شود.'})]))}
  if(bill){sheet.append(discountCard(order,bill),splitCard(order),methodCard(order,bill),tipCard(bill));sheet.append(footer([payButton(order,bill),printButton(order,'چاپ پیش‌صورت‌حساب')]))}
  host.replaceChildren(sheet);
 }
 function header(title,where){
  return h('div',{className:'co-head'},[h('div',{},[h('h2',{id:'cafeCheckoutTitle',text:title}),where?h('small',{text:where}):null]),h('button',{type:'button',className:'co-x',aria:'بستن صفحه تسویه',text:'✕',onclick:close})]);
 }
 function footer(btns){return h('div',{className:'co-foot'},btns)}
 function printButton(order,label){return h('button',{type:'button',className:'secondary',text:label,onclick:()=>{ctx.printDoc('bill',order.id).catch(e=>notify(e.message,true))}})}
 function customerCard(order){
  const tier=tierOf(order),wallet=walletOf(order);
  const box=h('div',{className:'co-card co-cust'},[h('span',{},[h('b',{text:customerName(order)}),tier?h('span',{text:' '}):null,tier?h('span',{className:'co-badge',title:'سطح بر اساس خرید ۱۲ ماه اخیر: '+T(tier.spend),text:'سطح '+tier.label}):null]),h('span',{className:'co-note',text:'کیف پول: '+T(wallet)})]);
  if(tier&&tier.next)box.append(h('small',{className:'co-note',style:'flex-basis:100%',text:K.fmt(tier.next.remaining)+' تومان تا سطح '+tier.next.label}));
  if(typeof api.topUpRestaurantWallet==='function'){
   const det=h('details',{className:'co-wallet',style:'flex-basis:100%'});if(S.walletOpen)det.open=true;det.addEventListener('toggle',()=>{S.walletOpen=det.open});
   const amt=h('input',{type:'text',inputMode:'numeric',aria:'مبلغ کیف پول',placeholder:'مبلغ (تومان)'});
   const acc=h('select',{aria:'صندوق یا حساب کیف پول'});for(const a of (ctx.accounts?ctx.accounts():[]))acc.append(h('option',{value:a.id,text:a.name}));
   const rid=()=>'w'+Date.now().toString(36)+Math.random().toString(36).slice(2,8);
   const top=()=>{const v=K.money(amt.value);if(Number.isNaN(v)||!v){notify('مبلغ شارژ را درست وارد کن.',true);return}act(()=>api.topUpRestaurantWallet({partyId:order.partyId,amount:v,cashCode:acc.value,requestId:rid(),date:ctx.dateNow()}),r=>'کیف پول شارژ شد؛ موجودی: '+T(r.balance))};
   const out=()=>{const v=K.money(amt.value);if(Number.isNaN(v)){notify('مبلغ بازپرداخت معتبر نیست.',true);return}act(()=>api.refundRestaurantWallet({partyId:order.partyId,amount:v||undefined,cashCode:acc.value,requestId:rid(),date:ctx.dateNow()}),r=>'موجودی کیف پول بازپرداخت شد؛ مانده: '+T(r.balance))};
   det.append(h('summary',{style:'min-height:44px;display:flex;align-items:center;cursor:pointer;font-size:14px;font-weight:700',text:'شارژ یا بازپرداخت کیف پول'}),h('div',{className:'co-row'},[h('label',{},['مبلغ',amt]),h('label',{},['صندوق / حساب',acc])]),h('div',{className:'co-row'},[h('button',{type:'button',className:'co-chip',text:'شارژ کیف پول',onclick:top}),h('button',{type:'button',className:'co-chip',text:'بازپرداخت موجودی',title:'بدون مبلغ، کل موجودی بازپرداخت می‌شود (نیاز به دسترسی برگشت/استرداد)',onclick:out})]));
   box.append(det);
  }
  return box;
 }
 function billCard(order,bill){
  const lines=h('ul',{className:'co-lines'});
  for(const l of bill.lines){const qty=K.faDigits(Number(l.quantity)%1?Number(l.quantity).toFixed(3).replace(/0+$/,''):l.quantity);const name=l.name+' × '+qty;lines.append(h('li',{},[l.state==='active'?h('span',{text:name}):h('s',{text:name+(l.state==='comp'?' (مهمانی)':' (ابطال)')}),h('span',{text:l.state==='active'?K.fmt(l.base):'۰'})]))}
  const row=(k,v,cls)=>h('div',{className:cls||''},[h('span',{text:k}),h('span',{text:v})]);
  const sum=h('div',{className:'co-sum'},[row('جمع اقلام',T(bill.subtotal))]);
  if(bill.discount)sum.append(row(bill.promoCode?'تخفیف (کد '+bill.promoCode+')':'تخفیف','−'+T(bill.discount)));
  if(bill.loyaltyDiscount)sum.append(row('امتیاز باشگاه','−'+T(bill.loyaltyDiscount)));
  if(bill.serviceCharge)sum.append(row('حق سرویس ('+K.faDigits(bill.serviceChargePercent)+'٪)',T(bill.serviceCharge)));
  if(bill.deliveryFee)sum.append(row('هزینه ارسال',T(bill.deliveryFee)));
  sum.append(row('مالیات و عوارض',T(bill.tax||0)));
  sum.append(row('قابل پرداخت',T(bill.total),'co-sum-total'));
  return h('div',{className:'co-card'},[h('div',{className:'co-total'},[h('span',{text:'مبلغ صورت‌حساب'}),h('b',{className:'co-amount',text:K.fmt(bill.total)})]),lines,sum]);
 }
 /* ---------- تخفیف آماده و حق سرویس ---------- */
 function discountCard(order,bill){
  const box=h('div',{className:'co-card'},[h('h3',{text:'تخفیف و حق سرویس'})]);
  const cur=order.discount||{type:'none',value:0};
  const chips=h('div',{className:'co-chips',role:'group',aria:'تخفیف آماده'});
  const apply=(type,value)=>requestDiscount(order,{discountType:type,discountValue:value,serviceChargePercent:order.serviceChargePercent||0,deliveryFee:order.deliveryFee||0});
  chips.append(h('button',{type:'button',className:'co-chip','aria-pressed':String(cur.type==='none'),text:'بدون تخفیف',onclick:()=>apply('none',0)}));
  for(const p of K.DISCOUNT_PRESETS)chips.append(h('button',{type:'button',className:'co-chip','aria-pressed':String(cur.type==='percent'&&Number(cur.value)===p),aria:'تخفیف '+K.faDigits(p)+' درصد',title:'−'+T(K.discountPreview(bill.subtotal,p)),text:K.faDigits(p)+'٪',onclick:()=>apply('percent',p)}));
  box.append(chips);
  const amt=h('input',{type:'text',inputMode:'numeric',aria:'تخفیف مبلغی به تومان',placeholder:'مبلغ تخفیف (تومان)',value:cur.type==='amount'?String(cur.value):''});
  box.append(h('div',{className:'co-row'},[h('label',{},['تخفیف مبلغی',amt]),h('button',{type:'button',className:'co-chip',text:'اعمال مبلغ',onclick:()=>{const v=K.money(amt.value);if(Number.isNaN(v)||!v){notify('مبلغ تخفیف را درست وارد کن.',true);return}apply('amount',v)}})]));
  if(K.discountNeedsApproval(perm()))box.append(h('p',{className:'co-note',text:'تخفیف فقط با تأیید مدیر (PIN) اعمال می‌شود.'}));
  const sc=Number(order.serviceChargePercent||0);
  const svc=h('div',{className:'co-chips',role:'group',aria:'حق سرویس'});
  for(const p of [0,5,10])svc.append(h('button',{type:'button',className:'co-chip','aria-pressed':String(sc===p),aria:'حق سرویس '+K.faDigits(p)+' درصد',text:p?'سرویس '+K.faDigits(p)+'٪':'بدون سرویس',onclick:()=>act(()=>api.setRestaurantBillAdjustments(order.id,{discountType:cur.type||'none',discountValue:cur.value||0,serviceChargePercent:p,deliveryFee:order.deliveryFee||0}),b=>'صورت‌حساب به‌روز شد: '+T(b.total))}));
  box.append(h('div',{className:'co-row'},[svc]));
  if(S.pin)box.append(pinForm(order));
  return box;
 }
 function requestDiscount(order,d){
  const same=order.discount&&order.discount.type===d.discountType&&Number(order.discount.value)===Number(d.discountValue);
  if(d.discountType!=='none'&&!same&&K.discountNeedsApproval(perm())){
   if(!managers().length){notify('برای تخفیف، مدیر با PIN باید وارد شود یا تأیید کند؛ مدیری با PIN تعریف نشده است.',true);return}
   S.pin={d};render();host?.querySelector('.co-pin input[type="password"]')?.focus();return;
  }
  act(()=>api.setRestaurantBillAdjustments(order.id,d),b=>'صورت‌حساب به‌روز شد: '+T(b.total));
 }
 function pinForm(order){
  const d=S.pin.d,label=d.discountType==='percent'?K.faDigits(d.discountValue)+'٪':T(d.discountValue);
  const who=h('select',{aria:'مدیر تأییدکننده'});for(const m of managers())who.append(h('option',{value:m.id,text:m.name}));
  const pin=h('input',{type:'password',inputMode:'numeric',autocomplete:'off',maxLength:12,aria:'PIN مدیر',placeholder:'PIN مدیر'});
  const go=async()=>{const r=await act(()=>api.applyRestaurantDiscountWithPin(order.id,d,{managerId:who.value,pin:pin.value}),b=>'تخفیف '+label+' با تأیید مدیر اعمال شد: '+T(b.total));if(r){S.pin=null;render()}else{pin.value='';pin.focus()}};
  pin.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();go()}});
  return h('div',{className:'co-pin',role:'group',aria:'تأیید مدیر'},[h('b',{text:'تأیید مدیر برای تخفیف '+label}),h('div',{className:'co-row'},[h('label',{},['مدیر',who]),h('label',{},['PIN',pin])]),h('div',{className:'co-row'},[h('button',{type:'button',className:'primary',style:'min-height:44px',text:'تأیید مدیر و اعمال تخفیف',onclick:go}),h('button',{type:'button',className:'secondary',style:'min-height:44px',text:'انصراف از تخفیف',onclick:()=>{S.pin=null;render()}})])]);
 }
 /* ---------- تقسیم ---------- */
 function splitCard(order){
  const n=h('input',{type:'number',min:'2',max:'30',step:'1',value:String(S.guests),aria:'تعداد مهمانان تقسیم مساوی',style:'max-width:110px'});n.addEventListener('input',()=>{S.guests=Math.max(2,Math.min(30,Math.round(Number(n.value)||2)))});
  const hasPoints=!!(order.loyaltyRedeem&&order.loyaltyRedeem.points>0);
  return h('div',{className:'co-card'},[h('h3',{text:'تقسیم بین مهمانان'}),h('div',{className:'co-row'},[h('label',{},['تعداد نفرات',n]),h('button',{type:'button',className:'co-chip',text:'تقسیم مساوی',onclick:()=>act(()=>api.createRestaurantSplit(order.id,{mode:'equal',guests:S.guests,...(hasPoints?{loyaltyGuest:1}:{})}),s=>'صورت‌حساب بین '+K.faDigits(s.guestCount)+' مهمان تقسیم شد.')})]),h('p',{className:'co-note',text:'تقسیم بر اساس قلم از بخش تقسیم در کارت سفارش انجام می‌شود و این‌جا برای دریافت سهم هر مهمان نمایش داده می‌شود.'})]);
 }
 function guestsCard(order){
  const s=order.split,box=h('div',{className:'co-card'},[h('h3',{text:'دریافت سهم مهمانان ('+(s.mode==='equal'?'مساوی':'بر اساس قلم')+')'})]);
  const open=s.guests.filter(g=>g.status!=='settled');
  for(const g of s.guests){
   const row=h('div',{className:'co-guest',dataset:{guest:String(g.guest)}});
   row.append(h('div',{className:'co-guest-head'},[h('b',{text:'مهمان '+K.faDigits(g.guest)}),h('span',{text:T(g.total)})]));
   if(g.status==='settled'){row.append(h('span',{className:'co-paid',text:'پرداخت شد'+(g.due?' (مانده '+T(g.due)+')':'')}));box.append(row);continue}
   const m=S.guestMethod[g.guest]||'cash';
   const ms=h('div',{className:'co-chips',role:'radiogroup',aria:'روش پرداخت مهمان '+K.faDigits(g.guest)});
   for(const [id,label] of [['cash','نقد'],['card','کارتخوان']])ms.append(h('button',{type:'button',role:'radio',className:'co-chip','aria-checked':String(m===id),text:label,onclick:()=>{S.guestMethod[g.guest]=id;render()}}));
   const acc=h('select',{aria:'حساب سهم مهمان '+K.faDigits(g.guest)});for(const a of (m==='cash'?cashBoxes():banks()))acc.append(h('option',{value:a.id,text:a.name}));
   const tp=S.guestTip[g.guest]||0;const tips=h('div',{className:'co-chips',role:'group',aria:'انعام مهمان '+K.faDigits(g.guest)});
   for(const p of K.TIP_PRESETS)tips.append(h('button',{type:'button',className:'co-chip','aria-pressed':String(tp===p),text:p?K.faDigits(p)+'٪':'بدون انعام',onclick:()=>{S.guestTip[g.guest]=p;render()}}));
   row.append(ms,h('div',{className:'co-row'},[h('label',{},['حساب',acc])]),tips);
   if(m==='card'&&!banks().length)row.append(h('p',{className:'co-warn',text:'ابتدا یک حساب بانکی برای کارتخوان تعریف کن.'}));
   const tip=K.tipFor(g.total,tp);
   row.append(h('button',{type:'button',className:'primary',style:'min-height:48px',text:'دریافت سهم مهمان '+K.faDigits(g.guest)+': '+T(g.total+tip),onclick:()=>{if(!acc.value){notify('حساب دریافت را انتخاب کن.',true);return}act(async()=>{const r=await api.settleRestaurantGuest(order.id,g.guest,{date:ctx.dateNow(),payments:[{amount:g.total,cashCode:acc.value}],tip:tip?{amount:tip,cashCode:acc.value}:null});if(r.allSettled)S.done={title:'تسویه سفارش '+K.faDigits(order.number),where:'همه مهمانان پرداخت کردند',orderId:order.id,change:0,split:true};api.refresh?.();return r},r=>'فاکتور '+r.invoice.number+' صادر شد'+(r.allSettled?'؛ همه مهمانان تسویه شدند.':'.'))}}));
   box.append(row);
  }
  if(!s.guests.some(g=>g.invoiceId))box.append(h('div',{className:'co-row'},[h('button',{type:'button',className:'secondary',style:'min-height:44px',text:'برداشتن تقسیم',onclick:()=>act(()=>api.cancelRestaurantSplit(order.id),'تقسیم لغو شد.')})]));
  if(!open.length)box.append(h('p',{className:'co-note',text:'همه سهم‌ها پرداخت شده است.'}));
  return box;
 }
 /* ---------- روش پرداخت ---------- */
 function ensureAccounts(){const b=banks();if(!S.cardCode&&b[0])S.cardCode=b[0].id;if(!S.c2cCode&&b[0])S.c2cCode=b[0].id;if(!cashBoxes().some(a=>a.id===S.cashCode))S.cashCode=cashBoxes()[0]?.id||'1001'}
 function methodCard(order,bill){
  ensureAccounts();
  const wallet=walletOf(order);
  const box=h('div',{className:'co-card'},[h('h3',{text:'روش پرداخت'})]);
  const grid=h('div',{className:'co-methods',role:'radiogroup',aria:'روش پرداخت'});
  for(const m of K.METHODS){
   if(m.id==='wallet'&&!(order.partyId&&wallet>0))continue;
   grid.append(h('button',{type:'button',role:'radio',className:'co-chip','aria-checked':String(S.method===m.id),dataset:{method:m.id},text:m.label,onclick:()=>{S.method=m.id;render()}}));
  }
  box.append(grid);
  const sel=(aria,list,value,onchange)=>{const s=h('select',{aria});for(const a of list)s.append(h('option',{value:a.id,text:a.name}));if(list.some(a=>a.id===value))s.value=value;s.addEventListener('change',()=>onchange(s.value));return s};
  const tip=currentTip(bill);
  if(S.method==='cash'){
   box.append(h('div',{className:'co-row'},[h('label',{},['صندوق',sel('صندوق دریافت نقد',cashBoxes(),S.cashCode,v=>{S.cashCode=v})])]));
   box.append(cashTender(bill.total+tip));
  }else if(S.method==='card'){
   if(!banks().length)box.append(h('p',{className:'co-warn',text:'برای کارتخوان ابتدا یک حساب بانکی تعریف کن.'}));
   else box.append(h('div',{className:'co-row'},[h('label',{},['حساب کارتخوان',sel('حساب بانکی کارتخوان',banks(),S.cardCode,v=>{S.cardCode=v})])]));
  }else if(S.method==='card2card'){
   if(!banks().length)box.append(h('p',{className:'co-warn',text:'برای کارت‌به‌کارت ابتدا یک حساب بانکی تعریف کن.'}));
   else{const ref=h('input',{type:'text',inputMode:'numeric',maxLength:40,value:S.ref,aria:'شماره پیگیری یا ۴ رقم آخر کارت مبدأ',placeholder:'شماره پیگیری / ۴ رقم آخر کارت'});ref.addEventListener('input',()=>{S.ref=ref.value});
    box.append(h('div',{className:'co-row'},[h('label',{},['واریز به حساب',sel('حساب بانکی مقصد کارت‌به‌کارت',banks(),S.c2cCode,v=>{S.c2cCode=v})]),h('label',{},['پیگیری',ref])]))}
  }else if(S.method==='wallet'){
   box.append(h('p',{className:'co-note',text:'موجودی کیف پول: '+T(wallet)+(wallet<bill.total?'؛ کمتر از مبلغ صورت‌حساب است و از «ترکیبی» استفاده کن.':'')}));
   if(tip)box.append(h('p',{className:'co-note',text:'انعام از کیف پول برداشت نمی‌شود و نقد به صندوق ثبت می‌شود.'}));
  }else if(S.method==='mixed'){
   box.append(mixedRows(order,bill,wallet));
  }
  return box;
 }
 function cashTender(cashDue){
  const wrap=h('div',{});
  const inp=h('input',{type:'text',inputMode:'numeric',value:S.tendered,aria:'مبلغ دریافتی نقد',placeholder:'دریافتی از مشتری (تومان)'});
  const out=h('div',{className:'co-change',role:'status','aria-live':'polite'});
  const draw=()=>{const c=K.changeFor(S.tendered,cashDue);out.dataset.short=String(!!(c.valid&&c.short));out.replaceChildren(h('span',{text:!c.valid?'مبلغ دریافتی معتبر نیست':c.short?'کم است':'باقی پول'}),h('b',{className:'co-change-amount',text:!c.valid?'—':T(c.short||c.change)}))};
  inp.addEventListener('input',()=>{S.tendered=inp.value;draw()});
  const chips=h('div',{className:'co-chips',role:'group',aria:'مبلغ‌های پیشنهادی نقد'});
  for(const v of K.cashSuggestions(cashDue))chips.append(h('button',{type:'button',className:'co-chip',text:K.fmt(v),aria:'دریافت '+K.fmt(v)+' تومان نقد',onclick:()=>{S.tendered=K.faDigits(v);inp.value=S.tendered;draw()}}));
  draw();wrap.append(h('div',{className:'co-row'},[h('label',{},['دریافتی',inp])]),chips,out);
  return wrap;
 }
 function mixedRows(order,bill,wallet){
  const wrap=h('div',{});
  const methods=[['cash','نقد'],['card','کارتخوان'],['card2card','کارت‌به‌کارت']].concat(order.partyId&&wallet>0?[['wallet','کیف پول']]:[]);
  const rest=h('p',{className:'co-note',role:'status'});
  const drawRest=()=>{const r=K.mixedRemaining(bill.total,S.rows);rest.textContent=r?'مانده تقسیم‌نشده: '+T(r)+' (اگر بماند، نسیه ثبت می‌شود)':'همه مبلغ تقسیم شد.'};
  S.rows.forEach((r,i)=>{
   const ms=h('select',{aria:'روش ردیف '+K.faDigits(i+1)});for(const [v,t] of methods)ms.append(h('option',{value:v,text:t}));ms.value=methods.some(m=>m[0]===r.method)?r.method:'cash';r.method=ms.value;
   const a=h('input',{type:'text',inputMode:'numeric',value:r.amount,aria:'مبلغ ردیف '+K.faDigits(i+1),placeholder:'مبلغ'});
   a.addEventListener('input',()=>{r.amount=a.value;drawRest()});ms.addEventListener('change',()=>{r.method=ms.value;render()});
   const kids=[h('label',{},['روش',ms]),h('label',{},['مبلغ',a])];
   if(r.method==='card2card'){const ref=h('input',{type:'text',maxLength:40,value:r.ref||'',aria:'پیگیری ردیف '+K.faDigits(i+1),placeholder:'پیگیری'});ref.addEventListener('input',()=>{r.ref=ref.value});kids.push(h('label',{},['پیگیری',ref]))}
   kids.push(h('button',{type:'button',className:'co-chip',aria:'باقی مبلغ در ردیف '+K.faDigits(i+1),text:'باقی',onclick:()=>{const others=S.rows.filter(x=>x!==r);r.amount=K.faDigits(K.mixedRemaining(bill.total,others));render()}}));
   if(S.rows.length>2)kids.push(h('button',{type:'button',className:'co-chip',aria:'حذف ردیف '+K.faDigits(i+1),text:'✕',onclick:()=>{S.rows.splice(i,1);render()}}));
   wrap.append(h('div',{className:'co-row',dataset:{mixedRow:String(i)}},kids));
  });
  const b=banks(),cb=cashBoxes();
  const accRow=h('div',{className:'co-row'});
  const sel=(aria,list,value,on)=>{const s=h('select',{aria});for(const x of list)s.append(h('option',{value:x.id,text:x.name}));if(list.some(x=>x.id===value))s.value=value;s.addEventListener('change',()=>on(s.value));return s};
  if(S.rows.some(r=>r.method==='cash'))accRow.append(h('label',{},['صندوق نقد',sel('صندوق ردیف نقد',cb,S.cashCode,v=>{S.cashCode=v})]));
  if(S.rows.some(r=>r.method==='card')&&b.length)accRow.append(h('label',{},['حساب کارتخوان',sel('حساب کارتخوان ردیف‌ها',b,S.cardCode,v=>{S.cardCode=v})]));
  if(S.rows.some(r=>r.method==='card2card')&&b.length)accRow.append(h('label',{},['حساب کارت‌به‌کارت',sel('حساب کارت‌به‌کارت ردیف‌ها',b,S.c2cCode,v=>{S.c2cCode=v})]));
  wrap.append(accRow,h('div',{className:'co-row'},[h('button',{type:'button',className:'co-chip',text:'افزودن ردیف پرداخت',onclick:()=>{S.rows.push({method:'cash',amount:'',ref:''});render()}})]),rest);
  drawRest();return wrap;
 }
 /* ---------- انعام ---------- */
 function currentTip(bill){const v=K.tipFor(bill.total,S.tip,S.tipCustom);return Number.isNaN(v)?0:v}
 function tipCard(bill){
  const box=h('div',{className:'co-card'},[h('h3',{text:'انعام'})]);
  const chips=h('div',{className:'co-chips',role:'group',aria:'انعام سریع'});
  for(const p of K.TIP_PRESETS)chips.append(h('button',{type:'button',className:'co-chip','aria-pressed':String(S.tip===p),aria:p?'انعام '+K.faDigits(p)+' درصد':'بدون انعام',text:p?K.faDigits(p)+'٪':'بدون انعام',onclick:()=>{S.tip=p;render()}}));
  chips.append(h('button',{type:'button',className:'co-chip','aria-pressed':String(S.tip==='custom'),text:'انعام دلخواه',onclick:()=>{S.tip='custom';render();host?.querySelector('[data-tip-custom]')?.focus()}}));
  box.append(chips);
  if(S.tip==='custom'){const inp=h('input',{type:'text',inputMode:'numeric',value:S.tipCustom,aria:'مبلغ انعام دلخواه',placeholder:'مبلغ انعام (تومان)',dataset:{tipCustom:'1'}});inp.addEventListener('change',()=>{S.tipCustom=inp.value;render()});box.append(h('div',{className:'co-row'},[h('label',{},['مبلغ انعام',inp])]))}
  const tip=currentTip(bill);if(tip)box.append(h('p',{className:'co-note',text:'انعام '+T(tip)+' جدا از فروش به حساب انعام کارکنان ثبت می‌شود.'}));
  return box;
 }
 function tipAccount(){if(S.method==='card')return S.cardCode;if(S.method==='card2card')return S.c2cCode;if(S.method==='mixed'){const r=S.rows.find(x=>K.money(x.amount)>0&&x.method!=='wallet');if(r)return r.method==='card'?S.cardCode:r.method==='card2card'?S.c2cCode:S.cashCode}return S.cashCode}
 function plan(order,bill){
  return K.buildPayments({total:bill.total,method:S.method,cashCode:S.cashCode,cardCode:S.cardCode,c2cCode:S.c2cCode,ref:S.ref,rows:S.rows,walletBalance:walletOf(order),isCashBox:ctx.isCashBox});
 }
 function payButton(order,bill){
  const tip=currentTip(bill);let label='دریافت '+T(bill.total+tip)+' و صدور فاکتور';
  let p=null;try{p=plan(order,bill)}catch{}
  if(p&&p.due>0)label='ثبت '+T(p.paid+tip)+' و '+K.fmt(p.due)+' نسیه';
  return h('button',{type:'button',className:'primary co-pay',text:label,onclick:()=>pay(order.id)});
 }
 async function pay(orderId){
  const order=snapOrder(orderId);if(!order)return;let bill;try{bill=ctx.billOf(orderId)}catch(e){notify(e.message,true);return}
  let p;try{p=plan(order,bill)}catch(e){notify(e.message,true);return}
  const tipValue=K.tipFor(bill.total,S.tip,S.tipCustom);if(Number.isNaN(tipValue)){notify('مبلغ انعام معتبر نیست.',true);return}
  if(S.method==='cash'){const c=K.changeFor(S.tendered,bill.total+tipValue);if(!c.valid){notify('مبلغ دریافتی نقد معتبر نیست.',true);return}if(!c.empty&&c.short){notify('مبلغ دریافتی '+T(c.short)+' کمتر از مبلغ قابل پرداخت است.',true);return}}
  const change=S.method==='cash'?K.changeFor(S.tendered,bill.total+tipValue).change:0;
  const tipAcc=tipAccount();
  const st=settleState(order);
  const r=await act(async()=>{
   if(st&&st.payFirst&&st.needsSend)api.sendRestaurantOrderToKitchen(orderId);
   const res=await api.settleRestaurantOrder(orderId,{date:ctx.dateNow(),payments:p.payments,tip:tipValue?{amount:tipValue,cashCode:tipAcc}:null,requestId:S.requestId});
   let walletPaid=0;
   if(p.wallet){try{const w=await api.payRestaurantInvoiceFromWallet({invoiceId:res.invoice.id,amount:p.wallet,requestId:'co-'+String(orderId).replace(/[^A-Za-z0-9_-]/g,'')});walletPaid=p.wallet;res.invoice=w.invoice||res.invoice}catch(e){notify('فاکتور صادر شد اما برداشت از کیف پول انجام نشد: '+e.message+' — مانده در حساب مشتری است.',true)}}
   api.refresh?.();return {...res,walletPaid};
  },res=>res.invoice.due===0?'پرداخت کامل و فاکتور '+res.invoice.number+' صادر شد.':'فاکتور '+res.invoice.number+' صادر شد؛ مانده '+K.fmt(res.invoice.due)+' تومان در حساب مشتری ثبت شد.');
  if(r){S.done={title:'تسویه سفارش '+K.faDigits(order.number),where:order.tableName||'',orderId,invoiceNumber:r.invoice.number,total:bill.total,tip:tipValue,due:r.invoice.due,change,payFirst:!!r.payFirst,queueNumber:order.queueNumber||null};render()}
 }
 function doneView(){
  const d=S.done;
  const box=h('div',{className:'co-card co-done',role:'status'},[h('b',{text:d.split?'همه سهم‌ها پرداخت شد':'پرداخت ثبت شد'})]);
  if(d.invoiceNumber)box.append(h('span',{text:'فاکتور '+d.invoiceNumber}),h('span',{text:'مبلغ: '+T(d.total)}));
  if(d.tip)box.append(h('span',{text:'انعام: '+T(d.tip)}));
  if(d.due)box.append(h('span',{className:'co-warn',text:'مانده نسیه: '+T(d.due)}));
  if(d.payFirst)box.append(h('span',{className:'co-payfirst-done',text:(d.queueNumber?'شماره صف '+K.faDigits(d.queueNumber)+'؛ ':'')+'سفارش در آشپزخانه آماده می‌شود و روی تابلوی تحویل اعلام می‌شود.'}));
  if(d.change)box.append(h('div',{className:'co-change',style:'width:100%'},[h('span',{text:'باقی پول مشتری'}),h('b',{className:'co-change-amount',text:T(d.change)})]));
  const foot=footer([d.split?null:h('button',{type:'button',className:'primary',text:'چاپ رسید',onclick:()=>{ctx.printDoc('bill',d.orderId).catch(e=>notify(e.message,true))}}),h('button',{type:'button',className:'secondary',text:'بستن و سفارش بعدی',onclick:close})]);
  const wrap=h('div',{},[box,foot]);return wrap;
 }
 const handle={opener:openerFor,open,close,isOpen:()=>!!host,refresh:()=>{if(host)render()}};
 root.HesabyarCafeCheckoutUI=handle;
 return handle;
}
root.HesabyarCafeCheckout=Object.freeze({mount});
if(typeof module!=='undefined'&&module.exports)module.exports={mount};
})(typeof window!=='undefined'?window:globalThis);
