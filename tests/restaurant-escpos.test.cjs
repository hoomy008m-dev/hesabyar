'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const P=require('../restaurant-escpos.js');
const R=require('../restaurant-core.js');

const hex=a=>Array.from(a,b=>b.toString(16).padStart(2,'0')).join(' ');

test('primitive ESC/POS commands have the documented byte sequences',()=>{
 assert.equal(hex(P.init()),'1b 40');
 assert.equal(hex(P.align(1)),'1b 61 01');
 assert.equal(hex(P.feed(4)),'1b 64 04');
 assert.equal(hex(P.feed(999)),'1b 64 ff');
 assert.equal(hex(P.cut()),'1d 56 42 00');
 assert.equal(hex(P.cut(false)),'1d 56 41 00');
});

test('packBitmap packs 1-bit rows MSB-first with black = 1 for grayscale and RGBA input',()=>{
 // 10×2 grayscale: row 0 black at x=0 and x=9, row 1 all white except x=8
 const g=new Uint8Array(20).fill(255);g[0]=0;g[9]=0;g[10+8]=10;
 const bmp=P.packBitmap(g,10,2,{channels:1});
 assert.equal(bmp.bytesPerRow,2);assert.deepEqual([...bmp.data],[0x80,0x40,0x00,0x80]);
 const rgba=new Uint8Array(8*1*4).fill(255);rgba.set([0,0,0,255],7*4);rgba.set([0,0,0,0],0);
 assert.deepEqual([...P.packBitmap(rgba,8,1).data],[0x01],'transparent pixels print white');
 assert.throws(()=>P.packBitmap(new Uint8Array(3),2,2,{channels:1}),/ناقص/);
 assert.throws(()=>P.packBitmap(new Uint8Array(1),0,1),/ابعاد/);
});

test('rasterImage emits GS v 0 with little-endian width-bytes and height, split into bands',()=>{
 const width=576,height=300,bytesPerRow=72,data=new Uint8Array(bytesPerRow*height);data[0]=0xff;data[data.length-1]=0x01;
 const out=P.rasterImage({width,height,bytesPerRow,data},{bandHeight:255});
 assert.equal(hex(out.subarray(0,8)),'1d 76 30 00 48 00 ff 00');
 const second=8+72*255;
 assert.equal(hex(out.subarray(second,second+8)),'1d 76 30 00 48 00 2d 00');
 assert.equal(out.length,8*2+data.length);
 assert.equal(out[8],0xff);assert.equal(out[out.length-1],0x01);
 assert.throws(()=>P.rasterImage({width:8,height:2,data:new Uint8Array(1)}),/سازگار/);
});

test('buildPrintJob wraps the raster with init, centering, feed and cut; optional cash drawer kick',()=>{
 const bmp=P.packBitmap(new Uint8Array(16).fill(0),16,1,{channels:1});
 const job=P.buildPrintJob(bmp,{feed:3});
 assert.equal(hex(job.subarray(0,5)),'1b 40 1b 61 01');
 assert.equal(hex(job.subarray(5,13)),'1d 76 30 00 02 00 01 00');
 assert.equal(hex(job.subarray(13,15)),'ff ff');
 assert.equal(hex(job.subarray(15)),'1b 61 00 1b 64 03 1d 56 42 00');
 const drawer=P.buildPrintJob(bmp,{cut:false,drawer:true});
 assert.equal(hex(drawer.subarray(-5)),'1b 70 00 19 fa');
});

test('bill and KOT layouts carry Persian items, modifiers, totals and payments for rendering',()=>{
 const order={id:'o',number:'R-000009',serviceType:'dine_in',tableName:'میز ۳',notes:'بدون بادام',lines:[{goodsId:'a',name:'لاته',quantity:2,unitPrice:6500,taxRate:0,discount:0,state:'active',modifiers:['شات اضافه']},{goodsId:'b',name:'کیک',quantity:1,unitPrice:4000,state:'void'}]};
 const bill=R.computeBill(order);
 const rows=P.billLayout(order,bill,{fmt:String,businessName:'کافه آزمون',payments:[{label:'صندوق',amount:13000}],tip:500});
 assert.equal(rows[0].text,'کافه آزمون');
 assert.ok(rows.some(r=>r.cols&&r.cols[0]==='لاته'&&r.cols[2]==='13000'));
 assert.ok(!rows.some(r=>r.cols&&r.cols[0].startsWith('کیک')),'voided lines are not printed on the bill');
 assert.ok(rows.some(r=>r.text&&r.text.includes('شات اضافه')));
 assert.ok(rows.some(r=>r.pair&&r.pair[1]==='13000'&&r.bold));
 assert.ok(rows.some(r=>r.pair&&r.pair[0]==='انعام'));
 const kot=P.kotLayout(order,[{orderId:'o',itemName:'لاته',quantity:2,modifiers:['شات اضافه'],note:'داغ',round:2,status:'queued'}],{fmt:String});
 assert.ok(kot.some(r=>r.text&&r.text.includes('دور 2')));
 assert.ok(kot.some(r=>r.text&&r.text.includes('داغ')));
 assert.ok(kot.some(r=>r.text&&r.text.includes('بدون بادام')));
 assert.throws(()=>P.kotLayout(order,[],{}),/تیکتی/);
});

test('guest invoice thermal layout prints only the selected guest document, payments and balance',()=>{
 const order={id:'split-order',number:'R-000021',serviceType:'dine_in',tableName:'میز ۷'};
 const guest={guest:2,invoiceNumber:'REST-R-000021-G2',businessDate:'۱۴۰۵/۱۰/۱۲',total:10500,paid:10000,due:500,payments:[{label:'کارتخوان',amount:10000}]};
 const invoice={number:'REST-R-000021-G2',date:'۱۴۰۵/۱۰/۱۲',lines:[{name:'لاته',quantity:1,unitPrice:6500,total:6500},{name:'کیک',quantity:1,unitPrice:4000,total:4000}]};
 const rows=P.guestInvoiceLayout(order,guest,invoice,{fmt:String});
 assert.equal(rows[0].text,'فاکتور فروش · مهمان 2');
 assert.ok(rows.some(r=>r.text&&r.text.includes('R-000021 · فاکتور REST-R-000021-G2')));
 assert.ok(rows.some(r=>r.cols&&r.cols[0]==='لاته'&&r.cols[2]==='6500'));
 assert.ok(rows.some(r=>r.cols&&r.cols[0]==='کیک'&&r.cols[2]==='4000'));
 assert.ok(rows.some(r=>r.pair&&r.pair[0]==='جمع فاکتور'&&r.pair[1]==='10500'));
 assert.ok(rows.some(r=>r.pair&&r.pair[0]==='پرداخت‌شده'&&r.pair[1]==='10000'));
 assert.ok(rows.some(r=>r.pair&&r.pair[0]==='مانده'&&r.pair[1]==='500'));
 assert.ok(rows.some(r=>r.pair&&r.pair[0]==='پرداخت · کارتخوان'&&r.pair[1]==='10000'));
 assert.throws(()=>P.guestInvoiceLayout(order,guest,null),/اطلاعات فاکتور مهمان/);
});

test('printer preference is stored as a plain object and transport falls back when unsupported',async()=>{
 const store=new Map(),s={getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v),removeItem:k=>store.delete(k)};
 const saved=P.writePreference({kind:'usb',vendorId:1208,productId:3587,label:'TM'},s);
 assert.deepEqual([saved.kind,saved.vendorId,saved.productId],['usb',1208,3587]);
 assert.equal(P.readPreference(s).label,'TM');
 P.writePreference(null,s);assert.equal(P.readPreference(s),null);
 assert.deepEqual(P.support(),{serial:false,usb:false});
 assert.deepEqual(await P.sendToPrinter(new Uint8Array([1]),{storage:s}),{sent:false,reason:'unsupported'});
 assert.throws(()=>P.renderLayout([{text:'x'}],{document:null}),/مرورگر/);
});

test('renderLayout draws RTL rows on a canvas and returns a 576-dot bitmap',()=>{
 const calls=[];
 const ctx={fillRect:(...a)=>calls.push(['rect',...a]),fillText:(t,x)=>calls.push(['text',t,x]),getImageData:(x,y,w,h)=>({data:new Uint8ClampedArray(w*h*4).fill(255)}),set fillStyle(v){},set textBaseline(v){},set direction(v){calls.push(['dir',v])},set textAlign(v){},set font(v){}};
 const doc={createElement:()=>({getContext:()=>ctx,width:0,height:0})};
 const bmp=P.renderLayout([{text:'سلام',align:'center'},{rule:true},{pair:['جمع','۱۰']},{cols:['لاته','۲ × ۵','۱۰']}],{document:doc});
 assert.equal(bmp.width,576);assert.equal(bmp.bytesPerRow,72);assert.ok(bmp.height>40);
 assert.ok(calls.some(c=>c[0]==='dir'&&c[1]==='rtl'));
 assert.ok(calls.some(c=>c[0]==='text'&&c[1]==='سلام'));
 const job=P.jobFromLayout([{text:'سلام'}],{document:doc});
 assert.equal(hex(job.subarray(0,2)),'1b 40');
});
