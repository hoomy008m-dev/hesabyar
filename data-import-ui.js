/* حساب‌یار — رابط «ورود از اکسل» در بخش تنظیمات پایه پنل کافه/رستوران.
 * دریافت قالب CSV، بارگذاری CSV یا XLSX، پیش‌نمایش با خطای هر ردیف و تکراری‌ها، انتخاب «رد» یا «به‌روزرسانی» تکراری‌ها
 * و ثبت یکجا. فقط رابط است: اعتبارسنجی نهایی، مجوز و ثبت اتمی در business-operations.js انجام می‌شود. */
(function(root){
'use strict';
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const faDigits=s=>String(s??'').replace(/[0-9]/g,d=>'۰۱۲۳۴۵۶۷۸۹'[d]);
const faNum=n=>new Intl.NumberFormat('fa-IR',{maximumFractionDigits:4}).format(Number(n)||0);
const MAX_SHOWN=300;
const STATUS={new:['جدید','di-new'],duplicate:['تکراری','di-dup'],'duplicate-file':['تکرار در فایل','di-dupf'],error:['خطا','di-err']};
const STYLE='#diPanel .di-row{display:flex;flex-wrap:wrap;gap:10px;align-items:end}#diPanel .di-row .field{flex:1 1 180px;min-width:0}#diPanel select,#diPanel input,#diPanel button{min-height:44px;font-size:14px}#diPanel .di-file{display:flex;align-items:center;min-height:44px;padding:8px 10px;border:1px dashed var(--line);border-radius:12px;background:var(--panel2);color:var(--text);font-size:14px;width:100%}#diPanel .di-actions{display:flex;flex-wrap:wrap;gap:8px;margin-top:10px}#diPanel .di-actions button{flex:0 1 auto}#diSummary{display:flex;flex-wrap:wrap;gap:8px;margin-top:12px}#diSummary span{border:1px solid var(--line);border-radius:999px;padding:6px 12px;font-size:13px;background:var(--panel2);color:var(--text)}#diSummary .di-err{color:var(--red)}#diSummary .di-new{color:var(--green)}#diSummary .di-dup,#diSummary .di-dupf{color:var(--gold)}.di-errors{margin:10px 0 0;padding:10px 12px;border:1px solid var(--red);border-radius:12px;color:var(--red);font-size:13px;line-height:1.9}.di-table-wrap{overflow:auto;max-height:420px;margin-top:10px;border:1px solid var(--line);border-radius:12px;-webkit-overflow-scrolling:touch}.di-table{border-collapse:collapse;width:100%;min-width:560px;font-size:13px}.di-table th,.di-table td{padding:8px 10px;border-bottom:1px solid var(--line);text-align:right;vertical-align:top}.di-table th{position:sticky;top:0;background:var(--panel);color:var(--muted);font-weight:600;z-index:1}.di-table td{color:var(--text);overflow-wrap:anywhere}.di-table td.di-msg{color:var(--muted);min-width:180px}.di-table tr.di-err td.di-msg{color:var(--red)}.di-badge{display:inline-block;border-radius:999px;padding:2px 10px;font-size:12px;white-space:nowrap;border:1px solid currentColor}.di-badge.di-new{color:var(--green)}.di-badge.di-dup,.di-badge.di-dupf{color:var(--gold)}.di-badge.di-err{color:var(--red)}#diResult{margin-top:10px;font-size:14px;color:var(--green)}#diPanel .hint,#diPanel small{font-size:12px}';

function panelsHtml(){
 const I=root.HesabyarDataImport;if(!I)return '';
 const options=Object.entries(I.ENTITIES).map(([k,v])=>'<option value="'+k+'">'+esc(v.label)+'</option>').join('');
 return '<style id="diStyle">'+STYLE+'</style>'+
 '<div class="panel di-panel" style="margin-top:12px" id="diPanel" data-restaurant-page="rest-setup-import" data-restaurant-group="setup"><div class="heading"><h3>ورود از اکسل</h3><span class="hint">منو، کالا، مشتری، تأمین‌کننده و موجودی اول دوره را یکجا از فایل CSV یا اکسل (XLSX) وارد کن؛ پیش از ثبت، هر ردیف بررسی و تکراری‌ها مشخص می‌شوند.</span></div>'+
 '<div class="di-row"><div class="field"><label for="diEntity">چه چیزی وارد می‌شود؟</label><select id="diEntity">'+options+'</select></div>'+
 '<div class="field"><label for="diMode">ردیف‌های تکراری</label><select id="diMode"><option value="skip">رد شوند (داده فعلی دست نمی‌خورد)</option><option value="update">به‌روزرسانی شوند</option></select></div>'+
 '<div class="field" id="diDateField" hidden><label for="diDate">تاریخ سند افتتاحیه</label><input id="diDate" maxlength="10" inputmode="numeric" placeholder="۱۴۰۵/۰۱/۰۱"></div></div>'+
 '<p class="hint" id="diEntityHint" style="margin:8px 0 0"></p>'+
 '<div class="di-actions"><button type="button" class="secondary" id="diTemplate">دریافت قالب CSV</button></div>'+
 '<div class="field" style="margin-top:10px"><label for="diFile">فایل CSV یا XLSX (حداکثر '+faNum(I.MAX_ROWS)+' ردیف)</label><input id="diFile" class="di-file" type="file" accept=".csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"></div>'+
 '<div id="diSummary" aria-live="polite"></div><div id="diFileErrors"></div><div id="diPreview"></div>'+
 '<div class="di-actions"><button type="button" class="primary" id="diCommit" disabled>ثبت</button><button type="button" class="secondary" id="diClear" hidden>پاک کردن پیش‌نمایش</button></div>'+
 '<div id="diResult" role="status"></div></div>';
}

let ctx=null,current=null,requestId=null,busy=false;
const $=id=>document.getElementById(id);
const newRequestId=()=>'import-'+(root.crypto?.randomUUID?root.crypto.randomUUID():Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,10));

function displayValue(col,v){if(v===null||v===undefined||v==='')return '';if(typeof v==='number')return col.type==='money'?faNum(v):faNum(v);if(col.type==='kind')return v==='service'?'خدمت':'کالا';if(col.type==='role')return v==='finished'?'محصول':'مواد اولیه';return faDigits(v)}
function rawValue(rec,col){return faDigits(String(rec?.[col.key]??'').trim())}
function plan(){const I=root.HesabyarDataImport;return current?I.planImport(current.preview,$('diMode').value):null}

function render(){
 const I=root.HesabyarDataImport,entity=$('diEntity').value,def=I.ENTITIES[entity];
 $('diEntityHint').textContent=def.hint;$('diDateField').hidden=entity!=='opening';
 const summary=$('diSummary'),errorsBox=$('diFileErrors'),box=$('diPreview'),commit=$('diCommit');
 $('diClear').hidden=!current;
 if(!current){summary.replaceChildren();errorsBox.replaceChildren();box.replaceChildren();commit.disabled=true;commit.textContent='ثبت';return}
 const {preview,fileErrors,fileName}=current,c=preview.counts,p=plan();
 summary.innerHTML='<span>'+esc(faDigits(fileName))+'</span><span>'+faNum(c.total)+' ردیف</span><span class="di-new">جدید: '+faNum(c.new)+'</span><span class="di-dup">تکراری: '+faNum(c.duplicate)+'</span><span class="di-dupf">تکرار در فایل: '+faNum(c.duplicateFile)+'</span><span class="di-err">خطا: '+faNum(c.error)+'</span>';
 errorsBox.innerHTML=fileErrors.length?'<div class="di-errors">'+fileErrors.map(e=>esc(faDigits(e))).join('<br>')+'</div>':(c.error?'<div class="di-errors">'+faNum(c.error)+' ردیف خطا دارد؛ فایل را اصلاح و دوباره بارگذاری کن. تا وقتی خطا هست، ثبت انجام نمی‌شود.</div>':'');
 const rows=preview.rows.slice(0,MAX_SHOWN);
 if(rows.length){
  const head='<tr><th>ردیف</th><th>وضعیت</th>'+def.columns.map(col=>'<th>'+esc(col.header)+'</th>').join('')+'<th>پیام</th></tr>';
  const body=rows.map(r=>{const [label,cls]=STATUS[r.status];const msg=[...r.errors,...(r.status==='duplicate'?[r.note+(p.update.includes(r)?' به‌روزرسانی می‌شود.':' رد می‌شود.')]:r.note?[r.note]:[]),...r.warnings].map(m=>esc(faDigits(m))).join('<br>');
   return '<tr class="'+cls+'" data-line="'+r.line+'"><td>'+faNum(r.line)+'</td><td><span class="di-badge '+cls+'">'+label+'</span></td>'+def.columns.map(col=>'<td>'+esc(r.status==='error'?rawValue(current.records[r.index],col):displayValue(col,r.values[col.key]))+'</td>').join('')+'<td class="di-msg">'+msg+'</td></tr>'}).join('');
  box.innerHTML='<div class="di-table-wrap"><table class="di-table" id="diTable"><thead>'+head+'</thead><tbody>'+body+'</tbody></table></div>'+(preview.rows.length>MAX_SHOWN?'<small class="hint">فقط '+faNum(MAX_SHOWN)+' ردیف نخست نمایش داده شد؛ همه ردیف‌ها بررسی و ثبت می‌شوند.</small>':'');
 }else box.replaceChildren();
 const writes=p.create.length+p.update.length,blocked=!!fileErrors.length||c.error>0||!writes;
 commit.disabled=blocked||busy;
 commit.textContent=writes?'ثبت '+faNum(p.create.length)+' جدید'+(p.update.length?' و به‌روزرسانی '+faNum(p.update.length):'')+(p.skip.length?' (رد '+faNum(p.skip.length)+')':''):'ردیفی برای ثبت نیست';
}

async function readFileRows(file){
 const I=root.HesabyarDataImport;
 if(file.size>I.MAX_FILE_BYTES)throw Error('حجم فایل بیش از ۱۰ مگابایت است.');
 const buffer=await file.arrayBuffer();
 if(I.isXlsxName(file.name))return I.readXlsx(new Uint8Array(buffer));
 if(/\.xls$/i.test(file.name))throw Error('قالب قدیمی XLS پشتیبانی نمی‌شود؛ در اکسل «Save As» را با «Excel Workbook (.xlsx)» یا «CSV UTF-8» بزن.');
 let text;
 try{text=new TextDecoder('utf-8',{fatal:true}).decode(buffer)}
 catch{try{text=new TextDecoder('windows-1256').decode(buffer)}catch{text=new TextDecoder('utf-8').decode(buffer)}}
 return I.parseCsv(text);
}

async function loadFile(){
 const file=$('diFile').files?.[0];$('diResult').textContent='';
 if(!file){current=null;render();return}
 const entity=$('diEntity').value;
 try{
  const rows=await readFileRows(file);
  const t=ctx.api.previewDataImport(entity,rows);
  current={entity,fileName:file.name,preview:t,records:t.records,fileErrors:t.fileErrors,rows};requestId=newRequestId();
 }catch(e){current={entity,fileName:file.name,preview:{entity,rows:[],counts:{total:0,new:0,duplicate:0,duplicateFile:0,error:0}},records:[],fileErrors:[e.message||String(e)],rows:[]};requestId=null}
 render();
}
function revalidate(){if(!current||!current.rows.length){render();return}const t=ctx.api.previewDataImport(current.entity,current.rows);current={...current,preview:t,records:t.records,fileErrors:t.fileErrors};render()}

function downloadTemplate(){
 const I=root.HesabyarDataImport,entity=$('diEntity').value,csv=ctx.api.dataImportTemplate(entity);
 const blob=new Blob([csv],{type:'text/csv;charset=utf-8'}),url=URL.createObjectURL(blob),a=document.createElement('a');
 a.href=url;a.download='hesabyar-import-'+entity+'.csv';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
 ctx.notify('قالب «'+I.ENTITIES[entity].label+'» دریافت شد؛ ستون‌های ستاره‌دار اجباری‌اند.');
}

/* قفل ثبت هم‌سو با قفل فرم‌های رستوران (#237/#238/#239): کلیک دوباره تا پایان ثبت پایدار نادیده گرفته می‌شود،
 * دکمه غیرفعال و aria-busy است و در finally حتماً آزاد می‌شود. requestId هم ارسال تکراری همان دسته را بی‌اثر می‌کند. */
async function commit(){
 if(!current||busy)return;
 busy=true;
 const button=$('diCommit'),panel=$('diPanel');
 button.disabled=true;button.setAttribute('aria-busy','true');panel?.setAttribute('aria-busy','true');
 let result;
 try{
  const entity=current.entity,mode=$('diMode').value;if(!requestId)requestId=newRequestId();
  result=await ctx.run(()=>ctx.api.importData(entity,current.records,{requestId,duplicates:mode,date:entity==='opening'?$('diDate').value:''}),r=>'ورود اطلاعات ثبت شد: '+faNum(r.created)+' جدید، '+faNum(r.updated)+' به‌روزرسانی، '+faNum(r.skipped)+' رد شده.');
  if(result){
   const label=root.HesabyarDataImport.ENTITIES[entity].label;
   $('diResult').textContent=label+': '+faNum(result.created)+' ردیف جدید، '+faNum(result.updated)+' به‌روزرسانی، '+faNum(result.skipped)+' رد شده'+(result.value?' · ارزش موجودی اول دوره '+faNum(result.value)+' تومان در یک سند افتتاحیه':'')+(result.replayed?' (این دسته قبلاً ثبت شده بود)':'')+'.';
   current=null;requestId=null;$('diFile').value='';
  }
 }finally{
  busy=false;button.removeAttribute('aria-busy');panel?.removeAttribute('aria-busy');
  render();
 }
}

function mount(c){
 ctx=c;if(!$('diPanel'))return;
 $('diDate').value=c.dateNow?.()||'';
 $('diEntity').onchange=()=>{current=null;requestId=null;$('diFile').value='';$('diResult').textContent='';render()};
 $('diMode').onchange=()=>{requestId=current?newRequestId():null;render()};
 $('diDate').oninput=()=>{if(current)requestId=newRequestId()};
 $('diTemplate').onclick=downloadTemplate;
 $('diFile').onchange=()=>{loadFile()};
 $('diCommit').onclick=()=>{commit()};
 $('diClear').onclick=()=>{current=null;requestId=null;$('diFile').value='';render()};
 render();
}
/* داده فعلی (کالا، منو، انبار، ایستگاه) پس از هر تغییر پنل عوض می‌شود؛ پیش‌نمایش باز با داده روز دوباره سنجیده می‌شود. */
function refresh(){if(ctx&&current&&!busy){try{revalidate()}catch(e){console.error('Import preview refresh failed.',e)}}}

const api={panelsHtml,mount,refresh,GROUP_MATCHERS:{setup:/ورود از اکسل/}};
root.HesabyarDataImportUI=api;
if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
