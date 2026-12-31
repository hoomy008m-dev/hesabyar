'use strict';
/* ورود از اکسل/CSV: تجزیه CSV و XLSX بدون کتابخانه، یکسان‌سازی ارقام و حروف، تشخیص تکراری، ثبت اتمی و تکرارناپذیر،
 * سند افتتاحیه متوازن موجودی اول دوره و رد دسترسی غیرمدیر وقتی PIN مدیر تعریف شده است. */
const test=require('node:test');
const assert=require('node:assert/strict');
global.window={HesabyarVault:{flush:async()=>{},assertCurrent:async()=>true},alert:()=>{}};
const storage=new Map(),session=new Map();
global.localStorage={getItem(k){return storage.has(k)?storage.get(k):null},setItem(k,v){storage.set(k,String(v))},removeItem(k){storage.delete(k)}};
global.sessionStorage={getItem(k){return session.has(k)?session.get(k):null},setItem(k,v){session.set(k,String(v))},removeItem(k){session.delete(k)}};
global.document={readyState:'loading',addEventListener(){}};
Object.defineProperty(globalThis,'navigator',{value:{locks:{request:async(name,opts,fn)=>fn()}},configurable:true,writable:true});
global.chartAccounts=[{code:'1001',name:'صندوق',type:'asset'},{code:'1002',name:'بانک',type:'asset'},{code:'1101',name:'دریافتنی',type:'asset'},{code:'2001',name:'پرداختنی عمومی',type:'liability'},{code:'2002',name:'پرداختنی تجاری',type:'liability'},{code:'2101',name:'تسهیلات و وام',type:'liability'},{code:'3001',name:'سرمایه',type:'equity'},{code:'4001',name:'فروش',type:'revenue'},{code:'4101',name:'سایر درآمدها',type:'revenue'},{code:'5001',name:'هزینه',type:'expense'}];
global.journalEntries=[];
global.syncAccountingSources=()=>true;
global.todayJalali=()=>'1405/09/24';
global.jalaliToIso=s=>/^1405\/09\/(\d\d)$/.test(String(s))?'2026-12-'+String(Number(String(s).slice(-2))-9).padStart(2,'0'):null;
global.todayIso=()=>'2026-12-15';
global.fmt=n=>String(n);
global.alert=()=>{};
global.window.HesabyarMoney=require('../domain/money.js');
global.window.HesabyarRetailShifts=require('../retail-shifts.js');
const I=require('../data-import.js');
require('../restaurant-core.js');require('../restaurant-ops.js');require('../restaurant-escpos.js');require('../restaurant-plus.js');require('../restaurant-loyalty.js');
global.window.HesabyarRestaurantDispatch=require('../restaurant-dispatch.js');
require('../restaurant-backoffice.js');
require('../business-operations.js');
const api=global.window.HesabyarBusiness;
const balanced=()=>{for(const v of global.journalEntries){const d=v.lines.reduce((n,l)=>n+Number(l.debit||0),0),c=v.lines.reduce((n,l)=>n+Number(l.credit||0),0);assert.equal(d,c,'voucher '+v.sourceKey+' is balanced')}};
const bal=code=>global.journalEntries.reduce((n,v)=>n+(v.lines||[]).filter(l=>String(l.accountCode)===code).reduce((m,l)=>m+Number(l.debit||0)-Number(l.credit||0),0),0);
const goods=()=>JSON.parse(localStorage.getItem('hesabyar_business_goods_v1')||'[]');
const parties=()=>JSON.parse(localStorage.getItem('hesabyar_business_parties_v1')||'[]');
const stockRows=()=>JSON.parse(localStorage.getItem('hesabyar_business_stock_ledger_v1')||'[]');

/* zip ساده (stored یا deflate) فقط برای ساخت فایل نمونه XLSX در آزمون. */
function crc32(bytes){let c,crc=0xFFFFFFFF;for(let n=0;n<bytes.length;n++){c=(crc^bytes[n])&0xFF;for(let k=0;k<8;k++)c=c&1?0xEDB88320^(c>>>1):c>>>1;crc=(crc>>>8)^c}return (crc^0xFFFFFFFF)>>>0}
async function deflateRaw(bytes){const s=new Blob([bytes]).stream().pipeThrough(new CompressionStream('deflate-raw'));return new Uint8Array(await new Response(s).arrayBuffer())}
async function makeZip(files,{deflate=true}={}){
 const enc=new TextEncoder(),parts=[],central=[];let offset=0;
 for(const [name,text] of files){
  const raw=enc.encode(text),nameBytes=enc.encode(name),data=deflate?await deflateRaw(raw):raw,crc=crc32(raw),method=deflate?8:0;
  const local=Buffer.alloc(30);local.writeUInt32LE(0x04034b50,0);local.writeUInt16LE(20,4);local.writeUInt16LE(0x0800,6);local.writeUInt16LE(method,8);local.writeUInt32LE(crc,14);local.writeUInt32LE(data.length,18);local.writeUInt32LE(raw.length,22);local.writeUInt16LE(nameBytes.length,26);
  parts.push(local,Buffer.from(nameBytes),Buffer.from(data));
  const cd=Buffer.alloc(46);cd.writeUInt32LE(0x02014b50,0);cd.writeUInt16LE(20,4);cd.writeUInt16LE(20,6);cd.writeUInt16LE(0x0800,8);cd.writeUInt16LE(method,10);cd.writeUInt32LE(crc,16);cd.writeUInt32LE(data.length,20);cd.writeUInt32LE(raw.length,24);cd.writeUInt16LE(nameBytes.length,28);cd.writeUInt32LE(offset,42);
  central.push(cd,Buffer.from(nameBytes));offset+=30+nameBytes.length+data.length;
 }
 const cdBuf=Buffer.concat(central),end=Buffer.alloc(22);end.writeUInt32LE(0x06054b50,0);end.writeUInt16LE(files.length,8);end.writeUInt16LE(files.length,10);end.writeUInt32LE(cdBuf.length,12);end.writeUInt32LE(offset,16);
 return new Uint8Array(Buffer.concat([...parts,cdBuf,end]));
}
const xlsxFiles=(sheetXml,shared)=>[
 ['[Content_Types].xml','<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"/>'],
 ['xl/workbook.xml','<?xml version="1.0"?><workbook xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="منو" sheetId="1" r:id="rId7"/></sheets></workbook>'],
 ['xl/_rels/workbook.xml.rels','<?xml version="1.0"?><Relationships><Relationship Id="rId7" Type="worksheet" Target="worksheets/data.xml"/></Relationships>'],
 ['xl/sharedStrings.xml','<?xml version="1.0"?><sst count="'+shared.length+'">'+shared.map(s=>s.startsWith('<')?'<si>'+s+'</si>':'<si><t xml:space="preserve">'+s+'</t></si>').join('')+'</sst>'],
 ['xl/worksheets/data.xml',sheetXml]
];

test('CSV parser handles BOM, quotes, escaped quotes, newlines in cells, CRLF and semicolon delimiter',()=>{
 const rows=I.parseCsv('\uFEFFنام,قیمت,توضیح\r\n"کیک ""ویژه""",۱۲۰٬۰۰۰,"خط اول\nخط دوم"\r\nچای,"5,000",\r\n');
 assert.deepEqual(rows,[['نام','قیمت','توضیح'],['کیک "ویژه"','۱۲۰٬۰۰۰','خط اول\nخط دوم'],['چای','5,000','']]);
 assert.deepEqual(I.parseCsv('a;b\n1;"x;y"'),[['a','b'],['1','x;y']]);
 assert.deepEqual(I.parseCsv('a\tb\n1\t2'),[['a','b'],['1','2']]);
 assert.deepEqual(I.parseCsv('a,b\n"",x\n'),[['a','b'],['','x']]);
 assert.throws(()=>I.parseCsv('a,b\n"open,1'),/نقل‌قول/);
 const csv=I.toCsv([['نام','note'],['a,b','x"y'],['خط\nدوم','']]);
 assert.equal(csv.charCodeAt(0),0xFEFF,'template/export starts with a UTF-8 BOM so Excel opens Persian text');
 assert.deepEqual(I.parseCsv(csv),[['نام','note'],['a,b','x"y'],['خط\nدوم','']],'round trip');
});

test('templates carry Persian headers with BOM and required markers; headers are matched loosely',()=>{
 for(const entity of Object.keys(I.ENTITIES)){const csv=I.templateCsv(entity);assert.equal(csv.charCodeAt(0),0xFEFF);const header=I.parseCsv(csv)[0];assert.ok(header.length>=4);assert.ok(header.some(h=>h.endsWith(' *')))}
 assert.deepEqual(I.parseCsv(I.templateCsv('menu'))[0],['نام قلم *','کد یا بارکد','دسته منو','قیمت فروش *','واحد','نرخ مالیات','ایستگاه']);
 const t=I.tableToRecords('menu',[[],['  نام قلم * ','قيمت فروش (تومان)','Code'],['لاته','۵۵۰۰۰','A1'],['','',''],['موکا','60000','']]);
 assert.deepEqual(t.fileErrors,[]);
 assert.deepEqual(t.records.map(r=>[r.name,r.price,r.code]),[['لاته','۵۵۰۰۰','A1'],['موکا','60000','']]);
 assert.deepEqual(t.lines,[3,5],'line numbers are spreadsheet rows, blank rows skipped');
 assert.match(I.tableToRecords('menu',[['نام'],['x']]).fileErrors.join(' '),/قیمت فروش/);
 const big=[['نام قلم','قیمت فروش'],...Array.from({length:5001},(_,i)=>['قلم '+i,'1000'])];
 assert.match(I.tableToRecords('menu',big).fileErrors.join(' '),/5001.*5000|سقف/);
});

test('normalization: Persian/Arabic digits, separators, Arabic ی/ک, phones and codes',()=>{
 assert.equal(I.normalizeText(' كيك  عربي\u200f '),'کیک عربی');
 assert.equal(I.toAsciiDigits('۱۲۳٤٥٦'),'123456');
 assert.equal(I.parseNumberText('۱۲۰٬۰۰۰'),120000);
 assert.equal(I.parseNumberText('1,250,000'),1250000);
 assert.equal(I.parseNumberText('٢٫٥'),2.5);
 assert.ok(Number.isNaN(I.parseNumberText('دوازده')));
 assert.equal(I.parseNumberText(''),null);
 assert.equal(I.normalizePhone('+98 912 123 4567'),'09121234567');
 assert.equal(I.normalizePhone('۰۹۱۲-۱۲۳-۴۵۶۷'),'09121234567');
 assert.equal(I.normalizePhone('9121234567'),'09121234567','Excel numeric cell dropped the leading zero');
 assert.equal(I.normalizePhone('00989121234567'),'09121234567');
 assert.equal(I.normalizePhone('abc'),null);
 assert.equal(I.normalizeCode(' ab-۱۲ '),'AB-12');
 const v=I.validateRecords('goods',[{name:'كاكائو',code:'',kind:'كالا',role:'مواد اولیه',unit:'',category:'',price:'۱۰٬۰۰۰',cost:'٨٠٠٠',taxRate:'۹٪',minStock:'۲٫۵'}]);
 assert.equal(v.rows[0].status,'new');
 assert.deepEqual({name:v.rows[0].values.name,kind:v.rows[0].values.kind,role:v.rows[0].values.role,price:v.rows[0].values.price,cost:v.rows[0].values.cost,taxRate:v.rows[0].values.taxRate,minStock:v.rows[0].values.minStock},{name:'کاکائو',kind:'goods',role:'raw',price:10000,cost:8000,taxRate:9,minStock:2.5});
 const bad=I.validateRecords('menu',[{name:'',price:'12.5'},{name:'چای',price:'-1'},{name:'قهوه',price:'abc'},{name:'آب',price:'1000',taxRate:'120'}]);
 assert.deepEqual(bad.rows.map(r=>r.status),['error','error','error','error']);
 assert.match(bad.rows[0].errors.join(' '),/خالی/);assert.match(bad.rows[0].errors.join(' '),/صحیح/);
 assert.match(bad.rows[1].errors[0],/منفی/);assert.match(bad.rows[2].errors[0],/عدد نیست/);assert.match(bad.rows[3].errors[0],/۱۰۰/);
 assert.equal(I.validateRecords('customers',[{name:'علی',phone:'12'}]).rows[0].status,'error');
});

test('XLSX reader: deflated zip with shared strings, rich text, inline strings, sparse cells and numeric precision',async()=>{
 const shared=['نام قلم','قیمت فروش','دسته منو','<r><t>لاته </t></r><r><t>ویژه</t></r><rPh><t>x</t></rPh>','نوشیدنی &amp; گرم','كيك'];
 const sheet='<?xml version="1.0"?><worksheet><sheetData>'+
  '<row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1" t="s"><v>1</v></c><c r="D1" t="s"><v>2</v></c></row>'+
  '<row r="2"><c r="A2" t="s"><v>3</v></c><c r="B2"><v>55000</v></c><c r="D2" t="s"><v>4</v></c></row>'+
  '<row r="4"><c r="A4" t="s"><v>5</v></c><c r="B4"><v>12.300000000000001</v></c><c r="D4" t="inlineStr"><is><t>شیرینی</t></is></c></row>'+
  '</sheetData></worksheet>';
 const rows=await I.readXlsx(await makeZip(xlsxFiles(sheet,shared)));
 assert.deepEqual(rows,[['نام قلم','قیمت فروش','','دسته منو'],['لاته ویژه','55000','','نوشیدنی & گرم'],[],['كيك','12.3','','شیرینی']]);
 const stored=await I.readXlsx(await makeZip(xlsxFiles(sheet,shared),{deflate:false}));
 assert.deepEqual(stored,rows,'stored (method 0) entries are read too');
 const t=I.tableToRecords('menu',rows);
 assert.deepEqual(t.records.map(r=>[r.name,r.price,r.category]),[['لاته ویژه','55000','نوشیدنی & گرم'],['كيك','12.3','شیرینی']]);
 await assert.rejects(I.readXlsx(new TextEncoder().encode('name,price\nx,1')),/XLSX/);
 const noSheet=await makeZip([['xl/workbook.xml','<workbook/>']]);
 await assert.rejects(I.readXlsx(noSheet),/کاربرگ/);
});

test('dedupe by code/barcode, name (menu), phone and inside the file; skip vs update plan',()=>{
 const ctx={goods:[{id:'g1',name:'لاته',code:'L1',kind:'goods'},{id:'g2',name:'خدمت',code:'S1',kind:'service'}],menu:[{goodsId:'g1'}],parties:[{id:'p1',name:'سارا',type:'customer',phone:'09121112233'}],warehouses:[{id:'w1',name:'انبار اصلی',code:'W1'}],stock:[{goodsId:'g1',warehouseId:'w1',type:'opening'}],stations:[{id:'s1',name:'بار'}]};
 const m=I.validateRecords('menu',[{name:'لاته جدید',code:'l1',price:'1'},{name:'لاته',price:'2'},{name:'موکا',price:'3',station:'بار'},{name:'موکا',price:'4'},{name:'x2',code:'S1',price:'1'},{name:'اسپرسو',price:'1',station:'گریل'}],ctx);
 assert.deepEqual(m.rows.map(r=>r.status),['duplicate','duplicate','new','duplicate-file','error','error']);
 assert.equal(m.rows[0].matchId,'g1');assert.equal(m.rows[2].values.stationId,'s1');
 assert.match(m.rows[3].note,/ردیف 4/);assert.match(m.rows[5].errors[0],/گریل/);
 assert.deepEqual(m.counts,{total:6,new:1,duplicate:2,duplicateFile:1,error:2});
 const c=I.validateRecords('customers',[{name:'سارا ک',phone:'+989121112233'},{name:'رضا',phone:'09350000000'},{name:'رضا ۲',phone:'۰۹۳۵۰۰۰۰۰۰۰'},{name:'بی‌تلفن',phone:''}],ctx);
 assert.deepEqual(c.rows.map(r=>r.status),['duplicate','new','duplicate-file','new']);
 assert.match(c.rows[3].warnings[0],/تلفن/);
 const skip=I.planImport(c,'skip'),update=I.planImport(c,'update');
 assert.deepEqual([skip.create.length,skip.update.length,skip.skip.length],[2,0,2]);
 assert.deepEqual([update.create.length,update.update.length,update.skip.length],[2,1,1]);
 const o=I.validateRecords('opening',[{goodsCode:'L1',warehouse:'',quantity:'2'},{goodsCode:'S1',quantity:'1'},{goodsCode:'ZZ',quantity:'1'},{goodsCode:'L1',warehouse:'نامعلوم',quantity:'1'}],ctx);
 assert.deepEqual(o.rows.map(r=>r.status),['duplicate','error','error','error']);
 assert.equal(I.planImport(o,'update').update.length,0,'opening stock duplicates are never updated');
});

test('goods + menu import commits atomically, maps onto the restaurant menu and stations, and repeat requestId is a no-op',async()=>{
 const st=api.ensureRestaurantStations?api.ensureRestaurantStations():null;
 const stations=api.restaurantSnapshot().stations.filter(s=>s.active!==false);assert.ok(stations.length>=1,'default stations exist');
 const bar=stations.find(s=>s.name==='بار/کافه')||stations[0];
 const pre=I.previewFromTable('goods',[['نام کالا','کد یا بارکد','نوع','نقش','واحد','قیمت فروش','بهای تمام‌شده'],['شیر','M-۱','کالا','مواد اولیه','لیتر','0','30000'],['دانه قهوه','B-1','کالا','مواد اولیه','کیلوگرم','','900000'],['شیر تکراری','m-1','','','','','']],api.restaurantSnapshot&&{goods:goods(),parties:parties(),warehouses:[],menu:[],stations:[]});
 assert.deepEqual(pre.rows.map(r=>r.status),['new','new','duplicate-file']);
 const res=await api.importData('goods',pre.records,{requestId:'imp-goods-1'});
 assert.deepEqual([res.created,res.updated,res.skipped],[2,0,1]);
 const milk=goods().find(g=>g.code==='M-1');assert.ok(milk);assert.equal(milk.cost,30000);assert.equal(milk.stockAccount,'1301');assert.equal(milk.unit,'لیتر');
 const again=await api.importData('goods',pre.records,{requestId:'imp-goods-1'});
 assert.equal(again.replayed,true);assert.equal(goods().filter(g=>g.code==='M-1').length,1,'repeat click does not double-import');
 await assert.rejects(api.importData('goods',pre.records.slice(0,1),{requestId:'imp-goods-1'}),/شناسه درخواست/,'same requestId with other content is refused');
 const menuRows=[['نام قلم','کد یا بارکد','دسته منو','قیمت فروش','ایستگاه'],['لاته','LAT','نوشیدنی گرم','۸۵٬۰۰۰',bar.name],['کیک شکلاتی','','شیرینی','120000','']];
 const mp=api.previewDataImport('menu',menuRows);assert.deepEqual(mp.rows.map(r=>r.status),['new','new']);
 const mres=await api.importData('menu',mp.records,{requestId:'imp-menu-1'});
 assert.equal(mres.created,2);
 const menu=api.restaurantMenu();const latte=menu.find(m=>m.name==='لاته');
 assert.ok(latte);assert.equal(latte.category,'نوشیدنی گرم');assert.equal(latte.price,85000);
 const lg=goods().find(g=>g.id===latte.goodsId);assert.equal(lg.role,'finished');assert.equal(lg.stockAccount,'1302');assert.equal(lg.code,'LAT');
 assert.ok(api.restaurantSnapshot().stations.find(s=>s.id===bar.id).goodsIds.includes(latte.goodsId),'station from the file is assigned to the item');
 const up=api.previewDataImport('menu',[['نام قلم','کد یا بارکد','قیمت فروش','دسته منو'],['لاته بزرگ','lat','95000','قهوه'],['کیک شکلاتی','','130000','']]);
 assert.deepEqual(up.rows.map(r=>r.status),['duplicate','duplicate']);
 const skipped=await api.importData('menu',up.records,{requestId:'imp-menu-2',duplicates:'skip'});
 assert.deepEqual([skipped.created,skipped.updated,skipped.skipped],[0,0,2]);assert.equal(api.restaurantMenu().find(m=>m.goodsId===latte.goodsId).price,85000);
 const updated=await api.importData('menu',up.records,{requestId:'imp-menu-3',duplicates:'update'});
 assert.equal(updated.updated,2);
 const after=api.restaurantMenu().find(m=>m.goodsId===latte.goodsId);assert.equal(after.price,95000);assert.equal(after.name,'لاته بزرگ');assert.equal(after.category,'قهوه');
 assert.equal(api.restaurantMenu().filter(m=>m.name.startsWith('کیک شکلاتی')).length,1);
 assert.equal(global.journalEntries.length,0,'master data import posts no voucher');
});

test('failed persist rolls the whole batch back (business keys and restaurant menu)',async()=>{
 const goodsBefore=localStorage.getItem('hesabyar_business_goods_v1'),menuBefore=localStorage.getItem('hesabyar_restaurant_menu_v1'),menuCount=api.restaurantMenu().length;
 const flush=global.window.HesabyarVault.flush;let failures=0;global.window.HesabyarVault.flush=async()=>{if(failures++===0)throw Error('disk full')};
 try{await assert.rejects(api.importData('menu',[{name:'آیتم شکست',price:'1000'},{name:'آیتم دوم',price:'2000'}],{requestId:'imp-fail-1'}),/disk full/)}
 finally{global.window.HesabyarVault.flush=flush}
 assert.equal(localStorage.getItem('hesabyar_business_goods_v1'),goodsBefore);
 assert.equal(localStorage.getItem('hesabyar_restaurant_menu_v1'),menuBefore);
 assert.equal(api.restaurantMenu().length,menuCount);
 assert.ok(!goods().some(g=>g.name==='آیتم شکست'));
 const ok=await api.importData('menu',[{name:'آیتم شکست',price:'1000'}],{requestId:'imp-fail-1b'});assert.equal(ok.created,1,'a retry after the failure works');
 await assert.rejects(api.importData('menu',[{name:'x',price:'1'}],{requestId:'imp-bad'}),/ردیف.*خطا/,'rows with errors block the commit');
});

test('customers and suppliers: dedupe by phone, update merges role, skip leaves data untouched',async()=>{
 const before=parties().length;
 const r1=await api.importData('customers',[{name:'سارا',phone:'09121112233',address:'تهران'},{name:'رضا',phone:'۰۹۳۵۱۲۳۴۵۶۷'}],{requestId:'imp-cust-1'});
 assert.equal(r1.created,2);assert.equal(parties().length,before+2);
 const sara=parties().find(p=>p.phone==='09121112233');assert.equal(sara.type,'customer');
 const r2=await api.importData('suppliers',[{name:'سارا (تأمین)',phone:'+989121112233'},{name:'پخش لبنیات',phone:'02188888888'}],{requestId:'imp-sup-1'});
 assert.deepEqual([r2.created,r2.skipped],[1,1]);assert.equal(parties().find(p=>p.id===sara.id).type,'customer');
 const r3=await api.importData('suppliers',[{name:'سارا (تأمین)',phone:'+989121112233'}],{requestId:'imp-sup-2',duplicates:'update'});
 assert.equal(r3.updated,1);const merged=parties().find(p=>p.id===sara.id);assert.equal(merged.type,'both');assert.equal(merged.name,'سارا (تأمین)');assert.equal(merged.address,'تهران');
 assert.equal(parties().filter(p=>p.phone==='09121112233').length,1);
});

test('opening stock posts ONE balanced opening voucher (inventory vs 3001) and refuses to post twice',async()=>{
 const w=api.createWarehouse({name:'انبار مرکزی',code:'C1'}),w2=api.createWarehouse({name:'انبار کافه'});
 const cake=goods().find(g=>g.name==='کیک شکلاتی');
 api.createGood({name:'لیوان کاغذی',code:'CUP',kind:'goods',price:0,cost:500});
 const vouchersBefore=global.journalEntries.length,inv1301=bal('1301'),inv1302=bal('1302'),cap=bal('3001');
 const p=api.previewDataImport('opening',[['کد کالا','انبار','مقدار','بهای واحد'],['M-1','انبار مرکزی','۱۲٫۵','30000'],['B-1','c1','2','950000'],['cup','انبار کافه','1000',''],[cake.code||'',''+'انبار کافه','5','40000'],['M-1','انبار مرکزی','1','1']]);
 assert.equal(p.rows[3].status,'error','a menu item without code cannot be matched');
 assert.equal(p.rows[4].status,'duplicate-file');
 const records=p.records.filter((_,i)=>i!==3);
 const res=await api.importData('opening',records,{requestId:'imp-open-1',date:'1405/09/20'});
 assert.equal(res.created,3);assert.equal(res.skipped,1);
 const expected=Math.round(12.5*30000)+2*950000+1000*500;
 assert.equal(res.value,expected);
 assert.equal(global.journalEntries.length,vouchersBefore+1,'exactly one opening voucher for the whole file');
 const v=global.journalEntries.find(x=>x.sourceKey==='business:opening-import:'+res.batchId);
 assert.ok(v);assert.equal(v.date,'2026-12-11');
 const debit=v.lines.reduce((n,l)=>n+l.debit,0),credit=v.lines.reduce((n,l)=>n+l.credit,0);
 assert.equal(debit,credit);assert.equal(debit,expected);
 assert.deepEqual(v.lines.filter(l=>l.credit).map(l=>l.accountCode),['3001']);
 balanced();
 assert.equal(bal('1301')-inv1301,expected);assert.equal(bal('1302')-inv1302,0);assert.equal(cap-bal('3001'),expected);
 const rows=stockRows().filter(s=>s.importBatchId===res.batchId);assert.equal(rows.length,3);assert.ok(rows.every(s=>s.type==='opening'));
 const milk=goods().find(g=>g.code==='M-1');
 assert.equal(api.stockBalance?api.stockBalance(milk.id,w.id):rows.find(s=>s.goodsId===milk.id).quantity,12.5);
 const again=await api.importData('opening',records,{requestId:'imp-open-1',date:'1405/09/20'});
 assert.equal(again.replayed,true);assert.equal(global.journalEntries.length,vouchersBefore+1);
 const second=await api.importData('opening',records,{requestId:'imp-open-2',date:'1405/09/20',duplicates:'update'});
 assert.deepEqual([second.created,second.updated,second.skipped,second.voucherId],[0,0,4,null],'re-import of existing opening stock is skipped, never posted twice');
 assert.equal(global.journalEntries.length,vouchersBefore+1);
 assert.ok(w2);
});

test('import is manager-only once a manager PIN exists',async()=>{
 const mgr=await api.saveRestaurantStaff({name:'مدیر ورود',role:'manager',pin:'4826'});
 await assert.rejects(api.importData('customers',[{name:'ممنوع',phone:'09120000001'}],{requestId:'imp-perm-1'}),/ورود اطلاعات از اکسل/);
 await api.restaurantSignIn(mgr.id,'4826');
 const cashier=await api.saveRestaurantStaff({name:'صندوقدار ورود',role:'cashier',pin:'1111'});
 await api.restaurantSignIn(cashier.id,'1111');
 await assert.rejects(api.importData('customers',[{name:'ممنوع',phone:'09120000001'}],{requestId:'imp-perm-2'}),/فقط برای مدیر/);
 assert.ok(!parties().some(p=>p.name==='ممنوع'));
 const audit=api.restaurantSnapshot().audit.filter(a=>a.action==='permission.denied'&&a.details.action==='data_import');assert.ok(audit.length>=2,'refusals are audited');
 await api.restaurantSignIn(mgr.id,'4826');
 const ok=await api.importData('customers',[{name:'مجاز',phone:'09120000001'}],{requestId:'imp-perm-3'});assert.equal(ok.created,1);
});
