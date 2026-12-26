/* چاپ حرارتی ESC/POS برای صورت‌حساب و KOT رستوران حساب‌یار.
 * متن فارسی به‌صورت تصویر (canvas راست‌به‌چپ) رندر و با فرمان رستری GS v 0 در عرض ۵۸ میلی‌متر (۳۸۴ نقطه) یا ۸۰ میلی‌متر (۵۷۶ نقطه) ارسال می‌شود
 * تا مشکل جدول کاراکتر چاپگرها پیش نیاید. ارسال با Web Serial یا WebUSB (در صورت پشتیبانی مرورگر، با انتخاب کاربر و
 * به‌خاطرسپاری دستگاه)؛ در غیر این صورت فراخواننده به چاپ HTML موجود برمی‌گردد. تولید بایت‌ها خالص و آزمون‌پذیر است. */
(function(root){
'use strict';
const ESC=0x1b,GS=0x1d;
const PAPER_DOTS=576;
const PRINTER_KEY='hesabyar_restaurant_printer_v1';

/* ---------- بایت‌های خالص ---------- */
function concat(parts){let n=0;for(const p of parts)n+=p.length;const out=new Uint8Array(n);let o=0;for(const p of parts){out.set(p,o);o+=p.length}return out}
const init=()=>Uint8Array.of(ESC,0x40);
const align=n=>Uint8Array.of(ESC,0x61,[0,1,2].includes(n)?n:0);
function feed(lines){const n=Math.max(0,Math.min(255,Math.floor(Number(lines)||0)));return Uint8Array.of(ESC,0x64,n)}
/** برش کاغذ با تغذیه: GS V 66 n (برش جزئی پس از n واحد تغذیه). */
const cut=(partial=true)=>Uint8Array.of(GS,0x56,partial?66:65,0);
/** تبدیل پیکسل‌های RGBA یا سطح خاکستری به بیت‌مپ تک‌رنگ؛ هر ردیف ceil(عرض/۸) بایت، پرارزش‌ترین بیت = چپ‌ترین نقطه، ۱ = سیاه. */
function packBitmap(pixels,width,height,opts={}){
 if(!Number.isInteger(width)||width<=0||width>4096||!Number.isInteger(height)||height<=0||height>65535)throw Error('ابعاد تصویر چاپ معتبر نیست.');
 const channels=opts.channels||(pixels.length===width*height?1:4),threshold=opts.threshold===undefined?160:opts.threshold;
 if(pixels.length<width*height*channels)throw Error('داده تصویر چاپ ناقص است.');
 const bytesPerRow=Math.ceil(width/8),data=new Uint8Array(bytesPerRow*height);
 for(let y=0;y<height;y++)for(let x=0;x<width;x++){
  const i=(y*width+x)*channels;let lum;
  if(channels===1)lum=pixels[i];else{const a=channels===4?pixels[i+3]/255:1;lum=(0.299*pixels[i]+0.587*pixels[i+1]+0.114*pixels[i+2])*a+255*(1-a)}
  if(lum<threshold)data[y*bytesPerRow+(x>>3)]|=0x80>>(x&7);
 }
 return {width,height,bytesPerRow,data};
}
/** فرمان رستری GS v 0 m xL xH yL yH؛ تصویر بلند به نوارهای حداکثر bandHeight ردیف تقسیم می‌شود (سازگاری با بافر چاپگر). */
function rasterImage(bitmap,opts={}){
 if(!bitmap||!(bitmap.data instanceof Uint8Array))throw Error('بیت‌مپ چاپ معتبر نیست.');
 const bytesPerRow=bitmap.bytesPerRow||Math.ceil(bitmap.width/8),band=Math.max(1,Math.min(2047,opts.bandHeight||255));
 if(bitmap.data.length!==bytesPerRow*bitmap.height)throw Error('طول داده بیت‌مپ با ابعاد آن سازگار نیست.');
 const parts=[];
 for(let y=0;y<bitmap.height;y+=band){
  const h=Math.min(band,bitmap.height-y);
  parts.push(Uint8Array.of(GS,0x76,0x30,0,bytesPerRow&0xff,(bytesPerRow>>8)&0xff,h&0xff,(h>>8)&0xff));
  parts.push(bitmap.data.subarray(y*bytesPerRow,(y+h)*bytesPerRow));
 }
 return concat(parts);
}
/** کار چاپ کامل: راه‌اندازی، وسط‌چین، تصویر رستری، تغذیه و برش. */
function buildPrintJob(bitmap,opts={}){
 const parts=[init(),align(1),rasterImage(bitmap,opts),align(0),feed(opts.feed===undefined?4:opts.feed)];
 if(opts.cut!==false)parts.push(cut(opts.partialCut!==false));
 if(opts.drawer)parts.push(Uint8Array.of(ESC,0x70,0,25,250));
 return concat(parts);
}

/* ---------- مدل چیدمان رسید (خالص) ---------- */
/** ردیف‌های متنی رسید از صورت‌حساب (مستقل از canvas تا آزمون‌پذیر باشد). */
function billLayout(order,bill,meta={}){
 const f=typeof meta.fmt==='function'?meta.fmt:String;
 const rows=[{text:meta.businessName||'صورت‌حساب',size:'lg',align:'center',bold:true},{text:'سفارش '+order.number+(meta.invoiceNumber?' · فاکتور '+meta.invoiceNumber:''),align:'center'},{text:(order.serviceType==='dine_in'?'میز '+(order.tableName||''):(meta.serviceLabel||''))+(meta.dateText?' · '+meta.dateText:''),align:'center'},{rule:true}];
 for(const x of bill.lines){
  if(x.state==='void')continue;
  rows.push({cols:[x.name+(x.state==='comp'?' (مهمانی)':''),f(x.quantity)+' × '+f(x.unitPrice),f(x.state==='active'?x.base-x.lineDiscount:0)]});
  if(x.modifiers&&x.modifiers.length)rows.push({text:'  + '+x.modifiers.join('، '),size:'sm'});
 }
 rows.push({rule:true},{pair:['جمع اقلام',f(bill.subtotal)]});
 if(bill.discount)rows.push({pair:['تخفیف',f(-bill.discount)]});
 if(bill.serviceCharge)rows.push({pair:['حق سرویس',f(bill.serviceCharge)]});
 if(bill.deliveryFee)rows.push({pair:['هزینه ارسال',f(bill.deliveryFee)]});
 if(bill.tax)rows.push({pair:['مالیات',f(bill.tax)]});
 rows.push({pair:['قابل پرداخت (تومان)',f(meta.total!==undefined?meta.total:bill.total)],bold:true,size:'lg'});
 for(const p of meta.payments||[])rows.push({pair:['پرداخت · '+(p.label||p.cashCode),f(p.amount)]});
 if(meta.tip)rows.push({pair:['انعام',f(meta.tip)]});
 if(meta.due)rows.push({pair:['مانده',f(meta.due)]});
 rows.push({rule:true},{text:meta.footer||'از انتخاب شما سپاسگزاریم',align:'center'});
 return rows;
}
function receiptLayout(order,settlement,meta={}){
 if(!order||!settlement)throw Error('اطلاعات رسید دریافت کامل نیست.');
 const f=typeof meta.fmt==='function'?meta.fmt:String;
 const rows=[{text:meta.businessName||'رسید دریافت وجه',size:'lg',align:'center',bold:true},{text:'سفارش '+String(order.number)+(settlement.invoiceNumber?' · فاکتور '+String(settlement.invoiceNumber):''),align:'center'},{text:(order.serviceType==='dine_in'?'میز '+String(order.tableName||''):(meta.serviceLabel||''))+(settlement.businessDate?' · '+String(settlement.businessDate):''),align:'center'},{rule:true},{pair:['مبلغ فاکتور (تومان)',f(settlement.total||0)],bold:true}];
 for(const p of settlement.payments||[])rows.push({pair:['دریافت · '+String(p.label||p.cashCode||''),f(p.amount||0)]});
 rows.push({rule:true},{pair:['جمع دریافتی (تومان)',f(settlement.paid||0)],bold:true,size:'lg'},{pair:['مانده مشتری (تومان)',f(settlement.due||0)],bold:true});
 if(settlement.tip)rows.push({pair:['انعام (تومان)',f(settlement.tip)]});
 rows.push({rule:true},{text:meta.footer||'این رسید، دریافت‌های ثبت‌شده برای سفارش را نشان می‌دهد.',align:'center'});
 return rows;
}
function kotLayout(order,tickets,meta={}){
 const f=typeof meta.fmt==='function'?meta.fmt:String;
 const list=(tickets||[]).filter(t=>t.orderId===order.id);
 if(!list.length)throw Error('تیکتی برای چاپ این سفارش وجود ندارد.');
 const round=Math.max(...list.map(t=>Number(t.round||1)));
 const rows=[{text:'KOT · آشپزخانه',size:'lg',align:'center',bold:true},{text:order.serviceType==='dine_in'?'میز '+(order.tableName||''):(meta.serviceLabel||''),size:'lg',align:'center',bold:true},{text:'سفارش '+order.number+' · دور '+f(round)+(meta.dateText?' · '+meta.dateText:''),align:'center'},{rule:true}];
 for(const t of list){rows.push({cols:[t.itemName+(t.status==='cancelled'?' (لغو)':''),'',f(t.quantity)+'×'],size:'lg',bold:true});const extra=[(t.modifiers||[]).join('، '),t.note].filter(Boolean).join(' · ');if(extra)rows.push({text:'  '+extra})}
 if(order.notes)rows.push({rule:true},{text:'یادداشت: '+order.notes});
 return rows;
}

/** چیدمان فاکتور مستقل یک مهمان از سفارش تقسیم‌شده؛ داده‌های سند فروش و پرداخت همان مهمان چاپ می‌شوند. */
function guestInvoiceLayout(order,guest,invoice,meta={}){
 if(!order||!guest||!invoice)throw Error('اطلاعات فاکتور مهمان برای چاپ کامل نیست.');
 const f=typeof meta.fmt==='function'?meta.fmt:String;
 const rows=[
  {text:'فاکتور فروش · مهمان '+String(guest.guest),size:'lg',align:'center',bold:true},
  {text:'سفارش '+String(order.number)+' · فاکتور '+String(guest.invoiceNumber||invoice.number||''),align:'center'},
  {text:String(guest.businessDate||invoice.date||meta.dateText||'')+' · '+String(order.tableName||meta.serviceLabel||''),align:'center'},
  {rule:true}
 ];
 for(const line of invoice.lines||[]){
  const quantity=Number(line.quantity||0),unitPrice=Number(line.unitPrice||0);
  const total=line.total===undefined?Math.max(0,Math.round(quantity*unitPrice-Number(line.discount||0))):Number(line.total||0);
  rows.push({cols:[String(line.name||line.title||'قلم سفارش'),f(quantity)+' × '+f(unitPrice),f(total)]});
 }
 rows.push({rule:true},{pair:['جمع فاکتور',f(guest.total)]},{pair:['پرداخت‌شده',f(guest.paid)]},{pair:['مانده',f(guest.due)],bold:true});
 for(const payment of guest.payments||[])rows.push({pair:['پرداخت · '+String(payment.label||payment.cashCode||''),f(payment.amount||0)]});
 rows.push({rule:true},{text:meta.footer||'از انتخاب شما سپاسگزاریم',align:'center'});
 return rows;
}

/* ---------- رندر canvas (فقط مرورگر) ---------- */
function renderLayout(rows,opts={}){
 const doc=opts.document||(typeof document!=='undefined'?document:null);
 if(!doc)throw Error('رندر تصویر رسید فقط در مرورگر ممکن است.');
 const width=opts.width||PAPER_DOTS,pad=8,font=opts.fontFamily||'Vazirmatn, Tahoma, sans-serif';
 const sizes={sm:20,md:24,lg:32},line=s=>Math.round((sizes[s]||sizes.md)*1.45);
 const height=rows.reduce((h,r)=>h+(r.rule?14:line(r.size)),pad*2);
 const canvas=doc.createElement('canvas');canvas.width=width;canvas.height=height;
 const ctx=canvas.getContext('2d');if(!ctx)throw Error('canvas برای رندر رسید در دسترس نیست.');
 ctx.fillStyle='#fff';ctx.fillRect(0,0,width,height);ctx.fillStyle='#000';ctx.textBaseline='middle';
 try{ctx.direction='rtl'}catch{}
 let y=pad;
 for(const r of rows){
  if(r.rule){ctx.fillRect(pad,y+6,width-pad*2,2);y+=14;continue}
  const h=line(r.size);ctx.font=(r.bold?'bold ':'')+(sizes[r.size]||sizes.md)+'px '+font;const mid=y+h/2;
  if(r.cols){ctx.textAlign='right';ctx.fillText(String(r.cols[0]),width-pad,mid);ctx.textAlign='center';if(r.cols[1])ctx.fillText(String(r.cols[1]),width*0.38,mid);ctx.textAlign='left';ctx.fillText(String(r.cols[2]),pad,mid)}
  else if(r.pair){ctx.textAlign='right';ctx.fillText(String(r.pair[0]),width-pad,mid);ctx.textAlign='left';ctx.fillText(String(r.pair[1]),pad,mid)}
  else{ctx.textAlign=r.align==='center'?'center':r.align==='left'?'left':'right';ctx.fillText(String(r.text),r.align==='center'?width/2:r.align==='left'?pad:width-pad,mid)}
  y+=h;
 }
 const img=ctx.getImageData(0,0,width,height);
 return packBitmap(img.data,width,height,{channels:4});
}
function jobFromLayout(rows,opts={}){return buildPrintJob(renderLayout(rows,opts),opts)}

/* ---------- انتقال به چاپگر (Web Serial / WebUSB) ---------- */
const nav=()=>typeof navigator!=='undefined'?navigator:null;
function support(){const n=nav();return {serial:!!(n&&n.serial&&typeof n.serial.requestPort==='function'),usb:!!(n&&n.usb&&typeof n.usb.requestDevice==='function')}}
function readPreference(storage){try{const s=storage||root.localStorage;const v=JSON.parse(s.getItem(PRINTER_KEY)||'null');return v&&typeof v==='object'&&!Array.isArray(v)?v:null}catch{return null}}
function writePreference(pref,storage){const s=storage||root.localStorage;if(!pref){s.removeItem(PRINTER_KEY);return null}const row={kind:pref.kind==='usb'?'usb':'serial',vendorId:Number(pref.vendorId)||null,productId:Number(pref.productId)||null,baudRate:Number(pref.baudRate)||9600,label:String(pref.label||'').slice(0,80),savedAt:new Date().toISOString()};s.setItem(PRINTER_KEY,JSON.stringify(row));return row}
async function rememberedDevice(pref){
 const n=nav();if(!pref||!n)return null;
 if(pref.kind==='serial'&&n.serial&&typeof n.serial.getPorts==='function'){const ports=await n.serial.getPorts();return ports.find(p=>{const i=typeof p.getInfo==='function'?p.getInfo():{};return !pref.vendorId||(i.usbVendorId===pref.vendorId&&i.usbProductId===pref.productId)})||null}
 if(pref.kind==='usb'&&n.usb&&typeof n.usb.getDevices==='function'){const list=await n.usb.getDevices();return list.find(d=>d.vendorId===pref.vendorId&&d.productId===pref.productId)||null}
 return null;
}
/** انتخاب چاپگر توسط کاربر (نیازمند حرکت کاربر) و به‌خاطرسپاری آن. */
async function choosePrinter(kind,opts={}){
 const n=nav(),s=support();
 if(kind==='usb'){if(!s.usb)throw Error('این مرورگر از WebUSB پشتیبانی نمی‌کند.');const d=await n.usb.requestDevice({filters:[]});writePreference({kind:'usb',vendorId:d.vendorId,productId:d.productId,label:d.productName||'USB'},opts.storage);return d}
 if(!s.serial)throw Error('این مرورگر از Web Serial پشتیبانی نمی‌کند.');
 const port=await n.serial.requestPort();const info=typeof port.getInfo==='function'?port.getInfo():{};
 writePreference({kind:'serial',vendorId:info.usbVendorId,productId:info.usbProductId,baudRate:opts.baudRate||9600,label:'Serial'},opts.storage);return port;
}
async function sendSerial(port,bytes,baudRate){
 let opened=false;
 try{await port.open({baudRate:baudRate||9600});opened=true}catch(e){if(!/already open/i.test(String(e&&e.message)))throw e}
 const writer=port.writable.getWriter();
 try{for(let i=0;i<bytes.length;i+=4096)await writer.write(bytes.subarray(i,i+4096))}finally{writer.releaseLock();if(opened)await port.close().catch(()=>{})}
}
async function sendUsb(device,bytes){
 await device.open();
 try{
  if(!device.configuration)await device.selectConfiguration(1);
  let target=null;
  for(const iface of device.configuration.interfaces){for(const alt of iface.alternates){const ep=alt.endpoints.find(e=>e.direction==='out'&&e.type==='bulk');if(ep){target={iface:iface.interfaceNumber,ep:ep.endpointNumber};break}}if(target)break}
  if(!target)throw Error('خروجی چاپ (bulk OUT) روی دستگاه USB پیدا نشد.');
  await device.claimInterface(target.iface);
  for(let i=0;i<bytes.length;i+=16384)await device.transferOut(target.ep,bytes.subarray(i,i+16384));
  await device.releaseInterface(target.iface).catch(()=>{});
 }finally{await device.close().catch(()=>{})}
}
/** ارسال بایت‌ها به چاپگر به‌خاطرسپرده‌شده؛ اگر دستگاهی نباشد و allowPick باشد از کاربر انتخاب می‌خواهد. */
async function sendToPrinter(bytes,opts={}){
 const s=support();if(!s.serial&&!s.usb)return {sent:false,reason:'unsupported'};
 const pref=readPreference(opts.storage);let device=await rememberedDevice(pref);let kind=pref&&pref.kind;
 if(!device){if(!opts.allowPick)return {sent:false,reason:'no-device'};kind=opts.kind||(s.serial?'serial':'usb');device=await choosePrinter(kind,opts)}
 if(kind==='usb')await sendUsb(device,bytes);else await sendSerial(device,bytes,(pref&&pref.baudRate)||opts.baudRate);
 return {sent:true,kind,bytes:bytes.length};
}

const api=Object.freeze({PAPER_DOTS,PRINTER_KEY,init,align,feed,cut,packBitmap,rasterImage,buildPrintJob,billLayout,kotLayout,guestInvoiceLayout,receiptLayout,renderLayout,jobFromLayout,support,readPreference,writePreference,rememberedDevice,choosePrinter,sendToPrinter,concat});
root.HesabyarEscPos=api;
if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
