/* حساب‌یار کافه — صندوق سریع (بازطراحی فاز ۲): کاشی‌های بزرگ اقلام با قیمت، دسته‌ها، جستجو، سبد با +/−،
 * سالن/بیرون‌بر/پیک، افزودنی و یادداشت، کلیدهای میان‌بر با راهنما، نگه‌داشتن و ازسرگیری سفارش و چاپ خودکار KOT (پیش‌فرض خاموش).
 * فقط رابط کاربری است: ثبت سفارش با openRestaurantOrder / addRestaurantOrderItems و ارسال با sendRestaurantOrderToKitchen
 * و چاپ با printDoc موجود انجام می‌شود. ظاهر فقط از متغیرهای تم اصلی برنامه (--panel، --line، --gold، …) و کلاس‌های primary/secondary
 * خود برنامه استفاده می‌کند. فرم قدیم «ثبت سفارش جدید» دست‌نخورده زیر همین پنل می‌ماند. */
(function(root){
'use strict';
const doc=root.document;if(!doc)return;
const K=root.HesabyarCafePosCore;if(!K)return;
const CC=root.HesabyarCafeCore;
const ICONS=root.HesabyarCafeIcons||null;

const CSS=`
#cafePos{--pos-gap:12px}
#cafePos .cafe-pos-head{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;margin-bottom:10px}
#cafePos .cafe-pos-head h3{margin:0}
#cafePos .cafe-pos-tools{display:flex;gap:8px;flex-wrap:wrap;position:relative}
#cafePos button{font:inherit}
#cafePos .cafe-pos-tools button,#cafePos .cafe-pos-ghost{display:inline-flex;align-items:center;gap:6px;min-height:44px;min-width:44px;padding:0 14px;border-radius:12px;border:1px solid var(--line);background:var(--panel2);color:var(--text);font-weight:700;font-size:13px;cursor:pointer}
#cafePos kbd{font:inherit;font-size:12px;font-weight:700;unicode-bidi:isolate;white-space:nowrap;padding:1px 6px;border-radius:6px;border:1px solid var(--line);background:var(--panel);color:var(--muted)}
#cafePos .cafe-pos-layout{display:grid;grid-template-columns:minmax(0,1fr) minmax(300px,380px);gap:var(--pos-gap);align-items:start}
#cafePos .cafe-pos-search{display:flex;align-items:center;gap:8px;min-height:48px;padding:0 12px;border:1px solid var(--line);border-radius:14px;background:var(--panel2)}
#cafePos .cafe-pos-search input{flex:1;min-width:0;min-height:44px;border:0!important;background:transparent!important;color:var(--text);font:inherit;font-size:15px;outline:none;box-shadow:none!important;padding:0!important;width:auto!important}
#cafePos .cafe-pos-search:focus-within{border-color:var(--gold)}
#cafePos .cafe-pos-cats{display:flex;gap:8px;overflow-x:auto;padding:10px 0;scrollbar-width:thin}
#cafePos .cafe-pos-cats button{flex:none;display:inline-flex;align-items:center;gap:6px;min-height:44px;padding:0 14px;border-radius:999px;border:1px solid var(--line);background:var(--panel2);color:var(--text);font-size:14px;font-weight:700;cursor:pointer;white-space:nowrap}
#cafePos .cafe-pos-cats button[aria-pressed="true"]{border-color:var(--gold);color:var(--gold-bright,var(--gold));background:var(--panel)}
#cafePos .cafe-pos-cats .cafe-pos-count{font-size:12px;color:var(--muted)}
#cafePos .cafe-pos-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:10px}
#cafePos .cafe-pos-tile{position:relative;display:flex;flex-direction:column;align-items:flex-start;justify-content:space-between;gap:10px;min-height:104px;padding:12px;border-radius:16px;border:1px solid var(--line);background:var(--panel2);color:var(--text);text-align:start;cursor:pointer}
#cafePos .cafe-pos-tile:hover{border-color:var(--gold)}
#cafePos .cafe-pos-tile[data-in-cart="true"]{border-color:var(--gold);box-shadow:inset 0 0 0 1px var(--gold)}
#cafePos .cafe-pos-tile[aria-disabled="true"]{opacity:.55;cursor:not-allowed}
#cafePos .cafe-pos-tile b{font-size:15px;line-height:1.5}
#cafePos .cafe-pos-tile .cafe-pos-price{font-size:14px;font-weight:700;color:var(--muted);font-variant-numeric:tabular-nums}
#cafePos .cafe-pos-tile .cafe-pos-badge{position:absolute;inset-inline-end:10px;top:10px;min-width:28px;height:28px;padding:0 6px;display:grid;place-items:center;border-radius:9px;background:var(--gold);color:var(--bg);font-size:13px;font-weight:800}
#cafePos .cafe-pos-tile .cafe-pos-flag{font-size:12px;color:var(--muted)}
#cafePos .cafe-pos-tile .cafe-pos-modmark{font-size:12px;color:var(--muted)}
#cafePos .cafe-pos-empty{padding:18px;border:1px dashed var(--line);border-radius:14px;color:var(--muted);font-size:14px;text-align:center}
#cafePos .cafe-pos-cart{position:sticky;top:12px;display:flex;flex-direction:column;gap:10px;max-height:calc(100vh - 24px);overflow:auto;padding:14px;border:1px solid var(--line);border-radius:18px;background:var(--panel)}
#cafePos .cafe-pos-carthead{display:flex;align-items:center;justify-content:space-between;gap:8px}
#cafePos .cafe-pos-carthead h4{margin:0;font-size:17px}
#cafePos .cafe-pos-sheetclose{display:none}
#cafePos .cafe-pos-service{display:grid;grid-template-columns:repeat(3,1fr);gap:4px;padding:4px;border-radius:14px;background:var(--panel2);border:1px solid var(--line)}
#cafePos .cafe-pos-service button{min-height:44px;border-radius:10px;border:1px solid transparent;background:transparent;color:var(--muted);font-size:14px;font-weight:700;cursor:pointer}
#cafePos .cafe-pos-service button[aria-checked="true"]{background:var(--panel);color:var(--text);border-color:var(--gold)}
#cafePos .cafe-pos-field{display:flex;flex-direction:column;gap:4px;font-size:13px;color:var(--muted)}
#cafePos .cafe-pos-field input,#cafePos .cafe-pos-field select{min-height:44px;font-size:15px}
#cafePos .cafe-pos-lines{display:flex;flex-direction:column;gap:0;margin:0;padding:0;list-style:none}
#cafePos .cafe-pos-line{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:6px 10px;padding:10px 0;border-bottom:1px solid var(--line)}
#cafePos .cafe-pos-line b{font-size:15px}
#cafePos .cafe-pos-line .cafe-pos-linetotal{font-weight:800;font-variant-numeric:tabular-nums;font-size:15px;text-align:end}
#cafePos .cafe-pos-line small{display:block;color:var(--muted);font-size:12px;margin-top:2px}
#cafePos .cafe-pos-stepper{display:inline-flex;align-items:center;border:1px solid var(--line);border-radius:12px;overflow:hidden;background:var(--panel2)}
#cafePos .cafe-pos-stepper button{width:44px;height:44px;border:0;background:transparent;color:var(--text);font-size:20px;font-weight:700;cursor:pointer}
#cafePos .cafe-pos-stepper output{min-width:34px;text-align:center;font-weight:800;font-size:15px}
#cafePos .cafe-pos-lineactions{display:flex;align-items:center;gap:6px;justify-content:flex-end}
#cafePos .cafe-pos-linkbtn{min-height:44px;padding:0 10px;border:0;background:transparent;color:var(--gold);font-size:13px;font-weight:700;cursor:pointer}
#cafePos .cafe-pos-sum{display:flex;flex-direction:column;gap:6px;padding-top:6px;border-top:1px dashed var(--line);font-size:14px;color:var(--muted)}
#cafePos .cafe-pos-sum div{display:flex;justify-content:space-between;gap:8px}
#cafePos .cafe-pos-sum .cafe-pos-total{color:var(--text);font-size:17px;font-weight:800}
#cafePos .cafe-pos-sum .cafe-pos-total span:last-child{font-size:22px;font-variant-numeric:tabular-nums}
#cafePos .cafe-pos-actions{display:grid;grid-template-columns:1fr 1fr;gap:8px}
#cafePos .cafe-pos-actions .primary{grid-column:1/-1;min-height:52px;font-size:16px;display:flex;align-items:center;justify-content:center;gap:8px}
#cafePos .cafe-pos-actions .secondary{min-height:44px;display:flex;align-items:center;justify-content:center;gap:6px}
#cafePos .cafe-pos-setting{display:flex;align-items:center;gap:10px;min-height:44px;font-size:13px;color:var(--text);cursor:pointer}
#cafePos .cafe-pos-setting input{width:22px;height:22px;min-height:0}
#cafePos .cafe-pos-status{font-size:13px;color:var(--muted);min-height:1.6em;display:flex;align-items:center;gap:8px;flex-wrap:wrap}
#cafePos .cafe-pos-pop{position:absolute;inset-inline-end:0;top:calc(100% + 6px);z-index:30;width:min(360px,calc(100vw - 32px));max-height:70vh;overflow:auto;padding:14px;border-radius:16px;border:1px solid var(--line);background:var(--panel);box-shadow:0 18px 40px rgba(0,0,0,.35)}
#cafePos .cafe-pos-pop h4{margin:0 0 8px;font-size:15px}
#cafePos .cafe-pos-pop table{width:100%;border-collapse:collapse;font-size:13px}
#cafePos .cafe-pos-pop td{padding:6px 4px;border-bottom:1px solid var(--line);vertical-align:top}
#cafePos .cafe-pos-pop td:first-child{white-space:nowrap}
#cafePos .cafe-pos-pop td:last-child{white-space:normal!important;overflow-wrap:anywhere}
#cafePos .cafe-pos-pop table{table-layout:auto;max-width:100%}
#cafePos .cafe-pos-held{display:flex;flex-direction:column;gap:8px;margin:0;padding:0;list-style:none}
#cafePos .cafe-pos-held li{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:8px 0;border-bottom:1px solid var(--line);font-size:13px}
#cafePos .cafe-pos-held li div{display:flex;gap:6px}
#cafePos .cafe-pos-held small{display:block;color:var(--muted);font-size:12px}
#cafePos .cafe-pos-modal{position:fixed;inset:0;z-index:70;display:grid;place-items:center;padding:16px;background:rgba(0,0,0,.55)}
#cafePos .cafe-pos-modal[hidden]{display:none}
#cafePos .cafe-pos-modal form{width:min(440px,100%);max-height:90vh;overflow:auto;display:flex;flex-direction:column;gap:12px;padding:18px;border-radius:18px;border:1px solid var(--line);background:var(--panel)}
#cafePos .cafe-pos-modal h4{margin:0;font-size:17px}
#cafePos .cafe-pos-mods{display:flex;flex-wrap:wrap;gap:8px}
#cafePos .cafe-pos-mods label{display:inline-flex;align-items:center;gap:8px;min-height:44px;padding:0 12px;border-radius:12px;border:1px solid var(--line);background:var(--panel2);font-size:14px;cursor:pointer}
#cafePos .cafe-pos-mods input{width:20px;height:20px;min-height:0}
#cafePos .cafe-pos-modactions{display:flex;gap:8px;justify-content:flex-end}
#cafePos .cafe-pos-modactions button{min-height:44px;padding:0 18px}
#cafePos .cafe-pos-bar,#cafePos .cafe-pos-backdrop{display:none}
#cafePos .hy-ico{width:20px;height:20px}
@media(max-width:899px){
 #cafePos .cafe-pos-layout{grid-template-columns:minmax(0,1fr)}
 #cafePos .cafe-pos-grid{grid-template-columns:repeat(2,minmax(0,1fr))}
 #cafePos .cafe-pos-cart{position:fixed;inset-inline:0;bottom:0;top:auto;z-index:62;max-height:86vh;border-radius:20px 20px 0 0;padding-bottom:calc(16px + env(safe-area-inset-bottom));transform:translateY(105%);visibility:hidden;transition:transform .2s ease,visibility .2s}
 #cafePos.cafe-pos--sheet .cafe-pos-cart{transform:none;visibility:visible}
 #cafePos .cafe-pos-sheetclose{display:inline-flex;align-items:center;justify-content:center}
 #cafePos.cafe-pos--sheet .cafe-pos-backdrop{display:block;position:fixed;inset:0;z-index:61;background:rgba(0,0,0,.5)}
 #cafePos .cafe-pos-bar:not([hidden]){display:flex;position:fixed;inset-inline:12px;bottom:calc(12px + env(safe-area-inset-bottom));z-index:46;align-items:center;justify-content:space-between;gap:10px;padding:10px 12px;border-radius:18px;border:1px solid var(--line);background:var(--panel);box-shadow:0 12px 30px rgba(0,0,0,.35)}
 html[data-hesabyar-industry="restaurant"] #cafePos .cafe-pos-bar:not([hidden]){bottom:calc(80px + env(safe-area-inset-bottom))}
 #cafePos .cafe-pos-bar .cafe-pos-barinfo{display:flex;flex-direction:column;gap:2px;min-width:0;font-size:13px;color:var(--muted);background:transparent;border:0;text-align:start;min-height:44px;justify-content:center;cursor:pointer;color:inherit}
 #cafePos .cafe-pos-bar .cafe-pos-barinfo b{font-size:18px;color:var(--text);font-variant-numeric:tabular-nums}
 #cafePos .cafe-pos-bar .primary{min-height:48px;padding:0 20px}
 #cafePos .cafe-pos-kbdhint{display:none}
}
`;

function ico(name,size){if(ICONS&&ICONS.has&&ICONS.has(name)){const s=ICONS.element(name,size||20);s.setAttribute('aria-hidden','true');return s}return null}
function make(tag,props={},children=[]){const n=doc.createElement(tag);for(const [k,v] of Object.entries(props)){if(v===undefined||v===null||v===false)continue;if(k==='text')n.textContent=v;else if(k==='class')n.className=v;else if(k==='aria')n.setAttribute('aria-label',v);else if(k in n&&!k.startsWith('data-')&&!k.startsWith('aria-')&&k!=='role'&&k!=='for')n[k]=v;else n.setAttribute(k,v===true?'':v)}for(const c of children)if(c!==null&&c!==undefined&&c!==false)n.append(c);return n}
const amount=n=>K.formatNumber(n)+' تومان';
const qtyText=n=>K.formatNumber(n);

function mount(ctx){
 const {api,section}=ctx;if(!api||!section)return null;
 const storage=root.localStorage;
 const notify=(m,err)=>{try{ctx.notify(m,err)}catch{}};
 if(!doc.getElementById('cafePosStyle')){const st=make('style',{id:'cafePosStyle'});st.textContent=CSS;doc.head.append(st)}
 const page=section.querySelector('[data-workspace-page="orders"]');
 const legacy=doc.getElementById('restOrderForm')?.closest('.panel');
 const panel=make('div',{class:'panel cafe-pos',id:'cafePos','data-restaurant-page':'cafe-pos','data-restaurant-group':'orders'});
 panel.tabIndex=-1;
 if(page){const title=page.querySelector('.rest-workspace-title');if(title)title.after(panel);else page.prepend(panel)}
 else if(legacy)legacy.before(panel);else section.append(panel);

 const sendLock=CC.createSubmitLock();
 let cart=K.emptyCart('dine_in'),category='',query='',lastKey='',lastCleared=null,busy=false,modState=null;

 /* ---------- ساختار ---------- */
 const helpBtn=make('button',{type:'button',id:'cafePosHelpBtn','aria-expanded':'false','aria-controls':'cafePosHelp',aria:'راهنمای کلیدهای میان‌بر',title:'کلیدهای میان‌بر (F1)'},[ico('keyboard')||'',make('span',{text:'کلیدها'})]);
 const heldBtn=make('button',{type:'button',id:'cafePosHeldBtn','aria-expanded':'false','aria-controls':'cafePosHeld',title:'سفارش‌های نگه‌داشته (F8)'});
 const help=make('div',{class:'cafe-pos-pop',id:'cafePosHelp',role:'dialog',aria:'کلیدهای میان‌بر صندوق',hidden:true});
 help.append(make('h4',{text:'کلیدهای میان‌بر صندوق'}),make('table',{},[make('tbody',{},K.SHORTCUTS.map(s=>make('tr',{'data-action':s.action},[make('td',{},[make('kbd',{text:s.keys})]),make('td',{text:s.label})])))]),make('p',{class:'cafe-pos-status',text:'کلیدها وقتی صفحه «سفارش» باز است و تمرکز داخل فرم دیگری نیست کار می‌کنند.'}));
 const held=make('div',{class:'cafe-pos-pop',id:'cafePosHeld',role:'dialog',aria:'سفارش‌های نگه‌داشته',hidden:true});
 const tools=make('div',{class:'cafe-pos-tools'},[heldBtn,helpBtn,help,held]);
 panel.append(make('div',{class:'cafe-pos-head'},[make('h3',{text:'صندوق سریع'}),tools]));

 const search=make('input',{type:'search',id:'cafePosSearch',placeholder:'جستجوی قلم منو…',autocomplete:'off',aria:'جستجوی قلم منو',enterKeyHint:'search'});
 const searchBox=make('label',{class:'cafe-pos-search'},[ico('search')||'',search,make('kbd',{class:'cafe-pos-kbdhint',text:'F3'})]);
 const cats=make('div',{class:'cafe-pos-cats',id:'cafePosCats',role:'toolbar',aria:'دسته‌های منو'});
 const grid=make('div',{class:'cafe-pos-grid',id:'cafePosGrid',role:'group',aria:'اقلام منو'});
 const menuCol=make('section',{class:'cafe-pos-menu',aria:'منو'},[searchBox,cats,grid]);

 const service=make('div',{class:'cafe-pos-service',id:'cafePosService',role:'radiogroup',aria:'نوع سرویس'});
 for(const s of K.SERVICE_TYPES)service.append(make('button',{type:'button',role:'radio','data-service':s,'aria-checked':'false',text:K.SERVICE_LABELS[s]}));
 const tableSel=make('select',{id:'cafePosTable',aria:'میز'});
 const tableField=make('label',{class:'cafe-pos-field',id:'cafePosTableField'},[make('span',{text:'میز'}),tableSel]);
 const custName=make('input',{id:'cafePosCustomer',maxLength:120,autocomplete:'off'});
 const custField=make('label',{class:'cafe-pos-field'},[make('span',{id:'cafePosCustomerLabel',text:'نام مشتری (اختیاری)'}),custName]);
 const phone=make('input',{id:'cafePosPhone',maxLength:20,inputMode:'tel',autocomplete:'off'});
 const address=make('input',{id:'cafePosAddress',maxLength:300,autocomplete:'off'});
 const fee=make('input',{id:'cafePosFee',type:'number',min:'0',step:'1',inputMode:'numeric',value:'0'});
 const delivery=make('div',{id:'cafePosDelivery',class:'cafe-pos-field',hidden:true},[make('label',{class:'cafe-pos-field'},[make('span',{text:'تلفن گیرنده'}),phone]),make('label',{class:'cafe-pos-field'},[make('span',{text:'نشانی'}),address]),make('label',{class:'cafe-pos-field'},[make('span',{text:'هزینه ارسال (تومان)'}),fee])]);
 const lines=make('ul',{class:'cafe-pos-lines',id:'cafePosLines',aria:'اقلام سبد'});
 const note=make('input',{id:'cafePosNote',maxLength:240,placeholder:'مثلاً حساسیت غذایی',autocomplete:'off'});
 const noteField=make('label',{class:'cafe-pos-field'},[make('span',{text:'یادداشت برای آشپزخانه'}),note]);
 const sum=make('div',{class:'cafe-pos-sum',id:'cafePosSum',role:'status','aria-live':'polite'});
 const sendBtn=make('button',{type:'button',class:'primary',id:'cafePosSend'},[ico('kitchen')||'',make('span',{text:'ارسال سفارش به آشپزخانه'}),make('kbd',{class:'cafe-pos-kbdhint',text:'F10'})]);
 const holdBtn=make('button',{type:'button',class:'secondary',id:'cafePosHold'},[make('span',{text:'نگه‌داشتن'}),make('kbd',{class:'cafe-pos-kbdhint',text:'F9'})]);
 const clearBtn=make('button',{type:'button',class:'secondary',id:'cafePosClear'},[make('span',{text:'خالی کردن'}),make('kbd',{class:'cafe-pos-kbdhint',text:'Esc'})]);
 const autoPrint=make('input',{type:'checkbox',id:'cafePosAutoPrint'});
 const autoPrintLabel=make('label',{class:'cafe-pos-setting',for:'cafePosAutoPrint'},[autoPrint,make('span',{text:'چاپ خودکار KOT پس از ارسال'})]);
 const status=make('div',{class:'cafe-pos-status',id:'cafePosStatus',role:'status','aria-live':'polite'});
 const sheetClose=make('button',{type:'button',class:'cafe-pos-ghost cafe-pos-sheetclose',id:'cafePosSheetClose',aria:'بستن سبد',text:'بستن'});
 const cartTitle=make('h4',{id:'cafePosCartTitle',text:'سبد سفارش'});
 const cartEl=make('aside',{class:'cafe-pos-cart',id:'cafePosCart','aria-labelledby':'cafePosCartTitle'},[make('div',{class:'cafe-pos-carthead'},[cartTitle,sheetClose]),service,tableField,custField,delivery,lines,noteField,sum,make('div',{class:'cafe-pos-actions'},[sendBtn,holdBtn,clearBtn]),autoPrintLabel,status]);
 const backdrop=make('div',{class:'cafe-pos-backdrop',id:'cafePosBackdrop'});
 const barInfo=make('button',{type:'button',class:'cafe-pos-barinfo',id:'cafePosBarOpen',aria:'نمایش سبد سفارش'});
 const barSend=make('button',{type:'button',class:'primary',id:'cafePosBarSend',text:'ارسال',aria:'ارسال سفارش به آشپزخانه'});
 const bar=make('div',{class:'cafe-pos-bar',id:'cafePosBar',hidden:true},[barInfo,barSend]);
 const modal=make('div',{class:'cafe-pos-modal',id:'cafePosMod',hidden:true});
 panel.append(make('div',{class:'cafe-pos-layout'},[menuCol,cartEl]),backdrop,bar,modal);

 /* ---------- داده ---------- */
 const items=()=>{try{return K.posItems(api.restaurantMenu())}catch{return []}};
 const snap=()=>{try{return api.restaurantSnapshot()}catch{return {tables:[],orders:[]}}};
 const activeTables=()=>(snap().tables||[]).filter(t=>t.active!==false);
 const warehouseId=()=>{try{return ctx.warehouseId?ctx.warehouseId():''}catch{return ''}};
 const settings=()=>K.readSettings(storage);

 /* ---------- نمایش ---------- */
 function renderCats(list){
  const all=K.categoriesOf(list);if(category&&!all.includes(category))category='';
  const btn=(label,value,index,count)=>{const b=make('button',{type:'button','data-cat':value,'aria-pressed':String(category===value),title:index<=9?'کلید '+K.faDigits(index):undefined},[make('span',{text:label}),value===''?make('span',{class:'cafe-pos-count',text:qtyText(count)}):null,index<=9?make('kbd',{class:'cafe-pos-kbdhint',text:K.faDigits(index)}):null]);b.addEventListener('mousedown',e=>e.preventDefault());b.addEventListener('click',()=>{setCategory(value)});return b};
  cats.replaceChildren(btn('همه','',0,list.length),...all.map((c,i)=>btn(c,c,i+1,list.filter(x=>x.category===c).length)));
 }
 function renderGrid(){
  const list=items();renderCats(list);
  const shown=K.filterItems(list,{category,query});
  const inCart=new Map();for(const l of cart.lines)inCart.set(l.goodsId,(inCart.get(l.goodsId)||0)+l.quantity);
  if(!list.length){grid.replaceChildren(make('div',{class:'cafe-pos-empty',text:'هنوز قلمی در منو نیست. از «مدیریت ← منو و رسپی» قلم منو اضافه کن.'}));return}
  if(!shown.length){grid.replaceChildren(make('div',{class:'cafe-pos-empty',text:'قلمی با این جستجو پیدا نشد.'}));return}
  grid.replaceChildren(...shown.map(it=>{
   const n=inCart.get(it.goodsId)||0;
   const t=make('button',{type:'button',class:'cafe-pos-tile','data-goods':it.goodsId,'data-in-cart':n?'true':'false','aria-disabled':it.available?undefined:'true',aria:it.name+'، '+amount(it.price)+(n?'، '+qtyText(n)+' در سبد':'')+(it.available?'':'، ناموجود')},[
    make('b',{text:it.name}),
    it.modifiers.length?make('span',{class:'cafe-pos-modmark',text:'افزودنی دارد'}):null,
    make('span',{class:'cafe-pos-price',text:amount(it.price)}),
    n?make('span',{class:'cafe-pos-badge',text:qtyText(n),'aria-hidden':'true'}):null,
    it.available?null:make('span',{class:'cafe-pos-flag',text:'ناموجود'})]);
   t.addEventListener('mousedown',e=>e.preventDefault());
   t.addEventListener('click',()=>pick(it));
   return t;
  }));
 }
 function renderTables(){
  const prev=cart.tableId;const rows=activeTables();
  tableSel.replaceChildren(make('option',{value:'',text:'انتخاب میز'}),...rows.map(t=>make('option',{value:t.id,text:t.name+(t.status==='available'?'':' (سفارش باز؛ افزودن دور جدید)')})));
  if(rows.some(t=>t.id===prev))tableSel.value=prev;else{tableSel.value='';cart={...cart,tableId:''}}
 }
 function renderCart(){
  service.querySelectorAll('button').forEach(b=>b.setAttribute('aria-checked',String(b.dataset.service===cart.serviceType)));
  tableField.hidden=cart.serviceType!=='dine_in';delivery.hidden=cart.serviceType!=='delivery';
  doc.getElementById('cafePosCustomerLabel').textContent=cart.serviceType==='delivery'?'نام گیرنده':'نام مشتری (اختیاری)';
  if(custName.value!==cart.customerName)custName.value=cart.customerName;if(note.value!==cart.note)note.value=cart.note;
  if(phone.value!==cart.phone)phone.value=cart.phone;if(address.value!==cart.address)address.value=cart.address;if(Number(fee.value||0)!==cart.deliveryFee)fee.value=String(cart.deliveryFee||0);
  if(cart.serviceType==='dine_in')tableSel.value=cart.tableId||'';
  const tot=K.totals(cart);
  if(!cart.lines.length)lines.replaceChildren(make('li',{class:'cafe-pos-empty',text:'سبد خالی است؛ روی قلم‌های منو بزن.'}));
  else lines.replaceChildren(...cart.lines.map(l=>{
   const minus=make('button',{type:'button',class:'cafe-pos-dec',aria:'یکی کمتر در سبد: '+l.name,text:'−'}),plus=make('button',{type:'button',class:'cafe-pos-inc',aria:'یکی بیشتر در سبد: '+l.name,text:'+'});
   for(const b of [minus,plus])b.addEventListener('mousedown',e=>e.preventDefault());
   minus.addEventListener('click',()=>{lastKey=l.key;update(K.step(cart,l.key,-1))});plus.addEventListener('click',()=>{lastKey=l.key;update(K.step(cart,l.key,1))});
   const edit=make('button',{type:'button',class:'cafe-pos-linkbtn cafe-pos-edit',text:'افزودنی و یادداشت',aria:'افزودنی و یادداشت '+l.name});edit.addEventListener('click',()=>openModifiers(itemOf(l.goodsId)||{goodsId:l.goodsId,name:l.name,price:l.unitPrice,modifiers:[],available:true},l));
   const extra=[...l.modifierNames,l.note?'یادداشت: '+l.note:''].filter(Boolean).join('، ');
   return make('li',{class:'cafe-pos-line','data-key':l.key,'data-goods':l.goodsId},[
    make('div',{},[make('b',{text:l.name}),extra?make('small',{text:extra}):null]),
    make('span',{class:'cafe-pos-linetotal',text:K.formatNumber(K.lineTotal(l))}),
    make('div',{},[edit]),
    make('div',{class:'cafe-pos-lineactions'},[make('span',{class:'cafe-pos-stepper'},[plus,make('output',{class:'cafe-pos-qty',text:qtyText(l.quantity),'aria-label':'تعداد '+l.name}),minus])])]);
  }));
  sum.replaceChildren(...[
   make('div',{},[make('span',{text:'جمع اقلام ('+qtyText(tot.count)+' قلم)'}),make('span',{text:K.formatNumber(tot.subtotal)})]),
   tot.deliveryFee?make('div',{},[make('span',{text:'هزینه ارسال'}),make('span',{text:K.formatNumber(tot.deliveryFee)})]):null,
   make('div',{class:'cafe-pos-total'},[make('span',{text:'جمع'}),make('span',{id:'cafePosTotal',text:K.formatNumber(tot.subtotal+tot.deliveryFee)})]),
   make('small',{text:'مالیات، تخفیف و حق سرویس هنگام صورت‌حساب محاسبه می‌شود.'})].filter(Boolean));
  sendBtn.disabled=busy||!cart.lines.length;holdBtn.disabled=!cart.lines.length;clearBtn.disabled=!cart.lines.length;barSend.disabled=busy||!cart.lines.length;
  bar.hidden=!cart.lines.length;
  barInfo.replaceChildren(make('span',{text:qtyText(tot.count)+' قلم'+(cart.serviceType==='dine_in'&&cart.tableId?'، '+(activeTables().find(t=>t.id===cart.tableId)?.name||''):'، '+K.SERVICE_LABELS[cart.serviceType])}),make('b',{id:'cafePosBarTotal',text:amount(tot.subtotal+tot.deliveryFee)}));
  if(!cart.lines.length)closeSheet();
  renderHeldBtn();
 }
 function renderHeldBtn(){const n=K.listHeld(storage).length;heldBtn.replaceChildren(make('span',{text:'نگه‌داشته‌ها'}),make('span',{class:'cafe-pos-count',id:'cafePosHeldCount',text:qtyText(n)}));heldBtn.setAttribute('aria-label','سفارش‌های نگه‌داشته: '+qtyText(n))}
 function renderHeld(){
  const rows=K.listHeld(storage);held.replaceChildren(make('h4',{text:'سفارش‌های نگه‌داشته'}));
  if(!rows.length){held.append(make('p',{class:'cafe-pos-status',text:'سفارش نگه‌داشته‌ای نیست. با «نگه‌داشتن» (F9) سبد فعلی کنار گذاشته می‌شود.'}));return}
  const ul=make('ul',{class:'cafe-pos-held',id:'cafePosHeldList'});
  for(const r of rows){const t=K.totals(r.cart);const time=(()=>{try{return new Date(r.at).toLocaleTimeString('fa-IR',{hour:'2-digit',minute:'2-digit'})}catch{return ''}})();
   const resume=make('button',{type:'button',class:'secondary cafe-pos-resume','data-held':r.id,text:'ادامه'});resume.style.minHeight='44px';resume.addEventListener('click',()=>resumeHeld(r.id));
   const del=make('button',{type:'button',class:'cafe-pos-linkbtn cafe-pos-drop','data-held':r.id,text:'حذف',aria:'حذف سفارش نگه‌داشته '+r.label});del.addEventListener('click',()=>{K.dropHeld(storage,r.id);renderHeld();renderHeldBtn()});
   ul.append(make('li',{'data-held':r.id},[make('span',{},[make('b',{text:r.label}),make('small',{text:qtyText(t.count)+' قلم، '+amount(t.subtotal)+(time?'، '+time:'')})]),make('div',{},[resume,del])]))}
  held.append(ul);
 }
 function update(next,{grid:redrawGrid=true}={}){cart=next;if(next.lastKey){lastKey=next.lastKey;delete cart.lastKey}renderCart();if(redrawGrid)renderGrid()}
 function setStatus(text,undo){status.replaceChildren(make('span',{text}));if(undo){const b=make('button',{type:'button',class:'cafe-pos-linkbtn',id:'cafePosUndo',text:'بازگردانی سبد'});b.addEventListener('click',()=>{if(lastCleared){update(lastCleared);lastCleared=null;setStatus('سبد بازگردانده شد.')}});status.append(b)}}
 const itemOf=id=>items().find(x=>x.goodsId===id);

 /* ---------- اقدام‌ها ---------- */
 function pick(it){
  if(!it.available){notify('«'+it.name+'» فعلاً ناموجود است'+(it.unavailableReason?' ('+it.unavailableReason+')':'')+'.',true);return}
  if(it.modifiers.length){openModifiers(it,null);return}
  try{update(K.addItem(cart,it));setStatus('«'+it.name+'» به سبد اضافه شد.')}catch(e){notify(e.message,true)}
 }
 function setCategory(value){category=value;renderGrid()}
 function setService(s){cart=K.setService(cart,s);renderCart()}
 function openModifiers(it,line){
  modState={it,line};const f=make('form',{role:'dialog','aria-modal':'true','aria-labelledby':'cafePosModTitle'});
  const boxes=it.modifiers.map(m=>{const cb=make('input',{type:'checkbox',value:m.id,class:'cafe-pos-modchoice'});if(line&&line.modifierIds.includes(m.id))cb.checked=true;return make('label',{},[cb,make('span',{text:m.name+(m.price?' (+'+K.formatNumber(m.price)+')':'')})])});
  const noteIn=make('input',{id:'cafePosModNote',maxLength:240,placeholder:'مثلاً کم‌شکر',value:line?line.note:'',autocomplete:'off'});
  let q=line?line.quantity:1;const qOut=make('output',{class:'cafe-pos-qty',id:'cafePosModQty',text:qtyText(q)});
  const qm=make('button',{type:'button',text:'−',aria:'کم کردن تعداد'}),qp=make('button',{type:'button',text:'+',aria:'افزودن تعداد'});
  qm.addEventListener('click',()=>{q=Math.max(1,q-1);qOut.textContent=qtyText(q)});qp.addEventListener('click',()=>{q=Math.min(999,q+1);qOut.textContent=qtyText(q)});
  const cancel=make('button',{type:'button',class:'secondary',text:'انصراف'});cancel.addEventListener('click',closeModifiers);
  f.append(...[make('h4',{id:'cafePosModTitle',text:it.name}),
   boxes.length?make('fieldset',{class:'cafe-pos-mods',style:'border:0;padding:0;margin:0'},[make('legend',{class:'cafe-pos-status',text:'افزودنی‌ها'}),...boxes]):null,
   make('label',{class:'cafe-pos-field'},[make('span',{text:'یادداشت قلم'}),noteIn]),
   line?null:make('div',{class:'cafe-pos-field'},[make('span',{text:'تعداد'}),make('span',{class:'cafe-pos-stepper'},[qp,qOut,qm])]),
   make('div',{class:'cafe-pos-modactions'},[cancel,make('button',{type:'submit',class:'primary',id:'cafePosModAdd',text:line?'ذخیره':'افزودن به سبد'})])].filter(Boolean));
  f.addEventListener('submit',e=>{e.preventDefault();const ids=[...f.querySelectorAll('.cafe-pos-modchoice:checked')].map(x=>x.value);
   try{if(line)update(K.editLine(cart,line.key,it,{modifierIds:ids,note:noteIn.value}));else update(K.addItem(cart,it,{modifierIds:ids,note:noteIn.value,quantity:q}));closeModifiers();setStatus('«'+it.name+'» '+(line?'به‌روزرسانی شد.':'به سبد اضافه شد.'))}catch(err){notify(err.message,true)}});
  modal.replaceChildren(f);modal.hidden=false;modal.onclick=e=>{if(e.target===modal)closeModifiers()};
  (f.querySelector('input')||f.querySelector('button')).focus();
 }
 function closeModifiers(){modal.hidden=true;modal.replaceChildren();modState=null;focusPos()}
 function toggle(pop,btn,force){const open=force===undefined?pop.hidden:force;for(const [p,b] of [[help,helpBtn],[held,heldBtn]]){p.hidden=true;b.setAttribute('aria-expanded','false')}if(open){if(pop===held)renderHeld();pop.hidden=false;btn.setAttribute('aria-expanded','true')}}
 function openSheet(){panel.classList.add('cafe-pos--sheet');cartEl.setAttribute('role','dialog');cartEl.setAttribute('aria-modal','true');sheetClose.focus()}
 function closeSheet(){if(!panel.classList.contains('cafe-pos--sheet'))return;panel.classList.remove('cafe-pos--sheet');cartEl.removeAttribute('role');cartEl.removeAttribute('aria-modal')}
 function focusPos(){try{panel.focus({preventScroll:true})}catch{}}
 function clearCart(){if(!cart.lines.length)return false;lastCleared=cart;cart=K.emptyCart(cart.serviceType);update(cart);setStatus('سبد خالی شد.',true);return true}
 function hold(){
  try{const row=K.holdCart(storage,cart,{tables:activeTables()});lastCleared=null;update(K.emptyCart(cart.serviceType));setStatus('سفارش «'+row.label+'» نگه‌داشته شد؛ از «نگه‌داشته‌ها» (F8) ادامه بده.');if(!held.hidden)renderHeld()}catch(e){notify(e.message,true)}
 }
 function resumeHeld(id){
  try{const result=K.swapHeld(storage,id,cart,{tables:activeTables()});const row=result.row,parked=result.parked;update(row.cart);toggle(held,heldBtn,false);setStatus('سفارش «'+row.label+'» از سر گرفته شد'+(parked?'؛ سبد قبلی با نام «'+parked.label+'» نگه‌داشته شد.':'.'));focusPos()}catch(e){notify(e.message,true)}
 }
 function pendingPosSubmission(sending,makePlan){
  const key='hesabyar_cafe_pos_pending_submissions_v1',fingerprint=JSON.stringify(K.normalizeCart(sending));
  let rows;
  try{rows=JSON.parse(root.sessionStorage.getItem(key)||'[]');if(!Array.isArray(rows))throw Error('ساختار درخواست‌های معلق صندوق معتبر نیست.')}catch(e){throw Error('بازیابی وضعیت ارسال قبلی ممکن نیست؛ برای جلوگیری از ثبت تکراری، عملیات متوقف شد.')}
  const prior=rows.find(x=>x&&x.fingerprint===fingerprint&&typeof x.requestId==='string');
  if(prior&&prior.plan)return prior;
  const requestId=prior?prior.requestId:(typeof root.crypto?.randomUUID==='function'?root.crypto.randomUUID():Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,14));
  const plan=JSON.parse(JSON.stringify(makePlan()));if(plan.mode==='open')plan.request={...plan.request,requestId};
  const row={fingerprint,requestId,plan,createdAt:prior?.createdAt||Date.now()};
  if(prior)rows=rows.map(x=>x===prior?row:x);else rows.push(row);
  root.sessionStorage.setItem(key,JSON.stringify(rows.slice(-40)));return row;
 }
 function clearPendingPosSubmission(fingerprint){
  const key='hesabyar_cafe_pos_pending_submissions_v1';
  try{const rows=JSON.parse(root.sessionStorage.getItem(key)||'[]');if(Array.isArray(rows))root.sessionStorage.setItem(key,JSON.stringify(rows.filter(x=>x&&x.fingerprint!==fingerprint)))}catch{}
 }
 async function send(){
  if(busy||sendLock.isPending())return;if(!cart.lines.length){setStatus('سبد خالی است.');return}
  const sending=cart;let plan,pending;
  try{pending=pendingPosSubmission(sending,()=>K.orderRequest(sending,{warehouseId:warehouseId(),tables:activeTables(),orders:snap().orders||[]}));plan=pending.plan}catch(e){notify(e.message,true);if(sending.serviceType==='dine_in'&&!sending.tableId){openSheetIfMobile();tableSel.focus()}return}
  const auto=settings().autoPrintKot===true;
  let result;
  // قفل ارسال مشترک (همان قرارداد #237): کلیک دوباره روی «ارسال» یا دکمه نوار پایین تا پایان ذخیره نادیده گرفته می‌شود.
  await sendLock.run([sendBtn,barSend],async()=>{
  busy=true;renderCart();
  try{
   result=await ctx.run(()=>{let order;if(plan.mode==='add')order=api.addRestaurantOrderItems(plan.orderId,plan.lines,{requestId:pending.requestId});else order=api.openRestaurantOrder(plan.request);const tickets=api.sendRestaurantOrderToKitchen(order.id,pending.requestId);return {order,tickets,mode:plan.mode}},r=>(r.mode==='add'?'دور جدید سفارش ':'سفارش ')+K.faDigits(r.order.number)+' به آشپزخانه ارسال شد.');
  }finally{busy=false}
  });
  if(!result){renderCart();return}
  clearPendingPosSubmission(pending.fingerprint);
  cart=K.emptyCart(sending.serviceType);lastCleared=null;closeSheet();renderTables();update(cart);
  setStatus('سفارش '+K.faDigits(result.order.number)+' ارسال شد'+(result.order.queueNumber?'؛ شماره نوبت '+K.faDigits(result.order.queueNumber):'')+'.');
  if(auto&&typeof ctx.printDoc==='function'){try{await ctx.printDoc('kot',result.order.id)}catch(e){notify(e.message,true)}}
  focusPos();
 }
 const isMobile=()=>root.matchMedia?root.matchMedia('(max-width:899px)').matches:false;
 function openSheetIfMobile(){if(isMobile())openSheet()}

 /* ---------- رویدادها ---------- */
 search.addEventListener('input',()=>{query=search.value;renderGrid()});
 service.addEventListener('click',e=>{const b=e.target.closest('button[data-service]');if(b)setService(b.dataset.service)});
 service.addEventListener('keydown',e=>{if(e.key!=='ArrowLeft'&&e.key!=='ArrowRight')return;e.preventDefault();const i=K.SERVICE_TYPES.indexOf(cart.serviceType),n=K.SERVICE_TYPES.length,dir=e.key==='ArrowLeft'?1:-1;setService(K.SERVICE_TYPES[(i+dir+n)%n]);service.querySelector('[aria-checked="true"]')?.focus()});
 tableSel.addEventListener('change',()=>{cart={...cart,tableId:tableSel.value};renderCart()});
 custName.addEventListener('input',()=>{cart={...cart,customerName:custName.value}});
 phone.addEventListener('input',()=>{cart={...cart,phone:phone.value}});
 address.addEventListener('input',()=>{cart={...cart,address:address.value}});
 fee.addEventListener('input',()=>{cart={...cart,deliveryFee:Math.max(0,Math.round(Number(fee.value)||0))};renderCart()});
 note.addEventListener('input',()=>{cart={...cart,note:note.value}});
 sendBtn.addEventListener('click',send);barSend.addEventListener('click',send);
 holdBtn.addEventListener('click',hold);clearBtn.addEventListener('click',clearCart);
 helpBtn.addEventListener('click',()=>toggle(help,helpBtn));heldBtn.addEventListener('click',()=>toggle(held,heldBtn));
 barInfo.addEventListener('click',openSheet);sheetClose.addEventListener('click',()=>{closeSheet();focusPos()});backdrop.addEventListener('click',()=>{closeSheet();focusPos()});
 autoPrint.checked=settings().autoPrintKot;
 autoPrint.addEventListener('change',()=>{const s=K.writeSettings(storage,{autoPrintKot:autoPrint.checked});setStatus(s.autoPrintKot?'چاپ خودکار KOT روشن شد.':'چاپ خودکار KOT خاموش شد.')});

 const visible=()=>panel.getClientRects().length>0&&!!section.classList.contains('menu-page-open');
 const blocked=()=>!!doc.querySelector('#appDrawer.open, dialog[open], #securityLock:not([hidden]):not(.hidden), #hesabyar-industry-profile-dialog:not([hidden])');
 function targetKind(){
  const ae=doc.activeElement;
  if(!ae||ae===doc.body||ae===doc.documentElement||ae===panel)return 'none';
  // main (#231) moves focus to the workspace page heading on navigation; that heading belongs to the POS page, so shortcuts still apply.
 if(!panel.contains(ae)){const pg=panel.closest('[data-workspace-page]');return pg&&pg.contains(ae)&&ae.matches('.rest-workspace-title h3')?'none':'foreign'}
  if(ae.matches('input[type="checkbox"],input[type="radio"]'))return 'control';
  if(ae.matches('input,textarea,select,[contenteditable="true"]'))return 'text';
  return 'control';
 }
 function onKey(e){
  if(e.defaultPrevented||e.isComposing||!visible()||blocked())return;
  const kind=targetKind();
  if(!modal.hidden){if(e.key==='Escape'){e.preventDefault();closeModifiers()}return}
  const r=K.resolveKey(e,kind);if(!r)return;
  const act=()=>{e.preventDefault();e.stopPropagation()};
  switch(r.action){
   case 'help':act();toggle(help,helpBtn);break;
   case 'held':act();toggle(held,heldBtn);break;
   case 'search':act();closeSheet();search.focus();search.select();break;
   case 'service':act();setService(K.nextService(cart.serviceType));break;
   case 'note':act();openSheetIfMobile();note.focus();break;
   case 'hold':act();hold();break;
   case 'send':act();send();break;
   case 'category':{const all=K.categoriesOf(items());if(r.index===0||r.index<=all.length){act();setCategory(r.index===0?'':all[r.index-1])}break}
   case 'inc':case 'dec':{const key=cart.lines.some(l=>l.key===lastKey)?lastKey:cart.lines[cart.lines.length-1]?.key;if(key){act();update(K.step(cart,key,r.action==='inc'?1:-1))}break}
   case 'search-enter':{if(doc.activeElement===search&&query.trim()){const first=K.filterItems(items(),{category,query})[0];if(first){act();pick(first);search.value='';query='';renderGrid()}}break}
   case 'escape':{
    if(!help.hidden||!held.hidden){act();toggle(help,helpBtn,false);focusPos();break}
    if(panel.classList.contains('cafe-pos--sheet')){act();closeSheet();focusPos();break}
    if(query){act();search.value='';query='';renderGrid();break}
    if(cart.lines.length){act();clearCart();break}
    break}
  }
 }
 doc.addEventListener('keydown',onKey);
 section.addEventListener('hesabyar:workspace',e=>{if(e.detail&&e.detail.id==='orders'){refresh();if(!isMobile())root.setTimeout(()=>{if(doc.activeElement===doc.body||!doc.activeElement||panel.contains(doc.activeElement))focusPos()},0)}});

 function refresh(){renderTables();renderCart();renderGrid();autoPrint.checked=settings().autoPrintKot}
 refresh();
 const handle={refresh,state:()=>JSON.parse(JSON.stringify(cart)),send,hold,resumeHeld,clear:clearCart,openSheet,closeSheet,destroy:()=>{doc.removeEventListener('keydown',onKey);panel.remove()}};
 section.__cafePos=handle;root.HesabyarCafePosUI=handle;
 return handle;
}
root.HesabyarCafePos=Object.freeze({mount});
if(typeof module!=='undefined'&&module.exports)module.exports={mount};
})(typeof window!=='undefined'?window:globalThis);
