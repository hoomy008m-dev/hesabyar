/* حساب‌یار کافه — کیوسک سفارش تمام‌صفحه (بازطراحی فاز ۵، الهام از finosa A1).
 * مشتری «اینجا می‌خورم» یا «بیرون‌بر» را انتخاب می‌کند، با کاشی‌های بزرگ (نام و قیمت) سبد می‌سازد، یادداشت می‌گذارد و
 * سفارش با یک شماره صف بزرگ در صندوق «در انتظار تأیید» ثبت می‌شود. پرداخت و تأیید با صندوق‌دار است.
 * بی‌کاری (پیش‌فرض ۶۰ ثانیه) کیوسک را به صفحه شروع برمی‌گرداند و سبد را خالی می‌کند. خروج، وقتی PIN مدیر تعریف شده،
 * فقط با PIN مدیر است (Esc هم خارج نمی‌کند). پنجره دوم با نشانی #kiosk همین کیوسک را باز می‌کند و از همان مسیر همگام‌سازی
 * بین تب‌ها (مخزن مشترک) تازه می‌ماند؛ پیش از هر ثبت، مخزن تازه‌خوانی و پس از آن ذخیره (flush) می‌شود.
 * فقط متغیرهای تم اصلی برنامه؛ ارقام فارسی؛ هدف لمسی ≥۴۴px و متن ≥۱۲px. */
(function(root){
'use strict';
const doc=root.document;if(!doc)return;
const K=root.HesabyarCafeKioskCore;if(!K)return;
const CC=root.HesabyarCafeCore;

const CSS=`
#cafeKiosk{position:fixed;inset:0;z-index:2147483000;display:flex;flex-direction:column;background:var(--bg);color:var(--text);font:inherit;overflow:hidden}
#cafeKiosk *{box-sizing:border-box}
#cafeKiosk button{font:inherit;min-height:44px;cursor:pointer;color:var(--text)}
#cafeKiosk button:focus-visible,#cafeKiosk input:focus-visible,#cafeKiosk select:focus-visible{outline:3px solid var(--focus);outline-offset:2px}
#cafeKiosk .ck-head{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:12px 16px;border-bottom:1px solid var(--line);background:var(--panel)}
#cafeKiosk .ck-head h2{margin:0;font-size:22px;font-weight:900}
#cafeKiosk .ck-head-tools{display:flex;gap:8px;align-items:center}
#cafeKiosk .ck-exit{min-width:44px;padding:0 14px;border:1px solid var(--line);border-radius:12px;background:var(--panel2);font-size:14px;font-weight:700}
#cafeKiosk .ck-idle{font-size:13px;color:var(--muted)}
#cafeKiosk .ck-body{flex:1;min-height:0;overflow:auto;padding:16px}
#cafeKiosk .ck-start{min-height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:24px;text-align:center}
#cafeKiosk .ck-start h3{margin:0;font-size:30px;font-weight:900}
#cafeKiosk .ck-start p{margin:0;font-size:18px;color:var(--muted)}
#cafeKiosk .ck-services{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px;width:min(720px,100%)}
#cafeKiosk .ck-service{min-height:180px;border:2px solid var(--line);border-radius:24px;background:var(--panel);font-size:28px;font-weight:900}
#cafeKiosk .ck-service:hover{border-color:var(--gold)}
#cafeKiosk .ck-menu{display:grid;grid-template-columns:minmax(0,1fr) minmax(280px,360px);gap:16px;align-items:start}
#cafeKiosk .ck-cats{display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px}
#cafeKiosk .ck-cat{padding:0 18px;border:1px solid var(--line);border-radius:999px;background:var(--panel);font-size:16px;font-weight:700}
#cafeKiosk .ck-cat[aria-pressed="true"]{border-color:var(--gold);background:var(--panel2);color:var(--gold)}
#cafeKiosk .ck-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(180px,1fr));gap:12px}
#cafeKiosk .ck-tile{display:flex;flex-direction:column;align-items:stretch;justify-content:space-between;gap:10px;min-height:132px;padding:16px;border:1px solid var(--line);border-radius:18px;background:var(--panel);text-align:right}
#cafeKiosk .ck-tile b{font-size:20px;font-weight:900;overflow-wrap:anywhere}
#cafeKiosk .ck-tile span{font-size:18px;font-weight:800;color:var(--gold);font-variant-numeric:tabular-nums}
#cafeKiosk .ck-tile small{font-size:13px;color:var(--muted)}
#cafeKiosk .ck-tile[aria-disabled="true"]{opacity:.55;cursor:not-allowed}
#cafeKiosk .ck-tile .ck-in{font-size:14px;color:var(--green);font-weight:800}
#cafeKiosk .ck-cart{position:sticky;top:0;display:flex;flex-direction:column;gap:12px;padding:16px;border:1px solid var(--line);border-radius:18px;background:var(--panel)}
#cafeKiosk .ck-cart h3{margin:0;font-size:20px}
#cafeKiosk .ck-lines{list-style:none;margin:0;padding:0;display:grid;gap:8px}
#cafeKiosk .ck-line{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:8px;align-items:center;padding:8px 0;border-bottom:1px dashed var(--line)}
#cafeKiosk .ck-line b{font-size:16px;overflow-wrap:anywhere}
#cafeKiosk .ck-line small{display:block;font-size:13px;color:var(--muted);font-variant-numeric:tabular-nums}
#cafeKiosk .ck-step{display:flex;align-items:center;gap:6px}
#cafeKiosk .ck-step button{width:44px;height:44px;border:1px solid var(--line);border-radius:12px;background:var(--panel2);font-size:22px;font-weight:900;line-height:1}
#cafeKiosk .ck-step output{min-width:32px;text-align:center;font-size:18px;font-weight:900}
#cafeKiosk .ck-empty{margin:0;padding:16px;border:1px dashed var(--line);border-radius:12px;color:var(--muted);font-size:15px;text-align:center}
#cafeKiosk .ck-note label{display:block;font-size:14px;color:var(--muted);margin-bottom:4px}
#cafeKiosk .ck-note input{width:100%;min-height:44px;padding:8px 12px;border:1px solid var(--line);border-radius:12px;background:var(--panel2);color:var(--text);font:inherit;font-size:16px}
#cafeKiosk .ck-total{display:flex;justify-content:space-between;align-items:baseline;font-size:18px;font-weight:800}
#cafeKiosk .ck-total b{font-size:26px;font-variant-numeric:tabular-nums}
#cafeKiosk .ck-actions{display:grid;gap:8px}
#cafeKiosk .ck-primary{min-height:56px;border:0;border-radius:14px;background:var(--gold);color:var(--bg);font-size:20px;font-weight:900}
#cafeKiosk .ck-primary:disabled{opacity:.55;cursor:not-allowed}
#cafeKiosk .ck-secondary{min-height:48px;border:1px solid var(--line);border-radius:14px;background:var(--panel2);font-size:16px;font-weight:700}
#cafeKiosk .ck-status{min-height:20px;font-size:14px;color:var(--muted)}
#cafeKiosk .ck-status[data-error="1"]{color:var(--red)}
#cafeKiosk .ck-done{min-height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:16px;text-align:center}
#cafeKiosk .ck-done h3{margin:0;font-size:26px}
#cafeKiosk .ck-number{font-size:120px;line-height:1;font-weight:900;color:var(--gold);font-variant-numeric:tabular-nums}
#cafeKiosk .ck-done p{margin:0;font-size:18px;color:var(--muted);max-width:560px}
#cafeKiosk .ck-pin{position:absolute;inset:0;display:grid;place-items:center;background:var(--bg)}
#cafeKiosk .ck-pin form{display:grid;gap:12px;width:min(420px,92vw);padding:20px;border:1px solid var(--line);border-radius:18px;background:var(--panel)}
#cafeKiosk .ck-pin h3{margin:0;font-size:20px}
#cafeKiosk .ck-pin label{font-size:14px;color:var(--muted)}
#cafeKiosk .ck-pin select,#cafeKiosk .ck-pin input{width:100%;min-height:44px;padding:8px 12px;border:1px solid var(--line);border-radius:12px;background:var(--panel2);color:var(--text);font:inherit;font-size:16px}
#cafeKiosk .ck-pin .ck-pin-actions{display:grid;grid-template-columns:1fr 1fr;gap:8px}
@media(max-width:899px){
 #cafeKiosk .ck-menu{grid-template-columns:minmax(0,1fr)}
 #cafeKiosk .ck-cart{position:static}
 #cafeKiosk .ck-grid{grid-template-columns:repeat(2,minmax(0,1fr))}
 #cafeKiosk .ck-services{grid-template-columns:minmax(0,1fr)}
 #cafeKiosk .ck-service{min-height:120px;font-size:24px}
 #cafeKiosk .ck-number{font-size:96px}
 #cafeKiosk .ck-tile{min-height:112px;padding:12px}
 #cafeKiosk .ck-tile b{font-size:17px}
 #cafeKiosk .ck-tile span{font-size:16px}
}
`;

let instance=null;

function make(tag,attrs,children){
 const el=doc.createElement(tag);
 for(const [k,v] of Object.entries(attrs||{})){
  if(v===undefined||v===null||v===false)continue;
  if(k==='class')el.className=v;else if(k==='text')el.textContent=v;else if(k==='aria')el.setAttribute('aria-label',v);else el.setAttribute(k,v===true?'':String(v));
 }
 for(const c of [].concat(children||[]))if(c!==null&&c!==undefined&&c!==false)el.append(c);
 return el;
}
function injectCss(){if(doc.getElementById('cafeKioskStyle'))return;const s=doc.createElement('style');s.id='cafeKioskStyle';s.textContent=CSS;doc.head.append(s)}
const money=n=>K.fmt(n)+' تومان';

function mount(ctx){
 if(instance)return instance;
 const api=ctx.api,notify=ctx.notify||(()=>{});
 const lock=CC.createSubmitLock();
 const S={open:false,screen:'start',service:'',cart:{},category:'',note:'',done:null,lastActivity:Date.now(),requestId:K.requestId(),pin:false,status:'',error:false};
 let host=null,timer=null,prevFocus=null;

 const catalog=()=>{try{return api.restaurantKioskCatalog()}catch{return []}};
 const idleSeconds=()=>{try{return K.idleSeconds(api.restaurantKioskSettings().idleSeconds)}catch{return K.DEFAULT_IDLE_SECONDS}};
 const permission=()=>{try{return api.restaurantPermissionState()}catch{return {enforced:false}}};
 const managers=()=>{try{return api.restaurantStaff().filter(s=>s.role==='manager'&&s.hasPin)}catch{return []}};
 const touch=()=>{S.lastActivity=Date.now()};

 function resetOrder(){Object.assign(S,{screen:'start',service:'',cart:{},category:'',note:'',done:null,pin:false,status:'',error:false,requestId:K.requestId()});touch()}

 function open(){
  if(S.open){render();return}
  injectCss();prevFocus=doc.activeElement;S.open=true;resetOrder();
  host=make('div',{id:'cafeKiosk',role:'dialog','aria-modal':'true','aria-labelledby':'cafeKioskTitle'});
  for(const ev of ['pointerdown','keydown','input','touchstart'])host.addEventListener(ev,touch,{passive:true});
  doc.body.append(host);
  try{const r=doc.documentElement.requestFullscreen&&doc.documentElement.requestFullscreen();if(r&&r.catch)r.catch(()=>{})}catch{}
  timer=setInterval(tick,1000);
  render();
  host.querySelector('.ck-service')?.focus();
 }
 function close(){
  if(!S.open)return;
  S.open=false;clearInterval(timer);timer=null;host?.remove();host=null;
  try{if(doc.fullscreenElement&&doc.exitFullscreen){const r=doc.exitFullscreen();if(r&&r.catch)r.catch(()=>{})}}catch{}
  if(K.isKioskHash(root.location&&root.location.hash)){try{root.history.replaceState(null,'',root.location.pathname+root.location.search)}catch{}}
  if(prevFocus&&prevFocus.isConnected)try{prevFocus.focus()}catch{}
 }
 function tick(){
  if(!S.open||!host)return;
  const secs=idleSeconds();
  if(S.screen!=='start'||S.pin){
   if(K.idleExpired(S.lastActivity,Date.now(),secs)){resetOrder();render();return}
   const left=K.idleRemaining(S.lastActivity,Date.now(),secs),el=host.querySelector('.ck-idle');
   if(el)el.textContent=left<=15?'بازگشت خودکار تا '+K.faDigits(left)+' ثانیه دیگر':'';
  }
 }
 function setStatus(text,error){S.status=text||'';S.error=!!error;const el=host&&host.querySelector('.ck-status');if(el){el.textContent=S.status;el.dataset.error=S.error?'1':'0'}}

 /* ---------- اقدام‌ها ---------- */
 function chooseService(kind){S.service=kind;S.screen='menu';touch();render();host.querySelector('.ck-tile:not([aria-disabled="true"])')?.focus()}
 function add(goodsId,delta){S.cart=K.cartAdd(S.cart,goodsId,delta);setStatus('');render()}
 async function submit(){
  if(lock.isPending())return;
  const lines=K.cartLines(S.cart,catalog());
  let items;try{items=K.orderItems(lines)}catch(e){setStatus(e.message,true);return}
  const btn=host.querySelector('#cafeKioskSubmit');
  const row=await lock.run([btn],async()=>{
   // داده تب/پنجره دیگر (منو، ۸۶ شدن قلم، شماره صف) پیش از ثبت خوانده می‌شود تا نوشتن روی پایه کهنه رد نشود.
   try{if(typeof api.refreshFromVault==='function')await api.refreshFromVault()}catch(e){setStatus('تازه‌خوانی داده‌ها انجام نشد؛ دوباره «ثبت سفارش» را بزن. '+(e&&e.message||''),true);return null}
   const run=ctx.run||(async fn=>{const r=fn();await root.HesabyarVault?.flush?.();return r});
   return run(()=>api.submitRestaurantKioskOrder({serviceType:S.service,items,note:S.note,requestId:S.requestId}));
  });
  if(!row){if(S.open&&!S.status)setStatus('سفارش ثبت نشد؛ دوباره تلاش کن.',true);return}
  S.done={queueNumber:row.queueNumber,service:row.serviceType,total:row.total};S.screen='done';S.cart={};S.note='';S.requestId=K.requestId();touch();render();
  host.querySelector('#cafeKioskNew')?.focus();
 }
 function askExit(){
  if(!K.exitNeedsPin(permission())){close();return}
  S.pin=true;touch();render();host.querySelector('#cafeKioskPin')?.focus();
 }
 async function tryExit(managerId,pin){
  let ok=false;
  try{ok=await api.verifyRestaurantManagerPin(managerId,pin)}catch(e){ok=false}
  if(ok){close();return}
  const err=host&&host.querySelector('.ck-pin-error');if(err)err.textContent='PIN مدیر درست نیست.';
  const input=host&&host.querySelector('#cafeKioskPin');if(input){input.value='';input.focus()}
 }

 /* ---------- نمایش ---------- */
 function header(){
  const count=K.cartCount(S.cart);
  return make('div',{class:'ck-head'},[
   make('h2',{id:'cafeKioskTitle',text:'سفارش از کیوسک'}),
   make('div',{class:'ck-head-tools'},[
    make('span',{class:'ck-idle',role:'status','aria-live':'polite'}),
    count?make('span',{class:'ck-idle',text:'سبد: '+K.faDigits(count)+' قلم'}):null,
    (()=>{const b=make('button',{type:'button',class:'ck-exit',id:'cafeKioskExit',text:'خروج از کیوسک'});b.addEventListener('click',askExit);return b})()
   ])
  ]);
 }
 function startView(){
  const wrap=make('div',{class:'ck-start'},[make('h3',{text:'سفارش‌تان را اینجا ثبت کنید'}),make('p',{text:'برای شروع یکی را انتخاب کنید.'})]);
  const grid=make('div',{class:'ck-services',role:'group',aria:'نوع سفارش'});
  for(const kind of ['counter','takeaway']){const b=make('button',{type:'button',class:'ck-service','data-kiosk-service':kind,text:K.SERVICE[kind]});b.addEventListener('click',()=>chooseService(kind));grid.append(b)}
  wrap.append(grid);return wrap;
 }
 function menuView(){
  const cat=catalog(),groups=K.groupCatalog(cat);
  if(S.category&&!groups.some(g=>g.category===S.category))S.category='';
  const left=make('div',{});
  const cats=make('div',{class:'ck-cats',role:'group',aria:'دسته‌های منو'});
  const chip=(label,value)=>{const b=make('button',{type:'button',class:'ck-cat','aria-pressed':String(S.category===value),text:label});b.addEventListener('click',()=>{S.category=value;render()});return b};
  cats.append(chip('همه',''));for(const g of groups)cats.append(chip(g.category,g.category));
  left.append(cats);
  const grid=make('div',{class:'ck-grid',id:'cafeKioskGrid'});
  for(const g of groups){
   if(S.category&&g.category!==S.category)continue;
   for(const it of g.items){
    const inCart=Number(S.cart[it.goodsId])||0;
    const t=make('button',{type:'button',class:'ck-tile','data-goods':it.goodsId,'aria-disabled':it.available?null:'true',aria:it.name+'، '+money(it.price)+(it.available?'':'، ناموجود')+(inCart?'، '+K.faDigits(inCart)+' در سبد':'')},[
     make('b',{text:it.name}),make('span',{text:money(it.price)}),
     it.available?(inCart?make('small',{class:'ck-in',text:K.faDigits(inCart)+' در سبد'}):null):make('small',{text:'ناموجود'})
    ]);
    if(it.available)t.addEventListener('click',()=>add(it.goodsId,1));
    grid.append(t);
   }
  }
  if(!grid.children.length)grid.append(make('p',{class:'ck-empty',text:'منوی کیوسک خالی است؛ از صندوق کمک بگیرید.'}));
  left.append(grid);
  return make('div',{class:'ck-menu'},[left,cartView(cat)]);
 }
 function cartView(cat){
  const lines=K.cartLines(S.cart,cat),total=K.cartTotal(lines);
  const box=make('section',{class:'ck-cart',aria:'سبد سفارش'},[make('h3',{text:'سبد شما · '+K.SERVICE[S.service]})]);
  if(!lines.length)box.append(make('p',{class:'ck-empty',text:'سبد خالی است؛ روی اقلام منو بزنید.'}));
  else{
   const ul=make('ul',{class:'ck-lines'});
   for(const l of lines){
    const minus=make('button',{type:'button',aria:'یکی کمتر '+l.name,text:'−'});minus.addEventListener('click',()=>add(l.goodsId,-1));
    const plus=make('button',{type:'button',aria:'یکی بیشتر '+l.name,text:'+'});plus.addEventListener('click',()=>add(l.goodsId,1));
    ul.append(make('li',{class:'ck-line','data-goods':l.goodsId},[make('div',{},[make('b',{text:l.name}),make('small',{text:K.faDigits(l.quantity)+' × '+money(l.price)})]),make('div',{class:'ck-step'},[minus,make('output',{text:K.faDigits(l.quantity)}),plus])]));
   }
   box.append(ul);
  }
  const note=make('input',{id:'cafeKioskNote',type:'text',maxlength:'80',autocomplete:'off',placeholder:'مثلاً بدون شکر'});note.value=S.note;note.addEventListener('input',()=>{S.note=note.value});
  box.append(make('div',{class:'ck-note'},[make('label',{for:'cafeKioskNote',text:'یادداشت برای آشپزخانه (اختیاری)'}),note]));
  box.append(make('div',{class:'ck-total'},[make('span',{text:'جمع'}),make('b',{id:'cafeKioskTotal',text:money(total)})]));
  const submitBtn=make('button',{type:'button',class:'ck-primary',id:'cafeKioskSubmit',text:'ثبت سفارش',disabled:lines.length?null:true});submitBtn.addEventListener('click',submit);
  const back=make('button',{type:'button',class:'ck-secondary',text:'تغییر نوع سفارش'});back.addEventListener('click',()=>{S.screen='start';render()});
  const clear=make('button',{type:'button',class:'ck-secondary',text:'شروع دوباره'});clear.addEventListener('click',()=>{resetOrder();render()});
  box.append(make('div',{class:'ck-actions'},[submitBtn,back,clear]),make('div',{class:'ck-status',role:'status','aria-live':'polite','data-error':S.error?'1':'0',text:S.status}));
  return box;
 }
 function doneView(){
  const d=S.done||{};
  const again=make('button',{type:'button',class:'ck-primary',id:'cafeKioskNew',text:'سفارش جدید'});again.addEventListener('click',()=>{resetOrder();render();host.querySelector('.ck-service')?.focus()});
  return make('div',{class:'ck-done',role:'status','aria-live':'assertive'},[
   make('h3',{text:'سفارش شما ثبت شد · '+(K.SERVICE[d.service]||'')}),
   make('span',{text:'شماره سفارش شما'}),
   make('div',{class:'ck-number',id:'cafeKioskNumber',text:K.faDigits(d.queueNumber)}),
   make('p',{text:'مبلغ '+money(d.total||0)+' را در صندوق پرداخت کنید. وقتی این شماره روی تابلوی تحویل آمد، سفارش را تحویل بگیرید.'}),
   again
  ]);
 }
 function pinView(){
  const list=managers();
  const sel=make('select',{id:'cafeKioskManager',aria:'مدیر'});for(const m of list)sel.append(make('option',{value:m.id,text:m.name}));
  const pin=make('input',{id:'cafeKioskPin',type:'password',inputmode:'numeric',autocomplete:'off',maxlength:'12',aria:'PIN مدیر'});
  const form=make('form',{},[make('h3',{text:'خروج از کیوسک با PIN مدیر'}),make('label',{for:'cafeKioskManager',text:'مدیر'}),sel,make('label',{for:'cafeKioskPin',text:'PIN مدیر'}),pin,make('div',{class:'ck-pin-error ck-status','data-error':'1',role:'alert'}),
   make('div',{class:'ck-pin-actions'},[make('button',{type:'submit',class:'ck-primary',text:'خروج'}),(()=>{const b=make('button',{type:'button',class:'ck-secondary',text:'ادامه سفارش‌گیری'});b.addEventListener('click',()=>{S.pin=false;render()});return b})()])]);
  form.addEventListener('submit',e=>{e.preventDefault();tryExit(sel.value,pin.value)});
  return make('div',{class:'ck-pin'},[form]);
 }
 function render(){
  if(!S.open||!host)return;
  const body=make('div',{class:'ck-body'},[S.screen==='done'?doneView():S.screen==='menu'?menuView():startView()]);
  const nodes=[header(),body];
  if(S.pin)nodes.push(pinView());
  const active=doc.activeElement,activeId=active&&host.contains(active)?(active.id||active.dataset.goods||''):'';
  host.replaceChildren(...nodes);
  if(activeId){const again=host.querySelector('#'+CSS_escape(activeId))||host.querySelector('.ck-tile[data-goods="'+activeId+'"]');if(again)try{again.focus({preventScroll:true})}catch{}}
  tick();
 }
 const CSS_escape=v=>root.CSS&&root.CSS.escape?root.CSS.escape(v):String(v).replace(/[^A-Za-z0-9_-]/g,'\\$&');

 // Esc کیوسک را نمی‌بندد؛ فقط پنجره PIN را می‌بندد.
 doc.addEventListener('keydown',e=>{if(!S.open)return;if(e.key==='Escape'){e.preventDefault();e.stopPropagation();if(S.pin){S.pin=false;render()}}},true);
 // همگام‌سازی بین تب‌ها: پس از تازه‌خوانی داده رستوران (تب/پنجره دیگر)، منوی کیوسک دوباره خوانده می‌شود.
 if(ctx.section)ctx.section.addEventListener('hesabyar:restaurant-render',()=>{if(S.open&&S.screen==='menu'&&!lock.isPending())render()});
 root.addEventListener('hashchange',()=>{if(K.isKioskHash(root.location.hash))open()});

 instance=Object.freeze({open,close,isOpen:()=>S.open,state:()=>JSON.parse(JSON.stringify({screen:S.screen,service:S.service,cart:S.cart,note:S.note,done:S.done}))});
 if(K.isKioskHash(root.location&&root.location.hash))setTimeout(open,0);
 return instance;
}

/** پنجره دوم کیوسک (همان برنامه با #kiosk). */
function openWindow(){const base=String(root.location.href).split('#')[0];return root.open(base+K.HASH,'hesabyar-kiosk')}

root.HesabyarCafeKiosk=Object.freeze({mount,open:()=>instance&&instance.open(),close:()=>instance&&instance.close(),isOpen:()=>!!(instance&&instance.isOpen()),openWindow,CSS});
})(typeof window!=='undefined'?window:globalThis);
