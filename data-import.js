/* حساب‌یار — ورود اطلاعات از اکسل/CSV (هسته خالص، بدون DOM و بدون کتابخانه بیرونی).
 * قالب CSV با سرستون فارسی و BOM، خواندن CSV (نقل‌قول، خط جدید داخل خانه، BOM، جداکننده , ; یا Tab)، خواندن XLSX با
 * باز کردن zip از راه DecompressionStream('deflate-raw') بومی مرورگر و تجزیه sharedStrings و sheet1، یکسان‌سازی ارقام
 * فارسی/عربی و «ی/ک» عربی، اعتبارسنجی ردیف‌به‌ردیف و تشخیص تکراری بر پایه کد/بارکد/تلفن در داده موجود و داخل همان فایل.
 * ثبت واقعی (یک تراکنش اتمی با requestId) در business-operations.js انجام می‌شود. */
(function(root){
'use strict';
const MAX_ROWS=5000;
const MAX_FILE_BYTES=10*1024*1024;
const MAX_UNZIPPED_BYTES=60*1024*1024;

/* ---------- یکسان‌سازی متن و عدد ---------- */
const FA='۰۱۲۳۴۵۶۷۸۹',AR='٠١٢٣٤٥٦٧٨٩';
function toAsciiDigits(value){return String(value??'').replace(/[۰-۹]/g,d=>String(FA.indexOf(d))).replace(/[٠-٩]/g,d=>String(AR.indexOf(d)))}
/** «ي/ى» و «ك» عربی به «ی/ک» فارسی، حذف BOM و نویسه‌های جهت‌دهی و صفرعرض (به‌جز نیم‌فاصله)، فاصله‌های پشت‌سرهم یکی می‌شود. */
function normalizeText(value){
 return String(value??'').replace(/[\uFEFF\u200B\u200E\u200F\u202A-\u202E\u2066-\u2069]/g,'').replace(/[يى]/g,'ی').replace(/ك/g,'ک').replace(/\u00A0/g,' ').replace(/[ \t\r\n]+/g,' ').trim();
}
/** کلید مقایسه نام/سرستون: یکسان‌سازی، حذف فاصله، نیم‌فاصله، ستاره، پرانتز و علامت‌ها؛ حروف کوچک. */
function compareKey(value){return toAsciiDigits(normalizeText(value)).replace(/\([^)]*\)/g,'').replace(/[\s\u200C*_\-/\\.:،,]+/g,'').toLowerCase()}
/** عدد از متن: ارقام فارسی/عربی، جداکننده هزارگان (, ٬ ، فاصله) و ممیز عربی (٫). */
function parseNumberText(value){
 const s=toAsciiDigits(normalizeText(value)).replace(/٫/g,'.').replace(/[,٬،\s']/g,'').replace(/^\+/,'');
 if(!s)return null;
 if(!/^-?(\d+(\.\d*)?|\.\d+)(e[+-]?\d+)?$/i.test(s))return NaN;
 return Number(s);
}
function normalizeCode(value){return toAsciiDigits(normalizeText(value)).replace(/\s+/g,'').toUpperCase()}
/** تلفن ایران: +98/0098 به 0، شماره همراه بدون صفر اول (مثلاً از ستون عددی اکسل) صفردار می‌شود. */
function normalizePhone(value){
 let p=toAsciiDigits(normalizeText(value)).replace(/[\s\-()./]/g,'');
 if(!p)return '';
 p=p.replace(/^\+98/,'0').replace(/^0098/,'0');
 if(/^989\d{9}$/.test(p))p='0'+p.slice(2);
 if(/^9\d{9}$/.test(p))p='0'+p;
 if(!/^0?\d{7,14}$/.test(p))return null;
 return p;
}

/* ---------- CSV ---------- */
function detectDelimiter(text){
 let inQ=false;const counts={',':0,';':0,'\t':0};
 for(let i=0;i<text.length;i++){const ch=text[i];if(ch==='"'){inQ=!inQ;continue}if(inQ)continue;if(ch==='\n'||ch==='\r')break;if(ch in counts)counts[ch]++}
 let best=',';for(const d of [';','\t'])if(counts[d]>counts[best])best=d;return best;
}
/** CSV طبق RFC 4180: خانه نقل‌قول‌دار با "" برای نقل‌قول، خط جدید داخل نقل‌قول، CRLF/LF/CR و BOM ابتدای فایل. */
function parseCsv(input,opts={}){
 let text=String(input??'');if(text.charCodeAt(0)===0xFEFF)text=text.slice(1);
 const delimiter=opts.delimiter||detectDelimiter(text);
 const rows=[];let row=[],cell='',inQuotes=false,i=0,quotedCell=false;
 const endCell=()=>{row.push(cell);cell='';quotedCell=false};
 const endRow=()=>{endCell();rows.push(row);row=[]};
 while(i<text.length){
  const ch=text[i];
  if(inQuotes){
   if(ch==='"'){if(text[i+1]==='"'){cell+='"';i+=2;continue}inQuotes=false;i++;continue}
   cell+=ch;i++;continue;
  }
  if(ch==='"'&&cell===''&&!quotedCell){inQuotes=true;quotedCell=true;i++;continue}
  if(ch===delimiter){endCell();i++;continue}
  if(ch==='\r'){endRow();i+=text[i+1]==='\n'?2:1;continue}
  if(ch==='\n'){endRow();i++;continue}
  cell+=ch;i++;
 }
 if(inQuotes)throw Error('فایل CSV ناقص است: یک نقل‌قول (") بسته نشده است.');
 if(cell!==''||row.length||quotedCell)endRow();
 return rows;
}
function csvCell(value){const s=String(value??'');return /[",\r\n;]/.test(s)||/^\s|\s$/.test(s)?'"'+s.replace(/"/g,'""')+'"':s}
/** CSV با BOM تا اکسل فارسی را درست باز کند. */
function toCsv(rows){return '\uFEFF'+rows.map(r=>r.map(csvCell).join(',')).join('\r\n')+'\r\n'}

/* ---------- XLSX (zip + XML بدون کتابخانه) ---------- */
function u16(b,o){return b[o]|(b[o+1]<<8)}
function u32(b,o){return (b[o]|(b[o+1]<<8)|(b[o+2]<<16)|(b[o+3]<<24))>>>0}
function utf8(bytes){return new TextDecoder('utf-8').decode(bytes)}
function zipEntries(bytes){
 let eocd=-1;
 for(let i=bytes.length-22;i>=Math.max(0,bytes.length-65557);i--){if(u32(bytes,i)===0x06054b50){eocd=i;break}}
 if(eocd<0)throw Error('فایل XLSX معتبر نیست (ساختار zip پیدا نشد).');
 const count=u16(bytes,eocd+10),cdOffset=u32(bytes,eocd+16);
 if(count===0xFFFF||cdOffset===0xFFFFFFFF)throw Error('فایل XLSX بسیار بزرگ (zip64) پشتیبانی نمی‌شود.');
 const entries=new Map();let p=cdOffset;
 for(let n=0;n<count;n++){
  if(p+46>bytes.length||u32(bytes,p)!==0x02014b50)throw Error('فهرست فایل‌های XLSX خراب است.');
  const flags=u16(bytes,p+8),method=u16(bytes,p+10),compSize=u32(bytes,p+20),size=u32(bytes,p+24),nameLen=u16(bytes,p+28),extraLen=u16(bytes,p+30),commentLen=u16(bytes,p+32),local=u32(bytes,p+42);
  const name=utf8(bytes.subarray(p+46,p+46+nameLen)).replace(/\\/g,'/');
  if(flags&1)throw Error('فایل XLSX رمزدار پشتیبانی نمی‌شود؛ آن را بدون رمز ذخیره کن.');
  entries.set(name,{name,method,compSize,size,local});
  p+=46+nameLen+extraLen+commentLen;
 }
 return entries;
}
async function inflateRaw(data){
 if(typeof DecompressionStream!=='function')throw Error('این مرورگر باز کردن فایل XLSX را پشتیبانی نمی‌کند؛ فایل را در اکسل با قالب CSV UTF-8 ذخیره کن.');
 const stream=new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
 return new Uint8Array(await new Response(stream).arrayBuffer());
}
async function zipRead(bytes,entries,name){
 const e=entries.get(name);if(!e)return null;
 if(e.size>MAX_UNZIPPED_BYTES)throw Error('محتوای فایل XLSX بیش از حد مجاز بزرگ است.');
 const p=e.local;if(u32(bytes,p)!==0x04034b50)throw Error('بخشی از فایل XLSX خراب است.');
 const start=p+30+u16(bytes,p+26)+u16(bytes,p+28),data=bytes.subarray(start,start+e.compSize);
 let out;
 if(e.method===0)out=data;
 else if(e.method===8)out=await inflateRaw(data);
 else throw Error('روش فشرده‌سازی این فایل XLSX پشتیبانی نمی‌شود.');
 if(out.length>MAX_UNZIPPED_BYTES)throw Error('محتوای فایل XLSX بیش از حد مجاز بزرگ است.');
 return utf8(out);
}
function xmlDecode(s){
 return String(s).replace(/&(lt|gt|amp|quot|apos|#\d+|#x[0-9a-f]+);/gi,(m,e)=>{const l=e.toLowerCase();if(l==='lt')return '<';if(l==='gt')return '>';if(l==='amp')return '&';if(l==='quot')return '"';if(l==='apos')return "'";const code=l[1]==='x'?parseInt(l.slice(2),16):parseInt(l.slice(1),10);return Number.isFinite(code)?String.fromCodePoint(code):m})
  .replace(/_x([0-9A-Fa-f]{4})_/g,(m,h)=>String.fromCharCode(parseInt(h,16)));
}
function textRuns(xml){
 const cleaned=String(xml).replace(/<rPh\b[\s\S]*?<\/rPh>/g,'');let out='';const re=/<t\b[^>]*>([\s\S]*?)<\/t>|<t\b[^>]*\/>/g;let m;
 while((m=re.exec(cleaned)))out+=xmlDecode(m[1]||'');return out;
}
function parseSharedStrings(xml){
 if(!xml)return [];const out=[];const re=/<si\b[^>]*>([\s\S]*?)<\/si>|<si\b[^>]*\/>/g;let m;
 while((m=re.exec(xml)))out.push(textRuns(m[1]||''));return out;
}
function attr(attrs,name){const m=new RegExp('(?:^|\\s)'+name+'="([^"]*)"').exec(attrs);return m?xmlDecode(m[1]):null}
function columnIndex(ref){const m=/^([A-Z]+)/i.exec(ref||'');if(!m)return -1;let n=0;for(const ch of m[1].toUpperCase())n=n*26+(ch.charCodeAt(0)-64);return n-1}
function cleanNumber(v){const n=Number(v);if(!Number.isFinite(n))return v;return String(parseFloat(n.toPrecision(15)))}
function parseSheet(xml,shared){
 const rows=[];const rowRe=/<row\b([^>]*)>([\s\S]*?)<\/row>|<row\b([^>]*)\/>/g;let rm,nextRow=0;
 while((rm=rowRe.exec(xml))){
  const attrs=rm[1]||rm[3]||'',r=Number(attr(attrs,'r'));const rowIndex=Number.isInteger(r)&&r>0?r-1:nextRow;nextRow=rowIndex+1;
  const cells=[];const cellRe=/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g;let cm,nextCol=0;
  while((cm=cellRe.exec(rm[2]||''))){
   const ca=cm[1]||'',body=cm[2]||'',ref=attr(ca,'r'),type=attr(ca,'t')||'n';let col=ref?columnIndex(ref):nextCol;if(col<0)col=nextCol;nextCol=col+1;
   if(col>16383)continue;
   let value='';
   if(type==='inlineStr'){const is=/<is\b[^>]*>([\s\S]*?)<\/is>/.exec(body);value=is?textRuns(is[1]):''}
   else{const v=/<v\b[^>]*>([\s\S]*?)<\/v>/.exec(body);const raw=v?xmlDecode(v[1]):'';if(type==='s'){const s=shared[Number(raw)];value=s===undefined?'':s}else if(type==='n')value=raw===''?'':cleanNumber(raw);else if(type==='b')value=raw==='1'?'TRUE':raw==='0'?'FALSE':raw;else value=raw}
   while(cells.length<col)cells.push('');cells[col]=value;
  }
  while(rows.length<rowIndex)rows.push([]);rows[rowIndex]=cells;
 }
 return rows;
}
function resolveTarget(target){let t=String(target||'').replace(/\\/g,'/');if(t.startsWith('/'))return t.slice(1);const parts=('xl/'+t).split('/'),out=[];for(const p of parts){if(p==='..')out.pop();else if(p&&p!=='.')out.push(p)}return out.join('/')}
/** نخستین کاربرگ فایل XLSX را به آرایه ردیف‌ها (رشته) تبدیل می‌کند. */
async function readXlsx(input){
 const bytes=input instanceof Uint8Array?input:new Uint8Array(input);
 if(bytes.length>MAX_FILE_BYTES)throw Error('حجم فایل بیش از ۱۰ مگابایت است.');
 if(bytes.length<22||u32(bytes,0)!==0x04034b50)throw Error('فایل XLSX معتبر نیست؛ فایل را در اکسل با قالب «Excel Workbook (.xlsx)» یا «CSV UTF-8» ذخیره کن.');
 const entries=zipEntries(bytes);
 let sheetPath='xl/worksheets/sheet1.xml';
 const workbook=await zipRead(bytes,entries,'xl/workbook.xml'),rels=await zipRead(bytes,entries,'xl/_rels/workbook.xml.rels');
 if(workbook&&rels){const sm=/<sheet\b([^>]*)\/?>/.exec(workbook),rid=sm&&(attr(sm[1],'r:id')||attr(sm[1],'id'));if(rid){const relRe=/<Relationship\b([^>]*)\/?>/g;let m;while((m=relRe.exec(rels))){if(attr(m[1],'Id')===rid){const t=resolveTarget(attr(m[1],'Target'));if(entries.has(t))sheetPath=t;break}}}}
 const sheet=await zipRead(bytes,entries,sheetPath);
 if(sheet===null)throw Error('کاربرگ اول در فایل XLSX پیدا نشد.');
 const shared=parseSharedStrings(await zipRead(bytes,entries,'xl/sharedStrings.xml'));
 return parseSheet(sheet,shared);
}

/* ---------- تعریف موجودیت‌ها ---------- */
const col=(key,header,type,o={})=>({key,header,type,required:!!o.required,max:o.max||0,aliases:o.aliases||[]});
const ENTITIES=Object.freeze({
 menu:{label:'اقلام منو',hint:'هر ردیف یک قلم منو: کالای فروشی (محصول) + ردیف منو با دسته و ایستگاه',columns:[
  col('name','نام قلم','text',{required:true,max:120,aliases:['نام','نام کالا','name','item']}),
  col('code','کد یا بارکد','code',{aliases:['کد','بارکد','کد کالا','code','barcode','sku']}),
  col('category','دسته منو','text',{max:60,aliases:['دسته','دسته‌بندی','گروه','category']}),
  col('price','قیمت فروش','money',{required:true,aliases:['قیمت','price']}),
  col('unit','واحد','text',{max:20,aliases:['unit']}),
  col('taxRate','نرخ مالیات','percent',{aliases:['مالیات','tax','vat']}),
  col('station','ایستگاه','text',{max:40,aliases:['ایستگاه آشپزخانه','station']})]},
 goods:{label:'کالا و مواد اولیه',hint:'کالا، مواد اولیه، محصول یا خدمت؛ تکراری با کد/بارکد شناخته می‌شود',columns:[
  col('name','نام کالا','text',{required:true,max:120,aliases:['نام','name']}),
  col('code','کد یا بارکد','code',{aliases:['کد','بارکد','کد کالا','code','barcode','sku']}),
  col('kind','نوع','kind',{aliases:['نوع کالا','kind','type']}),
  col('role','نقش','role',{aliases:['نقش کالا','role']}),
  col('unit','واحد','text',{max:20,aliases:['unit']}),
  col('category','دسته','text',{max:80,aliases:['دسته‌بندی','گروه','category']}),
  col('price','قیمت فروش','money',{aliases:['قیمت','price']}),
  col('cost','بهای تمام‌شده','money',{aliases:['بها','قیمت خرید','cost']}),
  col('taxRate','نرخ مالیات','percent',{aliases:['مالیات','tax','vat']}),
  col('minStock','حداقل موجودی','qty0',{aliases:['نقطه سفارش','min stock','minstock']})]},
 customers:{label:'مشتریان',hint:'تکراری با شماره تلفن شناخته می‌شود',columns:[
  col('name','نام مشتری','text',{required:true,max:120,aliases:['نام','name']}),
  col('phone','تلفن','phone',{aliases:['موبایل','شماره تلفن','تلفن همراه','phone','mobile']}),
  col('nationalId','کد ملی','id',{aliases:['شناسه ملی','national id','nationalid']}),
  col('address','نشانی','text',{max:300,aliases:['آدرس','address']})]},
 suppliers:{label:'تأمین‌کنندگان',hint:'تکراری با شماره تلفن شناخته می‌شود',columns:[
  col('name','نام تأمین‌کننده','text',{required:true,max:120,aliases:['نام','name']}),
  col('phone','تلفن','phone',{aliases:['موبایل','شماره تلفن','تلفن همراه','phone','mobile']}),
  col('nationalId','کد ملی یا شناسه','id',{aliases:['کد ملی','شناسه ملی','national id','nationalid']}),
  col('address','نشانی','text',{max:300,aliases:['آدرس','address']})]},
 opening:{label:'موجودی اول دوره',hint:'کالا باید از قبل با همین کد تعریف شده باشد؛ همه ردیف‌ها با یک سند افتتاحیه متوازن ثبت می‌شوند',columns:[
  col('goodsCode','کد کالا','code',{required:true,aliases:['کد','بارکد','کد یا بارکد','code','barcode','sku']}),
  col('warehouse','انبار','text',{max:100,aliases:['نام انبار','کد انبار','warehouse']}),
  col('quantity','مقدار','qty',{required:true,aliases:['تعداد','موجودی','quantity','qty']}),
  col('unitCost','بهای واحد','cost',{aliases:['بها','قیمت واحد','بهای تمام‌شده','unit cost','cost']})]}
});
function entityDef(entity){const def=ENTITIES[entity];if(!def)throw Error('نوع داده ورودی معتبر نیست.');return def}
/** سطرهای قالب CSV: فقط سرستون‌ها؛ ستون اجباری با * مشخص است. */
function templateRows(entity){return [entityDef(entity).columns.map(c=>c.header+(c.required?' *':''))]}
function templateCsv(entity){return toCsv(templateRows(entity))}

/** نگاشت سرستون‌ها به کلید ستون و تبدیل ردیف‌ها به رکورد؛ ردیف‌های تماماً خالی کنار گذاشته می‌شوند. */
function tableToRecords(entity,rows){
 const def=entityDef(entity),fileErrors=[];
 const list=(Array.isArray(rows)?rows:[]).map(r=>Array.isArray(r)?r.map(v=>String(v??'')):[]);
 let h=list.findIndex(r=>r.some(v=>normalizeText(v)));
 if(h<0)return {records:[],lines:[],fileErrors:['فایل خالی است.'],headerMap:{}};
 const header=list[h],headerMap={},seen=new Set();
 header.forEach((cell,i)=>{const k=compareKey(cell);if(!k)return;const c=def.columns.find(c=>compareKey(c.header)===k)||def.columns.find(c=>c.aliases.some(a=>compareKey(a)===k));if(c&&!seen.has(c.key)){headerMap[c.key]=i;seen.add(c.key)}});
 for(const c of def.columns)if(c.required&&headerMap[c.key]===undefined)fileErrors.push('ستون اجباری «'+c.header+'» در سرستون فایل پیدا نشد.');
 if(!Object.keys(headerMap).length)fileErrors.push('هیچ‌کدام از سرستون‌ها شناخته نشد؛ از قالب همین بخش استفاده کن.');
 const records=[],lines=[];
 for(let i=h+1;i<list.length;i++){
  const r=list[i];if(!r.some(v=>normalizeText(v)))continue;
  const rec={};for(const c of def.columns)rec[c.key]=headerMap[c.key]===undefined?'':String(r[headerMap[c.key]]??'');
  records.push(rec);lines.push(i+1);
 }
 if(records.length>MAX_ROWS)fileErrors.push('تعداد ردیف‌ها ('+records.length+') بیش از سقف '+MAX_ROWS+' ردیف است؛ فایل را به چند بخش تقسیم کن.');
 if(!records.length&&!fileErrors.length)fileErrors.push('فایل ردیف داده‌ای ندارد.');
 return {records,lines,fileErrors,headerMap};
}

/* ---------- اعتبارسنجی هر خانه ---------- */
function parseCell(c,raw){
 const text=normalizeText(raw);
 if(!text){if(c.required)return {error:'«'+c.header+'» خالی است.'};return {value:c.type==='text'||c.type==='code'||c.type==='phone'||c.type==='id'?'':null,empty:true}}
 switch(c.type){
  case 'text':if(c.max&&text.length>c.max)return {error:'«'+c.header+'» بیش از '+c.max+' نویسه است.'};if(c.key==='name'&&text.length<2)return {error:'«'+c.header+'» باید حداقل ۲ نویسه باشد.'};return {value:text};
  case 'code':{const v=normalizeCode(text);if(v.length>40)return {error:'«'+c.header+'» بیش از ۴۰ نویسه است.'};return {value:v}}
  case 'id':{const v=toAsciiDigits(text).replace(/\s+/g,'');if(v.length>20)return {error:'«'+c.header+'» بیش از ۲۰ نویسه است.'};return {value:v}}
  case 'phone':{const v=normalizePhone(text);if(v===null)return {error:'«'+c.header+'» شماره تلفن معتبر نیست.'};return {value:v}}
  case 'money':{const n=parseNumberText(text);if(!Number.isFinite(n))return {error:'«'+c.header+'» عدد نیست.'};if(n<0)return {error:'«'+c.header+'» نباید منفی باشد.'};if(!Number.isSafeInteger(n))return {error:'«'+c.header+'» باید عدد صحیح (تومان) باشد.'};return {value:n}}
  case 'cost':{const n=parseNumberText(text);if(!Number.isFinite(n))return {error:'«'+c.header+'» عدد نیست.'};if(n<0||n>Number.MAX_SAFE_INTEGER)return {error:'«'+c.header+'» معتبر نیست.'};if(Math.round(n*10000)!==n*10000)return {error:'«'+c.header+'» حداکثر چهار رقم اعشار می‌پذیرد.'};return {value:n}}
  case 'percent':{const n=parseNumberText(text.replace(/[%٪]/g,''));if(!Number.isFinite(n))return {error:'«'+c.header+'» عدد نیست.'};if(n<0||n>100)return {error:'«'+c.header+'» باید بین ۰ تا ۱۰۰ باشد.'};return {value:n}}
  case 'qty':case 'qty0':{const n=parseNumberText(text);if(!Number.isFinite(n))return {error:'«'+c.header+'» عدد نیست.'};if(c.type==='qty'?n<=0:n<0)return {error:'«'+c.header+'» باید '+(c.type==='qty'?'بیشتر از صفر':'غیرمنفی')+' باشد.'};if(n>1e9||Math.round(n*1000)!==n*1000)return {error:'«'+c.header+'» حداکثر سه رقم اعشار و تا یک میلیارد می‌پذیرد.'};return {value:n}}
  case 'kind':{const k=compareKey(text);if(['کالا','goods','good','product'].includes(k))return {value:'goods'};if(['خدمت','خدمات','service'].includes(k))return {value:'service'};return {error:'«نوع» باید «کالا» یا «خدمت» باشد.'}}
  case 'role':{const k=compareKey(text);if(['موادولیه','مواداولیه','ماده','raw','material'].includes(k))return {value:'raw'};if(['محصول','محصولساختهشده','محصولساخته‌شده','کالایفروشی','finished','product'].includes(k)||k.startsWith('محصول'))return {value:'finished'};return {error:'«نقش» باید «مواد اولیه» یا «محصول» باشد.'}}
 }
 return {value:text};
}

/**
 * اعتبارسنجی و تشخیص تکراری. ctx: {goods, parties, menu:[{goodsId}], warehouses, stations, stock}.
 * خروجی هر ردیف: status یکی از new | duplicate (در داده موجود؛ رد یا به‌روزرسانی) | duplicate-file (تکرار در همین فایل؛ همیشه رد) | error.
 */
function validateRecords(entity,records,ctx={},opts={}){
 const def=entityDef(entity),lines=opts.lines||[];
 const goods=(ctx.goods||[]).filter(g=>g&&g.active!==false),parties=ctx.parties||[],warehouses=(ctx.warehouses||[]).filter(w=>w&&w.active!==false),stations=(ctx.stations||[]).filter(s=>s&&s.active!==false);
 const goodsByCode=new Map();for(const g of goods){const c=normalizeCode(g.code);if(c&&!goodsByCode.has(c))goodsByCode.set(c,g)}
 const menuIds=new Set((ctx.menu||[]).map(m=>m.goodsId));
 const menuByName=new Map();for(const g of goods)if(menuIds.has(g.id)){const k=compareKey(g.name);if(k&&!menuByName.has(k))menuByName.set(k,g)}
 const partyByPhone=new Map();for(const p of parties){const ph=normalizePhone(p.phone);if(ph&&!partyByPhone.has(ph))partyByPhone.set(ph,p)}
 const openingKeys=new Set((ctx.stock||[]).filter(s=>s&&s.type==='opening').map(s=>s.goodsId+'|'+s.warehouseId));
 const firstSeen=new Map();
 const rows=(records||[]).map((rec,index)=>{
  const line=lines[index]||index+2,values={},errors=[],warnings=[];
  for(const c of def.columns){const r=parseCell(c,rec&&rec[c.key]);if(r.error)errors.push(r.error);else values[c.key]=r.value}
  let status='new',matchId=null,dupKey=null,note='';
  if(!errors.length){
   if(entity==='menu'||entity==='goods'){
    if(values.code){dupKey='code:'+values.code;const g=goodsByCode.get(values.code);if(g){status='duplicate';matchId=g.id;note='کد «'+values.code+'» برای «'+g.name+'» ثبت شده است.'}}
    else if(entity==='menu'){dupKey='name:'+compareKey(values.name);const g=menuByName.get(compareKey(values.name));if(g){status='duplicate';matchId=g.id;note='قلم «'+g.name+'» در منو هست.'}}
    if(entity==='menu'&&status==='duplicate'){const g=goods.find(x=>x.id===matchId);if(g&&g.kind==='service'){errors.push('کد «'+values.code+'» متعلق به خدمت است و نمی‌تواند قلم منو شود.')}}
    if(entity==='menu'&&values.station){const k=compareKey(values.station),st=stations.find(s=>compareKey(s.name)===k);if(!st)errors.push('ایستگاه «'+values.station+'» تعریف نشده است؛ ابتدا آن را بساز یا ستون را خالی بگذار.');else values.stationId=st.id}
    if(entity==='goods'&&values.kind==='service'&&values.role)warnings.push('برای خدمت «نقش» نادیده گرفته می‌شود.');
   }else if(entity==='customers'||entity==='suppliers'){
    if(values.phone){dupKey='phone:'+values.phone;const p=partyByPhone.get(values.phone);if(p){status='duplicate';matchId=p.id;note='تلفن برای «'+p.name+'» ثبت شده است.'}}
    else warnings.push('بدون تلفن، تکراری بودن قابل تشخیص نیست.');
   }else if(entity==='opening'){
    const g=goodsByCode.get(values.goodsCode);
    if(!g)errors.push('کالایی با کد «'+values.goodsCode+'» تعریف نشده است؛ ابتدا کالاها را وارد کن.');
    else if(g.kind==='service')errors.push('«'+g.name+'» خدمت است و موجودی ندارد.');
    let w=null;
    if(values.warehouse){const k=compareKey(values.warehouse);w=warehouses.find(x=>compareKey(x.name)===k)||warehouses.find(x=>x.code&&compareKey(x.code)===k)||null;if(!w)errors.push('انبار «'+values.warehouse+'» پیدا نشد.')}
    else{w=warehouses[0]||null;if(!w)errors.push('هیچ انباری تعریف نشده است؛ ابتدا انبار بساز.')}
    if(g&&w&&!errors.length){
     values.goodsId=g.id;values.goodsName=g.name;values.warehouseId=w.id;values.warehouseName=w.name;values.stockAccount=g.stockAccount||(g.role==='finished'?'1302':'1301');
     if(values.unitCost===null||values.unitCost===undefined){values.unitCost=Number(g.cost||0);if(!values.unitCost)warnings.push('بهای واحد خالی است و کالا بهای تمام‌شده ندارد؛ موجودی بدون ارزش ثبت می‌شود.')}
     dupKey='open:'+g.id+'|'+w.id;
     if(openingKeys.has(g.id+'|'+w.id)){status='duplicate';matchId=g.id;note='برای «'+g.name+'» در «'+w.name+'» موجودی اول دوره ثبت شده است؛ به‌روزرسانی ممکن نیست و رد می‌شود.'}
    }
   }
  }
  if(!errors.length&&dupKey){if(firstSeen.has(dupKey)){status='duplicate-file';note='تکرار ردیف '+firstSeen.get(dupKey)+' همین فایل؛ رد می‌شود.'}else firstSeen.set(dupKey,line)}
  if(errors.length)status='error';
  return {line,index,status,values,errors,warnings,matchId,note};
 });
 const counts={total:rows.length,new:0,duplicate:0,duplicateFile:0,error:0};
 for(const r of rows){if(r.status==='new')counts.new++;else if(r.status==='duplicate')counts.duplicate++;else if(r.status==='duplicate-file')counts.duplicateFile++;else counts.error++}
 return {entity,rows,counts};
}

/** برنامه ثبت: ردیف‌های جدید ساخته می‌شوند؛ تکراری‌ها بسته به انتخاب رد یا به‌روزرسانی (موجودی اول دوره همیشه رد)؛ تکرار داخل فایل همیشه رد. */
function planImport(preview,mode){
 const update=mode==='update'&&preview.entity!=='opening',plan={create:[],update:[],skip:[],errors:[]};
 for(const r of preview.rows){
  if(r.status==='error')plan.errors.push(r);
  else if(r.status==='new')plan.create.push(r);
  else if(r.status==='duplicate'&&update)plan.update.push(r);
  else plan.skip.push(r);
 }
 return plan;
}
function previewFromTable(entity,rows,ctx){const t=tableToRecords(entity,rows);const v=validateRecords(entity,t.records,ctx,{lines:t.lines});return {...v,records:t.records,fileErrors:t.fileErrors}}
function isXlsxName(name){return /\.xlsx$/i.test(String(name||''))}

const api={MAX_ROWS,MAX_FILE_BYTES,ENTITIES,toAsciiDigits,normalizeText,compareKey,parseNumberText,normalizeCode,normalizePhone,parseCsv,toCsv,readXlsx,parseSharedStrings,parseSheet,zipEntries,templateRows,templateCsv,tableToRecords,validateRecords,planImport,previewFromTable,isXlsxName};
root.HesabyarDataImport=api;
if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
