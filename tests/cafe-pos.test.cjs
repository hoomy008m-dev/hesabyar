'use strict';
/* بازطراحی کافه فاز ۲: منطق خالص صندوق سریع (cafe-pos-core.js) و اتصال آن به برنامه. */
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('fs');
const path=require('path');
const K=require('../cafe-pos-core.js');
const read=f=>fs.readFileSync(path.join(__dirname,'..',f),'utf8');

function memStorage(){const m=new Map();return {getItem:k=>m.has(k)?m.get(k):null,setItem:(k,v)=>m.set(k,String(v)),removeItem:k=>m.delete(k),_m:m}}
const MENU=[
 {goodsId:'g1',name:'اسپرسو',price:95000,category:'نوشیدنی گرم',available:true,modifiers:[]},
 {goodsId:'g2',name:'لاته',price:145000,category:'نوشیدنی گرم',available:true,modifiers:[{id:'m1',name:'شیر بادام',price:30000},{id:'m2',name:'شات اضافه',price:25000}]},
 {goodsId:'g3',name:'آیس لاته',price:155000,category:'نوشیدنی سرد',available:true,modifiers:[]},
 {goodsId:'g4',name:'پنکیک',price:210000,category:'صبحانه',available:false,unavailableReason:'تمام شد',modifiers:[]},
 {goodsId:'g5',name:'كيك',price:80000,category:'دسر',available:true,active:false,modifiers:[]}
];

test('menu items: inactive items are dropped, 86 items stay flagged, categories keep menu order', ()=>{
 const items=K.posItems(MENU);
 assert.deepEqual(items.map(x=>x.goodsId),['g1','g2','g3','g4']);
 assert.equal(items.find(x=>x.goodsId==='g4').available,false);
 assert.deepEqual(K.categoriesOf(items),['نوشیدنی گرم','نوشیدنی سرد','صبحانه']);
 assert.deepEqual(K.filterItems(items,{category:'نوشیدنی سرد'}).map(x=>x.goodsId),['g3']);
});

test('search normalises Arabic ye/kaf, Persian digits and half-spaces', ()=>{
 const items=K.posItems([...MENU,{goodsId:'g6',name:'کیک‌شکلاتی ۲',price:1,category:'دسر'}]);
 assert.deepEqual(K.filterItems(items,{query:'لاته'}).map(x=>x.goodsId),['g2','g3']);
 assert.deepEqual(K.filterItems(items,{query:'كيك شكلاتي 2'}).map(x=>x.goodsId),['g6']);
 assert.deepEqual(K.filterItems(items,{query:'سرد'}).map(x=>x.goodsId),['g3'],'category text matches too');
 assert.equal(K.normalizeSearch('  ي ك ۱۲  '),'ی ک 12');
});

test('cart: same item merges, modifiers/notes split lines, steppers and removal, totals include modifier prices', ()=>{
 const items=K.posItems(MENU),esp=items[0],latte=items[1];
 let c=K.emptyCart();
 c=K.addItem(c,esp);c=K.addItem(c,esp);
 assert.equal(c.lines.length,1);assert.equal(c.lines[0].quantity,2);
 c=K.addItem(c,latte,{modifierIds:['m1'],note:'کم‌شکر'});
 c=K.addItem(c,latte);
 assert.equal(c.lines.length,3);
 const almond=c.lines.find(l=>l.modifierIds.includes('m1'));
 assert.deepEqual(almond.modifierNames,['شیر بادام']);assert.equal(almond.modifierPrice,30000);assert.equal(almond.note,'کم‌شکر');
 assert.deepEqual(K.totals(c),{count:4,rows:3,subtotal:95000*2+175000+145000,deliveryFee:0});
 c=K.step(c,almond.key,1);assert.equal(c.lines.find(l=>l.key===almond.key).quantity,2);
 c=K.step(c,almond.key,-2);assert.equal(c.lines.some(l=>l.key===almond.key),false,'stepping to zero removes the line');
 c=K.removeLine(c,c.lines[0].key);assert.equal(c.lines.length,1);
 assert.throws(()=>K.addItem(c,items[3]),/ناموجود/);
 assert.ok(K.addItem(c,latte,{modifierIds:['bogus']}).lines.every(l=>l.modifierIds.length===0),'unknown modifier ids are ignored');
});

test('editLine changes modifiers/note, keeps quantity and merges into an identical line', ()=>{
 const latte=K.posItems(MENU)[1];
 let c=K.addItem(K.emptyCart(),latte,{quantity:2});
 c=K.addItem(c,latte,{modifierIds:['m2'],quantity:1});
 const plain=c.lines[0].key;
 c=K.editLine(c,plain,latte,{modifierIds:['m2']});
 assert.equal(c.lines.length,1);assert.equal(c.lines[0].quantity,3);
 c=K.editLine(c,c.lines[0].key,latte,{modifierIds:['m2'],note:'داغ'});
 assert.equal(c.lines[0].note,'داغ');assert.equal(c.lines[0].quantity,3);
});

test('service selector: table only for dine-in, cycle order سالن → بیرون‌بر → پیک', ()=>{
 let c={...K.emptyCart(),tableId:'t1'};
 c=K.setService(c,'takeaway');assert.equal(c.tableId,'');
 assert.equal(K.nextService('dine_in'),'takeaway');assert.equal(K.nextService('takeaway'),'delivery');assert.equal(K.nextService('delivery'),'dine_in');
 assert.throws(()=>K.setService(c,'drone'));
 assert.deepEqual(K.SERVICE_LABELS,{dine_in:'سالن',takeaway:'بیرون‌بر',delivery:'پیک'});
});

test('orderRequest builds the existing openRestaurantOrder / addRestaurantOrderItems input; prices come from the menu, not the cart', ()=>{
 const items=K.posItems(MENU);
 let c=K.addItem(K.emptyCart('takeaway'),items[1],{modifierIds:['m1'],note:'داغ',quantity:2});
 c.lines[0].unitPrice=1;// a tampered cart price is never sent
 c={...c,note:'بدون نی',customerName:'سارا'};
 const r=K.orderRequest(c,{warehouseId:'w1'});
 assert.equal(r.mode,'open');
 assert.deepEqual(r.request,{serviceType:'takeaway',warehouseId:'w1',lines:[{goodsId:'g2',quantity:2,note:'داغ',modifierIds:['m1']}],notes:'بدون نی',customerName:'سارا'});
 assert.throws(()=>K.orderRequest(K.emptyCart(),{warehouseId:'w1'}),/سبد خالی/);
 assert.throws(()=>K.orderRequest(c,{warehouseId:''}),/انبار/);
 const dine=K.addItem(K.emptyCart('dine_in'),items[0]);
 assert.throws(()=>K.orderRequest(dine,{warehouseId:'w1',tables:[]}),/میز/);
 const tables=[{id:'t1',name:'میز ۱',status:'available'},{id:'t2',name:'میز ۲',status:'occupied'},{id:'t3',name:'میز ۳',status:'occupied'}];
 assert.deepEqual(K.orderRequest({...dine,tableId:'t1'},{warehouseId:'w1',tables}).request,{serviceType:'dine_in',warehouseId:'w1',lines:[{goodsId:'g1',quantity:1}],notes:'',tableId:'t1'});
 const orders=[{id:'o9',tableId:'t2',status:'settled',invoiceId:'i'},{id:'o2',tableId:'t2',status:'served',invoiceId:null}];
 assert.deepEqual(K.orderRequest({...dine,tableId:'t2'},{warehouseId:'w1',tables,orders}),{mode:'add',orderId:'o2',lines:[{goodsId:'g1',quantity:1}],note:''});
 assert.throws(()=>K.orderRequest({...dine,tableId:'t3'},{warehouseId:'w1',tables,orders}),/آزاد نیست/);
 const del={...K.addItem(K.emptyCart('delivery'),items[0]),customerName:'علی',phone:'۰۹۱۲۱۲۳۴۵۶۷',address:'خیابان آزادی',deliveryFee:20000};
 const dr=K.orderRequest(del,{warehouseId:'w1'}).request;
 assert.deepEqual(dr.delivery,{phone:'09121234567',address:'خیابان آزادی'});assert.equal(dr.deliveryFee,20000);
 assert.equal(K.totals(del).deliveryFee,20000);
});

test('hold / resume: parked carts persist under a hesabyar_ key (sealed in the encrypted vault), resume removes them, limit enforced', ()=>{
 assert.match(K.HELD_KEY,/^hesabyar_/);assert.match(K.SETTINGS_KEY,/^hesabyar_/);
 const st=memStorage(),items=K.posItems(MENU);
 assert.throws(()=>K.holdCart(st,K.emptyCart()),/خالی/);
 let n=0;const idFn=()=>'h'+(++n);
 const a=K.holdCart(st,{...K.addItem(K.emptyCart('dine_in'),items[0]),tableId:'t1'},{tables:[{id:'t1',name:'میز ۱'}],idFn});
 const b=K.holdCart(st,{...K.addItem(K.emptyCart('takeaway'),items[2]),customerName:'مینا'},{idFn});
 const c=K.holdCart(st,K.addItem(K.emptyCart('delivery'),items[2]),{idFn});
 assert.deepEqual([a.label,b.label,c.label],['میز ۱','مینا','پیک']);
 assert.equal(K.listHeld(st).length,3);
 const back=K.takeHeld(st,'h2');
 assert.equal(back.cart.serviceType,'takeaway');assert.equal(back.cart.lines[0].goodsId,'g3');
 assert.deepEqual(K.listHeld(st).map(r=>r.id),['h1','h3']);
 assert.throws(()=>K.takeHeld(st,'h2'),/پیدا نشد/);
 assert.equal(K.dropHeld(st,'h3'),true);assert.deepEqual(K.listHeld(st).map(r=>r.id),['h1']);
 for(let i=0;i<K.MAX_HELD-1;i++)K.holdCart(st,K.addItem(K.emptyCart(),items[0]),{idFn});
 assert.throws(()=>K.holdCart(st,K.addItem(K.emptyCart(),items[0]),{idFn}),/حداکثر/);
 st.setItem(K.HELD_KEY,'{broken');assert.deepEqual(K.listHeld(st),[],'corrupt storage reads as empty');
});

test('swapHeld is atomic: failed storage write preserves both the selected held order and current cart', ()=>{
 const st=memStorage(),items=K.posItems(MENU);
 let n=0;const idFn=()=>'swap'+(++n);
 const selected=K.holdCart(st,K.addItem(K.emptyCart('takeaway'),items[0]),{idFn});
 const untouched=K.holdCart(st,K.addItem(K.emptyCart('delivery'),items[2]),{idFn});
 const before=st.getItem(K.HELD_KEY);
 const current=K.addItem(K.emptyCart('dine_in'),items[1]);
 const originalSet=st.setItem;
 st.setItem=()=>{throw Error('quota exceeded')};
 assert.throws(()=>K.swapHeld(st,selected.id,current,{tables:[],idFn}),/quota/);
 assert.equal(st.getItem(K.HELD_KEY),before,'failed single write leaves storage byte-for-byte unchanged');
 st.setItem=originalSet;
 const result=K.swapHeld(st,selected.id,current,{idFn});
 assert.equal(result.row.id,selected.id);
 assert.ok(result.parked);
 assert.deepEqual(K.listHeld(st).map(x=>x.id),[untouched.id,result.parked.id]);
 assert.equal(result.parked.cart.lines[0].goodsId,'g2');
 assert.equal(result.row.cart.lines[0].goodsId,'g1');
});
test('auto-print KOT setting is off by default and only an explicit true turns it on', ()=>{
 const st=memStorage();
 assert.deepEqual(K.readSettings(st),{autoPrintKot:false});
 assert.equal(K.DEFAULT_SETTINGS.autoPrintKot,false);
 st.setItem(K.SETTINGS_KEY,JSON.stringify({autoPrintKot:'yes'}));assert.equal(K.readSettings(st).autoPrintKot,false);
 assert.equal(K.writeSettings(st,{autoPrintKot:true}).autoPrintKot,true);assert.equal(K.readSettings(st).autoPrintKot,true);
 assert.equal(K.writeSettings(st,{autoPrintKot:false}).autoPrintKot,false);
});

test('keyboard shortcuts: F-keys, digits for categories, Enter sends only outside controls, nothing inside other forms', ()=>{
 const k=(key,extra={})=>({key,code:extra.code||'',ctrlKey:false,altKey:false,metaKey:false,shiftKey:false,...extra});
 const R=(e,t)=>{const r=K.resolveKey(e,t);return r&&(r.index===undefined?r.action:r.action+':'+r.index)};
 assert.equal(R(k('F1')),'help');assert.equal(R(k('F2')),'service');assert.equal(R(k('F3')),'search');assert.equal(R(k('F4')),'note');
 assert.equal(R(k('F8')),'held');assert.equal(R(k('F9')),'hold');assert.equal(R(k('F10')),'send');assert.equal(R(k('Escape')),'escape');
 assert.equal(R(k('Enter'),'none'),'send');assert.equal(R(k('Enter'),'control'),null,'Enter on a focused tile/button keeps its native click');
 assert.equal(R(k('Enter',{ctrlKey:true}),'control'),'send');
 assert.equal(R(k('3',{code:'Digit3'})),'category:3');assert.equal(R(k('۲')),'category:2');assert.equal(R(k('0',{code:'Numpad0'})),'category:0');
 assert.equal(R(k('3',{code:'Digit3'}),'text'),null,'digits type into the search box');
 assert.equal(R(k('3',{code:'Digit3',altKey:true}),'text'),'category:3');
 assert.equal(R(k('Enter'),'text'),'search-enter');
 assert.equal(R(k('F9'),'text'),'hold');assert.equal(R(k('Escape'),'text'),'escape');
 assert.equal(R(k('+')),'inc');assert.equal(R(k('-')),'dec');assert.equal(R(k('/')),'search');assert.equal(R(k('?',{shiftKey:true})),'help');
 assert.equal(R(k('c',{ctrlKey:true})),null);assert.equal(R(k('F9',{metaKey:true})),null);
 for(const key of ['F9','F10','Enter','Escape','1'])assert.equal(R(k(key),'foreign'),null,key+' is ignored while typing in another form');
 assert.equal(R(k('a')),null);
 const doc=K.SHORTCUTS.map(s=>s.action);
 for(const a of ['help','service','search','category','qty','note','held','hold','send','escape'])assert.ok(doc.includes(a),'help popover documents '+a);
});

test('wiring: modules load before business-operations, are precached, mount on the orders page, legacy order form IDs kept, theme variables only', ()=>{
 const boot=read('vault-bootstrap.js'),bo=boot.indexOf("loadScript('./business-operations.js')");
 for(const f of ['cafe-pos-core.js','cafe-pos.js']){const i=boot.indexOf("loadScript('./"+f+"')");assert.ok(i>0&&i<bo,f+' loads before business-operations');}
 assert.ok(boot.indexOf("loadScript('./cafe-pos-core.js')")<boot.indexOf("loadScript('./cafe-pos.js')"));
 const sw=read('sw.js');
 for(const f of ['./cafe-pos-core.js','./cafe-pos.js'])assert.ok(sw.includes("'"+f+"'"),f+' precached');
 const v=Number(/hesabyar-pwa-v(\d+)/.exec(sw)[1]);assert.ok(v>230,'cache bumped above v230');
 const ops=read('business-operations.js');
 assert.match(ops,/window\.HesabyarCafePos;if\(POS\)POS\.mount\(\{api,section,notify,run,printDoc,/);
 for(const id of ['restOrderForm','restService','restTable','restLines','restAddLine','restNote','restWarehouse'])assert.ok(ops.includes('id="'+id+'"'),'legacy #'+id+' kept');
 const ui=read('cafe-pos.js');
 assert.ok(ui.includes('api.submitRestaurantPosDurable(plan,pending.requestId)'),'POS submits order creation/addition and KOT through one durable transaction with a stable retry identity');
 assert.match(ops,/const run=async\(fn,ok,options=\{\}\)=>[\s\S]*?if\(options\.flush!==false\)/,'the UI runner does not issue a second flush for an already durable POS transaction');
 assert.match(ops,/function runRestaurantDurableTransaction\(work\)[\s\S]*?Restaurant POS transaction rollback failed/,'POS transaction snapshots and restores restaurant state when durable flush fails');
 assert.ok(ui.includes('pendingPosSubmission(sending,()=>K.orderRequest')&&ui.includes('hesabyar_cafe_pos_pending_submissions_v1'),'pending POS submissions persist across retry attempts');
 assert.ok(ui.includes("ctx.printDoc('kot',result.order.id)"),'auto-print goes through the existing printDoc');
 const css=/const CSS=`([\s\S]*?)`;/.exec(ui)[1];
 assert.ok(!/#[0-9a-f]{3,8}\b/i.test(css),'no hex colours: only the main theme variables');
 assert.ok(!/font-family|@font-face|prefers-color-scheme/i.test(css),'no new fonts or theme toggle');
 for(const m of css.matchAll(/font-size:(\d+)px/g))assert.ok(Number(m[1])>=12,'text ≥12px ('+m[0]+')');
 for(const m of css.matchAll(/min-height:(\d+)px/g))assert.ok(Number(m[1])>=44||Number(m[1])===0,'targets ≥44px ('+m[0]+')');
 assert.ok(!ui.includes("' · '"),'no middle dot joins');
 // Accessible names never contain the legacy order-card button names, so existing role-based E2E locators stay unambiguous.
 for(const legacy of ["aria:'ارسال به آشپزخانه'","aria:'افزودن '+l.name","aria:'چاپ KOT'"])assert.ok(!ui.includes(legacy),legacy);
 assert.ok(!/ارسال به آشپزخانه/.test(ui.replace(/label:'[^']*'/g,'')),'POS buttons never reuse the legacy «ارسال به آشپزخانه» button name');
});
