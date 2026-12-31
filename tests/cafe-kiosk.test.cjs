'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const K=require('../cafe-kiosk-core.js');
const read=f=>fs.readFileSync(path.join(__dirname,'..',f),'utf8');

/* کیوسک سفارش (بازطراحی فاز ۵): منطق خالص سبد/منو/بی‌کاری/خروج و آزمون ایستای تم، اندازه و سیم‌کشی. */

test('kiosk catalog groups by first-seen category, keeps prices as whole toman and puts unavailable items last',()=>{
 const g=K.groupCatalog([
  {goodsId:'a',name:'اسپرسو',price:95000.4,category:'گرم'},
  {goodsId:'b',name:'کیک',price:120000,category:'دسر',available:false},
  {goodsId:'c',name:'لاته',price:145000,category:'گرم',available:false},
  {goodsId:'d',name:'موکا',price:150000,category:'گرم'},
  {name:'بدون شناسه',price:1},null
 ]);
 assert.deepEqual(g.map(x=>x.category),['گرم','دسر']);
 assert.deepEqual(g[0].items.map(i=>i.goodsId),['a','d','c']);
 assert.equal(g[0].items[0].price,95000);
 assert.equal(g[1].items[0].available,false);
 assert.deepEqual(K.groupCatalog(null),[]);
 assert.equal(K.groupCatalog([{goodsId:'x',name:'بی‌دسته',price:1}])[0].category,'منو');
});

test('kiosk cart adds, steps down, removes at zero and caps each item at 99',()=>{
 let cart={};
 cart=K.cartAdd(cart,'a',1);cart=K.cartAdd(cart,'a',1);cart=K.cartAdd(cart,'b',1);
 assert.deepEqual(cart,{a:2,b:1});
 const before=cart;cart=K.cartAdd(cart,'b',-1);
 assert.deepEqual(cart,{a:2});
 assert.deepEqual(before,{a:2,b:1},'cart updates are immutable');
 cart=K.cartAdd(cart,'a',500);
 assert.equal(cart.a,K.MAX_QTY);
 assert.deepEqual(K.cartAdd(cart,'',1),cart);
 assert.equal(K.cartCount({a:2,b:3}),5);
});

test('kiosk cart lines price from the current catalog, drop items no longer on the menu and refuse unavailable items at submit',()=>{
 const cat=[{goodsId:'a',name:'اسپرسو',price:95000,available:true},{goodsId:'b',name:'کیک',price:120000,available:false}];
 const lines=K.cartLines({a:2,b:1,gone:3},cat);
 assert.deepEqual(lines.map(l=>[l.goodsId,l.quantity,l.total]),[['a',2,190000],['b',1,120000]]);
 assert.equal(K.cartTotal(lines),310000);
 assert.throws(()=>K.orderItems(lines),/کیک.*موجود نیست/);
 assert.deepEqual(K.orderItems(lines.filter(l=>l.available)),[{goodsId:'a',quantity:2}]);
 assert.throws(()=>K.orderItems([]),/سبد سفارش خالی است/);
});

test('kiosk idle reset defaults to 60 seconds, accepts 15–600 and counts down from the last touch',()=>{
 assert.equal(K.DEFAULT_IDLE_SECONDS,60);
 assert.equal(K.idleSeconds(undefined),60);
 assert.equal(K.idleSeconds(14),60);
 assert.equal(K.idleSeconds(601),60);
 assert.equal(K.idleSeconds(1.5),60);
 assert.equal(K.idleSeconds(15),15);
 assert.equal(K.idleSeconds('90'),90);
 const t0=1_000_000;
 assert.equal(K.idleRemaining(t0,t0+10_000,60),50);
 assert.equal(K.idleExpired(t0,t0+59_999,60),false);
 assert.equal(K.idleExpired(t0,t0+60_000,60),true);
 assert.equal(K.idleRemaining(t0,t0+999_000,60),0);
});

test('kiosk exit needs a manager PIN only when PINs are enforced; hash, labels, digits and request IDs',()=>{
 assert.equal(K.exitNeedsPin({enforced:true}),true);
 assert.equal(K.exitNeedsPin({enforced:false}),false);
 assert.equal(K.exitNeedsPin(null),false);
 assert.equal(K.isKioskHash('#kiosk'),true);
 assert.equal(K.isKioskHash('#kiosk2'),false);
 assert.equal(K.SERVICE.counter,'اینجا می‌خورم');
 assert.equal(K.SERVICE.takeaway,'بیرون‌بر');
 assert.equal(K.fmt(1234567),'۱٬۲۳۴٬۵۶۷');
 assert.equal(K.faDigits('A12'),'A۱۲');
 assert.match(K.requestId(1700000000000,'abc'),/^kiosk-[a-z0-9]+-abc$/);
 assert.notEqual(K.requestId(),K.requestId());
});

test('kiosk screen uses only the main theme variables, ≥44px targets and ≥12px text; no forbidden button names',()=>{
 const src=read('cafe-kiosk.js');
 const css=/const CSS=`([\s\S]*?)`;/.exec(src)[1];
 assert.ok(!/#[0-9a-fA-F]{3,8}\b/.test(css),'no hard-coded hex colours');
 assert.ok(!/rgba?\(|hsla?\(/.test(css),'no literal colours');
 const vars=new Set([...css.matchAll(/var\(--([a-z0-9-]+)\)/g)].map(m=>m[1]));
 const theme=read('index.html');
 for(const v of vars)assert.ok(theme.includes('--'+v+':'),'--'+v+' is a main theme variable');
 for(const m of css.matchAll(/font-size:(\d+(?:\.\d+)?)px/g))assert.ok(Number(m[1])>=12,'font-size '+m[1]+'px ≥ 12px');
 assert.ok(!/font-size:[\d.]+(?:em|rem)/.test(css),'font sizes are in px so the floor is checkable');
 assert.match(css,/#cafeKiosk button\{[^}]*min-height:44px/);
 // Every rule for something you tap (buttons, tiles, steppers, fields) keeps its px sizes at 44px or more.
 for(const m of css.matchAll(/([^{}]+)\{([^}]*)\}/g)){
  const sel=m[1],body=m[2];
  if(!/button|ck-tile|ck-service|ck-cat|ck-exit|ck-primary|ck-secondary|ck-step|input|select/.test(sel))continue;
  for(const d of body.matchAll(/(?:^|;)(min-height|height|width):(\d+)px/g))assert.ok(Number(d[2])>=44,sel.trim()+' '+d[1]+' '+d[2]+'px ≥ 44px');
 }
 assert.ok(!/font-family/.test(css),'no separate café font');
 // Button and label text in the kiosk must not collide with existing role locators.
 for(const bad of ['افزودن ','ضبط','تأیید و ارسال'])assert.ok(!src.includes(bad),'kiosk text must not contain «'+bad+'»');
});

test('kiosk wiring: loaded before business-operations, precached, syntax-checked, mounted next to the KDS, uses the shared submit lock and refreshes before submit',()=>{
 const boot=read('vault-bootstrap.js');
 const iCore=boot.indexOf("loadScript('./cafe-kiosk-core.js')"),iUi=boot.indexOf("loadScript('./cafe-kiosk.js')"),iOps=boot.indexOf("loadScript('./business-operations.js')");
 assert.ok(iCore>0&&iUi>iCore&&iOps>iUi,'kiosk core, then kiosk UI, then business-operations');
 const sw=read('sw.js');
 assert.ok(sw.includes("'./cafe-kiosk-core.js'")&&sw.includes("'./cafe-kiosk.js'"),'precached');
 const pkg=JSON.parse(read('package.json'));
 assert.ok(pkg.scripts['test:syntax'].includes('node --check cafe-kiosk-core.js')&&pkg.scripts['test:syntax'].includes('node --check cafe-kiosk.js'));
 const ops=read('business-operations.js');
 assert.match(ops,/window\.HesabyarCafeKiosk;if\(KI\)section\.__cafeKiosk=KI\.mount\(\{api,section,notify,run\}\)/);
 const ui=read('cafe-kiosk.js');
 assert.ok(ui.includes('CC.createSubmitLock()')&&ui.includes('lock.run([btn]'),'kiosk submit uses the shared submit lock');
 const iRefresh=ui.indexOf('api.refreshFromVault()'),iSubmit=ui.indexOf('api.submitRestaurantKioskOrder(');
 assert.ok(iRefresh>0&&iSubmit>iRefresh,'refreshFromVault runs before the kiosk submit');
 assert.ok(ui.includes('ctx.run||'),'submit goes through run(), which flushes the vault');
 assert.ok(ui.includes("api.verifyRestaurantManagerPin(managerId,pin)"),'exit checks the manager PIN');
 assert.ok(ui.includes("'hesabyar:restaurant-render'"),'re-reads the menu after a cross-tab refresh');
 const bo=read('restaurant-backoffice-ui.js');
 assert.ok(bo.includes("'rbKioskPanel','orders'")&&/orders:\/[^/]*کیوسک سفارش/.test(bo),'settings panel is routed to orders and matched');
 assert.ok(bo.includes("'rbKioskForm'"),'kiosk settings form uses the back-office submit lock');
 assert.ok(bo.includes("'کیوسک، شماره '+faDigits(q.queueNumber)+'، '"),'pending list names kiosk rows by queue number and service');
});
