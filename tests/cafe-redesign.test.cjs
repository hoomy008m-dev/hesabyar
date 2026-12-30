'use strict';
/* بازطراحی کافه فاز ۰ و ۱: توکن‌ها روی تم اصلی و کنتراست، آیکن آفلاین، ارقام فارسی، برچسب وضعیت‌ها، پنج مقصد،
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
const cafe=tokens(css,'html[data-hesabyar-industry="restaurant"]');
// تم اصلی برنامه: آخرین بلوک :root در index.html (hesabyar-finosa-visual) که مالک ظاهر برنامه است
const indexHtml=read('index.html');
const mainBlock=indexHtml.slice(indexHtml.indexOf('<style id="hesabyar-finosa-visual">'));
const mainVars=tokens(mainBlock,':root');
const resolve=v=>{let x=String(v||'');for(let i=0;i<5;i++){const m=x.match(/^var\(--([a-z0-9-]+)\)$/);if(!m)break;x=cafe[m[1]]!==undefined?cafe[m[1]]:mainVars[m[1]]}return x};
const t=new Proxy({},{get:(_,k)=>resolve(cafe[k]!==undefined?cafe[k]:'var(--'+k+')')});

test('café colour tokens are aliases of the main theme variables and keep WCAG contrast on the main theme',()=>{
 assert.ok(indexHtml.indexOf('<style id="hesabyar-finosa-visual">')>0,'main theme block is present');
 assert.equal(mainVars.bg,'#061d3b');assert.equal(mainVars.panel,'#0b2b52');assert.equal(mainVars.text,'#f4f8ff');assert.equal(mainVars.gold,'#eab4d1');
 assert.equal(cafe.surface,'var(--panel)');assert.equal(cafe['surface-2'],'var(--panel2)');assert.equal(cafe['text-2'],'var(--muted)');
 assert.equal(cafe.brand,'var(--gold)');assert.equal(cafe.primary,'var(--gold)');assert.equal(cafe.icon,'var(--gold)');
 assert.equal(cafe.ok,'var(--green)');assert.equal(cafe.danger,'var(--red)');
 for(const k of ['bg','panel','panel2','text','muted','line','gold','gold-bright','green','red','focus'])assert.equal(cafe[k],undefined,'café block must not redefine the main theme variable --'+k);
 assert.equal(cafe['r-lg'],'16px');assert.equal(cafe.tap,'48px');assert.equal(cafe['tap-min'],'44px');assert.equal(cafe['t-xs'],'12px','smallest type step is 12px');
 for(const [fg,bg] of [['text','bg'],['text','surface'],['text-2','surface'],['text-2','bg'],['text-2','surface-2'],['text-3','surface'],['brand-strong','brand-soft'],['on-primary','primary'],['ok','ok-soft'],['warn','warn-soft'],['danger','danger-soft'],['st-res','st-res-soft'],['info','info-soft']])
  assert.ok(CC.contrastRatio(t[fg],t[bg])>=4.5,fg+' on '+bg+' = '+CC.contrastRatio(t[fg],t[bg]));
 for(const [fg,bg] of [['icon','surface'],['icon','icon-tile']])
  assert.ok(CC.contrastRatio(t[fg],t[bg])>=3,fg+' on '+bg+' = '+CC.contrastRatio(t[fg],t[bg]));
 // متن روی ستون کناری کافه (همان رنگ کشوی منوی تم اصلی)
 assert.equal(t.navy,'#08264a');assert.ok(indexHtml.includes('.drawer{background:#08264a!important'),'rail colour is the main drawer colour');
 assert.ok(CC.contrastRatio(t['navy-text'],t.navy)>=4.5);assert.ok(CC.contrastRatio(t['navy-section'],t.navy)>=4.5);assert.ok(CC.contrastRatio(t['navy-icon'],t.navy)>=3);
 assert.equal(CC.contrastRatio('#000000','#ffffff'),21);
});

test('the café shell keeps the main theme: scoped to restaurant mode, no own palette, fonts or light/dark switch',()=>{
 assert.ok(!/(^|\n)\s*:root\s*\{/.test(css),'no global :root override: the general accounting theme stays untouched');
 assert.ok(!css.includes('data-cafe-theme'),'no separate café dark theme');assert.ok(!/color-scheme:/.test(css),'colour scheme comes from the main theme');
 assert.ok(!/@font-face/.test(css)&&!/font-family:(?!inherit)/.test(css),'no café font: the main theme font stack applies');
 assert.ok(!/(^|[\s,}])body\{[^}]*background/.test(css)&&!/\]\s*body\{[^}]*background/.test(css),'body background is the main theme');
 assert.ok(!/\.top\{[^}]*background/.test(css)&&!/\.drawer\{[^}]*background/.test(css)&&!/\.nav-link[^{]*\{[^}]*background/.test(css),'top bar, drawer and drawer links keep the main look');
 assert.ok(!/#restaurantSection :is\(\.panel,\.card,\.metric\)\{[^}]*background/.test(css),'existing panels keep the main surfaces');
 for(const m of css.matchAll(/#([0-9a-fA-F]{6})\b/g))assert.ok(['08264a','102b50','f2c4dc','e8a9ca','f5cde2','f7d8e8','123b68','254c75','dceaff','f0bfd8','12463f','4a2338','f0b44c','3a2c12','c4b5fd','2a2140'].includes(m[1].toLowerCase()),'colour #'+m[1]+' is not from the main theme or the documented café status additions');
 const shell=read('cafe-shell.js');
 assert.ok(!/THEME_KEY|cafeThemeToggle|cafeThemeChoice|prefers-color-scheme|cafeTheme/.test(shell),'no café theme switch');
 assert.ok(!shell.includes("'hesabyar_"+"cafe"),'no vault-managed café keys');
});

test('icons are bundled for offline use (Tabler subset, licence), café files precached by the service worker, no extra font download',()=>{
 assert.ok(fs.existsSync(path.join(root,'icons/TABLER-ICONS-LICENSE.txt')));
 assert.match(read('icons/TABLER-ICONS-LICENSE.txt'),/MIT License/);
 assert.ok(!/url\(["']?https?:/i.test(css),'no CDN assets');
 const sw=read('sw.js');
 for(const f of ['./cafe-core.js','./cafe-icons.js','./cafe-shell.js','./cafe-tokens.css'])assert.ok(sw.includes("'"+f+"'"),f+' precached');
 assert.ok(!sw.includes('.woff2'),'the café adds no font files to the precache');
 assert.match(sw,/const C='hesabyar-pwa-v235';/);
 const boot=read('vault-bootstrap.js');const bo=boot.indexOf("loadScript('./business-operations.js')");
 assert.ok(boot.indexOf("loadScript('./cafe-core.js')")>0&&boot.indexOf("loadScript('./cafe-core.js')")<bo);
 assert.ok(boot.indexOf("loadScript('./cafe-icons.js')")>0&&boot.indexOf("loadScript('./cafe-icons.js')")<bo);
 assert.ok(boot.indexOf("loadScript('./cafe-shell.js')")>boot.indexOf("loadScript('./industry-mode.js')"));
 assert.ok(indexHtml.includes('<link rel="stylesheet" href="./cafe-tokens.css">'));
 assert.ok(indexHtml.indexOf('<link rel="stylesheet" href="./cafe-tokens.css">')<indexHtml.indexOf('<style id="hesabyar-finosa-visual">'),'main theme block comes after the café sheet and wins any tie');
 for(const n of ['home','tables','pos','kitchen','more','search','lock','wallet','users'])assert.ok(ICONS.has(n),'icon '+n);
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
