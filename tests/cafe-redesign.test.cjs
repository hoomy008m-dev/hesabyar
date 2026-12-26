'use strict';
/* بازطراحی کافه فاز ۰ و ۱: توکن‌ها و کنتراست، فونت و آیکن آفلاین، ارقام فارسی، برچسب وضعیت‌ها، پنج مقصد،
 * دسترسی صفحه‌ها بر اساس نقش، خلاصه امروز و سود واقعی امروز. */
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'..');
const read=f=>fs.readFileSync(path.join(root,f),'utf8');
const CC=require('../cafe-core.js');
const ICONS=require('../cafe-icons.js');

function tokens(css,selector){
 const start=css.indexOf(selector+'{');assert.ok(start>=0,'token block '+selector);
 const body=css.slice(start+selector.length+1,css.indexOf('\n}',start));
 const out={};for(const m of body.matchAll(/--([a-z0-9-]+):([^;]+);/g))out[m[1]]=m[2].trim();return out;
}
const css=read('cafe-tokens.css');
const light=tokens(css,'html[data-hesabyar-industry="restaurant"]');
const dark={...light,...tokens(css,'html[data-hesabyar-industry="restaurant"][data-cafe-theme="dark"]')};

test('design tokens v3: finosa-inspired palette values from the approved design and WCAG contrast in light and dark themes',()=>{
 assert.equal(light.bg,'#f2f5f9');assert.equal(light.surface,'#ffffff');assert.equal(light.line,'#e3e8ef');assert.equal(light.text,'#162137');
 assert.equal(light.icon,'#2563eb');assert.equal(light['icon-tile'],'#eaf0fe');assert.equal(light.primary,'#1d4ed8');assert.equal(light.navy,'#0b1a3f');assert.equal(light['r-lg'],'16px');
 assert.equal(light.tap,'48px');assert.equal(light['tap-min'],'44px');assert.equal(light['t-xs'],'12px','smallest type step is 12px');
 for(const [name,t] of [['light',light],['dark',dark]]){
  for(const [fg,bg] of [['text','bg'],['text','surface'],['text-2','surface'],['text-2','bg'],['text-3','surface'],['brand-strong','brand-soft'],['on-primary','primary'],['ok','ok-soft'],['warn','warn-soft'],['danger','danger-soft'],['st-res','st-res-soft']])
   assert.ok(CC.contrastRatio(t[fg],t[bg])>=4.5,name+': '+fg+' on '+bg+' = '+CC.contrastRatio(t[fg],t[bg]));
  for(const [fg,bg] of [['icon','surface'],['icon','icon-tile'],['line-field','surface']])
   assert.ok(CC.contrastRatio(t[fg],t[bg])>=3,name+': '+fg+' on '+bg+' = '+CC.contrastRatio(t[fg],t[bg]));
 }
 // متن روی نوار کناری سرمه‌ای و کارت گرادیان
 assert.ok(CC.contrastRatio(light['navy-text'],light.navy)>=4.5);assert.ok(CC.contrastRatio(light['navy-section'],light.navy)>=4.5);assert.ok(CC.contrastRatio(light['navy-icon'],light.navy)>=3);
 assert.ok(CC.contrastRatio('#ffffff','#1e4798')>=4.5);assert.ok(CC.contrastRatio(light['hero-label'],'#1e4798')>=4.5);
 assert.ok(CC.contrastRatio(light.mint,'#1e4798')>=4.5,'mint trend text on the hero end colour');
 assert.equal(CC.contrastRatio('#000000','#ffffff'),21);
});

test('the café theme is scoped to restaurant mode, has light and dark variants and follows the system preference by default',()=>{
 assert.ok(!/(^|\n)\s*:root\s*\{/.test(css),'no global :root override: the general accounting theme stays untouched');
 assert.ok(css.includes('[data-cafe-theme="dark"]'));assert.ok(/color-scheme:dark/.test(css)&&/color-scheme:light/.test(css));
 const shell=read('cafe-shell.js');
 assert.ok(shell.includes("prefers-color-scheme: dark"));assert.ok(shell.includes("pref==='system'"));
 assert.ok(!shell.includes("'hesabyar_"+"cafe"),'theme preference key is not a vault-managed hesabyar_ key');
 assert.match(shell,/const THEME_KEY='hy\.cafe\.theme'/);
});

test('fonts and icons are bundled for offline use: Vazirmatn + Persian-digit face, Tabler subset, licences, precached by the service worker',()=>{
 for(const f of ['fonts/Vazirmatn-wght.woff2','fonts/HesabyarDigits-wght.woff2','fonts/OFL.txt','icons/TABLER-ICONS-LICENSE.txt']){assert.ok(fs.existsSync(path.join(root,f)),f)}
 for(const f of ['fonts/Vazirmatn-wght.woff2','fonts/HesabyarDigits-wght.woff2'])assert.equal(fs.readFileSync(path.join(root,f)).subarray(0,4).toString('latin1'),'wOF2',f+' is woff2');
 assert.ok(fs.statSync(path.join(root,'fonts/HesabyarDigits-wght.woff2')).size<12000,'digit face is a tiny subset');
 assert.match(read('fonts/OFL.txt'),/SIL OPEN FONT LICENSE Version 1\.1/);assert.match(read('icons/TABLER-ICONS-LICENSE.txt'),/MIT License/);
 assert.ok(!/url\(["']?https?:/i.test(css),'no CDN fonts');
 assert.match(css,/font-family:"HesabyarDigits";src:url\("\.\/fonts\/HesabyarDigits-wght\.woff2"\)[^}]*unicode-range:U\+0030-0039,U\+00B7/);
 const sw=read('sw.js');
 for(const f of ['./cafe-core.js','./cafe-icons.js','./cafe-shell.js','./cafe-tokens.css','./fonts/Vazirmatn-wght.woff2','./fonts/HesabyarDigits-wght.woff2'])assert.ok(sw.includes("'"+f+"'"),f+' precached');
 assert.match(sw,/const C='hesabyar-pwa-v229';/);
 const boot=read('vault-bootstrap.js');const bo=boot.indexOf("loadScript('./business-operations.js')");
 assert.ok(boot.indexOf("loadScript('./cafe-core.js')")>0&&boot.indexOf("loadScript('./cafe-core.js')")<bo);
 assert.ok(boot.indexOf("loadScript('./cafe-icons.js')")>0&&boot.indexOf("loadScript('./cafe-icons.js')")<bo);
 assert.ok(boot.indexOf("loadScript('./cafe-shell.js')")>boot.indexOf("loadScript('./industry-mode.js')"));
 assert.ok(read('index.html').includes('<link rel="stylesheet" href="./cafe-tokens.css">'));
 for(const n of ['home','tables','pos','kitchen','more','search','moon','sun','lock','wallet','users'])assert.ok(ICONS.has(n),'icon '+n);
 assert.match(ICONS.markup('home'),/^<svg viewBox="0 0 24 24"[^>]*stroke="currentColor"[^>]*aria-hidden="true"/);
 assert.match(read('cafe-icons.js'),/Tabler Icons[^\n]*MIT License/);
});

test('Persian digits: numbers, money, Jalali dates and 24h times; separators never sit next to digits as a middle dot',()=>{
 assert.equal(CC.faDigits('R-0012 و ٣'),'R-۰۰۱۲ و ۳');assert.equal(CC.latinDigits('۱۴۰۵/۱۰/۰۵'),'1405/10/05');
 assert.equal(CC.formatNumber(3165000),'۳٬۱۶۵٬۰۰۰');assert.equal(CC.formatNumber(-846300),'−۸۴۶٬۳۰۰');assert.equal(CC.formatNumber(0),'۰');
 assert.equal(CC.formatMoney(12000),'۱۲٬۰۰۰ تومان');
 assert.equal(CC.formatJalali('1405/1/5'),'۱۴۰۵/۰۱/۰۵');assert.equal(CC.formatJalaliLong('1405/10/05'),'۵ دی ۱۴۰۵');
 assert.equal(CC.formatTime(new Date(2026,11,26,20,5)),'۲۰:۰۵');
 assert.equal(CC.SEPARATOR,' | ');assert.ok(!/[0-9۰-۹] ?· ?[0-9۰-۹]/.test(CC.formatJalaliLong('1405/10/05')+CC.SEPARATOR+CC.formatNumber(3)));
 assert.ok(!read('cafe-shell.js').includes("' · '"),'the café shell never joins values with a middle dot');
});

test('every order, ticket, table, reservation and dispatch status shown in the café has a Persian label',()=>{
 for(const s of ['open','sent_to_kitchen','queued','preparing','ready','served','settled','cancelled','merged','exception','available','occupied','reserved','booked','pending','confirmed','seated','delivered','assigned','failed'])
  assert.match(CC.statusLabel(s),/^[\u0600-\u06FF\u200c ]+$/,s+' → '+CC.statusLabel(s));
 assert.equal(CC.statusLabel('ready'),'آماده');assert.equal(CC.statusTone('ready'),'ok');assert.equal(CC.statusLabel('something-new'),'something-new','unknown status passes through instead of disappearing');
 const bo=read('business-operations.js');
 assert.ok(!bo.includes("' · وضعیت: '+order.status+' ('"),'order card no longer prints the English status code');
 assert.ok(bo.includes("' · وضعیت: '+(statusFa[ticket.status]||ticket.status)"),'kitchen list prints the Persian status');
});

test('five destinations and the management hub map every workspace page',()=>{
 assert.deepEqual(CC.DESTINATIONS.map(d=>d.label),['امروز','میزها','سفارش','آشپزخانه','مدیریت']);
 assert.deepEqual(CC.DESTINATIONS.map(d=>d.page),['home','floor','orders','kitchen','manage']);
 for(const p of ['menu','stock','customers','club','people','reports','setup','other']){assert.equal(CC.destinationForPage(p),'manage',p);assert.ok(CC.MANAGE_PAGES.some(m=>m.page===p),p+' in hub')}
 assert.equal(CC.destinationForPage('kitchen'),'kitchen');assert.equal(CC.destinationForPage('home'),'today');
});

test('role-scoped pages after PIN sign-in: cook sees only the kitchen, waiter tables and orders, manager and single-user see everything',()=>{
 assert.equal(CC.allowedPages('cook',false),null,'no manager PIN → single-user mode shows everything');
 assert.equal(CC.allowedPages(null,true),null,'signed out: nothing is hidden (sensitive actions stay PIN-gated)');
 assert.equal(CC.allowedPages('manager',true),null);
 assert.deepEqual(CC.allowedPages('cook',true),['kitchen']);
 assert.deepEqual(CC.visibleDestinations('cook',true),['kitchen']);
 assert.equal(CC.homePageFor('cook',true),'kitchen');
 assert.ok(!CC.canSeePage('reports','waiter',true));assert.ok(CC.canSeePage('orders','waiter',true));assert.ok(CC.canSeePage('floor','waiter',true));
 assert.deepEqual(CC.visibleDestinations('waiter',true),['today','tables','order']);
 assert.equal(CC.homePageFor('waiter',true),'floor');
 assert.deepEqual(CC.visibleDestinations('barista',true),['order','kitchen']);
 assert.ok(CC.canSeePage('people','cashier',true),'cashier reaches cash shift');assert.ok(CC.visibleDestinations('cashier',true).includes('manage'));assert.ok(!CC.canSeePage('reports','cashier',true));
 assert.deepEqual(CC.allowedPages('stranger',true),['orders'],'unknown role gets the least');
 assert.equal(CC.visibleDestinations('manager',true).length,5);
});

const snap={tables:[{id:'t1',status:'occupied'},{id:'t2',status:'available'},{id:'t3',status:'available',active:false}],
 orders:[
  {id:'a',number:'R-1',status:'settled',serviceType:'takeaway',settlement:{businessDate:'1405/10/05',total:50000,tax:5000,foodCost:12000,payments:[{cashCode:'1001',amount:30000},{cashCode:'1177',amount:20000,method:'card2card'}]}},
  {id:'b',number:'R-2',status:'settled',serviceType:'dine_in',settlement:{businessDate:'2026-12-26',total:30000,tax:0,foodCost:8000,payments:[{cashCode:'1001',amount:30000}]}},
  {id:'c',number:'R-3',status:'settled',serviceType:'dine_in',settlement:{businessDate:'1405/10/04',total:99000,tax:0,foodCost:1,payments:[]}},
  {id:'d',number:'R-4',status:'preparing',serviceType:'dine_in',tableName:'میز ۳',covers:4},
  {id:'e',number:'R-5',status:'open',serviceType:'takeaway'}],
 tickets:[{status:'queued',createdAt:'2026-12-26T10:00:00Z'},{status:'preparing',createdAt:'2026-12-26T10:25:00Z'},{status:'ready',createdAt:'2026-12-26T09:00:00Z'}]};

test('Today summary: sales, invoices, average, cash, open orders, tables and late kitchen tickets for today only (Jalali or ISO business date)',()=>{
 const s=CC.todaySummary(snap,{today:'۱۴۰۵/۱۰/۰۵',todayIso:'2026-12-26',now:Date.parse('2026-12-26T10:30:00Z'),lateMinutes:15});
 assert.equal(s.sales,80000);assert.equal(s.invoiceCount,2);assert.equal(s.average,40000);assert.equal(s.cash,60000,'card-to-card is not counted as cash');
 assert.equal(s.openOrders,2);assert.equal(s.takeawayOpen,1);assert.equal(s.occupiedTables,1);assert.equal(s.totalTables,2);
 assert.equal(s.kitchenActive,2);assert.equal(s.lateTickets,1);assert.equal(s.activeOrders[0].number,'R-5');
});

test('real profit today = net sales − food cost − today\'s expense vouchers (not COGS or payroll) − payroll share (monthly base ÷ 30)',()=>{
 const chartAccounts=[{code:'5001',type:'expense'},{code:'5101',type:'expense'},{code:'5102',type:'expense'},{code:'5104',type:'expense'},{code:'4001',type:'revenue'},{code:'1001',type:'asset'}];
 const journalEntries=[
  {date:'2026-12-26',lines:[{accountCode:'5001',debit:7000,credit:0},{accountCode:'1001',debit:0,credit:7000}]},
  {date:'2026-12-26',lines:[{accountCode:'5104',debit:900,credit:0},{accountCode:'1001',debit:0,credit:900}]},
  {date:'2026-12-26',lines:[{accountCode:'5102',debit:20000,credit:0},{accountCode:'1001',debit:0,credit:20000}]},
  {date:'2026-12-26',lines:[{accountCode:'5101',debit:50000,credit:0},{accountCode:'1001',debit:0,credit:50000}]},
  {date:'2026-12-25',lines:[{accountCode:'5001',debit:111,credit:0},{accountCode:'1001',debit:0,credit:111}]}];
 const employees=[{baseSalary:30000000},{baseSalary:15000000},{baseSalary:99999999,active:false}];
 const p=CC.realProfitToday({today:'1405/10/05',todayIso:'2026-12-26',orders:snap.orders,journalEntries,chartAccounts,employees});
 assert.equal(p.netSales,75000);assert.equal(p.foodCost,20000);assert.equal(p.expenses,7900);assert.equal(p.payroll,1500000);assert.equal(p.monthlyPayroll,45000000);
 assert.equal(p.profit,75000-20000-7900-1500000);assert.equal(p.orderCount,2);
 assert.equal(CC.realProfitToday({}).profit,0,'empty inputs are safe');
});

test('customer rows for the management hub: visits, spend, last visit and loyalty points, newest first',()=>{
 const rows=CC.customerRows([{id:'p1',name:'سارا',type:'customer',phone:'0912'},{id:'p2',name:'تامین',type:'supplier'},{id:'p3',name:'رضا',type:'both'}],
  [{partyId:'p1',status:'settled',settlement:{businessDate:'1405/10/01',total:10000}},{partyId:'p1',status:'settled',settlement:{businessDate:'1405/10/05',total:5000}},{partyId:'p3',status:'open'}],id=>id==='p1'?40:0);
 assert.deepEqual(rows.map(r=>r.name),['سارا','رضا']);
 assert.deepEqual(rows[0],{id:'p1',name:'سارا',phone:'0912',visits:2,spend:15000,lastVisit:'1405/10/05',points:40});
});

test('accessibility floor in café CSS: controls at least 44px, text at least 12px, stock page cannot scroll sideways',()=>{
 assert.match(css,/#restaurantSection button\{min-height:var\(--tap-min\)!important/);
 assert.match(css,/#restaurantSection :is\(input:not\(\[type=checkbox\]\)[^{]*\{min-height:var\(--tap-min\)!important/);
 assert.match(css,/:is\(\.hint,\.tx-meta,\.sub,small,\.summary-caption\)\{[^}]*font-size:max\(12px/);
 assert.match(css,/#restaurantSection\{min-width:0;max-width:100%;overflow-x:clip/);
 assert.match(css,/\.panel table\{display:block;max-width:100%;overflow-x:auto\}/);
 for(const m of css.matchAll(/font-size:(\d+(?:\.\d+)?)px/g))assert.ok(Number(m[1])>=12,'font-size '+m[1]+'px is below 12px');
});
