/* DB11405-inspired business accounting operations for Hesabyar.
   Persisted under hesabyar_* keys and therefore encrypted by vault-bootstrap.js. */
(function(){
'use strict';
const K={parties:'hesabyar_business_parties_v1',goods:'hesabyar_business_goods_v1',warehouses:'hesabyar_business_warehouses_v1',invoices:'hesabyar_business_invoices_v1',stock:'hesabyar_business_stock_ledger_v1',payments:'hesabyar_business_payments_v1',transfers:'hesabyar_business_transfers_v1',adjustments:'hesabyar_business_adjustments_v1',banks:'hesabyar_business_bank_accounts_v1',cheques:'hesabyar_business_cheques_v1',recipes:'hesabyar_business_recipes_v1',productions:'hesabyar_business_productions_v1',branches:'hesabyar_business_branches_v1',employees:'hesabyar_business_employees_v1',payroll:'hesabyar_business_payroll_v1',installments:'hesabyar_business_installments_v1',reconciliations:'hesabyar_business_reconciliations_v1',auditEvents:'hesabyar_business_audit_events_v1',costCenters:'hesabyar_business_cost_centers_v1',projects:'hesabyar_business_projects_v1',serials:'hesabyar_business_serials_v1',shifts:'hesabyar_business_shifts_v1',leads:'hesabyar_business_crm_leads_v1',attendance:'hesabyar_business_attendance_v1',leaves:'hesabyar_business_leaves_v1',eduCourses:'hesabyar_business_edu_courses_v1',eduEnrollments:'hesabyar_business_edu_enrollments_v1',workOrders:'hesabyar_business_work_orders_v1',contracts:'hesabyar_business_contracts_v1',ctrStatements:'hesabyar_business_contract_statements_v1',routes:'hesabyar_business_routes_v1',visits:'hesabyar_business_visits_v1',workCenters:'hesabyar_business_work_centers_v1',prodOrders:'hesabyar_business_prod_orders_v1',inspections:'hesabyar_business_inspections_v1',clinicProviders:'hesabyar_business_clinic_providers_v1',clinicAppointments:'hesabyar_business_clinic_appointments_v1'};
const BUSINESS_DRAFTS_KEY='hesabyar_business_drafts_v1';
const COMMISSION_RULES_KEY='hesabyar_business_sales_commission_rules_v1';
const RECOVERY_KEY='hesabyar_business_recovery_required_v1';let financialRecoveryRequired=false;try{financialRecoveryRequired=!!localStorage.getItem(RECOVERY_KEY)||window.__hesabyarRecoveryRequired===true}catch(error){financialRecoveryRequired=true}

const $=id=>document.getElementById(id),copy=x=>JSON.parse(JSON.stringify(x));
const makeId=()=>Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,9);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const digits=s=>String(s??'').replace(/[۰-۹]/g,d=>'۰۱۲۳۴۵۶۷۸۹'.indexOf(d)).replace(/[٠-٩]/g,d=>'٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[٬،]/g,'').replace(/٫/g,'.');
const money=s=>{const n=Number(digits(s));if(!Number.isSafeInteger(n)||n<0)throw Error('مبلغ باید عدد صحیح و غیرمنفی باشد.');return n};
const quantity=s=>{const n=Number(digits(s));if(!Number.isFinite(n)||n<=0||n>1e9||Math.round(n*1000)!==n*1000)throw Error('مقدار باید مثبت و حداکثر تا سه رقم اعشار باشد.');return n};
const quantityOrZero=s=>{const n=Number(digits(s||0));if(!Number.isFinite(n)||n<0||n>1e9||Math.round(n*1000)!==n*1000)throw Error('موجودی اول دوره معتبر نیست.');return n};
const fmt=n=>typeof window.fmt==='function'?window.fmt(Math.round(n)):new Intl.NumberFormat('fa-IR').format(Math.round(n));
const dateNow=()=>typeof todayJalali==='function'?todayJalali():new Date().toISOString().slice(0,10);
const stableBusinessPayload=value=>{if(Array.isArray(value))return value.map(stableBusinessPayload);if(value&&typeof value==='object'){const out={};for(const key of Object.keys(value).filter(k=>k!=='requestId'&&k!=='eventId').sort())if(value[key]!==undefined)out[key]=stableBusinessPayload(value[key]);return out}return value};
const businessPayloadFingerprint=value=>JSON.stringify(stableBusinessPayload(value));
function findBusinessReplay(records,operation,requestId,payload){
 if(requestId===undefined||requestId===null||requestId==='')return null;
 const id=String(requestId).trim();if(!id||id.length>128)throw Error('شناسه درخواست باید بین ۱ تا ۱۲۸ نویسه باشد.');
 const requestKey=operation+':'+id,requestHash=businessPayloadFingerprint(payload),existing=records.find(x=>x&&x.requestKey===requestKey);
 if(!existing)return null;
 if(existing.requestHash!==requestHash)throw Error('شناسه درخواست قبلاً با اطلاعات متفاوت استفاده شده است؛ درخواست جدید رد شد.');
 return existing;
}

function selectedWorkspaceIdForBusinessDraft(){try{const user=sessionStorage.getItem('hesabyar_account_user_v1')||'',id=sessionStorage.getItem('hesabyar_active_workspace_v1')||'';return user&&/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)?'workspace:'+id:'primary'}catch{return 'primary'}}
function readBusinessDraftsStrict(){
 const raw=localStorage.getItem(BUSINESS_DRAFTS_KEY);
 if(raw===null)return [];
 let rows;try{rows=JSON.parse(raw)}catch{throw Error('فهرست پیش‌نویس‌های بازرگانی آسیب‌دیده است؛ ذخیره یا ثبت جدید متوقف شد.')}
 if(!Array.isArray(rows)||rows.length>500)throw Error('ساختار فهرست پیش‌نویس‌های بازرگانی معتبر نیست.');
 for(const row of rows)if(!row||typeof row.id!=='string'||!['invoice','quick-sale'].includes(row.type)||!row.payload||typeof row.payload!=='object'||!['draft','committed'].includes(row.status))throw Error('یکی از پیش‌نویس‌های بازرگانی ساختار معتبر ندارد.');
 return rows;
}
function getBusinessDraft(draftId){
 const id=String(draftId||'');if(!/^[A-Za-z0-9_-]{8,128}$/.test(id))throw Error('شناسه پیش‌نویس معتبر نیست.');
 const row=readBusinessDraftsStrict().find(x=>x.id===id);
 return row?copy(row):null;
}
function listBusinessDrafts(type){
 if(type!==undefined&&!['invoice','quick-sale'].includes(type))throw Error('نوع پیش‌نویس معتبر نیست.');
 return readBusinessDraftsStrict().filter(x=>(!type||x.type===type)&&x.status==='draft').slice().sort((a,b)=>String(b.updatedAt).localeCompare(String(a.updatedAt))).map(x=>({id:x.id,type:x.type,updatedAt:x.updatedAt}));
}
async function saveBusinessDraft(type,payload,draftId){
 if(!['invoice','quick-sale'].includes(type)||!payload||typeof payload!=='object'||Array.isArray(payload))throw Error('اطلاعات پیش‌نویس معتبر نیست.');
 const id=draftId?String(draftId):(typeof crypto?.randomUUID==='function'?crypto.randomUUID():makeId()+'-'+makeId());
 if(!/^[A-Za-z0-9_-]{8,128}$/.test(id))throw Error('شناسه پیش‌نویس معتبر نیست.');
 const snapshot=JSON.stringify(payload);if(snapshot.length>100000)throw Error('حجم پیش‌نویس از سقف مجاز بیشتر است.');
 const localPrior=readBusinessDraftsStrict().find(x=>x.id===id);
 if(localPrior&&localPrior.status==='committed')throw Error('این پیش‌نویس قبلاً به سند قطعی تبدیل شده است و قابل ویرایش نیست.');
 if(localPrior&&localPrior.type===type&&JSON.stringify(localPrior.payload)===snapshot)return copy(localPrior);
 if(!navigator.locks||typeof navigator.locks.request!=='function')throw Error('این مرورگر قفل بین‌تبّی امن را پشتیبانی نمی‌کند؛ پیش‌نویس ذخیره نشد.');
 const vaultKey=selectedWorkspaceIdForBusinessDraft(),lockName='hesabyar-business-operation:'+vaultKey+':shared-operations';
 return navigator.locks.request(lockName,{mode:'exclusive'},async()=>{
  const assertCurrent=window.HesabyarVault?.assertCurrent;if(typeof assertCurrent!=='function')throw Error('بررسی تازگی مخزن امن در دسترس نیست.');
  try{await assertCurrent()}catch(error){
   if(!String(error?.message||error).includes('عقب'))throw error;
   await refreshBusinessStateFromVault();
   await assertCurrent();
  }
  const saved=await runDurableBusinessTransaction(()=>{
   const rows=readBusinessDraftsStrict(),prior=rows.find(x=>x.id===id);
   if(prior&&prior.status==='committed')throw Error('این پیش‌نویس قبلاً به سند قطعی تبدیل شده است و قابل ویرایش نیست.');
   if(prior&&prior.type!==type)throw Error('نوع پیش‌نویس قابل تغییر نیست.');
   const row={id,type,payload:JSON.parse(snapshot),status:'draft',createdAt:prior?.createdAt||new Date().toISOString(),updatedAt:new Date().toISOString()};
   save(BUSINESS_DRAFTS_KEY,[...rows.filter(x=>x.id!==id),row]);
   return copy(row);
  });
  const flush=window.HesabyarVault?.flush;
  if(typeof flush!=='function')throw Error('ذخیره پایدار پیش‌نویس در مخزن امن در دسترس نیست.');
  await flush.call(window.HesabyarVault);
  return saved;
 });
}
async function markBusinessDraftCommitted(draftId,documentId){
 const id=String(draftId||''),doc=String(documentId||'');
 if(!/^[A-Za-z0-9_-]{8,128}$/.test(id)||!doc||doc.length>160)throw Error('شناسه پیش‌نویس یا سند نهایی معتبر نیست.');
 return runDurableBusinessTransaction(()=>{
  const rows=readBusinessDraftsStrict(),prior=rows.find(x=>x.id===id);
  if(!prior)throw Error('پیش‌نویس برای نهایی‌سازی پیدا نشد.');
  if(prior.status==='committed'&&prior.documentId!==doc)throw Error('این پیش‌نویس قبلاً به سند دیگری متصل شده است.');
  const row={...prior,status:'committed',documentId:doc,updatedAt:new Date().toISOString()};
  save(BUSINESS_DRAFTS_KEY,rows.map(x=>x.id===id?row:x));
  return copy(row);
 });
}

function pendingBusinessRequestId(formKey,payload){
 const storageKey='hesabyar_pending_business_request_v1:'+String(formKey),fingerprint=businessPayloadFingerprint(payload);
 try{
  const prior=JSON.parse(sessionStorage.getItem(storageKey)||'null');
  if(prior&&prior.fingerprint===fingerprint&&typeof prior.id==='string'&&prior.id)return prior.id;
  const id=typeof crypto?.randomUUID==='function'?crypto.randomUUID():Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,14);
  sessionStorage.setItem(storageKey,JSON.stringify({id,fingerprint,createdAt:Date.now()}));return id;
 }catch(error){throw Error('ذخیره شناسه درخواست در این تب ممکن نیست؛ برای جلوگیری از ثبت تکراری، عملیات انجام نشد.')}
}
function clearPendingBusinessRequestId(formKey){
 try{sessionStorage.removeItem('hesabyar_pending_business_request_v1:'+String(formKey))}catch{}
}
function pendingBusinessDate(formKey){
 const storageKey='hesabyar_pending_business_date_v1:'+String(formKey);
 try{const prior=sessionStorage.getItem(storageKey);if(prior&&validDate(toIso(prior)))return prior;const date=dateNow();if(!validDate(toIso(date)))throw Error('تاریخ فروش سریع معتبر نیست.');sessionStorage.setItem(storageKey,date);return date}catch(error){throw Error('ذخیره تاریخ پیش‌نویس فروش سریع ممکن نیست؛ عملیات انجام نشد.')}
}
function clearPendingBusinessDate(formKey){try{sessionStorage.removeItem('hesabyar_pending_business_date_v1:'+String(formKey))}catch{}}
const todayIsoSafe=()=>typeof todayIso==='function'?todayIso():new Date().toISOString().slice(0,10);
const toIso=s=>typeof jalaliToIso==='function'?jalaliToIso(digits(s)):null;
const read=(key,fallback=[])=>{try{const x=JSON.parse(localStorage.getItem(key)||'null');return x===null?fallback:x}catch(e){return fallback}};
const save=(key,value)=>localStorage.setItem(key,JSON.stringify(value));
let parties=read(K.parties),goods=read(K.goods),warehouses=read(K.warehouses),invoices=read(K.invoices),stock=read(K.stock),payments=read(K.payments),transfers=read(K.transfers),adjustments=read(K.adjustments),banks=read(K.banks),cheques=read(K.cheques),recipes=read(K.recipes),productions=read(K.productions),branches=read(K.branches),employees=read(K.employees),payroll=read(K.payroll),installments=read(K.installments),reconciliations=read(K.reconciliations),costCenters=read(K.costCenters),projects=read(K.projects),auditEvents=read(K.auditEvents),serials=read(K.serials),shifts=read(K.shifts),leads=read(K.leads),attendance=read(K.attendance),leaves=read(K.leaves),eduCourses=read(K.eduCourses),eduEnrollments=read(K.eduEnrollments),workOrders=read(K.workOrders),contracts=read(K.contracts),ctrStatements=read(K.ctrStatements),routes=read(K.routes),visits=read(K.visits),workCenters=read(K.workCenters),prodOrders=read(K.prodOrders),inspections=read(K.inspections),clinicProviders=read(K.clinicProviders),clinicAppointments=read(K.clinicAppointments);
if(!Array.isArray(parties))parties=[];if(!Array.isArray(goods))goods=[];if(!Array.isArray(warehouses))warehouses=[];if(!Array.isArray(invoices))invoices=[];if(!Array.isArray(stock))stock=[];if(!Array.isArray(payments))payments=[];if(!Array.isArray(transfers))transfers=[];if(!Array.isArray(adjustments))adjustments=[];if(!Array.isArray(banks))banks=[];if(!Array.isArray(cheques))cheques=[];if(!Array.isArray(recipes))recipes=[];if(!Array.isArray(productions))productions=[];if(!Array.isArray(branches))branches=[];if(!Array.isArray(employees))employees=[];if(!Array.isArray(payroll))payroll=[];if(!Array.isArray(installments))installments=[];if(!Array.isArray(reconciliations))reconciliations=[];if(!Array.isArray(costCenters))costCenters=[];if(!Array.isArray(projects))projects=[];if(!Array.isArray(auditEvents))auditEvents=[];if(!Array.isArray(serials))serials=[];if(!Array.isArray(shifts))shifts=[];if(!Array.isArray(leads))leads=[];if(!Array.isArray(attendance))attendance=[];if(!Array.isArray(leaves))leaves=[];if(!Array.isArray(eduCourses))eduCourses=[];if(!Array.isArray(eduEnrollments))eduEnrollments=[];if(!Array.isArray(workOrders))workOrders=[];if(!Array.isArray(contracts))contracts=[];if(!Array.isArray(ctrStatements))ctrStatements=[];if(!Array.isArray(routes))routes=[];if(!Array.isArray(visits))visits=[];if(!Array.isArray(workCenters))workCenters=[];if(!Array.isArray(prodOrders))prodOrders=[];if(!Array.isArray(inspections))inspections=[];if(!Array.isArray(clinicProviders))clinicProviders=[];if(!Array.isArray(clinicAppointments))clinicAppointments=[];
const TYPES={sale:'فروش',purchase:'خرید',sale_return:'برگشت از فروش',purchase_return:'برگشت از خرید'};const PRICE_GROUPS={consumer:'مصرف‌کننده',retail:'خرده‌فروش',wholesale:'عمده‌فروش',agent:'نماینده'};
const COA=[{code:'1102',name:'چک‌های دریافتنی',type:'asset'},{code:'1103',name:'حسن‌انجام‌کار دریافتنی',type:'asset'},{code:'1301',name:'موجودی مواد اولیه',type:'asset'},{code:'1302',name:'موجودی محصولات ساخته‌شده',type:'asset'},{code:'1401',name:'مالیات بر ارزش افزوده خرید',type:'asset'},{code:'2002',name:'حساب‌های پرداختنی تجاری',type:'liability'},{code:'2102',name:'چک‌های پرداختنی',type:'liability'},{code:'2202',name:'مالیات بر ارزش افزوده فروش',type:'liability'},{code:'2301',name:'پیش‌دریافت از مشتریان',type:'liability'},{code:'4010',name:'برگشت از فروش و تخفیفات',type:'revenue'},{code:'5101',name:'هزینه حقوق و دستمزد',type:'expense'},{code:'5103',name:'هزینه پورسانت فروش',type:'expense'},{code:'5102',name:'بهای تمام‌شده کالای فروش‌رفته',type:'expense'},{code:'2003',name:'کسورات حقوق پرداختنی',type:'liability'}];
const LEGACY_BUSINESS_CHART_SOURCE='business:db11405';
const businessChartSource=code=>LEGACY_BUSINESS_CHART_SOURCE+':'+String(code);
const isBusinessChartSource=(account,code)=>!!account&&(account.sourceKey===businessChartSource(code)||account.sourceKey===LEGACY_BUSINESS_CHART_SOURCE);
function ensureChart(){if(typeof chartAccounts==='undefined'||!Array.isArray(chartAccounts)||typeof journalEntries==='undefined'||!Array.isArray(journalEntries))throw Error('هسته دفتر کل هنوز آماده نیست.');const staged=copy(chartAccounts);for(const a of COA){const index=staged.findIndex(x=>String(x.code)===a.code),existing=index>=0?staged[index]:null;if(existing){if(existing.type!==a.type)throw Error('ماهیت حساب '+a.code+' با دفتر کل سازگار نیست؛ اصلاح خودکار مجاز نیست.');if(existing.sourceKey===LEGACY_BUSINESS_CHART_SOURCE&&existing.name===a.name)staged[index]={...existing,sourceKey:businessChartSource(a.code)};continue;}staged.push({...a,sourceKey:businessChartSource(a.code)});}const cheque=staged.find(x=>String(x.code)==='2102');if(cheque&&(cheque.type!=='liability'||(cheque.name!=='چک‌های پرداختنی'&&!isBusinessChartSource(cheque,'2102'))))throw Error('کد ۲۱۰۲ برای حساب دیگری استفاده شده است؛ اصلاح خودکار مجاز نیست.');const outputVat=staged.find(x=>String(x.code)==='2202');if(outputVat&&(outputVat.type!=='liability'||(outputVat.name!=='مالیات بر ارزش افزوده فروش'&&!isBusinessChartSource(outputVat,'2202'))))throw Error('کد ۲۲۰۲ برای حساب دیگری استفاده شده است؛ اصلاح خودکار مجاز نیست.');const retention=staged.find(x=>String(x.code)==='1103');if(retention&&(retention.type!=='asset'||(retention.name!=='حسن‌انجام‌کار دریافتنی'&&!isBusinessChartSource(retention,'1103'))))throw Error('کد ۱۱۰۳ برای حساب دیگری استفاده شده است؛ اصلاح خودکار مجاز نیست.');const advance=staged.find(x=>String(x.code)==='2301');if(advance&&(advance.type!=='liability'||(advance.name!=='پیش‌دریافت از مشتریان'&&!isBusinessChartSource(advance,'2301'))))throw Error('کد ۲۳۰۱ برای حساب دیگری استفاده شده است؛ اصلاح خودکار مجاز نیست.');const commission=staged.find(x=>String(x.code)==='5103');if(commission&&(commission.type!=='expense'||(commission.name!=='هزینه پورسانت فروش'&&!isBusinessChartSource(commission,'5103'))))throw Error('کد ۵۱۰۳ برای حساب دیگری استفاده شده است؛ اصلاح خودکار مجاز نیست.');return staged}
function migrateChequePayableAccount(options={}){const oldCode='2101',newCode='2102',chart=copy(chartAccounts),existing=chart.find(x=>String(x.code)===newCode);if(existing&&(existing.type!=='liability'||(existing.name!=='چک‌های پرداختنی'&&!isBusinessChartSource(existing,newCode))))throw Error('کد ۲۱۰۲ قبلاً برای حساب دیگری استفاده شده؛ مهاجرت متوقف شد.');if(!existing)chart.push({code:newCode,name:'چک‌های پرداختنی',type:'liability',sourceKey:businessChartSource(newCode)});else if(existing.sourceKey===LEGACY_BUSINESS_CHART_SOURCE&&existing.name==='چک‌های پرداختنی')chart[chart.findIndex(x=>String(x.code)===newCode)]={...existing,sourceKey:businessChartSource(newCode)};let voucherCount=0,lineCount=0;const journal=journalEntries.map(v=>{if(!v||typeof v.sourceKey!=='string'||!v.sourceKey.startsWith('business:cheque:')||!Array.isArray(v.lines))return v;let changed=false;const lines=v.lines.map(line=>{if(String(line&&line.accountCode)!==oldCode)return line;changed=true;lineCount++;return {...line,accountCode:newCode}});if(changed){voucherCount++;return {...v,lines}}return v});const report={from:oldCode,to:newCode,voucherCount,lineCount,alreadyApplied:!!existing&&voucherCount===0,dryRun:options.dryRun===true};if(options.dryRun===true)return report;const chartChanged=JSON.stringify(chart)!==JSON.stringify(chartAccounts);if(chartChanged||voucherCount){const audit=createAuditEvent('account.chart-migration.cheque-payable',{from:oldCode,to:newCode,voucherCount,lineCount,chartChanged});atomicPersist({chartAccounts:chart,journalEntries:journal,auditEvents:[...auditEvents,audit]})}return report}
function migrateBusinessVatEntries(entries=journalEntries,invoiceRows=invoices){const byId=new Map(invoiceRows.map(x=>[String(x.id),x]));let voucherCount=0,lineCount=0;const next=entries.map(v=>{const match=/^business:invoice:(.+)$/.exec(String(v&&v.sourceKey||'')),invoice=match&&byId.get(match[1]);if(!invoice||!['sale','sale_return'].includes(invoice.type)||Number(invoice.tax||0)<=0||!Array.isArray(v.lines))return v;let changed=false;const lines=v.lines.map(line=>{if(String(line&&line.accountCode)!=='2201')return line;changed=true;lineCount++;return {...line,accountCode:'2202'}});if(changed){voucherCount++;return {...v,lines}}return v});return {entries:next,voucherCount,lineCount}}
function migrateBusinessVatAccount(options={}){const chart=ensureChart(),migration=migrateBusinessVatEntries();const report={from:'2201',to:'2202',voucherCount:migration.voucherCount,lineCount:migration.lineCount,dryRun:options.dryRun===true};if(options.dryRun===true)return report;const chartChanged=JSON.stringify(chart)!==JSON.stringify(chartAccounts);if(chartChanged||migration.voucherCount){const audit=createAuditEvent('account.chart-migration.business-vat',{from:'2201',to:'2202',voucherCount:migration.voucherCount,lineCount:migration.lineCount});atomicPersist({chartAccounts:chart,journalEntries:migration.entries,auditEvents:[...auditEvents,audit]})}return report}
function normalizeDimensions(d={}){const branchId=d.branchId?String(d.branchId):null,costCenterId=d.costCenterId?String(d.costCenterId):null,projectId=d.projectId?String(d.projectId):null,branch=branchId&&branches.find(x=>x.id===branchId&&x.active!==false),project=projectId&&projects.find(x=>x.id===projectId&&x.active!==false);if(branchId&&!branch)throw Error('شعبه انتخاب‌شده معتبر یا فعال نیست.');if(projectId&&!project)throw Error('پروژه انتخاب‌شده معتبر یا فعال نیست.');if(project&&project.costCenterId&&costCenterId&&project.costCenterId!==costCenterId)throw Error('مرکز هزینه با مرکز هزینه تعریف‌شده برای پروژه همخوانی ندارد.');const resolvedCenter=costCenterId||(project?.costCenterId||null);if(resolvedCenter&&!costCenters.some(x=>x.id===resolvedCenter&&x.active!==false))throw Error('مرکز هزینه انتخاب‌شده معتبر یا فعال نیست.');const result={costCenterId:resolvedCenter,projectId};if(branchId)result.branchId=branchId;return result;}
function createCostCenter(d){const name=String(d.name||'').trim(),code=String(d.code||'').trim();if(name.length<2||name.length>100)throw Error('نام مرکز هزینه باید بین ۲ تا ۱۰۰ نویسه باشد.');if(code.length>30||code&&costCenters.some(x=>String(x.code||'').toLowerCase()===code.toLowerCase()))throw Error('کد مرکز هزینه تکراری یا نامعتبر است.');const row={id:makeId(),name,code,description:String(d.description||'').trim().slice(0,240),active:true,createdAt:new Date().toISOString()};atomicPersist({costCenters:[...costCenters,row]});return row;}
function createProject(d){const name=String(d.name||'').trim(),code=String(d.code||'').trim(),budget=money(d.budget||0),costCenterId=d.costCenterId?String(d.costCenterId):null,startDate=d.startDate?toIso(d.startDate):null,endDate=d.endDate?toIso(d.endDate):null;if(name.length<2||name.length>120)throw Error('نام پروژه باید بین ۲ تا ۱۲۰ نویسه باشد.');if(code.length>30||code&&projects.some(x=>String(x.code||'').toLowerCase()===code.toLowerCase()))throw Error('کد پروژه تکراری یا نامعتبر است.');if(costCenterId&&!costCenters.some(x=>x.id===costCenterId&&x.active!==false))throw Error('مرکز هزینه پروژه معتبر نیست.');if(d.startDate&&!validDate(startDate)||d.endDate&&!validDate(endDate)||startDate&&endDate&&startDate>endDate)throw Error('بازه زمانی پروژه معتبر نیست.');const row={id:makeId(),name,code,budget,costCenterId,startDate,endDate,description:String(d.description||'').trim().slice(0,300),active:true,createdAt:new Date().toISOString()};atomicPersist({projects:[...projects,row]});return row;}
function validDate(v){return typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v+'T12:00:00'))&&new Date(v+'T12:00:00').toISOString().slice(0,10)===v}
function calcLine(line){const q=quantity(line.quantity),p=money(line.unitPrice),d=money(line.discount||0),base=Math.round(q*p);if(!Number.isSafeInteger(base)||d>base)throw Error('تخفیف از مبلغ ردیف بیشتر است یا محاسبه خارج از محدوده است.');const net=base-d,r=Number(line.taxRate||0);if(!Number.isFinite(r)||r<0||r>100)throw Error('نرخ مالیات باید بین صفر تا ۱۰۰ باشد.');const adj=line.taxRoundingAdjustment==null?0:Number(line.taxRoundingAdjustment);if(!Number.isInteger(adj)||adj<-1||adj>1||adj!==0&&r===0)throw Error('تعدیل گرد کردن مالیات ردیف فقط ۱−، ۰ یا ۱ و برای ردیف مشمول مالیات مجاز است.');const tax=Math.round(net*r/100)+adj,total=net+tax;if(tax<0)throw Error('مالیات ردیف نمی‌تواند منفی باشد.');if(!Number.isSafeInteger(total))throw Error('مبلغ ردیف خارج از محدوده عدد صحیح امن است.');const out={...line,quantity:q,unitPrice:p,discount:d,net,tax,total};if(adj)out.taxRoundingAdjustment=adj;else delete out.taxRoundingAdjustment;return out}
function calculateInvoice(lines){if(!Array.isArray(lines)||!lines.length)throw Error('فاکتور باید حداقل یک ردیف داشته باشد.');const rows=lines.map(calcLine),sum=k=>rows.reduce((n,x)=>{const v=n+x[k];if(!Number.isSafeInteger(v))throw Error('جمع فاکتور از محدوده عدد صحیح امن خارج است.');return v},0);return {lines:rows,net:sum('net'),tax:sum('tax'),total:sum('total')}}
function stockBalance(goodsId,warehouseId,ledger=stock){return ledger.filter(x=>x.goodsId===goodsId&&(!warehouseId||x.warehouseId===warehouseId)).reduce((n,x)=>n+Number(x.quantity||0),0)}
function averageUnitCost(goodsId,warehouseId,ledger=stock){const rows=ledger.filter(x=>x.goodsId===goodsId&&x.warehouseId===warehouseId);const q=rows.reduce((n,x)=>n+Number(x.quantity||0),0),value=rows.reduce((n,x)=>n+Number(x.quantity||0)*Number(x.unitCost||0),0);return q>0?Math.max(0,value/q):0}
function stockCarryingValue(goodsId,warehouseId,ledger=stock){return ledger.filter(x=>x.goodsId===goodsId&&x.warehouseId===warehouseId).reduce((n,x)=>n+Number(x.quantity||0)*Number(x.unitCost||0),0)}
function applyStockMovement(ledger,movement){if(!movement||!movement.goodsId||!movement.warehouseId||!Number.isFinite(movement.quantity)||movement.quantity===0)throw Error('گردش موجودی معتبر نیست.');const next=ledger.concat({...movement,id:movement.id||makeId()});if(stockBalance(movement.goodsId,movement.warehouseId,next)<-0.0001)throw Error('موجودی کالا در انبار انتخاب‌شده کافی نیست.');return next}
function makeVoucher({voucherId,date,description,lines,sourceKey,costCenterId=null,projectId=null,branchId=null}){const headerDimensions=normalizeDimensions({branchId,costCenterId,projectId}),clean=lines.filter(x=>Number(x.debit||0)||Number(x.credit||0)).map(x=>{const dimensions=normalizeDimensions({branchId:x.branchId??headerDimensions.branchId,costCenterId:x.costCenterId??headerDimensions.costCenterId,projectId:x.projectId??headerDimensions.projectId});const row={accountCode:String(x.accountCode),debit:Number(x.debit||0),credit:Number(x.credit||0),costCenterId:dimensions.costCenterId,projectId:dimensions.projectId};if(dimensions.branchId)row.branchId=dimensions.branchId;return row});let debit=0,credit=0;for(const x of clean){if(!Number.isSafeInteger(x.debit)||!Number.isSafeInteger(x.credit)||x.debit<0||x.credit<0||(x.debit&&x.credit))throw Error('ردیف سند حسابداری معتبر نیست.');debit+=x.debit;credit+=x.credit}if(clean.length<2||debit<=0||debit!==credit||!Number.isSafeInteger(debit))throw Error('سند حاصل از عملیات باید حداقل دو ردیف و توازن کامل داشته باشد.');const voucher={id:voucherId,date,ref:'BUS-'+voucherId.slice(-8),description,lines:clean,sourceKey,costCenterId:headerDimensions.costCenterId,projectId:headerDimensions.projectId,createdAt:new Date().toISOString()};if(headerDimensions.branchId)voucher.branchId=headerDimensions.branchId;return voucher}
function stableFinancialValue(value){if(Array.isArray(value))return '['+value.map(stableFinancialValue).join(',')+']';if(value&&typeof value==='object')return '{'+Object.keys(value).sort().map(k=>JSON.stringify(k)+':'+stableFinancialValue(value[k])).join(',')+'}';return JSON.stringify(value)}
async function commitExternalVoucher(input){
 if(!input||typeof input!=='object'||Array.isArray(input))throw Error('سند مالی متمرکز ساختار معتبر ندارد.');
 const sourceKey=String(input.sourceKey||''),posting=input.posting;
 if(!sourceKey.startsWith('financial-posting:')||sourceKey.length>700||!posting||posting.version!==1||typeof posting.key!=='string'||typeof posting.fingerprint!=='string'||typeof posting.operationId!=='string'||!posting.operationId.trim()||typeof posting.source!=='string'||!posting.source.trim()||typeof posting.sourceId!=='string'||!posting.sourceId.trim()||Object.keys(posting).some(k=>!['version','key','fingerprint','operationId','source','sourceId'].includes(k)))throw Error('شناسه یکتای سند مالی متمرکز معتبر نیست.');
 if(!Array.isArray(input.lines)||input.lines.length<2||input.lines.length>500)throw Error('سند مالی متمرکز باید بین ۲ تا ۵۰۰ ردیف داشته باشد.');
 for(const line of input.lines){const code=String(line&&line.accountCode||'');if(!chartAccounts.some(a=>a&&String(a.code)===code&&a.active!==false))throw Error('کد حساب '+code+' وجود ندارد یا غیرفعال است.')}
 if(!validDate(input.date))throw Error('تاریخ سند مالی متمرکز معتبر نیست.');
 const description=String(input.description||'').trim();
 if(!description||description.length>240)throw Error('شرح سند مالی متمرکز معتبر نیست.');
 const headerDimensions=normalizeDimensions({branchId:input.branchId||null,costCenterId:input.costCenterId||null,projectId:input.projectId||null});
 const voucher=makeVoucher({voucherId:String(input.id??makeId()),date:input.date,description,lines:input.lines,sourceKey,branchId:headerDimensions.branchId,costCenterId:headerDimensions.costCenterId,projectId:headerDimensions.projectId});
 const canonicalLines=voucher.lines.map(line=>{const row={accountCode:String(line.accountCode),debit:Number(line.debit),credit:Number(line.credit)};if(line.branchId)row.branchId=line.branchId;if(line.costCenterId)row.costCenterId=line.costCenterId;if(line.projectId)row.projectId=line.projectId;return row});
 const debit=canonicalLines.reduce((sum,line)=>sum+line.debit,0),credit=canonicalLines.reduce((sum,line)=>sum+line.credit,0);
 if(!Number.isSafeInteger(debit)||!Number.isSafeInteger(credit)||debit<=0||debit!==credit)throw Error('جمع سند مالی متمرکز معتبر نیست.');
 const canonical={operationId:posting.operationId.trim(),source:posting.source.trim(),sourceId:posting.sourceId.trim(),occurredOn:input.date,description,dimensions:headerDimensions,lines:canonicalLines,debit,credit};
 const expectedKey=stableFinancialValue([canonical.source,canonical.sourceId,canonical.operationId]);
 if(posting.key!==expectedKey||sourceKey!=='financial-posting:'+expectedKey)throw Error('کلید یکتای سند با شناسه عملیات و مبدأ همخوانی ندارد.');
 if(posting.fingerprint!==stableFinancialValue(canonical))throw Error('اثر انگشت سند مالی با محتوای واقعی سند همخوانی ندارد.');
 const existing=journalEntries.find(v=>v&&(v.sourceKey===sourceKey||v.posting?.key===posting.key));
 if(existing){if(existing.posting?.version===1&&existing.posting.fingerprint===posting.fingerprint)return {status:'already_posted',voucher:copy(existing)};throw Error('شناسه عملیات مالی قبلاً با محتوای متفاوت ثبت شده است.')}
 const previousJournal=copy(journalEntries),previousChart=copy(chartAccounts);
 voucher.ref=String(input.ref||voucher.ref);voucher.status='posted';voucher.posting=copy(posting);voucher.createdAt=String(input.createdAt||new Date().toISOString());
 const flush=async()=>{const vault=window.HesabyarVault;if(typeof vault?.flush==='function')await vault.flush()};
 try{atomicPersist({voucher});await flush();const saved=journalEntries.find(v=>v&&v.sourceKey===sourceKey);return {status:'posted',voucher:copy(saved||voucher)}}
 catch(error){if(error&&error.code==='HESABYAR_RECOVERY_REQUIRED')throw error;if(!journalEntries.some(v=>v&&v.sourceKey===sourceKey))throw error;try{atomicPersist({journalEntries:previousJournal,chartAccounts:previousChart});await flush()}catch(rollbackError){markBusinessRecoveryRequired(error,['hesabyar_journal_entries_v1','hesabyar_chart_accounts_v1','vault.flush']);const failure=new Error('ذخیره سند مالی متمرکز یا بازگردانی آن ناموفق بود؛ ثبت مالی تا بازیابی و بررسی دفتر کل متوقف شد.');failure.code='HESABYAR_RECOVERY_REQUIRED';failure.cause=error;failure.rollbackError=rollbackError;throw failure}throw error}
}
function voucherLines(type,total,paid,cashCode,net,tax,cost,costAccounts,inventoryAmounts,serviceAmount=0){const due=total-paid,a=[];const add=(accountCode,debit=0,credit=0)=>{if(debit||credit)a.push({accountCode,debit,credit})};const inventory=costAccounts&&Object.keys(costAccounts).length?costAccounts:{'1301':cost},purchases=inventoryAmounts&&Object.keys(inventoryAmounts).length?inventoryAmounts:{'1301':Math.max(0,net-serviceAmount)};if(type==='sale'){add(cashCode,paid);add('1101',due);add('4001',0,net);add('2202',0,tax);add('5102',cost);Object.entries(inventory).forEach(([code,value])=>add(code,0,value))}else if(type==='purchase'){Object.entries(purchases).forEach(([code,value])=>add(code,value));if(serviceAmount)add('5001',serviceAmount);add('1401',tax);add(cashCode,0,paid);add('2002',0,due)}else if(type==='sale_return'){add('4010',net);add('2202',tax);add(cashCode,0,paid);add('2001',0,due);Object.entries(inventory).forEach(([code,value])=>add(code,value,0));add('5102',0,cost)}else if(type==='purchase_return'){add(cashCode,paid);add('1101',due);Object.entries(purchases).forEach(([code,value])=>add(code,0,value));if(serviceAmount)add('5001',0,serviceAmount);add('1401',0,tax)}else throw Error('نوع فاکتور برای ساخت سند معتبر نیست.');return a}
function createAuditEvent(action,details={}){return {id:makeId(),action,details:copy(details),createdAt:new Date().toISOString()}}
function getRecoveryStatus(){try{const raw=localStorage.getItem(RECOVERY_KEY),marker=raw?JSON.parse(raw):null;return {required:financialRecoveryRequired||window.__hesabyarRecoveryRequired===true||!!marker,marker,storageReadable:true}}catch(error){return {required:true,marker:null,storageReadable:false}}}
function markBusinessRecoveryRequired(error,failedKeys){financialRecoveryRequired=true;try{window.__hesabyarRecoveryRequired=true}catch(_){}const marker={version:1,required:true,createdAt:new Date().toISOString(),message:String(error&&error.message||error).slice(0,300),failedKeys:[...failedKeys]};try{localStorage.setItem(RECOVERY_KEY,JSON.stringify(marker))}catch(markerError){console.error('Could not persist Hesabyar recovery marker; current tab remains locked.',markerError)}}
async function verifyRecoveryAfterRestore(options={}){if(options.backupRestored!==true)throw Error('برای بازکردن قفل، ابتدا نسخه پشتیبان معتبر را بازیابی و سپس تأیید کن.');if(typeof syncAccountingSources!=='function')throw Error('سرویس همگام‌سازی دفتر کل در دسترس نیست؛ قفل بازیابی حفظ شد.');const syncResult=syncAccountingSources();if(syncResult===false)throw Error('همگام‌سازی دفتر کل پس از بازیابی ناموفق بود؛ قفل حفظ شد.');for(const key of Object.values(K)){const raw=localStorage.getItem(key);if(raw!==null){let value;try{value=JSON.parse(raw)}catch(error){throw Error('داده ذخیره‌شده '+key+' پس از بازیابی JSON معتبر نیست؛ قفل حفظ شد.')}if(!Array.isArray(value))throw Error('ساختار داده '+key+' پس از بازیابی معتبر نیست؛ قفل حفظ شد.')}}if(!Array.isArray(chartAccounts)||!Array.isArray(journalEntries))throw Error('ساختار دفتر کل پس از بازیابی معتبر نیست؛ قفل حفظ شد.');const seen=new Set();for(const account of chartAccounts){const code=String(account&&account.code||'');if(!code||seen.has(code))throw Error('کد حساب تکراری یا نامعتبر است؛ قفل حفظ شد.');seen.add(code)}for(const voucher of journalEntries){if(!Array.isArray(voucher.lines)||voucher.lines.length<2)throw Error('یکی از اسناد دفتر کل ردیف معتبر ندارد؛ قفل حفظ شد.');let debit=0,credit=0;for(const line of voucher.lines){const d=Number(line.debit||0),c=Number(line.credit||0);if(!Number.isSafeInteger(d)||!Number.isSafeInteger(c)||d<0||c<0)throw Error('مبلغ یکی از ردیف‌های دفتر کل معتبر نیست؛ قفل حفظ شد.');debit+=d;credit+=c}if(!Number.isSafeInteger(debit)||!Number.isSafeInteger(credit)||debit!==credit)throw Error('یکی از اسناد دفتر کل توازن ندارد؛ قفل حفظ شد.')}const previousMarker=getRecoveryStatus().marker;localStorage.removeItem(RECOVERY_KEY);const flush=window.HesabyarVault?.flush;try{if(typeof flush==='function')await flush()}catch(error){financialRecoveryRequired=true;try{window.__hesabyarRecoveryRequired=true}catch(_){}const marker=previousMarker&&previousMarker.required?previousMarker:{version:1,required:true,source:'recovery-verification',createdAt:new Date().toISOString(),message:'تأیید رفع قفل بازیابی در مخزن رمزگذاری‌شده ذخیره نشد.',failedKeys:['recovery-marker.flush']};try{localStorage.setItem(RECOVERY_KEY,JSON.stringify(marker));if(typeof flush==='function')await flush()}catch(rollbackError){console.error('Could not persist the recovery lock after verification flush failed.',rollbackError)}const failure=new Error('ذخیره تأیید بازیابی ناموفق بود؛ قفل مالی حفظ شد. '+(error&&error.message||''));failure.code='HESABYAR_RECOVERY_REQUIRED';failure.cause=error;throw failure}financialRecoveryRequired=false;try{window.__hesabyarRecoveryRequired=false}catch(_){}return {required:false,verified:true,checkedVouchers:journalEntries.length,checkedAccounts:chartAccounts.length}}
function atomicPersist(next){
 if(next&&next.voucher&&window.HesabyarAccountingPeriods&&typeof window.HesabyarAccountingPeriods.assertOpen==='function')window.HesabyarAccountingPeriods.assertOpen(next.voucher.date,'ثبت سند عملیات کسب‌وکار');
 if(financialRecoveryRequired||getRecoveryStatus().required){financialRecoveryRequired=true;throw Error('ثبت عملیات مالی متوقف است؛ ابتدا نسخه پشتیبان معتبر را بازیابی و وضعیت بازیابی حساب‌یار را تأیید کن.')} 
 const keys=[...Object.values(K),'hesabyar_chart_accounts_v1','hesabyar_journal_entries_v1'];
 const before=keys.map(key=>localStorage.getItem(key));
 const memoryBefore={
  parties:copy(parties),goods:copy(goods),warehouses:copy(warehouses),invoices:copy(invoices),stock:copy(stock),
  payments:copy(payments),transfers:copy(transfers),adjustments:copy(adjustments),banks:copy(banks),cheques:copy(cheques),
  recipes:copy(recipes),productions:copy(productions),branches:copy(branches),employees:copy(employees),payroll:copy(payroll),
  installments:copy(installments),reconciliations:copy(reconciliations),costCenters:copy(costCenters),projects:copy(projects),
  auditEvents:copy(auditEvents),serials:copy(serials),shifts:copy(shifts),leads:copy(leads),attendance:copy(attendance),leaves:copy(leaves),eduCourses:copy(eduCourses),eduEnrollments:copy(eduEnrollments),workOrders:copy(workOrders),contracts:copy(contracts),ctrStatements:copy(ctrStatements),routes:copy(routes),visits:copy(visits),workCenters:copy(workCenters),prodOrders:copy(prodOrders),inspections:copy(inspections),clinicProviders:copy(clinicProviders),clinicAppointments:copy(clinicAppointments),
  chartAccounts:typeof chartAccounts!=='undefined'?copy(chartAccounts):null,
  journalEntries:typeof journalEntries!=='undefined'?copy(journalEntries):null
 };
 try{
  parties=next.parties??parties;goods=next.goods??goods;warehouses=next.warehouses??warehouses;
  invoices=next.invoices??invoices;stock=next.stock??stock;payments=next.payments??payments;
  transfers=next.transfers??transfers;adjustments=next.adjustments??adjustments;banks=next.banks??banks;
  cheques=next.cheques??cheques;recipes=next.recipes??recipes;productions=next.productions??productions;
  branches=next.branches??branches;employees=next.employees??employees;payroll=next.payroll??payroll;
  installments=next.installments??installments;reconciliations=next.reconciliations??reconciliations;
  costCenters=next.costCenters??costCenters;projects=next.projects??projects;auditEvents=next.auditEvents??auditEvents;
  serials=next.serials??serials;shifts=next.shifts??shifts;leads=next.leads??leads;attendance=next.attendance??attendance;leaves=next.leaves??leaves;eduCourses=next.eduCourses??eduCourses;eduEnrollments=next.eduEnrollments??eduEnrollments;workOrders=next.workOrders??workOrders;contracts=next.contracts??contracts;ctrStatements=next.ctrStatements??ctrStatements;routes=next.routes??routes;visits=next.visits??visits;workCenters=next.workCenters??workCenters;prodOrders=next.prodOrders??prodOrders;inspections=next.inspections??inspections;clinicProviders=next.clinicProviders??clinicProviders;clinicAppointments=next.clinicAppointments??clinicAppointments;
  save(K.parties,parties);save(K.goods,goods);save(K.warehouses,warehouses);save(K.invoices,invoices);
  save(K.stock,stock);save(K.payments,payments);save(K.transfers,transfers);save(K.adjustments,adjustments);
  save(K.banks,banks);save(K.cheques,cheques);save(K.recipes,recipes);save(K.productions,productions);
  save(K.branches,branches);save(K.employees,employees);save(K.payroll,payroll);save(K.installments,installments);
  save(K.reconciliations,reconciliations);save(K.costCenters,costCenters);save(K.projects,projects);
  save(K.auditEvents,auditEvents);save(K.serials,serials);save(K.shifts,shifts);save(K.leads,leads);save(K.attendance,attendance);save(K.leaves,leaves);save(K.eduCourses,eduCourses);save(K.eduEnrollments,eduEnrollments);save(K.workOrders,workOrders);save(K.contracts,contracts);save(K.ctrStatements,ctrStatements);save(K.routes,routes);save(K.visits,visits);save(K.workCenters,workCenters);save(K.prodOrders,prodOrders);save(K.inspections,inspections);save(K.clinicProviders,clinicProviders);save(K.clinicAppointments,clinicAppointments);
  if(next.chartAccounts){chartAccounts=next.chartAccounts;save('hesabyar_chart_accounts_v1',chartAccounts)}
  if(next.journalEntries){journalEntries=next.journalEntries;save('hesabyar_journal_entries_v1',journalEntries)}
  if(next.voucher){
   chartAccounts=ensureChart();
   const vatMigration=migrateBusinessVatEntries(journalEntries,invoices);if(vatMigration.voucherCount){journalEntries=vatMigration.entries;auditEvents=[...auditEvents,createAuditEvent('account.chart-migration.business-vat',{from:'2201',to:'2202',voucherCount:vatMigration.voucherCount,lineCount:vatMigration.lineCount})];save(K.auditEvents,auditEvents)}
   journalEntries=journalEntries.filter(x=>x.sourceKey!==next.voucher.sourceKey);
   journalEntries.push(next.voucher);
   save('hesabyar_journal_entries_v1',journalEntries);save('hesabyar_chart_accounts_v1',chartAccounts);
   if(typeof syncAccountingSources!=='function')throw Error('سرویس همگام‌سازی دفتر کل بارگذاری نشده است؛ عملیات ثبت نشد.');
   const syncResult=syncAccountingSources();
   if(syncResult===false)throw Error('همگام‌سازی دفتر کل انجام نشد؛ عملیات ثبت نشد.');
  }
 }catch(error){
  parties=memoryBefore.parties;goods=memoryBefore.goods;warehouses=memoryBefore.warehouses;invoices=memoryBefore.invoices;
  stock=memoryBefore.stock;payments=memoryBefore.payments;transfers=memoryBefore.transfers;adjustments=memoryBefore.adjustments;
  banks=memoryBefore.banks;cheques=memoryBefore.cheques;recipes=memoryBefore.recipes;productions=memoryBefore.productions;
  branches=memoryBefore.branches;employees=memoryBefore.employees;payroll=memoryBefore.payroll;installments=memoryBefore.installments;
  reconciliations=memoryBefore.reconciliations;costCenters=memoryBefore.costCenters;projects=memoryBefore.projects;
  auditEvents=memoryBefore.auditEvents;serials=memoryBefore.serials;shifts=memoryBefore.shifts;leads=memoryBefore.leads;attendance=memoryBefore.attendance;leaves=memoryBefore.leaves;eduCourses=memoryBefore.eduCourses;eduEnrollments=memoryBefore.eduEnrollments;workOrders=memoryBefore.workOrders;contracts=memoryBefore.contracts;ctrStatements=memoryBefore.ctrStatements;routes=memoryBefore.routes;visits=memoryBefore.visits;workCenters=memoryBefore.workCenters;prodOrders=memoryBefore.prodOrders;inspections=memoryBefore.inspections;clinicProviders=memoryBefore.clinicProviders;clinicAppointments=memoryBefore.clinicAppointments;
  if(memoryBefore.chartAccounts!==null)chartAccounts=memoryBefore.chartAccounts;
  if(memoryBefore.journalEntries!==null)journalEntries=memoryBefore.journalEntries;
  const rollbackFailures=[];
  for(let i=keys.length-1;i>=0;i--){
   try{if(before[i]===null)localStorage.removeItem(keys[i]);else localStorage.setItem(keys[i],before[i])}
   catch(rollbackError){rollbackFailures.push(keys[i]);console.error('Business transaction rollback failed for '+keys[i],rollbackError)}
  }
  if(rollbackFailures.length){markBusinessRecoveryRequired(error,rollbackFailures);const recoveryError=new Error('بازیابی تراکنش ناموفق بود؛ ثبت عملیات مالی تا بازیابی نسخه پشتیبان و تأیید سلامت دفتر کل متوقف شد.');recoveryError.code='HESABYAR_RECOVERY_REQUIRED';recoveryError.cause=error;throw recoveryError;}
  throw error;
 }
}
function createParty(d){const name=String(d.name||'').trim();if(name.length<2||name.length>120)throw Error('نام شخص باید بین ۲ تا ۱۲۰ نویسه باشد.');if(!['customer','supplier','both'].includes(d.type))throw Error('نقش شخص معتبر نیست.');const priceGroup=['consumer','retail','wholesale','agent'].includes(d.priceGroup)?d.priceGroup:'consumer',row={id:makeId(),name,type:d.type,priceGroup,phone:String(d.phone||'').trim().slice(0,30),nationalId:String(d.nationalId||'').trim().slice(0,20),address:String(d.address||'').trim().slice(0,300),createdAt:new Date().toISOString()};atomicPersist({parties:[...parties,row]});return row}
function createWarehouse(d){const name=String(d.name||'').trim();if(name.length<2||name.length>100)throw Error('نام انبار معتبر نیست.');const branchId=d.branchId?String(d.branchId):null;if(branchId&&!branches.some(x=>x.id===branchId&&x.active!==false))throw Error('شعبه انتخاب‌شده معتبر نیست.');const row={id:makeId(),name,code:String(d.code||'').trim().slice(0,30),address:String(d.address||'').trim().slice(0,200),branchId,createdAt:new Date().toISOString()};atomicPersist({warehouses:[...warehouses,row]});return row}
function normalizePriceTiers(values){if(values===undefined||values===null)return [];if(!Array.isArray(values)||values.length>200)throw Error('پلکان‌های قیمت باید فهرست معتبر حداکثر ۲۰۰ ردیفی باشند.');const seen=new Set(),rows=values.map(item=>{const group=String(item?.group||'consumer'),minQuantity=quantity(item?.minQuantity),price=money(item?.price);if(!['consumer','retail','wholesale','agent'].includes(group)||minQuantity<1||price<=0)throw Error('گروه، حداقل تعداد یا قیمت پلکان معتبر نیست.');const key=group+':'+minQuantity;if(seen.has(key))throw Error('حداقل تعداد تکراری برای یک گروه قیمت ثبت شده است.');seen.add(key);return {group,minQuantity,price}});return rows.sort((a,b)=>a.group.localeCompare(b.group)||a.minQuantity-b.minQuantity)}
function priceFor(good,party,baseQuantity=1){if(!good||typeof good!=='object')throw Error('کالا برای تعیین قیمت معتبر نیست.');const group=['consumer','retail','wholesale','agent'].includes(party?.priceGroup)?party.priceGroup:'consumer',q=quantity(baseQuantity),prices=good.prices&&typeof good.prices==='object'?good.prices:{},selected=prices[group],base=Number.isSafeInteger(selected)&&selected>0?selected:money(good.price||0),tiers=(Array.isArray(good.priceTiers)?good.priceTiers:[]).filter(x=>x.group===group&&Number.isFinite(Number(x.minQuantity))&&Number(x.minQuantity)<=q&&Number.isSafeInteger(x.price)&&x.price>0).sort((a,b)=>Number(b.minQuantity)-Number(a.minQuantity));return tiers.length?tiers[0].price:base}
function normalizeBarcode(value){return digits(String(value||'').trim()).toUpperCase().slice(0,40)}
function findGoodByCode(value){const code=normalizeBarcode(value);return code?goods.find(x=>normalizeBarcode(x.code)===code&&x.active!==false)||null:null}
function normalizeGoodUnits(baseUnit,values){const name=String(baseUnit||'عدد').trim().slice(0,20)||'عدد',units=[{name,factor:1}],seen=new Set([name.toLocaleLowerCase()]);if(values!==undefined&&values!==null){if(!Array.isArray(values))throw Error('واحدهای جایگزین باید به شکل فهرست باشند.');for(const item of values){const unitName=String(item?.name||'').trim().slice(0,20),factor=Number(item?.factor);if(!unitName||seen.has(unitName.toLocaleLowerCase())||!Number.isFinite(factor)||factor<=0||factor>1e6||Math.round(factor*1000)!==factor*1000)throw Error('نام یا ضریب تبدیل واحد جایگزین معتبر نیست.');seen.add(unitName.toLocaleLowerCase());units.push({name:unitName,factor})}}return units}
function goodUnits(good){return Array.isArray(good?.units)&&good.units.length?good.units:[{name:good?.unit||'عدد',factor:1}]}
function unitPriceFor(good,party,unitName,baseQuantity=1){const unit=goodUnits(good).find(x=>x.name===unitName);if(!unit)throw Error('واحد انتخاب‌شده برای '+good.name+' معتبر نیست.');const value=Math.round(priceFor(good,party,baseQuantity)*unit.factor);if(!Number.isSafeInteger(value)||value<0)throw Error('قیمت واحد انتخاب‌شده خارج از محدوده مجاز است.');return value}
function createGood(d){const name=String(d.name||'').trim();if(name.length<2||name.length>120)throw Error('نام کالا یا خدمت معتبر نیست.');const code=normalizeBarcode(d.code);if(code&&goods.some(x=>normalizeBarcode(x.code)===code))throw Error('این کد یا بارکد قبلاً برای کالای دیگری ثبت شده است.');const unit=String(d.unit||'عدد').trim().slice(0,20)||'عدد',units=normalizeGoodUnits(unit,d.units),priceTiers=normalizePriceTiers(d.priceTiers);const price=money(d.price),cost=money(d.cost||0),initial=quantityOrZero(d.initialQty),taxRate=Number(d.taxRate||0);if(!Number.isFinite(taxRate)||taxRate<0||taxRate>100)throw Error('نرخ مالیات معتبر نیست.');const warehouseId=warehouses.find(w=>w.id===d.warehouseId)?.id||warehouses[0]?.id||null;if(initial>0&&!warehouseId)throw Error('برای ثبت موجودی اول دوره ابتدا انبار ایجاد کن.');const row={id:makeId(),name,code,unit,units,kind:d.kind==='service'?'service':'goods',role:d.kind==='service'?'service':(d.role==='finished'?'finished':'raw'),prices:{consumer:price,retail:money(d.priceRetail||0),wholesale:money(d.priceWholesale||0),agent:money(d.priceAgent||0)},priceTiers,trackSerials:d.kind!=='service'&&d.trackSerials===true,category:String(d.category||'سایر').trim().slice(0,80),stockAccount:d.kind==='service'?'5001':(d.role==='finished'?'1302':'1301'),price,cost,taxRate,minStock:quantityOrZero(d.minStock??0),active:true,createdAt:new Date().toISOString()};const ledger=initial>0?[...stock,{id:makeId(),goodsId:row.id,warehouseId,quantity:initial,unitCost:cost,type:'opening',date:todayIsoSafe(),reference:'OPEN',note:'موجودی اول دوره'}]:stock;let voucher=null;const openingValue=Math.round(initial*cost);if(openingValue>0){ensureChart();voucher=makeVoucher({voucherId:'biz-opening-'+row.id,date:todayIsoSafe(),description:'موجودی اول دوره · '+row.name,lines:[{accountCode:row.stockAccount,debit:openingValue},{accountCode:'3001',credit:openingValue}],sourceKey:'business:opening:'+row.id,branchId:warehouses.find(w=>w.id===warehouseId)?.branchId||null})}atomicPersist({goods:[...goods,row],stock:ledger,voucher});return row}
function validCashAccount(code){const value=String(code||'');return ['1001','1002'].includes(value)||banks.some(x=>x.accountCode===value&&x.active!==false)}
function normalizeInvoiceNumber(value){return String(value??'').normalize('NFKC').replace(/[۰-۹٠-٩]/g,c=>String('۰۱۲۳۴۵۶۷۸۹'.indexOf(c)>-1?'۰۱۲۳۴۵۶۷۸۹'.indexOf(c):'٠١٢٣٤٥٦٧٨٩'.indexOf(c))).trim().replace(/\s+/g,' ').toLocaleLowerCase('fa')}
function originalInvoiceUnitCost(invoiceId,goodsId,returnType){const original=invoices.find(x=>x.id===invoiceId&&x.status==='posted'),sale=returnType==='sale_return';if(!original)throw Error('فاکتور اصلی برای محاسبه بهای تاریخی پیدا نشد.');const rows=stock.filter(x=>x.goodsId===goodsId&&(x.invoiceId===invoiceId||(!x.invoiceId&&String(x.reference||'')===String(original.number)))&&(sale?Number(x.quantity)<0:Number(x.quantity)>0));const quantityTotal=rows.reduce((n,x)=>n+Math.abs(Number(x.quantity||0)),0),valueTotal=rows.reduce((n,x)=>n+Math.abs(Number(x.quantity||0))*Number(x.unitCost||0),0);if(quantityTotal>0&&Number.isFinite(valueTotal/quantityTotal))return valueTotal/quantityTotal;const source=(original.lines||[]).filter(x=>x.goodsId===goodsId),q=source.reduce((n,x)=>n+Number(x.baseQuantity??x.quantity??0),0),v=source.reduce((n,x)=>n+Number(x.baseQuantity??x.quantity??0)*Number(x.cost||0),0);if(q>0&&Number.isFinite(v/q))return v/q;throw Error('بهای تاریخی کالا در فاکتور اصلی موجود نیست؛ برگشت متوقف شد.')}
let durableBusinessQueue=Promise.resolve();
async function runDurableBusinessTransaction(work){
 const pending=durableBusinessQueue.then(()=>executeDurableBusinessTransaction(work),()=>executeDurableBusinessTransaction(work));
 durableBusinessQueue=pending.catch(()=>{});
 return pending;
}
async function executeDurableBusinessTransaction(work){
 if(typeof work!=='function')throw Error('عملیات تراکنش مالی معتبر نیست.');
 if(financialRecoveryRequired||getRecoveryStatus().required)throw Error('ثبت عملیات مالی متوقف است؛ ابتدا نسخه پشتیبان معتبر را بازیابی و وضعیت بازیابی حساب‌یار را تأیید کن.');
 const keys=[...new Set([...Object.values(K),'hesabyar_chart_accounts_v1','hesabyar_journal_entries_v1',BUSINESS_DRAFTS_KEY])];
 const storageBefore=keys.map(key=>localStorage.getItem(key));
 const memoryBefore={parties:copy(parties),goods:copy(goods),warehouses:copy(warehouses),invoices:copy(invoices),stock:copy(stock),payments:copy(payments),transfers:copy(transfers),adjustments:copy(adjustments),banks:copy(banks),cheques:copy(cheques),recipes:copy(recipes),productions:copy(productions),branches:copy(branches),employees:copy(employees),payroll:copy(payroll),installments:copy(installments),reconciliations:copy(reconciliations),costCenters:copy(costCenters),projects:copy(projects),auditEvents:copy(auditEvents),serials:copy(serials),chartAccounts:copy(chartAccounts),journalEntries:copy(journalEntries)};
 try{
  const result=work();
  if(result&&typeof result.then==='function')throw Error('عملیات داخل تراکنش باید همگام باشد؛ عملیات ناهمگام تو‌در‌تو مجاز نیست.');
  const flush=window.HesabyarVault?.flush;
  if(typeof flush==='function')await flush();
  return result;
 }catch(error){
  parties=memoryBefore.parties;goods=memoryBefore.goods;warehouses=memoryBefore.warehouses;invoices=memoryBefore.invoices;stock=memoryBefore.stock;payments=memoryBefore.payments;transfers=memoryBefore.transfers;adjustments=memoryBefore.adjustments;banks=memoryBefore.banks;cheques=memoryBefore.cheques;recipes=memoryBefore.recipes;productions=memoryBefore.productions;branches=memoryBefore.branches;employees=memoryBefore.employees;payroll=memoryBefore.payroll;installments=memoryBefore.installments;reconciliations=memoryBefore.reconciliations;costCenters=memoryBefore.costCenters;projects=memoryBefore.projects;auditEvents=memoryBefore.auditEvents;serials=memoryBefore.serials;chartAccounts=memoryBefore.chartAccounts;journalEntries=memoryBefore.journalEntries;
  const rollbackFailures=[];
  for(let i=keys.length-1;i>=0;i--){
   try{if(storageBefore[i]===null)localStorage.removeItem(keys[i]);else localStorage.setItem(keys[i],storageBefore[i])}
   catch(rollbackError){rollbackFailures.push(keys[i]);console.error('Durable business transaction rollback failed for '+keys[i],rollbackError)}
  }
  if(!rollbackFailures.length){
   try{const flush=window.HesabyarVault?.flush;if(typeof flush==='function')await flush()}
   catch(rollbackError){rollbackFailures.push('vault.flush.rollback');console.error('Durable business transaction rollback flush failed.',rollbackError)}
  }
  if(rollbackFailures.length){markBusinessRecoveryRequired(error,rollbackFailures);const failure=new Error('ذخیره پایدار عملیات مالی یا بازگردانی کامل آن ناموفق بود؛ ثبت مالی تا بازیابی نسخه پشتیبان و تأیید سلامت دفتر کل متوقف شد.');failure.code='HESABYAR_RECOVERY_REQUIRED';failure.cause=error;failure.rollbackFailures=rollbackFailures;throw failure}
  throw error;
 }
}

async function refreshBusinessStateFromVault(){
 const refreshLatest=window.HesabyarVault?.refreshLatest;
 if(typeof refreshLatest!=='function')throw Error('تازه‌خوانی امن مخزن در این نسخه فعال نیست.');
 const changed=await refreshLatest.call(window.HesabyarVault);
 parties=read(K.parties);goods=read(K.goods);warehouses=read(K.warehouses);invoices=read(K.invoices);stock=read(K.stock);payments=read(K.payments);transfers=read(K.transfers);adjustments=read(K.adjustments);banks=read(K.banks);cheques=read(K.cheques);recipes=read(K.recipes);productions=read(K.productions);branches=read(K.branches);employees=read(K.employees);payroll=read(K.payroll);installments=read(K.installments);reconciliations=read(K.reconciliations);costCenters=read(K.costCenters);projects=read(K.projects);auditEvents=read(K.auditEvents);serials=read(K.serials);shifts=read(K.shifts);
 try{window.HesabyarBusiness?.reloadRestaurantState?.()}catch(error){console.warn('Restaurant state reload after vault refresh failed.',error)}
 render();return changed;
}
async function postInvoiceFromSharedDraft(draftId){
 const draft=getBusinessDraft(draftId);if(!draft||draft.type!=='invoice')throw Error('پیش‌نویس فاکتور پیدا نشد.');
 const payload={...copy(draft.payload),requestId:'draft-'+draft.id},requestHash=businessPayloadFingerprint(payload);
 const shared=window.HesabyarVault?.withSharedBusinessOperation;
 if(typeof shared!=='function')throw Error('قفل امن پیش‌نویس مشترک در این نسخه فعال نیست؛ فاکتور ثبت نشد.');
 const result=await shared({draftId:draft.id,operation:'invoice',requestKey:'invoice:'+payload.requestId,requestHash,collectionKey:K.invoices},async()=>{const row=await postInvoiceDurable(payload);await markBusinessDraftCommitted(draft.id,row.id);return row});
 if(!result.recovered&&draft.status!=='committed')await markBusinessDraftCommitted(draft.id,result.result?.id||result.value?.id);
 if(result.recovered){try{await refreshBusinessStateFromVault()}catch(error){window.dispatchEvent(new CustomEvent('hesabyar-business-refresh-required',{detail:{message:String(error.message||error)}}))}}
 return result.result||result.value;
}
async function postQuickSaleFromSharedDraft(draftId){
 const draft=getBusinessDraft(draftId);if(!draft||draft.type!=='quick-sale')throw Error('پیش‌نویس فروش سریع پیدا نشد.');
 const source=copy(draft.payload),party=parties.find(x=>x.id===source.partyId);
 if(!party)throw Error('مشتری پیش‌نویس فروش سریع پیدا نشد.');
 const lines=(source.lines||[]).map(x=>{const good=goods.find(g=>g.id===x.goodsId&&g.active!==false);if(!good)throw Error('یکی از کالاهای پیش‌نویس فروش سریع دیگر فعال یا موجود نیست.');const unitName=String(x.unit||good.unit||'عدد'),unit=goodUnits(good).find(u=>u.name===unitName);if(!unit)throw Error('واحد یکی از اقلام پیش‌نویس معتبر نیست.');const baseQuantity=quantity(x.quantity)*unit.factor;return {...x,unit:unitName,unitPrice:x.unitPrice===undefined?unitPriceFor(good,party,unitName,baseQuantity):x.unitPrice}});
 const totals=calculateInvoice(lines.map(x=>{const good=goods.find(g=>g.id===x.goodsId);return {...x,taxRate:good.taxRate}}));
 const payload={...source,requestId:'draft-'+draft.id,description:source.description||'فروش سریع',type:'sale',lines,paid:source.paid===undefined?totals.total:money(source.paid),cashCode:source.cashCode||'1001'};
 const requestHash=businessPayloadFingerprint(payload),shared=window.HesabyarVault?.withSharedBusinessOperation;
 if(typeof shared!=='function')throw Error('قفل امن پیش‌نویس مشترک در این نسخه فعال نیست؛ فروش ثبت نشد.');
 const result=await shared({draftId:draft.id,operation:'invoice',requestKey:'invoice:'+payload.requestId,requestHash,collectionKey:K.invoices},async()=>{const row=await quickSaleDurable(payload);await markBusinessDraftCommitted(draft.id,row.id);return row});
 if(!result.recovered&&draft.status!=='committed')await markBusinessDraftCommitted(draft.id,result.result?.id||result.value?.id);
 if(result.recovered){try{await refreshBusinessStateFromVault()}catch(error){window.dispatchEvent(new CustomEvent('hesabyar-business-refresh-required',{detail:{message:String(error.message||error)}}))}}
 return result.result||result.value;
}

async function postInvoiceDurable(d){return runDurableBusinessTransaction(()=>postInvoice(d))}
async function quickSaleDurable(d){return runDurableBusinessTransaction(()=>quickSale(d))}
async function settleInvoiceDurable(...args){const result=await runDurableBusinessTransaction(()=>settleInvoice(...args));const invoice=invoices.find(x=>x.id===args[0]);await window.HesabyarBusiness?.awardRestaurantLoyaltyDurable?.(invoice);return result}
async function settleInstallmentDurable(...args){const result=await runDurableBusinessTransaction(()=>settleInstallment(...args));const installment=installments.find(x=>x.id===args[0]),invoice=installment&&invoices.find(x=>x.id===installment.invoiceId);await window.HesabyarBusiness?.awardRestaurantLoyaltyDurable?.(invoice);return result}
function postPayrollDurable(d){return runDurableBusinessTransaction(()=>postPayroll(d))}
function runProductionDurable(d){return runDurableBusinessTransaction(()=>runProduction(d))}
function transferStockDurable(d){return runDurableBusinessTransaction(()=>transferStock(d))}
function adjustStockDurable(d){return runDurableBusinessTransaction(()=>adjustStock(d))}
function registerChequeDurable(d){return runDurableBusinessTransaction(()=>registerCheque(d))}
function scheduleInstallmentsDurable(...args){return runDurableBusinessTransaction(()=>scheduleInstallments(...args))}
function transitionChequeDurable(...args){return runDurableBusinessTransaction(()=>transitionCheque(...args))}
function postInvoice(d){const replay=findBusinessReplay(invoices,'invoice',d.requestId,d);if(replay)return replay;if(!Array.isArray(parties)||!Array.isArray(goods)||!Array.isArray(warehouses))throw Error('اطلاعات پایه ناقص است.');const type=d.type,party=parties.find(x=>x.id===d.partyId),warehouse=warehouses.find(x=>x.id===d.warehouseId),date=toIso(d.date);if(!TYPES[type])throw Error('نوع فاکتور معتبر نیست.');if(!party)throw Error('طرف حساب انتخاب‌شده وجود ندارد.');if((type==='sale'||type==='sale_return')&&!['customer','both'].includes(party.type))throw Error('برای فروش باید مشتری انتخاب شود.');if((type==='purchase'||type==='purchase_return')&&!['supplier','both'].includes(party.type))throw Error('برای خرید باید تأمین‌کننده انتخاب شود.');if(!warehouse)throw Error('انبار انتخاب‌شده وجود ندارد.');if(!validDate(date))throw Error('تاریخ فاکتور معتبر نیست.');const invoiceNumber=String(d.number||'').trim().slice(0,40)||('B-'+String(invoices.length+1).padStart(6,'0')),normalizedInvoiceNumber=normalizeInvoiceNumber(invoiceNumber);if(!normalizedInvoiceNumber)throw Error('شماره فاکتور معتبر نیست.');if(invoices.some(x=>x.type===type&&normalizeInvoiceNumber(x.number)===normalizedInvoiceNumber))throw Error('شماره فاکتور برای این نوع سند قبلاً ثبت شده است.');const originalId=d.originalInvoiceId?String(d.originalInvoiceId):null;let originalInvoice=null;if((type==='sale_return'||type==='purchase_return')&&!originalId)throw Error('برای ثبت برگشت، فاکتور اصلی را انتخاب کن.');const lines=(d.lines||[]).map(x=>{const g=goods.find(z=>z.id===x.goodsId&&z.active!==false);if(!g)throw Error('یکی از کالاها یا خدمات معتبر نیست.');const selectedUnit=String(x.unit||g.unit||'عدد'),unitDef=goodUnits(g).find(u=>u.name===selectedUnit);if(!unitDef)throw Error('واحد انتخاب‌شده برای '+g.name+' معتبر نیست.');const baseQuantity=quantity(Number(digits(x.quantity))*unitDef.factor);const serialNumbers=Array.isArray(x.serialNumbers)?x.serialNumbers.map(v=>String(v).trim()):String(x.serialNumbers||'').split(/[،,\n;]/).map(v=>v.trim()).filter(Boolean);return {goodsId:g.id,name:g.name,kind:g.kind,quantity:x.quantity,baseQuantity,unitFactor:unitDef.factor,unitPrice:x.unitPrice,discount:x.discount||0,taxRate:g.taxRate,...(x.taxRoundingAdjustment?{taxRoundingAdjustment:x.taxRoundingAdjustment}:{}),unit:selectedUnit,cost:g.cost,serialNumbers}}),totals=calculateInvoice(lines),isIn=type==='purchase'||type==='sale_return',nextStock=stock.slice(),nextSerials=serials.map(x=>copy(x));;const salespersonId=d.salespersonId?String(d.salespersonId):null;if(salespersonId){if(type!=='sale')throw Error('فروشنده فقط برای فاکتور فروش ثبت می‌شود.');if(!employees.some(x=>x.id===salespersonId&&x.active!==false))throw Error('فروشنده‌ی انتخاب‌شده در فهرست کارکنان فعال نیست.')}if(originalId){const expectedType=type==='sale_return'?'sale':type==='purchase_return'?'purchase':null;originalInvoice=expectedType&&invoices.find(x=>x.id===originalId&&x.status==='posted');if(!expectedType)throw Error('اتصال فاکتور اصلی فقط برای اسناد برگشت مجاز است.');if(!originalInvoice||originalInvoice.type!==expectedType)throw Error('فاکتور اصلی ثبت‌شده پیدا نشد یا نوع آن با برگشت سازگار نیست.');if(originalInvoice.partyId!==party.id)throw Error('طرف حساب برگشت با فاکتور اصلی یکی نیست.');const base=l=>Number(l.baseQuantity??l.quantity??0),originalQty={},originalNet={},originalTax={},returnedQty={},returnedNet={},returnedTax={},askedQty={},askedNet={},askedTax={};for(const line of originalInvoice.lines||[]){const q=base(line),net=Number(line.net||0),tax=Number(line.tax||0);if(!Number.isFinite(q)||q<=0||!Number.isSafeInteger(net)||net<0||!Number.isSafeInteger(tax)||tax<0)throw Error('مقادیر فاکتور اصلی نامعتبر است.');originalQty[line.goodsId]=(originalQty[line.goodsId]||0)+q;originalNet[line.goodsId]=(originalNet[line.goodsId]||0)+net;originalTax[line.goodsId]=(originalTax[line.goodsId]||0)+tax}for(const returned of invoices.filter(x=>x.status==='posted'&&x.type===type&&x.originalInvoiceId===originalId)){for(const line of returned.lines||[]){const q=base(line);returnedQty[line.goodsId]=(returnedQty[line.goodsId]||0)+q;returnedNet[line.goodsId]=(returnedNet[line.goodsId]||0)+Number(line.net||0);returnedTax[line.goodsId]=(returnedTax[line.goodsId]||0)+Number(line.tax||0)}}for(const line of totals.lines){const q=base(line),net=Number(line.net||0),tax=Number(line.tax||0);if(!Number.isFinite(q)||q<=0||!Number.isSafeInteger(net)||net<0||!Number.isSafeInteger(tax)||tax<0)throw Error('مقادیر برگشت معتبر نیست.');askedQty[line.goodsId]=(askedQty[line.goodsId]||0)+q;askedNet[line.goodsId]=(askedNet[line.goodsId]||0)+net;askedTax[line.goodsId]=(askedTax[line.goodsId]||0)+tax}for(const goodsId of Object.keys(askedQty)){if(!(originalQty[goodsId]>0))throw Error('کالای برگشتی در فاکتور اصلی وجود ندارد.');if(askedQty[goodsId]+(returnedQty[goodsId]||0)>originalQty[goodsId]+1e-9)throw Error('مقدار برگشت بیش از مقدار فاکتور اصلی است.');if(askedNet[goodsId]+(returnedNet[goodsId]||0)>originalNet[goodsId]+1)throw Error('مبلغ خالص برگشت بیش از مبلغ فاکتور اصلی است.');if(askedTax[goodsId]+(returnedTax[goodsId]||0)>originalTax[goodsId]+1)throw Error('مالیات برگشتی بیش از مالیات فاکتور اصلی است.')}}let cost=0,serviceNet=0;const costByAccount={},inventoryNetByAccount={};const ledgerRows=[];for(const line of totals.lines){const g=goods.find(x=>x.id===line.goodsId);if(g.kind==='service'){serviceNet+=line.net;continue;}const inventoryAccount=g.stockAccount||'1301';inventoryNetByAccount[inventoryAccount]=(inventoryNetByAccount[inventoryAccount]||0)+line.net;const delta=(isIn?1:-1)*(line.baseQuantity??line.quantity);if(g.trackSerials){if(!Number.isInteger(line.baseQuantity)||line.baseQuantity<=0||line.serialNumbers.length!==line.baseQuantity)throw Error('برای کالای سریالی باید به تعداد واحد پایه، شماره سریال یکتا وارد شود.');if(new Set(line.serialNumbers).size!==line.serialNumbers.length)throw Error('شماره سریال تکراری در ردیف فاکتور وجود دارد.');for(const serialNumber of line.serialNumbers){if(!serialNumber||serialNumber.length>100)throw Error('شماره سریال خالی یا بیش از حد مجاز است.');const existing=nextSerials.find(x=>x.goodsId===g.id&&x.serialNumber.toLowerCase()===serialNumber.toLowerCase());if(type==='purchase'){if(existing)throw Error('این شماره سریال قبلاً برای کالا ثبت شده است: '+serialNumber);nextSerials.push({id:makeId(),goodsId:g.id,goodsName:g.name,serialNumber,warehouseId:warehouse.id,status:'in_stock',purchaseInvoiceNumber:invoiceNumber,saleInvoiceNumber:null,history:[{action:'purchase',date,invoiceNumber:invoiceNumber,warehouseId:warehouse.id}]})}else{if(!existing)throw Error('شماره سریال در سامانه پیدا نشد: '+serialNumber);if(type==='sale'){if(existing.status!=='in_stock'||existing.warehouseId!==warehouse.id)throw Error('شماره سریال در انبار انتخاب‌شده موجود نیست: '+serialNumber);existing.status='sold';existing.saleInvoiceNumber=invoiceNumber;existing.history=[...(existing.history||[]),{action:'sale',date,invoiceNumber:invoiceNumber,warehouseId:warehouse.id}]}else if(type==='sale_return'){if(existing.status!=='sold')throw Error('فقط سریال فروخته‌شده قابل برگشت از فروش است: '+serialNumber);if(originalId&&(!(originalInvoice.lines||[]).some(x=>x.goodsId===g.id&&(x.serialNumbers||[]).some(v=>String(v).toLowerCase()===serialNumber.toLowerCase()))||(existing.saleInvoiceNumber&&existing.saleInvoiceNumber!==String(originalInvoice.number))))throw Error('شماره سریال متعلق به فاکتور فروش انتخاب‌شده نیست: '+serialNumber);existing.status='in_stock';existing.saleInvoiceNumber=null;existing.warehouseId=warehouse.id;existing.history=[...(existing.history||[]),{action:'sale_return',date,invoiceNumber:invoiceNumber,warehouseId:warehouse.id}]}else if(type==='purchase_return'){if(existing.status!=='in_stock'||existing.warehouseId!==warehouse.id)throw Error('فقط سریال موجود در همین انبار قابل برگشت به تأمین‌کننده است: '+serialNumber);if(originalId&&(!(originalInvoice.lines||[]).some(x=>x.goodsId===g.id&&(x.serialNumbers||[]).some(v=>String(v).toLowerCase()===serialNumber.toLowerCase()))||(existing.purchaseInvoiceNumber&&existing.purchaseInvoiceNumber!==String(originalInvoice.number))))throw Error('شماره سریال متعلق به فاکتور خرید انتخاب‌شده نیست: '+serialNumber);existing.status='returned';existing.history=[...(existing.history||[]),{action:'purchase_return',date,invoiceNumber:invoiceNumber,warehouseId:warehouse.id}]}}}}else if(line.serialNumbers.length)throw Error('برای کالایی که ردیابی سریال ندارد، شماره سریال وارد نکن.');let unitCost=type==='purchase'?line.net/(line.baseQuantity??line.quantity):averageUnitCost(line.goodsId,warehouse.id,nextStock);if(originalId&&(type==='sale_return'||type==='purchase_return'))unitCost=originalInvoiceUnitCost(originalId,line.goodsId,type);const carryingBefore=stockCarryingValue(line.goodsId,warehouse.id,nextStock);nextStock.splice(0,nextStock.length,...applyStockMovement(nextStock,{goodsId:line.goodsId,warehouseId:warehouse.id,quantity:delta,unitCost,type,date,reference:'INV',note:TYPES[type]}));const lineCost=delta<0?Math.round(carryingBefore)-Math.round(stockCarryingValue(line.goodsId,warehouse.id,nextStock)):Math.round(delta*unitCost);cost+=lineCost;const stockAccount=g.stockAccount||'1301';costByAccount[stockAccount]=(costByAccount[stockAccount]||0)+lineCost;ledgerRows.push({id:makeId(),goodsId:line.goodsId,warehouseId:warehouse.id,quantity:delta,unitCost,date,reference:invoiceNumber,type,note:TYPES[type]})}const dimensions=normalizeDimensions(d);const paid=money(d.paid||0);if(paid>totals.total)throw Error('مبلغ تسویه اولیه از مبلغ فاکتور بیشتر است.');if(paid>0&&!validCashAccount(d.cashCode))throw Error('حساب تسویه باید صندوق یا بانک فعال باشد.');const row={id:makeId(),requestKey:d.requestId?('invoice:'+String(d.requestId).trim()):null,requestHash:d.requestId?businessPayloadFingerprint(d):null,number:invoiceNumber,type,originalInvoiceId:originalId,salespersonId,partyId:party.id,partyName:party.name,warehouseId:warehouse.id,warehouseName:warehouse.name,branchId:warehouse.branchId||null,branchName:branches.find(x=>x.id===warehouse.branchId)?.name||'',date,costCenterId:dimensions.costCenterId,projectId:dimensions.projectId,description:String(d.description||'').trim().slice(0,240),lines:totals.lines,net:totals.net,tax:totals.tax,total:totals.total,paid,due:totals.total-paid,cashCode:paid?String(d.cashCode):null,status:'posted',createdAt:new Date().toISOString()};const sourceKey='business:invoice:'+row.id,voucher=makeVoucher({voucherId:'biz-'+row.id,date,description:TYPES[type]+' '+row.number+' · '+party.name,lines:voucherLines(type,totals.total,paid,row.cashCode||'1001',totals.net,totals.tax,cost,costByAccount,inventoryNetByAccount,serviceNet),sourceKey,branchId:row.branchId,costCenterId:dimensions.costCenterId,projectId:dimensions.projectId});ledgerRows.forEach(x=>{x.reference=row.number;x.invoiceId=row.id});atomicPersist({invoices:[...invoices,row],stock:[...stock,...ledgerRows],serials:nextSerials,voucher});return row}
function serialInventory(goodsId,warehouseId){return serials.filter(x=>(!goodsId||x.goodsId===goodsId)&&(!warehouseId||x.warehouseId===warehouseId)).map(x=>copy(x))}
function serialHistory(goodsId,serialNumber){const item=serials.find(x=>x.goodsId===goodsId&&String(x.serialNumber).toLowerCase()===String(serialNumber).toLowerCase());return item?copy(item.history||[]):[]}
function quickSale(d){const party=parties.find(x=>x.id===d.partyId),warehouse=warehouses.find(x=>x.id===d.warehouseId);if(!party||!['customer','both'].includes(party.type))throw Error('مشتری فروش سریع معتبر نیست.');if(!warehouse)throw Error('انبار فروش سریع معتبر نیست.');if(!Array.isArray(d.lines)||!d.lines.length)throw Error('فروش سریع باید حداقل یک قلم داشته باشد.');const lines=d.lines.map(x=>{const good=goods.find(g=>g.id===x.goodsId&&g.active!==false);if(!good)throw Error('یکی از کالاها یا خدمات فروش سریع معتبر نیست.');const unitName=String(x.unit||good.unit||'عدد'),unit=goodUnits(good).find(u=>u.name===unitName);if(!unit)throw Error('واحد انتخاب‌شده برای '+good.name+' معتبر نیست.');const baseQuantity=quantity(x.quantity)*unit.factor;return {...x,unit:unitName,unitPrice:x.unitPrice===undefined?unitPriceFor(good,party,unitName,baseQuantity):x.unitPrice}}),totals=calculateInvoice(lines.map(x=>{const g=goods.find(z=>z.id===x.goodsId);return {...x,taxRate:g.taxRate}})),paid=d.paid===undefined?totals.total:money(d.paid);return postInvoice({...d,description:d.description||'فروش سریع',type:'sale',lines,paid,cashCode:d.cashCode||'1001'})}
function scheduleInstallments(invoiceId,count,firstDueDate,intervalDays=30){const invoice=invoices.find(x=>x.id===invoiceId&&x.status==='posted');if(!invoice||invoice.due<=0)throw Error('فاکتور دارای مانده قابل تقسیط پیدا نشد.');count=Number(count);intervalDays=Number(intervalDays);if(!Number.isInteger(count)||count<2||count>60||count>invoice.due||!Number.isInteger(intervalDays)||intervalDays<1||intervalDays>365)throw Error('تعداد اقساط یا فاصله زمانی معتبر نیست.');if(installments.some(x=>x.invoiceId===invoiceId&&x.status!=='cancelled'))throw Error('برای این فاکتور قبلاً برنامه اقساط ثبت شده است.');const start=toIso(firstDueDate);if(!validDate(start))throw Error('تاریخ اولین قسط معتبر نیست.');const base=Math.floor(invoice.due/count),remainder=invoice.due%count,rows=[];for(let i=0;i<count;i++){const date=new Date(Date.parse(start+'T12:00:00')+i*intervalDays*86400000).toISOString().slice(0,10);rows.push({id:makeId(),invoiceId,invoiceNumber:invoice.number,partyId:invoice.partyId,partyName:invoice.partyName,sequence:i+1,dueDate:date,amount:base+(i<remainder?1:0),paid:0,status:'pending',createdAt:new Date().toISOString()})}atomicPersist({installments:[...installments,...rows]});return rows}
function settlementVoucherLines(type,amount,cashCode){const cash=String(cashCode);if(type==='sale')return [{accountCode:cash,debit:amount},{accountCode:'1101',credit:amount}];if(type==='purchase')return [{accountCode:'2002',debit:amount},{accountCode:cash,credit:amount}];if(type==='sale_return')return [{accountCode:'2001',debit:amount},{accountCode:cash,credit:amount}];if(type==='purchase_return')return [{accountCode:cash,debit:amount},{accountCode:'1101',credit:amount}];throw Error('نوع فاکتور برای تسویه معتبر نیست.')}
function settleInstallment(id,cashCode,dateText,requestId){const requestPayload={installmentId:id,cashCode,dateText:dateText||null};const replay=findBusinessReplay(payments,'installment-payment',requestId,requestPayload);if(replay){const prior=installments.find(x=>x.id===id);return {installment:prior||null,payment:replay}}const item=installments.find(x=>x.id===id&&x.status!=='paid'&&x.status!=='cancelled'),invoice=item&&invoices.find(x=>x.id===item.invoiceId&&x.status==='posted');if(!item||!invoice)throw Error('قسط پرداخت‌نشده یا فاکتور مرتبط پیدا نشد.');const amount=Math.min(item.amount-item.paid,invoice.due);if(amount<=0)throw Error('مانده فاکتور برای پرداخت این قسط کافی نیست.');if(!validCashAccount(cashCode))throw Error('حساب صندوق یا بانک فعال معتبر نیست.');const date=dateText?toIso(dateText):item.dueDate;if(!validDate(date))throw Error('تاریخ پرداخت قسط معتبر نیست.');const lines=settlementVoucherLines(invoice.type,amount,cashCode),payment={id:makeId(),requestKey:requestId?('installment-payment:'+String(requestId).trim()):null,requestHash:requestId?businessPayloadFingerprint(requestPayload):null,invoiceId:invoice.id,amount,cashCode:String(cashCode),date,installmentId:item.id,createdAt:new Date().toISOString()},updatedInvoice={...invoice,paid:invoice.paid+amount,due:invoice.due-amount},updatedItem={...item,paid:item.paid+amount,status:item.paid+amount>=item.amount?'paid':'partial',paidAt:date},voucher=makeVoucher({voucherId:'biz-installment-'+payment.id,date,description:'پرداخت قسط '+item.sequence+' فاکتور '+invoice.number,lines,sourceKey:'business:installment:'+payment.id,branchId:invoice.branchId||null,costCenterId:invoice.costCenterId||null,projectId:invoice.projectId||null});atomicPersist({invoices:invoices.map(x=>x.id===invoice.id?updatedInvoice:x),payments:[...payments,payment],installments:installments.map(x=>x.id===id?updatedItem:x),voucher});return {installment:updatedItem,payment}}
function settleInvoice(invoiceId,amount,cashCode,dateText,requestId){const requestPayload={invoiceId,amount,cashCode,dateText};const replay=findBusinessReplay(payments,'invoice-settlement',requestId,requestPayload);if(replay)return replay;const inv=invoices.find(x=>x.id===invoiceId&&x.status==='posted');if(!inv)throw Error('فاکتور ثبت‌شده پیدا نشد.');amount=money(amount);if(!amount||amount>inv.due)throw Error('مبلغ تسویه باید بیشتر از صفر و حداکثر برابر مانده فاکتور باشد.');if(!validCashAccount(cashCode))throw Error('حساب صندوق یا بانک فعال معتبر نیست.');const date=toIso(dateText);if(!validDate(date))throw Error('تاریخ تسویه معتبر نیست.');const lines=settlementVoucherLines(inv.type,amount,cashCode),payment={id:makeId(),requestKey:requestId?('invoice-settlement:'+String(requestId).trim()):null,requestHash:requestId?businessPayloadFingerprint(requestPayload):null,invoiceId,amount,cashCode:String(cashCode),date,createdAt:new Date().toISOString()},updated={...inv,paid:inv.paid+amount,due:inv.due-amount},voucher=makeVoucher({voucherId:'biz-pay-'+payment.id,date,description:'تسویه '+inv.number,lines,sourceKey:'business:settlement:'+payment.id,branchId:inv.branchId||null,costCenterId:inv.costCenterId||null,projectId:inv.projectId||null});let remaining=amount;const nextInstallments=installments.map(item=>{if(item.invoiceId!==invoiceId||item.status==='cancelled'||remaining<=0)return item;const due=Math.max(0,item.amount-item.paid),allocated=Math.min(due,remaining);if(!allocated)return item;remaining-=allocated;const paid=item.paid+allocated;return {...item,paid,status:paid>=item.amount?'paid':'partial',paidAt:date}});atomicPersist({invoices:invoices.map(x=>x.id===invoiceId?updated:x),payments:[...payments,payment],installments:nextInstallments,voucher});return payment}
function createBranch(d){
 const name=String(d.name||'').trim(),code=String(d.code||'').trim();
 if(name.length<2||name.length>120)throw Error('نام شعبه معتبر نیست.');
 if(code.length>40||code&&branches.some(x=>x.code.toLowerCase()===code.toLowerCase()))throw Error('کد شعبه تکراری یا نامعتبر است.');
 const row={id:makeId(),name,code,address:String(d.address||'').trim().slice(0,400),phone:String(d.phone||'').trim().slice(0,30),active:true,createdAt:new Date().toISOString()};
 atomicPersist({branches:[...branches,row]});return row;
}
function createEmployee(d){
 const name=String(d.name||'').trim(),code=String(d.code||'').trim(),baseSalary=money(d.baseSalary||0),branchId=d.branchId?String(d.branchId):null;
 if(name.length<2||name.length>120)throw Error('نام کارکن معتبر نیست.');
 if(code.length>40||code&&employees.some(x=>x.code===code))throw Error('کد پرسنلی تکراری یا نامعتبر است.');
 if(branchId&&!branches.some(x=>x.id===branchId&&x.active!==false))throw Error('شعبه کارکن معتبر نیست.');
 const restaurantRole=['waiter','cashier','barista','cook','manager'].includes(d.restaurantRole)?d.restaurantRole:null;const row={id:makeId(),name,code,phone:String(d.phone||'').trim().slice(0,30),baseSalary,branchId,restaurantRole,active:true,createdAt:new Date().toISOString()};
 atomicPersist({employees:[...employees,row]});return row;
}
function postPayroll(d){
 const replay=findBusinessReplay(payroll,'payroll',d.requestId,d);if(replay)return replay;
 const employee=employees.find(x=>x.id===d.employeeId&&x.active!==false),period=String(d.period||'').trim(),date=validDate(d.date)?d.date:toIso(d.date);
 if(!employee)throw Error('کارکن انتخاب‌شده معتبر نیست.');
 if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(period))throw Error('دوره حقوق باید به شکل سال-ماه باشد.');
 if(!validDate(date))throw Error('تاریخ ثبت حقوق معتبر نیست.');
 if(payroll.some(x=>x.employeeId===employee.id&&x.period===period&&x.status==='posted'))throw Error('حقوق این کارکن برای این دوره قبلاً ثبت شده است.');
 const base=money(d.base===undefined?employee.baseSalary:d.base),allowances=money(d.allowances||0),overtime=money(d.overtime||0),bonus=money(d.bonus||0),deductions=money(d.deductions||0);
 const gross=safeMoneySum([base,allowances,overtime,bonus]);if(!gross||deductions>gross)throw Error('جمع حقوق یا کسورات معتبر نیست.');
 const dimensions=normalizeDimensions(d);const net=gross-deductions,row={id:makeId(),requestKey:d.requestId?('payroll:'+String(d.requestId).trim()):null,requestHash:d.requestId?businessPayloadFingerprint(d):null,costCenterId:dimensions.costCenterId,projectId:dimensions.projectId,employeeId:employee.id,employeeName:employee.name,branchId:employee.branchId||null,period,date,base,allowances,overtime,bonus,gross,deductions,net,status:'posted',createdAt:new Date().toISOString()};
 const lines=[{accountCode:'5101',debit:gross,credit:0}];if(net)lines.push({accountCode:'2002',debit:0,credit:net});if(deductions)lines.push({accountCode:'2003',debit:0,credit:deductions});
 const voucher=makeVoucher({voucherId:'biz-payroll-'+row.id,date,description:'حقوق '+employee.name+' · '+period,lines,sourceKey:'business:payroll:'+row.id,branchId:row.branchId,costCenterId:dimensions.costCenterId,projectId:dimensions.projectId});
 atomicPersist({payroll:[...payroll,row],voucher});return row;
}
function parseBankStatementCsv(input){
 const source=String(input??'').replace(/^\uFEFF/,'');
 if(!source.trim())throw Error('متن صورت‌حساب خالی است.');
 const records=[];let row=[],field='',quoted=false,afterQuote=false;
 const pushField=()=>{row.push(field);field='';afterQuote=false};
 const pushRow=()=>{pushField();if(row.some(value=>String(value).trim()!==''))records.push(row);row=[]};
 for(let i=0;i<source.length;i++){
  const ch=source[i];
  if(quoted){if(ch==='"'&&source[i+1]==='"'){field+='"';i++}else if(ch==='"'){quoted=false;afterQuote=true}else field+=ch;continue}
  if(afterQuote){if(ch===','){pushField();continue}if(ch==='\n'||ch==='\r'){if(ch==='\r'&&source[i+1]==='\n')i++;pushRow();continue}if(/\s/.test(ch))continue;throw Error('پس از پایان فیلد نقل‌قول‌شده، جداکننده معتبر نیست.')}
  if(ch==='"'){if(field.trim())throw Error('علامت نقل‌قول در ساختار CSV معتبر نیست.');field='';quoted=true;continue}
  if(ch===','){pushField();continue}
  if(ch==='\n'||ch==='\r'){if(ch==='\r'&&source[i+1]==='\n')i++;pushRow();continue}
  field+=ch;
 }
 if(quoted)throw Error('یکی از فیلدهای CSV با علامت نقل‌قول بسته نشده است.');
 if(field!==''||row.length)pushRow();
 if(!records.length)throw Error('هیچ ردیف معتبری در صورت‌حساب پیدا نشد.');
 const first=records[0].map(value=>String(value).trim().toLowerCase());
 const headerDate=/^(date|transaction date|تاریخ|تاریخ تراکنش)$/i.test(first[0]||'');
 const headerAmount=/^(amount|debit|credit|مبلغ|برداشت|واریز)$/i.test(first[1]||'');
 if(headerDate&&headerAmount)records.shift();
 if(!records.length)throw Error('صورت‌حساب فقط شامل عنوان ستون‌هاست و ردیفی ندارد.');
 if(records.length>5000)throw Error('صورت‌حساب نمی‌تواند بیش از ۵۰۰۰ ردیف داشته باشد.');
 return records.map((columns,index)=>{if(columns.length<2)throw Error('ساختار ردیف '+(index+1)+' معتبر نیست؛ تاریخ و مبلغ الزامی است.');return {date:String(columns[0]||'').trim(),amount:digits(String(columns[1]||'').trim()),reference:String(columns[2]||'').trim(),description:columns.slice(3).join(',').trim()}});
}
function statementBatchSignature(rows){return JSON.stringify(rows.map(x=>[x.date,x.amount,String(x.reference||''),String(x.description||'')]).sort((a,b)=>JSON.stringify(a).localeCompare(JSON.stringify(b))))}
function importBankStatement(accountCode,rows){const bank=banks.find(x=>x.accountCode===String(accountCode)&&x.active);if(!bank)throw Error('حساب بانکی فعال برای مغایرت‌گیری پیدا نشد.');if(!Array.isArray(rows)||!rows.length||rows.length>5000)throw Error('صورت‌حساب باید بین ۱ تا ۵۰۰۰ ردیف داشته باشد.');const batchId=makeId(),seen=new Set(),items=rows.map((r,index)=>{const date=toIso(r.date),amount=Number(digits(r.amount)),reference=String(r.reference||'').trim().slice(0,100),description=String(r.description||'').trim().slice(0,200);if(!validDate(date)||!Number.isSafeInteger(amount)||amount===0||Math.abs(amount)>Number.MAX_SAFE_INTEGER)throw Error('تاریخ یا مبلغ ردیف '+(index+1)+' صورت‌حساب معتبر نیست.');const key=[date,amount,reference].join('|');if(seen.has(key)||reference&&reconciliations.some(x=>x.accountCode===bank.accountCode&&x.date===date&&x.amount===amount&&x.reference===reference))throw Error('ردیف تکراری در صورت‌حساب وجود دارد: '+(index+1));seen.add(key);return{id:makeId(),batchId,accountCode:bank.accountCode,date,amount,reference,description,status:'unmatched',matchedSourceKey:null,createdAt:new Date().toISOString()}});const signature=statementBatchSignature(items),existingBatches=new Map();for(const item of reconciliations.filter(x=>x.accountCode===bank.accountCode)){if(!existingBatches.has(item.batchId))existingBatches.set(item.batchId,[]);existingBatches.get(item.batchId).push(item)}if([...existingBatches.values()].some(batch=>statementBatchSignature(batch)===signature))throw Error('این صورت‌حساب قبلاً برای همین حساب بانکی وارد شده است.');const event=createAuditEvent('bank-statement.imported',{accountCode:bank.accountCode,batchId,rowCount:items.length,rowIds:items.map(x=>x.id)});atomicPersist({reconciliations:[...reconciliations,...items],auditEvents:[...auditEvents,event]});return items}
function reconcileBankStatement(accountCode,batchId){const bank=banks.find(x=>x.accountCode===String(accountCode)&&x.active);if(!bank)throw Error('حساب بانکی فعال پیدا نشد.');const rows=reconciliations.filter(x=>x.accountCode===bank.accountCode&&(!batchId||x.batchId===batchId));if(!rows.length)throw Error('ردیف صورت‌حسابی برای تطبیق وجود ندارد.');const used=new Set(reconciliations.filter(x=>x.status==='matched'&&x.matchedSourceKey).map(x=>x.matchedSourceKey)),events=[],now=new Date().toISOString();const next=reconciliations.map(row=>{if(!rows.some(x=>x.id===row.id)||row.status==='matched')return row;const candidates=journalEntries.filter(v=>v.status!=='void'&&v.date===row.date&&!used.has(v.sourceKey)&&Array.isArray(v.lines)&&v.lines.reduce((sum,line)=>sum+(String(line.accountCode)===bank.accountCode?Number(line.debit||0)-Number(line.credit||0):0),0)===row.amount);if(candidates.length!==1)return row;const voucher=candidates[0];used.add(voucher.sourceKey);events.push(createAuditEvent('bank-statement.auto-matched',{accountCode:bank.accountCode,batchId:row.batchId,rowId:row.id,sourceKey:voucher.sourceKey,amount:row.amount,date:row.date}));return{...row,status:'matched',matchedSourceKey:voucher.sourceKey,matchedAt:now,matchMethod:'automatic'}});atomicPersist({reconciliations:next,auditEvents:[...auditEvents,...events]});return bankReconciliationSummary(bank.accountCode,batchId)}
function bankReconciliationAuditLog(accountCode,batchId,filters={}){const action=String(filters.action||''),from=String(filters.from||''),to=String(filters.to||'');if(from&&to&&from>to)throw Error('بازه تاریخ سوابق ممیزی نامعتبر است.');return copy(auditEvents.filter(x=>x.action.startsWith('bank-statement.')&&(!accountCode||x.details.accountCode===String(accountCode))&&(!batchId||x.details.batchId===batchId)&&(!action||x.action===action)&&(!from||String(x.createdAt||'').slice(0,10)>=from)&&(!to||String(x.createdAt||'').slice(0,10)<=to)).sort((a,b)=>a.createdAt.localeCompare(b.createdAt)))}
async function exportBankReconciliationAuditCsv(filters={}){const rows=bankReconciliationAuditLog(filters.accountCode||null,null,filters),data=[['زمان','رویداد','کد حساب','شناسه دسته','شناسه ردیف','سند مرتبط','مبلغ','تاریخ تراکنش','تعداد ردیف']];rows.forEach(x=>{const d=x.details||{};data.push([x.createdAt,x.action,d.accountCode,d.batchId,d.rowId,d.sourceKey,d.amount,d.date,d.rowCount])});await window.HesabyarCsvExport.exportRows(data,'hesabyar-bank-reconciliation-audit');return rows.length}
function bankReconciliationSummary(accountCode,batchId){const rows=reconciliations.filter(x=>x.accountCode===String(accountCode)&&(!batchId||x.batchId===batchId));return{accountCode:String(accountCode),count:rows.length,matched:rows.filter(x=>x.status==='matched').length,unmatched:rows.filter(x=>x.status!=='matched').length,matchedAmount:rows.filter(x=>x.status==='matched').reduce((n,x)=>n+Math.abs(x.amount),0),unmatchedRows:rows.filter(x=>x.status!=='matched')}}
function bankReconciliationCandidates(rowId){const row=reconciliations.find(x=>x.id===rowId&&x.status!=='matched');if(!row)throw Error('ردیف نامنطبق صورت‌حساب پیدا نشد.');const bank=banks.find(x=>x.accountCode===row.accountCode&&x.active);if(!bank)throw Error('حساب بانکی فعال پیدا نشد.');const used=new Set(reconciliations.filter(x=>x.status==='matched'&&x.matchedSourceKey).map(x=>x.matchedSourceKey));return journalEntries.filter(v=>v.status!=='void'&&v.date===row.date&&!used.has(v.sourceKey)&&Array.isArray(v.lines)&&v.lines.reduce((sum,line)=>sum+(String(line.accountCode)===bank.accountCode?Number(line.debit||0)-Number(line.credit||0):0),0)===row.amount).map(v=>({sourceKey:v.sourceKey,date:v.date,description:v.description||v.voucherId||'سند حسابداری',amount:row.amount}))}
function matchBankStatementRow(rowId,sourceKey){const row=reconciliations.find(x=>x.id===rowId&&x.status!=='matched');if(!row)throw Error('ردیف نامنطبق صورت‌حساب پیدا نشد.');const candidates=bankReconciliationCandidates(rowId);const selected=candidates.find(x=>x.sourceKey===String(sourceKey||''));if(!selected)throw Error('سند انتخاب‌شده با تاریخ و مبلغ ردیف بانکی تطبیق ندارد یا قبلاً استفاده شده است.');const next=reconciliations.map(x=>x.id===rowId?{...x,status:'matched',matchedSourceKey:selected.sourceKey,matchedAt:new Date().toISOString(),matchMethod:'manual'}:x),event=createAuditEvent('bank-statement.manually-matched',{accountCode:row.accountCode,batchId:row.batchId,rowId:row.id,sourceKey:selected.sourceKey,amount:row.amount,date:row.date});atomicPersist({reconciliations:next,auditEvents:[...auditEvents,event]});return bankReconciliationSummary(row.accountCode,row.batchId)}

function createBankAccount(d){
 const name=String(d.name||'').trim(),code=String(d.accountCode||'').trim(),kind=d.kind==='cash'?'cash':'bank';
 if(name.length<2||name.length>100)throw Error('نام حساب بانکی یا صندوق معتبر نیست.');
 if(!/^\d{4,12}$/.test(code))throw Error('کد حساب دفتر کل باید بین ۴ تا ۱۲ رقم باشد.');
 if(banks.some(x=>x.accountCode===code))throw Error('این کد حساب قبلاً ثبت شده است.');
 const stagedChart=ensureChart(),existingAccount=stagedChart.find(x=>String(x.code)===code);if(existingAccount&&existingAccount.type!=='asset')throw Error('حساب خزانه باید از نوع دارایی باشد.');if(!existingAccount)stagedChart.push({code,name,type:'asset',sourceKey:'business:treasury'});
 const row={id:makeId(),name,accountCode:code,kind,bankName:String(d.bankName||'').trim().slice(0,80),accountNumber:String(d.accountNumber||'').replace(/[^0-9]/g,'').slice(0,30),active:true,createdAt:new Date().toISOString()};
 atomicPersist({banks:[...banks,row],chartAccounts:stagedChart});return row;
}
function applyChequeInvoiceSettlement(invoice,amount,date){if(!invoice||amount>invoice.due)throw Error('مبلغ چک از مانده فاکتور بیشتر است.');let remaining=amount;const allocations=[],nextInstallments=installments.map(item=>{if(item.invoiceId!==invoice.id||item.status==='cancelled'||remaining<=0)return item;const due=Math.max(0,item.amount-item.paid),allocated=Math.min(due,remaining);if(!allocated)return item;remaining-=allocated;allocations.push({installmentId:item.id,amount:allocated});const paid=item.paid+allocated;return {...item,paid,status:paid>=item.amount?'paid':'partial',paidAt:date}});return {invoice:{...invoice,paid:invoice.paid+amount,due:invoice.due-amount},installments:nextInstallments,allocations}}
function reverseChequeInvoiceSettlement(cheque){if(!cheque.invoiceId||!cheque.invoiceSettlementActive)return {invoices,installments,allocations:[]};const invoice=invoices.find(x=>x.id===cheque.invoiceId&&x.status==='posted');if(!invoice||invoice.paid<cheque.amount||invoice.due+cheque.amount>invoice.total)throw Error('برگشت چک با مانده فعلی فاکتور سازگار نیست؛ ابتدا مغایرت تسویه را بررسی کن.');const allocations=Array.isArray(cheque.invoiceInstallmentAllocations)?cheque.invoiceInstallmentAllocations:[];let nextInstallments;if(allocations.length){for(const allocation of allocations){const item=installments.find(x=>x.id===allocation.installmentId);if(!item||item.status==='cancelled'||item.paid<allocation.amount)throw Error('مانده پرداخت قسط برای برگشت تخصیص چک کافی نیست.')}nextInstallments=installments.map(item=>{const allocation=allocations.find(x=>x.installmentId===item.id);if(!allocation)return item;const paid=item.paid-allocation.amount;return {...item,paid,status:paid===0?'pending':paid>=item.amount?'paid':'partial',paidAt:paid?item.paidAt:null}})}else{const active=installments.filter(x=>x.invoiceId===invoice.id&&x.status!=='cancelled').sort((a,b)=>Number(a.sequence||0)-Number(b.sequence||0)),last=active[active.length-1];nextInstallments=last?installments.map(item=>item.id===last.id?{...item,amount:item.amount+cheque.amount,status:item.paid>=item.amount+cheque.amount?'paid':item.paid?'partial':'pending'}:item):installments}return {invoices:invoices.map(x=>x.id===invoice.id?{...invoice,paid:invoice.paid-cheque.amount,due:invoice.due+cheque.amount}:x),installments:nextInstallments,allocations}}
function registerCheque(d){
 const direction=d.direction,number=String(d.number||'').trim().slice(0,40),bankName=String(d.bankName||'').trim().slice(0,80),party=parties.find(x=>x.id===d.partyId),amount=money(d.amount),dueDate=toIso(d.dueDate),issueDate=toIso(d.issueDate||d.dueDate),invoice=d.invoiceId?invoices.find(x=>x.id===String(d.invoiceId)&&x.status==='posted'):null;
 if(!['received','issued'].includes(direction))throw Error('نوع چک معتبر نیست.');
 if(!number||!bankName||!party||!amount||!validDate(dueDate)||!validDate(issueDate))throw Error('شماره، بانک، طرف حساب، مبلغ و تاریخ چک را صحیح وارد کن.');
 if(direction==='received'&&!['customer','both'].includes(party.type)||direction==='issued'&&!['supplier','both'].includes(party.type))throw Error('نقش طرف حساب با نوع چک سازگار نیست.');
 if(d.invoiceId&&!invoice)throw Error('فاکتور مرتبط معتبر یا ثبت‌شده نیست.');
 if(invoice&&(invoice.partyId!==party.id||(direction==='received'&&invoice.type!=='sale')||(direction==='issued'&&invoice.type!=='purchase')))throw Error('نوع چک یا طرف حساب با فاکتور مرتبط سازگار نیست.');
 if(invoice&&amount>invoice.due)throw Error('مبلغ چک از مانده فاکتور بیشتر است.');
 const chequeNumberKey=digits(number).replace(/\s+/g,'').toLocaleUpperCase(),bankKey=bankName.normalize('NFKC').trim().replace(/\s+/g,' ').toLocaleLowerCase();if(cheques.some(x=>x.direction===direction&&digits(x.number).replace(/\s+/g,'').toLocaleUpperCase()===chequeNumberKey&&String(x.bankName||'').normalize('NFKC').trim().replace(/\s+/g,' ').toLocaleLowerCase()===bankKey))throw Error('چکی با این شماره و بانک قبلاً ثبت شده است.');
 const status=direction==='received'?'received':'issued',settlement=invoice?applyChequeInvoiceSettlement(invoice,amount,issueDate):{invoice:null,installments,allocations:[]},row={id:makeId(),number,bankName,partyId:party.id,partyName:party.name,direction,amount,issueDate,dueDate,status,accountCode:null,invoiceId:invoice?.id||null,invoiceSettlementActive:!!invoice,invoiceInstallmentAllocations:settlement.allocations,branchId:invoice?.branchId||null,costCenterId:invoice?.costCenterId||null,projectId:invoice?.projectId||null,history:[{status,date:issueDate,createdAt:new Date().toISOString()}],createdAt:new Date().toISOString()};
 ensureChart();const lines=direction==='received'?[{accountCode:'1102',debit:amount},{accountCode:'1101',credit:amount}]:[{accountCode:'2002',debit:amount},{accountCode:'2102',credit:amount}],voucher=makeVoucher({voucherId:'biz-cheque-'+row.id+'-'+status,date:issueDate,description:(direction==='received'?'دریافت چک ':'صدور چک ')+number,lines,sourceKey:'business:cheque:'+row.id+':'+status,branchId:row.branchId||null,costCenterId:row.costCenterId||null,projectId:row.projectId||null});
 const audit=createAuditEvent('cheque.registered',{chequeId:row.id,direction,invoiceId:row.invoiceId,amount,partyId:party.id});atomicPersist({cheques:[...cheques,row],invoices:invoice?invoices.map(x=>x.id===invoice.id?settlement.invoice:x):invoices,installments:settlement.installments,auditEvents:[...auditEvents,audit],voucher});return row;
}
function transitionCheque(id,status,d){
 const cheque=cheques.find(x=>x.id===id);if(!cheque)throw Error('چک پیدا نشد.');const rawEventId=d.eventId||d.requestId||null,eventId=rawEventId===null?null:String(rawEventId).trim(),eventPayload={chequeId:id,status,date:d.date,accountCode:d.accountCode||null,description:d.description||''};if(rawEventId!==null&&(!eventId||eventId.length>128))throw Error('شناسه رویداد چک باید بین ۱ تا ۱۲۸ نویسه باشد.');if(eventId){const prior=(cheque.history||[]).find(x=>x&&x.requestKey==='cheque-event:'+eventId);if(prior){if(prior.requestHash!==businessPayloadFingerprint(eventPayload))throw Error('شناسه رویداد چک قبلاً با اطلاعات متفاوت استفاده شده است.');return cheque}}
 const states=cheque.direction==='received'?{received:['deposited','cleared','bounced','returned'],deposited:['cleared','bounced','returned'],bounced:['received'],returned:[],cleared:[]}:{issued:['cleared','bounced'],bounced:['issued'],cleared:[]};
 if(!states[cheque.status]||!states[cheque.status].includes(status))throw Error('تغییر وضعیت انتخاب‌شده برای این چک مجاز نیست.');
 const date=toIso(d.date);if(!validDate(date))throw Error('تاریخ رویداد چک معتبر نیست.');
 let voucher=null,accountCode=null,invoiceState={invoices,installments,allocations:cheque.invoiceInstallmentAllocations||[]},invoiceSettlementActive=cheque.invoiceSettlementActive===true;
 if(status==='cleared'){accountCode=String(d.accountCode||'');if(!banks.some(x=>x.accountCode===accountCode&&x.active))throw Error('برای وصول یا پرداخت چک، حساب بانکی فعال انتخاب کن.');ensureChart();const lines=cheque.direction==='received'?[{accountCode,debit:cheque.amount},{accountCode:'1102',credit:cheque.amount}]:[{accountCode:'2102',debit:cheque.amount},{accountCode,credit:cheque.amount}];voucher=makeVoucher({voucherId:'biz-cheque-'+cheque.id+'-'+status,date,description:(cheque.direction==='received'?'وصول چک دریافتی ':'پرداخت چک صادره ')+cheque.number,lines,sourceKey:'business:cheque:'+cheque.id+':'+status,branchId:cheque.branchId||null,costCenterId:cheque.costCenterId||null,projectId:cheque.projectId||null});}
 else if(status==='bounced'||status==='returned'){ensureChart();const lines=cheque.direction==='received'?[{accountCode:'1101',debit:cheque.amount},{accountCode:'1102',credit:cheque.amount}]:[{accountCode:'2102',debit:cheque.amount},{accountCode:'2002',credit:cheque.amount}];voucher=makeVoucher({voucherId:'biz-cheque-'+cheque.id+'-'+status,date,description:(status==='returned'?'عودت چک ':'برگشت چک ')+cheque.number,lines,sourceKey:'business:cheque:'+cheque.id+':'+status,branchId:cheque.branchId||null,costCenterId:cheque.costCenterId||null,projectId:cheque.projectId||null});}
 else if(status==='received'&&cheque.direction==='received'){ensureChart();const lines=[{accountCode:'1102',debit:cheque.amount},{accountCode:'1101',credit:cheque.amount}];voucher=makeVoucher({voucherId:'biz-cheque-'+cheque.id+'-re-received-'+cheque.history.length,date,description:'دریافت مجدد چک '+cheque.number,lines,sourceKey:'business:cheque:'+cheque.id+':re-received:'+cheque.history.length,branchId:cheque.branchId||null,costCenterId:cheque.costCenterId||null,projectId:cheque.projectId||null});}
 else if(status==='issued'&&cheque.direction==='issued'){ensureChart();const lines=[{accountCode:'2002',debit:cheque.amount},{accountCode:'2102',credit:cheque.amount}];voucher=makeVoucher({voucherId:'biz-cheque-'+cheque.id+'-re-issued-'+cheque.history.length,date,description:'صدور مجدد چک '+cheque.number,lines,sourceKey:'business:cheque:'+cheque.id+':re-issued:'+cheque.history.length,branchId:cheque.branchId||null,costCenterId:cheque.costCenterId||null,projectId:cheque.projectId||null});}
 if((status==='bounced'||status==='returned')&&invoiceSettlementActive){invoiceState=reverseChequeInvoiceSettlement(cheque);invoiceSettlementActive=false;}
 else if((status==='received'&&cheque.direction==='received'||status==='issued'&&cheque.direction==='issued')&&cheque.invoiceId&&!invoiceSettlementActive){const linked=invoices.find(x=>x.id===cheque.invoiceId&&x.status==='posted');if(!linked)throw Error('فاکتور مرتبط برای تسویه مجدد پیدا نشد.');const allocation=applyChequeInvoiceSettlement(linked,cheque.amount,date);invoiceState={invoices:invoices.map(x=>x.id===linked.id?allocation.invoice:x),installments:allocation.installments,allocations:allocation.allocations};invoiceSettlementActive=true;}
 const event={status,date,accountCode,description:String(d.description||'').trim().slice(0,200),requestKey:eventId?('cheque-event:'+eventId):null,requestHash:eventId?businessPayloadFingerprint(eventPayload):null,createdAt:new Date().toISOString()},updated={...cheque,status,accountCode:accountCode||cheque.accountCode,invoiceSettlementActive,invoiceInstallmentAllocations:invoiceState.allocations,history:[...cheque.history,event]},audit=createAuditEvent('cheque.status-changed',{chequeId:cheque.id,fromStatus:cheque.status,toStatus:status,invoiceId:cheque.invoiceId,amount:cheque.amount});
 atomicPersist({cheques:cheques.map(x=>x.id===id?updated:x),invoices:invoiceState.invoices,installments:invoiceState.installments,auditEvents:[...auditEvents,audit],voucher});return updated;
}
function transferStock(d){
 const good=goods.find(x=>x.id===d.goodsId&&x.kind==='goods'),from=warehouses.find(x=>x.id===d.fromWarehouseId),to=warehouses.find(x=>x.id===d.toWarehouseId),date=toIso(d.date),amount=quantity(d.quantity);
 if(!good)throw Error('کالای قابل انتقال معتبر نیست.');
 if(!from||!to||from.id===to.id)throw Error('انبار مبدأ و مقصد باید معتبر و متفاوت باشند.');
 if(!validDate(date))throw Error('تاریخ انتقال معتبر نیست.');
 const serialNumbers=Array.isArray(d.serialNumbers)?d.serialNumbers.map(x=>String(x).trim()).filter(Boolean):String(d.serialNumbers||'').split(/[،,\\n;]/).map(x=>x.trim()).filter(Boolean);
 let nextSerials=serials.map(x=>copy(x));
 if(good.trackSerials){
  if(!Number.isInteger(amount)||serialNumbers.length!==amount)throw Error('برای انتقال کالای سریالی باید شماره سریال تمام واحدهای انتقالی وارد شود.');
  const normalized=serialNumbers.map(x=>x.toLocaleLowerCase());
  if(normalized.some(x=>!x)||new Set(normalized).size!==normalized.length)throw Error('شماره سریال خالی یا تکراری در انتقال وجود دارد.');
  for(const serialNumber of serialNumbers){
   if(serialNumber.length>100)throw Error('شماره سریال بیش از حد مجاز است.');
   const item=nextSerials.find(x=>x.goodsId===good.id&&String(x.serialNumber).toLocaleLowerCase()===serialNumber.toLocaleLowerCase());
   if(!item||item.status!=='in_stock'||item.warehouseId!==from.id)throw Error('شماره سریال در انبار مبدأ موجود نیست: '+serialNumber);
   item.warehouseId=to.id;
   item.history=[...(item.history||[]),{action:'warehouse_transfer',date,fromWarehouseId:from.id,fromWarehouseName:from.name,toWarehouseId:to.id,toWarehouseName:to.name}];
  }
 }else if(serialNumbers.length)throw Error('برای کالای بدون ردیابی سریال، شماره سریال وارد نکن.');
 const unitCost=averageUnitCost(good.id,from.id,stock),nextStock=stock.slice();
 nextStock.splice(0,nextStock.length,...applyStockMovement(nextStock,{goodsId:good.id,warehouseId:from.id,quantity:-amount,unitCost,type:'warehouse-transfer-out',date,note:'انتقال به '+to.name}));
 nextStock.splice(0,nextStock.length,...applyStockMovement(nextStock,{goodsId:good.id,warehouseId:to.id,quantity:amount,unitCost,type:'warehouse-transfer-in',date,note:'انتقال از '+from.name}));
 const row={id:makeId(),number:'T-'+String(transfers.length+1).padStart(6,'0'),goodsId:good.id,goodsName:good.name,fromWarehouseId:from.id,fromWarehouseName:from.name,toWarehouseId:to.id,toWarehouseName:to.name,quantity:amount,serialNumbers:good.trackSerials?serialNumbers:[],unitCost,value:Math.round(amount*unitCost),date,createdAt:new Date().toISOString()};
 const audit=good.trackSerials?createAuditEvent('inventory.serial-transferred',{transferId:row.id,number:row.number,goodsId:good.id,fromWarehouseId:from.id,toWarehouseId:to.id,serialNumbers}):null;
 atomicPersist({stock:nextStock,transfers:[...transfers,row],serials:nextSerials,auditEvents:audit?[...auditEvents,audit]:auditEvents});
 return row;
}
function adjustStock(d){const good=goods.find(x=>x.id===d.goodsId&&x.kind==='goods'),warehouse=warehouses.find(x=>x.id===d.warehouseId),date=toIso(d.date),delta=Number(d.delta);if(!good)throw Error('کالای قابل اصلاح معتبر نیست.');if(!warehouse)throw Error('انبار اصلاح موجودی معتبر نیست.');if(!validDate(date)||!Number.isFinite(delta)||delta===0||Math.abs(delta)>1e9||Math.round(delta*1000)!==delta*1000)throw Error('مقدار یا تاریخ اصلاح موجودی معتبر نیست.');const unitCost=averageUnitCost(good.id,warehouse.id,stock)||good.cost,value=Math.round(Math.abs(delta)*unitCost),nextStock=applyStockMovement(stock,{goodsId:good.id,warehouseId:warehouse.id,quantity:delta,unitCost,type:'inventory-adjustment',date,note:String(d.reason||'اصلاح موجودی').slice(0,200)}),row={id:makeId(),number:'A-'+String(adjustments.length+1).padStart(6,'0'),goodsId:good.id,goodsName:good.name,warehouseId:warehouse.id,warehouseName:warehouse.name,delta,unitCost,value,date,reason:String(d.reason||'اصلاح موجودی').trim().slice(0,200),createdAt:new Date().toISOString()};let voucher=null;if(value>0){ensureChart();const lines=delta>0?[{accountCode:good.stockAccount||'1301',debit:value},{accountCode:'4101',credit:value}]:[{accountCode:'5001',debit:value},{accountCode:good.stockAccount||'1301',credit:value}];voucher=makeVoucher({voucherId:'biz-adjust-'+row.id,date,description:'اصلاح موجودی '+row.number+' · '+good.name,lines,sourceKey:'business:adjustment:'+row.id,branchId:warehouse.branchId||null})}atomicPersist({stock:nextStock,adjustments:[...adjustments,row],voucher});return row}
function createRecipe(d){
 const name=String(d.name||'').trim(),output=goods.find(g=>g.id===d.outputGoodId&&g.kind==='goods');
 if(name.length<2||name.length>120)throw Error('نام فرمول تولید معتبر نیست.');
 if(!output)throw Error('محصول خروجی فرمول باید یک کالای انبارپذیر باشد.');
 if(!Array.isArray(d.inputs)||!d.inputs.length)throw Error('فرمول تولید باید حداقل یک ماده اولیه داشته باشد.');
 const inputs=d.inputs.map(x=>{const g=goods.find(z=>z.id===x.goodsId&&z.kind==='goods');if(!g)throw Error('یکی از مواد اولیه معتبر نیست.');if(g.id===output.id)throw Error('محصول نهایی نمی‌تواند ماده اولیه خودش باشد.');return {goodsId:g.id,name:g.name,quantity:quantity(x.quantity),unit:g.unit}});
 const outputQuantity=quantity(d.outputQuantity||1),existingQty=stockBalance(output.id),existingValue=stock.filter(x=>x.goodsId===output.id).reduce((n,x)=>n+Math.round(Number(x.quantity||0)*Number(x.unitCost||0)),0);
 const updatedGoods=goods.map(g=>g.id===output.id?{...g,role:'finished',stockAccount:'1302'}:g),row={id:makeId(),name,outputGoodId:output.id,outputGoodName:output.name,outputQuantity,inputs,description:String(d.description||'').trim().slice(0,240),createdAt:new Date().toISOString()};
 let voucher=null;if(output.stockAccount!=='1302'&&existingQty>0&&existingValue>0){ensureChart();voucher=makeVoucher({voucherId:'biz-reclass-'+row.id,date:todayIsoSafe(),description:'انتقال موجودی محصول به حساب کالای ساخته‌شده · '+output.name,lines:[{accountCode:'1302',debit:existingValue},{accountCode:'1301',credit:existingValue}],sourceKey:'business:reclass:'+row.id})}
 atomicPersist({goods:updatedGoods,recipes:[...recipes,row],voucher});return row;
}
function runProduction(d){
 const replay=findBusinessReplay(productions,'production',d.requestId,d);if(replay)return replay;
 const recipe=recipes.find(x=>x.id===d.recipeId),warehouse=warehouses.find(x=>x.id===d.warehouseId),date=toIso(d.date);
 if(!recipe)throw Error('فرمول تولید انتخاب‌شده وجود ندارد.');if(!warehouse)throw Error('انبار تولید معتبر نیست.');if(!validDate(date))throw Error('تاریخ تولید معتبر نیست.');
 const batches=Number(d.batchCount);if(!Number.isSafeInteger(batches)||batches<=0||batches>100000)throw Error('تعداد بچ تولید باید عدد صحیح مثبت باشد.');
 const outputGood=goods.find(x=>x.id===recipe.outputGoodId&&x.kind==='goods');if(!outputGood)throw Error('کالای خروجی فرمول دیگر موجود نیست.');
 const outputQty=Math.round(recipe.outputQuantity*batches*1000)/1000,nextStock=stock.slice(),ledgerRows=[],credits={};let materialCost=0;
 for(const input of recipe.inputs){
  const good=goods.find(x=>x.id===input.goodsId&&x.kind==='goods');if(!good)throw Error('یکی از مواد اولیه فرمول حذف یا غیرفعال شده است.');
  const required=Math.round(input.quantity*batches*1000)/1000,unitCost=averageUnitCost(good.id,warehouse.id,nextStock),lineCost=Math.round(required*unitCost);
  nextStock.splice(0,nextStock.length,...applyStockMovement(nextStock,{goodsId:good.id,warehouseId:warehouse.id,quantity:-required,unitCost,type:'production-consumption',date,reference:'PROD',note:recipe.name}));
  ledgerRows.push({id:makeId(),goodsId:good.id,warehouseId:warehouse.id,quantity:-required,unitCost,type:'production-consumption',date,reference:'PROD',note:recipe.name});
  materialCost+=lineCost;const account=good.stockAccount||'1301';credits[account]=(credits[account]||0)+lineCost;
 }
 const overhead=money(d.overhead||0),overheadAccount=String(d.overheadAccount||'1001');if(overhead>0&&!['1001','2002'].includes(overheadAccount))throw Error('هزینه سربار باید از صندوق یا حساب پرداختنی ثبت شود.');
 const totalCost=materialCost+overhead;if(!Number.isSafeInteger(totalCost))throw Error('بهای تمام‌شده تولید از محدوده عدد صحیح امن خارج است.');
 const unitCost=totalCost?Math.round(totalCost/outputQty):0;
 nextStock.splice(0,nextStock.length,...applyStockMovement(nextStock,{goodsId:outputGood.id,warehouseId:warehouse.id,quantity:outputQty,unitCost,type:'production-output',date,reference:'PROD',note:recipe.name}));
 ledgerRows.push({id:makeId(),goodsId:outputGood.id,warehouseId:warehouse.id,quantity:outputQty,unitCost,type:'production-output',date,reference:'',note:recipe.name});
 const dimensions=normalizeDimensions(d);const production={id:makeId(),requestKey:d.requestId?('production:'+String(d.requestId).trim()):null,requestHash:d.requestId?businessPayloadFingerprint(d):null,number:'P-'+String(productions.length+1).padStart(6,'0'),costCenterId:dimensions.costCenterId,projectId:dimensions.projectId,recipeId:recipe.id,recipeName:recipe.name,outputGoodId:outputGood.id,outputGoodName:outputGood.name,warehouseId:warehouse.id,warehouseName:warehouse.name,branchId:warehouse.branchId||null,branchName:branches.find(x=>x.id===warehouse.branchId)?.name||'',batches,quantity:outputQty,materialCost,overhead,totalCost,unitCost,date,status:'posted',createdAt:new Date().toISOString()};
 let voucher=null;if(totalCost>0){const lines=[{accountCode:'1302',debit:totalCost},...Object.entries(credits).filter(([,v])=>v>0).map(([accountCode,credit])=>({accountCode,credit})),...(overhead?[{accountCode:overheadAccount,credit:overhead}]:[])];voucher=makeVoucher({voucherId:'biz-prod-'+production.id,date,description:'تولید '+production.number+' · '+recipe.name,lines,sourceKey:'business:production:'+production.id,branchId:production.branchId||null,costCenterId:dimensions.costCenterId,projectId:dimensions.projectId})}
 ledgerRows.forEach(x=>{x.reference=production.number;x.productionId=production.id});
 atomicPersist({productions:[...productions,production],stock:[...stock,...ledgerRows],voucher});return production;
}
function partyBalances(){const map={};parties.forEach(p=>map[p.id]={party:p,receivable:0,payable:0});for(const inv of invoices.filter(x=>x.status==='posted')){const p=map[inv.partyId];if(!p)continue;if(inv.type==='sale')p.receivable+=inv.due;if(inv.type==='sale_return')p.payable+=inv.due;if(inv.type==='purchase')p.payable+=inv.due;if(inv.type==='purchase_return')p.receivable+=inv.due}return Object.values(map)}
async function exportCsv(){const rows=[['شماره','نوع','تاریخ','طرف حساب','انبار','خالص','مالیات','جمع','تسویه','مانده']];invoices.forEach(x=>rows.push([x.number,TYPES[x.type],x.date,x.partyName,x.warehouseName,x.net,x.tax,x.total,x.paid,x.due]));await window.HesabyarCsvExport.exportRows(rows,'hesabyar-business-invoices');return rows.length}
const Core={calculateInvoice,calcLine,priceFor,stockBalance,averageUnitCost,applyStockMovement,makeVoucher,voucherLines,partyBalances,priceFor,inventoryValuation,vatSummary,invoiceSummary,receivableAging};
window.HesabyarBusinessCore=Core;if(typeof module!=='undefined'&&module.exports)module.exports=Core;
function safeMoneySum(values){let total=0;for(const value of values){if(!Number.isSafeInteger(value)||value<0||!Number.isSafeInteger(total+value))throw Error('جمع گزارش از محدوده عدد صحیح امن خارج است.');total+=value}return total}
function safeSignedSum(values){let total=0;for(const value of values){if(!Number.isSafeInteger(value)||!Number.isSafeInteger(total+value))throw Error('جمع گزارش از محدوده عدد صحیح امن خارج است.');total+=value}return total}
function inventoryValuation(goodsRows,warehouseRows,ledger){
 const out=[];for(const g of goodsRows.filter(x=>x.kind!=='service'&&x.active!==false))for(const w of warehouseRows){const quantity=stockBalance(g.id,w.id,ledger);if(!Number.isFinite(quantity)||quantity<0)throw Error('موجودی انبار معتبر نیست.');if(quantity<=0)continue;const unitCost=averageUnitCost(g.id,w.id,ledger),value=Math.round(quantity*unitCost);if(!Number.isSafeInteger(value)||value<0)throw Error('ارزش موجودی از محدوده امن خارج است.');out.push({goodsId:g.id,goodsName:g.name,warehouseId:w.id,warehouseName:w.name,quantity,unitCost,value})}return out
}
function reportRows(rows,from,to){if(from&&to&&from>to)throw Error('بازه گزارش نامعتبر است.');return rows.filter(x=>x.status==='posted'&&(!from||x.date>=from)&&(!to||x.date<=to))}
function vatSummary(rows,from,to){
 const result={sales:0,salesReturns:0,purchases:0,purchaseReturns:0,outputVat:0,inputVat:0,netVat:0,count:0};
 for(const x of reportRows(rows,from,to)){if(!Number.isSafeInteger(x.net)||x.net<0||!Number.isSafeInteger(x.tax)||x.tax<0)throw Error('مقادیر مالیات فاکتور معتبر نیست.');result.count++;if(x.type==='sale'){result.sales=safeMoneySum([result.sales,x.net]);result.outputVat=safeSignedSum([result.outputVat,x.tax])}else if(x.type==='sale_return'){result.salesReturns=safeMoneySum([result.salesReturns,x.net]);result.outputVat=safeSignedSum([result.outputVat,-x.tax])}else if(x.type==='purchase'){result.purchases=safeMoneySum([result.purchases,x.net]);result.inputVat=safeSignedSum([result.inputVat,x.tax])}else if(x.type==='purchase_return'){result.purchaseReturns=safeMoneySum([result.purchaseReturns,x.net]);result.inputVat=safeSignedSum([result.inputVat,-x.tax])}}
 result.netVat=safeSignedSum([result.outputVat,-result.inputVat]);return result
}
function invoiceSummary(rows,from,to){
 const result={count:0,sales:0,salesReturns:0,purchases:0,purchaseReturns:0,paid:0,due:0};
 for(const x of reportRows(rows,from,to)){for(const key of ['total','paid','due'])if(!Number.isSafeInteger(Number(x[key]||0))||Number(x[key]||0)<0)throw Error('مبلغ فاکتور معتبر نیست.');result.count++;if(x.type==='sale')result.sales=safeMoneySum([result.sales,x.total]);else if(x.type==='sale_return')result.salesReturns=safeMoneySum([result.salesReturns,x.total]);else if(x.type==='purchase')result.purchases=safeMoneySum([result.purchases,x.total]);else if(x.type==='purchase_return')result.purchaseReturns=safeMoneySum([result.purchaseReturns,x.total]);result.paid=safeMoneySum([result.paid,x.paid||0]);result.due=safeMoneySum([result.due,x.due||0])}
 result.netSales=safeSignedSum([result.sales,-result.salesReturns]);result.netPurchases=safeSignedSum([result.purchases,-result.purchaseReturns]);return result
}
function receivableAging(rows,asOf){
 const cutoff=Date.parse((asOf||todayIsoSafe())+'T12:00:00');if(!Number.isFinite(cutoff))throw Error('تاریخ مبنای گزارش معتبر نیست.');
 const groups={current:0,'1-30':0,'31-60':0,'61-90':0,'90+':0},details=[];
 for(const x of rows.filter(v=>v.status==='posted'&&v.type==='sale'&&v.due>0)){const date=Date.parse(x.date+'T12:00:00');if(!Number.isFinite(date)||!Number.isSafeInteger(x.due))throw Error('تاریخ یا مانده یکی از فاکتورها معتبر نیست.');const age=Math.max(0,Math.floor((cutoff-date)/86400000)),bucket=age===0?'current':age<=30?'1-30':age<=60?'31-60':age<=90?'61-90':'90+';groups[bucket]=safeMoneySum([groups[bucket],x.due]);details.push({number:x.number,partyName:x.partyName,ageDays:age,bucket,amount:x.due})}
 return {groups,total:safeMoneySum(Object.values(groups)),details}
}

function notify(msg,error=false){alert((error?'خطا: ':'')+msg)}
if(typeof window.addEventListener==='function')window.addEventListener('hesabyar-business-refresh-required',event=>{const message=String(event?.detail?.message||'وضعیت عملیات کسب‌وکار تازه‌سازی نشد.');notify('اطلاعات این تب هنوز به‌روز نشده است. صفحه را بدون بستن یا بازنویسی تغییرات ذخیره‌نشده بررسی کن. جزئیات: '+message,true)});
let guildExtras=null;
function renderCommissionWorkspace(){
 const host=$('bizCommissionList'),employee=$('bizCommissionEmployee');if(!host||!employee)return;
 const selected=employee.value;employee.innerHTML='<option value="">انتخاب فروشنده</option>'+employees.filter(x=>x.active!==false).map(x=>'<option value="'+esc(x.id)+'">'+esc(x.name)+'</option>').join('');
 if(employees.some(x=>x.id===selected&&x.active!==false))employee.value=selected;
 const from=$('bizCommissionFrom')?.value||'',to=$('bizCommissionTo')?.value||'';
 try{const rules=window.HesabyarBusiness?.salesCommissionRules?.()||{},rows=window.HesabyarBusiness?.salesCommissionReport?.(rules,{from,to})||[];
  host.innerHTML=rows.length?'<div class="table-wrap"><table><thead><tr><th>فروشنده</th><th>تعداد فاکتور</th><th>فروش خالص</th><th>وصول خالص</th><th>برگشت</th><th>مبنای محاسبه</th><th>پورسانت</th></tr></thead><tbody>'+rows.map(x=>{const e=employees.find(y=>y.id===x.salespersonId);return '<tr><td>'+esc(e?.name||'فروشنده حذف‌شده')+'</td><td>'+fmt(x.invoices)+'</td><td>'+fmt(x.salesNet)+'</td><td>'+fmt(x.collected)+'</td><td>'+fmt(x.returnsNet)+'</td><td>'+(x.basis==='collected'?'وصولی':'فروش خالص')+'</td><td><b>'+fmt(x.commission)+' تومان</b></td></tr>'}).join('')+'</tbody></table></div>':'<div class="empty">برای این بازه فروشنده‌ای با قاعده پورسانت و فاکتور ثبت‌شده پیدا نشد.</div>';
 }catch(error){host.innerHTML='<div class="empty">'+esc(error.message||'گزارش پورسانت در دسترس نیست.')+'</div>'}
}
function render(){
  try{if(guildExtras)guildExtras()}catch{}
  try{renderCommissionWorkspace()}catch{}
 if(!$('businessSection'))return;
 $('bizCostCenterList').innerHTML=costCenters.length?costCenters.map(x=>'<div class="tx"><b>'+esc(x.code||'—')+' · '+esc(x.name)+'</b><span class="tx-meta">'+esc(x.description||'')+'</span></div>').join(''):'<div class="empty">مرکز هزینه‌ای ثبت نشده است.</div>';
 $('bizProjectList').innerHTML=projects.length?projects.map(x=>'<div class="tx"><b>'+esc(x.code||'—')+' · '+esc(x.name)+'</b><span class="tx-meta">'+esc(costCenters.find(c=>c.id===x.costCenterId)?.name||'بدون مرکز هزینه')+' · بودجه: '+fmt(x.budget)+' تومان</span></div>').join(''):'<div class="empty">پروژه‌ای ثبت نشده است.</div>';
 const centerOptions='<option value="">بدون تخصیص</option>'+costCenters.filter(x=>x.active!==false).map(x=>'<option value="'+esc(x.id)+'">'+esc(x.name)+'</option>').join('');
 const projectOptions='<option value="">بدون تخصیص</option>'+projects.filter(x=>x.active!==false).map(x=>'<option value="'+esc(x.id)+'">'+esc(x.name)+'</option>').join('');
 ['bizDimCostCenter','bizProductionDimCostCenter','bizPayrollDimCostCenter','bizQuickDimCostCenter','bizProjectCostCenter'].forEach(id=>{const el=$(id);if(el){const selected=el.value;el.innerHTML=centerOptions;el.value=selected}});
 ['bizDimProject','bizProductionDimProject','bizPayrollDimProject','bizQuickDimProject'].forEach(id=>{const el=$(id);if(el){const selected=el.value;el.innerHTML=projectOptions;el.value=selected}});
 $('bizKpis').innerHTML=[['اشخاص',parties.length],['کالا و خدمات',goods.length],['فاکتورها',invoices.length],['ارزش موجودی',fmt(stock.reduce((n,x)=>n+Math.round(Number(x.quantity||0)*Number(x.unitCost||0)),0))+' تومان']].map(x=>'<div class="card"><div class="k">'+x[0]+'</div><div class="v">'+x[1]+'</div></div>').join('');
 $('bizPartyList').innerHTML=parties.length?'<div class="tx-meta">اشخاص: '+parties.map(p=>esc(p.name)+' ('+({customer:'مشتری',supplier:'تأمین‌کننده',both:'هر دو'}[p.type])+')').join(' · ')+'</div>':'<div class="empty">هنوز طرف حسابی ثبت نشده است.</div>';
 $('bizGoodList').innerHTML=goods.length?'<div class="tx-meta">اقلام: '+goods.map(g=>esc(g.category||'سایر')+' / '+esc(g.name)+' · '+esc(goodUnits(g).map(u=>u.name).join("، "))+' · '+fmt(g.price)+' تومان').join(' | ')+'</div>':'<div class="empty">هنوز کالا یا خدمتی ثبت نشده است.</div>';
 $('bizWarehouseBranch').innerHTML='<option value="">بدون تخصیص شعبه</option>'+branches.filter(x=>x.active!==false).map(x=>'<option value="'+esc(x.id)+'">'+esc(x.name)+'</option>').join('');
 $('bizWarehouseList').innerHTML=warehouses.length?'<div class="tx-meta">'+warehouses.map(w=>esc(w.name)).join(' · ')+'</div>':'<div class="empty">هنوز انباری ثبت نشده است.</div>';
 const allowed=['sale','sale_return'].includes($('bizInvoiceType')?.value)?['customer','both']:['supplier','both'],invoiceParty=$('bizInvoiceParty'),selectedParty=invoiceParty.value;
 invoiceParty.innerHTML='<option value="">انتخاب طرف حساب</option>'+parties.filter(p=>allowed.includes(p.type)).map(p=>'<option value="'+esc(p.id)+'">'+esc(p.name)+'</option>').join('');if(parties.some(p=>p.id===selectedParty&&allowed.includes(p.type)))invoiceParty.value=selectedParty;
 const invoiceType=$('bizInvoiceType').value,isReturn=invoiceType==='sale_return'||invoiceType==='purchase_return',originalField=$('bizInvoiceOriginalField'),originalSelect=$('bizInvoiceOriginal'),selectedOriginal=originalSelect.value,originalType=invoiceType==='sale_return'?'sale':'purchase',originalRows=isReturn?invoices.filter(x=>x.status==='posted'&&x.type===originalType&&(!invoiceParty.value||x.partyId===invoiceParty.value)):[];originalField.hidden=!isReturn;originalSelect.required=isReturn;originalSelect.innerHTML='<option value="">انتخاب فاکتور اصلی</option>'+originalRows.map(x=>'<option value="'+esc(x.id)+'">'+esc(x.number)+' · '+esc(x.partyName)+' · '+esc(x.date)+' · مانده '+fmt(x.due)+'</option>').join('');if(originalRows.some(x=>x.id===selectedOriginal))originalSelect.value=selectedOriginal;
  {const list=$('bizShiftList');if(list){const rows=shifts.slice().reverse();list.innerHTML=rows.length?rows.map(x=>{if(x.status==='open'){const r=currentShiftReport(x.id);return '<div class="tx"><div><b>'+esc(x.cashier)+' · شیفت باز</b><div class="tx-meta">نقد مورد انتظار '+fmt(r.expectedCash)+' تومان · فروش '+r.salesCount+' · برگشت '+r.returnsCount+'</div></div><div class="tx-right"><input class="biz-shift-count" data-shift="'+esc(x.id)+'" inputmode="numeric" placeholder="نقد شمارش‌شده"><button class="smallbtn" data-shift-close="'+esc(x.id)+'">بستن شیفت</button></div></div>'}return '<div class="tx"><div><b>'+esc(x.cashier)+' · بسته‌شده</b><div class="tx-meta">مورد انتظار '+fmt(x.expectedCash)+' · شمارش '+fmt(x.countedCash)+' · اختلاف '+fmt(x.variance)+' تومان</div></div></div>'}).join(''):'<div class="empty">شیفتی ثبت نشده است.</div>';list.querySelectorAll('[data-shift-close]').forEach(btn=>btn.onclick=async()=>{try{const id=btn.dataset.shiftClose,input=list.querySelector('.biz-shift-count[data-shift="'+id+'"]');const closed=closeCashShift(id,{countedCash:input.value});await window.HesabyarVault?.flush?.();await afterModuleChange();render();notify('شیفت بسته شد؛ اختلاف صندوق '+fmt(closed.variance)+' تومان.')}catch(err){notify(err.message||'بستن شیفت ناموفق بود.',true)}})}}
  {const box=$('bizLeadList');if(box){const ov=crmOverview(),s=ov.summary,label={lead:'سرنخ',qualified:'واجد شرایط',proposal:'پیشنهاد',negotiation:'مذاکره',won:'برنده',lost:'از دست رفته'},next={lead:['qualified'],qualified:['proposal'],proposal:['negotiation'],negotiation:['won']};$('bizLeadSummary').innerHTML='<div class="tx-meta">باز: '+s.openCount+' · ارزش باز '+fmt(s.openValue)+' · ارزش وزنی '+fmt(s.weightedValue)+' تومان · نرخ برد '+(s.winRate===null?'—':s.winRate+'٪')+' · پیگیری عقب‌افتاده: '+ov.overdue.length+'</div>';const rows=crmLeadsRows();box.innerHTML=rows.length?rows.map(x=>'<div class="tx"><div><b>'+esc(x.name)+' · '+esc(label[x.stage])+'</b><div class="tx-meta">'+fmt(x.value)+' تومان'+(x.phone?' · '+esc(x.phone):'')+(x.nextFollowUp?' · پیگیری '+esc(x.nextFollowUp):'')+(x.lostReason?' · دلیل: '+esc(x.lostReason):'')+'</div></div><div class="tx-right">'+(next[x.stage]?'<button class="smallbtn" data-lead="'+esc(x.id)+'" data-stage="'+next[x.stage]+'">'+esc(label[next[x.stage]])+'</button>':'')+(x.stage!=='won'&&x.stage!=='lost'?'<button class="smallbtn danger" data-lead="'+esc(x.id)+'" data-stage="lost">از دست رفت</button>':'')+'</div></div>').join(''):'<div class="empty">سرنخی ثبت نشده است.</div>';box.querySelectorAll('[data-lead]').forEach(btn=>btn.onclick=async()=>{try{const stage=btn.dataset.stage;let reason;if(stage==='lost'){reason=window.prompt('دلیل از دست رفتن؟');if(reason===null)return}moveLead(btn.dataset.lead,stage,{reason});await window.HesabyarVault?.flush?.();render()}catch(err){notify(err.message||'تغییر مرحله ناموفق بود.',true)}})}}
  {const box=$('bizHrSummary');if(box){const opts='<option value="">انتخاب کارکن</option>'+employees.filter(e=>e.active!==false).map(e=>'<option value="'+esc(e.id)+'">'+esc(e.name)+'</option>').join('');for(const id of ['bizAttEmployee','bizLeaveEmployee']){const sel=$(id),prev=sel.value;sel.innerHTML=opts;sel.value=[...sel.options].some(o=>o.value===prev)?prev:''}const now=new Date().toISOString().slice(0,10),from=now.slice(0,8)+'01',to=now.slice(0,8)+String(new Date(Date.UTC(Number(now.slice(0,4)),Number(now.slice(5,7)),0)).getUTCDate()).padStart(2,'0'),h=m=>(Math.round(m/6)/10).toLocaleString('fa-IR')+' ساعت';let rows=[];try{rows=hrOverview(from,to)}catch(err){box.innerHTML='<div class="empty">'+esc(err.message)+'</div>'}if(rows.length)box.innerHTML=rows.map(r=>'<div class="tx"><div><b>'+esc(r.name)+'</b><div class="tx-meta">'+r.days+' روز حضور · کارکرد '+h(r.workedMinutes)+' · اضافه‌کار '+h(r.overtimeMinutes)+' · مانده‌ی مرخصی '+r.leave.remainingDays+' روز</div></div></div>').join('');else if(!box.innerHTML)box.innerHTML='<div class="empty">کارکنی ثبت نشده است.</div>'}}
  {const list=$('bizEduList');if(list){const o=eduOverview(),sel=(id,rows,ph)=>{const el=$(id),prev=el.value;el.innerHTML='<option value="">'+ph+'</option>'+rows.map(r=>'<option value="'+esc(r.id)+'">'+esc(r.name)+'</option>').join('');el.value=[...el.options].some(x=>x.value===prev)?prev:''};sel('bizEnrollStudent',parties.filter(p=>['customer','both'].includes(p.type)),'انتخاب هنرجو');sel('bizEnrollCourse',o.courses.filter(c=>c.active!==false),'انتخاب دوره');$('bizEduSummary').innerHTML='<div class="tx-meta">صورت‌حساب '+fmt(o.status.billed)+' · دریافتی '+fmt(o.status.paid)+' · مانده '+fmt(o.status.outstanding)+' · معوق '+fmt(o.status.overdue)+' تومان</div>';list.innerHTML=o.enrollments.length?o.enrollments.slice().reverse().map(e=>'<div class="tx"><div><b>'+esc(e.studentName)+' · '+esc(e.courseName)+(e.status==='cancelled'?' · لغو شده':'')+'</b><div class="tx-meta">شهریه '+fmt(e.total)+' · مانده '+fmt(e.status==='cancelled'?0:e.balance)+(e.status==='cancelled'?' · قابل استرداد '+fmt(e.refundDue):' · '+e.installments.length+' قسط')+'</div></div>'+(e.status==='active'&&e.balance>0?'<div class="tx-right"><input class="biz-edu-pay" data-enr="'+esc(e.id)+'" inputmode="numeric" placeholder="مبلغ"><button class="smallbtn" data-edu-pay="'+esc(e.id)+'">دریافت</button><button class="smallbtn danger" data-edu-cancel="'+esc(e.id)+'">لغو</button></div>':e.status==='active'?'<div class="tx-right"><button class="smallbtn danger" data-edu-cancel="'+esc(e.id)+'">لغو</button></div>':'')+'</div>').join(''):'<div class="empty">ثبت‌نامی وجود ندارد.</div>';list.querySelectorAll('[data-edu-pay]').forEach(btn=>btn.onclick=async()=>{try{const id=btn.dataset.eduPay;payTuition(id,list.querySelector('.biz-edu-pay[data-enr="'+id+'"]').value);await window.HesabyarVault?.flush?.();await afterModuleChange();render()}catch(err){notify(err.message||'ثبت دریافت ناموفق بود.',true)}});list.querySelectorAll('[data-edu-cancel]').forEach(btn=>btn.onclick=async()=>{try{if(!window.confirm('ثبت‌نام لغو شود؟'))return;cancelTuition(btn.dataset.eduCancel);await window.HesabyarVault?.flush?.();await afterModuleChange();render()}catch(err){notify(err.message||'لغو ناموفق بود.',true)}})}}
  {const box=$('bizProdPlan');if(box){const sc=$('bizPoCenter'),pc=sc.value;sc.innerHTML='<option value="">انتخاب مرکز کار</option>'+workCenters.map(c=>'<option value="'+esc(c.id)+'">'+esc(c.name)+'</option>').join('');sc.value=[...sc.options].some(x=>x.value===pc)?pc:'';const sb=$('bizQcBatch'),pb=sb.value;sb.innerHTML='<option value="">انتخاب دستور تولید</option>'+productions.filter(p=>p.status==='posted'&&!inspections.some(i=>i.batchId===p.id)).map(p=>'<option value="'+esc(p.id)+'">'+esc(p.number)+' · '+esc(p.recipeName)+'</option>').join('');sb.value=[...sb.options].some(x=>x.value===pb)?pb:'';let html='';try{const sched=productionSchedule(),title=id=>prodOrders.find(o=>o.id===id)?.title||'',cname=id=>workCenters.find(c=>c.id===id)?.name||'';html+=sched.plan.length?sched.plan.map(p=>'<div class="tx"><div><b>'+esc(title(p.orderId))+' · '+esc(cname(p.centerId))+'</b><div class="tx-meta">شروع '+esc(p.start)+' · پایان '+esc(p.finish)+' · سررسید '+esc(p.dueDate)+(p.late?' · تأخیر '+p.lateDays+' روز':'')+'</div></div></div>').join(''):'<div class="empty">سفارش تولیدی زمان‌بندی نشده است.</div>';if(sched.unscheduled.length)html+='<div class="tx-meta">خارج از افق برنامه‌ریزی: '+sched.unscheduled.length+' سفارش</div>';const y=productionYield();html+=y.rows.map(r=>'<div class="tx"><div><b>'+esc(r.number)+' · '+(r.rejected?'ردشده':'پذیرفته')+'</b><div class="tx-meta">بازده '+r.yieldPct+'٪ · ضایعه '+r.scrapPct+'٪'+(r.belowTolerance?' · زیر تلورانس':'')+'</div></div></div>').join('')}catch(err){html='<div class="empty">'+esc(err.message)+'</div>'}box.innerHTML=html}}
  {const box=$('bizRouteToday');if(box){const ss=$('bizRtSales'),sp=ss.value,st=$('bizRtStops'),keep=new Set([...st.selectedOptions].map(x=>x.value));ss.innerHTML='<option value="">انتخاب ویزیتور</option>'+employees.filter(x=>x.active!==false).map(x=>'<option value="'+esc(x.id)+'">'+esc(x.name)+'</option>').join('');ss.value=[...ss.options].some(x=>x.value===sp)?sp:'';st.innerHTML=parties.filter(p=>['customer','both'].includes(p.type)).map(p=>'<option value="'+esc(p.id)+'"'+(keep.has(p.id)?' selected':'')+'>'+esc(p.name)+'</option>').join('');const day=isoToday(),plan=routeDayPlan(day),to=day,from=new Date(Date.parse(day)-29*86400000).toISOString().slice(0,10),cov=routeCoverage(from,to),outcomes={order:'سفارش',no_order:'بدون سفارش',closed:'تعطیل',absent:'غایب'};box.innerHTML='<div class="tx-meta">پوشش ۳۰ روز اخیر: '+(cov.coveragePct===null?'—':cov.coveragePct+'٪')+' · ویزیت '+cov.totalVisits+' · سفارش '+cov.orders+(cov.conversionPct===null?'':' ('+cov.conversionPct+'٪)')+'</div>'+(plan.length?plan.map(p=>{const inv=invoices.filter(x=>x.status==='posted'&&x.type==='sale'&&x.partyId===p.partyId).slice(-5).reverse();return '<div class="tx"><div><b>'+esc(p.partyName)+' · '+esc(p.routeName)+'</b><div class="tx-meta">'+esc(p.salespersonName)+(p.done?' · ویزیت‌شده':'')+'</div></div><div class="tx-right">'+(p.done?'':'<select class="biz-vs-out" data-vs="'+esc(p.partyId)+'|'+esc(p.salespersonId)+'">'+Object.keys(outcomes).map(k=>'<option value="'+k+'">'+outcomes[k]+'</option>').join('')+'</select><select class="biz-vs-inv" data-vsi="'+esc(p.partyId)+'|'+esc(p.salespersonId)+'"><option value="">فاکتور (برای سفارش)</option>'+inv.map(x=>'<option value="'+esc(x.id)+'">'+esc(x.number)+'</option>').join('')+'</select><button class="smallbtn" data-vs-log="'+esc(p.partyId)+'|'+esc(p.salespersonId)+'">ثبت ویزیت</button>')+'</div></div>'}).join(''):'<div class="empty">امروز ویزیتی برنامه‌ریزی نشده است.</div>');box.querySelectorAll('[data-vs-log]').forEach(btn=>btn.onclick=async()=>{try{const key=btn.getAttribute('data-vs-log'),[partyId,salespersonId]=key.split('|'),out=box.querySelector('.biz-vs-out[data-vs="'+key+'"]').value,invId=box.querySelector('.biz-vs-inv[data-vsi="'+key+'"]').value;logRouteVisit({partyId,salespersonId,outcome:out,invoiceId:out==='order'?invId:null});await window.HesabyarVault?.flush?.();render();notify('ویزیت ثبت شد.')}catch(err){notify(err.message||'ثبت ویزیت ناموفق بود.',true)}})}}
  {const box=$('bizClinicList');if(box){const sp=$('bizCbProvider'),pp=sp.value,sa=$('bizCbPatient'),pa=sa.value;sp.innerHTML='<option value="">انتخاب ارائه‌دهنده</option>'+clinicProviders.filter(p=>p.active).map(p=>'<option value="'+esc(p.id)+'">'+esc(p.name)+(p.specialty?' · '+esc(p.specialty):'')+'</option>').join('');sp.value=[...sp.options].some(x=>x.value===pp)?pp:'';sa.innerHTML='<option value="">انتخاب بیمار</option>'+parties.filter(p=>['customer','both'].includes(p.type)).map(p=>'<option value="'+esc(p.id)+'">'+esc(p.name)+'</option>').join('');sa.value=[...sa.options].some(x=>x.value===pa)?pa:'';const st=$('bizCbTime'),pt=st.value;let slots=[];try{if(sp.value&&/^\d{4}-\d{2}-\d{2}$/.test($('bizCbDate').value))slots=clinicFreeSlots(sp.value,$('bizCbDate').value)}catch(_){}st.innerHTML=slots.map(t=>'<option value="'+t+'">'+t+'</option>').join('');st.value=slots.includes(pt)?pt:(slots[0]||'');const label={booked:'رزروشده',completed:'انجام‌شده',no_show:'غیبت',cancelled:'لغو‌شده'},rows=clinicOverview().appointments.slice().sort((a,b)=>(b.date+b.time).localeCompare(a.date+a.time)).slice(0,40);box.innerHTML=rows.length?rows.map(a=>'<div class="tx"><div><b>'+esc(a.date)+' '+esc(a.time)+' · '+esc(a.patientName)+' · '+esc(label[a.status])+'</b><div class="tx-meta">'+esc(a.providerName)+' · '+fmt(a.fee)+' تومان'+(a.invoiceNumber?' · فاکتور '+esc(a.invoiceNumber):'')+'</div></div><div class="tx-right">'+(a.status==='booked'?'<button class="smallbtn" data-ap-done="'+esc(a.id)+'">انجام شد</button><button class="smallbtn" data-ap-noshow="'+esc(a.id)+'">غیبت</button><button class="smallbtn" data-ap-cancel="'+esc(a.id)+'">لغو</button>':'')+(a.status==='completed'&&!a.invoiced?'<button class="smallbtn" data-ap-invoice="'+esc(a.id)+'">صدور صورتحساب</button>':'')+'</div></div>').join(''):'<div class="empty">نوبتی ثبت نشده است.</div>';const act=(attr,fn)=>box.querySelectorAll('['+attr+']').forEach(btn=>btn.onclick=async()=>{try{fn(btn.getAttribute(attr));await window.HesabyarVault?.flush?.();render()}catch(err){notify(err.message||'عملیات ناموفق بود.',true)}});act('data-ap-done',id=>setClinicAppointmentStatus(id,'completed'));act('data-ap-noshow',id=>setClinicAppointmentStatus(id,'no_show'));act('data-ap-cancel',id=>setClinicAppointmentStatus(id,'cancelled'));act('data-ap-invoice',id=>{const inv=invoiceClinicAppointment(id,{});notify('صورتحساب '+inv.number+' صادر شد.')})}}
  {const box=$('bizCtrList');if(box){const sel=$('bizCtrParty'),prev=sel.value;sel.innerHTML='<option value="">انتخاب کارفرما</option>'+parties.filter(p=>['customer','both'].includes(p.type)).map(p=>'<option value="'+esc(p.id)+'">'+esc(p.name)+'</option>').join('');sel.value=[...sel.options].some(x=>x.value===prev)?prev:'';const rows=contractsOverview();box.innerHTML=rows.length?rows.slice().reverse().map(c=>{const m=c.summary,last=c.statements[c.statements.length-1],canRelease=last&&last.final&&!c.statements.some(x=>x.retentionReleased);return '<div class="tx"><div><b>'+esc(c.name)+' · '+esc(c.partyName)+'</b><div class="tx-meta">قرارداد '+fmt(c.amount)+' · پیشرفت '+m.progressPct+'٪ · کارکرد تأییدشده '+fmt(m.certifiedWork)+' · باقی‌مانده '+fmt(m.remainingWork)+' · حسن‌انجام‌کار نگه‌داشته '+fmt(m.retentionHeld)+' · '+m.statements+' صورت‌وضعیت · خالص '+fmt(m.netCertified)+'</div></div><div class="tx-right">'+(m.progressPct<100?'<input class="biz-ctr-pct" data-ctr="'+esc(c.id)+'" inputmode="numeric" placeholder="پیشرفت تجمعی ٪"><button class="smallbtn" data-ctr-stm="'+esc(c.id)+'">صدور صورت‌وضعیت</button>':'')+(canRelease?'<button class="smallbtn" data-ctr-release="'+esc(c.id)+'">آزادسازی حسن‌انجام‌کار</button>':'')+'</div></div>'}).join(''):'<div class="empty">قراردادی ثبت نشده است.</div>';const act=(attr,fn)=>box.querySelectorAll('['+attr+']').forEach(btn=>btn.onclick=async()=>{try{fn(btn.getAttribute(attr));await window.HesabyarVault?.flush?.();await afterModuleChange();render()}catch(err){notify(err.message||'عملیات ناموفق بود.',true)}});act('data-ctr-stm',id=>{const input=box.querySelector('.biz-ctr-pct[data-ctr="'+id+'"]');const st=addContractStatement(id,{cumulativeProgressPct:input.value});notify('صورت‌وضعیت '+st.number+' ثبت شد؛ خالص قابل پرداخت '+fmt(st.net)+' تومان.')});act('data-ctr-release',id=>{const amt=releaseContractRetention(id);notify('حسن‌انجام‌کار '+fmt(amt)+' تومان آزاد شد.')})}}
  {const box=$('bizWoList');if(box){const sel=$('bizWoParty'),prev=sel.value;sel.innerHTML='<option value="">انتخاب مشتری</option>'+parties.filter(p=>['customer','both'].includes(p.type)).map(p=>'<option value="'+esc(p.id)+'">'+esc(p.name)+'</option>').join('');sel.value=[...sel.options].some(x=>x.value===prev)?prev:'';const label={open:'باز',in_progress:'در حال انجام',done:'تکمیل‌شده',invoiced:'صورت‌حساب‌شده',cancelled:'لغو'},rows=workOrdersOverview();box.innerHTML=rows.length?rows.slice().reverse().map(o=>'<div class="tx"><div><b>'+esc(o.number)+' · '+esc(o.title)+' · '+esc(label[o.status])+'</b><div class="tx-meta">'+esc(o.partyName)+' · '+o.bill.minutes+' دقیقه · مواد '+fmt(o.bill.materials)+' · جمع '+fmt(o.bill.total)+' تومان'+(o.invoiceNumber?' · فاکتور '+esc(o.invoiceNumber):'')+'</div></div><div class="tx-right">'+(o.status==='open'||o.status==='in_progress'?'<input class="biz-wo-min" data-wo="'+esc(o.id)+'" inputmode="numeric" placeholder="دقیقه"><button class="smallbtn" data-wo-time="'+esc(o.id)+'">ثبت زمان</button><button class="smallbtn" data-wo-done="'+esc(o.id)+'">تکمیل</button>':o.status==='done'?'<button class="smallbtn" data-wo-invoice="'+esc(o.id)+'">صدور صورت‌حساب</button>':'')+'</div></div>').join(''):'<div class="empty">سفارش کاری ثبت نشده است.</div>';const act=(attr,fn)=>box.querySelectorAll('['+attr+']').forEach(btn=>btn.onclick=async()=>{try{fn(btn.getAttribute(attr),btn);await window.HesabyarVault?.flush?.();render()}catch(err){notify(err.message||'عملیات ناموفق بود.',true)}});act('data-wo-time',(id)=>{const input=box.querySelector('.biz-wo-min[data-wo="'+id+'"]');logWorkTime(id,{resource:'کارشناس',minutes:input.value})});act('data-wo-done',id=>setWorkOrderStatus(id,'done'));act('data-wo-invoice',id=>{const inv=invoiceWorkOrder(id,{});notify('صورت‌حساب '+inv.number+' صادر شد.')})}}
 $('bizQuickSaleParty').innerHTML='<option value="">انتخاب مشتری</option>'+parties.filter(p=>['customer','both'].includes(p.type)).map(p=>'<option value="'+esc(p.id)+'">'+esc(p.name)+'</option>').join('');
 const selectedQuickSaleWarehouse=$('bizQuickSaleWarehouse').value;$('bizQuickSaleWarehouse').innerHTML='<option value="">انتخاب انبار</option>'+warehouses.map(w=>'<option value="'+esc(w.id)+'">'+esc(w.name)+'</option>').join('');$('bizQuickSaleWarehouse').value=warehouses.some(w=>w.id===selectedQuickSaleWarehouse)?selectedQuickSaleWarehouse:'';
 $('bizQuickSaleCash').innerHTML='<option value="1001">صندوق</option><option value="1002">بانک</option>'+banks.filter(x=>x.active!==false).map(x=>'<option value="'+esc(x.accountCode)+'">'+esc(x.name)+'</option>').join('');
 const invoiceCash=$('bizInvoiceCash'),selectedInvoiceCash=invoiceCash.value;invoiceCash.innerHTML='<option value="1001">صندوق</option><option value="1002">بانک اصلی</option>'+banks.filter(x=>x.active!==false).map(x=>'<option value="'+esc(x.accountCode)+'">'+esc(x.name)+'</option>').join('');invoiceCash.value=[...invoiceCash.options].some(x=>x.value===selectedInvoiceCash)?selectedInvoiceCash:'1001';
 document.querySelectorAll('.biz-quick-good').forEach(select=>{const selected=select.value;select.innerHTML='<option value="">انتخاب کالا</option>'+goods.filter(g=>g.active!==false).map(g=>'<option value="'+esc(g.id)+'">'+esc(g.category||'سایر')+' / '+esc(g.name)+'</option>').join('');select.value=selected});
 $('bizQuickSaleList').innerHTML=invoices.filter(x=>x.type==='sale'&&x.description==='فروش سریع').slice().reverse().slice(0,5).map(x=>'<div class="tx"><div><b>'+esc(x.number)+'</b><div class="tx-meta">'+esc(x.partyName)+' · '+esc(x.date)+'</div></div><b>'+fmt(x.total)+' تومان</b></div>').join('');
 const selectedInvoiceWarehouse=$('bizInvoiceWarehouse').value;$('bizInvoiceWarehouse').innerHTML='<option value="">انتخاب انبار</option>'+warehouses.map(w=>'<option value="'+esc(w.id)+'">'+esc(w.name)+'</option>').join('');$('bizInvoiceWarehouse').value=warehouses.some(w=>w.id===selectedInvoiceWarehouse)?selectedInvoiceWarehouse:'';$('bizGoodWarehouse').innerHTML='<option value="">انبار پیش‌فرض</option>'+warehouses.map(w=>'<option value="'+esc(w.id)+'">'+esc(w.name)+'</option>').join('');document.querySelectorAll('.biz-line-good').forEach(select=>{const selected=select.value;select.innerHTML='<option value="">کالا / خدمت</option>'+goods.filter(g=>g.active!==false).map(g=>'<option value="'+esc(g.id)+'">'+esc(g.name)+'</option>').join('');select.value=selected});
 const balances=partyBalances();$('bizBalances').innerHTML=balances.length?balances.map(x=>'<div class="tx"><div class="tx-title">'+esc(x.party.name)+'</div><div class="tx-meta">دریافتنی: '+fmt(x.receivable)+' · پرداختنی: '+fmt(x.payable)+'</div></div>').join(''):'<div class="empty">مانده‌ای وجود ندارد.</div>';
 $('bizInvoiceList').innerHTML=invoices.length?invoices.slice().reverse().map(x=>'<div class="tx"><div><div class="tx-title">'+esc(x.number)+' · '+esc(TYPES[x.type])+'</div><div class="tx-meta">'+esc(x.date)+' · '+esc(x.partyName)+' · '+esc(x.warehouseName)+'</div><div class="tx-meta">جمع: '+fmt(x.total)+' · تسویه: '+fmt(x.paid)+' · مانده: '+fmt(x.due)+'</div></div><div class="tx-right">'+(x.due>0?'<button class="smallbtn" data-biz-settle="'+esc(x.id)+'">تسویه</button>':'<span class="income">تسویه کامل</span>')+'</div></div>').join(''):'<div class="empty">هنوز فاکتوری ثبت نشده است.</div>';
 document.querySelectorAll('[data-biz-settle]').forEach(b=>b.onclick=()=>settle(b.dataset.bizSettle));
 const balancesByGood=goods.filter(g=>g.kind==='goods').map(g=>({good:g,qty:stockBalance(g.id)}));
 $('bizStockList').innerHTML=balancesByGood.length?balancesByGood.map(x=>'<div class="tx"><div><div class="tx-title">'+esc(x.good.name)+'</div><div class="tx-meta">'+esc(x.good.code||'بدون کد')+' · '+esc(x.good.unit)+'</div></div><strong>'+fmt(x.qty)+'</strong></div>').join(''):'<div class="empty">برای مشاهده کاردکس، کالا و گردش موجودی ثبت کن.</div>';
 $('bizRecipeOutput').innerHTML='<option value="">انتخاب محصول نهایی</option>'+goods.filter(g=>g.kind==='goods').map(g=>'<option value="'+esc(g.id)+'">'+esc(g.name)+'</option>').join('');
 $('bizProductionRecipe').innerHTML='<option value="">انتخاب فرمول ساخت</option>'+recipes.map(r=>'<option value="'+esc(r.id)+'">'+esc(r.name)+' · '+esc(r.outputGoodName)+'</option>').join('');
 $('bizProductionWarehouse').innerHTML='<option value="">انتخاب انبار</option>'+warehouses.map(w=>'<option value="'+esc(w.id)+'">'+esc(w.name)+'</option>').join('');
 document.querySelectorAll('.biz-recipe-good').forEach(select=>{const selected=select.value;select.innerHTML='<option value="">ماده اولیه</option>'+goods.filter(g=>g.kind==='goods').map(g=>'<option value="'+esc(g.id)+'">'+esc(g.name)+'</option>').join('');select.value=selected});
 $('bizProductionList').innerHTML=productions.length?productions.slice().reverse().map(p=>'<div class="tx"><div><div class="tx-title">'+esc(p.number)+' · '+esc(p.recipeName)+'</div><div class="tx-meta">'+esc(p.date)+' · '+esc(p.warehouseName)+' · خروجی: '+fmt(p.quantity)+' · بهای تمام‌شده: '+fmt(p.totalCost)+' تومان</div></div></div>').join(''):'<div class="empty">هنوز دستور تولیدی ثبت نشده است.</div>';
 $('bizTransferGood').innerHTML='<option value="">انتخاب کالا</option>'+goods.filter(g=>g.kind==='goods').map(g=>'<option value="'+esc(g.id)+'">'+esc(g.name)+'</option>').join('');
 const warehouseOptions='<option value="">انتخاب انبار</option>'+warehouses.map(w=>'<option value="'+esc(w.id)+'">'+esc(w.name)+'</option>').join('');
 $('bizTransferFrom').innerHTML=warehouseOptions;$('bizTransferTo').innerHTML=warehouseOptions;
 $('bizTransferList').innerHTML=transfers.length?transfers.slice().reverse().map(t=>'<div class="tx"><div><div class="tx-title">'+esc(t.number)+' · '+esc(t.goodsName)+'</div><div class="tx-meta">'+esc(t.date)+' · '+esc(t.fromWarehouseName)+' ← '+esc(t.toWarehouseName)+' · '+fmt(t.quantity)+' · '+fmt(t.value)+' تومان</div>'+(t.serialNumbers?.length?'<div class="tx-meta">سریال‌ها: '+t.serialNumbers.map(esc).join('، ')+'</div>':'')+'</div></div>').join(''):'<div class="empty">هنوز انتقالی ثبت نشده است.</div>';
 $('bizAdjustmentGood').innerHTML='<option value="">انتخاب کالا</option>'+goods.filter(g=>g.kind==='goods').map(g=>'<option value="'+esc(g.id)+'">'+esc(g.name)+'</option>').join('');
 $('bizAdjustmentWarehouse').innerHTML=warehouseOptions;
 $('bizBranchList').innerHTML=branches.length?branches.map(x=>'<div class="tx"><b>'+esc(x.name)+'</b><span class="tx-meta">'+esc(x.code||'بدون کد')+' · '+esc(x.address||'بدون نشانی')+'</span></div>').join(''):'<div class="empty">شعبه‌ای ثبت نشده است.</div>';
 $('bizEmployeeBranch').innerHTML='<option value="">بدون شعبه</option>'+branches.filter(x=>x.active!==false).map(x=>'<option value="'+esc(x.id)+'">'+esc(x.name)+'</option>').join('');
 $('bizPayrollEmployee').innerHTML='<option value="">انتخاب کارکن</option>'+employees.filter(x=>x.active!==false).map(x=>'<option value="'+esc(x.id)+'">'+esc(x.name)+' · '+fmt(x.baseSalary)+'</option>').join('');
 $('bizEmployeeList').innerHTML=employees.length?employees.map(x=>'<div class="tx"><b>'+esc(x.name)+'</b><span class="tx-meta">'+esc(x.code||'بدون کد')+' · حقوق پایه '+fmt(x.baseSalary)+' تومان</span></div>').join(''):'<div class="empty">پرونده کارکن ثبت نشده است.</div>';
 $('bizPayrollList').innerHTML=payroll.slice().reverse().slice(0,20).map(x=>'<div class="tx"><div><b>'+esc(x.employeeName)+' · '+esc(x.period)+'</b><div class="tx-meta">ناخالص '+fmt(x.gross)+' · کسورات '+fmt(x.deductions)+'</div></div><b>'+fmt(x.net)+' تومان</b></div>').join('')||'<div class="empty">حقوقی ثبت نشده است.</div>';
 $('bizBankList').innerHTML=banks.length?banks.map(b=>'<div class="tx"><b>'+esc(b.name)+'</b><span class="tx-meta">'+esc(b.kind==='cash'?'صندوق':'بانک')+' · '+esc(b.bankName||'')+' · کد '+esc(b.accountCode)+'</span></div>').join(''):'<div class="empty">حساب بانکی یا صندوقی ثبت نشده است.</div>'; $('bizAuditAccount').innerHTML='<option value="">همه حساب‌ها</option>'+banks.map(b=>'<option value="'+esc(b.accountCode)+'">'+esc(b.name)+' · '+esc(b.accountCode)+'</option>').join('');
 const selectedChequeParty=$('bizChequeParty').value;$('bizChequeParty').innerHTML='<option value="">انتخاب طرف حساب</option>'+parties.map(p=>'<option value="'+esc(p.id)+'">'+esc(p.name)+'</option>').join('');$('bizChequeParty').value=parties.some(p=>p.id===selectedChequeParty)?selectedChequeParty:'';const selectedChequeInvoice=$('bizChequeInvoice').value,chequeDirection=$('bizChequeDirection').value;$('bizChequeInvoice').innerHTML='<option value="">بدون اتصال به فاکتور</option>'+invoices.filter(x=>x.status==='posted'&&x.due>0&&x.partyId===$('bizChequeParty').value&&((chequeDirection==='received'&&x.type==='sale')||(chequeDirection==='issued'&&x.type==='purchase'))).map(x=>'<option value="'+esc(x.id)+'">'+esc(x.number)+' · مانده '+fmt(x.due)+' تومان</option>').join('');$('bizChequeInvoice').value=[...$('bizChequeInvoice').options].some(x=>x.value===selectedChequeInvoice)?selectedChequeInvoice:'';
 $('bizInstallmentInvoice').innerHTML='<option value="">انتخاب فاکتور</option>'+invoices.filter(x=>x.status==='posted'&&x.due>0).map(x=>'<option value="'+esc(x.id)+'">'+esc(x.number)+' · '+esc(x.partyName)+' · مانده '+fmt(x.due)+'</option>').join('');
 $('bizReconcileBank').innerHTML='<option value="">انتخاب بانک</option>'+banks.filter(x=>x.active!==false&&x.kind!=='cash').map(x=>'<option value="'+esc(x.accountCode)+'">'+esc(x.name)+' · '+esc(x.accountCode)+'</option>').join('');
 $('bizInstallmentList').innerHTML=installments.length?installments.slice().reverse().map(x=>'<div class="tx"><div><b>'+esc(x.invoiceNumber||'قسط '+x.sequence)+' · قسط '+fmt(x.sequence)+'</b><div class="tx-meta">سررسید '+esc(x.dueDate)+' · مبلغ '+fmt(x.amount)+' · پرداخت '+fmt(x.paid)+' · '+esc(x.status)+'</div></div><div class="tx-right">'+(x.status!=='paid'&&x.status!=='cancelled'?'<button class="smallbtn" data-biz-installment="'+esc(x.id)+'">تسویه قسط</button>':'')+'</div></div>').join(''):'<div class="empty">برنامه اقساطی ثبت نشده است.</div>';
 document.querySelectorAll('[data-biz-installment]').forEach(b=>b.onclick=async()=>{const cashCode=prompt('کد صندوق یا بانک برای دریافت/پرداخت قسط را وارد کن:','1001');if(!cashCode)return;try{const dateText=dateNow(),payload={installmentId:b.dataset.bizInstallment,cashCode,dateText},requestId=pendingBusinessRequestId('settle-installment-'+b.dataset.bizInstallment,payload);await settleInstallmentDurable(b.dataset.bizInstallment,cashCode,dateText,requestId);clearPendingBusinessRequestId('settle-installment-'+b.dataset.bizInstallment);render();notify('تسویه قسط ثبت شد و سند حسابداری صادر شد.')}catch(err){notify(err.message,true)}});
 const batchGroups=new Map();for(const row of reconciliations){if(!batchGroups.has(row.batchId))batchGroups.set(row.batchId,{accountCode:row.accountCode,rows:[]});batchGroups.get(row.batchId).rows.push(row)}
 $('bizReconciliationList').innerHTML=[...batchGroups.entries()].reverse().map(([batchId,g])=>{const summary=bankReconciliationSummary(g.accountCode,batchId);return '<div class="tx"><div><b>'+esc(banks.find(x=>x.accountCode===g.accountCode)?.name||g.accountCode)+'</b><div class="tx-meta">'+summary.matched+' تطبیق‌یافته · '+summary.unmatched+' نامنطبق · جمع تطبیق '+fmt(summary.matchedAmount)+' تومان</div></div><span class="tx-meta">'+esc(batchId.slice(-8))+'</span></div>'+summary.unmatchedRows.map(x=>'<div class="tx"><div class="tx-meta">نامنطبق: '+esc(x.date)+' · '+fmt(x.amount)+' · '+esc(x.reference||x.description||'بدون شناسه')+'</div><button class="smallbtn" data-biz-reconcile-row="'+esc(x.id)+'">تطبیق دستی</button></div>').join('')}).join('')||'<div class="empty">صورت‌حساب بانکی وارد نشده است.</div>';
  const auditFilters={accountCode:$('bizAuditAccount')?.value||'',action:$('bizAuditAction')?.value||'',from:$('bizAuditFrom')?.value||'',to:$('bizAuditTo')?.value||''},auditRows=bankReconciliationAuditLog(auditFilters.accountCode||null,null,auditFilters).slice().reverse().slice(0,100),auditLabels={'bank-statement.imported':'ورود صورت‌حساب','bank-statement.auto-matched':'تطبیق خودکار','bank-statement.manually-matched':'تطبیق دستی'};$('bizReconciliationAudit').innerHTML=auditRows.length?auditRows.map(x=>'<div class="tx"><div><b>'+esc(auditLabels[x.action]||x.action)+'</b><div class="tx-meta">'+esc(x.details.accountCode||'')+' · '+esc(x.details.date||x.createdAt.slice(0,10))+' · '+fmt(x.details.amount||x.details.rowCount||0)+' · '+esc(x.details.sourceKey||x.details.batchId||'')+'</div></div><span class="tx-meta">'+esc(new Date(x.createdAt).toLocaleString('fa-IR'))+'</span></div>').join(''):'<div class="empty">رویدادی با این فیلترها پیدا نشد.</div>';
 document.querySelectorAll('[data-biz-reconcile-row]').forEach(b=>b.onclick=()=>{try{const candidates=bankReconciliationCandidates(b.dataset.bizReconcileRow);if(!candidates.length)return notify('سند سازگار دیگری برای این ردیف پیدا نشد.',true);const choice=prompt('شماره سند منطبق را انتخاب کن:\n'+candidates.map((x,i)=>(i+1)+') '+x.description+' · '+x.date+' · '+fmt(x.amount)).join('\n'));if(choice===null)return;const selected=candidates[Number(choice)-1];if(!selected)throw Error('شماره انتخاب‌شده معتبر نیست.');matchBankStatementRow(b.dataset.bizReconcileRow,selected.sourceKey);render();notify('تطبیق دستی ثبت شد.')}catch(err){notify(err.message,true)}});


 $('bizChequeList').innerHTML=cheques.length?cheques.slice().reverse().map(c=>'<div class="tx"><div><b>'+esc(c.number)+' · '+esc(c.direction==='received'?'دریافتی':'پرداختی')+'</b><div class="tx-meta">'+esc(c.partyName)+' · '+esc(c.bankName)+' · '+fmt(c.amount)+' تومان · سررسید '+esc(c.dueDate)+(c.invoiceId?' · فاکتور '+esc(invoices.find(x=>x.id===c.invoiceId)?.number||'ناموجود'):'')+' · وضعیت '+esc(({received:'دریافت‌شده',issued:'صادرشده',deposited:'واگذار به بانک',cleared:'وصول/پرداخت‌شده',bounced:'برگشتی',returned:'عودت‌شده'}[c.status]||c.status))+'</div></div><div class="tx-right">'+(c.status==='received'?'<button class="smallbtn" data-cheque="'+esc(c.id)+'" data-status="deposited">واگذاری</button><button class="smallbtn" data-cheque="'+esc(c.id)+'" data-status="cleared">وصول</button><button class="smallbtn danger" data-cheque="'+esc(c.id)+'" data-status="bounced">برگشت</button><button class="smallbtn" data-cheque="'+esc(c.id)+'" data-status="returned">عودت</button>':c.status==='deposited'?'<button class="smallbtn" data-cheque="'+esc(c.id)+'" data-status="cleared">وصول</button><button class="smallbtn danger" data-cheque="'+esc(c.id)+'" data-status="bounced">برگشت</button><button class="smallbtn" data-cheque="'+esc(c.id)+'" data-status="returned">عودت</button>':c.status==='issued'?'<button class="smallbtn" data-cheque="'+esc(c.id)+'" data-status="cleared">پرداخت</button><button class="smallbtn danger" data-cheque="'+esc(c.id)+'" data-status="bounced">برگشت</button>':c.status==='bounced'?'<button class="smallbtn" data-cheque="'+esc(c.id)+'" data-status="'+(c.direction==='received'?'received':'issued')+'">'+(c.direction==='received'?'ثبت دریافت مجدد':'ثبت صدور مجدد')+'</button>':'')+'</div></div>').join(''):'<div class="empty">چکی ثبت نشده است.</div>';
 document.querySelectorAll('[data-cheque]').forEach(b=>b.onclick=async()=>{try{const id=b.dataset.cheque,status=b.dataset.status,accountCode=status==='cleared'?prompt('کد حساب بانکی برای ثبت وصول / پرداخت را وارد کن:'):'';if(status==='cleared'&&!accountCode)return;const cheque=cheques.find(x=>x.id===id),date=dateNow(),payload={chequeId:id,status,date,accountCode:accountCode||null},formKey='cheque-'+id+'-'+status+'-'+(cheque?.history?.length||0),requestId=pendingBusinessRequestId(formKey,payload);await transitionChequeDurable(id,status,{date,accountCode,requestId});clearPendingBusinessRequestId(formKey);render();notify('وضعیت چک به‌روزرسانی شد و سند حسابداری لازم ثبت شد.')}catch(err){notify(err.message,true)}});
 $('bizAdjustmentList').innerHTML=adjustments.length?adjustments.slice().reverse().map(a=>'<div class="tx"><div><div class="tx-title">'+esc(a.number)+' · '+esc(a.goodsName)+'</div><div class="tx-meta">'+esc(a.date)+' · '+esc(a.warehouseName)+' · '+(a.delta>0?'+':'')+fmt(a.delta)+' · '+esc(a.reason)+'</div></div></div>').join(''):'<div class="empty">هنوز اصلاح موجودی ثبت نشده است.</div>';
 renderBusinessReports();
}
function cashFlowSummary(from,to){
 if(from&&to&&from>to)throw Error('بازه گزارش جریان نقد نامعتبر است.');
 const accounts=[{accountCode:'1001',name:'صندوق'},{accountCode:'1002',name:'بانک اصلی'},...banks.filter(x=>x.active!==false).map(x=>({accountCode:x.accountCode,name:x.name}))];
 const byCode=new Map(accounts.map(x=>[x.accountCode,{...x,inflow:0,outflow:0,net:0}]));
 let inflow=0,outflow=0,count=0;
 for(const voucher of journalEntries.filter(x=>x.status!=='void'&&(!from||x.date>=from)&&(!to||x.date<=to))){
  for(const line of voucher.lines||[]){
   const row=byCode.get(String(line.accountCode));if(!row)continue;
   const debit=Number(line.debit||0),credit=Number(line.credit||0);
   if(!Number.isSafeInteger(debit)||!Number.isSafeInteger(credit)||debit<0||credit<0)throw Error('گردش نقدی دارای ردیف نامعتبر است.');
   row.inflow=safeMoneySum([row.inflow,debit]);row.outflow=safeMoneySum([row.outflow,credit]);
   inflow=safeMoneySum([inflow,debit]);outflow=safeMoneySum([outflow,credit]);count++;
  }
 }
 const detail=[...byCode.values()].filter(x=>x.inflow||x.outflow).map(x=>({...x,net:x.inflow-x.outflow}));
 return{inflow,outflow,net:inflow-outflow,count,accounts:detail};
}
function dimensionSummary(from='',to=''){
 if(from&&to&&from>to)throw Error('بازه گزارش ابعاد تحلیلی نامعتبر است.');
 const inRange=x=>x&&(!from||x.date>=from)&&(!to||x.date<=to);
 const summarize=(entity,idField)=>{const id=entity.id,docs=invoices.filter(x=>x.status==='posted'&&inRange(x)&&x[idField]===id),productionRows=productions.filter(x=>x.status==='posted'&&inRange(x)&&x[idField]===id),payrollRows=payroll.filter(x=>x.status==='posted'&&inRange(x)&&x[idField]===id),byAccount=new Map();let debit=0,credit=0,revenue=0,expense=0;
  for(const voucher of journalEntries.filter(v=>inRange(v))){for(const line of voucher.lines||[]){if(line[idField]!==id)continue;const d=Number(line.debit||0),cr=Number(line.credit||0);if(!Number.isSafeInteger(d)||!Number.isSafeInteger(cr))continue;debit=safeMoneySum([debit,d]);credit=safeMoneySum([credit,cr]);if(debit===null||credit===null)throw Error('جمع دفتر کل در گزارش بُعد تحلیلی از محدوده عددی امن خارج شد.');const account=chartAccounts.find(a=>String(a.code)===String(line.accountCode)),type=account?.type;if(type==='revenue')revenue=safeSignedSum([revenue,cr-d]);if(type==='expense')expense=safeSignedSum([expense,d-cr]);if(revenue===null||expense===null)throw Error('جمع درآمد یا هزینه در گزارش بُعد تحلیلی از محدوده عددی امن خارج شد.');const key=String(line.accountCode),entry=byAccount.get(key)||{accountCode:key,name:account?.name||key,debit:0,credit:0};entry.debit=safeMoneySum([entry.debit,d]);entry.credit=safeMoneySum([entry.credit,cr]);if(entry.debit===null||entry.credit===null)throw Error('جمع حساب در گزارش بُعد تحلیلی از محدوده عددی امن خارج شد.');byAccount.set(key,entry)}}
  const sum=(rows,key)=>safeMoneySum(rows.map(x=>Number(x[key]||0)));
  const netResult=safeSignedSum([revenue,-expense]);if(netResult===null)throw Error('خالص نتیجه در گزارش بُعد تحلیلی از محدوده عددی امن خارج شد.');return {id,name:entity.name,invoiceCount:docs.length,sales:sum(docs.filter(x=>x.type==='sale'),'total'),salesReturns:sum(docs.filter(x=>x.type==='sale_return'),'total'),purchases:sum(docs.filter(x=>x.type==='purchase'),'total'),purchaseReturns:sum(docs.filter(x=>x.type==='purchase_return'),'total'),productionCost:sum(productionRows,'totalCost'),payrollGross:sum(payrollRows,'gross'),ledger:{debit,credit,revenue,expense,netResult,accounts:[...byAccount.values()]}};
 };
 return {from,to,costCenters:costCenters.filter(x=>x.active!==false).map(x=>summarize(x,'costCenterId')),projects:projects.filter(x=>x.active!==false).map(x=>summarize(x,'projectId'))};
}
function renderDimensionSummary(){
 const report=dimensionSummary($('bizReportFrom')?.value||'', $('bizReportTo')?.value||'');
 const renderRows=rows=>rows.length?rows.map(x=>'<div class="tx"><div><b>'+esc(x.name)+'</b><div class="tx-meta">فاکتور: '+fmt(x.invoiceCount)+' · فروش: '+fmt(x.sales)+' · برگشت فروش: '+fmt(x.salesReturns)+' · خرید: '+fmt(x.purchases)+' · برگشت خرید: '+fmt(x.purchaseReturns)+' · تولید: '+fmt(x.productionCost)+' · حقوق: '+fmt(x.payrollGross)+'</div></div></div>').join(''):'<div class="empty">داده‌ای برای این بُعد تحلیلی ثبت نشده است.</div>';
 const ledgerRows=rows=>rows.map(x=>'<div class="tx-meta">دفتر کل · بدهکار: '+fmt(x.ledger.debit)+' · بستانکار: '+fmt(x.ledger.credit)+' · درآمد: '+fmt(x.ledger.revenue)+' · هزینه: '+fmt(x.ledger.expense)+' · نتیجه: '+fmt(x.ledger.netResult)+'</div>'+x.ledger.accounts.map(a=>'<div class="tx-meta">'+esc(a.accountCode)+' '+esc(a.name)+' · بدهکار '+fmt(a.debit)+' · بستانکار '+fmt(a.credit)+'</div>').join('')).join('');$('bizDimensionReport').innerHTML='<div class="heading"><h3>مراکز هزینه</h3></div>'+renderRows(report.costCenters)+ledgerRows(report.costCenters)+'<div class="heading" style="margin-top:14px"><h3>پروژه‌ها</h3></div>'+renderRows(report.projects)+ledgerRows(report.projects);
 return report;
}
function renderBusinessReports(){
 const from=$('bizReportFrom')?.value||'',to=$('bizReportTo')?.value||'';
 try{
  const summary=invoiceSummary(invoices,from,to),vat=vatSummary(invoices,from,to),valuation=inventoryValuation(goods,warehouses,stock),aging=receivableAging(invoices,to||todayIsoSafe()),cashFlow=cashFlowSummary(from,to);
  const metric=(label,value)=>'<div class="metric"><small>'+label+'</small><strong>'+fmt(value)+'</strong><small>تومان</small></div>';
  $('bizInvoiceSummary').innerHTML=metric('فروش خالص',summary.netSales)+metric('خرید خالص',summary.netPurchases)+metric('تسویه‌شده',summary.paid)+metric('مانده فاکتورها',summary.due)+'<div class="metric"><small>تعداد فاکتور</small><strong>'+fmt(summary.count)+'</strong></div>';
  $('bizVatSummary').innerHTML=metric('مالیات فروش خالص',vat.outputVat)+metric('مالیات خرید خالص',vat.inputVat)+metric('خالص مالیات',vat.netVat);
  $('bizInventoryValuation').innerHTML=valuation.length?valuation.map(x=>'<div class="tx"><div><b>'+esc(x.goodsName)+'</b><div class="tx-meta">'+esc(x.warehouseName)+' · مقدار '+fmt(x.quantity)+' · میانگین بها '+fmt(x.unitCost)+'</div></div><b>'+fmt(x.value)+' تومان</b></div>').join(''):'<div class="empty">موجودی قابل ارزش‌گذاری وجود ندارد.</div>';
  $('bizCashFlowSummary').innerHTML=metric('ورودی نقد',cashFlow.inflow)+metric('خروجی نقد',cashFlow.outflow)+metric('خالص جریان نقد',cashFlow.net)+cashFlow.accounts.map(x=>'<div class="tx"><span>'+esc(x.name)+'</span><b>'+fmt(x.net)+' تومان</b></div>').join('');
  $('bizReceivableAging').innerHTML=Object.entries(aging.groups).map(([key,value])=>'<div class="tx"><span>'+({'current':'جاری','1-30':'۱ تا ۳۰ روز','31-60':'۳۱ تا ۶۰ روز','61-90':'۶۱ تا ۹۰ روز','90+':'بیش از ۹۰ روز'}[key])+'</span><b>'+fmt(value)+' تومان</b></div>').join('')+'<div class="tx"><b>جمع مطالبات</b><b>'+fmt(aging.total)+' تومان</b></div>';
 }catch(error){['bizInvoiceSummary','bizVatSummary','bizInventoryValuation','bizReceivableAging','bizCashFlowSummary'].forEach(id=>{const el=$(id);if(el)el.innerHTML='<div class="empty">'+esc(error.message||'محاسبه گزارش انجام نشد.')+'</div>'})}
}
function addLine(goodId=''){
 const host=$('bizInvoiceLines'),row=document.createElement('div');row.className='biz-invoice-line';row.style.cssText='display:grid;grid-template-columns:minmax(120px,2fr) minmax(85px,.8fr) minmax(65px,.7fr) minmax(90px,1fr) minmax(75px,.8fr) minmax(120px,1.3fr) 32px;gap:6px;margin:8px 0';
 row.innerHTML='<select class="biz-line-good" aria-label="کالا"><option value="">کالا / خدمت</option>'+goods.filter(g=>g.active!==false).map(g=>'<option value="'+esc(g.id)+'">'+esc(g.name)+(g.code?' · '+esc(g.code):'')+'</option>').join('')+'</select><select class="biz-line-unit" aria-label="واحد"><option value="">واحد</option></select><input class="biz-line-qty" inputmode="decimal" value="1" aria-label="تعداد"><input class="biz-line-price" inputmode="numeric" placeholder="قیمت" aria-label="قیمت واحد"><input class="biz-line-discount" inputmode="numeric" placeholder="تخفیف" value="0" aria-label="تخفیف"><input class="biz-line-serials" placeholder="سریال‌ها با ویرگول" aria-label="شماره سریال" style="display:none"><button class="smallbtn danger" type="button" aria-label="حذف">×</button>';
 host.appendChild(row);const good=row.querySelector('.biz-line-good'),unit=row.querySelector('.biz-line-unit'),price=row.querySelector('.biz-line-price');const serialInput=row.querySelector('.biz-line-serials'),fillUnits=item=>{unit.innerHTML=item?goodUnits(item).map(u=>'<option value="'+esc(u.name)+'">'+esc(u.name)+'</option>').join(''):'<option value="">واحد</option>';serialInput.style.display=item?.trackSerials?'block':'none'};const qty=row.querySelector('.biz-line-qty'),setPrice=()=>{const item=goods.find(g=>g.id===good.value),party=parties.find(p=>p.id===$('bizInvoiceParty').value),unitDef=item&&goodUnits(item).find(u=>u.name===unit.value),q=Number(digits(qty.value));price.value=item?String(unitPriceFor(item,party,unit.value,Number.isFinite(q)&&q>0?q*(unitDef?.factor||1):1)):'';updateTotal()};good.onchange=()=>{fillUnits(goods.find(g=>g.id===good.value));setPrice()};unit.onchange=setPrice;qty.addEventListener('input',setPrice);good.value=goodId;if(goodId){fillUnits(goods.find(g=>g.id===goodId));setPrice()}row.querySelector('.biz-line-price').addEventListener('input',updateTotal);row.querySelector('.biz-line-discount').addEventListener('input',updateTotal);row.querySelector('button').onclick=()=>{if(host.children.length>1)row.remove();updateTotal()};
}
function updateLinePrices(){const party=parties.find(p=>p.id===$('bizInvoiceParty').value);document.querySelectorAll('.biz-invoice-line').forEach(row=>{const item=goods.find(g=>g.id===row.querySelector('.biz-line-good').value);if(item){const unitName=row.querySelector('.biz-line-unit').value,unitDef=goodUnits(item).find(u=>u.name===unitName),q=Number(digits(row.querySelector('.biz-line-qty').value));row.querySelector('.biz-line-price').value=String(unitPriceFor(item,party,unitName,Number.isFinite(q)&&q>0?q*(unitDef?.factor||1):1))}});updateTotal()}
function collectLines(){return [...document.querySelectorAll('.biz-invoice-line')].map(r=>{const goodsId=r.querySelector('.biz-line-good').value;if(!goodsId)throw Error('برای همه ردیف‌ها کالا یا خدمت انتخاب کن.');return {goodsId,unit:r.querySelector('.biz-line-unit').value,quantity:r.querySelector('.biz-line-qty').value,unitPrice:r.querySelector('.biz-line-price').value,discount:r.querySelector('.biz-line-discount').value||0,serialNumbers:r.querySelector('.biz-line-serials').value.split(/[،,;\n]/).map(x=>x.trim()).filter(Boolean)}})}
function updateTotal(){try{$('bizInvoiceTotal').textContent='جمع فاکتور: '+fmt(calculateInvoice(collectLines()).total)+' تومان'}catch(e){$('bizInvoiceTotal').textContent='جمع فاکتور: ورودی ناقص یا نامعتبر'}}
async function settle(idValue){const inv=invoices.find(x=>x.id===idValue);if(!inv||!inv.due)return;const amount=prompt('مبلغ تسویه به تومان · مانده: '+fmt(inv.due));if(amount===null)return;const cash=prompt('کد حساب صندوق یا بانک فعال را وارد کن:','1001');if(cash===null)return;try{const payload={invoiceId:idValue,amount,cashCode:cash,dateText:dateNow()},requestId=pendingBusinessRequestId('settle-invoice-'+idValue,payload);const p=await settleInvoiceDurable(idValue,amount,cash,payload.dateText,requestId);clearPendingBusinessRequestId('settle-invoice-'+idValue);render();notify('تسویه ثبت شد: '+fmt(p.amount)+' تومان')}catch(e){notify(e.message,true)}}
function addQuickSaleLine(){
 const host=$('bizQuickSaleLines'),row=document.createElement('div');row.className='biz-quick-line';row.style.cssText='display:grid;grid-template-columns:minmax(120px,2fr) minmax(85px,.8fr) minmax(65px,.7fr) minmax(90px,1fr) 32px;gap:6px;margin:8px 0';
 row.innerHTML='<select class="biz-quick-good" aria-label="کالای فروش سریع"><option value="">انتخاب کالا</option>'+goods.filter(g=>g.active!==false).map(g=>'<option value="'+esc(g.id)+'">'+esc(g.name)+'</option>').join('')+'</select><select class="biz-quick-unit" aria-label="واحد"><option value="">واحد</option></select><input class="biz-quick-qty" value="1" inputmode="decimal" aria-label="تعداد"><input class="biz-quick-price" value="0" inputmode="numeric" aria-label="قیمت واحد"><button class="smallbtn danger" type="button" aria-label="حذف">×</button>';
 host.appendChild(row);const good=row.querySelector('.biz-quick-good'),unit=row.querySelector('.biz-quick-unit'),price=row.querySelector('.biz-quick-price'),qty=row.querySelector('.biz-quick-qty');const fillUnits=item=>{unit.innerHTML=item?goodUnits(item).map(u=>'<option value="'+esc(u.name)+'">'+esc(u.name)+'</option>').join(''):'<option value="">واحد</option>'};const update=()=>{const item=goods.find(g=>g.id===good.value),party=parties.find(p=>p.id===$('bizQuickSaleParty').value),unitDef=item&&goodUnits(item).find(u=>u.name===unit.value),q=Number(digits(qty.value));if(item)price.value=String(unitPriceFor(item,party,unit.value,Number.isFinite(q)&&q>0?q*(unitDef?.factor||1):1));updateQuickSaleTotal()};good.onchange=()=>{fillUnits(goods.find(g=>g.id===good.value));update()};unit.onchange=update;qty.oninput=update;price.oninput=updateQuickSaleTotal;row.querySelector('button').onclick=()=>{if(host.children.length>1)row.remove();updateQuickSaleTotal()};
}
function collectQuickSaleLines(){return [...document.querySelectorAll('.biz-quick-line')].map(row=>({goodsId:row.querySelector('.biz-quick-good').value,unit:row.querySelector('.biz-quick-unit').value,quantity:row.querySelector('.biz-quick-qty').value,unitPrice:row.querySelector('.biz-quick-price').value}))}
function updateQuickSaleTotal(){let total=0;for(const row of document.querySelectorAll('.biz-quick-line')){const good=goods.find(g=>g.id===row.querySelector('.biz-quick-good').value);if(!good)continue;const q=Number(digits(row.querySelector('.biz-quick-qty').value))||0,p=money(row.querySelector('.biz-quick-price').value);total+=Math.round(q*p*(1+Number(good.taxRate||0)/100))} $('bizQuickSaleTotal').textContent='جمع فروش: '+fmt(total)+' تومان'}
function addRecipeLine(){
 const host=$('bizRecipeLines'),row=document.createElement('div');row.className='biz-recipe-line';row.style.cssText='display:grid;grid-template-columns:minmax(130px,2fr) minmax(85px,1fr) 32px;gap:6px;margin:8px 0';
 row.innerHTML='<select class="biz-recipe-good" aria-label="ماده اولیه"><option value="">ماده اولیه</option>'+goods.filter(g=>g.kind==='goods').map(g=>'<option value="'+esc(g.id)+'">'+esc(g.name)+'</option>').join('')+'</select><input class="biz-recipe-qty" value="1" inputmode="decimal" aria-label="مقدار مصرف"><button class="smallbtn danger" type="button" aria-label="حذف">×</button>';
 host.appendChild(row);row.querySelector('button').onclick=()=>{if(host.children.length>1)row.remove()};
}
function collectRecipeInputs(){return [...document.querySelectorAll('.biz-recipe-line')].map(row=>({goodsId:row.querySelector('.biz-recipe-good').value,quantity:row.querySelector('.biz-recipe-qty').value}))}
function ensureUI(){
 if($('businessSection'))return;
 const nav=document.querySelector('.nav-link[data-target="accountingSection"]');if(nav){const b=document.createElement('button');b.type='button';b.className='nav-link';b.dataset.target='businessSection';b.innerHTML='<span class="nav-icon"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 7.5 12 3l9 4.5-9 4.5zM3 7.5V17l9 4 9-4V7.5M12 12v9"/><path d="M7 5.5 16 10"/></svg></span>فروش، خرید و انبار';b.onclick=()=>showPage('businessSection');nav.insertAdjacentElement('afterend',b)}
 const accounting=$('accountingSection');if(!accounting)return;
 const section=document.createElement('section');section.className='section menu-page';section.id='businessSection';
 section.innerHTML=[
 '<div class="heading"><h2>عملیات بازرگانی و انبارداری</h2><span class="hint">الگوی عملیاتی DB11405 · تومان</span></div><div class="metric-grid" id="bizKpis"></div>',
 '<div class="panel" style="margin-top:12px"><div class="heading"><h2>تعریف طرف حساب</h2><span class="hint">مشتری / تأمین‌کننده</span></div><form id="bizPartyForm"><div class="field"><label>نام شخص یا شرکت</label><input id="bizPartyName" required maxlength="120"></div><div class="field"><label>نقش</label><select id="bizPartyType"><option value="customer">مشتری</option><option value="supplier">تأمین‌کننده</option><option value="both">هر دو</option></select></div><div class="field"><label>گروه قیمت</label><select id="bizPartyPriceGroup"><option value="consumer">مصرف‌کننده</option><option value="retail">خرده‌فروش</option><option value="wholesale">عمده‌فروش</option><option value="agent">نماینده</option></select></div><div class="field"><label>تلفن</label><input id="bizPartyPhone" maxlength="30" inputmode="tel"></div><div class="field"><label>شناسه ملی / اقتصادی</label><input id="bizPartyNational" maxlength="20"></div><div class="field full"><label>نشانی</label><input id="bizPartyAddress" maxlength="300"></div><div class="field full"><button class="primary" type="submit">ثبت طرف حساب</button></div></form><div id="bizPartyList"></div></div>',
 '<div class="panel" style="margin-top:12px"><div class="heading"><h2>تعریف کالا و خدمات</h2><span class="hint">کد، واحد، قیمت، بهای تمام‌شده و مالیات</span></div><form id="bizGoodForm"><div class="field"><label>نام کالا / خدمت</label><input id="bizGoodName" required maxlength="120"></div><div class="field"><label>نوع</label><select id="bizGoodKind"><option value="goods">کالا (دارای موجودی)</option><option value="service">خدمت</option></select></div><div class="field"><label>نقش کالا</label><select id="bizGoodRole"><option value="raw">ماده اولیه</option><option value="finished">محصول نهایی / منو</option></select></div><div class="field"><label><input id="bizGoodTrackSerials" type="checkbox"> ردیابی سریال / شماره دستگاه</label></div><div class="field"><label>گروه کالا</label><input id="bizGoodCategory" list="bizGoodCategories" maxlength="80" placeholder="مثلاً اسپرسو بار، صبحانه، سوشی"><datalist id="bizGoodCategories"><option value="ESPRESSO BAR"></option><option value="POUR OVER"></option><option value="HOT BAR"></option><option value="LATTE BAR"></option><option value="MATCHA BAR"></option><option value="SHAKES"></option><option value="TEA BAR"></option><option value="BREW BAR"></option><option value="BREAKFAST"></option><option value="BRUNCH"></option><option value="ICETEA BAR"></option><option value="MOCKTAILS"></option><option value="SUSHI BAR"></option><option value="مواد اولیه"></option><option value="قهوه"></option><option value="میوه"></option><option value="لبنیات"></option><option value="سیروپ"></option><option value="آبمیوه"></option><option value="بستنی"></option><option value="خشکبار"></option></datalist></div><div class="field"><label>کد / بارکد</label><input id="bizGoodCode" maxlength="40"></div><div class="field"><label>واحد پایه</label><input id="bizGoodUnit" value="عدد" maxlength="20"></div><div class="field"><label>واحدهای جایگزین (نام=ضریب؛ جداشده با ویرگول)</label><input id="bizGoodAltUnits" maxlength="300" placeholder="بسته=6,کارتن=24"></div><div class="field full"><label>قیمت پلکانی (گروه:حداقل‌تعداد=قیمت؛ با ; جدا کنید)</label><input id="bizGoodPriceTiers" maxlength="3000" placeholder="wholesale:10=8500;wholesale:20=8000;consumer:5=9500"></div><div class="field"><label>قیمت مصرف‌کننده (تومان)</label><input id="bizGoodPrice" required inputmode="numeric"></div><div class="field"><label>قیمت خرده‌فروشی</label><input id="bizGoodPriceRetail" value="0" inputmode="numeric"></div><div class="field"><label>قیمت عمده‌فروشی</label><input id="bizGoodPriceWholesale" value="0" inputmode="numeric"></div><div class="field"><label>قیمت نماینده</label><input id="bizGoodPriceAgent" value="0" inputmode="numeric"></div><div class="field"><label>بهای تمام‌شده (تومان)</label><input id="bizGoodCost" value="0" inputmode="numeric"></div><div class="field"><label>مالیات (%)</label><input id="bizGoodTax" value="0" inputmode="decimal"></div><div class="field"><label>موجودی اول دوره</label><input id="bizGoodOpening" value="0" inputmode="decimal"></div><div class="field"><label>انبار موجودی اول دوره</label><select id="bizGoodWarehouse"></select></div><div class="field full"><button class="primary" type="submit">ثبت کالا / خدمت</button></div></form><div id="bizGoodList"></div></div>',
 '<div class="panel" style="margin-top:12px"><div class="heading"><h2>انبارها</h2></div><form id="bizWarehouseForm"><div class="field"><label>نام انبار</label><input id="bizWarehouseName" required maxlength="100"></div><div class="field"><label>کد انبار</label><input id="bizWarehouseCode" maxlength="30"></div><div class="field"><label>شعبه</label><select id="bizWarehouseBranch"><option value="">بدون تخصیص شعبه</option></select></div><div class="field full"><label>نشانی</label><input id="bizWarehouseAddress" maxlength="200"></div><div class="field full"><button class="primary" type="submit">ثبت انبار</button></div></form><div id="bizWarehouseList"></div></div>',
 '<div class="panel" style="margin-top:12px"><div class="heading"><h2>ثبت فاکتور و سند خودکار</h2><span class="hint">فروش، خرید و برگشت</span></div><form id="bizInvoiceForm"><div class="field"><label>نوع عملیات</label><select id="bizInvoiceType"><option value="sale">فروش</option><option value="purchase">خرید</option><option value="sale_return">برگشت از فروش</option><option value="purchase_return">برگشت از خرید</option></select></div><div class="field"><label>شماره فاکتور</label><input id="bizInvoiceNumber" maxlength="40" placeholder="خودکار"></div><div class="field" id="bizInvoiceOriginalField" hidden><label>فاکتور اصلی برگشت</label><select id="bizInvoiceOriginal"></select></div><div class="field"><label>تاریخ شمسی</label><input id="bizInvoiceDate" maxlength="10" required></div><div class="field"><label>طرف حساب</label><select id="bizInvoiceParty" required></select></div><div class="field"><label>انبار</label><select id="bizInvoiceWarehouse" required></select></div><div class="field"><label>تسویه همزمان (تومان)</label><input id="bizInvoicePaid" value="0" inputmode="numeric"></div><div class="field"><label>حساب دریافت / پرداخت</label><select id="bizInvoiceCash"><option value="1001">صندوق</option><option value="1002">بانک</option></select></div><div class="field full"><label>شرح</label><input id="bizInvoiceDescription" maxlength="240"></div><div class="field full"><label>اسکن بارکد کالا در فاکتور</label><input id="bizInvoiceBarcode" maxlength="40" autocomplete="off" placeholder="بارکد را اسکن کنید و Enter بزنید"></div><div class="field full"><div id="bizInvoiceLines"></div><div class="actions"><button class="secondary" type="button" id="bizAddLine">＋ افزودن ردیف کالا</button><strong id="bizInvoiceTotal">جمع فاکتور: ۰ تومان</strong></div></div><div class="field full"><button class="primary" type="submit">ثبت قطعی فاکتور + گردش انبار + سند حسابداری</button></div></form><div class="hint">ثبت قطعی، گردش موجودی و سند دوبل را در یک عملیات ذخیره می‌کند. فاکتور ثبت‌شده حذف فیزیکی نمی‌شود؛ برای اصلاح، سند برگشت ثبت کن.</div></div>',
 '<div class="panel" style="margin-top:12px"><div class="heading"><h2>مانده اشخاص و فاکتورها</h2><button class="secondary" type="button" id="bizExport">خروجی CSV</button></div><div id="bizBalances"></div><div id="bizInvoiceList"></div></div><div class="panel" style="margin-top:12px"><div class="heading"><h2>کاردکس و موجودی انبار</h2><span class="hint">گردش تعدادی بر اساس اسناد</span></div><div id="bizStockList"></div></div>',
 `<div class="panel" style="margin-top:12px"><div class="heading"><h2>خزانه، بانک و چک</h2><span class="hint">حساب بانکی، صندوق و چرخه چک</span></div>
 <form id="bizBankForm"><div class="field"><label>نام حساب</label><input id="bizBankName" required maxlength="100"></div><div class="field"><label>نوع</label><select id="bizBankKind"><option value="bank">بانک</option><option value="cash">صندوق</option></select></div><div class="field"><label>کد حساب دفتر کل</label><input id="bizBankCode" required inputmode="numeric" placeholder="مثلاً 1003"></div><div class="field"><label>نام بانک</label><input id="bizBankInstitution" maxlength="80"></div><div class="field"><label>شماره حساب</label><input id="bizBankNumber" maxlength="30" inputmode="numeric"></div><div class="field full"><button class="primary" type="submit">ثبت حساب خزانه</button></div></form><div id="bizBankList"></div>
 <hr style="border-color:var(--line);margin:18px 0"><form id="bizChequeForm"><div class="field"><label>نوع چک</label><select id="bizChequeDirection"><option value="received">دریافتی</option><option value="issued">پرداختی</option></select></div><div class="field"><label>شماره چک</label><input id="bizChequeNumber" required maxlength="40"></div><div class="field"><label>بانک صادرکننده</label><input id="bizChequeBank" required maxlength="80"></div><div class="field"><label>طرف حساب</label><select id="bizChequeParty" required></select></div><div class="field"><label>فاکتور مرتبط (اختیاری)</label><select id="bizChequeInvoice"><option value="">بدون اتصال به فاکتور</option></select></div><div class="field"><label>مبلغ (تومان)</label><input id="bizChequeAmount" required inputmode="numeric"></div><div class="field"><label>تاریخ صدور</label><input id="bizChequeIssueDate" required maxlength="10"></div><div class="field"><label>تاریخ سررسید</label><input id="bizChequeDueDate" required maxlength="10"></div><div class="field full"><button class="primary" type="submit">ثبت چک</button></div></form><div id="bizChequeList"></div></div>`,
 '<div class="panel" style="margin-top:12px"><div class="heading"><h2>فرمول ساخت و تولید</h2><span class="hint">مصرف مواد اولیه و محاسبه بهای تمام‌شده</span></div><form id="bizRecipeForm"><div class="field"><label>نام فرمول</label><input id="bizRecipeName" required maxlength="120"></div><div class="field"><label>محصول نهایی</label><select id="bizRecipeOutput" required></select></div><div class="field"><label>مقدار خروجی هر بچ</label><input id="bizRecipeOutputQty" value="1" inputmode="decimal"></div><div class="field full"><div id="bizRecipeLines"></div><div class="actions"><button class="secondary" id="bizAddRecipeLine" type="button">＋ افزودن ماده اولیه</button></div></div><div class="field full"><button class="primary" type="submit">ذخیره فرمول ساخت</button></div></form><hr style="border-color:var(--line);margin:18px 0"><div class="heading"><h3>ثبت دستور تولید</h3></div><form id="bizProductionForm"><div class="field"><label>فرمول ساخت</label><select id="bizProductionRecipe" required></select></div><div class="field"><label>تعداد بچ</label><input id="bizProductionBatches" value="1" inputmode="numeric" required></div><div class="field"><label>انبار</label><select id="bizProductionWarehouse" required></select></div><div class="field"><label>تاریخ شمسی</label><input id="bizProductionDate" maxlength="10" required></div><div class="field"><label>هزینه سربار (تومان)</label><input id="bizProductionOverhead" value="0" inputmode="numeric"></div><div class="field"><label>ثبت سربار از</label><select id="bizProductionOverheadAccount"><option value="1001">صندوق</option><option value="2002">پرداختنی</option></select></div><div class="field full"><button class="primary" type="submit">ثبت تولید + مصرف مواد + افزایش محصول</button></div></form><div id="bizProductionList"></div></div>',
 '<div class="panel" style="margin-top:12px"><div class="heading"><h2>انتقال بین انبارها</h2><span class="hint">کاردکس مبدأ و مقصد به‌صورت هم‌زمان به‌روزرسانی می‌شود</span></div><form id="bizTransferForm"><div class="field"><label>کالا</label><select id="bizTransferGood" required></select></div><div class="field"><label>مقدار</label><input id="bizTransferQty" value="1" inputmode="decimal" required></div><div class="field"><label>انبار مبدأ</label><select id="bizTransferFrom" required></select></div><div class="field"><label>انبار مقصد</label><select id="bizTransferTo" required></select></div><div class="field"><label>تاریخ شمسی</label><input id="bizTransferDate" required maxlength="10"></div><div class="field full"><label for="bizTransferSerials">شماره سریال‌ها (برای کالای سریالی؛ هر سریال در یک خط یا جداشده با کاما)</label><textarea id="bizTransferSerials" rows="3" maxlength="12000" placeholder="SN-001&#10;SN-002"></textarea></div><div class="field full"><button class="primary" type="submit">ثبت انتقال موجودی</button></div></form><div id="bizTransferList"></div></div>',
 '<div class="panel" style="margin-top:12px"><div class="heading"><h2>شمارش و اصلاح موجودی</h2><span class="hint">ثبت کسری و اضافی با سند حسابداری خودکار</span></div><form id="bizAdjustmentForm"><div class="field"><label>کالا</label><select id="bizAdjustmentGood" required></select></div><div class="field"><label>انبار</label><select id="bizAdjustmentWarehouse" required></select></div><div class="field"><label>تغییر مقدار</label><input id="bizAdjustmentDelta" placeholder="مثبت: اضافه / منفی: کسری" inputmode="decimal" required></div><div class="field"><label>تاریخ شمسی</label><input id="bizAdjustmentDate" maxlength="10" required></div><div class="field full"><label>علت اصلاح</label><input id="bizAdjustmentReason" maxlength="200"></div><div class="field full"><button class="primary" type="submit">ثبت اصلاح موجودی</button></div></form><div id="bizAdjustmentList"></div></div>',
 '<div class="panel" style="margin-top:12px"><div class="heading"><h2>فروش سریع / صندوق فروش</h2><span class="hint">قیمت گروهی مشتری، کنترل موجودی و تسویه فوری</span></div><form id="bizQuickSaleForm"><div class="field"><label>مشتری</label><select id="bizQuickSaleParty" required></select></div><div class="field"><label>انبار</label><select id="bizQuickSaleWarehouse" required></select></div><div class="field"><label>حساب دریافت</label><select id="bizQuickSaleCash"><option value="1001">صندوق</option><option value="1002">بانک</option></select></div><div class="field full"><label for="bizQuickScan">اسکن یا ورود بارکد کالا</label><div class="actions"><input id="bizQuickScan" maxlength="40" autocomplete="off" placeholder="بارکد را اسکن کنید"><button class="secondary" id="bizQuickScanAdd" type="button">افزودن با بارکد</button></div><div id="bizQuickSaleLines"></div><div class="actions"><button class="secondary" id="bizQuickSaleAddLine" type="button">＋ افزودن قلم فروش</button><strong id="bizQuickSaleTotal">جمع فروش: ۰ تومان</strong></div></div><div class="field full"><button class="primary" type="submit">ثبت فروش سریع و تسویه کامل</button></div></form><div id="bizQuickSaleList"></div></div>'
 ].join('');
 section.insertAdjacentHTML('beforeend',`<div class="panel" style="margin-top:12px"><div class="heading"><h2>اقساط فاکتورها و مغایرت‌گیری بانکی</h2><span class="hint">ثبت و تسویه قسط · ورود صورت‌حساب CSV</span></div>
<div class="heading"><h3>برنامه اقساط</h3></div><form id="bizInstallmentForm"><div class="field"><label>فاکتور دارای مانده</label><select id="bizInstallmentInvoice" required></select></div><div class="field"><label>تعداد اقساط</label><input id="bizInstallmentCount" type="number" min="2" max="60" value="3" required></div><div class="field"><label>اولین سررسید شمسی</label><input id="bizInstallmentDate" maxlength="10" required></div><div class="field"><label>فاصله اقساط (روز)</label><input id="bizInstallmentInterval" type="number" min="1" max="365" value="30" required></div><div class="field full"><button class="primary" type="submit">ساخت برنامه اقساط</button></div></form><div id="bizInstallmentList"></div>
<hr style="border-color:var(--line);margin:18px 0"><div class="heading"><h3>ورود صورت‌حساب و تطبیق بانکی</h3></div><form id="bizReconcileForm"><div class="field"><label>حساب بانکی</label><select id="bizReconcileBank" required></select></div><div class="field full"><label>ردیف‌های CSV (تاریخ،مبلغ،شناسه،شرح)؛ هر ردیف در یک خط</label><textarea id="bizStatementRows" rows="5" required placeholder="1405/09/24,50000,TRX-001,واریز مشتری"></textarea></div><div class="field full"><button class="primary" type="submit">ورود صورت‌حساب و تطبیق خودکار</button></div></form><div id="bizReconciliationList"></div><div class="heading"><h4>سوابق ممیزی مغایرت‌گیری</h4></div><div class="report-filter-grid"><div class="field"><label>حساب</label><select id="bizAuditAccount"><option value="">همه حساب‌ها</option></select></div><div class="field"><label>نوع رویداد</label><select id="bizAuditAction"><option value="">همه رویدادها</option><option value="bank-statement.imported">ورود صورت‌حساب</option><option value="bank-statement.auto-matched">تطبیق خودکار</option><option value="bank-statement.manually-matched">تطبیق دستی</option></select></div><div class="field"><label>از تاریخ ثبت</label><input id="bizAuditFrom" type="date"></div><div class="field"><label>تا تاریخ ثبت</label><input id="bizAuditTo" type="date"></div></div><div class="actions"><button class="secondary" id="bizAuditExport" type="button">خروجی CSV سوابق</button></div><div id="bizReconciliationAudit"></div><div class="hint">تطبیق فقط بر اساس مبلغ و تاریخ دقیق انجام می‌شود؛ ردیف‌های نامنطبق برای بررسی دستی باقی می‌مانند. سابقهٔ ورود و تطبیق‌ها در این بخش ثبت می‌شود.</div></div>`);
section.insertAdjacentHTML('beforeend','<div class="panel" style="margin-top:12px"><div class="heading"><h2>گزارش‌های مالی بازرگانی</h2><span class="hint">مالیات، گردش فاکتورها و موجودی</span></div><div class="report-filter-grid"><div class="field"><label>از تاریخ</label><input id="bizReportFrom" type="date"></div><div class="field"><label>تا تاریخ</label><input id="bizReportTo" type="date"></div></div><div class="actions"><button class="secondary" id="bizReportRefresh" type="button">به‌روزرسانی گزارش</button></div><div class="heading" style="margin-top:16px"><h3>خلاصه خرید و فروش</h3></div><div id="bizInvoiceSummary" class="metric-grid"></div><div class="heading" style="margin-top:16px"><h3>مالیات بر ارزش افزوده</h3></div><div id="bizVatSummary" class="metric-grid"></div><div class="heading" style="margin-top:16px"><h3>ارزش موجودی به تفکیک انبار</h3></div><div id="bizInventoryValuation"></div><div class="heading" style="margin-top:16px"><h3>سن مطالبات</h3></div><div id="bizReceivableAging"></div><div class="heading" style="margin-top:16px"><h3>جریان نقدی صندوق و بانک</h3></div><div id="bizCashFlowSummary" class="metric-grid"></div></div>');
section.insertAdjacentHTML('beforeend','<div class="panel" style="margin-top:12px"><div class="heading"><h2>مدیریت شعب</h2><span class="hint">مراکز عملیاتی و انبارهای وابسته</span></div><form id="bizBranchForm"><div class="field"><label>نام شعبه</label><input id="bizBranchName" required maxlength="120"></div><div class="field"><label>کد شعبه</label><input id="bizBranchCode" maxlength="40"></div><div class="field"><label>تلفن</label><input id="bizBranchPhone" maxlength="30"></div><div class="field full"><label>نشانی</label><input id="bizBranchAddress" maxlength="400"></div><div class="field full"><button class="primary" type="submit">ثبت شعبه</button></div></form><div id="bizBranchList"></div></div><div class="panel" style="margin-top:12px"><div class="heading"><h2>کارکنان و حقوق و دستمزد</h2><span class="hint">مقادیر حقوق و کسورات به‌صورت قابل تنظیم</span></div><form id="bizEmployeeForm"><div class="field"><label>نام کارکن</label><input id="bizEmployeeName" required maxlength="120"></div><div class="field"><label>کد پرسنلی</label><input id="bizEmployeeCode" maxlength="40"></div><div class="field"><label>حقوق پایه ماهانه</label><input id="bizEmployeeBase" value="0" inputmode="numeric"></div><div class="field"><label>شعبه</label><select id="bizEmployeeBranch"></select></div><div class="field"><label>تلفن</label><input id="bizEmployeePhone" maxlength="30"></div><div class="field full"><button class="primary" type="submit">ثبت پرونده کارکن</button></div></form><div id="bizEmployeeList"></div><hr style="border-color:var(--line);margin:18px 0"><form id="bizPayrollForm"><div class="field"><label>کارکن</label><select id="bizPayrollEmployee" required></select></div><div class="field"><label>دوره حقوق (YYYY-MM)</label><input id="bizPayrollPeriod" required maxlength="7" placeholder="2026-12"></div><div class="field"><label>تاریخ ثبت</label><input id="bizPayrollDate" maxlength="10" required></div><div class="field"><label>حقوق پایه</label><input id="bizPayrollBase" value="0" inputmode="numeric"></div><div class="field"><label>مزایا</label><input id="bizPayrollAllowances" value="0" inputmode="numeric"></div><div class="field"><label>اضافه‌کاری</label><input id="bizPayrollOvertime" value="0" inputmode="numeric"></div><div class="field"><label>پاداش</label><input id="bizPayrollBonus" value="0" inputmode="numeric"></div><div class="field"><label>کسورات</label><input id="bizPayrollDeductions" value="0" inputmode="numeric"></div><div class="field full"><button class="primary" type="submit">ثبت حقوق و سند حسابداری</button></div></form><div id="bizPayrollList"></div><div class="hint">نرخ بیمه و مالیات حقوق حدس زده نمی‌شود؛ کسورات را مطابق مقررات و اطلاعات واقعی وارد کن.</div></div>');
section.insertAdjacentHTML('beforeend','<div class="panel" style="margin-top:12px"><div class="heading"><h2>مراکز هزینه و پروژه‌ها</h2><span class="hint">ابعاد تحلیلی اسناد و عملیات</span></div><form id="bizCostCenterForm"><div class="field"><label>نام مرکز هزینه</label><input id="bizCostCenterName" required maxlength="100"></div><div class="field"><label>کد مرکز هزینه</label><input id="bizCostCenterCode" maxlength="30"></div><div class="field full"><label>شرح</label><input id="bizCostCenterDescription" maxlength="240"></div><div class="field full"><button class="primary" type="submit">ثبت مرکز هزینه</button></div></form><div id="bizCostCenterList"></div><hr style="border-color:var(--line);margin:18px 0"><form id="bizProjectForm"><div class="field"><label>نام پروژه</label><input id="bizProjectName" required maxlength="120"></div><div class="field"><label>کد پروژه</label><input id="bizProjectCode" maxlength="30"></div><div class="field"><label>مرکز هزینه</label><select id="bizProjectCostCenter"></select></div><div class="field"><label>بودجه (تومان)</label><input id="bizProjectBudget" value="0" inputmode="numeric"></div><div class="field"><label>شروع شمسی</label><input id="bizProjectStart" maxlength="10"></div><div class="field"><label>پایان شمسی</label><input id="bizProjectEnd" maxlength="10"></div><div class="field full"><label>شرح</label><input id="bizProjectDescription" maxlength="300"></div><div class="field full"><button class="primary" type="submit">ثبت پروژه</button></div></form><div id="bizProjectList"></div></div>');

const dimensionFields='<div class="field"><label>مرکز هزینه</label><select id="bizDimCostCenter"><option value="">بدون تخصیص</option></select></div><div class="field"><label>پروژه</label><select id="bizDimProject"><option value="">بدون تخصیص</option></select></div>';
section.insertAdjacentHTML('beforeend','<div class="panel" style="margin-top:12px"><div class="heading"><h2>شیفت صندوق و گزارش Z</h2><span class="hint">شروع شیفت، شمارش و اختلاف صندوق</span></div><form id="bizShiftOpenForm"><div class="field"><label>نام صندوقدار</label><input id="bizShiftCashier" required maxlength="80"></div><div class="field"><label>موجودی اول شیفت (تومان)</label><input id="bizShiftFloat" value="0" inputmode="numeric"></div><div class="field full"><button class="primary" type="submit">شروع شیفت</button></div></form><div id="bizShiftList"></div></div>');
section.insertAdjacentHTML('beforeend','<div class="panel" style="margin-top:12px"><div class="heading"><h2>CRM · سرنخ و قیف فروش</h2><span class="hint">سرنخ، پیگیری و نرخ برد</span></div><form id="bizLeadForm"><div class="field"><label>نام سرنخ</label><input id="bizLeadName" required maxlength="120"></div><div class="field"><label>تلفن</label><input id="bizLeadPhone" maxlength="30" inputmode="tel"></div><div class="field"><label>ارزش فرصت (تومان)</label><input id="bizLeadValue" value="0" inputmode="numeric"></div><div class="field"><label>منبع</label><input id="bizLeadSource" maxlength="60"></div><div class="field"><label>پیگیری بعدی</label><input id="bizLeadFollow" type="date"></div><div class="field full"><button class="primary" type="submit">ثبت سرنخ</button></div></form><div id="bizLeadSummary"></div><div id="bizLeadList"></div></div>');
section.insertAdjacentHTML('beforeend','<div class="panel" style="margin-top:12px"><div class="heading"><h2>حضور و غیاب و مرخصی</h2><span class="hint">ورود/خروج، اضافه‌کار و مانده‌ی مرخصی ماه جاری</span></div><form id="bizAttendanceForm"><div class="field"><label>کارکن</label><select id="bizAttEmployee" required></select></div><div class="field"><label>تاریخ</label><input id="bizAttDate" type="date" required></div><div class="field"><label>ورود</label><input id="bizAttIn" type="time" required></div><div class="field"><label>خروج</label><input id="bizAttOut" type="time" required></div><div class="field full"><button class="primary" type="submit">ثبت حضور</button></div></form><form id="bizLeaveForm"><div class="field"><label>کارکن</label><select id="bizLeaveEmployee" required></select></div><div class="field"><label>نوع</label><select id="bizLeaveType"><option value="annual">استحقاقی</option><option value="sick">استعلاجی</option><option value="unpaid">بدون حقوق</option></select></div><div class="field"><label>از</label><input id="bizLeaveFrom" type="date" required></div><div class="field"><label>تا</label><input id="bizLeaveTo" type="date" required></div><div class="field full"><button class="primary" type="submit">ثبت مرخصی</button></div></form><div id="bizHrSummary"></div></div>');
section.insertAdjacentHTML('beforeend','<div class="panel" style="margin-top:12px"><div class="heading"><h2>آموزشی · دوره و شهریه</h2><span class="hint">ثبت‌نام، اقساط و دریافت شهریه</span></div><form id="bizCourseForm"><div class="field"><label>نام دوره</label><input id="bizCourseName" required maxlength="120"></div><div class="field"><label>شهریه (تومان)</label><input id="bizCourseFee" inputmode="numeric" required></div><div class="field"><label>ظرفیت</label><input id="bizCourseCapacity" inputmode="numeric" value="20" required></div><div class="field full"><button class="primary" type="submit">ثبت دوره</button></div></form><form id="bizEnrollForm"><div class="field"><label>هنرجو (مشتری)</label><select id="bizEnrollStudent" required></select></div><div class="field"><label>دوره</label><select id="bizEnrollCourse" required></select></div><div class="field"><label>تخفیف (تومان)</label><input id="bizEnrollDiscount" value="0" inputmode="numeric"></div><div class="field"><label>تعداد اقساط</label><input id="bizEnrollCount" value="1" inputmode="numeric"></div><div class="field"><label>سررسید اولین قسط</label><input id="bizEnrollDue" type="date" required></div><div class="field full"><button class="primary" type="submit">ثبت‌نام</button></div></form><div id="bizEduSummary"></div><div id="bizEduList"></div></div>');
section.insertAdjacentHTML('beforeend','<div class="panel" style="margin-top:12px"><div class="heading"><h2>خدماتی · سفارش کار</h2><span class="hint">زمان، مواد و صدور صورت‌حساب</span></div><form id="bizWorkOrderForm"><div class="field"><label>مشتری</label><select id="bizWoParty" required></select></div><div class="field"><label>عنوان</label><input id="bizWoTitle" required maxlength="160"></div><div class="field"><label>نرخ ساعتی (تومان)</label><input id="bizWoRate" value="0" inputmode="numeric"></div><div class="field"><label>مبلغ ثابت (تومان)</label><input id="bizWoFixed" value="0" inputmode="numeric"></div><div class="field full"><button class="primary" type="submit">ثبت سفارش کار</button></div></form><div id="bizWoList"></div></div>');
section.querySelector('#bizInvoiceForm button[type="submit"]').insertAdjacentHTML('beforebegin',dimensionFields);
section.querySelector('#bizProductionForm button[type="submit"]').insertAdjacentHTML('beforebegin',dimensionFields.replaceAll('bizDim','bizProductionDim'));
section.querySelector('#bizPayrollForm button[type="submit"]').insertAdjacentHTML('beforebegin',dimensionFields.replaceAll('bizDim','bizPayrollDim'));section.querySelector('#bizQuickSaleForm button[type="submit"]').insertAdjacentHTML('beforebegin',dimensionFields.replaceAll('bizDim','bizQuickDim'));
section.insertAdjacentHTML('beforeend','<div class="panel" style="margin-top:12px"><div class="heading"><h2>گزارش عملکرد مراکز هزینه و پروژه‌ها</h2><span class="hint">فروش، برگشت، خرید، تولید و حقوق</span></div><div class="actions"><button class="secondary" id="bizDimensionRefresh" type="button">محاسبه گزارش ابعاد</button></div><div id="bizDimensionReport"></div></div>');
 section.insertAdjacentHTML('beforeend','<div class="panel" style="margin-top:12px"><div class="heading"><h2>پورسانت فروشندگان</h2><span class="hint">قواعد مستقل هر فروشنده، گزارش فروش و وصولی، کسر برگشت و ثبت کنترل‌شده در دفتر کل</span></div><form id="bizCommissionRuleForm"><div class="field"><label>فروشنده</label><select id="bizCommissionEmployee" required></select></div><div class="field"><label>نرخ پایه (%)</label><input id="bizCommissionRate" type="number" min="0" max="100" step="0.01" value="5" required></div><div class="field"><label>مبنای محاسبه</label><select id="bizCommissionBasis"><option value="net">فروش خالص</option><option value="collected">وصول خالص</option></select></div><div class="field full"><button class="primary" type="submit">ذخیره قاعده فروشنده</button></div></form><div class="report-filter-grid"><div class="field"><label>از تاریخ (میلادی)</label><input id="bizCommissionFrom" type="date"></div><div class="field"><label>تا تاریخ (میلادی)</label><input id="bizCommissionTo" type="date"></div></div><div class="actions"><button class="secondary" id="bizCommissionRefresh" type="button">محاسبه گزارش</button><button class="primary" id="bizCommissionPost" type="button">ثبت اسناد پورسانت در دفتر کل</button></div><div id="bizCommissionList"></div><div class="hint">نرخ‌ها فقط برای فاکتورهای فروش ثبت‌شده اعمال می‌شوند. برگشت‌های متصل به فاکتور اصلی از مبنا کسر می‌شوند. ثبت سند برای هر فروشنده و بازه با کلید یکتا انجام می‌شود؛ گزارش‌گیری به‌تنهایی هیچ سندی ثبت نمی‌کند.</div></div>');
 accounting.insertAdjacentElement('afterend',section);
 $('bizCommissionFrom').value=todayIsoSafe();$('bizCommissionTo').value=todayIsoSafe();
 $('bizCommissionRuleForm').onsubmit=async e=>{e.preventDefault();try{await window.HesabyarBusiness.saveSalesCommissionRule($('bizCommissionEmployee').value,{rate:$('bizCommissionRate').value,basis:$('bizCommissionBasis').value});renderCommissionWorkspace();notify('قاعده پورسانت ذخیره شد.')}catch(error){notify(error.message||'ذخیره قاعده پورسانت ناموفق بود.',true)}};
 $('bizCommissionRefresh').onclick=renderCommissionWorkspace;
 $('bizCommissionFrom').onchange=$('bizCommissionTo').onchange=renderCommissionWorkspace;
 $('bizCommissionPost').onclick=async()=>{try{const from=$('bizCommissionFrom').value,to=$('bizCommissionTo').value;if(!from||!to||from>to)throw Error('بازه گزارش پورسانت معتبر نیست.');if(!window.confirm('اسناد پورسانت همه فروشندگان دارای مبلغ مثبت در این بازه در دفتر کل ثبت شود؟'))return;const result=await window.HesabyarBusiness.postSalesCommission(window.HesabyarBusiness.salesCommissionRules(),{from,to});await window.HesabyarVault?.flush?.();notify('ثبت پورسانت پایان یافت؛ ثبت جدید: '+result.posted+'، قبلاً ثبت‌شده: '+result.alreadyPosted+'، تعارض: '+result.conflicts);renderCommissionWorkspace()}catch(error){notify(error.message||'ثبت اسناد پورسانت ناموفق بود.',true)}};
 renderCommissionWorkspace();
 let activeInvoiceDraftId=null,activeQuickSaleDraftId=null;
 const makeDraftControls=(formId,type,selectId)=>{
  const form=$(formId),submit=form?.querySelector('button[type="submit"]');if(!form||!submit)return null;
  const host=document.createElement('div');host.className='field full';host.innerHTML='<label>پیش‌نویس مشترک و رمزگذاری‌شده</label><div class="actions" style="display:flex;flex-wrap:wrap;gap:8px"><select id="'+selectId+'" aria-label="انتخاب پیش‌نویس" style="min-width:180px;flex:1"><option value="">انتخاب پیش‌نویس ذخیره‌شده</option></select><button class="secondary" type="button" data-draft-save>ذخیره پیش‌نویس</button><button class="secondary" type="button" data-draft-load>بارگذاری</button><button class="secondary" type="button" data-draft-new>پیش‌نویس جدید</button></div><small>برای ادامه همین پیش‌نویس در تب دیگر، آن را ذخیره کن و در تب دوم از همین فهرست بارگذاری کن.</small>';
  submit.parentElement.insertAdjacentElement('beforebegin',host);
  const select=host.querySelector('select'),saveButton=host.querySelector('[data-draft-save]'),loadButton=host.querySelector('[data-draft-load]'),newButton=host.querySelector('[data-draft-new]');
  const activeId=()=>type==='invoice'?activeInvoiceDraftId:activeQuickSaleDraftId;
  const setActive=id=>{if(type==='invoice')activeInvoiceDraftId=id;else activeQuickSaleDraftId=id};
  const refresh=()=>{
   const selected=select.value;select.replaceChildren(new Option('انتخاب پیش‌نویس ذخیره‌شده',''));
   for(const row of window.HesabyarBusiness?.listBusinessDrafts(type)||[]){const option=new Option((type==='invoice'?'فاکتور ':'فروش سریع ')+row.id+' · '+new Date(row.updatedAt).toLocaleString('fa-IR'),row.id);select.add(option)}
   if([...select.options].some(x=>x.value===selected))select.value=selected;
   else if(activeId()&&[...select.options].some(x=>x.value===activeId()))select.value=activeId();
  };
  select.addEventListener('focus',refresh);
  saveButton.onclick=async()=>{
   try{
    const payload=type==='invoice'?{
     type:$('bizInvoiceType').value,number:$('bizInvoiceNumber').value,date:$('bizInvoiceDate').value,partyId:$('bizInvoiceParty').value,originalInvoiceId:$('bizInvoiceOriginal').value||null,warehouseId:$('bizInvoiceWarehouse').value,paid:$('bizInvoicePaid').value,cashCode:$('bizInvoiceCash').value,description:$('bizInvoiceDescription').value,costCenterId:$('bizDimCostCenter').value,projectId:$('bizDimProject').value,lines:collectLines()
    }:{
     partyId:$('bizQuickSaleParty').value,warehouseId:$('bizQuickSaleWarehouse').value,date:pendingBusinessDate('quick-sale'),cashCode:$('bizQuickSaleCash').value,costCenterId:$('bizQuickDimCostCenter').value,projectId:$('bizQuickDimProject').value,lines:collectQuickSaleLines().filter(x=>x.goodsId)
    };
    const row=await window.HesabyarBusiness.saveBusinessDraft(type,payload,activeId()||undefined);setActive(row.id);refresh();select.value=row.id;notify('پیش‌نویس مشترک ذخیره شد. شناسه: '+row.id);
   }catch(error){notify(error.message||'ذخیره پیش‌نویس ناموفق بود.',true)}
  };
  loadButton.onclick=()=>{
   try{
    const id=select.value;if(!id)throw Error('ابتدا یک پیش‌نویس را انتخاب کن.');
    const draft=window.HesabyarBusiness.getBusinessDraft(id);if(!draft||draft.type!==type)throw Error('پیش‌نویس انتخاب‌شده پیدا نشد.');
    const p=draft.payload;setActive(draft.id);
    if(type==='invoice'){
     $('bizInvoiceType').value=p.type||'sale';$('bizInvoiceType').dispatchEvent(new Event('change'));
     $('bizInvoiceNumber').value=p.number||'';$('bizInvoiceDate').value=p.date||dateNow();$('bizInvoiceParty').value=p.partyId||'';$('bizInvoiceParty').dispatchEvent(new Event('change'));
     $('bizInvoiceOriginal').value=p.originalInvoiceId||'';$('bizInvoiceWarehouse').value=p.warehouseId||'';$('bizInvoicePaid').value=p.paid??'0';$('bizInvoiceCash').value=p.cashCode||'1001';$('bizInvoiceDescription').value=p.description||'';
     $('bizDimCostCenter').value=p.costCenterId||'';$('bizDimProject').value=p.projectId||'';
     $('bizInvoiceLines').replaceChildren();
     for(const line of p.lines||[]){addLine(line.goodsId||'');const row=$('bizInvoiceLines').lastElementChild;row.querySelector('.biz-line-unit').value=line.unit||'';row.querySelector('.biz-line-qty').value=line.quantity??'1';row.querySelector('.biz-line-price').value=line.unitPrice??'0';row.querySelector('.biz-line-discount').value=line.discount??'0';row.querySelector('.biz-line-serials').value=(line.serialNumbers||[]).join(',');}
     if(!$('bizInvoiceLines').children.length)addLine();updateTotal();
    }else{
     $('bizQuickSaleParty').value=p.partyId||'';$('bizQuickSaleParty').dispatchEvent(new Event('change'));$('bizQuickSaleWarehouse').value=p.warehouseId||'';$('bizQuickSaleCash').value=p.cashCode||'1001';$('bizQuickDimCostCenter').value=p.costCenterId||'';$('bizQuickDimProject').value=p.projectId||'';
     $('bizQuickSaleLines').replaceChildren();
     for(const line of p.lines||[]){addQuickSaleLine();const row=$('bizQuickSaleLines').lastElementChild;row.querySelector('.biz-quick-good').value=line.goodsId||'';row.querySelector('.biz-quick-good').dispatchEvent(new Event('change'));row.querySelector('.biz-quick-unit').value=line.unit||'';row.querySelector('.biz-quick-qty').value=line.quantity??'1';row.querySelector('.biz-quick-price').value=line.unitPrice??'0';}
     if(!$('bizQuickSaleLines').children.length)addQuickSaleLine();updateQuickSaleTotal();
    }
    notify('پیش‌نویس بارگذاری شد. می‌توانی آن را ویرایش یا ثبت قطعی کنی.');
   }catch(error){notify(error.message||'بارگذاری پیش‌نویس ناموفق بود.',true)}
  };
  newButton.onclick=()=>{
   setActive(null);form.reset();
   if(type==='invoice'){$('bizInvoiceDate').value=dateNow();$('bizInvoicePaid').value='0';$('bizInvoiceLines').replaceChildren();addLine();updateTotal()}
   else{$('bizQuickSaleLines').replaceChildren();addQuickSaleLine();updateQuickSaleTotal()}
   select.value='';notify('فرم برای پیش‌نویس جدید آماده شد.');
  };
  refresh();return {refresh,activeId,setActive};
 };
 const invoiceDraftUI=makeDraftControls('bizInvoiceForm','invoice','bizInvoiceDraftSelect');
 const quickSaleDraftUI=makeDraftControls('bizQuickSaleForm','quick-sale','bizQuickSaleDraftSelect');


 const restaurantNav=document.createElement('button');restaurantNav.type='button';restaurantNav.className='nav-link';restaurantNav.dataset.target='restaurantSection';restaurantNav.innerHTML='<span class="nav-icon"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 8h16l-1.5 12h-13zM7 8c0-2.8 2.2-5 5-5s5 2.2 5 5M9 13h6M12 11v4"/><path d="M3 21h18"/></svg></span>رستوران و کافه';restaurantNav.onclick=()=>showPage('restaurantSection');nav?.insertAdjacentElement('afterend',restaurantNav);
 const restaurant=document.createElement('section');restaurant.className='section menu-page';restaurant.id='restaurantSection';
 accounting.insertAdjacentElement('afterend',restaurant);
 window.HesabyarBusiness.mountRestaurantUI(restaurant);

 $('bizInvoiceDate').value=dateNow();$('bizAddLine').onclick=addLine;$('bizInvoiceBarcode').onkeydown=e=>{if(e.key!=='Enter')return;e.preventDefault();const item=findGoodByCode(e.target.value);if(!item){notify('کالایی با این بارکد پیدا نشد.',true);return}const empty=[...document.querySelectorAll('.biz-invoice-line')].find(row=>!row.querySelector('.biz-line-good').value);if(empty){const select=empty.querySelector('.biz-line-good');select.value=item.id;select.dispatchEvent(new Event('change',{bubbles:true}))}else addLine(item.id);e.target.value=''};$('bizInvoiceType').onchange=render;$('bizInvoiceParty').onchange=()=>{updateLinePrices();render()};$('bizInvoiceForm').onsubmit=async e=>{e.preventDefault();try{const payload={type:$('bizInvoiceType').value,number:$('bizInvoiceNumber').value,date:$('bizInvoiceDate').value,partyId:$('bizInvoiceParty').value,originalInvoiceId:$('bizInvoiceOriginal').value||null,warehouseId:$('bizInvoiceWarehouse').value,paid:$('bizInvoicePaid').value,cashCode:$('bizInvoiceCash').value,description:$('bizInvoiceDescription').value,costCenterId:$('bizDimCostCenter').value,projectId:$('bizDimProject').value,lines:collectLines()};const savedDraft=await window.HesabyarBusiness.saveBusinessDraft('invoice',payload,activeInvoiceDraftId||undefined);activeInvoiceDraftId=savedDraft.id;const row=await window.HesabyarBusiness.postInvoiceFromSharedDraft(savedDraft.id);activeInvoiceDraftId=null;invoiceDraftUI?.refresh();e.target.reset();$('bizInvoiceDate').value=dateNow();$('bizInvoicePaid').value='0';$('bizInvoiceLines').innerHTML='';addLine();render();notify('فاکتور '+row.number+' ثبت شد؛ گردش انبار و سند حسابداری نیز ذخیره شدند.')}catch(err){notify(err.message||'ثبت فاکتور ناموفق بود.',true)}};
 $('bizCostCenterForm').onsubmit=e=>{e.preventDefault();try{createCostCenter({name:$('bizCostCenterName').value,code:$('bizCostCenterCode').value,description:$('bizCostCenterDescription').value});e.target.reset();render();notify('مرکز هزینه ثبت شد.')}catch(err){notify(err.message,true)}};
  $('bizProjectForm').onsubmit=e=>{e.preventDefault();try{createProject({name:$('bizProjectName').value,code:$('bizProjectCode').value,costCenterId:$('bizProjectCostCenter').value,budget:$('bizProjectBudget').value,startDate:$('bizProjectStart').value,endDate:$('bizProjectEnd').value,description:$('bizProjectDescription').value});e.target.reset();$('bizProjectBudget').value='0';render();notify('پروژه ثبت شد.')}catch(err){notify(err.message,true)}};
  $('bizPartyForm').onsubmit=e=>{e.preventDefault();try{createParty({name:$('bizPartyName').value,type:$('bizPartyType').value,priceGroup:$('bizPartyPriceGroup').value,phone:$('bizPartyPhone').value,nationalId:$('bizPartyNational').value,address:$('bizPartyAddress').value});e.target.reset();render();renderRestaurant();notify('طرف حساب ثبت شد.')}catch(err){notify(err.message,true)}};
 $('bizGoodForm').onsubmit=e=>{e.preventDefault();try{const units=$('bizGoodAltUnits').value.split(',').map(x=>x.trim()).filter(Boolean).map(x=>{const parts=x.split(/[=:]/);if(parts.length!==2)throw Error('واحد جایگزین را به شکل نام=ضریب وارد کن.');return {name:parts[0].trim(),factor:Number(digits(parts[1].trim()))}}),priceTiers=$('bizGoodPriceTiers').value.split(';').map(x=>x.trim()).filter(Boolean).map(x=>{const m=x.match(/^(consumer|retail|wholesale|agent)\s*:\s*([0-9۰-۹٠-٩]+(?:[٫.][0-9۰-۹٠-٩]+)?)\s*=\s*([0-9۰-۹٠-٩٬,]+)$/);if(!m)throw Error('پلکان را به شکل wholesale:10=8500 وارد کن.');return {group:m[1],minQuantity:Number(digits(m[2])),price:money(m[3])}});createGood({name:$('bizGoodName').value,kind:$('bizGoodKind').value,role:$('bizGoodRole').value,trackSerials:$('bizGoodTrackSerials').checked,category:$('bizGoodCategory').value,code:$('bizGoodCode').value,unit:$('bizGoodUnit').value,units,priceTiers,price:money($('bizGoodPrice').value),priceRetail:money($('bizGoodPriceRetail').value),priceWholesale:money($('bizGoodPriceWholesale').value),priceAgent:money($('bizGoodPriceAgent').value),cost:money($('bizGoodCost').value),taxRate:Number(digits($('bizGoodTax').value)),initialQty:quantityOrZero($('bizGoodOpening').value),warehouseId:$('bizGoodWarehouse').value});e.target.reset();$('bizGoodUnit').value='عدد';$('bizGoodAltUnits').value='';$('bizGoodPriceTiers').value='';$('bizGoodTax').value='0';$('bizGoodRole').value='raw';$('bizGoodTrackSerials').checked=false;$('bizGoodPriceRetail').value='0';$('bizGoodPriceWholesale').value='0';$('bizGoodPriceAgent').value='0';$('bizGoodCost').value='0';$('bizGoodOpening').value='0';render();renderRestaurant();notify('کالا / خدمت ثبت شد.')}catch(err){notify(err.message,true)}};
 $('bizWarehouseForm').onsubmit=e=>{e.preventDefault();try{createWarehouse({name:$('bizWarehouseName').value,code:$('bizWarehouseCode').value,address:$('bizWarehouseAddress').value,branchId:$('bizWarehouseBranch').value});e.target.reset();render();renderRestaurant();notify('انبار ثبت شد.')}catch(err){notify(err.message,true)}};
 $('bizExport').onclick=()=>exportCsv().catch(err=>notify(err.message,true));
 $('bizReportRefresh').onclick=renderBusinessReports;$('bizDimensionRefresh').onclick=renderDimensionSummary;$('bizReportFrom').onchange=renderBusinessReports;$('bizReportTo').onchange=renderBusinessReports;
 $('bizInstallmentDate').value=dateNow();
 $('bizInstallmentForm').onsubmit=async e=>{e.preventDefault();try{const rows=await scheduleInstallmentsDurable($('bizInstallmentInvoice').value,$('bizInstallmentCount').value,$('bizInstallmentDate').value,$('bizInstallmentInterval').value);render();notify(rows.length+' قسط با موفقیت برنامه‌ریزی شد.')}catch(err){notify(err.message,true)}};
 $('bizReconcileForm').onsubmit=async e=>{e.preventDefault();try{const rows=parseBankStatementCsv($('bizStatementRows').value);const batch=importBankStatement($('bizReconcileBank').value,rows),summary=reconcileBankStatement($('bizReconcileBank').value,batch[0].batchId);await window.HesabyarVault?.flush?.();$('bizStatementRows').value='';render();notify('صورت‌حساب وارد شد: '+summary.matched+' تطبیق، '+summary.unmatched+' مورد نیازمند بررسی.')}catch(err){notify(err.message,true)}};

 $('bizAuditAccount').onchange=render;$('bizAuditAction').onchange=render;$('bizAuditFrom').onchange=render;$('bizAuditTo').onchange=render;$('bizAuditExport').onclick=async()=>{try{const count=await exportBankReconciliationAuditCsv({accountCode:$('bizAuditAccount').value,action:$('bizAuditAction').value,from:$('bizAuditFrom').value,to:$('bizAuditTo').value});notify('خروجی سوابق ممیزی آماده شد: '+count+' رویداد.')}catch(err){notify(err.message,true)}};
 $('bizTransferDate').value=dateNow();
 $('bizAdjustmentDate').value=dateNow();
 $('bizAdjustmentForm').onsubmit=async e=>{e.preventDefault();try{const row=await adjustStockDurable({goodsId:$('bizAdjustmentGood').value,warehouseId:$('bizAdjustmentWarehouse').value,delta:Number(digits($('bizAdjustmentDelta').value)),date:$('bizAdjustmentDate').value,reason:$('bizAdjustmentReason').value});e.target.reset();$('bizAdjustmentDate').value=dateNow();render();notify('اصلاح موجودی '+row.number+' ثبت شد.')}catch(err){notify(err.message,true)}};
 $('bizTransferForm').onsubmit=async e=>{e.preventDefault();try{const row=await transferStockDurable({goodsId:$('bizTransferGood').value,fromWarehouseId:$('bizTransferFrom').value,toWarehouseId:$('bizTransferTo').value,quantity:$('bizTransferQty').value,date:$('bizTransferDate').value,serialNumbers:$('bizTransferSerials').value});e.target.reset();$('bizTransferDate').value=dateNow();$('bizTransferQty').value='1';render();notify('انتقال '+row.number+' ثبت شد.')}catch(err){notify(err.message,true)}};
 $('bizBranchForm').onsubmit=e=>{e.preventDefault();try{createBranch({name:$('bizBranchName').value,code:$('bizBranchCode').value,phone:$('bizBranchPhone').value,address:$('bizBranchAddress').value});e.target.reset();render();notify('شعبه ثبت شد.')}catch(err){notify(err.message,true)}};
 $('bizEmployeeForm').onsubmit=e=>{e.preventDefault();try{createEmployee({name:$('bizEmployeeName').value,code:$('bizEmployeeCode').value,baseSalary:$('bizEmployeeBase').value,branchId:$('bizEmployeeBranch').value,phone:$('bizEmployeePhone').value});e.target.reset();$('bizEmployeeBase').value='0';render();notify('پرونده کارکن ثبت شد.')}catch(err){notify(err.message,true)}};
 $('bizPayrollEmployee').onchange=()=>{const x=employees.find(v=>v.id===$('bizPayrollEmployee').value);if(x)$('bizPayrollBase').value=String(x.baseSalary)};
 $('bizPayrollDate').value=dateNow();
 $('bizPayrollForm').onsubmit=async e=>{e.preventDefault();try{const payload={employeeId:$('bizPayrollEmployee').value,period:$('bizPayrollPeriod').value,date:$('bizPayrollDate').value,base:$('bizPayrollBase').value,allowances:$('bizPayrollAllowances').value,overtime:$('bizPayrollOvertime').value,bonus:$('bizPayrollBonus').value,deductions:$('bizPayrollDeductions').value,costCenterId:$('bizPayrollDimCostCenter').value,projectId:$('bizPayrollDimProject').value};payload.requestId=pendingBusinessRequestId('payroll',payload);const row=await postPayrollDurable(payload);clearPendingBusinessRequestId('payroll');e.target.reset();$('bizPayrollDate').value=dateNow();['bizPayrollBase','bizPayrollAllowances','bizPayrollOvertime','bizPayrollBonus','bizPayrollDeductions'].forEach(id=>$(id).value='0');render();notify('حقوق ثبت شد و سند هزینه حقوق صادر شد.')}catch(err){notify(err.message,true)}};
 $('bizBankForm').onsubmit=e=>{e.preventDefault();try{createBankAccount({name:$('bizBankName').value,kind:$('bizBankKind').value,accountCode:$('bizBankCode').value,bankName:$('bizBankInstitution').value,accountNumber:$('bizBankNumber').value});e.target.reset();render();notify('حساب خزانه ثبت شد.')}catch(err){notify(err.message,true)}};
 $('bizChequeDirection').onchange=()=>render();$('bizChequeParty').onchange=()=>render();$('bizChequeIssueDate').value=dateNow();$('bizChequeDueDate').value=dateNow();
 $('bizChequeForm').onsubmit=async e=>{e.preventDefault();try{await registerChequeDurable({direction:$('bizChequeDirection').value,number:$('bizChequeNumber').value,bankName:$('bizChequeBank').value,partyId:$('bizChequeParty').value,invoiceId:$('bizChequeInvoice').value||undefined,amount:$('bizChequeAmount').value,issueDate:$('bizChequeIssueDate').value,dueDate:$('bizChequeDueDate').value});e.target.reset();$('bizChequeIssueDate').value=dateNow();$('bizChequeDueDate').value=dateNow();render();notify('چک ثبت شد.')}catch(err){notify(err.message,true)}};
 $('bizQuickSaleAddLine').onclick=addQuickSaleLine;
 $('bizQuickSaleParty').onchange=()=>{document.querySelectorAll('.biz-quick-line').forEach(row=>{const good=goods.find(g=>g.id===row.querySelector('.biz-quick-good').value),party=parties.find(p=>p.id===$('bizQuickSaleParty').value);if(good){const unitName=row.querySelector('.biz-quick-unit').value,unitDef=goodUnits(good).find(u=>u.name===unitName),q=Number(digits(row.querySelector('.biz-quick-qty').value));row.querySelector('.biz-quick-price').value=String(unitPriceFor(good,party,unitName,Number.isFinite(q)&&q>0?q*(unitDef?.factor||1):1))}});updateQuickSaleTotal()};
 $('bizQuickSaleForm').onsubmit=async e=>{e.preventDefault();try{const payload={partyId:$('bizQuickSaleParty').value,warehouseId:$('bizQuickSaleWarehouse').value,date:pendingBusinessDate('quick-sale'),cashCode:$('bizQuickSaleCash').value,costCenterId:$('bizQuickDimCostCenter').value,projectId:$('bizQuickDimProject').value,lines:collectQuickSaleLines().filter(x=>x.goodsId)};const savedDraft=await window.HesabyarBusiness.saveBusinessDraft('quick-sale',payload,activeQuickSaleDraftId||undefined);activeQuickSaleDraftId=savedDraft.id;const sale=await window.HesabyarBusiness.postQuickSaleFromSharedDraft(savedDraft.id);activeQuickSaleDraftId=null;quickSaleDraftUI?.refresh();clearPendingBusinessDate('quick-sale');e.target.reset();$('bizQuickSaleLines').innerHTML='';addQuickSaleLine();render();notify('فروش سریع '+sale.number+' ثبت و تسویه شد.')}catch(err){notify(err.message,true)}};
 $('bizQuickSaleAddLine').disabled=false;addQuickSaleLine();
 const scanQuickSale=()=>{const field=$('bizQuickScan'),item=findGoodByCode(field.value);if(!item){notify('کالایی با این بارکد فعال پیدا نشد.',true);field.focus();return}let row=[...document.querySelectorAll('.biz-quick-line')].find(x=>!x.querySelector('.biz-quick-good').value);if(!row){addQuickSaleLine();row=$('bizQuickSaleLines').lastElementChild}const select=row.querySelector('.biz-quick-good');select.value=item.id;select.dispatchEvent(new Event('change',{bubbles:true}));row.querySelector('.biz-quick-qty').focus();updateQuickSaleTotal();field.value='';field.focus()};
 $('bizQuickScanAdd').onclick=scanQuickSale;$('bizQuickScan').addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();scanQuickSale()}});
 $('bizAddRecipeLine').onclick=addRecipeLine;
 if($('bizWorkOrderForm'))$('bizWorkOrderForm').onsubmit=async e=>{e.preventDefault();try{addWorkOrder({partyId:$('bizWoParty').value,title:$('bizWoTitle').value,hourlyRate:$('bizWoRate').value,fixedFee:$('bizWoFixed').value});await window.HesabyarVault?.flush?.();e.target.reset();$('bizWoRate').value='0';$('bizWoFixed').value='0';render();notify('سفارش کار ثبت شد.')}catch(err){notify(err.message||'ثبت سفارش کار ناموفق بود.',true)}};
section.insertAdjacentHTML('beforeend','<div class="panel" style="margin-top:12px"><div class="heading"><h2>پیمانکاری · صورت‌وضعیت</h2><span class="hint">درصد پیشرفت تجمعی، پیش‌پرداخت و حسن‌انجام‌کار</span></div><form id="bizContractForm"><div class="field"><label>کارفرما</label><select id="bizCtrParty" required></select></div><div class="field"><label>عنوان قرارداد</label><input id="bizCtrName" required maxlength="120"></div><div class="field"><label>مبلغ قرارداد (تومان)</label><input id="bizCtrAmount" inputmode="numeric" required></div><div class="field"><label>پیش‌پرداخت ٪</label><input id="bizCtrAdv" value="0" inputmode="numeric"></div><div class="field"><label>حسن‌انجام‌کار ٪</label><input id="bizCtrRet" value="0" inputmode="numeric"></div><div class="field"><label>مالیات ٪</label><input id="bizCtrTax" value="0" inputmode="numeric"></div><div class="field full"><button class="primary" type="submit">ثبت قرارداد</button></div></form><div id="bizCtrList"></div></div>');
 if($('bizContractForm'))$('bizContractForm').onsubmit=async e=>{e.preventDefault();try{addContract({partyId:$('bizCtrParty').value,name:$('bizCtrName').value,amount:$('bizCtrAmount').value,advancePct:$('bizCtrAdv').value,retentionPct:$('bizCtrRet').value,taxPct:$('bizCtrTax').value});await window.HesabyarVault?.flush?.();e.target.reset();$('bizCtrAdv').value='0';$('bizCtrRet').value='0';$('bizCtrTax').value='0';render();notify('قرارداد ثبت شد.')}catch(err){notify(err.message||'ثبت قرارداد ناموفق بود.',true)}};
section.insertAdjacentHTML('beforeend','<div class="panel" style="margin-top:12px"><div class="heading"><h2>پوشاک · تنوع کالا (سایز و رنگ)</h2><span class="hint">هر سایز و رنگ یک کالای مستقل با موجودی و بارکد خودش است</span></div><form id="bizApparelForm"><div class="field"><label>نام کالا</label><input id="bizApName" required maxlength="80"></div><div class="field"><label>سایزها (با ویرگول)</label><input id="bizApSizes" value="S,M,L,XL" maxlength="200"></div><div class="field"><label>رنگ‌ها (با ویرگول)</label><input id="bizApColors" maxlength="200"></div><div class="field"><label>پیشوند بارکد (اختیاری)</label><input id="bizApCode" maxlength="30"></div><div class="field"><label>قیمت فروش (تومان)</label><input id="bizApPrice" required inputmode="numeric"></div><div class="field"><label>بهای خرید (تومان)</label><input id="bizApCost" value="0" inputmode="numeric"></div><div class="field"><label>موجودی هر تنوع</label><input id="bizApQty" value="0" inputmode="numeric"></div><div class="field"><label>حداقل موجودی هر تنوع</label><input id="bizApMin" value="0" inputmode="numeric"></div><div class="field"><label>انبار</label><select id="bizApWarehouse"></select></div><div class="field full"><button class="primary" type="submit">ساخت تنوع‌ها</button></div></form><div class="field"><label>ماتریس موجودی</label><select id="bizApBase" aria-label="کالای پایه"></select></div><div id="bizApMatrix" class="table-wrap"></div></div>');
section.insertAdjacentHTML('beforeend','<div class="panel" style="margin-top:12px"><div class="heading"><h2>ردیابی سریال و سابقه کالا</h2><span class="hint">برای ساعت، جواهر، موبایل و لوازم سریال‌دار؛ ورود به انبار، فروش و مرجوعی هر شماره</span></div><div class="field"><label>جست‌وجوی شماره سریال</label><input id="bizSrQuery" maxlength="60" placeholder="بخشی از شماره سریال"></div><div id="bizSrList" class="table-wrap"></div></div>');
function renderGuildExtras(){
 const ap=$('bizApBase');
 if(ap){const w=$('bizApWarehouse'),wv=w.value;w.innerHTML=warehouses.map(x=>'<option value="'+esc(x.id)+'">'+esc(x.name)+'</option>').join('');if(wv)w.value=wv;
  const prev=ap.value,list=apparelBases();ap.innerHTML=list.length?list.map(b=>'<option>'+esc(b)+'</option>').join(''):'<option value="">هنوز کالایی تعریف نشده</option>';if(list.includes(prev))ap.value=prev;
  const out=$('bizApMatrix');out.replaceChildren();
  if(ap.value){const m=apparelMatrix(ap.value),t=document.createElement('table'),hd=t.createTHead().insertRow();hd.insertCell().textContent='سایز / رنگ';for(const c of m.colors){const th=document.createElement('th');th.textContent=c||'—';hd.append(th)}const tb=t.createTBody();for(const sz of m.sizes){const r=tb.insertRow();const h=document.createElement('th');h.textContent=sz||'—';r.append(h);for(const c of m.colors){const cell=m.cells[sz+'\u0001'+c],td=r.insertCell();td.textContent=cell?String(cell.qty):'';if(cell&&cell.low)td.style.cssText='color:#b42318;font-weight:700'}}const cap=document.createElement('caption');cap.textContent='جمع موجودی: '+m.total;t.prepend(cap);out.append(t)}}
 const sl=$('bizSrList');
 if(sl){const rows=serialItems('',$('bizSrQuery').value);sl.replaceChildren();if(!rows.length){sl.textContent='سریالی ثبت نشده است.';return}const t=document.createElement('table'),hd=t.createTHead().insertRow();for(const h of ['کالا','شماره سریال','وضعیت','انبار','آخرین رویداد'])hd.insertCell().textContent=h;const tb=t.createTBody();for(const x of rows){const r=tb.insertRow(),last=x.history[x.history.length-1]||{};r.insertCell().textContent=x.goodsName;r.insertCell().textContent=x.serialNumber;r.insertCell().textContent=({in_stock:'در انبار',sold:'فروخته‌شده',returned:'مرجوعی'})[x.status]||x.status;r.insertCell().textContent=x.warehouse;r.insertCell().textContent=[last.action||last.status||'',last.date||''].filter(Boolean).join(' · ')}sl.append(t)}
}
guildExtras=renderGuildExtras;
$('bizApparelForm').onsubmit=e=>{e.preventDefault();try{const made=createApparelVariants({name:$('bizApName').value,sizes:$('bizApSizes').value,colors:$('bizApColors').value,code:$('bizApCode').value,price:$('bizApPrice').value,cost:$('bizApCost').value,initialQty:$('bizApQty').value,minStock:$('bizApMin').value,warehouseId:$('bizApWarehouse').value});e.target.reset();$('bizApSizes').value='S,M,L,XL';$('bizApCost').value='0';$('bizApQty').value='0';$('bizApMin').value='0';render();$('bizApBase').value=made[0].category.slice('پوشاک · '.length);renderGuildExtras();notify(made.length+' تنوع ساخته شد.')}catch(err){notify(err.message||'ساخت تنوع ناموفق بود.',true);render()}};
$('bizApBase').onchange=renderGuildExtras;$('bizSrQuery').oninput=renderGuildExtras;
section.insertAdjacentHTML('beforeend','<div class="panel" style="margin-top:12px"><div class="heading"><h2>درمانی · نوبت‌دهی و صورتحساب</h2><span class="hint">فقط نوبت و مبلغ خدمت؛ داده‌ی بالینی نگه‌داری نمی‌شود</span></div><form id="bizClinicProviderForm"><div class="field"><label>ارائه‌دهنده</label><input id="bizCpName" required maxlength="100"></div><div class="field"><label>تخصص</label><input id="bizCpSpec" maxlength="60"></div><div class="field"><label>طول نوبت (دقیقه)</label><input id="bizCpSlot" value="20" inputmode="numeric"></div><div class="field"><label>ساعت شروع</label><input id="bizCpStart" value="09:00" maxlength="5"></div><div class="field"><label>ساعت پایان</label><input id="bizCpEnd" value="13:00" maxlength="5"></div><div class="field"><label>ویزیت‌فی (تومان)</label><input id="bizCpFee" value="0" inputmode="numeric"></div><div class="field"><label>روزهای کاری</label><div>'+['یکشنبه','دوشنبه','سه‌شنبه','چهارشنبه','پنجشنبه','جمعه','شنبه'].map((n,i)=>'<label style="margin-inline-end:8px"><input type="checkbox" class="biz-cp-day" value="'+i+'"'+(i===5?'':' checked')+'> '+n+'</label>').join('')+'</div></div><div class="field full"><button class="primary" type="submit">ثبت ارائه‌دهنده</button></div></form><form id="bizClinicBookForm"><div class="field"><label>ارائه‌دهنده</label><select id="bizCbProvider" required></select></div><div class="field"><label>بیمار (مشتری)</label><select id="bizCbPatient" required></select></div><div class="field"><label>تاریخ (YYYY-MM-DD میلادی)</label><input id="bizCbDate" required></div><div class="field"><label>ساعت آزاد</label><select id="bizCbTime" required></select></div><div class="field full"><button class="primary" type="submit">رزرو نوبت</button></div></form><div id="bizClinicList"></div></div>');
 if($('bizClinicProviderForm'))$('bizClinicProviderForm').onsubmit=async e=>{e.preventDefault();try{addClinicProvider({name:$('bizCpName').value,specialty:$('bizCpSpec').value,slotMinutes:$('bizCpSlot').value,startTime:$('bizCpStart').value,endTime:$('bizCpEnd').value,visitFee:$('bizCpFee').value,weekdays:[...document.querySelectorAll('.biz-cp-day:checked')].map(x=>x.value)});await window.HesabyarVault?.flush?.();e.target.reset();$('bizCpSlot').value='20';$('bizCpStart').value='09:00';$('bizCpEnd').value='13:00';$('bizCpFee').value='0';render();notify('ارائه‌دهنده ثبت شد.')}catch(err){notify(err.message||'ثبت ناموفق بود.',true)}};
 if($('bizClinicBookForm')){$('bizCbDate').value=isoToday();$('bizCbProvider').onchange=$('bizCbDate').onchange=render;$('bizClinicBookForm').onsubmit=async e=>{e.preventDefault();try{bookClinicAppointment({providerId:$('bizCbProvider').value,patientPartyId:$('bizCbPatient').value,date:$('bizCbDate').value,time:$('bizCbTime').value});await window.HesabyarVault?.flush?.();render();notify('نوبت رزرو شد.')}catch(err){notify(err.message||'رزرو ناموفق بود.',true)}}}
section.insertAdjacentHTML('beforeend','<div class="panel" style="margin-top:12px"><div class="heading"><h2>پخش · مسیر و ویزیت</h2><span class="hint">برنامه‌ی روزانه‌ی ویزیتور و گزارش پوشش</span></div><form id="bizRouteForm"><div class="field"><label>نام مسیر</label><input id="bizRtName" required maxlength="80"></div><div class="field"><label>ویزیتور</label><select id="bizRtSales" required></select></div><div class="field"><label>روزهای هفته</label><div id="bizRtDays">'+['یکشنبه','دوشنبه','سه‌شنبه','چهارشنبه','پنجشنبه','جمعه','شنبه'].map((n,i)=>'<label style="margin-inline-end:8px"><input type="checkbox" class="biz-rt-day" value="'+i+'"> '+n+'</label>').join('')+'</div></div><div class="field"><label>ایستگاه‌ها (مشتریان)</label><select id="bizRtStops" multiple size="5"></select></div><div class="field full"><button class="primary" type="submit">ثبت مسیر</button></div></form><div id="bizRouteToday"></div></div>');
 if($('bizRouteForm'))$('bizRouteForm').onsubmit=async e=>{e.preventDefault();try{addRoute({name:$('bizRtName').value,salespersonId:$('bizRtSales').value,weekdays:[...document.querySelectorAll('.biz-rt-day:checked')].map(x=>x.value),stops:[...$('bizRtStops').selectedOptions].map(x=>x.value)});await window.HesabyarVault?.flush?.();e.target.reset();render();notify('مسیر ثبت شد.')}catch(err){notify(err.message||'ثبت مسیر ناموفق بود.',true)}};
section.insertAdjacentHTML('beforeend','<div class="panel" style="margin-top:12px"><div class="heading"><h2>تولید پیشرفته · ظرفیت و کیفیت</h2><span class="hint">مرکز کار، زمان‌بندی، بازرسی و بازده</span></div><form id="bizWcForm"><div class="field"><label>مرکز کار</label><input id="bizWcName" required maxlength="80"></div><div class="field"><label>ظرفیت روزانه (دقیقه)</label><input id="bizWcMin" value="480" inputmode="numeric"></div><div class="field"><label>روزهای کاری</label><div>'+['یکشنبه','دوشنبه','سه‌شنبه','چهارشنبه','پنجشنبه','جمعه','شنبه'].map((n,i)=>'<label style="margin-inline-end:8px"><input type="checkbox" class="biz-wc-day" value="'+i+'"'+(i===5?'':' checked')+'> '+n+'</label>').join('')+'</div></div><div class="field full"><button class="primary" type="submit">ثبت مرکز کار</button></div></form><form id="bizPoForm"><div class="field"><label>مرکز کار</label><select id="bizPoCenter" required></select></div><div class="field"><label>عنوان سفارش</label><input id="bizPoTitle" required maxlength="120"></div><div class="field"><label>زمان (دقیقه)</label><input id="bizPoMin" inputmode="numeric" required></div><div class="field"><label>سررسید (YYYY-MM-DD میلادی)</label><input id="bizPoDue" required placeholder="2026-12-31"></div><div class="field full"><button class="primary" type="submit">ثبت سفارش تولید</button></div></form><form id="bizQcForm"><div class="field"><label>دستور تولید</label><select id="bizQcBatch" required></select></div><div class="field"><label>اندازه نمونه</label><input id="bizQcSample" inputmode="numeric" required></div><div class="field"><label>تعداد عیب</label><input id="bizQcDefects" value="0" inputmode="numeric"></div><div class="field"><label>ضایعات (واحد)</label><input id="bizQcScrap" value="0" inputmode="numeric"></div><div class="field full"><button class="primary" type="submit">ثبت بازرسی</button></div></form><div id="bizProdPlan"></div></div>');
 {const h=(id,fn,okMsg,after)=>{if($(id))$(id).onsubmit=async e=>{e.preventDefault();try{fn();await window.HesabyarVault?.flush?.();e.target.reset();if(after)after();render();notify(okMsg)}catch(err){notify(err.message||'ثبت ناموفق بود.',true)}}};
  h('bizWcForm',()=>addWorkCenter({name:$('bizWcName').value,minutesPerDay:$('bizWcMin').value,workdays:[...document.querySelectorAll('.biz-wc-day:checked')].map(x=>x.value)}),'مرکز کار ثبت شد.',()=>{$('bizWcMin').value='480'});
  h('bizPoForm',()=>addProdOrder({centerId:$('bizPoCenter').value,title:$('bizPoTitle').value,minutes:$('bizPoMin').value,dueDate:$('bizPoDue').value}),'سفارش تولید ثبت شد.');
  h('bizQcForm',()=>inspectProduction({batchId:$('bizQcBatch').value,sampleSize:$('bizQcSample').value,defects:$('bizQcDefects').value,scrapQty:$('bizQcScrap').value}),'بازرسی ثبت شد.',()=>{$('bizQcDefects').value='0';$('bizQcScrap').value='0'})}
 if($('bizCourseForm'))$('bizCourseForm').onsubmit=async e=>{e.preventDefault();try{addCourse({name:$('bizCourseName').value,fee:$('bizCourseFee').value,capacity:$('bizCourseCapacity').value});await window.HesabyarVault?.flush?.();e.target.reset();$('bizCourseCapacity').value='20';render();notify('دوره ثبت شد.')}catch(err){notify(err.message||'ثبت دوره ناموفق بود.',true)}};
 if($('bizEnrollForm'))$('bizEnrollForm').onsubmit=async e=>{e.preventDefault();try{enrollStudent({studentId:$('bizEnrollStudent').value,courseId:$('bizEnrollCourse').value,discount:$('bizEnrollDiscount').value,installmentCount:$('bizEnrollCount').value,firstDue:$('bizEnrollDue').value});await window.HesabyarVault?.flush?.();await afterModuleChange();e.target.reset();$('bizEnrollDiscount').value='0';$('bizEnrollCount').value='1';render();notify('ثبت‌نام انجام شد.')}catch(err){notify(err.message||'ثبت‌نام ناموفق بود.',true)}};
 if($('bizAttendanceForm'))$('bizAttendanceForm').onsubmit=async e=>{e.preventDefault();try{addAttendance({employeeId:$('bizAttEmployee').value,date:$('bizAttDate').value,in:$('bizAttIn').value,out:$('bizAttOut').value});await window.HesabyarVault?.flush?.();e.target.reset();render();notify('حضور ثبت شد.')}catch(err){notify(err.message||'ثبت حضور ناموفق بود.',true)}};
 if($('bizLeaveForm'))$('bizLeaveForm').onsubmit=async e=>{e.preventDefault();try{requestEmployeeLeave({employeeId:$('bizLeaveEmployee').value,type:$('bizLeaveType').value,from:$('bizLeaveFrom').value,to:$('bizLeaveTo').value});await window.HesabyarVault?.flush?.();e.target.reset();render();notify('مرخصی ثبت شد.')}catch(err){notify(err.message||'ثبت مرخصی ناموفق بود.',true)}};
 if($('bizLeadForm'))$('bizLeadForm').onsubmit=async e=>{e.preventDefault();try{addLead({name:$('bizLeadName').value,phone:$('bizLeadPhone').value,value:$('bizLeadValue').value,source:$('bizLeadSource').value,nextFollowUp:$('bizLeadFollow').value});await window.HesabyarVault?.flush?.();e.target.reset();$('bizLeadValue').value='0';render();notify('سرنخ ثبت شد.')}catch(err){notify(err.message||'ثبت سرنخ ناموفق بود.',true)}};
 if($('bizShiftOpenForm'))$('bizShiftOpenForm').onsubmit=async e=>{e.preventDefault();try{openCashShift({cashier:$('bizShiftCashier').value,openingFloat:$('bizShiftFloat').value});await window.HesabyarVault?.flush?.();e.target.reset();$('bizShiftFloat').value='0';render();notify('شیفت شروع شد.')}catch(err){notify(err.message||'شروع شیفت ناموفق بود.',true)}};
 $('bizRecipeForm').onsubmit=e=>{e.preventDefault();try{const row=createRecipe({name:$('bizRecipeName').value,outputGoodId:$('bizRecipeOutput').value,outputQuantity:$('bizRecipeOutputQty').value,inputs:collectRecipeInputs()});e.target.reset();$('bizRecipeOutputQty').value='1';$('bizRecipeLines').innerHTML='';addRecipeLine();render();notify('فرمول ساخت '+row.name+' ذخیره شد.')}catch(err){notify(err.message,true)}};
 $('bizProductionDate').value=dateNow();
 $('bizProductionForm').onsubmit=async e=>{e.preventDefault();try{const payload={recipeId:$('bizProductionRecipe').value,batchCount:$('bizProductionBatches').value,warehouseId:$('bizProductionWarehouse').value,date:$('bizProductionDate').value,overhead:$('bizProductionOverhead').value,overheadAccount:$('bizProductionOverheadAccount').value,costCenterId:$('bizProductionDimCostCenter').value,projectId:$('bizProductionDimProject').value};payload.requestId=pendingBusinessRequestId('production',payload);const row=await runProductionDurable(payload);clearPendingBusinessRequestId('production');e.target.reset();$('bizProductionDate').value=dateNow();$('bizProductionBatches').value='1';$('bizProductionOverhead').value='0';render();notify('دستور تولید '+row.number+' ثبت شد؛ مواد مصرفی کسر و محصول نهایی به موجودی اضافه شد.')}catch(err){notify(err.message,true)}};
 render();addLine();addRecipeLine();
}
function retailShiftsApi(){const api=window.HesabyarRetailShifts;if(!api)throw Error('ماژول شیفت صندوق بارگذاری نشده است.');return api}
function openCashShift(d){const employeeId=d.cashierEmployeeId?String(d.cashierEmployeeId):null,employee=employeeId?employees.find(x=>x.id===employeeId&&x.active!==false):null;if(employeeId&&!employee)throw Error('صندوقدار انتخاب‌شده وجود ندارد یا غیرفعال است.');if(employee&&String(d.cashier||'').trim()!==employee.name)throw Error('نام صندوقدار با پرونده کارمند همخوانی ندارد.');if(employee?.restaurantRole&&!['cashier','manager'].includes(employee.restaurantRole))throw Error('فقط کارمند با سمت صندوقدار یا مدیر می‌تواند شیفت صندوق را باز کند.');const result=retailShiftsApi().openShift(shifts,{cashier:d.cashier,cashierEmployeeId:employeeId,openingFloat:money0(d.openingFloat),cashCode:d.cashCode||'1001',openedAt:d.openedAt||new Date().toISOString(),branchId:d.branchId||employee?.branchId||null});atomicPersist({shifts:result.shifts});return result.shift}
function shiftCashMovements(){try{const hook=window.HesabyarBusiness&&window.HesabyarBusiness._shiftCashMovements;return typeof hook==='function'?hook():undefined}catch(error){console.error('Shift cash movements hook failed.',error);return undefined}}
function closeCashShift(id,d){const result=retailShiftsApi().closeShift(shifts,id,{countedCash:money0(d.countedCash),closedAt:d.closedAt||new Date().toISOString(),invoices,payments,cheques,movements:shiftCashMovements()});atomicPersist({shifts:result.shifts});return result.shift}
function currentShiftReport(id){const shift=shifts.find(x=>x.id===id&&x.status==='open');if(!shift)throw Error('شیفت باز پیدا نشد.');return retailShiftsApi().shiftReport(shift,invoices,payments,new Date().toISOString(),cheques,shiftCashMovements())}
function money0(v){const n=Number(digits(String(v??'')).replace(/[,،\s]/g,''));if(!Number.isSafeInteger(n)||n<0)throw Error('مبلغ باید عدد صحیح نامنفی باشد.');return n}
function salesCommissionReport(rules,range){const api=window.HesabyarSalesCommission;if(!api)throw Error('ماژول پورسانت بارگذاری نشده است.');return api.commissionReport(invoices,rules,range||{})}
function salesCommissionRules(){let rows;try{rows=JSON.parse(localStorage.getItem(COMMISSION_RULES_KEY)||'{}')}catch{throw Error('قواعد ذخیره‌شده پورسانت آسیب‌دیده‌اند؛ ذخیره و ثبت مالی متوقف شد.')}if(!rows||typeof rows!=='object'||Array.isArray(rows))throw Error('ساختار قواعد پورسانت معتبر نیست.');return copy(rows)}
async function saveSalesCommissionRule(employeeId,rule){const employee=employees.find(x=>x.id===String(employeeId)&&x.active!==false);if(!employee)throw Error('فروشنده باید یکی از کارکنان فعال باشد.');const api=window.HesabyarSalesCommission;if(!api)throw Error('ماژول پورسانت بارگذاری نشده است.');const normalized=api.normalizeRule(rule),before=localStorage.getItem(COMMISSION_RULES_KEY),rules=salesCommissionRules();rules[employee.id]=normalized;localStorage.setItem(COMMISSION_RULES_KEY,JSON.stringify(rules));try{const flush=window.HesabyarVault?.flush;if(typeof flush!=='function')throw Error('ذخیره پایدار مخزن امن در دسترس نیست.');await flush.call(window.HesabyarVault);return copy(normalized)}catch(error){try{if(before===null)localStorage.removeItem(COMMISSION_RULES_KEY);else localStorage.setItem(COMMISSION_RULES_KEY,before);await window.HesabyarVault.flush()}catch(rollbackError){window.__hesabyarRecoveryRequired=true;throw Error('ذخیره یا بازگردانی قاعده پورسانت ناموفق بود؛ وضعیت مخزن امن باید بررسی شود.')}throw error}}
function crmApi(){const api=window.HesabyarCrmPipeline;if(!api)throw Error('ماژول CRM بارگذاری نشده است.');return api}
function addLead(d){const r=crmApi().createLead(leads,{name:d.name,phone:d.phone,source:d.source,value:d.value===''||d.value===undefined?0:money0(d.value),nextFollowUp:d.nextFollowUp||undefined,at:new Date().toISOString().slice(0,10)});atomicPersist({leads:r.leads});return r.lead}
function moveLead(id,stage,opts={}){const r=crmApi().moveStage(leads,id,stage,{...opts,at:new Date().toISOString().slice(0,10)});atomicPersist({leads:r.leads});return r.lead}
function followUpLead(id,date){const r=crmApi().scheduleFollowUp(leads,id,date);atomicPersist({leads:r.leads});return r.lead}
function crmLeadsRows(){return copy(leads).sort((a,b)=>(a.stage==='won'||a.stage==='lost')-(b.stage==='won'||b.stage==='lost'))}
function crmOverview(){const api=crmApi();return {summary:api.pipelineSummary(leads),overdue:api.overdueFollowUps(leads,new Date().toISOString().slice(0,10))}}
function hrApi(){const api=window.HesabyarHrAttendance;if(!api)throw Error('ماژول منابع انسانی بارگذاری نشده است.');return api}
function hrEmployee(id){const e=employees.find(x=>x.id===id&&x.active!==false);if(!e)throw Error('کارکن فعال پیدا نشد.');return e}
function addAttendance(d){hrEmployee(d.employeeId);const row={employeeId:d.employeeId,date:String(d.date||''),in:String(d.in||''),out:String(d.out||'')},next=[...attendance,row];hrApi().attendanceSummary(next,{});atomicPersist({attendance:next});return row}
function requestEmployeeLeave(d,allowanceDays=26){hrEmployee(d.employeeId);const r=hrApi().requestLeave(leaves,{employeeId:d.employeeId,type:d.type,from:d.from,to:d.to},allowanceDays);atomicPersist({leaves:r.leaves});return r.leave}
function cancelEmployeeLeave(id){const l=leaves.find(x=>x.id===id);if(!l)throw Error('مرخصی پیدا نشد.');atomicPersist({leaves:leaves.map(x=>x.id===id?{...x,status:'cancelled'}:x)})}
function hrOverview(from,to,allowanceDays=26){const api=hrApi(),year=String(from).slice(0,4);return employees.filter(e=>e.active!==false).map(e=>{const s=api.attendanceSummary(attendance.filter(x=>x.employeeId===e.id),{},{from,to})[0]||{days:0,workedMinutes:0,overtimeMinutes:0,shortfallMinutes:0};return {employeeId:e.id,name:e.name,days:s.days,workedMinutes:s.workedMinutes,overtimeMinutes:s.overtimeMinutes,shortfallMinutes:s.shortfallMinutes,leave:api.leaveBalance(leaves,e.id,allowanceDays,year)}})}
function eduApi(){const api=window.HesabyarEducation;if(!api)throw Error('ماژول آموزشی بارگذاری نشده است.');return api}
function addCourse(d){const r=eduApi().createCourse(eduCourses,{name:d.name,fee:money0(d.fee),capacity:Number(digits(String(d.capacity)))});atomicPersist({eduCourses:r.courses});return r.course}
function enrollStudent(d){const student=parties.find(x=>x.id===d.studentId&&['customer','both'].includes(x.type));if(!student)throw Error('هنرجو باید یکی از مشتریان ثبت‌شده باشد.');const r=eduApi().enroll({courses:eduCourses,enrollments:eduEnrollments},{studentId:student.id,courseId:d.courseId,discount:d.discount===''||d.discount===undefined?0:money0(d.discount),installmentCount:Number(digits(String(d.installmentCount||1))),firstDue:d.firstDue,intervalDays:30});atomicPersist({eduEnrollments:r.enrollments});return r.enrollment}
function payTuition(id,amount,paidOn){const r=eduApi().recordPayment(eduEnrollments,id,money0(amount),(paidOn?(/^\d{4}-\d{2}-\d{2}$/.test(String(paidOn))&&String(paidOn).slice(0,4)>='1700'?String(paidOn):(toIso(paidOn)&&validDate(toIso(paidOn))?toIso(paidOn):(()=>{throw Error('تاریخ پرداخت معتبر نیست.')})())):moduleIsoDate(dateNow())));atomicPersist({eduEnrollments:r.enrollments});return r.enrollment}
function cancelTuition(id){const r=eduApi().cancelEnrollment(eduEnrollments,id);atomicPersist({eduEnrollments:r.enrollments});return r.enrollment}
function eduOverview(){const api=eduApi();return {status:api.tuitionStatus(eduEnrollments,new Date().toISOString().slice(0,10)),courses:copy(eduCourses),enrollments:copy(eduEnrollments).map(e=>({...e,studentName:parties.find(p=>p.id===e.studentId)?.name||'',courseName:eduCourses.find(c=>c.id===e.courseId)?.name||'',balance:e.installments.reduce((n,i)=>n+i.amount-i.paid,0)}))}}
function svcApi(){const api=window.HesabyarServiceOrders;if(!api)throw Error('ماژول خدماتی بارگذاری نشده است.');return api}
function addWorkOrder(d){const party=parties.find(x=>x.id===d.partyId&&['customer','both'].includes(x.type));if(!party)throw Error('مشتری سفارش کار باید یکی از مشتریان ثبت‌شده باشد.');const r=svcApi().createWorkOrder(workOrders,{title:d.title,partyId:party.id,hourlyRate:money0(d.hourlyRate),fixedFee:d.fixedFee===''||d.fixedFee===undefined?0:money0(d.fixedFee)});atomicPersist({workOrders:r.orders});return r.order}
function logWorkTime(id,d){const r=svcApi().logTime(workOrders,id,{resource:d.resource,minutes:Number(digits(String(d.minutes))),date:d.date||null});atomicPersist({workOrders:r.orders});return r.order}
function addWorkMaterial(id,d){const r=svcApi().addMaterial(workOrders,id,{name:d.name,quantity:Number(digits(String(d.quantity))),unitPrice:money0(d.unitPrice),unitCost:d.unitCost===''||d.unitCost===undefined?0:money0(d.unitCost),goodsId:d.goodsId||null});atomicPersist({workOrders:r.orders});return r.order}
function setWorkOrderStatus(id,status){const r=svcApi().setStatus(workOrders,id,status);atomicPersist({workOrders:r.orders});return r.order}
function serviceGoodId(){let g=goods.find(x=>x.kind==='service'&&x.name==='خدمات و دستمزد سفارش کار'&&x.active!==false);if(!g)g=createGood({name:'خدمات و دستمزد سفارش کار',kind:'service',unit:'عدد',price:0,cost:0,taxRate:0});return g.id}
function invoiceWorkOrder(id,d={}){const order=workOrders.find(x=>x.id===id);if(!order)throw Error('سفارش کار پیدا نشد.');const marker='[wo:'+id+']';let invoice=invoices.find(x=>x.status==='posted'&&String(x.description||'').includes(marker));if(!invoice){const r=svcApi().toInvoiceLines(workOrders,id);const lines=r.lines.map(l=>({goodsId:l.goodsId||serviceGoodId(),quantity:l.quantity,unitPrice:l.unitPrice,discount:0}));invoice=postInvoice({type:'sale',date:d.date||dateNow(),partyId:order.partyId,warehouseId:d.warehouseId||warehouses[0]?.id,paid:d.paid===undefined?0:money0(d.paid),cashCode:d.cashCode||'1001',description:('سفارش کار '+order.number+' '+marker).slice(0,240),lines})}const current=workOrders.find(x=>x.id===id);if(current.status==='done'){atomicPersist({workOrders:workOrders.map(x=>x.id===id?{...x,status:'invoiced',invoiceId:invoice.id,invoiceNumber:invoice.number}:x)})}return invoice}
function workOrdersOverview(){const api=svcApi();return copy(workOrders).map(o=>({...o,partyName:parties.find(p=>p.id===o.partyId)?.name||'',bill:api.billable(o)}))}
function ctrApi(){const api=window.HesabyarContracting;if(!api)throw Error('ماژول پیمانکاری بارگذاری نشده است.');return api}
function addContract(d){const party=parties.find(x=>x.id===d.partyId&&['customer','both'].includes(x.type));if(!party)throw Error('کارفرمای قرارداد باید یکی از مشتریان ثبت‌شده باشد.');const c={...ctrApi().createContract({name:d.name,amount:money0(d.amount),advancePct:Number(digits(String(d.advancePct||0))),retentionPct:Number(digits(String(d.retentionPct||0))),taxPct:Number(digits(String(d.taxPct||0)))}),partyId:party.id,createdAt:new Date().toISOString()};atomicPersist({contracts:contracts.concat(c)});return c}
function addContractStatement(contractId,d){const c=contracts.find(x=>x.id===contractId);if(!c)throw Error('قرارداد پیدا نشد.');const r=ctrApi().createStatement(ctrStatements,c,{cumulativeProgressPct:Number(digits(String(d.cumulativeProgressPct))),date:d.date||dateNow()});atomicPersist({ctrStatements:r.statements});return r.statement}
function releaseContractRetention(contractId){const c=contracts.find(x=>x.id===contractId);if(!c)throw Error('قرارداد پیدا نشد.');const r=ctrApi().releaseRetention(ctrStatements,c);atomicPersist({ctrStatements:r.statements});return r.amount}
function contractsOverview(){const api=ctrApi();return copy(contracts).map(c=>({...c,partyName:parties.find(p=>p.id===c.partyId)?.name||'',summary:api.contractSummary(ctrStatements,c),statements:ctrStatements.filter(x=>x.contractId===c.id)}))}
function distApi(){const api=window.HesabyarDistributionRoutes;if(!api)throw Error('ماژول پخش بارگذاری نشده است.');return api}
const isoToday=()=>typeof todayIso==='function'?todayIso():new Date().toISOString().slice(0,10);
function addRoute(d){if(!employees.some(x=>x.id===d.salespersonId&&x.active!==false))throw Error('ویزیتور باید یکی از کارکنان فعال باشد.');const stops=(d.stops||[]).map(String);if(!stops.length||stops.some(id=>!parties.some(p=>p.id===id&&['customer','both'].includes(p.type))))throw Error('ایستگاه‌های مسیر باید مشتریان ثبت‌شده باشند.');const r=distApi().createRoute(routes,{name:d.name,salespersonId:d.salespersonId,weekdays:(d.weekdays||[]).map(Number),stops});atomicPersist({routes:r.routes});return r.route}
function logRouteVisit(d){if(!employees.some(x=>x.id===d.salespersonId&&x.active!==false))throw Error('ویزیتور باید یکی از کارکنان فعال باشد.');if(!parties.some(p=>p.id===d.partyId&&['customer','both'].includes(p.type)))throw Error('مشتری ویزیت معتبر نیست.');if(d.outcome==='order'){const inv=invoices.find(x=>x.id===d.invoiceId);if(!inv||inv.status!=='posted'||inv.type!=='sale'||inv.partyId!==d.partyId)throw Error('فاکتور سفارش باید فروش ثبت‌شده‌ی همین مشتری باشد.')}const r=distApi().logVisit(visits,routes,{date:d.date||isoToday(),salespersonId:d.salespersonId,partyId:d.partyId,outcome:d.outcome,invoiceId:d.invoiceId||null,note:d.note});atomicPersist({visits:r.visits});return r.visit}
function routeDayPlan(date){const day=date||isoToday(),done=new Set(visits.filter(v=>v.date===day).map(v=>v.salespersonId+'|'+v.partyId));return distApi().plannedVisits(routes,day).map(p=>({...p,partyName:parties.find(x=>x.id===p.partyId)?.name||'',salespersonName:employees.find(x=>x.id===p.salespersonId)?.name||'',routeName:routes.find(x=>x.id===p.routeId)?.name||'',done:done.has(p.salespersonId+'|'+p.partyId)}))}
function routeCoverage(from,to,salespersonId){return distApi().coverageReport(visits,routes,from,to,salespersonId||undefined)}
function routesOverview(){return {routes:copy(routes),visits:copy(visits)}}
function prodApi(){const api=window.HesabyarProductionPlanning;if(!api)throw Error('ماژول تولید پیشرفته بارگذاری نشده است.');return api}
function addWorkCenter(d){const name=String(d.name||'').trim();if(name.length<2||name.length>80)throw Error('نام مرکز کار معتبر نیست.');if(workCenters.some(x=>x.name===name))throw Error('مرکز کار تکراری است.');const minutesPerDay=Number(digits(String(d.minutesPerDay)));const workdays=(d.workdays||[]).map(Number);if(!Number.isInteger(minutesPerDay)||minutesPerDay<=0||minutesPerDay>1440)throw Error('ظرفیت روزانه (دقیقه) معتبر نیست.');if(!workdays.length||workdays.some(x=>!Number.isInteger(x)||x<0||x>6)||new Set(workdays).size!==workdays.length)throw Error('روزهای کاری معتبر نیستند.');const c={id:makeId(),name,minutesPerDay,workdays:workdays.sort()};atomicPersist({workCenters:workCenters.concat(c)});return c}
function addProdOrder(d){const center=workCenters.find(x=>x.id===d.centerId);if(!center)throw Error('مرکز کار پیدا نشد.');const minutes=Number(digits(String(d.minutes)));if(!Number.isInteger(minutes)||minutes<=0)throw Error('زمان سفارش تولید معتبر نیست.');const dueDate=String(d.dueDate||'');if(!/^\d{4}-\d{2}-\d{2}$/.test(dueDate)||Number.isNaN(Date.parse(dueDate)))throw Error('سررسید باید تاریخ میلادی (YYYY-MM-DD) باشد.');const title=String(d.title||'').trim();if(title.length<2||title.length>120)throw Error('عنوان سفارش تولید معتبر نیست.');const o={id:makeId(),title,centerId:center.id,minutes,dueDate,createdAt:new Date().toISOString()};atomicPersist({prodOrders:prodOrders.concat(o)});return o}
function productionSchedule(startDate){return prodApi().planCapacity(workCenters,prodOrders,startDate||isoToday())}
function inspectProduction(d){const p=productions.find(x=>x.id===d.batchId&&x.status==='posted');if(!p)throw Error('دستور تولید ثبت‌شده پیدا نشد.');const n=v=>Number(digits(String(v)));const r=prodApi().recordInspection(inspections,{batchId:p.id,sampleSize:n(d.sampleSize),defects:n(d.defects),maxDefectPct:d.maxDefectPct===undefined||d.maxDefectPct===''?undefined:n(d.maxDefectPct),inspector:d.inspector});const scrapQty=d.scrapQty===undefined||d.scrapQty===''?0:n(d.scrapQty),plannedQty=d.plannedQty===undefined||d.plannedQty===''?Number(p.quantity):n(d.plannedQty);if(!Number.isFinite(scrapQty)||scrapQty<0||!Number.isFinite(plannedQty)||plannedQty<=0)throw Error('مقدار برنامه یا ضایعات معتبر نیست.');const row={...r.inspection,plannedQty,scrapQty};atomicPersist({inspections:[...inspections,row]});return row}
function productionYield(tolerancePct){const batches=inspections.map(i=>{const p=productions.find(x=>x.id===i.batchId);return p?{id:p.id,plannedQty:i.plannedQty,producedQty:Number(p.quantity),scrapQty:i.scrapQty}:null}).filter(Boolean);const rep=prodApi().yieldReport(batches,inspections,tolerancePct);return {...rep,rows:rep.rows.map(r=>({...r,number:productions.find(p=>p.id===r.batchId)?.number||''}))}}
function moduleVouchersApi(){const api=window.HesabyarModuleVouchers;if(!api)throw Error('ماژول سند ماژول‌ها بارگذاری نشده است.');return api}
function moduleIsoDate(v){const raw=String(v||'');if(/^\d{4}-\d{2}-\d{2}$/.test(raw)&&raw.slice(0,4)>='1700')return raw;const iso=toIso(raw);return iso&&validDate(iso)?iso:isoToday()}
function postedModuleAmount(source,sourceId,prefix){return journalEntries.filter(v=>v&&v.posting&&v.posting.source===source&&v.posting.sourceId===sourceId&&String(v.posting.operationId).startsWith(prefix)).reduce((n,v)=>n+(v.lines||[]).reduce((m,l)=>m+Number(l.debit||0),0),0)}
function moduleVoucherPlan(){const mv=moduleVouchersApi(),plan=[],add=(source,sourceId,operationId,occurredOn,voucher)=>plan.push({request:mv.toPostingRequest(voucher,{operationId,source,sourceId,occurredOn})});
 for(const sh of shifts)if(sh.status==='closed'&&Number.isSafeInteger(sh.variance)&&sh.variance!==0)add('retail-shift',sh.id,'variance',moduleIsoDate(String(sh.closedAt).slice(0,10)),mv.shiftVarianceVoucher(sh.variance,{cash:sh.cashCode||'1001'}));
 for(const st of ctrStatements){const date=moduleIsoDate(st.date);add('contract-statement',st.id,'statement',date,mv.progressStatementVoucher(st));if(st.retentionReleased)add('contract-statement',st.id,'retention-release',date,mv.retentionReleaseVoucher(st.cumulativeRetention))}
 for(const e of eduEnrollments){const date=isoToday(),paid=e.installments.reduce((n,i)=>n+i.paid,0);if(e.total>0)add('tuition',e.id,'enrollment',date,mv.tuitionEnrollmentVoucher(e.total));const posted=postedModuleAmount('tuition',e.id,'pay:'),delta=paid-posted;if(delta>0){const log=e.payments||[];if(log.length&&log.reduce((n,p)=>n+p.amount,0)===paid){let acc=0;for(const p of log){acc+=p.amount;if(acc>posted)add('tuition',e.id,'pay:'+acc,p.date,mv.tuitionPaymentVoucher(Math.min(p.amount,acc-posted)))}}else add('tuition',e.id,'pay:'+paid,date,mv.tuitionPaymentVoucher(delta))}if(e.status==='cancelled'&&e.total>0)add('tuition',e.id,'cancel',date,mv.tuitionCancellationVoucher(e.total,paid))}
 return plan}
function apparelApi(){const a=window.HesabyarApparelVariants;if(!a)throw Error('ماژول تنوع کالا بارگذاری نشده است.');return a}
function createApparelVariants(d){const a=apparelApi(),rows=a.expand(d),names=new Set(goods.map(x=>x.name.toLocaleLowerCase()));for(const r of rows)if(names.has(r.name.toLocaleLowerCase()))throw Error('کالایی با این نام قبلاً ثبت شده است: '+r.name);const codes=rows.map(r=>normalizeBarcode(r.code)).filter(Boolean);for(const c of codes)if(goods.some(x=>normalizeBarcode(x.code)===c))throw Error('این کد قبلاً ثبت شده است: '+c);const created=[];try{for(const r of rows)created.push(createGood({name:r.name,code:r.code,category:r.category,kind:'goods',role:'finished',unit:'عدد',price:d.price,cost:d.cost||0,taxRate:d.taxRate||0,initialQty:d.initialQty||0,minStock:d.minStock||0,warehouseId:d.warehouseId}))}catch(e){throw Error('فقط '+created.length+' از '+rows.length+' تنوع ساخته شد: '+e.message)}return created}
function apparelBases(){return apparelApi().bases(goods)}
function apparelMatrix(base){return apparelApi().matrix(base,goods,id=>stockBalance(id))}
function serialItems(goodsId,query){const q=String(query||'').trim().toLocaleLowerCase();return serials.filter(x=>(!goodsId||x.goodsId===goodsId)&&(!q||String(x.serialNumber).toLocaleLowerCase().includes(q))).slice(0,200).map(x=>({goodsId:x.goodsId,goodsName:goods.find(g=>g.id===x.goodsId)?.name||'—',serialNumber:x.serialNumber,status:x.status||'in_stock',warehouse:warehouses.find(w=>w.id===x.warehouseId)?.name||'—',history:copy(x.history||[])}))}
function businessKpiSnapshot(todayIso){const day=/^\d{4}-\d{2}-\d{2}$/.test(String(todayIso))?String(todayIso):isoToday(),month=day.slice(0,7);const net=x=>x.type==='sale'?x.total:x.type==='sale_return'?-x.total:0;const posted=invoices.filter(x=>x.status==='posted');const sales=(pred)=>posted.filter(pred).reduce((n,x)=>n+net(x),0);let production=null;try{const sch=productionSchedule(day);production={scheduled:sch.plan.length,late:sch.lateCount,unscheduled:sch.unscheduled.length}}catch{}return {salesToday:sales(x=>x.date===day),salesMonth:sales(x=>String(x.date).startsWith(month)),invoicesToday:posted.filter(x=>x.date===day&&x.type==='sale').length,receivable:partyBalances().reduce((n,x)=>n+x.receivable,0),production}}
async function postSalesCommission(rules,range,opts={}){const posting=window.HesabyarFinancialPosting;if(!posting||typeof posting.post!=='function')throw Error('سرویس ثبت مالی بارگذاری نشده است.');const rep=salesCommissionReport(rules,range).filter(r=>r.commission>0&&(!opts.salespersonId||r.salespersonId===opts.salespersonId));if(!rep.length)return {posted:0,alreadyPosted:0,conflicts:0};if(!range||!range.from||!range.to)throw Error('بازه‌ی پورسانت باید مشخص باشد.');atomicPersist({chartAccounts:ensureChart()});const mv=moduleVouchersApi(),out={posted:0,alreadyPosted:0,conflicts:0};for(const r of rep){const req=mv.toPostingRequest(mv.commissionVoucher(r.commission),{operationId:'commission:'+range.from+':'+range.to,source:'sales-commission',sourceId:r.salespersonId,occurredOn:moduleIsoDate(range.to)});const missing=mv.missingAccounts(chartAccounts,{lines:req.lines});if(missing.length)throw Error('حساب‌های لازم در کدینگ نیست: '+missing.join('، '));const x=await posting.post(req);if(x.status==='posted')out.posted++;else if(x.status==='already_posted')out.alreadyPosted++;else out.conflicts++}return out}
async function syncModuleVouchers(){const posting=window.HesabyarFinancialPosting;if(!posting||typeof posting.post!=='function')throw Error('سرویس ثبت مالی بارگذاری نشده است.');const plan=moduleVoucherPlan();if(!plan.length)return {posted:0,alreadyPosted:0,conflicts:0};atomicPersist({chartAccounts:ensureChart()});const mv=moduleVouchersApi(),result={posted:0,alreadyPosted:0,conflicts:0};for(const item of plan){const missing=mv.missingAccounts(chartAccounts,{lines:item.request.lines});if(missing.length)throw Error('حساب‌های لازم در کدینگ نیست: '+missing.join('، '));const r=await posting.post(item.request);if(r.status==='posted')result.posted++;else if(r.status==='already_posted')result.alreadyPosted++;else result.conflicts++}return result}
/* بستن شیفت از هر پنل (از جمله پنل کافه و رستوران): شیفت بسته و ذخیره می‌شود و سپس سند کسری/اضافه صندوق همان لحظه ثبت می‌شود.
   اگر ثبت سند شکست بخورد شیفت بسته می‌ماند و خطا برگردانده می‌شود؛ همگام‌سازی بعدی ماژول‌ها (idempotent) سند را ثبت می‌کند. */
async function closeCashShiftAndPost(id,d){const shift=closeCashShift(id,d);await window.HesabyarVault?.flush?.();let voucher=null,voucherError='';if(shift.variance){try{voucher=await syncModuleVouchers();if(voucher.conflicts)voucherError='سند اختلاف صندوق با سند قبلی تعارض دارد.'}catch(err){voucherError=err&&err.message||'ثبت سند اختلاف صندوق انجام نشد.'}}return {...shift,voucher,voucherError}}
async function afterModuleChange(){try{const r=await syncModuleVouchers();if(r.conflicts)notify('برخی اسناد ماژول‌ها با اسناد قبلی تعارض دارند.',true)}catch(err){notify('ثبت سند حسابداری ماژول انجام نشد: '+(err.message||''),true)}}
function clinicApi(){const api=window.HesabyarClinic;if(!api)throw Error('ماژول نوبت‌دهی بارگذاری نشده است.');return api}
function addClinicProvider(d){const n=v=>Number(digits(String(v)));const r=clinicApi().createProvider(clinicProviders,{name:d.name,specialty:d.specialty,slotMinutes:n(d.slotMinutes),weekdays:(d.weekdays||[]).map(Number),startTime:d.startTime,endTime:d.endTime,visitFee:money0(d.visitFee)});atomicPersist({clinicProviders:r.providers});return r.provider}
function clinicFreeSlots(providerId,date){return clinicApi().freeSlots(clinicProviders,clinicAppointments,providerId,date)}
function bookClinicAppointment(d){if(!parties.some(p=>p.id===d.patientPartyId&&['customer','both'].includes(p.type)))throw Error('بیمار باید یکی از مشتریان ثبت‌شده باشد.');const r=clinicApi().book(clinicAppointments,clinicProviders,{providerId:d.providerId,patientPartyId:d.patientPartyId,date:d.date,time:d.time,fee:d.fee===undefined||d.fee===''?undefined:money0(d.fee)});atomicPersist({clinicAppointments:r.appointments});return r.appointment}
function setClinicAppointmentStatus(id,status){const r=clinicApi().setStatus(clinicAppointments,id,status);atomicPersist({clinicAppointments:r.appointments});return r.appointment}
function clinicServiceGoodId(){let g=goods.find(x=>x.kind==='service'&&x.name==='ویزیت و خدمات درمانی'&&x.active!==false);if(!g)g=createGood({name:'ویزیت و خدمات درمانی',kind:'service',unit:'عدد',price:0,cost:0,taxRate:0});return g.id}
function invoiceClinicAppointment(id,d={}){const a=clinicAppointments.find(x=>x.id===id);if(!a)throw Error('نوبت پیدا نشد.');const marker='[ap:'+id+']';let invoice=invoices.find(x=>x.status==='posted'&&String(x.description||'').includes(marker));if(!invoice){const r=clinicApi().toInvoiceLine(clinicAppointments,clinicProviders,id);invoice=postInvoice({type:'sale',date:d.date||dateNow(),partyId:r.partyId,warehouseId:d.warehouseId||warehouses[0]?.id,paid:d.paid===undefined?0:money0(d.paid),cashCode:d.cashCode||'1001',description:('ویزیت '+marker).slice(0,240),lines:[{goodsId:clinicServiceGoodId(),quantity:1,unitPrice:r.line.unitPrice,discount:0}]})}const current=clinicAppointments.find(x=>x.id===id);if(!current.invoiced)atomicPersist({clinicAppointments:clinicAppointments.map(x=>x.id===id?{...x,invoiced:true,invoiceId:invoice.id,invoiceNumber:invoice.number}:x)});return invoice}
function clinicOverview(from,to){const api=clinicApi();return {providers:copy(clinicProviders),appointments:copy(clinicAppointments).map(a=>({...a,patientName:parties.find(p=>p.id===a.patientPartyId)?.name||'',providerName:clinicProviders.find(p=>p.id===a.providerId)?.name||''})),stats:from&&to?clinicProviders.map(p=>({providerId:p.id,name:p.name,...api.providerStats(clinicAppointments,p.id,from,to)})):[]}}
window.HesabyarBusiness={createApparelVariants,apparelBases,apparelMatrix,serialItems,businessKpiSnapshot,salesCommissionRules,saveSalesCommissionRule,postSalesCommission,restaurantProcurementSnapshot:()=>{const supplierRows=parties.filter(x=>['supplier','both'].includes(x.type)),goodsRows=goods.filter(x=>x.kind==='goods'&&x.active!==false),warehouseRows=warehouses.filter(x=>x.active!==false);return {suppliers:copy(supplierRows),supplierBalances:copy(partyBalances().filter(x=>['supplier','both'].includes(x.party?.type)).map(x=>({id:x.party.id,name:x.party.name,receivable:x.receivable,payable:x.payable}))),goods:copy(goodsRows),warehouses:copy(warehouseRows),purchaseInvoices:copy(invoices.filter(x=>x.type==='purchase'&&x.status==='posted')),stockLevels:goodsRows.flatMap(g=>warehouseRows.map(w=>{const quantity=stockBalance(g.id,w.id),minStock=Number(g.minStock||0);return {goodsId:g.id,goodsName:g.name,unit:g.unit||'عدد',warehouseId:w.id,warehouseName:w.name,quantity,minStock,reorderNeeded:minStock>0&&quantity<=minStock}}))} },postRestaurantPurchaseDurable:d=>{if(!d||d.type!=='purchase')throw Error('فقط فاکتور خرید از این مسیر مجاز است.');return postInvoiceDurable(d)},addClinicProvider,clinicFreeSlots,bookClinicAppointment,setClinicAppointmentStatus,invoiceClinicAppointment,clinicOverview,syncModuleVouchers,moduleVoucherPlan,addWorkCenter,addProdOrder,productionSchedule,inspectProduction,productionYield,addRoute,logRouteVisit,routeDayPlan,routeCoverage,routesOverview,addContract,addContractStatement,releaseContractRetention,contractsOverview,addWorkOrder,logWorkTime,addWorkMaterial,setWorkOrderStatus,invoiceWorkOrder,workOrdersOverview,addCourse,enrollStudent,payTuition,cancelTuition,eduOverview,addAttendance,requestEmployeeLeave,cancelEmployeeLeave,hrOverview,hrLeaves:()=>copy(leaves),addLead,moveLead,followUpLead,crmOverview,crmLeads:()=>copy(leads),salesCommissionReport,openCashShift,closeCashShift,closeCashShiftAndPost,currentShiftReport,cashShifts:()=>copy(shifts),refreshFromVault:refreshBusinessStateFromVault,refresh:render,saveBusinessDraft,getBusinessDraft,listBusinessDrafts,markBusinessDraftCommitted,postInvoiceFromSharedDraft,postQuickSaleFromSharedDraft,createBranch,migrateChequePayableAccount,migrateBusinessVatAccount,getRecoveryStatus,verifyRecoveryAfterRestore,commitExternalVoucher,postInvoiceDurable,quickSaleDurable,settleInvoiceDurable,settleInstallmentDurable,postPayrollDurable,runProductionDurable,transferStockDurable,adjustStockDurable,registerChequeDurable,transitionChequeDurable,parseBankStatementCsv,priceFor,quickSale,serialInventory,serialHistory,findGoodByCode,createCostCenter,createProject,normalizeDimensions,dimensionSummary,createParty,createGood,createWarehouse,createBranch,createEmployee,postPayroll,postInvoice,scheduleInstallments,settleInstallment,settleInvoice,createRecipe,runProduction,transferStock,adjustStock,createBankAccount,importBankStatement,reconcileBankStatement,bankReconciliationSummary,bankReconciliationCandidates,matchBankStatementRow,bankReconciliationAuditLog,exportBankReconciliationAuditCsv,cashFlowSummary,registerCheque,transitionCheque,stockBalance,partyBalances,exportCsv};
try{migrateBusinessVatAccount()}catch(error){console.error('Business VAT account migration failed; financial posting is blocked until the chart conflict is resolved.',error)}
try{migrateChequePayableAccount()}catch(error){console.error('Cheque payable account migration failed; cheque posting is blocked until the chart conflict is resolved.',error)}

/* Restaurant service workflow: menu/recipes, dining tables, order rounds, kitchen tickets, bill adjustments, split settlement and reports.
   Domain rules live in restaurant-core.js; this block owns restaurant storage and posts through the shared sales, stock and ledger core. */
(function(){
'use strict';
const RC=()=>{let c=window.HesabyarRestaurantCore;if(!c&&typeof module!=='undefined'&&module.exports&&typeof require==='function'){try{c=require('./restaurant-core.js')}catch{}}if(!c)throw Error('ماژول رستوران (restaurant-core.js) بارگذاری نشده است.');return c};
const OPS=()=>{let c=window.HesabyarRestaurantOps;if(!c&&typeof module!=='undefined'&&module.exports&&typeof require==='function'){try{c=require('./restaurant-ops.js')}catch{}}if(!c)throw Error('ماژول عملیات رستوران (restaurant-ops.js) بارگذاری نشده است.');return c};
const KEY={tables:'hesabyar_restaurant_tables_v1',orders:'hesabyar_restaurant_orders_v1',tickets:'hesabyar_restaurant_kitchen_tickets_v1',audit:'hesabyar_restaurant_audit_v1',menu:'hesabyar_restaurant_menu_v1',reservations:'hesabyar_restaurant_reservations_v1',waste:'hesabyar_restaurant_waste_v1',tips:'hesabyar_restaurant_tips_v1',zones:'hesabyar_restaurant_zones_v1',stations:'hesabyar_restaurant_stations_v1',promos:'hesabyar_restaurant_promos_v1',loyalty:'hesabyar_restaurant_loyalty_v1',par:'hesabyar_restaurant_par_v1',staff:'hesabyar_restaurant_staff_v1',loyaltyRules:'hesabyar_restaurant_loyalty_rules_v1',dispatches:'hesabyar_restaurant_dispatches_v1',settings:'hesabyar_restaurant_settings_v1',combos:'hesabyar_restaurant_combos_v1',counts:'hesabyar_restaurant_stock_counts_v1',giftCards:'hesabyar_restaurant_gift_cards_v1',deposits:'hesabyar_restaurant_deposits_v1',selfOrders:'hesabyar_restaurant_self_orders_v1',eod:'hesabyar_restaurant_eod_v1'};
const NAMES=Object.keys(KEY);
const read=(k)=>{try{const v=JSON.parse(localStorage.getItem(k)||'[]');return Array.isArray(v)?v:[]}catch{return []}};
const write=(k,v)=>localStorage.setItem(k,JSON.stringify(v));
const state={};for(const n of NAMES)state[n]=read(KEY[n]);
let restaurantStateAhead=false;
const reloadState=()=>{for(const n of NAMES)state[n]=read(KEY[n]);restaurantStateAhead=false};
/* وقتی حافظه رستوران از نسخه پایدار تازه‌تر تب دیگر (فقط‌خواندنی) پر شده ولی داده محلی و مبنای مخزن این تب هنوز قدیمی است، نوشتن ممنوع است تا هیچ داده‌ای روی مبنای کهنه ذخیره یا بازنویسی نشود. */
let restaurantDurableQueue=Promise.resolve(),restaurantDurablePending=0,restaurantAtomicWrite=false;
const assertWritable=()=>{if(restaurantStateAhead)throw Error('داده‌های رستوران در تب یا دستگاه دیگری تغییر کرده است؛ ابتدا صفحه رستوران را باز کن یا «تازه‌خوانی» را بزن، سپس دوباره ثبت کن.');if(restaurantDurablePending>0&&!restaurantAtomicWrite)throw Error('یک عملیات پایدار رستوران در حال ثبت است؛ پس از پایان آن دوباره تلاش کن.')};
const id=()=>Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,10);
const clean=(v,n)=>String(v??'').trim().slice(0,n);
const nowIso=()=>new Date().toISOString();
const restaurantPosStable=value=>{if(Array.isArray(value))return value.map(restaurantPosStable);if(value&&typeof value==='object'){const out={};for(const key of Object.keys(value).sort())if(value[key]!==undefined&&typeof value[key]!=='function')out[key]=restaurantPosStable(value[key]);return out}return value};
const restaurantPosFingerprint=value=>JSON.stringify(restaurantPosStable(value));
function restaurantPosRequestId(value){if(value===undefined||value===null||value==='')return '';const id=String(value).trim();if(!id||id.length>128)throw Error('شناسه ارسال صندوق باید بین ۱ تا ۱۲۸ نویسه باشد.');return id}
function restaurantPosPrior(order,requestId,kind,fingerprint){
 if(!requestId)return null;
 const rows=Array.isArray(order.posRequests)?order.posRequests:[];
 const prior=rows.find(x=>x&&x.id===requestId);
 if(!prior)return null;
 if(prior.kind!==kind||prior.fingerprint!==fingerprint)throw Error('شناسه ارسال صندوق قبلاً با اطلاعات متفاوت استفاده شده است؛ درخواست جدید رد شد.');
 return prior;
}
const snapshotState=()=>JSON.parse(JSON.stringify(state));
const persist=(next)=>{assertWritable();const before=Object.fromEntries(Object.values(KEY).map(k=>[k,localStorage.getItem(k)])),memory=snapshotState();try{for(const n of NAMES)if(next[n])state[n]=next[n];for(const n of NAMES)write(KEY[n],state[n]);if(!restaurantAtomicWrite){const flush=window.HesabyarVault?.flush;if(typeof flush==='function')Promise.resolve(flush()).catch(()=>{})}}catch(e){for(const k of Object.values(KEY)){const v=before[k];if(v===null)localStorage.removeItem(k);else localStorage.setItem(k,v)}Object.assign(state,memory);throw e}};
async function persistDurable(next){
 assertWritable();
 const execute=async()=>{
  const keys=Object.values(KEY),before=keys.map(k=>localStorage.getItem(k)),memory=snapshotState();
  try{
   for(const n of NAMES)if(next[n])state[n]=next[n];
   for(const n of NAMES)write(KEY[n],state[n]);
   const flush=window.HesabyarVault?.flush;if(typeof flush==='function')await flush();
  }catch(error){
   Object.assign(state,memory);
   const failures=[];
   for(let i=keys.length-1;i>=0;i--){try{if(before[i]===null)localStorage.removeItem(keys[i]);else localStorage.setItem(keys[i],before[i])}catch(rollbackError){failures.push(keys[i]);console.error('Restaurant durable rollback failed for '+keys[i],rollbackError)}}
   if(!failures.length){try{const flush=window.HesabyarVault?.flush;if(typeof flush==='function')await flush()}catch(rollbackError){failures.push('vault.flush.rollback');console.error('Restaurant rollback vault flush failed.',rollbackError)}}
   if(failures.length){window.__hesabyarRecoveryRequired=true;try{localStorage.setItem('hesabyar_business_recovery_required_v1',JSON.stringify({version:1,required:true,createdAt:new Date().toISOString(),message:String(error&&error.message||error).slice(0,300),failedKeys:failures}))}catch(markerError){console.error('Could not persist restaurant recovery marker.',markerError)}const failure=new Error('ذخیره پایدار سفارش رستوران یا بازگردانی آن ناموفق بود؛ ثبت مالی تا بازیابی نسخه پشتیبان متوقف شد.');failure.code='HESABYAR_RECOVERY_REQUIRED';failure.cause=error;failure.rollbackFailures=failures;throw failure}
   throw error;
  }
 };
 restaurantDurablePending++;
 const pending=restaurantDurableQueue.then(execute,execute);restaurantDurableQueue=pending.catch(()=>{});pending.then(()=>{restaurantDurablePending--},()=>{restaurantDurablePending--});return pending;
}
async function runRestaurantDurableTransaction(work){
 if(typeof work!=='function')throw Error('عملیات پایدار رستوران معتبر نیست.');
 const execute=async()=>{
  const keys=Object.values(KEY),before=keys.map(k=>localStorage.getItem(k)),memory=snapshotState();
  try{
   restaurantAtomicWrite=true;
   const result=await work();
   restaurantAtomicWrite=false;
   const flush=window.HesabyarVault?.flush;if(typeof flush==='function')await flush();
   return result;
  }catch(error){
   restaurantAtomicWrite=false;
   Object.assign(state,memory);
   const failures=[];
   for(let i=keys.length-1;i>=0;i--){try{if(before[i]===null)localStorage.removeItem(keys[i]);else localStorage.setItem(keys[i],before[i])}catch(rollbackError){failures.push(keys[i]);console.error('Restaurant POS transaction rollback failed for '+keys[i],rollbackError)}}
   if(!failures.length){try{const flush=window.HesabyarVault?.flush;if(typeof flush==='function')await flush()}catch(rollbackError){failures.push('vault.flush.rollback');console.error('Restaurant POS rollback flush failed.',rollbackError)}}
   if(failures.length){
    window.__hesabyarRecoveryRequired=true;
    try{localStorage.setItem('hesabyar_business_recovery_required_v1',JSON.stringify({version:1,required:true,createdAt:new Date().toISOString(),message:String(error&&error.message||error).slice(0,300),failedKeys:failures}))}catch(markerError){console.error('Could not persist restaurant POS recovery marker.',markerError)}
    const failure=new Error('ذخیره پایدار سفارش یا بازگردانی آن ناموفق بود؛ ثبت عملیات تا بازیابی نسخه پشتیبان متوقف شد.');failure.code='HESABYAR_RECOVERY_REQUIRED';failure.cause=error;failure.rollbackFailures=failures;throw failure;
   }
   throw error;
  }
 };
 restaurantDurablePending++;
 const pending=restaurantDurableQueue.then(execute,execute);restaurantDurableQueue=pending.catch(()=>{});
 pending.then(()=>{restaurantDurablePending--},()=>{restaurantDurablePending--});
 return pending;
}
/* ---------- تازه‌خوانی پس‌زمینه بین تب‌ها ---------- */
let restaurantBackgroundChain=Promise.resolve();
const restaurantUiHooks={isBusy:()=>false};
/**
 * وقتی صفحه رستوران بسته است، با اعلان ذخیره از تب دیگر، کلیدهای رستوران به‌صورت سبک و فقط‌خواندنی از آخرین نسخه پایدار
 * مخزن (readLatestKeys) در حافظه بارگذاری می‌شوند تا API، KDS و گزارش‌ها داده کهنه نبینند. داده محلی و مبنای compare-and-set
 * این تب دست نمی‌خورد (تب کهنه همچنان در نوشتن مستقیم به تعارض می‌خورد)؛ تا تازه‌خوانی کامل (باز شدن صفحه، دکمه تازه‌خوانی
 * یا refreshFromVault) نوشتن رستوران با پیام روشن رد می‌شود. اگر تغییر ذخیره‌نشده یا عملیات در جریان باشد کاری انجام نمی‌شود.
 */
function refreshRestaurantInBackground(){
 const run=async()=>{
  const vault=window.HesabyarVault,api=window.HesabyarBusiness;
  if(restaurantDurablePending>0||restaurantUiHooks.isBusy()||vault?.dirty)return {refreshed:false,reason:'busy'};
  if(typeof vault?.readLatestKeys!=='function')return {refreshed:false,reason:'unsupported'};
  const latest=await vault.readLatestKeys(Object.values(KEY));
  if(!latest)return {refreshed:false,reason:'current'};
  if(restaurantDurablePending>0||restaurantUiHooks.isBusy()||vault.dirty)return {refreshed:false,reason:'busy'};
  const parsed={};for(const n of NAMES){let v=[];try{v=JSON.parse(latest[KEY[n]]||'[]')}catch{v=[]}parsed[n]=Array.isArray(v)?v:[]}
  for(const n of NAMES)state[n]=parsed[n];
  restaurantStateAhead=true;
  return {refreshed:true,ahead:true};
 };
 const pending=restaurantBackgroundChain.then(run,run);restaurantBackgroundChain=pending.catch(()=>{});return pending;
}
/* هر رویداد حسابرسی کاربر فعلی رستوران (در صورت ورود با PIN) را ثبت می‌کند: چه کسی، چه کاری، چه زمانی. */
const event=(action,entityId,details={})=>{const a=typeof currentActor==='function'?currentActor():null;return {id:id(),action,entityId,details,actor:a?{id:a.id,name:a.name,role:a.roles[0]}:null,createdAt:nowIso()}};
const coversOf=v=>{if(v===undefined||v===null||v==='')return null;const n=Number(String(v).replace(/[۰-۹]/g,d=>'۰۱۲۳۴۵۶۷۸۹'.indexOf(d)));if(!Number.isSafeInteger(n)||n<1||n>500)throw Error('تعداد نفرات باید عدد صحیح ۱ تا ۵۰۰ باشد.');return n};
const findOrder=(orderId)=>{const order=state.orders.find(x=>x.id===orderId);if(!order)throw Error('سفارش پیدا نشد.');return order};
const menuGood=(goodsId)=>goods.find(g=>g.id===goodsId&&g.active!==false&&g.kind==='goods')||null;
const replaceOrder=(order)=>state.orders.map(x=>x.id===order.id?order:x);
const qtyFmt=n=>new Intl.NumberFormat('fa-IR',{maximumFractionDigits:3}).format(Number(n)||0);
const SERVICE_GOODS={charge:'حق سرویس رستوران',delivery:'هزینه ارسال رستوران'};
const serviceGood=(kind)=>goods.find(x=>x.kind==='service'&&x.name===SERVICE_GOODS[kind]&&x.active!==false)||null;
const billRates=()=>({serviceTaxRate:Number(serviceGood('charge')?.taxRate||0),deliveryTaxRate:Number(serviceGood('delivery')?.taxRate||0)});
function ensureServiceGood(kind){const existing=serviceGood(kind);if(existing)return existing.id;return createGood({name:SERVICE_GOODS[kind],kind:'service',unit:'خدمت',price:0,cost:0,taxRate:0,category:'رستوران'}).id}
function restaurantBill(orderId){return RC().computeBill(findOrder(orderId),billRates())}

/* ---------- منو و دستور تهیه ---------- */
function validateMenuLink(goodsId,recipeId){const good=menuGood(goodsId);if(!good)throw Error('قلم منو باید کالای فعال انبارپذیر باشد.');let recipe=null;if(recipeId){recipe=recipes.find(r=>r.id===recipeId);if(!recipe)throw Error('دستور تهیه انتخاب‌شده پیدا نشد.');if(recipe.outputGoodId!==good.id)throw Error('دستور تهیه به این قلم منو تعلق ندارد.')}return {good,recipe}}
const menuRow=goodsId=>state.menu.find(m=>m.goodsId===goodsId)||null;
const stockGoodExists=gid=>goods.some(g=>g.id===gid&&g.kind==='goods'&&g.active!==false);
function linkRestaurantMenuItem(d){const {good,recipe}=validateMenuLink(String(d.goodsId||''),d.recipeId?String(d.recipeId):null);const existing=state.menu.find(m=>m.goodsId===good.id);const modifiers=d.modifiers!==undefined?OPS().normalizeMenuModifiers(d.modifiers,stockGoodExists):(existing?.modifiers||[]);const row={...(existing||{id:id(),createdAt:nowIso()}),goodsId:good.id,recipeId:recipe?.id||null,category:clean(d.category,60)||existing?.category||'منو',active:d.active!==false,available:d.available===undefined?existing?.available!==false:d.available!==false,modifiers,updatedAt:nowIso()};persist({menu:existing?state.menu.map(m=>m.id===existing.id?row:m):[...state.menu,row],audit:[...state.audit,event(existing?'menu.item.updated':'menu.item.linked',row.id,{goodsId:good.id,recipeId:row.recipeId})]});return {...row}}
async function createRestaurantMenuItem(d){
 assertWritable();
 const C=RC(),name=clean(d.name,120),price=C.toMoney(d.price,'قیمت قلم منو'),category=clean(d.category,60)||'منو',modifiers=OPS().normalizeMenuModifiers(d.modifiers||[],stockGoodExists);
 const ingredients=(Array.isArray(d.ingredients)?d.ingredients:[]).filter(x=>x&&x.goodsId);
 if(name.length<2)throw Error('نام قلم منو معتبر نیست.');
 const created=await runDurableBusinessTransaction(()=>{const good=createGood({name,kind:'goods',role:'finished',unit:clean(d.unit,20)||'عدد',price,cost:0,taxRate:Number(d.taxRate||0),category});let recipe=null;if(ingredients.length)recipe=createRecipe({name:'دستور تهیه '+name,outputGoodId:good.id,outputQuantity:d.outputQuantity||1,inputs:ingredients.map(x=>({goodsId:String(x.goodsId),quantity:x.quantity}))});return {good:copy(good),recipe:recipe?copy(recipe):null}});
 const row={id:id(),goodsId:created.good.id,recipeId:created.recipe?.id||null,category,active:true,available:true,modifiers,createdAt:nowIso(),updatedAt:nowIso()};
 await persistDurable({menu:[...state.menu,row],audit:[...state.audit,event('menu.item.created',row.id,{goodsId:row.goodsId,recipeId:row.recipeId,name})]});
 return {...row,good:created.good,recipe:created.recipe};
}
function restaurantMenu(){return state.menu.map(m=>{const good=goods.find(g=>g.id===m.goodsId),recipe=m.recipeId?recipes.find(r=>r.id===m.recipeId):null;return {...copy(m),available:m.available!==false,modifiers:copy(m.modifiers||[]),name:good?.name||'',price:good?.price||0,taxRate:good?.taxRate||0,recipe:recipe?{id:recipe.id,name:recipe.name,outputQuantity:recipe.outputQuantity,inputs:copy(recipe.inputs)}:null}})}
function setRestaurantMenuAvailability(goodsId,available,reason){const row=menuRow(String(goodsId||''));if(!row)throw Error('قلم منو پیدا نشد؛ ابتدا کالا را به منو پیوند بده.');const next={...row,available:available!==false,unavailableReason:available===false?clean(reason,120):'',updatedAt:nowIso()};persist({menu:state.menu.map(m=>m.id===row.id?next:m),audit:[...state.audit,event(available===false?'menu.item.86':'menu.item.available',row.id,{goodsId:row.goodsId,reason:next.unavailableReason})]});return copy(next)}
function setRestaurantMenuModifiers(goodsId,modifiers){const row=menuRow(String(goodsId||''));if(!row)throw Error('قلم منو پیدا نشد؛ ابتدا کالا را به منو پیوند بده.');const next={...row,modifiers:OPS().normalizeMenuModifiers(modifiers||[],stockGoodExists),updatedAt:nowIso()};persist({menu:state.menu.map(m=>m.id===row.id?next:m),audit:[...state.audit,event('menu.item.modifiers',row.id,{goodsId:row.goodsId,count:next.modifiers.length})]});return copy(next)}
/** ورودی قلم سفارش: کنترل موجود بودن (۸۶) و جایگزینی افزودنی‌ها با تعریف منو (قیمت و مصرف از منو، نه از ورودی). */
function resolveOrderLineInput(x){const good=menuGood(x&&x.goodsId),row=menuRow(x&&x.goodsId);OPS().assertOrderable(row,good?.name);assertScheduled(row,good?.name);const ids=Array.isArray(x.modifierIds)?x.modifierIds:[];const out={...x,modifierItems:ids.length?OPS().resolveModifierSelection(row,ids):[]};delete out.modifierIds;return out}
function validWaiter(waiterId){if(!waiterId)return null;const e=employees.find(x=>x.id===String(waiterId)&&x.active!==false);if(!e)throw Error('پیشخدمت انتخاب‌شده در فهرست کارکنان فعال نیست.');if(e.restaurantRole&&!['waiter','manager'].includes(e.restaurantRole))throw Error('فقط پیشخدمت یا مدیر می‌تواند به سفارش تخصیص داده شود.');return e}

/* ---------- سفارش، دور، آشپزخانه ---------- */
function openRestaurantOrder(d){
 assertRestaurantPermission('order_create','new-order');
 d={...d,lines:Array.isArray(d.lines)?expandComboInputs(d.lines):d.lines};
 const requestId=restaurantPosRequestId(d.requestId),requestFingerprint=restaurantPosFingerprint({serviceType:d.serviceType,tableId:d.tableId,warehouseId:d.warehouseId,partyId:d.partyId,customerName:d.customerName,waiterId:d.waiterId,reservationId:d.reservationId,covers:d.covers,notes:d.notes,delivery:d.delivery,deliveryFee:d.deliveryFee,discount:d.discount,serviceChargePercent:d.serviceChargePercent,lines:d.lines});
 if(requestId){for(const priorOrder of state.orders){const prior=restaurantPosPrior(priorOrder,requestId,'open',requestFingerprint);if(prior)return copy(priorOrder)}}
 const C=RC(),api=window.HesabyarBusiness,serviceType=d.serviceType,warehouseId=String(d.warehouseId||'');
 if(!['dine_in','takeaway','delivery','counter'].includes(serviceType))throw Error('نوع سرویس سفارش معتبر نیست.');
 if(serviceType!=='dine_in'&&d.tableId)throw Error('سفارش بیرون‌بر یا ارسالی میز ندارد؛ میز را خالی بگذار.');
 const table=serviceType==='dine_in'&&d.tableId?state.tables.find(x=>x.id===d.tableId&&x.active!==false):null;
 if(serviceType==='dine_in'&&(!table||table.status!=='available'))throw Error('میز انتخاب‌شده آزاد یا معتبر نیست.');
 if(!api||!warehouseId)throw Error('ماژول فروش یا انبار سفارش آماده نیست.');
 if(!warehouses.some(x=>x.id===warehouseId&&x.active!==false))throw Error('انبار انتخاب‌شده برای سفارش معتبر نیست.');
 const partyId=d.partyId?String(d.partyId):api._restaurantWalkInParty();
 if(!parties.some(x=>x.id===partyId&&['customer','both'].includes(x.type)))throw Error('طرف حساب سفارش باید مشتری معتبر باشد.');
 const allowEmpty=d.allowEmpty===true&&serviceType==='dine_in';
 if(!Array.isArray(d.lines)||(!d.lines.length&&!allowEmpty))throw Error('سفارش باید حداقل یک قلم داشته باشد.');
 const at=atOf(d.at),pricingAudit=[];
 const lines=d.lines.map(x=>decorateNewLine(C.makeLine(resolveOrderLineInput(x),menuGood(x.goodsId),1,id),x,at,pricingAudit,'new-order'));
 const waiter=validWaiter(d.waiterId);
 const customerName=clean(d.customerName,120);let delivery=null;
 if(serviceType==='delivery'){if(customerName.length<2)throw Error('نام گیرنده سفارش ارسالی را وارد کن.');delivery=C.normalizeDelivery(d.delivery||d)}
 const row={id:id(),number:'R-'+String(state.orders.length+1).padStart(6,'0'),tableId:table?.id||null,tableName:table?.name||null,serviceType,warehouseId,partyId,customerName,waiterId:waiter?.id||null,waiterName:waiter?.name||'',reservationId:d.reservationId?String(d.reservationId):null,covers:coversOf(d.covers),notes:clean(d.notes,500),delivery,deliveryFee:serviceType==='delivery'?C.toMoney(d.deliveryFee||0,'هزینه ارسال'):0,discount:C.normalizeDiscount(d.discount),serviceChargePercent:C.percentToBasisPoints(d.serviceChargePercent||0,'درصد حق سرویس')/100,lines,round:1,status:'open',invoiceId:null,posRequests:requestId?[{id:requestId,kind:'open',fingerprint:requestFingerprint,lineIndexes:lines.map((_,i)=>i),round:1,sentTicketIds:[],createdAt:nowIso()}]:[],createdAt:nowIso(),updatedAt:nowIso()};
 if(PLUS().QUEUE_TYPES.includes(serviceType)){const rq=d._reservedQueue;if(rq&&rq.date&&Number.isSafeInteger(rq.number)&&rq.number>0&&!state.orders.some(o=>o.queueDate===rq.date&&o.queueNumber===rq.number)){row.queueDate=rq.date;row.queueNumber=rq.number}else{row.queueDate=businessDateIso(d.date);row.queueNumber=PLUS().nextQueueNumber(queueHolders(),row.queueDate)}}
 C.computeBill(row,billRates());
 const next={orders:[...state.orders,row],tables:table?state.tables.map(x=>x.id===table.id?{...x,status:'occupied'}:x):state.tables,audit:[...state.audit,event('order.opened',row.id,{number:row.number,serviceType,tableId:row.tableId,waiterId:row.waiterId,reservationId:row.reservationId,queueNumber:row.queueNumber||null}),...pricingAudit.map(e=>({...e,entityId:row.id}))]};
 if(typeof d._beforePersist==='function')d._beforePersist(next,row);
 persist(next);
 return copy(row);
}
function findRestaurantPosOrder(requestIdValue){const requestId=restaurantPosRequestId(requestIdValue);if(!requestId)return null;const order=state.orders.find(row=>(Array.isArray(row.posRequests)?row.posRequests:[]).some(x=>x&&x.id===requestId));return order?copy(order):null}
function sendRestaurantOrderToKitchen(orderId,requestIdValue){
 assertRestaurantPermission('order_send',orderId);
 const C=RC(),order=findOrder(orderId),requestId=restaurantPosRequestId(requestIdValue);
 let request=null;
 if(requestId){const stored=(order.posRequests||[]).find(x=>x&&x.id===requestId);if(!stored)throw Error('شناسه ارسال صندوق برای این سفارش ثبت نشده است.');request=restaurantPosPrior(order,requestId,stored.kind,stored.fingerprint);if(request.sentTicketIds?.length){const priorTickets=state.tickets.filter(t=>request.sentTicketIds.includes(t.id));if(priorTickets.length!==request.sentTicketIds.length)throw Error('سوابق تیکت ارسال‌شده ناقص است؛ سفارش را دستی بررسی کن.');return copy(priorTickets)}}
 if(order.invoiceId||!['open','sent_to_kitchen','preparing','ready','served','exception'].includes(order.status))throw Error('فقط سفارش باز به آشپزخانه ارسال می‌شود.');
 const scopedOrder=request?{...order,lines:order.lines.map((line,index)=>request.lineIndexes.includes(index)?line:{...line,hold:true})}:order;
 if(!C.unsentLineIndexes(scopedOrder,state.tickets).length)throw Error('فقط سفارش باز یا اقلام ارسال‌نشده به آشپزخانه ارسال می‌شود؛ همه اقلام این سفارش قبلاً ارسال شده‌اند.');
 const now=nowIso(),created=C.ticketsForUnsent(scopedOrder,state.tickets,id,now,{stationOf:stationOfLine}),nextTickets=[...state.tickets,...created],sent=new Set(created.map(t=>t.lineIndex));
 const updated={...order,lines:order.lines.map((x,i)=>sent.has(i)?{...x,status:'queued',sentAt:now}:x),posRequests:request?order.posRequests.map(x=>x.id===requestId?{...x,sentTicketIds:created.map(t=>t.id),sentAt:now}:x):order.posRequests,updatedAt:now};updated.status=C.deriveOrderStatus(updated,nextTickets);
 persist({orders:replaceOrder(updated),tickets:nextTickets,audit:[...state.audit,event('order.sent_to_kitchen',orderId,{ticketCount:created.length,round:created[0].round,requestId:requestId||null})]});
 return copy(created);
}
async function submitRestaurantPosDurable(plan,requestIdValue){
 const requestId=restaurantPosRequestId(requestIdValue);
 return runRestaurantDurableTransaction(()=>{
  if(!plan||!['open','add'].includes(plan.mode))throw Error('نوع ثبت صندوق معتبر نیست.');
  let order;
  if(plan.mode==='add')order=addRestaurantOrderItems(plan.orderId,plan.lines,{requestId});
  else order=openRestaurantOrder({...plan.request,requestId});
  const tickets=sendRestaurantOrderToKitchen(order.id,requestId);
  return {order,tickets,mode:plan.mode};
 });
}
async function updateKitchenTicket(ticketId,status){
 return runKitchenTicketTransaction(async()=>{
  assertRestaurantPermission('kitchen_update',ticketId,{status});
  const C=RC();
  if(!['preparing','ready','served','cancelled'].includes(status))throw Error('وضعیت تیکت آشپزخانه معتبر نیست.');
  const ticket=state.tickets.find(x=>x.id===ticketId);if(!ticket)throw Error('تیکت آشپزخانه پیدا نشد.');
  const allowed={queued:['preparing','cancelled'],preparing:['ready','cancelled'],ready:['served'],served:[],cancelled:[]};
  if(!allowed[ticket.status].includes(status))throw Error('انتقال وضعیت تیکت مجاز نیست.');
  const order=findOrder(ticket.orderId);if(kitchenClosed(order))throw Error('سفارش این تیکت بسته شده است.');
  if(status==='cancelled'&&kitchenOpenAfterPay(order))throw Error('این سفارش پیش از آماده‌شدن پرداخت شده است؛ برای لغو قلم، برگشت فروش (استرداد) ثبت کن.');
  const now=nowIso(),next=state.tickets.map(x=>x.id===ticketId?{...x,status,updatedAt:now}:x);
  const updated=withKitchenLines(order,next,now);
  persist({tickets:next,orders:replaceOrder(updated),audit:[...state.audit,event('kitchen.ticket.'+status,ticket.orderId,{ticketId})]});
  return copy(next.find(x=>x.id===ticketId));
 });
}
/** تیکت لغوشده (غیر ابطالی) پس از تعیین‌تکلیف دوباره به صف آشپزخانه برمی‌گردد. */
async function requeueKitchenTicket(ticketId){
 return runKitchenTicketTransaction(async()=>{
  assertRestaurantPermission('kitchen_update',ticketId,{action:'requeue'});
  const C=RC(),ticket=state.tickets.find(x=>x.id===ticketId);
  if(!ticket||ticket.status!=='cancelled'||ticket.voided)throw Error('فقط تیکت لغوشده قابل بازگردانی است.');
  const order=findOrder(ticket.orderId);
  if(order.invoiceId||order.status!=='exception')throw Error('سفارش در وضعیت نیازمند تعیین‌تکلیف نیست.');
  if(C.lineState(order.lines[ticket.lineIndex]||{})==='void')throw Error('قلم ابطال‌شده به آشپزخانه بازنمی‌گردد.');
  const now=nowIso(),next=state.tickets.map(x=>x.id===ticketId?{...x,status:'queued',requeuedAt:now,updatedAt:now}:x);
  const updated={...order,lines:order.lines.map((line,index)=>index===ticket.lineIndex?{...line,status:'queued'}:line),updatedAt:now};
  const derived=C.deriveOrderStatus(updated,next);updated.status=derived==='sent_to_kitchen'?'preparing':derived;
  persist({tickets:next,orders:replaceOrder(updated),audit:[...state.audit,event('kitchen.ticket.requeued',order.id,{ticketId})]});
  return copy(next.find(x=>x.id===ticketId));
 });
}
/** نمایشگر آشپزخانه (بازطراحی فاز ۴): جابه‌جایی گروهی تیکت‌ها در یک ذخیره و بازگردانی آخرین اقدام.
 * ترتیب مجاز همان updateKitchenTicket است (در صف → در حال آماده‌سازی → آماده → تحویل‌شده) و پرش رو به جلو از مسیر همان مراحل می‌گذرد؛
 * تیکت لغوشده یا سفارش بسته جابه‌جا نمی‌شود. بازگردانی فقط یک قدم برعکسِ همان تغییرها را می‌پذیرد و فقط وقتی تیکت هنوز در وضعیت ثبت‌شده باشد. */
const KITCHEN_FLOW=['queued','preparing','ready','served'];
/* POS and KDS share one durable queue. The callback runs only after earlier POS
 * commits have flushed, so KDS validates against the committed in-memory snapshot. */
function runKitchenTicketTransaction(work){
 return runRestaurantDurableTransaction(work);
}
async function applyKitchenTicketChanges(changes,action,meta={}){
 const C=RC(),now=nowIso(),operationId=String(meta.operationId||id()),undoOf=meta.undoOf?String(meta.undoOf):null;let next=state.tickets.slice();const touched=new Set();
 for(const ch of changes){const i=next.findIndex(x=>x.id===ch.id);if(i<0)throw Error('تیکت آشپزخانه پیدا نشد.');next[i]={...next[i],status:ch.to,updatedAt:now};touched.add(next[i].orderId)}
 let orders=state.orders.slice();
 for(const orderId of touched){const order=findOrder(orderId);const updated=withKitchenLines(order,next,now);orders=orders.map(o=>o.id===updated.id?updated:o)}
 const audit=[...state.audit,...[...touched].map(orderId=>event(action,orderId,{operationId,undoOf,changes:changes.filter(ch=>next.find(t=>t.id===ch.id).orderId===orderId).map(ch=>({ticketId:ch.id,from:ch.from,to:ch.to}))}))];
 persist({tickets:next,orders,audit});
 return {operationId,changes:copy(changes),action,undoOf};
}
async function bumpRestaurantKitchenTickets(ticketIds,target){
 return runKitchenTicketTransaction(async()=>{
  if(!['preparing','ready','served'].includes(target))throw Error('وضعیت مقصد آشپزخانه معتبر نیست.');
  const ids=[...new Set((Array.isArray(ticketIds)?ticketIds:[ticketIds]).map(String))];if(!ids.length)throw Error('تیکتی برای جابه‌جایی انتخاب نشده است.');
  const to=KITCHEN_FLOW.indexOf(target),changes=[];
  for(const id of ids){
   const ticket=state.tickets.find(x=>x.id===id);if(!ticket)throw Error('تیکت آشپزخانه پیدا نشد.');
   const order=findOrder(ticket.orderId);if(kitchenClosed(order))throw Error('سفارش این تیکت بسته شده است.');
   const from=KITCHEN_FLOW.indexOf(ticket.status);if(from<0)throw Error('تیکت لغوشده را نمی‌توان جابه‌جا کرد.');
   if(from>=to)continue;
   if(target==='served'&&ticket.status!=='ready')throw Error('فقط تیکت آماده تحویل داده می‌شود.');
   changes.push({id,from:ticket.status,to:target});
  }
  if(!changes.length)return {operationId:null,changes:[],action:'kitchen.tickets.bump'};
  return await applyKitchenTicketChanges(changes,'kitchen.tickets.bump',{operationId:id()});
 });
}
async function undoRestaurantKitchenBump(input){
 return runKitchenTicketTransaction(async()=>{
  const list=Array.isArray(input?.changes)?input.changes:(Array.isArray(input)?input:[]),operationId=Array.isArray(input)?'':String(input?.operationId||'').trim();
  if(!list.length)throw Error('اقدامی برای بازگردانی نیست.');
  if(!operationId||operationId.length>128)throw Error('شناسه بازگردانی معتبر نیست.');
  const bumpEvents=state.audit.filter(e=>e&&e.action==='kitchen.tickets.bump'&&e.details?.operationId===operationId);
  if(!bumpEvents.length)throw Error('آخرین اقدام واقعی آشپزخانه برای بازگردانی پیدا نشد.');
  if(state.audit.some(e=>e&&e.action==='kitchen.tickets.undo'&&e.details?.undoOf===operationId))throw Error('این اقدام آشپزخانه قبلاً بازگردانی شده است.');
  const now=Date.now(),expected=new Map();
  for(const entry of bumpEvents){
   const at=Date.parse(entry.createdAt);if(!Number.isFinite(at)||now-at>120000||at>now+5000)throw Error('مهلت دو دقیقه‌ای بازگردانی این اقدام به پایان رسیده است.');
   const orderId=String(entry.entityId||''),latest=state.audit.slice().reverse().find(e=>e&&e.entityId===orderId&&String(e.action||'').startsWith('kitchen.'));
   if(!orderId||!latest||latest.id!==entry.id)throw Error('وضعیت این تیکت پس از آن اقدام تغییر کرده است؛ بازگردانی ممکن نیست.');
   const rows=entry.details?.changes;if(!Array.isArray(rows)||!rows.length)throw Error('سوابق اقدام آشپزخانه معتبر نیست.');
   for(const row of rows){const ticketId=String(row.ticketId||'');if(!ticketId||expected.has(ticketId))throw Error('سوابق تیکت‌های اقدام تکراری یا نامعتبر است.');expected.set(ticketId,{id:ticketId,from:String(row.from||''),to:String(row.to||''),orderId})}
  }
  if(list.length!==expected.size)throw Error('بازگردانی باید دقیقاً همه تیکت‌های آخرین اقدام را شامل شود.');
  const seen=new Set(),back=[];
  for(const ch of list){
   const ticketId=String(ch&&ch.id||''),from=String(ch&&ch.from||''),to=String(ch&&ch.to||''),record=expected.get(ticketId);
   if(!record||seen.has(ticketId)||record.from!==from||record.to!==to||KITCHEN_FLOW.indexOf(from)<0||KITCHEN_FLOW.indexOf(to)<=KITCHEN_FLOW.indexOf(from))throw Error('اطلاعات بازگردانی با آخرین اقدام ثبت‌شده همخوانی ندارد.');
   seen.add(ticketId);
   const ticket=state.tickets.find(x=>x.id===ticketId);if(!ticket)throw Error('تیکت آشپزخانه پیدا نشد.');
   if(ticket.orderId!==record.orderId||ticket.status!==to)throw Error('وضعیت این تیکت پس از آن اقدام تغییر کرده است؛ بازگردانی ممکن نیست.');
   const order=findOrder(ticket.orderId);if(kitchenClosed(order))throw Error('سفارش این تیکت بسته شده است.');
   back.push({id:ticketId,from:to,to:from});
  }
  const result=await applyKitchenTicketChanges(back,'kitchen.tickets.undo',{operationId:id(),undoOf:operationId});
  return {...result,undoOf:operationId,undone:true};
 });
}
function recordRestaurantPrint(kind,ref){if(!['order','invoice','kot','bill'].includes(kind))throw Error('نوع چاپ معتبر نیست.');const entry=event('print.'+kind,String(ref||''),{printedAt:nowIso()});persist({audit:[...state.audit,entry]});return copy(entry)}
function addRestaurantOrderItems(orderId,lines,opts={}){
 assertRestaurantPermission('order_edit',orderId);
 const C=RC(),order=findOrder(orderId);
 const inputs=expandComboInputs(Array.isArray(lines)?lines:[]),requestId=restaurantPosRequestId(opts.requestId),requestFingerprint=restaurantPosFingerprint({orderId:String(orderId),lines:inputs});
 if(requestId){for(const owner of state.orders){const used=(owner.posRequests||[]).find(x=>x&&x.id===requestId);if(used&&owner.id!==order.id)throw Error('شناسه ارسال صندوق قبلاً برای سفارش دیگری استفاده شده است.');}}
 const prior=restaurantPosPrior(order,requestId,'add',requestFingerprint);if(prior)return copy(order);
 const at=atOf(inputs[0]&&inputs[0].at),pricingAudit=[];
 const updated={...C.addRound(order,inputs.map(resolveOrderLineInput),menuGood,id),updatedAt:nowIso()};
 updated.lines=updated.lines.map((l,i)=>i<order.lines.length?l:decorateNewLine(l,inputs[i-order.lines.length]||{},at,pricingAudit,orderId));
 updated.status=C.deriveOrderStatus(updated,state.tickets);C.computeBill(updated,billRates());
 const firstIndex=order.lines.length,requestRecord=requestId?{id:requestId,kind:'add',fingerprint:requestFingerprint,lineIndexes:updated.lines.map((_,i)=>i).filter(i=>i>=firstIndex),round:updated.round,sentTicketIds:[],createdAt:nowIso()}:null;
 const next={orders:replaceOrder(requestRecord?{...updated,posRequests:[...(Array.isArray(updated.posRequests)?updated.posRequests:[]),requestRecord]}:updated),audit:[...state.audit,event('order.round.added',orderId,{round:updated.round,lineCount:inputs.length,requestId:requestId||null}),...pricingAudit]};
 if(typeof opts._beforePersist==='function')opts._beforePersist(next,updated);
 persist(next);
 return copy(updated);
}
function voidRestaurantOrderLine(orderId,lineIndex,d={}){
 const C=RC(),order=findOrder(orderId),index=Number(lineIndex),mode=d.mode==='comp'?'comp':'void',now=nowIso();
 assertRestaurantPermission(mode,orderId,{lineIndex:index,goodsId:order.lines[index]?.goodsId});
 const changed=C.voidLine(order,index,mode,d.reason,now),ticketBefore=state.tickets.find(t=>t.orderId===orderId&&t.lineIndex===index);
 if(mode==='void'&&ticketBefore&&['preparing','ready'].includes(ticketBefore.status))changed.lines[index]={...changed.lines[index],preparedBeforeVoid:true,ticketStatusAtVoid:ticketBefore.status};
 const line=changed.lines[index];
 const nextTickets=mode==='void'?state.tickets.map(t=>t.orderId===orderId&&t.lineIndex===index&&['queued','preparing','ready'].includes(t.status)?{...t,status:'cancelled',voided:true,updatedAt:now}:t):state.tickets;
 const updated={...changed,updatedAt:now};updated.status=C.deriveOrderStatus(updated,nextTickets);
 persist({orders:replaceOrder(updated),tickets:nextTickets,audit:[...state.audit,event('order.line.'+mode,orderId,{lineIndex:index,goodsId:line.goodsId,name:line.name,quantity:line.quantity,value:Math.round(line.quantity*line.unitPrice)-(line.discount||0),reason:line.voidReason,preparedBeforeVoid:!!line.preparedBeforeVoid})]});
 return copy(updated);
}
function setRestaurantBillAdjustments(orderId,d={}){return adjustRestaurantBill(orderId,d,null)}
/** approver فقط از applyRestaurantDiscountWithPin می‌آید که PIN مدیر را همان لحظه بررسی کرده است؛ نشست کاربر فعلی تغییر نمی‌کند. */
function adjustRestaurantBill(orderId,d,approver){
 const C=RC(),order=findOrder(orderId);if(order.invoiceId||!['open','sent_to_kitchen','preparing','ready','served','exception'].includes(order.status))throw Error('صورت‌حساب این سفارش بسته شده است.');
 const discount=C.normalizeDiscount({type:d.discountType||'none',value:d.discountValue});
 const keepPromo=order.promo&&order.discount&&discount.type===order.discount.type&&Number(discount.value)===Number(order.discount.value);
 if(discount.type!=='none'&&!keepPromo&&!(order.discount&&discount.type===order.discount.type&&Number(discount.value)===Number(order.discount.value))){if(!approver)assertRestaurantPermission('discount',orderId,{discount})}
 if(d.deliveryFee!==undefined&&Number(d.deliveryFee)!==Number(order.deliveryFee||0))assertRestaurantPermission('bill_adjust',orderId,{deliveryFee:d.deliveryFee});
 const updated={...order,promo:keepPromo?order.promo:null,discount,serviceChargePercent:C.percentToBasisPoints(d.serviceChargePercent||0,'درصد حق سرویس')/100,deliveryFee:order.serviceType==='delivery'?C.toMoney(d.deliveryFee===undefined?order.deliveryFee||0:d.deliveryFee,'هزینه ارسال'):0,discountReason:clean(d.reason,240),updatedAt:nowIso()};
 if(order.serviceType!=='delivery'&&d.deliveryFee&&Number(d.deliveryFee)>0)throw Error('هزینه ارسال فقط برای سفارش ارسالی مجاز است.');
 const bill=C.computeBill(updated,billRates());
 persist({orders:replaceOrder(updated),audit:[...state.audit,event('order.bill.adjusted',orderId,{discount,serviceChargePercent:updated.serviceChargePercent,deliveryFee:updated.deliveryFee,total:bill.total,reason:updated.discountReason,...(approver?{approvedBy:approver.id,approvedByName:approver.name}:{})})]});
 return bill;
}
function setRestaurantDeliveryInfo(orderId,d={}){
 assertRestaurantPermission('delivery_manage',orderId);
 const C=RC(),order=findOrder(orderId);if(order.serviceType!=='delivery')throw Error('این سفارش ارسالی نیست.');if(order.invoiceId||['settled','cancelled','merged'].includes(order.status))throw Error('سفارش بسته شده است.');
 const delivery=C.normalizeDelivery({phone:d.phone??order.delivery?.phone,address:d.address??order.delivery?.address,courier:d.courier??order.delivery?.courier});const customerName=d.customerName!==undefined?clean(d.customerName,120):order.customerName;if(customerName.length<2)throw Error('نام گیرنده سفارش ارسالی را وارد کن.');
 const updated={...order,customerName,delivery,updatedAt:nowIso()};
 persist({orders:replaceOrder(updated),audit:[...state.audit,event('order.delivery.updated',orderId,{courier:delivery.courier})]});return copy(updated);
}
function transferRestaurantOrder(orderId,toTableId){
 assertRestaurantPermission('order_transfer',orderId,{toTableId});
 const C=RC(),order=findOrder(orderId),target=state.tables.find(x=>x.id===toTableId);C.transferCheck(order,target);
 const now=nowIso(),updated={...order,tableId:target.id,tableName:target.name,updatedAt:now};
 persist({orders:replaceOrder(updated),tables:state.tables.map(x=>x.id===order.tableId?{...x,status:'available'}:x.id===target.id?{...x,status:'occupied'}:x),tickets:state.tickets.map(t=>t.orderId===orderId?{...t,tableName:target.name}:t),audit:[...state.audit,event('order.table.transferred',orderId,{from:order.tableId,to:target.id})]});
 return copy(updated);
}
function mergeRestaurantOrders(targetOrderId,sourceOrderId){
 assertRestaurantPermission('order_transfer',targetOrderId,{sourceOrderId});
 const C=RC(),target=findOrder(targetOrderId),source=findOrder(sourceOrderId),now=nowIso(),r=C.mergeOrders(target,source,state.tickets,now);
 persist({orders:state.orders.map(x=>x.id===target.id?r.target:x.id===source.id?r.source:x),tickets:r.tickets,tables:state.tables.map(x=>x.id===source.tableId?{...x,status:'available'}:x),audit:[...state.audit,event('order.merged',target.id,{sourceOrderId:source.id,sourceNumber:source.number,movedLines:source.lines.length})]});
 return copy(r.target);
}
function cancelRestaurantOrder(orderId,reason){
 assertRestaurantPermission('order_cancel',orderId);
 const order=findOrder(orderId),sent=state.tickets.some(t=>t.orderId===orderId),allVoid=order.lines.every(x=>x.state==='void');
 if(order.invoiceId||!(order.status==='open'&&!sent||allVoid&&['open','sent_to_kitchen','preparing','ready','served','exception'].includes(order.status)))throw Error('پس از ارسال به آشپزخانه، حذف سفارش مجاز نیست؛ گردش ابطال و برگشت باید جداگانه ثبت شود.');
 const updated={...order,status:'cancelled',cancelReason:clean(reason,240),updatedAt:nowIso()};
 persist({orders:replaceOrder(updated),tables:order.tableId?state.tables.map(x=>x.id===order.tableId?{...x,status:'available'}:x):state.tables,audit:[...state.audit,event('order.cancelled',orderId,{reason:updated.cancelReason})]});
 return copy(updated);
}
function createDiningTable(d){assertRestaurantPermission('table_manage','new-table');const name=clean(d.name,40),area=clean(d.area||'سالن',60),seats=Number(d.seats||2);if(name.length<1||!Number.isSafeInteger(seats)||seats<1||seats>100)throw Error('نام یا ظرفیت میز معتبر نیست.');if(state.tables.some(x=>x.name.toLocaleLowerCase()===name.toLocaleLowerCase()&&x.area===area))throw Error('این میز در این بخش قبلاً تعریف شده است.');const row={id:id(),name,area,seats,status:'available',active:true,createdAt:nowIso()};persist({tables:[...state.tables,row],audit:[...state.audit,event('table.created',row.id,{name,area,seats})]});return {...row}}

/* ---------- موجودی، مصرف مواد اولیه و تسویه ---------- */
function restaurantStockCheck(orderId){
 const C=RC(),order=findOrder(orderId),plan=C.planRecipeConsumption(order.lines,state.menu,recipes);
 const names=Object.fromEntries(goods.map(g=>[g.id,g.name]));
 const lines=order.lines.map(x=>({...x,kind:goods.find(g=>g.id===x.goodsId)?.kind}));
 return {plan,shortages:C.stockShortages(lines,plan,gid=>stockBalance(gid,order.warehouseId),names)};
}
/** مصرف مواد اولیه به بهای میانگین موزون و ورود کالای آماده به همان بها؛ باید داخل تراکنش پایدار فروش اجرا شود. */
function consumeRestaurantRecipes(order,plan,isoDate,opts={}){
 if(stock.some(x=>x.restaurantOrderId===order.id&&x.type==='restaurant-recipe-consumption')){if(opts.allowExisting)return {foodCost:0,directCost:0,rows:0,skipped:true};throw Error('مواد اولیه این سفارش قبلاً مصرف شده است؛ برای جلوگیری از مصرف دوباره، ثبت متوقف شد.')}
 const warehouse=warehouses.find(w=>w.id===order.warehouseId);if(!warehouse)throw Error('انبار سفارش معتبر نیست.');
 let next=stock.slice();const rows=[],accounts={};let total=0,directCost=0;const reference='REST-'+order.number;
 for(const req of plan){
  const output=goods.find(g=>g.id===req.goodsId&&g.kind==='goods');if(!output)throw Error('قلم منوی «'+req.name+'» دیگر موجود نیست.');
  let reqCost=0;
  for(const input of req.inputs){
   const g=goods.find(x=>x.id===input.goodsId&&x.kind==='goods');if(!g)throw Error('ماده اولیه «'+(input.name||input.goodsId)+'» حذف یا غیرفعال شده است.');
   const before=stockCarryingValue(g.id,warehouse.id,next),unitCost=averageUnitCost(g.id,warehouse.id,next);
   const row={id:makeId(),goodsId:g.id,warehouseId:warehouse.id,quantity:-input.quantity,unitCost,type:'restaurant-recipe-consumption',date:isoDate,reference,note:(req.direct?'مصرف افزودنی · ':'مصرف دستور تهیه · ')+req.name,restaurantOrderId:order.id,menuGoodsId:req.goodsId};if(req.direct)row.direct=true;
   next=applyStockMovement(next,row);
   const cost=Math.round(before)-Math.round(stockCarryingValue(g.id,warehouse.id,next));
   reqCost+=cost;const account=g.stockAccount||'1301';accounts[account]=(accounts[account]||0)-cost;rows.push(row);
  }
  if(req.direct){accounts['5102']=(accounts['5102']||0)+reqCost;directCost+=reqCost;continue}
  const out={id:makeId(),goodsId:output.id,warehouseId:warehouse.id,quantity:req.quantity,unitCost:reqCost/req.quantity,type:'restaurant-recipe-output',date:isoDate,reference,note:'آماده‌سازی سفارش · '+req.name,restaurantOrderId:order.id};
  next=applyStockMovement(next,out);rows.push(out);
  const account=output.stockAccount||'1302';accounts[account]=(accounts[account]||0)+reqCost;total+=reqCost;
 }
 if(!Number.isSafeInteger(total)||!Number.isSafeInteger(directCost))throw Error('بهای مواد مصرفی از محدوده عدد صحیح امن خارج است.');
 const lines=Object.entries(accounts).filter(([,v])=>v!==0).map(([accountCode,v])=>v>0?{accountCode,debit:v}:{accountCode,credit:-v});
 const voucher=lines.length>=2?makeVoucher({voucherId:'biz-restrec-'+order.id,date:isoDate,description:'مصرف مواد اولیه سفارش '+order.number,lines,sourceKey:'business:restaurant-recipe:'+order.id,branchId:warehouse.branchId||null}):null;
 atomicPersist({stock:[...stock,...rows],voucher});
 return {foodCost:total,directCost,rows:rows.length};
}
function invoiceFoodCost(invoiceId){const voucher=(typeof journalEntries!=='undefined'&&Array.isArray(journalEntries)?journalEntries:[]).find(x=>x.sourceKey==='business:invoice:'+invoiceId);return voucher?voucher.lines.filter(l=>String(l.accountCode)==='5102').reduce((n,l)=>n+Number(l.debit||0)-Number(l.credit||0),0):0}
function invoicePayments(invoice){const later=payments.filter(p=>p.invoiceId===invoice.id),laterSum=later.reduce((n,p)=>n+p.amount,0),initial=invoice.paid-laterSum,out=[];if(initial>0)out.push({cashCode:invoice.cashCode||'1001',amount:initial});for(const p of later)out.push({cashCode:p.cashCode,amount:p.amount});return out}
/* ---------- باشگاه مشتریان: یک دفتر امتیاز، یک قاعده، سند IFRS 15 ---------- */
const LOY=()=>{let c=window.HesabyarRestaurantLoyalty;if(!c&&typeof module!=='undefined'&&module.exports&&typeof require==='function'){try{c=require('./restaurant-loyalty.js')}catch{}}if(!c)throw Error('ماژول باشگاه مشتریان (restaurant-loyalty.js) بارگذاری نشده است.');return c};
const loyaltyRules=()=>LOY().rulesOf(state.loyaltyRules[0]);
const loyaltyMember=partyId=>!!partyId&&partyId!==walkInId();
const LOYALTY_SK={earn:invoiceId=>'business:restaurant-loyalty-earn:'+invoiceId,redeem:orderId=>'business:restaurant-loyalty-redeem:'+orderId,reverse:(invoiceId,refundId)=>'business:restaurant-loyalty-reverse:'+invoiceId+':'+refundId,restore:(orderId,refundId)=>'business:restaurant-loyalty-restore:'+orderId+':'+refundId,expire:(partyId,asOf)=>'business:restaurant-loyalty-expire:'+partyId+':'+asOf};
const loyaltyVoucherValue=sourceKey=>{const v=journalEntries.find(x=>x.sourceKey===sourceKey);return v?Number(v.lines.find(l=>Number(l.debit)>0)?.debit||0):null};
const mergeLoyalty=entries=>{const ids=new Set(state.loyalty.map(x=>x.id));return [...state.loyalty,...entries.filter(e=>e&&!ids.has(e.id))]};
/**
 * سند حسابداری امتیاز (IFRS 15: امتیاز تعهد عملکردی جداگانه است). کسب: ارزش امتیاز از درآمد به تعهد منتقل می‌شود
 * (۴۰۱۲ بدهکار / ۲۳۰۵ بستانکار). استفاده یا برگشت: تعهد به روش میانگین آزاد و به درآمد برمی‌گردد (۲۳۰۵ بدهکار / ۴۰۱۲ بستانکار).
 * بازگشت امتیاز استفاده‌شده پس از برگشت فاکتور (restore) عکس استفاده است: ۴۰۱۲ بدهکار / ۲۳۰۵ بستانکار.
 * انقضا (expire): تعهد آزاد و درآمد امتیاز منقضی‌شده (breakage) شناسایی می‌شود: ۲۳۰۵ بدهکار / ۴۰۱۳ بستانکار.
 * با sourceKey یکتا تکرارناپذیر است؛ در تراکنش پایدار جداگانه پس از فاکتور ثبت می‌شود و در بازیابی دوباره ساخته می‌شود.
 */
async function postLoyaltyVoucher(sourceKey,kind,value,isoDate,description){
 if(!(Number(value)>0))return null;
 if(journalEntries.some(v=>v.sourceKey===sourceKey))return sourceKey;
 await runDurableBusinessTransaction(()=>{
  if(journalEntries.some(v=>v.sourceKey===sourceKey))return sourceKey;
  const chart=stagedRestaurantChart(kind==='expire'?['loyalty','loyaltyAdj','loyaltyBreakage']:['loyalty','loyaltyAdj']);
  const lines=kind==='earn'||kind==='restore'?[{accountCode:'4012',debit:value},{accountCode:'2305',credit:value}]:kind==='expire'?[{accountCode:'2305',debit:value},{accountCode:'4013',credit:value}]:[{accountCode:'2305',debit:value},{accountCode:'4012',credit:value}];
  const next={voucher:makeVoucher({voucherId:'biz-restloy-'+sourceKey.split(':').slice(1).join('-'),date:isoDate,description:String(description||'').slice(0,240),lines,sourceKey})};
  if(chart)next.chartAccounts=chart;atomicPersist(next);return sourceKey;
 });
 return sourceKey;
}
/** پیش‌نمایش امتیاز یک فاکتور (بدون ذخیره). */
function awardRestaurantLoyalty(invoice){
 if(!invoice||!String(invoice.number||'').startsWith('REST-')||!loyaltyMember(invoice.partyId)||!LOY().eligible(invoice))return {ledger:copy(state.loyalty),entry:null,replay:false,notEligible:true};
 return LOY().award(state.loyalty,invoice,loyaltyRules());
}
/** امتیاز تسویه: ابتدا استفاده از امتیاز سفارش (اگر هست)، سپس کسب امتیاز روی فاکتور کاملاً تسویه‌شده؛ سند هر کدام پیش از ردیف دفتر ثبت می‌شود. */
async function loyaltyForInvoice(order,invoice,opts={}){
 const L=LOY(),entries=[],iso=String(invoice.date||'');let ledger=state.loyalty;
 const rd=order&&order.loyaltyRedeem;
 if(opts.redeem!==false&&rd&&rd.points>0){
  const r=L.redeem(ledger,{orderId:order.id,orderNumber:order.number,invoiceId:invoice.id,partyId:rd.partyId||order.partyId,points:rd.points,discount:rd.value,date:iso});
  let entry=r.entry;
  if(!r.replay){const sk=LOYALTY_SK.redeem(order.id),posted=loyaltyVoucherValue(sk);if(posted!==null)entry={...entry,value:-posted};else await postLoyaltyVoucher(sk,'release',-entry.value,iso,'استفاده از امتیاز باشگاه · سفارش '+order.number);entry={...entry,voucherSourceKey:sk};entries.push(entry);ledger=[...ledger,entry]}
 }
 if(String(invoice.number||'').startsWith('REST-')&&loyaltyMember(invoice.partyId)&&L.eligible(invoice)){
  const a=L.award(ledger,invoice,loyaltyRules());
  if(a.entry&&!a.replay){let entry=a.entry;const sk=LOYALTY_SK.earn(invoice.id),posted=loyaltyVoucherValue(sk);if(posted!==null)entry={...entry,value:posted};else await postLoyaltyVoucher(sk,'earn',entry.value,iso,'کسب امتیاز باشگاه · فاکتور '+invoice.number);entry={...entry,voucherSourceKey:entry.value>0?sk:null,orderId:order?.id||null};entries.push(entry);ledger=[...ledger,entry]}
 }
 return entries;
}
const loyaltyAudit=(entries,extra={})=>entries.map(e=>event(({earn:'loyalty.points.earned',redeem:'loyalty.points.redeemed',restore:'loyalty.points.restored',expire:'loyalty.points.expired'})[e.kind]||'loyalty.points.reversed',e.invoiceId||e.orderId||e.partyId||'',{partyId:e.partyId,points:e.points,value:e.value,...extra}));
/** کسب امتیاز برای فاکتوری که بعداً (پس از تسویه نسیه/اقساط) کامل پرداخت شده است. */
async function awardRestaurantLoyaltyDurable(invoice){
 if(!invoice||!String(invoice.number||'').startsWith('REST-'))return null;
 const entries=await loyaltyForInvoice(null,invoice,{redeem:false});
 if(!entries.length)return null;
 await persistDurable({loyalty:mergeLoyalty(entries),audit:[...state.audit,...loyaltyAudit(entries)]});
 return copy(entries[0]);
}
function restaurantLoyaltyOverview(){const cfg=loyaltyRules(),L=LOY(),iso=cfg.expiryMonths>0?businessDateIso():null;const due=iso?[...new Set(state.loyalty.map(x=>x.partyId).filter(Boolean))].reduce((n,p)=>n+L.expiringPoints(state.loyalty,p,iso,cfg.expiryMonths),0):0;return {...L.summary(state.loyalty),rules:cfg,expiringDue:due,ledger:copy(state.loyalty)}}
function loyaltyRulesRow(input){assertRestaurantPermission('promo_manage','loyalty');const d={...(input||{})};if(d.earnEveryToman===undefined&&d.earnPer!==undefined)d.earnEveryToman=d.earnPer;delete d.earnPer;return {id:'loyalty',...LOY().normalizeRules({...loyaltyRules(),...d}),updatedAt:nowIso()}}
async function setRestaurantLoyaltyRules(input={}){assertWritable();const rules=loyaltyRulesRow(input);await persistDurable({loyaltyRules:[rules],audit:[...state.audit,event('loyalty.rules.updated','restaurant',{rules})]});return copy(rules)}
/**
 * انقضای امتیاز (اختیاری؛ expiryMonths=۰ یعنی خاموش): امتیازهای سررسیده هر مشتری به روش FIFO منقضی و تعهد آزادشده
 * به‌عنوان درآمد امتیاز منقضی‌شده (breakage) ثبت می‌شود (۲۳۰۵ بدهکار / ۴۰۱۳ بستانکار). برای هر مشتری و تاریخ تکرارناپذیر است.
 */
async function expireRestaurantLoyalty(asOf){
 assertWritable();const cfg=loyaltyRules(),iso=businessDateIso(asOf);
 if(!(cfg.expiryMonths>0))return {entries:[],points:0,value:0,disabled:true};
 const plan=LOY().expireAll(state.loyalty,iso,cfg.expiryMonths).entries;
 if(!plan.length)return {entries:[],points:0,value:0};
 const entries=[];
 for(const e of plan){const sk=LOYALTY_SK.expire(e.partyId,iso),posted=loyaltyVoucherValue(sk);let entry=posted!==null?{...e,value:-posted}:e;if(posted===null)await postLoyaltyVoucher(sk,'expire',-entry.value,iso,'انقضای امتیاز باشگاه ('+cfg.expiryMonths+' ماه)');if(-entry.value>0)entry={...entry,voucherSourceKey:sk};entries.push(entry)}
 await persistDurable({loyalty:mergeLoyalty(entries),audit:[...state.audit,...loyaltyAudit(entries,{asOf:iso,months:cfg.expiryMonths})]});
 return {entries:copy(entries),points:entries.reduce((n,e)=>n-e.points,0),value:entries.reduce((n,e)=>n-e.value,0)};
}
/** مانده قابل استفاده مشتری: مانده دفتر منهای امتیاز سررسیده‌ی هنوز ثبت‌نشده. */
const usablePoints=partyId=>{const cfg=loyaltyRules();return LOY().availableBalance(state.loyalty,partyId,cfg.expiryMonths>0?businessDateIso():null,cfg.expiryMonths)};
function setRestaurantLoyaltyConfig(input={}){const rules=loyaltyRulesRow(input);persist({loyaltyRules:[rules],audit:[...state.audit,event('loyalty.rules.updated','restaurant',{rules})]});return copy(rules)}
function closeOrderState(order,invoice,bill,extra,action){
 const C=RC(),settledAt=nowIso();
 const settlement=C.settlementSummary(order,bill,{invoiceId:invoice.id,invoiceNumber:invoice.number,businessDate:invoice.date,settledAt,paid:invoice.paid,due:invoice.due,payments:extra.payments,foodCost:extra.foodCost});
 settlement.lineMap=bill.lines.filter(x=>x.state!=='void').map(x=>x.index);settlement.composition=orderComposition(order);settlement.waiterId=order.waiterId||null;settlement.tip=extra.tip?extra.tip.amount:0;settlement.shiftIds=shiftIdsFor(extra.payments,extra.tip);settlement.promoCode=order.promo?.code||'';settlement.promoDiscount=bill.promoDiscount||0;settlement.loyaltyDiscount=bill.loyaltyDiscount||0;settlement.pointsEarned=(extra.loyalty||[]).filter(e=>e.kind==='earn').reduce((n,e)=>n+e.points,0);settlement.pointsRedeemed=-(extra.loyalty||[]).filter(e=>e.kind==='redeem').reduce((n,e)=>n+e.points,0);settlement.queueNumber=order.queueNumber||null;
 if(extra.requestId)settlement.requestId=extra.requestId;
 const updated={...order,status:'settled',invoiceId:invoice.id,settledAt,updatedAt:settledAt,settlement};
 // اول پرداخت: سفارش بسته و فاکتور صادر می‌شود اما تیکت‌های آشپزخانه باز می‌مانند و مسیر عادی KDS را طی می‌کنند.
 if(extra.payFirst){updated.payFirst=true;updated.kitchenStatus=order.status;settlement.payFirst=true}
 const tipRow=extra.tip?makeTipRow('tip-'+order.id,order,null,extra.tip,invoice.date):null;
 const entries=extra.loyalty||[];
 return persistDurable({loyalty:entries.length?mergeLoyalty(entries):state.loyalty,orders:replaceOrder(updated),tables:order.tableId?state.tables.map(x=>x.id===order.tableId?{...x,status:'available'}:x):state.tables,tickets:extra.payFirst?state.tickets:state.tickets.map(x=>x.orderId===order.id&&x.status==='ready'?{...x,status:'served',updatedAt:settledAt}:x),tips:tipRow&&!state.tips.some(t=>t.id===tipRow.id)?[...state.tips,tipRow]:state.tips,reservations:closeReservationFor(order),audit:[...state.audit,event(action,order.id,{invoiceId:invoice.id,invoiceNumber:invoice.number,total:bill.total,paid:invoice.paid,due:invoice.due,foodCost:extra.foodCost,tip:settlement.tip,waiterId:settlement.waiterId,...(extra.payFirst?{payFirst:true,kitchenStatus:order.status}:{})}),...loyaltyAudit(entries)]}).then(()=>updated);
}
/* ---------- بازطراحی کافه فاز ۵: «اول پرداخت» برای پیشخوان و بیرون‌بر (پیش‌فرض خاموش) ----------
 * با روشن بودن گزینه، سفارش پیشخوان/بیرون‌بر (هرگز سالن یا پیک) پس از ارسال همه اقلام به آشپزخانه و پیش از آماده‌شدن تسویه می‌شود.
 * ثبت مالی همان مسیر تسویه است (یک فاکتور، یک سند مصرف مواد با کلید یکتا)؛ فقط شرط وضعیت عوض می‌شود.
 * پس از پرداخت، سفارش «تسویه‌شده» با نشان payFirst است و تیکت‌های آن مسیر عادی آشپزخانه و تابلوی تحویل را طی می‌کنند. */
const PAY_FIRST_TYPES=Object.freeze(['counter','takeaway']);
const PAY_FIRST_STATUSES=Object.freeze(['sent_to_kitchen','preparing']);
function restaurantPayFirstEnabled(){try{return p5Settings().payFirst===true}catch{return false}}
const payFirstEligible=order=>!!order&&restaurantPayFirstEnabled()&&PAY_FIRST_TYPES.includes(order.serviceType)&&!order.tableId;
/** پیش از ثبت: اگر سفارش آماده/سرو شده باشد مسیر قدیم (false)؛ اگر «اول پرداخت» مجاز باشد true؛ وگرنه همان خطای قدیم. */
function settleStatusCheck(order){
 if(order.status==='ready'||order.status==='served')return false;
 if(payFirstEligible(order)&&PAY_FIRST_STATUSES.includes(order.status)&&!RC().unsentLineIndexes(order,state.tickets).length&&!state.tickets.some(t=>t.orderId===order.id&&t.status==='cancelled'&&!t.voided))return true;
 if(payFirstEligible(order)&&(order.status==='open'||RC().unsentLineIndexes(order,state.tickets).length))throw Error('در حالت «اول پرداخت» ابتدا همه اقلام را به آشپزخانه بفرست، سپس پرداخت را ثبت کن.');
 throw Error('تا آماده‌شدن همه اقلام، تسویه سفارش مجاز نیست.');
}
/** وضعیت قابل‌پرداخت بودن سفارش برای رابط کاربری (بدون ذخیره). */
function restaurantSettleState(orderId){
 const order=state.orders.find(x=>x.id===String(orderId||''));if(!order)return {payable:false,payFirst:false,needsSend:false,reason:'سفارش پیدا نشد.'};
 if(order.invoiceId||!ACTIVE_STATUSES.includes(order.status))return {payable:false,payFirst:false,needsSend:false,reason:'سفارش بسته شده است.'};
 if(['ready','served'].includes(order.status))return {payable:true,payFirst:false,needsSend:false,reason:''};
 const eligible=payFirstEligible(order),unsent=RC().unsentLineIndexes(order,state.tickets).length>0;
 if(eligible&&!order.lines.some(l=>l.hold&&RC().lineState(l)!=='void')&&(PAY_FIRST_STATUSES.includes(order.status)||order.status==='open')&&order.lines.some(l=>RC().lineState(l)!=='void'))return {payable:true,payFirst:true,needsSend:unsent,reason:''};
 return {payable:false,payFirst:false,needsSend:false,reason:'پرداخت پس از آماده‌شدن همه اقلام در آشپزخانه فعال می‌شود.'};
}
function setRestaurantPayFirst(on){assertWritable();assertRestaurantPermission('staff_manage','pay-first');return saveP5Settings({payFirst:on===true},'settings.pay_first')}
/** سفارش اول‌پرداخت که هنوز در آشپزخانه است: تیکت‌هایش جابه‌جا می‌شوند ولی وضعیت سفارش «تسویه‌شده» می‌ماند. */
const kitchenOpenAfterPay=order=>!!order&&order.status==='settled'&&order.payFirst===true;
const kitchenClosed=order=>!kitchenOpenAfterPay(order)&&(!!order.invoiceId||['settled','cancelled','merged'].includes(order.status));
function withKitchenLines(order,next,now){
 const updated={...order,lines:order.lines.map((line,index)=>({...line,status:next.find(t=>t.orderId===order.id&&t.lineIndex===index)?.status||line.status})),updatedAt:now};
 if(kitchenOpenAfterPay(order))updated.kitchenStatus=RC().deriveOrderStatus({...updated,status:'preparing'},next);else updated.status=RC().deriveOrderStatus(updated,next);
 return updated;
}
async function settleRestaurantOrder(orderId,d={}){
 assertRestaurantPermission('bill_settle',orderId);
 assertWritable();
 const C=RC(),api=window.HesabyarBusiness,order=state.orders.find(x=>x.id===orderId);
 if(!order)throw Error('سفارش پیدا نشد.');
 if(api?.getRecoveryStatus?.().required)throw Error('ثبت مالی متوقف است؛ ابتدا بازیابی و تأیید سلامت داده‌ها را انجام بده.');
 const requestId=d.requestId===undefined||d.requestId===null||d.requestId===''?null:clean(d.requestId,80);
 if(order.invoiceId&&requestId&&order.settlement&&order.settlement.requestId===requestId){const inv=invoices.find(x=>x.id===order.invoiceId)||null;return {order:copy(order),invoice:copy(inv),replay:true,payFirst:!!order.payFirst}}
 if(order.invoiceId)throw Error('این سفارش قبلاً به فاکتور تبدیل و تسویه شده است.');
 if(order.split&&Array.isArray(order.split.guests)&&order.split.guests.length)throw Error('صورت‌حساب این سفارش بین مهمانان تقسیم شده است؛ هر مهمان را جداگانه تسویه کن یا تقسیم را لغو کن.');
 if(order.lines.some(l=>l.hold&&C.lineState(l)!=='void'))throw Error('اقلام نگه‌داشته («ارسال بعدی») هنوز به آشپزخانه ارسال نشده‌اند؛ ابتدا آن‌ها را ارسال کن.');
 const payFirst=settleStatusCheck(order);
 if(C.unsentLineIndexes(order,state.tickets).length)throw Error('اقلام دور جدید هنوز به آشپزخانه ارسال نشده‌اند.');
 const bill=C.computeBill(order,billRates()),invoiceNumber='REST-'+order.number;
 let existingInvoice=invoices.find(x=>x.type==='sale'&&x.number===invoiceNumber)||null;
 if(!existingInvoice){try{existingInvoice=JSON.parse(localStorage.getItem('hesabyar_business_invoices_v1')||'[]').find(x=>x.type==='sale'&&x.number===invoiceNumber)||null}catch{}}
 if(existingInvoice){
  const updated=await closeOrderState(order,existingInvoice,bill,{payments:invoicePayments(existingInvoice),foodCost:invoiceFoodCost(existingInvoice.id)+directCostOf(order.id),tip:recoverTip('business:restaurant-tip:'+order.id),loyalty:await loyaltyForInvoice(order,existingInvoice),payFirst,requestId},'order.settled.recovered');
  return {order:copy(updated),invoice:copy(existingInvoice),recovered:true,payFirst};
 }
 const requested=Array.isArray(d.payments)?d.payments:[{cashCode:d.cashCode||'1001',amount:d.paid||0}];
 const pay=C.normalizePayments(requested,bill.total,validCashAccount,{isCashBox});
 const tip=OPS().normalizeTip(d.tip,validCashAccount,isCashBox);
 C.invoiceLinesFromBill(bill,{serviceGoodsId:'pending',deliveryGoodsId:'pending'});
 const check=restaurantStockCheck(orderId);
 if(check.shortages.length)throw Error(C.shortageMessage(check.shortages,qtyFmt));
 assertPromoStillValid(order);
 assertRedeemStillValid(order,bill);
 const dateText=clean(d.date,10)||dateNow();
 const posted=await runDurableBusinessTransaction(()=>{
  const isoDate=toIso(dateText);if(!validDate(isoDate))throw Error('تاریخ تسویه معتبر نیست.');
  const refs={serviceGoodsId:bill.serviceCharge>0?ensureServiceGood('charge'):null,deliveryGoodsId:bill.deliveryFee>0?ensureServiceGood('delivery'):null};
  const consumed=check.plan.length?consumeRestaurantRecipes(order,check.plan,isoDate):{directCost:0};
  const first=pay.payments[0];
  const description=('سفارش رستوران '+order.number+' · '+(C.SERVICE_TYPES[order.serviceType]||'')+(order.tableName?' · '+order.tableName:'')+(order.customerName?' · '+order.customerName:'')).slice(0,240);
  const row=postInvoice({type:'sale',number:invoiceNumber,partyId:order.partyId,warehouseId:order.warehouseId,date:dateText,paid:first?first.amount:0,cashCode:first?first.cashCode:'1001',description,lines:C.invoiceLinesFromBill(bill,refs)});
  for(const p of pay.payments.slice(1))settleInvoice(row.id,p.amount,p.cashCode,dateText);
  const invoice=invoices.find(x=>x.id===row.id);
  if(invoice.total!==bill.total)throw Error('جمع فاکتور ('+invoice.total+') با صورت‌حساب رستوران ('+bill.total+') برابر نیست؛ ثبت متوقف شد.');
  if(invoice.paid!==pay.paid||invoice.due!==pay.due)throw Error('جمع پرداخت‌های فاکتور با تقسیم پرداخت برابر نیست؛ ثبت متوقف شد.');
  annotateInvoiceLines(invoice.id,order,bill.lines.filter(x=>x.state!=='void').map(x=>x.index));
  postTipInTransaction('business:restaurant-tip:'+order.id,tip,isoDate,'انعام سفارش '+order.number);
  return {invoice:copy(invoices.find(x=>x.id===row.id)),foodCost:invoiceFoodCost(invoice.id)+consumed.directCost};
 });
 const loyalty=await loyaltyForInvoice(order,posted.invoice);
 const updated=await closeOrderState(order,posted.invoice,bill,{payments:pay.payments,foodCost:posted.foodCost,tip,loyalty,payFirst,requestId},'order.settled');
 return {order:copy(updated),invoice:posted.invoice,foodCost:posted.foodCost,payments:pay.payments,bill,tip,payFirst};
}

/* ---------- فاز دوم: حساب‌های رستوران، انعام، ضایعات، تقسیم صورت‌حساب، برگشت، رزرو ---------- */
const REST_ACCOUNTS={waste:{code:'5104',name:'هزینه ضایعات مواد غذایی',type:'expense'},tips:{code:'2304',name:'انعام دریافتی پرداختنی به کارکنان',type:'liability'},loyalty:{code:'2305',name:'تعهد امتیاز باشگاه مشتریان',type:'liability'},loyaltyAdj:{code:'4012',name:'تعدیل درآمد امتیاز باشگاه مشتریان',type:'revenue'},loyaltyBreakage:{code:'4013',name:'درآمد امتیازهای منقضی‌شده باشگاه مشتریان',type:'revenue'},gift:{code:'2306',name:'بدهی کارت هدیه و اعتبار پیش‌پرداخت',type:'liability'},giftBreakage:{code:'4014',name:'درآمد شکست کارت هدیه (مانده استفاده‌نشده)',type:'revenue'},deposit:{code:'2307',name:'بیعانه رزرو دریافتی',type:'liability'},depositForfeit:{code:'4015',name:'درآمد بیعانه ضبط‌شده رزرو',type:'revenue'},countVar:{code:'5105',name:'کسری و اضافی انبارگردانی',type:'expense'},wallet:{code:'2308',name:'کیف پول مشتریان (اعتبار پیش‌پرداخت)',type:'liability'}};
/** افزودن امن حساب‌های رستوران به دفتر کل (مانند حساب‌های کسب‌وکار): اگر کد برای حساب دیگری استفاده شده باشد متوقف می‌شود. */
function stagedRestaurantChart(kinds){
 if(typeof chartAccounts==='undefined'||!Array.isArray(chartAccounts))throw Error('هسته دفتر کل هنوز آماده نیست.');
 const chart=copy(chartAccounts);let changed=false;
 for(const k of kinds){const a=REST_ACCOUNTS[k],src='business:restaurant:'+a.code,i=chart.findIndex(x=>String(x.code)===a.code);
  if(i>=0){const e=chart[i];if(e.type!==a.type||(e.name!==a.name&&e.sourceKey!==src))throw Error('کد '+a.code+' در دفتر کل برای حساب دیگری («'+e.name+'») استفاده شده است؛ افزودن خودکار «'+a.name+'» متوقف شد.');continue}
  chart.push({...a,sourceKey:src});changed=true}
 return changed?chart:null;
}
const isCashBox=code=>['1001','1002'].includes(String(code));
const openShiftFor=cashCode=>shifts.find(s=>s.status==='open'&&s.cashCode===String(cashCode))||null;
function shiftIdsFor(pays,tip){const out=new Set();for(const p of [...(pays||[]),...(tip?[tip]:[])]){const sh=openShiftFor(p.cashCode);if(sh)out.add(sh.id)}return [...out]}
function makeTipRow(tipId,order,guest,tip,isoDate){const sh=openShiftFor(tip.cashCode);return {id:tipId,kind:'tip',orderId:order.id,orderNumber:order.number,guest:guest||null,waiterId:order.waiterId||null,waiterName:order.waiterName||'',amount:tip.amount,cashCode:tip.cashCode,method:tip.method||(isCashBox(tip.cashCode)?'cash':'card'),date:isoDate,shiftId:sh?sh.id:null,voucherSourceKey:'business:restaurant-tip:'+order.id+(guest?':G'+guest:''),createdAt:nowIso()}}
/** سند انعام: بدهکار صندوق/بانک، بستانکار انعام پرداختنی (۲۳۰۴)؛ درآمد نیست. باید داخل تراکنش پایدار اجرا شود. */
function postTipInTransaction(sourceKey,tip,isoDate,description){
 if(!tip)return null;
 if(journalEntries.some(v=>v.sourceKey===sourceKey))throw Error('انعام این صورت‌حساب قبلاً ثبت شده است.');
 const chart=stagedRestaurantChart(['tips']);
 const voucher=makeVoucher({voucherId:'biz-resttip-'+sourceKey.split(':').slice(2).join('-'),date:isoDate,description,lines:[{accountCode:tip.cashCode,debit:tip.amount},{accountCode:'2304',credit:tip.amount}],sourceKey});
 const next={voucher};if(chart)next.chartAccounts=chart;atomicPersist(next);return voucher;
}
function recoverTip(sourceKey){const v=journalEntries.find(x=>x.sourceKey===sourceKey);if(!v)return null;const debit=v.lines.find(l=>Number(l.debit)>0);return debit?{amount:Number(debit.debit),cashCode:String(debit.accountCode),method:isCashBox(debit.accountCode)?'cash':'card'}:null}
function directCostOf(orderId){const v=journalEntries.find(x=>x.sourceKey==='business:restaurant-recipe:'+orderId);return v?v.lines.filter(l=>String(l.accountCode)==='5102').reduce((n,l)=>n+Number(l.debit||0)-Number(l.credit||0),0):0}
function orderComposition(order){const out={};order.lines.forEach((line,i)=>{if(RC().lineState(line)==='void')return;try{out[i]=RC().lineComposition(line,state.menu,recipes)}catch{out[i]=null}});return out}
function closeReservationFor(order){return order.reservationId?state.reservations.map(r=>r.id===order.reservationId&&r.status==='seated'?{...r,completedAt:nowIso()}:r):state.reservations}
/** ثبت نام افزودنی‌ها و یادداشت قلم روی ردیف‌های فاکتور (برای چاپ و پیگیری)، بدون تغییر مبالغ. */
function annotateInvoiceLines(invoiceId,order,lineMap){
 const inv=invoices.find(x=>x.id===invoiceId);if(!inv)return;let changed=false;
 const lines=inv.lines.map((l,j)=>{const idx=lineMap[j],src=idx===undefined||idx===null?null:order.lines[idx];if(!src||(!(src.modifiers||[]).length&&!src.note))return l;changed=true;const out={...l,modifiers:[...(src.modifiers||[])]};if(src.modifierItems&&src.modifierItems.length)out.modifierItems=src.modifierItems.map(m=>({name:m.name,price:m.price}));if(src.note)out.restaurantNote=src.note;return out});
 if(changed)atomicPersist({invoices:invoices.map(x=>x.id===invoiceId?{...inv,lines}:x)});
}

/* ---------- ضایعات ---------- */
function wasteMovements(items,warehouse,isoDate,meta){
 let next=stock.slice();const rows=[],credits={},out=[];let total=0;
 for(const item of items){
  const g=goods.find(x=>x.id===item.goodsId&&x.kind==='goods');if(!g)throw Error('کالای ضایعات «'+(item.name||item.goodsId)+'» انبارپذیر یا فعال نیست.');
  const available=stockBalance(g.id,warehouse.id,next);if(available+1e-9<item.quantity)throw Error('موجودی «'+g.name+'» برای ثبت ضایعات کافی نیست (نیاز '+qtyFmt(item.quantity)+'، موجود '+qtyFmt(available)+').');
  const before=stockCarryingValue(g.id,warehouse.id,next),unitCost=averageUnitCost(g.id,warehouse.id,next);
  const row={id:makeId(),goodsId:g.id,warehouseId:warehouse.id,quantity:-item.quantity,unitCost,type:meta.type||'restaurant-waste',date:isoDate,reference:meta.reference,note:meta.note,restaurantWasteId:meta.wasteId||null,restaurantRefundId:meta.refundId||null,restaurantOrderId:meta.orderId||null};
  next=applyStockMovement(next,row);
  const value=Math.max(0,Math.round(before)-Math.round(stockCarryingValue(g.id,warehouse.id,next)));
  rows.push(row);out.push({goodsId:g.id,name:g.name,quantity:item.quantity,unitCost,value});total+=value;
  const acc=g.stockAccount||'1301';credits[acc]=(credits[acc]||0)+value;
 }
 if(!Number.isSafeInteger(total))throw Error('ارزش ضایعات از محدوده عدد صحیح امن خارج است.');
 return {rows,credits,total,items:out};
}
async function postRestaurantWaste(wasteId,items,warehouseId,dateText,meta){
 assertWritable();
 const warehouse=warehouses.find(w=>w.id===warehouseId);if(!warehouse)throw Error('انبار ضایعات معتبر نیست.');
 return runDurableBusinessTransaction(()=>{
  const isoDate=toIso(dateText);if(!validDate(isoDate))throw Error('تاریخ ضایعات معتبر نیست.');
  if(stock.some(x=>x.restaurantWasteId===wasteId))throw Error('این ضایعات قبلاً ثبت شده است.');
  const m=wasteMovements(items,warehouse,isoDate,{...meta,wasteId,reference:'WASTE-'+wasteId.slice(-8)});
  let voucher=null,chart=null;
  if(m.total>0){chart=stagedRestaurantChart(['waste']);voucher=makeVoucher({voucherId:'biz-restwaste-'+wasteId,date:isoDate,description:'ضایعات رستوران · '+meta.note,lines:[{accountCode:'5104',debit:m.total},...Object.entries(m.credits).filter(([,v])=>v>0).map(([accountCode,v])=>({accountCode,credit:v}))],sourceKey:'business:restaurant-waste:'+wasteId,branchId:warehouse.branchId||null})}
  const next={stock:[...stock,...m.rows],voucher};if(chart)next.chartAccounts=chart;atomicPersist(next);
  return {items:m.items,total:m.total,date:isoDate};
 });
}
function recoverWaste(wasteId){const rows=stock.filter(x=>x.restaurantWasteId===wasteId);const v=journalEntries.find(x=>x.sourceKey==='business:restaurant-waste:'+wasteId);const items=rows.map(r=>({goodsId:r.goodsId,name:goods.find(g=>g.id===r.goodsId)?.name||'',quantity:-Number(r.quantity),unitCost:Number(r.unitCost||0),value:Math.round(-Number(r.quantity)*Number(r.unitCost||0))}));return {items,total:v?v.lines.filter(l=>l.accountCode==='5104').reduce((n,l)=>n+Number(l.debit||0),0):0,date:rows[0]?.date||todayIsoSafe()}}
/** ضایعات قلم ابطال‌شده‌ای که در آشپزخانه آماده‌سازی شده بود: مواد اولیه (یا خود کالا) به بهای میانگین به هزینه ضایعات. */
async function recordRestaurantLineWaste(orderId,lineIndex,d={}){
 const order=findOrder(orderId),index=Number(lineIndex),line=order.lines[index];
 if(!line)throw Error('قلم سفارش پیدا نشد.');
 if(line.state!=='void'||!line.preparedBeforeVoid)throw Error('فقط قلم ابطال‌شده‌ای که در آشپزخانه آماده‌سازی شده بود به‌عنوان ضایعات ثبت می‌شود.');
 const wasteId='wl-'+orderId+'-'+index,existing=state.waste.find(w=>w.id===wasteId);
 if(existing)return {waste:copy(existing),replay:true};
 const comp=RC().lineComposition(line,state.menu,recipes),items=OPS().wasteItemsForLine(line,comp);
 const posted=stock.some(x=>x.restaurantWasteId===wasteId)?recoverWaste(wasteId):await postRestaurantWaste(wasteId,items,order.warehouseId,clean(d.date,10)||dateNow(),{orderId,note:'ابطال پس از آماده‌سازی · '+order.number+' · '+line.name});
 const row={id:wasteId,source:'void',orderId,orderNumber:order.number,lineIndex:index,warehouseId:order.warehouseId,reasonCode:'void_prepared',note:line.voidReason||'',items:posted.items,total:posted.total,date:posted.date,createdAt:nowIso()};
 const fresh=findOrder(orderId),updated={...fresh,lines:fresh.lines.map((x,i)=>i===index?{...x,wasteId}:x),updatedAt:nowIso()};
 await persistDurable({waste:[...state.waste,row],orders:replaceOrder(updated),audit:[...state.audit,event('waste.recorded',orderId,{wasteId,lineIndex:index,total:row.total,source:'void'})]});
 return {waste:copy(row),replay:false};
}
/** ضایعات دستی مواد اولیه یا کالا (فساد، ریختن، کیفیت). requestId از ثبت تکراری جلوگیری می‌کند. */
async function recordRestaurantManualWaste(d={}){
 const v=OPS().normalizeManualWaste(d),wasteId='wm-'+(d.requestId?clean(d.requestId,60):id());
 const existing=state.waste.find(w=>w.id===wasteId);if(existing)return {waste:copy(existing),replay:true};
 const good=goods.find(g=>g.id===v.goodsId);
 const note=(OPS().WASTE_REASONS[v.reasonCode]||'')+(v.note?' · '+v.note:'');
 const posted=stock.some(x=>x.restaurantWasteId===wasteId)?recoverWaste(wasteId):await postRestaurantWaste(wasteId,[{goodsId:v.goodsId,quantity:v.quantity}],v.warehouseId,clean(d.date,10)||dateNow(),{note:(good?.name||'')+' · '+note});
 const row={id:wasteId,source:'manual',orderId:null,warehouseId:v.warehouseId,reasonCode:v.reasonCode,note:v.note,items:posted.items,total:posted.total,date:posted.date,createdAt:nowIso()};
 await persistDurable({waste:[...state.waste,row],audit:[...state.audit,event('waste.recorded',wasteId,{source:'manual',goodsId:v.goodsId,quantity:v.quantity,total:row.total,reasonCode:v.reasonCode})]});
 return {waste:copy(row),replay:false};
}

/* ---------- پیشخدمت و انعام ---------- */
function setRestaurantOrderWaiter(orderId,waiterId){
 assertRestaurantPermission('waiter_assign',orderId,{waiterId});
 const order=findOrder(orderId);if(order.invoiceId||['settled','cancelled','merged'].includes(order.status))throw Error('سفارش بسته شده است.');
 const w=validWaiter(waiterId),updated={...order,waiterId:w?.id||null,waiterName:w?.name||'',updatedAt:nowIso()};
 persist({orders:replaceOrder(updated),audit:[...state.audit,event('order.waiter.assigned',orderId,{waiterId:updated.waiterId})]});return copy(updated);
}
function restaurantTipBalances(){const ids=[...new Set(state.tips.map(t=>t.waiterId||''))];return ids.map(w=>({waiterId:w||null,name:w?(employees.find(e=>e.id===w)?.name||w):'بدون پیشخدمت',balance:OPS().tipBalance(state.tips,w||null)}))}
/** پرداخت انعام به پیشخدمت: بدهکار انعام پرداختنی، بستانکار صندوق/بانک؛ حداکثر تا مانده انعام همان پیشخدمت. */
async function payoutRestaurantTips(d={}){
 assertWritable();
 const waiterId=d.waiterId?String(d.waiterId):null;if(waiterId)validWaiter(waiterId);
 const amount=RC().toMoney(d.amount,'مبلغ پرداخت انعام');if(!amount)throw Error('مبلغ پرداخت انعام باید بیشتر از صفر باشد.');
 const cashCode=String(d.cashCode||'1001');if(!validCashAccount(cashCode))throw Error('حساب پرداخت انعام صندوق یا بانک فعال نیست.');
 const payoutId='tpo-'+(d.requestId?clean(d.requestId,60):id());
 const existing=state.tips.find(t=>t.id===payoutId);if(existing)return {payout:copy(existing),replay:true};
 const sourceKey='business:restaurant-tip-payout:'+payoutId;
 if(!journalEntries.some(v=>v.sourceKey===sourceKey)){
  const balance=OPS().tipBalance(state.tips,waiterId);if(amount>balance)throw Error('مبلغ پرداخت ('+amount+') از مانده انعام پیشخدمت ('+balance+') بیشتر است.');
  await runDurableBusinessTransaction(()=>{const isoDate=toIso(clean(d.date,10)||dateNow());if(!validDate(isoDate))throw Error('تاریخ پرداخت انعام معتبر نیست.');const chart=stagedRestaurantChart(['tips']);const next={voucher:makeVoucher({voucherId:'biz-resttipout-'+payoutId,date:isoDate,description:'پرداخت انعام به '+(waiterId?employees.find(e=>e.id===waiterId)?.name:'کارکنان'),lines:[{accountCode:'2304',debit:amount},{accountCode:cashCode,credit:amount}],sourceKey})};if(chart)next.chartAccounts=chart;atomicPersist(next)});
 }
 const v=journalEntries.find(x=>x.sourceKey===sourceKey),sh=openShiftFor(cashCode);
 const row={id:payoutId,kind:'payout',orderId:null,waiterId,waiterName:waiterId?employees.find(e=>e.id===waiterId)?.name||'':'',amount,cashCode,method:isCashBox(cashCode)?'cash':'card',date:v?.date||todayIsoSafe(),shiftId:sh?sh.id:null,voucherSourceKey:sourceKey,createdAt:nowIso()};
 await persistDurable({tips:[...state.tips,row],audit:[...state.audit,event('tips.paid_out',payoutId,{waiterId,amount,cashCode})]});
 return {payout:copy(row),replay:false};
}

/* ---------- تقسیم صورت‌حساب بین مهمانان ---------- */
function createRestaurantSplit(orderId,spec={}){
 const C=RC(),O=OPS(),order=findOrder(orderId);
 if(order.invoiceId||!(['ready','served'].includes(order.status)||payFirstEligible(order)&&PAY_FIRST_STATUSES.includes(order.status)))throw Error('تقسیم صورت‌حساب فقط برای سفارش آماده و تسویه‌نشده ممکن است.');
 if(C.unsentLineIndexes(order,state.tickets).length)throw Error('اقلام دور جدید هنوز به آشپزخانه ارسال نشده‌اند.');
 if(order.split&&order.split.guests.some(g=>g.invoiceId))throw Error('بخشی از این تقسیم تسویه شده و قابل تغییر نیست.');
 const rd=order.loyaltyRedeem&&order.loyaltyRedeem.points>0?order.loyaltyRedeem:null;
 const split=buildRestaurantSplit(order,{mode:spec.mode,guests:Number(spec.guests),assignments:spec.assignments,loyaltyGuest:spec.loyaltyGuest??rd?.guest});
 const updated={...order,split,...(rd?{loyaltyRedeem:{...rd,guest:split.loyaltyGuest}}:{}),updatedAt:nowIso()};
 persist({orders:replaceOrder(updated),audit:[...state.audit,event('order.split.created',orderId,{mode:split.mode,guests:split.guestCount,total:split.total,billTotal:split.billTotal,taxRoundingDelta:split.taxRoundingDelta,loyaltyGuest:split.loyaltyGuest||null})]});
 return copy(split);
}
/**
 * ساخت تقسیم صورت‌حساب. اگر سفارش امتیاز باشگاه استفاده کرده باشد، تقسیم روی صورت‌حساب بدون تخفیف امتیاز انجام می‌شود و
 * کل تخفیف امتیاز فقط روی سهم مهمانِ استفاده‌کننده (loyaltyGuest، پیش‌فرض مهمان ۱) می‌نشیند؛ همان فاکتور مهمان سند استفاده می‌گیرد.
 */
function buildRestaurantSplit(order,spec){
 const C=RC(),O=OPS(),rd=order.loyaltyRedeem&&order.loyaltyRedeem.points>0?order.loyaltyRedeem:null;
 const plain={...order,loyaltyDiscount:0};delete plain.split;
 const bill=C.computeBill(plain,billRates());
 let r=O.splitBill(plain,bill,{mode:spec.mode,guests:Number(spec.guests),assignments:spec.assignments},billRates());
 let loyaltyGuest=null;
 if(rd){loyaltyGuest=Number(spec.loyaltyGuest||1);if(!Number.isInteger(loyaltyGuest)||loyaltyGuest<1||loyaltyGuest>r.guestCount)throw Error('مهمانی که از امتیاز باشگاه استفاده می‌کند باید بین ۱ تا '+r.guestCount+' باشد.');r=O.applyGuestLoyalty(r,C.computeBill({...order,split:undefined},billRates()),loyaltyGuest,rd.value,billRates())}
 const assignments=spec.mode==='items'?(Array.isArray(spec.assignments)?spec.assignments.map(a=>({lineIndex:Number(a.lineIndex),guest:Number(a.guest),quantity:Number(a.quantity)})):[]):undefined;
 return {mode:r.mode,guestCount:r.guestCount,billTotal:r.billTotal,total:r.total,taxRoundingDelta:r.taxRoundingDelta,loyaltyGuest,loyaltyDiscount:rd?rd.value:0,spec:{mode:r.mode,guests:r.guestCount,...(assignments?{assignments}:{})},createdAt:nowIso(),guests:r.guests.map(g=>({...g,status:'open',invoiceId:null,invoiceNumber:null,paid:0,due:g.total,payments:[],tip:null}))};
}
/** مشخصات تقسیم فعلی برای ساخت دوباره (تقسیم‌های قدیمی بدون spec از سهم ردیف‌های هر مهمان بازسازی می‌شوند). */
function splitSpecOf(order){
 const sp=order.split;if(sp.spec)return copy(sp.spec);
 return sp.mode==='items'?{mode:'items',guests:sp.guestCount,assignments:sp.guests.flatMap(g=>g.lines.map(l=>({lineIndex:l.lineIndex,guest:g.guest,quantity:l.quantity})))}:{mode:'equal',guests:sp.guestCount};
}
function cancelRestaurantSplit(orderId){
 assertRestaurantPermission('order_edit',orderId,{action:'cancel_split'});
 const order=findOrder(orderId);if(!order.split)throw Error('این سفارش تقسیم نشده است.');
 if(order.split.guests.some(g=>g.invoiceId))throw Error('بخشی از این تقسیم تسویه شده و قابل لغو نیست.');
 const updated={...order,updatedAt:nowIso()};delete updated.split;
 persist({orders:replaceOrder(updated),audit:[...state.audit,event('order.split.cancelled',orderId,{})]});return copy(updated);
}
async function settleRestaurantGuest(orderId,guestNo,d={}){
 assertRestaurantPermission('bill_settle',orderId,{guestNo});
 assertWritable();
 const C=RC(),O=OPS(),api=window.HesabyarBusiness,order=state.orders.find(x=>x.id===orderId);
 if(!order)throw Error('سفارش پیدا نشد.');
 if(api?.getRecoveryStatus?.().required)throw Error('ثبت مالی متوقف است؛ ابتدا بازیابی و تأیید سلامت داده‌ها را انجام بده.');
 if(!order.split||!Array.isArray(order.split.guests)||!order.split.guests.length)throw Error('این سفارش تقسیم نشده است.');
 const k=Number(guestNo),guest=order.split.guests.find(g=>g.guest===k);if(!guest)throw Error('مهمان انتخاب‌شده در تقسیم نیست.');
 if(guest.status==='settled')throw Error('صورت‌حساب مهمان '+k+' قبلاً تسویه شده است.');
 const number='REST-'+order.number+'-G'+k,tipKey='business:restaurant-tip:'+order.id+':G'+k;
 let existing=invoices.find(x=>x.type==='sale'&&x.number===number)||null;
 if(!existing){try{existing=JSON.parse(localStorage.getItem('hesabyar_business_invoices_v1')||'[]').find(x=>x.type==='sale'&&x.number===number)||null}catch{}}
 const redeemHere=!!(order.loyaltyRedeem&&order.loyaltyRedeem.points>0&&order.split.loyaltyGuest===k);
 if(existing)return finishGuest(order.id,k,existing,{payments:invoicePayments(existing),foodCost:invoiceFoodCost(existing.id),tip:recoverTip(tipKey),directCost:0,loyalty:await loyaltyForInvoice(order,existing,{redeem:redeemHere})},'order.guest.settled.recovered',true);
 if(redeemHere){const rd=order.loyaltyRedeem,available=usablePoints(rd.partyId||order.partyId)-reservedPoints(rd.partyId||order.partyId,order.id);if(rd.points>available)throw Error('امتیاز مشتری دیگر کافی نیست؛ ابتدا استفاده از امتیاز را اصلاح کن.');if(guest.loyaltyDiscount!==rd.value)throw Error('تخفیف امتیاز سهم مهمان با امتیاز سفارش برابر نیست؛ تسویه متوقف شد.')}
 const tip=O.normalizeTip(d.tip,validCashAccount,isCashBox);
 const pay=C.normalizePayments(Array.isArray(d.payments)?d.payments:[{cashCode:d.cashCode||'1001',amount:d.paid||0}],guest.total,validCashAccount);
 const consumedBefore=stock.some(x=>x.restaurantOrderId===order.id&&x.type==='restaurant-recipe-consumption');
 let check=null;if(!consumedBefore){check=restaurantStockCheck(orderId);if(check.shortages.length)throw Error(C.shortageMessage(check.shortages,qtyFmt))}
 const dateText=clean(d.date,10)||dateNow();
 const posted=await runDurableBusinessTransaction(()=>{
  const isoDate=toIso(dateText);if(!validDate(isoDate))throw Error('تاریخ تسویه معتبر نیست.');
  const refs={serviceGoodsId:guest.serviceCharge>0?ensureServiceGood('charge'):null,deliveryGoodsId:guest.deliveryFee>0?ensureServiceGood('delivery'):null};
  const consumed=check&&check.plan.length?consumeRestaurantRecipes(order,check.plan,isoDate,{allowExisting:true}):{directCost:0};
  const first=pay.payments[0];
  const row=postInvoice({type:'sale',number,partyId:order.partyId,warehouseId:order.warehouseId,date:dateText,paid:first?first.amount:0,cashCode:first?first.cashCode:'1001',description:('سفارش رستوران '+order.number+' · مهمان '+k+' از '+order.split.guestCount+(order.tableName?' · '+order.tableName:'')).slice(0,240),lines:O.guestInvoiceLines(guest,refs)});
  for(const p of pay.payments.slice(1))settleInvoice(row.id,p.amount,p.cashCode,dateText);
  const invoice=invoices.find(x=>x.id===row.id);
  if(invoice.total!==guest.total)throw Error('جمع فاکتور مهمان ('+invoice.total+') با سهم تقسیم ('+guest.total+') برابر نیست؛ ثبت متوقف شد.');
  if(invoice.paid!==pay.paid||invoice.due!==pay.due)throw Error('جمع پرداخت‌های فاکتور مهمان با پرداخت‌ها برابر نیست؛ ثبت متوقف شد.');
  annotateInvoiceLines(invoice.id,order,guest.lines.map(l=>l.lineIndex));
  postTipInTransaction(tipKey,tip,isoDate,'انعام سفارش '+order.number+' · مهمان '+k);
  return {invoice:copy(invoices.find(x=>x.id===row.id)),foodCost:invoiceFoodCost(invoice.id)+consumed.directCost,directCost:consumed.directCost};
 });
 const loyalty=await loyaltyForInvoice(order,posted.invoice,{redeem:redeemHere});
 return finishGuest(order.id,k,posted.invoice,{payments:pay.payments,foodCost:posted.foodCost,tip,directCost:posted.directCost,loyalty},'order.guest.settled',false);
}
async function finishGuest(orderId,k,invoice,extra,action,recovered){
 const C=RC(),now=nowIso(),fresh=findOrder(orderId);
 const guests=fresh.split.guests.map(g=>g.guest===k?{...g,status:'settled',pointsEarned:(extra.loyalty||[]).filter(e=>e.kind==='earn').reduce((n,e)=>n+e.points,0),invoiceId:invoice.id,invoiceNumber:invoice.number,paid:invoice.paid,due:invoice.due,payments:copy(extra.payments||[]),tip:extra.tip?{amount:extra.tip.amount,cashCode:extra.tip.cashCode,method:extra.tip.method}:null,foodCost:extra.foodCost||0,businessDate:invoice.date,settledAt:now,shiftIds:shiftIdsFor(extra.payments,extra.tip)}:g);
 const split={...fresh.split,guests,composition:fresh.split.composition||orderComposition(fresh)};
 let updated={...fresh,split,updatedAt:now},tables=state.tables,tickets=state.tickets;
 const tipRow=extra.tip?makeTipRow('tip-'+fresh.id+'-G'+k,fresh,k,extra.tip,invoice.date):null;
 const loyalty=extra.loyalty||[];
 const all=guests.every(g=>g.status==='settled');
 if(all){
  const bill=C.computeBill({...fresh,split:undefined},billRates()),merged=new Map();
  for(const g of guests)for(const p of g.payments)merged.set(p.cashCode,Money().add(merged.get(p.cashCode)||0,p.amount));
  const sumOf=f=>guests.reduce((n,g)=>Money().add(n,Number(f(g)||0)),0);
  const summary=C.settlementSummary(fresh,bill,{invoiceId:guests[0].invoiceId,invoiceNumber:'REST-'+fresh.number+' (تقسیم '+guests.length+')',businessDate:guests.map(g=>g.businessDate).sort().pop(),settledAt:now,paid:sumOf(g=>g.paid),due:sumOf(g=>g.due),payments:[...merged].map(([cashCode,amount])=>({cashCode,amount})),foodCost:sumOf(g=>g.foodCost)});
  Object.assign(summary,{total:sumOf(g=>g.total),tax:sumOf(g=>g.tax),split:true,guestInvoices:guests.map(g=>({guest:g.guest,invoiceId:g.invoiceId,invoiceNumber:g.invoiceNumber,total:g.total,paid:g.paid,due:g.due})),waiterId:fresh.waiterId||null,tip:sumOf(g=>g.tip&&g.tip.amount),shiftIds:[...new Set(guests.flatMap(g=>g.shiftIds||[]))],loyaltyDiscount:fresh.split.loyaltyDiscount||0,loyaltyGuest:fresh.split.loyaltyGuest||null,pointsEarned:sumOf(g=>g.pointsEarned),pointsRedeemed:-[...state.loyalty,...loyalty].filter(x=>x.kind==='redeem'&&x.orderId===fresh.id).slice(0,1).reduce((n,x)=>n+x.points,0)});
  const early=!['ready','served'].includes(fresh.status);
  updated={...updated,status:'settled',invoiceId:guests[0].invoiceId,settledAt:now,settlement:summary};
  if(early){updated.payFirst=true;updated.kitchenStatus=fresh.status;summary.payFirst=true}
  if(fresh.tableId)tables=state.tables.map(x=>x.id===fresh.tableId?{...x,status:'available'}:x);
  if(!early)tickets=state.tickets.map(x=>x.orderId===fresh.id&&x.status==='ready'?{...x,status:'served',updatedAt:now}:x);
 }
 const next={orders:replaceOrder(updated),tables,tickets,tips:tipRow&&!state.tips.some(t=>t.id===tipRow.id)?[...state.tips,tipRow]:state.tips,reservations:all?closeReservationFor(fresh):state.reservations,audit:[...state.audit,event(action,fresh.id,{guest:k,invoiceId:invoice.id,invoiceNumber:invoice.number,total:invoice.total,paid:invoice.paid,due:invoice.due,tip:extra.tip?extra.tip.amount:0,allSettled:all}),...loyaltyAudit(loyalty,{guest:k})]};
 if(loyalty.length)next.loyalty=mergeLoyalty(loyalty);
 await persistDurable(next);
 return {order:copy(updated),invoice:copy(invoice),guest:copy(guests.find(g=>g.guest===k)),allSettled:all,recovered};
}
const Money=()=>window.HesabyarMoney||(typeof require==='function'?require('./domain/money.js'):null);

/* ---------- برگشت از فروش (استرداد) ---------- */
function orderInvoiceSources(order){
 if(order.split&&Array.isArray(order.split.guests)&&order.split.guests.some(g=>g.invoiceId))return order.split.guests.filter(g=>g.invoiceId).map(g=>({invoiceId:g.invoiceId,invoiceNumber:g.invoiceNumber,guest:g.guest,lineMap:g.lines.map(l=>l.lineIndex),composition:order.split.composition||{}}));
 if(order.status==='settled'&&order.invoiceId)return [{invoiceId:order.invoiceId,invoiceNumber:order.settlement?.invoiceNumber||'',guest:null,lineMap:order.settlement?.lineMap||null,composition:order.settlement?.composition||{}}];
 return [];
}
function consumptionUnitCosts(orderId,directOnly=false){const out={},q={};for(const r of stock.filter(x=>x.restaurantOrderId===orderId&&x.type==='restaurant-recipe-consumption'&&(!directOnly||x.direct))){const n=-Number(r.quantity||0);q[r.goodsId]=(q[r.goodsId]||0)+n;out[r.goodsId]=(out[r.goodsId]||0)+n*Number(r.unitCost||0)}for(const k of Object.keys(out))out[k]=q[k]>0?out[k]/q[k]:0;return out}
/** پیگیری انبار پس از برگشت: قلم دستوردار به مواد اولیه بازمی‌گردد (۱۳۰۱ بدهکار/۱۳۰۲ بستانکار) یا اگر بازگشت به انبار نخواهیم، کالای برگشتی به هزینه ضایعات می‌رود. */
function refundStockFollowUp(order,source,plan,restock,refundId,isoDate){
 const warehouse=warehouses.find(w=>w.id===order.warehouseId);if(!warehouse)throw Error('انبار سفارش معتبر نیست.');
 const orig=consumptionUnitCosts(order.id),directUnit=consumptionUnitCosts(order.id,true),acc={},wasteItems=[];let next=stock.slice();const rows=[];let wasteTotal=0;
 const add=(code,v)=>{acc[code]=(acc[code]||0)+v};
 for(const det of plan.details){
  if(det.kind==='service')continue;
  const g=goods.find(x=>x.id===det.goodsId&&x.kind==='goods');if(!g)continue;
  const lineIndex=source.lineMap?source.lineMap[det.invoiceLineIndex]:null,comp=lineIndex!==null&&lineIndex!==undefined?(source.composition||{})[lineIndex]:null;
  /* مواد افزودنیِ قلم بدون دستور تهیه هنگام فروش «مصرف مستقیم» شده‌اند (۵۱۰۲)؛ در برگشت مانند قلم دستوردار با بهای مصرف اصلی
     به انبار برمی‌گردند (موجودی بدهکار/۵۱۰۲ بستانکار) یا اگر بازگشت به انبار نخواهیم به ضایعات منتقل می‌شوند (۵۱۰۴ بدهکار/۵۱۰۲ بستانکار). */
  if(comp&&!comp.hasRecipe&&Array.isArray(comp.perUnit)&&comp.perUnit.length){
   for(const p of comp.perUnit){
    const ig=goods.find(x=>x.id===p.goodsId&&x.kind==='goods'),qty=Math.round(Number(p.quantity)*det.quantity*1000)/1000,unitCost=directUnit[p.goodsId];
    if(!ig||!(qty>0)||unitCost===undefined)continue;
    const value=Math.round(qty*unitCost);
    if(restock){const row={id:makeId(),goodsId:ig.id,warehouseId:warehouse.id,quantity:qty,unitCost:value/qty,type:'restaurant-refund-restock',date:isoDate,reference:'REFUND-'+order.number,note:'بازگشت ماده افزودنی از برگشت '+g.name,restaurantOrderId:order.id,restaurantRefundId:refundId,direct:true};next=applyStockMovement(next,row);rows.push(row);add(ig.stockAccount||'1301',value);add('5102',-value)}
    else if(value>0){add('5104',value);add('5102',-value);wasteTotal+=value;wasteItems.push({goodsId:ig.id,name:ig.name,quantity:qty,unitCost:value/qty,value,modifier:true})}
   }
  }
  if(!restock||(comp&&comp.hasRecipe)){
   const before=stockCarryingValue(g.id,warehouse.id,next),unitCost=averageUnitCost(g.id,warehouse.id,next);
   const out={id:makeId(),goodsId:g.id,warehouseId:warehouse.id,quantity:-det.quantity,unitCost,type:restock?'restaurant-refund-disassembly':'restaurant-refund-waste',date:isoDate,reference:'REFUND-'+order.number,note:(restock?'بازگشت مواد اولیه · ':'ضایعات برگشتی · ')+g.name,restaurantOrderId:order.id,restaurantRefundId:refundId};
   next=applyStockMovement(next,out);rows.push(out);
   const value=Math.max(0,Math.round(before)-Math.round(stockCarryingValue(g.id,warehouse.id,next)));
   add(g.stockAccount||'1301',-value);
   if(!restock){add('5104',value);wasteTotal+=value;wasteItems.push({goodsId:g.id,name:g.name,quantity:det.quantity,unitCost,value});continue}
   const ingredients=(comp.perUnit||[]).map(p=>({goodsId:p.goodsId,quantity:Math.round(p.quantity*det.quantity*1000)/1000})).filter(i=>i.quantity>0&&goods.some(x=>x.id===i.goodsId&&x.kind==='goods'));
   if(!ingredients.length){add('5104',value);wasteTotal+=value;continue}
   const weights=ingredients.map(i=>Math.max(1,Math.round(i.quantity*Number(orig[i.goodsId]??averageUnitCost(i.goodsId,warehouse.id,next)??0)*1000)));
   const values=value>0?Money().allocate(value,weights):ingredients.map(()=>0);
   ingredients.forEach((i,n)=>{const ig=goods.find(x=>x.id===i.goodsId);const row={id:makeId(),goodsId:i.goodsId,warehouseId:warehouse.id,quantity:i.quantity,unitCost:values[n]/i.quantity,type:'restaurant-refund-restock',date:isoDate,reference:'REFUND-'+order.number,note:'بازگشت ماده اولیه از برگشت '+g.name,restaurantOrderId:order.id,restaurantRefundId:refundId};next=applyStockMovement(next,row);rows.push(row);add(ig.stockAccount||'1301',values[n])});
  }
 }
 const lines=Object.entries(acc).filter(([,v])=>v!==0).map(([accountCode,v])=>v>0?{accountCode,debit:v}:{accountCode,credit:-v});
 const voucher=lines.length>=2?makeVoucher({voucherId:'biz-restrefund-'+refundId,date:isoDate,description:(restock?'بازگشت مواد اولیه برگشت سفارش ':'ضایعات برگشت سفارش ')+order.number,lines,sourceKey:'business:restaurant-refund:'+refundId,branchId:warehouse.branchId||null}):null;
 const chart=acc['5104']?stagedRestaurantChart(['waste']):null;
 if(rows.length||voucher){const nx={stock:[...stock,...rows],voucher};if(chart)nx.chartAccounts=chart;atomicPersist(nx)}
 return {rows:rows.length,wasteTotal,wasteItems};
}
/**
 * برگشت/استرداد سفارش تسویه‌شده (کامل یا جزئی) از مسیر برگشت از فروش هسته (postInvoice نوع sale_return با فاکتور اصلی):
 * درآمد با ۴۰۱۰ و مالیات برگشت می‌شود، وجه از صندوق/بانک پس داده می‌شود (مانده به پرداختنی مشتری)، فاکتور اصلی حذف نمی‌شود.
 */
async function refundRestaurantOrder(orderId,d={}){
 assertWritable();
 const C=RC(),O=OPS(),api=window.HesabyarBusiness,order=findOrder(orderId);
 if(api?.getRecoveryStatus?.().required)throw Error('ثبت مالی متوقف است؛ ابتدا بازیابی و تأیید سلامت داده‌ها را انجام بده.');
 const reason=clean(d.reason,240);if(reason.length<3)throw Error('دلیل برگشت/استرداد الزامی است (حداقل ۳ نویسه).');
 assertRestaurantPermission('refund',orderId,{reason});
 const sources=orderInvoiceSources(order);if(!sources.length)throw Error('فقط سفارش تسویه‌شده قابل برگشت است.');
 const source=d.invoiceId?sources.find(s=>s.invoiceId===String(d.invoiceId)):d.guest?sources.find(s=>s.guest===Number(d.guest)):sources.length===1?sources[0]:null;
 if(!source)throw Error('فاکتور مبدأ برگشت را انتخاب کن.');
 const src=invoices.find(x=>x.id===source.invoiceId&&x.status==='posted'&&x.type==='sale');if(!src)throw Error('فاکتور فروش اصلی سفارش پیدا نشد.');
 const refunds=order.refunds||[],requestId=d.requestId?clean(d.requestId,80):null;
 if(requestId){const prior=refunds.find(r=>r.requestId===requestId);if(prior)return {refund:copy(prior),replay:true}}
 const prior=O.refundedMilli(refunds,src.id);
 const request=d.full?src.lines.map((l,i)=>({invoiceLineIndex:i,quantity:(O.milli(l.baseQuantity??l.quantity)-(prior[i]||0))/1000})).filter(x=>x.quantity>0):d.lines;
 const plan=O.refundPlan(src,request,prior),restock=d.restock!==false;
 const pay=C.normalizePayments(Array.isArray(d.payments)?d.payments:[{cashCode:d.cashCode||'1001',amount:d.amount===undefined||d.amount===''?plan.total:d.amount}],plan.total,validCashAccount);
 const seq=invoices.filter(x=>x.type==='sale_return'&&sources.some(s=>s.invoiceId===x.originalInvoiceId)).length+1;
 const recovered=requestId?invoices.find(x=>x.type==='sale_return'&&x.requestKey==='invoice:'+requestId&&x.originalInvoiceId===src.id):null;
 const refundId='rf-'+order.id+'-'+(recovered?recovered.number.split('-').pop():seq);
 const dateText=clean(d.date,10)||dateNow();
 const posted=recovered?{invoice:copy(recovered),follow:{wasteTotal:0,wasteItems:[]}}:await runDurableBusinessTransaction(()=>{
  const isoDate=toIso(dateText);if(!validDate(isoDate))throw Error('تاریخ برگشت معتبر نیست.');
  const first=pay.payments[0];
  const input={type:'sale_return',number:'RRET-'+order.number+'-'+seq,originalInvoiceId:src.id,partyId:src.partyId,warehouseId:src.warehouseId,date:dateText,paid:first?first.amount:0,cashCode:first?first.cashCode:'1001',description:('برگشت سفارش رستوران '+order.number+' · '+reason).slice(0,240),lines:plan.lines};
  if(requestId)input.requestId=requestId;
  const ret=postInvoice(input);
  for(const p of pay.payments.slice(1))settleInvoice(ret.id,p.amount,p.cashCode,dateText);
  const inv=invoices.find(x=>x.id===ret.id);
  if(inv.total!==plan.total)throw Error('جمع فاکتور برگشت ('+inv.total+') با برنامه برگشت ('+plan.total+') برابر نیست؛ احتمالاً نرخ مالیات کالا پس از فروش تغییر کرده است. ثبت متوقف شد.');
  if(inv.paid!==pay.paid)throw Error('جمع استرداد وجه با پرداخت‌ها برابر نیست؛ ثبت متوقف شد.');
  const follow=refundStockFollowUp(order,source,plan,restock,refundId,isoDate);
  return {invoice:copy(invoices.find(x=>x.id===ret.id)),follow};
 });
 const inv=posted.invoice;
 const record={id:refundId,requestId,sourceInvoiceId:src.id,sourceInvoiceNumber:src.number,guest:source.guest,invoiceId:inv.id,invoiceNumber:inv.number,lines:plan.details.map(x=>({invoiceLineIndex:x.invoiceLineIndex,goodsId:x.goodsId,name:x.name,quantity:x.quantity,quantityMilli:x.quantityMilli,net:x.net,tax:x.tax})),total:inv.total,paid:inv.paid,due:inv.due,payments:recovered?invoicePayments(inv):pay.payments,restock,reason,date:inv.date,recovered:!!recovered,createdAt:nowIso()};
 const fresh=findOrder(orderId),allRefunds=[...(fresh.refunds||[]),record];
 const updated={...fresh,refunds:allRefunds,refundedTotal:allRefunds.reduce((n,r)=>n+r.total,0),updatedAt:nowIso()};
 const wasteRow=posted.follow.wasteTotal>0?{id:'wr-'+refundId,source:'refund',orderId,orderNumber:order.number,lineIndex:null,warehouseId:order.warehouseId,reasonCode:'refund',note:reason,items:posted.follow.wasteItems,total:posted.follow.wasteTotal,date:inv.date,createdAt:nowIso()}:null;
 const cumulativeRefunded=allRefunds.filter(x=>x.sourceInvoiceId===src.id).reduce((n,x)=>n+Number(x.total||0),0);
 // ۱) امتیازی که روی همین فاکتور استفاده شده بود به نسبت مبلغ برگشتی به مشتری برمی‌گردد (عکس سند استفاده: ۴۰۱۲ بدهکار / ۲۳۰۵ بستانکار).
 let restore=null,loyLedger=state.loyalty;
 {const rs=LOY().restoreRedeemed(loyLedger,{orderId:order.id,invoiceId:src.id,invoiceTotal:src.total,cumulativeRefunded,refundId,date:inv.date});
  if(rs.entry&&!rs.replay){const sk=LOYALTY_SK.restore(order.id,refundId),posted=loyaltyVoucherValue(sk);restore=posted!==null?{...rs.entry,value:posted}:rs.entry;if(posted===null)await postLoyaltyVoucher(sk,'restore',restore.value,inv.date,'بازگشت امتیاز استفاده‌شده · برگشت فروش '+inv.number);if(restore.value>0)restore={...restore,voucherSourceKey:sk};loyLedger=[...loyLedger,restore]}}
 // ۲) امتیاز کسب‌شده روی همین فاکتور به نسبت برگشت کم می‌شود (۲۳۰۵ بدهکار / ۴۰۱۲ بستانکار).
 const rp=LOY().refundReversalPoints(loyLedger,src,cumulativeRefunded);
 let reversal=null;
 if(rp.points>0){const r=LOY().reverse(loyLedger,src,rp.points,refundId);if(!r.replay){const sk=LOYALTY_SK.reverse(src.id,refundId),posted=loyaltyVoucherValue(sk);reversal=posted!==null?{...r.entry,value:-posted}:r.entry;if(posted===null)await postLoyaltyVoucher(sk,'release',-reversal.value,inv.date,'برگشت امتیاز باشگاه · برگشت فروش '+inv.number);if(-reversal.value>0)reversal={...reversal,voucherSourceKey:sk}}}
 record.pointsReversed=reversal?-reversal.points:0;if(rp.shortfall>0)record.pointsShortfall=rp.shortfall;record.pointsRestored=restore?restore.points:0;
 // اول پرداخت: قلمی که پیش از آماده‌شدن کامل برگشت خورده از صف آشپزخانه خارج می‌شود (تیکت لغو ابطالی)؛ کسر موجودی همان برگشت فروش است.
 let refundTickets=null,refundedOrder={...updated,refunds:allRefunds.map(x=>x.id===record.id?record:x)};
 if(kitchenOpenAfterPay(fresh)){const cut=payFirstRefundedLines(fresh,allRefunds,sources);if(cut.size){const now=nowIso();refundTickets=state.tickets.map(t=>t.orderId===fresh.id&&cut.has(t.lineIndex)&&['queued','preparing','ready'].includes(t.status)?{...t,status:'cancelled',voided:true,refundId,updatedAt:now}:t);const live=refundTickets.filter(t=>t.orderId===fresh.id&&!t.voided&&t.status!=='cancelled');refundedOrder={...refundedOrder,kitchenStatus:live.length?RC().deriveOrderStatus({...refundedOrder,lines:refundedOrder.lines.map((l,i)=>cut.has(i)?{...l,state:'void'}:l),status:'preparing'},refundTickets):'served'}}}
 const next={orders:replaceOrder(refundedOrder),...(refundTickets?{tickets:refundTickets}:{}),waste:wasteRow?[...state.waste,wasteRow]:state.waste,audit:[...state.audit,event('order.refunded',orderId,{refundId,invoiceId:inv.id,invoiceNumber:inv.number,sourceInvoiceId:src.id,total:inv.total,paid:inv.paid,restock,reason,lines:record.lines.length}),...(restore?loyaltyAudit([restore],{refundId}):[]),...(reversal?loyaltyAudit([reversal],{refundId,shortfall:rp.shortfall||0}):[])]};
 if(restore||reversal)next.loyalty=mergeLoyalty([restore,reversal].filter(Boolean));
 await persistDurable(next);
 return {refund:copy(record),invoice:copy(inv),replay:false};
}

/** قلم‌های سفارشی که مقدار فروخته‌شده‌شان کامل برگشت خورده است (برای خارج کردن از صف آشپزخانه در «اول پرداخت»). */
function payFirstRefundedLines(order,refunds,sources){
 const out=new Set(),O=OPS();
 const allFull=sources.every(s=>{const inv=invoices.find(x=>x.id===s.invoiceId);if(!inv)return false;const got=(refunds||[]).filter(r=>r.sourceInvoiceId===s.invoiceId).reduce((n,r)=>n+Number(r.total||0),0);return got>=inv.total});
 if(allFull){order.lines.forEach((l,i)=>out.add(i));return out}
 if(sources.length!==1)return out;
 const inv=invoices.find(x=>x.id===sources[0].invoiceId),map=order.settlement&&Array.isArray(order.settlement.lineMap)?order.settlement.lineMap:null;if(!inv||!map)return out;
 const prior=O.refundedMilli(refunds,inv.id);
 inv.lines.forEach((l,j)=>{const idx=map[j];if(idx===undefined||idx===null)return;const sold=O.milli(l.baseQuantity??l.quantity);if(sold>0&&(prior[j]||0)>=sold)out.add(idx)});
 return out;
}
/* ---------- ارسال بیرون‌بر و پیک (از PR #190، روی وضعیت یگانه رستوران) ---------- */
const DSP=()=>{let c=window.HesabyarRestaurantDispatch;if(!c&&typeof module!=='undefined'&&module.exports&&typeof require==='function'){try{c=require('./restaurant-dispatch.js')}catch{}}if(!c)throw Error('ماژول ارسال بیرون‌بر (restaurant-dispatch.js) بارگذاری نشده است.');return c};
const DISPATCH_LABELS=Object.freeze({assigned:'تخصیص‌یافته',out_for_delivery:'در مسیر',delivered:'تحویل‌شده',failed:'ناموفق',cancelled:'لغوشده'});
/** سفارش‌های ارسالی که پیک می‌گیرند: باز، یا تسویه‌شده در ۲۴ ساعت اخیر (پرداخت پیش از ارسال)، بدون ارسال فعال یا تحویل‌شده. */
function restaurantDeliveryOrders(){
 const busy=new Set(state.dispatches.filter(d=>['assigned','out_for_delivery','delivered'].includes(d.status)).map(d=>d.orderId)),since=Date.now()-86400000;
 return copy(state.orders.filter(o=>o.serviceType==='delivery'&&!busy.has(o.id)&&(ACTIVE_STATUSES.includes(o.status)||(o.status==='settled'&&Date.parse(o.settledAt||o.updatedAt||0)>=since))).map(o=>({id:o.id,number:o.number,status:o.status,customerName:o.customerName||'',address:o.delivery?.address||'',phone:o.delivery?.phone||o.customerPhone||''})));
}
/** تخصیص پیک: از کارکنان رستوران (courierId) یا با نام آزاد؛ هر سفارش در هر لحظه حداکثر یک ارسال فعال دارد. */
function assignRestaurantCourier(orderId,d={}){
 const order=findOrder(orderId);
 let courier=clean(d.courier,80)||clean(order.delivery&&order.delivery.courier,80),courierId=d.courierId?String(d.courierId):null;
 if(courierId){const m=staffMember(courierId)||employeeRows().find(e=>e.id===courierId&&e.active!==false);if(!m)throw Error('پیک انتخاب‌شده در کارکنان نیست.');courier=m.name}
 const r=DSP().assign(state.dispatches,order,{courier,courierId},Date.now());
 // نام پیک روی اطلاعات ارسال سفارش هم می‌نشیند تا کارت سفارش، صورت‌حساب و پنل ارسال یک پیک نشان دهند.
 const synced=order.delivery&&order.delivery.courier!==r.dispatch.courier?{...order,delivery:{...order.delivery,courier:r.dispatch.courier},updatedAt:nowIso()}:null;
 persist({dispatches:r.dispatches,...(synced?{orders:replaceOrder(synced)}:{}),audit:[...state.audit,event('dispatch.assigned',order.id,{dispatchId:r.dispatch.id,orderNumber:order.number,courier:r.dispatch.courier})]});
 return copy(r.dispatch);
}
function advanceRestaurantDispatch(dispatchId,status,reason){
 const r=DSP().advance(state.dispatches,String(dispatchId||''),status,Date.now(),reason);
 persist({dispatches:r.dispatches,audit:[...state.audit,event('dispatch.'+status,r.dispatch.orderId,{dispatchId:r.dispatch.id,orderNumber:r.dispatch.orderNumber,courier:r.dispatch.courier,...(r.dispatch.failedReason?{reason:r.dispatch.failedReason}:{})})]});
 return copy(r.dispatch);
}
function restaurantDispatches(opts={}){const rows=state.dispatches.slice().sort((a,b)=>String(b.assignedAt).localeCompare(String(a.assignedAt)));return copy((opts.active?rows.filter(d=>DSP().ACTIVE_STATUSES.includes(d.status)):rows).slice(0,Number(opts.limit)||200).map(d=>({...d,statusLabel:DISPATCH_LABELS[d.status]||d.status})))}
function restaurantCourierReport(from,to){const f=from?isoOrJalali(from):businessDateIso(),t=to?isoOrJalali(to):f;return DSP().courierReport(state.dispatches,f,t)}

/* ---------- رزرو میز ---------- */
const reservationDate=v=>{try{return isoOrJalali(v)}catch{throw Error('تاریخ رزرو معتبر نیست.')}};
function createRestaurantReservation(d={}){
 const O=OPS(),v=O.normalizeReservation({...d,date:reservationDate(d.date)},state.tables);
 const conflicts=O.reservationConflicts(state.reservations,v);
 if(conflicts.length)throw Error('این میز در بازه '+v.time+' تا '+O.elapsedLabel((O.toMinutes(v.time)+v.durationMinutes)*60).replace(/:00$/,'')+' رزرو دیگری دارد ('+conflicts.map(c=>c.name+' '+c.time).join('، ')+').');
 const row={id:id(),...v,tableName:v.tableId?state.tables.find(t=>t.id===v.tableId)?.name||'':'',status:'booked',orderId:null,createdAt:nowIso(),updatedAt:nowIso()};
 persist({reservations:[...state.reservations,row],audit:[...state.audit,event('reservation.created',row.id,{date:row.date,time:row.time,tableId:row.tableId,partySize:row.partySize})]});
 return copy(row);
}
function updateRestaurantReservation(reservationId,d={}){
 const O=OPS(),r=state.reservations.find(x=>x.id===reservationId);if(!r)throw Error('رزرو پیدا نشد.');
 if(!['booked','confirmed'].includes(r.status))throw Error('فقط رزرو فعال قابل ویرایش است.');
 const v=O.normalizeReservation({...r,...d,date:reservationDate(d.date||r.date)},state.tables);
 const conflicts=O.reservationConflicts(state.reservations,v,r.id);if(conflicts.length)throw Error('این میز در این بازه رزرو دیگری دارد ('+conflicts.map(c=>c.name+' '+c.time).join('، ')+').');
 const next={...r,...v,tableName:v.tableId?state.tables.find(t=>t.id===v.tableId)?.name||'':'',updatedAt:nowIso()};
 persist({reservations:state.reservations.map(x=>x.id===r.id?next:x),audit:[...state.audit,event('reservation.updated',r.id,{date:next.date,time:next.time,tableId:next.tableId})]});return copy(next);
}
function setRestaurantReservationStatus(reservationId,status,d={}){
 const O=OPS(),r=state.reservations.find(x=>x.id===reservationId);if(!r)throw Error('رزرو پیدا نشد.');
 if(status==='seated')throw Error('برای نشاندن مهمان از «نشاندن و باز کردن سفارش» استفاده کن.');
 O.transitionReservation(r,status);
 const next={...r,status,statusReason:clean(d.reason,240),updatedAt:nowIso()};
 persist({reservations:state.reservations.map(x=>x.id===r.id?next:x),audit:[...state.audit,event('reservation.'+status,r.id,{reason:next.statusReason})]});return copy(next);
}
/** نشاندن رزرو: میز باید آزاد باشد؛ سفارش داخل سالن (بدون قلم) با نام رزروکننده باز می‌شود و رزرو «نشسته» ثبت می‌شود. */
function seatRestaurantReservation(reservationId,d={}){
 const O=OPS(),r=state.reservations.find(x=>x.id===reservationId);if(!r)throw Error('رزرو پیدا نشد.');
 O.transitionReservation(r,'seated');
 const tableId=d.tableId?String(d.tableId):r.tableId;if(!tableId)throw Error('برای نشاندن، میز را انتخاب کن.');
 if(tableId!==r.tableId){const moved=O.normalizeReservation({...r,tableId},state.tables);if(O.reservationConflicts(state.reservations,moved,r.id).length)throw Error('میز انتخاب‌شده در این بازه رزرو دیگری دارد.')}
 const warehouseId=String(d.warehouseId||warehouses.find(w=>w.active!==false)?.id||'');
 let seated=null;
 const order=openRestaurantOrder({serviceType:'dine_in',tableId,partyId:d.partyId||undefined,customerName:r.name,warehouseId,waiterId:d.waiterId||null,covers:r.partySize||null,notes:[r.note,'رزرو '+r.time+' · '+r.partySize+' نفر · '+r.phone].filter(Boolean).join(' · '),lines:Array.isArray(d.lines)?d.lines:[],allowEmpty:true,reservationId:r.id,_beforePersist:(next,row)=>{seated={...r,status:'seated',tableId,tableName:state.tables.find(t=>t.id===tableId)?.name||'',orderId:row.id,seatedAt:nowIso(),updatedAt:nowIso()};next.reservations=state.reservations.map(x=>x.id===r.id?seated:x);next.audit=[...next.audit,event('reservation.seated',r.id,{orderId:row.id,tableId})]}});
 return {order,reservation:copy(seated)};
}

/* ---------- فاز چهارم: نقشه میز، صف، ایستگاه، قیمت‌گذاری، باشگاه مشتریان، گزارش‌ها، par، مجوزها، منوی دیجیتال ---------- */
const ACTIVE_STATUSES=['open','sent_to_kitchen','preparing','ready','served','exception'];
const PLUS=()=>{let c=window.HesabyarRestaurantPlus;if(!c&&typeof module!=='undefined'&&module.exports&&typeof require==='function'){try{c=require('./restaurant-plus.js')}catch{}}if(!c)throw Error('ماژول فاز چهارم رستوران (restaurant-plus.js) بارگذاری نشده است.');return c};
const businessDateIso=(v)=>{if(v)return isoOrJalali(v);const iso=toIso(dateNow());return /^\d{4}-\d{2}-\d{2}$/.test(String(iso))?iso:new Date().toISOString().slice(0,10)};
const atOf=(v)=>{const d=v?new Date(v):new Date();if(!Number.isFinite(d.getTime()))throw Error('زمان سفارش معتبر نیست.');return {dateIso:businessDateIso(v?d.toISOString().slice(0,10):undefined),weekday:d.getDay(),minutes:d.getHours()*60+d.getMinutes()}};
const menuCategory=goodsId=>menuRow(goodsId)?.category||goods.find(g=>g.id===goodsId)?.category||'';

/* ---------- مجوزها و اپراتور فعلی ---------- */
let restaurantOperatorId=null,restaurantOperatorAt=0,pendingAutoLock=null;
/* ---------- نشست PIN روی همین دستگاه ----------
 * ورود کاربر رستوران فقط در sessionStorage همین زبانه نگه داشته می‌شود (نه localStorage، نه خزانه، نه دستگاه دیگر):
 * پس از تازه‌سازی صفحه تا «مدت قفل خودکار» (پیش‌فرض ۵ دقیقه، ۱ تا ۶۰) باقی می‌ماند و پس از همین مدت بی‌کاری خودبه‌خود قفل
 * می‌شود. PIN یا هش آن در نشست ذخیره نمی‌شود؛ با تغییر PIN یا حذف کاربر، نشست قبلی معتبر نیست. */
const OP_SESSION_KEY='hesabyar_restaurant_operator_session_v1';
const PIN_SESSION_DEFAULT=5;
const sessionStore=()=>{try{return typeof sessionStorage!=='undefined'&&sessionStorage?sessionStorage:null}catch{return null}};
const restaurantSettingsRow=()=>state.settings.find(x=>x&&x.id==='restaurant')||{};
const pinSessionMinutes=()=>{const m=Number(restaurantSettingsRow().pinSessionMinutes);return Number.isSafeInteger(m)&&m>=1&&m<=60?m:PIN_SESSION_DEFAULT};
const credentialStamp=staffId=>{const c=credentialOf(staffId);return c?String(c.updatedAt||c.createdAt||''):''};
const readOpSession=()=>{try{const v=JSON.parse(sessionStore()?.getItem(OP_SESSION_KEY)||'null');return v&&typeof v==='object'?v:null}catch{return null}};
function writeOpSession(){const st=sessionStore();if(!st)return;try{if(restaurantOperatorId)st.setItem(OP_SESSION_KEY,JSON.stringify({staffId:restaurantOperatorId,stamp:credentialStamp(restaurantOperatorId),lastActive:restaurantOperatorAt}));else st.removeItem(OP_SESSION_KEY)}catch{}}
const lastActivity=()=>{const v=readOpSession();return v&&v.staffId===restaurantOperatorId&&Number.isFinite(Number(v.lastActive))?Math.min(restaurantOperatorAt||Infinity,Number(v.lastActive)):restaurantOperatorAt};
const sessionExpired=()=>!!restaurantOperatorId&&Date.now()-lastActivity()>pinSessionMinutes()*60000;
function lockOperatorLocally(reason){if(restaurantOperatorId)pendingAutoLock={staffId:restaurantOperatorId,reason,at:nowIso()};restaurantOperatorId=null;restaurantOperatorAt=0;writeOpSession()}
/** بازیابی نشست پس از تازه‌سازی صفحه: فقط اگر کاربر هنوز در کارکنان باشد، PIN او عوض نشده باشد و مدت بی‌کاری نگذشته باشد. */
function restoreOperatorSession(){
 const v=readOpSession();if(!v||!v.staffId)return null;
 const m=staffMember(String(v.staffId)),fresh=Date.now()-Number(v.lastActive)<=pinSessionMinutes()*60000;
 if(m&&fresh&&String(v.stamp||'')===credentialStamp(m.id)){restaurantOperatorId=m.id;restaurantOperatorAt=Number(v.lastActive);return m.id}
 try{sessionStore()?.removeItem(OP_SESSION_KEY)}catch{}
 if(m&&!fresh)pendingAutoLock={staffId:m.id,reason:'expired',at:nowIso()};
 return null;
}
/** فعالیت کاربر (لمس، کلید، ثبت مجاز) زمان بی‌کاری را از نو شروع می‌کند. */
function touchRestaurantSession(){if(!restaurantOperatorId||sessionExpired())return false;restaurantOperatorAt=Date.now();writeOpSession();return true}
/** بررسی قفل خودکار؛ اگر نشست به خاطر بی‌کاری بسته شده باشد رویداد حسابرسی staff.autolock ثبت می‌شود. */
function restaurantLockIfIdle(){
 if(sessionExpired())lockOperatorLocally('idle');
 if(!pendingAutoLock)return false;
 const p=pendingAutoLock;pendingAutoLock=null;
 try{persist({audit:[...state.audit,{...event('staff.autolock',p.staffId,{reason:p.reason,minutes:pinSessionMinutes()}),actor:null}]})}catch{}
 return true;
}
function setRestaurantPinSession(minutes){
 const P=PLUS();if(P.permissionsEnforced(restaurantMembers()))assertRestaurantPermission('staff_manage','settings');
 const m=Number(digits(String(minutes??'')));if(!Number.isSafeInteger(m)||m<1||m>60)throw Error('مدت قفل خودکار باید عدد صحیح بین ۱ تا ۶۰ دقیقه باشد.');
 const row={...restaurantSettingsRow(),id:'restaurant',pinSessionMinutes:m,updatedAt:nowIso()};
 persist({settings:[...state.settings.filter(x=>x&&x.id!=='restaurant'),row],audit:[...state.audit,event('settings.pin_session',null,{minutes:m})]});
 touchRestaurantSession();return m;
}
/*
 * یک مدل کارکنان: سمت رستوران روی پرونده کارمند هسته (employees[].restaurantRole) است و همان فهرست برای پیشخدمت، صندوقدار شیفت
 * و مجوزها خوانده می‌شود. hesabyar_restaurant_staff_v1 فقط اعتبارنامه PIN هر کارمند است (PBKDF2؛ هش هرگز از snapshot خارج نمی‌شود).
 */
const employeeRows=()=>employees;
const credentialOf=employeeId=>state.staff.find(s=>s.employeeId===employeeId&&s.active!==false)||null;
function restaurantMembers(){return employeeRows().filter(e=>e&&e.active!==false&&e.restaurantRole&&PLUS().ROLES[e.restaurantRole]).map(e=>{const c=credentialOf(e.id);return {id:e.id,employeeId:e.id,name:e.name,role:e.restaurantRole,active:true,pinHash:c?.pinHash||null,pinSalt:c?.pinSalt||null,pinIterations:c?.pinIterations||null}})}
const staffMember=sid=>restaurantMembers().find(s=>s.id===sid)||null;
function currentActor(){if(sessionExpired())lockOperatorLocally('idle');const m=restaurantOperatorId?staffMember(restaurantOperatorId):null;return m?PLUS().actorFor(m):null}
/** کنترل دسترسی مدیر؛ رد شدن هم با کاربر فعلی در رویدادهای حسابرسی ثبت می‌شود. */
function assertRestaurantPermission(action,entityId,details={}){
 const P=PLUS(),actor=currentActor(),members=restaurantMembers();
 if(P.can(members,actor,action)){if(actor)touchRestaurantSession();return actor}
 try{persist({audit:[...state.audit,event('permission.denied',String(entityId||''),{action,...details})]})}catch{}
 throw Error(P.deniedMessage(action,actor));
}
function restaurantStaff(){return restaurantMembers().map(s=>({id:s.id,employeeId:s.employeeId,name:s.name,role:s.role,roleLabel:PLUS().ROLES[s.role]||s.role,active:true,hasPin:!!s.pinHash}))}
/** ثبت یا تغییر سمت کارمند رستوران و PIN او. بدون employeeId کارمند تازه از مسیر کارکنان هسته ساخته می‌شود. */
async function saveRestaurantStaff(d={}){
 assertWritable();const P=PLUS(),before=restaurantMembers();
 if(P.permissionsEnforced(before))assertRestaurantPermission('staff_manage','staff');
 const role=d.role;if(!P.ROLES[role])throw Error('نقش کاربر رستوران معتبر نیست.');
 const empId=String(d.employeeId||d.id||'');let emp=empId?employeeRows().find(e=>e.id===empId&&e.active!==false):null;if(empId&&!emp)throw Error('کارمند انتخاب‌شده فعال نیست.');
 const existing=emp?credentialOf(emp.id):null;
 if(role==='manager'&&!d.pin&&!existing?.pinHash)throw Error('برای نقش مدیر تعیین PIN الزامی است.');
 const pin=d.pin?await P.hashPin(P.validPin(String(d.pin))):null;
 const after=before.filter(m=>m.id!==emp?.id).concat(emp?[{id:emp.id,role,active:true,pinHash:pin?pin.pinHash:existing?.pinHash}]:[]);
 if(emp&&emp.restaurantRole==='manager'&&role!=='manager'&&P.permissionsEnforced(before)&&!P.permissionsEnforced(after))throw Error('حداقل یک مدیر با PIN باید باقی بماند.');
 if(!emp){const name=clean(d.name,120);if(name.length<2)throw Error('نام کاربر رستوران الزامی است.');emp=createEmployee({name,phone:d.phone,baseSalary:d.baseSalary||0,restaurantRole:role})}
 else if(emp.restaurantRole!==role)atomicPersist({employees:employeeRows().map(e=>e.id===emp.id?{...e,restaurantRole:role}:e)});
 let staff=state.staff;
 if(pin){const row={...(existing||{id:id(),employeeId:emp.id,createdAt:nowIso()}),...pin,active:true,updatedAt:nowIso()};staff=existing?state.staff.map(s=>s.id===row.id?row:s):[...state.staff,row]}
 await persistDurable({staff,audit:[...state.audit,event(existing||before.some(m=>m.id===emp.id)?'staff.updated':'staff.created',emp.id,{name:emp.name,role,pinChanged:!!pin})]});
 return restaurantStaff().find(s=>s.id===emp.id);
}
/** خروج کارمند از کارکنان رستوران (سمت و PIN حذف می‌شود؛ پرونده کارمند و حقوق دست‌نخورده می‌ماند). */
function removeRestaurantStaff(staffId){
 const P=PLUS(),before=restaurantMembers(),row=before.find(s=>s.id===staffId);if(!row)throw Error('کاربر رستوران پیدا نشد.');
 if(P.permissionsEnforced(before))assertRestaurantPermission('staff_manage',staffId);
 if(P.permissionsEnforced(before)&&!P.permissionsEnforced(before.filter(s=>s.id!==staffId)))throw Error('آخرین مدیر دارای PIN قابل حذف نیست.');
 atomicPersist({employees:employeeRows().map(e=>e.id===staffId?{...e,restaurantRole:null}:e)});
 persist({staff:state.staff.map(s=>s.employeeId===staffId?{...s,active:false,updatedAt:nowIso()}:s),audit:[...state.audit,event('staff.removed',staffId,{name:row.name})]});
 if(restaurantOperatorId===staffId){restaurantOperatorId=null;restaurantOperatorAt=0;writeOpSession()}return true;
}
async function restaurantSignIn(staffId,pin){
 const P=PLUS(),m=staffMember(String(staffId||''));if(!m)throw Error('کاربر رستوران پیدا نشد.');
 if(m.pinHash){if(!(await P.verifyPin(m,String(pin||'')))){persist({audit:[...state.audit,event('staff.signin.failed',m.id,{name:m.name})]});throw Error('PIN واردشده درست نیست.')}}
 else if(m.role==='manager')throw Error('برای مدیر PIN تعریف نشده است.');
 restaurantOperatorId=m.id;restaurantOperatorAt=Date.now();pendingAutoLock=null;writeOpSession();persist({audit:[...state.audit,event('staff.signin',m.id,{name:m.name,role:m.role,sessionMinutes:pinSessionMinutes()})]});
 return restaurantOperator();
}
function restaurantSignOut(){const m=restaurantOperatorId;restaurantOperatorId=null;restaurantOperatorAt=0;pendingAutoLock=null;writeOpSession();if(m)persist({audit:[...state.audit,{...event('staff.signout',m,{}),actor:null}]});return true}
function restaurantOperator(){const a=currentActor();return a?{id:a.id,name:a.name,role:a.roles[0],roleLabel:PLUS().ROLES[a.roles[0]],permissions:a.permissions}:null}
function restaurantPermissionState(){const P=PLUS(),op=restaurantOperator(),minutes=pinSessionMinutes(),expiresAt=op?lastActivity()+minutes*60000:null;return {enforced:P.permissionsEnforced(restaurantMembers()),operator:op,actions:copy(P.ACTIONS),sessionMinutes:minutes,expiresAt:expiresAt?new Date(expiresAt).toISOString():null,remainingSeconds:expiresAt?Math.max(0,Math.round((expiresAt-Date.now())/1000)):null}}

/* ---------- بخش‌ها و میزها ---------- */
function restaurantZones(){return PLUS().zoneList(state.zones,state.tables)}
function createRestaurantZone(name){const row={id:id(),name:PLUS().normalizeZoneName(name,state.zones),order:state.zones.length+1,active:true,createdAt:nowIso()};persist({zones:[...state.zones,row],audit:[...state.audit,event('zone.created',row.id,{name:row.name})]});return copy(row)}
function ensureRestaurantZones(){if(state.zones.length)return restaurantZones();const rows=PLUS().DEFAULT_ZONES.map((name,i)=>({id:id(),name,order:i+1,active:true,createdAt:nowIso()}));persist({zones:rows,audit:[...state.audit,event('zone.defaults',null,{names:[...PLUS().DEFAULT_ZONES]})]});return restaurantZones()}
function renameRestaurantZone(zoneId,name){const z=state.zones.find(x=>x.id===zoneId&&x.active!==false);if(!z)throw Error('بخش پیدا نشد.');const n=PLUS().normalizeZoneName(name,state.zones,zoneId);persist({zones:state.zones.map(x=>x.id===zoneId?{...x,name:n,updatedAt:nowIso()}:x),tables:state.tables.map(t=>t.area===z.name?{...t,area:n}:t),audit:[...state.audit,event('zone.renamed',zoneId,{from:z.name,to:n})]});return true}
function removeRestaurantZone(zoneId){const z=state.zones.find(x=>x.id===zoneId&&x.active!==false);if(!z)throw Error('بخش پیدا نشد.');if(state.tables.some(t=>t.active!==false&&t.area===z.name))throw Error('بخش «'+z.name+'» میز فعال دارد؛ ابتدا میزها را منتقل یا حذف کن.');persist({zones:state.zones.map(x=>x.id===zoneId?{...x,active:false,updatedAt:nowIso()}:x),audit:[...state.audit,event('zone.removed',zoneId,{name:z.name})]});return true}
function updateDiningTable(tableId,d={}){
 assertRestaurantPermission('table_manage',tableId);
 const t=state.tables.find(x=>x.id===tableId&&x.active!==false);if(!t)throw Error('میز پیدا نشد.');
 const name=d.name===undefined?t.name:clean(d.name,40),area=d.area===undefined?t.area:clean(d.area,60)||'سالن',seats=d.seats===undefined?Number(t.seats):Number(digits(String(d.seats)));
 if(!name||!Number.isSafeInteger(seats)||seats<1||seats>100)throw Error('نام یا ظرفیت میز معتبر نیست.');
 if(state.tables.some(x=>x.id!==tableId&&x.active!==false&&x.name.toLocaleLowerCase()===name.toLocaleLowerCase()&&x.area===area))throw Error('این میز در این بخش قبلاً تعریف شده است.');
 const row={...t,name,area,seats,updatedAt:nowIso()};
 persist({tables:state.tables.map(x=>x.id===tableId?row:x),orders:state.orders.map(o=>o.tableId===tableId&&ACTIVE_STATUSES.includes(o.status)?{...o,tableName:name}:o),tickets:state.tickets.map(k=>{const o=state.orders.find(x=>x.id===k.orderId);return o&&o.tableId===tableId&&ACTIVE_STATUSES.includes(o.status)?{...k,tableName:name}:k}),audit:[...state.audit,event('table.updated',tableId,{name,area,seats})]});
 return copy(row);
}
function removeDiningTable(tableId){
 assertRestaurantPermission('table_manage',tableId);
 const t=state.tables.find(x=>x.id===tableId&&x.active!==false);if(!t)throw Error('میز پیدا نشد.');
 if(t.status!=='available'||state.orders.some(o=>o.tableId===tableId&&ACTIVE_STATUSES.includes(o.status)))throw Error('میز «'+t.name+'» اشغال است؛ پس از تسویه یا انتقال سفارش حذف کن.');
 if(state.reservations.some(r=>r.tableId===tableId&&['booked','confirmed','seated'].includes(r.status)))throw Error('میز «'+t.name+'» رزرو فعال دارد.');
 persist({tables:state.tables.map(x=>x.id===tableId?{...x,active:false,status:'available',removedAt:nowIso()}:x),audit:[...state.audit,event('table.removed',tableId,{name:t.name})]});return true;
}
function requestRestaurantBill(orderId,on=true){assertRestaurantPermission('bill_request',orderId,{on:on!==false});const order=findOrder(orderId);if(order.invoiceId||!ACTIVE_STATUSES.includes(order.status))throw Error('سفارش بسته شده است.');const updated={...order,billRequestedAt:on?nowIso():null,updatedAt:nowIso()};persist({orders:replaceOrder(updated),audit:[...state.audit,event(on?'order.bill.requested':'order.bill.request_cleared',orderId,{})]});return copy(updated)}
function restaurantTableMap(opts={}){const now=opts.now?Date.parse(opts.now):Date.now(),d=new Date(now);return PLUS().tableMap({tables:state.tables,orders:state.orders,reservations:state.reservations,zones:state.zones},{now,dateIso:opts.date?businessDateIso(opts.date):businessDateIso(),nowMinutes:d.getHours()*60+d.getMinutes(),billTotal:o=>RC().computeBill(o,billRates()).total})}

/* ---------- صف و تحویل ---------- */
function restaurantPickupBoard(date){return PLUS().pickupBoard(state.orders,state.tickets,businessDateIso(date))}
function markRestaurantPickedUp(orderId){
 assertRestaurantPermission('order_edit',orderId,{action:'picked_up'});
 const order=findOrder(orderId);if(!PLUS().QUEUE_TYPES.includes(order.serviceType)||!order.queueNumber)throw Error('این سفارش شماره صف ندارد.');if(order.pickedUpAt)throw Error('این سفارش قبلاً تحویل شده است.');
 const own=state.tickets.filter(t=>t.orderId===orderId&&t.status!=='cancelled');if(!own.length||!own.every(t=>['ready','served'].includes(t.status)))throw Error('سفارش هنوز آماده تحویل نیست.');
 const now=nowIso(),closed=order.status==='settled'&&!kitchenOpenAfterPay(order);
 const tickets=closed?state.tickets:state.tickets.map(t=>t.orderId===orderId&&t.status==='ready'?{...t,status:'served',updatedAt:now}:t);
 let updated={...order,pickedUpAt:now,updatedAt:now};if(kitchenOpenAfterPay(order))updated={...withKitchenLines(order,tickets,now),pickedUpAt:now};else if(!closed)updated.status=RC().deriveOrderStatus(updated,tickets);
 persist({orders:replaceOrder(updated),tickets,audit:[...state.audit,event('order.picked_up',orderId,{queueNumber:order.queueNumber})]});return copy(updated);
}

/* ---------- ایستگاه‌ها ---------- */
function restaurantStations(){return state.stations.filter(s=>s.active!==false).map(copy)}
function ensureRestaurantStations(){if(state.stations.some(s=>s.active!==false))return restaurantStations();const rows=PLUS().DEFAULT_STATIONS.map((s,i)=>({id:id(),...PLUS().normalizeStation({...s,isDefault:i===0},[]),active:true,createdAt:nowIso()}));persist({stations:rows,audit:[...state.audit,event('station.defaults',null,{names:rows.map(r=>r.name)})]});return restaurantStations()}
function saveRestaurantStation(d={}){
 const existing=d.id?state.stations.find(s=>s.id===d.id&&s.active!==false):null;if(d.id&&!existing)throw Error('ایستگاه پیدا نشد.');
 const norm=PLUS().normalizeStation(d,state.stations,existing?.id);
 for(const gid of norm.goodsIds)if(!goods.some(g=>g.id===gid))throw Error('قلم انتخاب‌شده برای ایستگاه پیدا نشد.');
 let list=state.stations;
 if(norm.goodsIds.length||norm.categories.length)list=list.map(s=>s.id===existing?.id?s:{...s,goodsIds:(s.goodsIds||[]).filter(g=>!norm.goodsIds.includes(g)),categories:(s.categories||[]).filter(c=>!norm.categories.includes(c))});
 if(norm.isDefault)list=list.map(s=>({...s,isDefault:false}));
 const row={...(existing||{id:id(),createdAt:nowIso(),active:true}),...norm,updatedAt:nowIso()};
 persist({stations:existing?list.map(s=>s.id===row.id?row:s):[...list,row],audit:[...state.audit,event(existing?'station.updated':'station.created',row.id,{name:row.name,printer:row.printer,categories:row.categories,goodsIds:row.goodsIds})]});
 return copy(row);
}
function removeRestaurantStation(stationId){const s=state.stations.find(x=>x.id===stationId&&x.active!==false);if(!s)throw Error('ایستگاه پیدا نشد.');if(state.tickets.some(t=>t.stationId===stationId&&['queued','preparing','ready'].includes(t.status)))throw Error('ایستگاه «'+s.name+'» تیکت باز دارد.');persist({stations:state.stations.map(x=>x.id===stationId?{...x,active:false,isDefault:false,updatedAt:nowIso()}:x),audit:[...state.audit,event('station.removed',stationId,{name:s.name})]});return true}
const stationOfLine=line=>PLUS().stationFor(line.goodsId,menuCategory(line.goodsId),state.stations);
const stationName=sid=>state.stations.find(s=>s.id===sid)?.name||'';
/** ارسال اقلام نگه‌داشته («ارسال بعدی»/کورس بعدی) به آشپزخانه. */
function fireRestaurantHeldItems(orderId,lineIndexes){
 assertRestaurantPermission('order_send',orderId,{action:'fire_held'});
 const order=findOrder(orderId);if(order.invoiceId||!ACTIVE_STATUSES.includes(order.status))throw Error('سفارش بسته شده است.');
 const pick=Array.isArray(lineIndexes)&&lineIndexes.length?new Set(lineIndexes.map(Number)):null;
 const held=order.lines.map((l,i)=>i).filter(i=>order.lines[i].hold&&RC().lineState(order.lines[i])!=='void'&&(!pick||pick.has(i)));
 if(!held.length)throw Error('قلم نگه‌داشته‌ای برای ارسال وجود ندارد.');
 const now=nowIso(),released={...order,lines:order.lines.map((l,i)=>held.includes(i)?{...l,hold:false,firedAt:now}:l)};
 const tickets=RC().ticketsForUnsent(released,state.tickets,id,now,{stationOf:stationOfLine}).filter(t=>held.includes(t.lineIndex));
 const nextTickets=[...state.tickets,...tickets],sent=new Set(tickets.map(t=>t.lineIndex));
 const updated={...released,lines:released.lines.map((x,i)=>sent.has(i)?{...x,status:'queued',sentAt:now}:x),updatedAt:now};updated.status=RC().deriveOrderStatus(updated,nextTickets);
 persist({orders:replaceOrder(updated),tickets:nextTickets,audit:[...state.audit,event('order.held.fired',orderId,{lineIndexes:held,ticketCount:tickets.length})]});
 return copy(tickets);
}

/* ---------- قیمت‌گذاری، تخفیف قلم و کد تخفیف ---------- */
function restaurantPricing(){return {rules:state.promos.filter(p=>p.kind==='rule').map(copy),promos:state.promos.filter(p=>p.kind==='promo').map(p=>({...copy(p),uses:promoUses(p.id)}))}}
const promoUses=(promoId,excludeOrderId)=>state.orders.filter(o=>o.id!==excludeOrderId&&o.promo&&o.promo.id===promoId&&o.status==='settled').length;
const promoPending=(promoId,excludeOrderId)=>state.orders.filter(o=>o.id!==excludeOrderId&&o.promo&&o.promo.id===promoId&&ACTIVE_STATUSES.includes(o.status)&&!o.invoiceId).length;
function saveRestaurantPriceRule(d={}){assertRestaurantPermission('promo_manage','rule');d={...d,validFrom:d.validFrom?isoOrJalali(d.validFrom):'',validTo:d.validTo?isoOrJalali(d.validTo):''};const existing=d.id?state.promos.find(p=>p.id===d.id&&p.kind==='rule'):null;if(d.id&&!existing)throw Error('قاعده قیمت پیدا نشد.');const row={...(existing||{id:id(),kind:'rule',createdAt:nowIso()}),...PLUS().normalizePriceRule(d),kind:'rule',updatedAt:nowIso()};persist({promos:existing?state.promos.map(p=>p.id===row.id?row:p):[...state.promos,row],audit:[...state.audit,event(existing?'pricing.rule.updated':'pricing.rule.created',row.id,{name:row.name,type:row.type,value:row.value,from:row.from,to:row.to,days:row.days})]});return copy(row)}
function saveRestaurantPromo(d={}){assertRestaurantPermission('promo_manage','promo');d={...d,validFrom:d.validFrom?isoOrJalali(d.validFrom):'',validTo:d.validTo?isoOrJalali(d.validTo):''};const existing=d.id?state.promos.find(p=>p.id===d.id&&p.kind==='promo'):null;if(d.id&&!existing)throw Error('کد تخفیف پیدا نشد.');const row={...(existing||{id:id(),kind:'promo',createdAt:nowIso()}),...PLUS().normalizePromo(d,state.promos,existing?.id),kind:'promo',updatedAt:nowIso()};persist({promos:existing?state.promos.map(p=>p.id===row.id?row:p):[...state.promos,row],audit:[...state.audit,event(existing?'promo.updated':'promo.created',row.id,{code:row.code,type:row.type,value:row.value,maxUses:row.maxUses,validFrom:row.validFrom,validTo:row.validTo})]});return copy(row)}
function setRestaurantPricingActive(pricingId,active){assertRestaurantPermission('promo_manage',pricingId);const p=state.promos.find(x=>x.id===pricingId);if(!p)throw Error('قاعده یا کد تخفیف پیدا نشد.');persist({promos:state.promos.map(x=>x.id===pricingId?{...x,active:active!==false,updatedAt:nowIso()}:x),audit:[...state.audit,event(active!==false?'pricing.activated':'pricing.deactivated',pricingId,{kind:p.kind,name:p.name||p.code})]});return true}
/** ردیف تازه سفارش: قیمت دستی (مجوز تغییر قیمت)، تخفیف خودکار قاعده زمان‌دار و نگه‌داشتن برای ارسال بعدی. */
function decorateNewLine(line,input,at,auditRows,orderRef){
 const good=menuGood(line.goodsId),menuPrice=Number(good?.price||0),base=line.basePrice!==undefined?line.basePrice:line.unitPrice;
 const out={...line};
 if(input.hold===true)out.hold=true;
 if(input._combo){out.combo={id:input._combo.id,name:input._combo.name,instance:input._combo.instance,share:input._combo.share};return out}
 const overridden=input.unitPrice!==undefined&&input.unitPrice!==null&&input.unitPrice!==''&&Number(base)!==menuPrice;
 if(overridden){assertRestaurantPermission('price_override',orderRef,{goodsId:line.goodsId,from:menuPrice,to:Number(base)});out.priceOverride={from:menuPrice,to:Number(base)};auditRows.push(event('pricing.price_override',orderRef,{goodsId:line.goodsId,name:line.name,from:menuPrice,to:Number(base)}))}
 if(!overridden&&!out.discount){const best=PLUS().bestPriceRule(state.promos,{goodsId:line.goodsId,category:menuCategory(line.goodsId),quantity:line.quantity,unitPrice:line.unitPrice},at);if(best){out.discount=best.discount;out.priceRule={...best.rule,discount:best.discount};auditRows.push(event('pricing.rule.applied',orderRef,{goodsId:line.goodsId,name:line.name,ruleId:best.rule.id,rule:best.rule.name,discount:best.discount}))}}
 else if(out.discount&&!overridden){assertRestaurantPermission('discount',orderRef,{goodsId:line.goodsId,discount:out.discount});out.manualDiscount={type:'amount',value:out.discount,reason:'ورود سفارش'};auditRows.push(event('pricing.line_discount',orderRef,{goodsId:line.goodsId,discount:out.discount}))}
 return out;
}
function setRestaurantLineDiscount(orderId,lineIndex,d={}){
 const C=RC(),order=findOrder(orderId),index=Number(lineIndex),line=order.lines[index];
 if(order.invoiceId||!ACTIVE_STATUSES.includes(order.status))throw Error('صورت‌حساب این سفارش بسته شده است.');
 if(order.split&&order.split.guests&&order.split.guests.length)throw Error('صورت‌حساب این سفارش تقسیم شده است؛ ابتدا تقسیم را لغو کن.');
 if(!line||C.lineState(line)!=='active')throw Error('فقط قلم فعال تخفیف می‌گیرد.');
 const type=['percent','amount','none'].includes(d.type)?d.type:'none';
 const reason=clean(d.reason,240);if(type!=='none'&&reason.length<3)throw Error('دلیل تخفیف قلم الزامی است (حداقل ۳ نویسه).');
 assertRestaurantPermission('discount',orderId,{lineIndex:index,type,value:d.value});
 const value=PLUS().lineDiscountValue(type==='none'?null:{type,value:d.value},line.quantity,line.unitPrice);
 const nl={...line,discount:value,manualDiscount:type==='none'?null:{type,value:type==='percent'?Number(digits(String(d.value))):value,reason}};delete nl.priceRule;
 const updated={...order,lines:order.lines.map((x,i)=>i===index?nl:x),updatedAt:nowIso()};const bill=C.computeBill(updated,billRates());
 persist({orders:replaceOrder(updated),audit:[...state.audit,event('pricing.line_discount',orderId,{lineIndex:index,goodsId:line.goodsId,name:line.name,type,value,reason,total:bill.total})]});
 return bill;
}
function applyRestaurantPromo(orderId,code){
 assertRestaurantPermission('discount',orderId,{action:'apply_promo'});
 const C=RC(),P=PLUS(),order=findOrder(orderId);
 if(order.invoiceId||!ACTIVE_STATUSES.includes(order.status))throw Error('صورت‌حساب این سفارش بسته شده است.');
 if(order.split&&order.split.guests&&order.split.guests.length)throw Error('صورت‌حساب این سفارش تقسیم شده است؛ ابتدا تقسیم را لغو کن.');
 const normalized=P.normalizePromoCode(code),promo=state.promos.find(p=>p.kind==='promo'&&p.code===normalized);
 const before=C.computeBill({...order,discount:{type:'none',value:0},loyaltyDiscount:0},billRates());
 let spec;try{spec=P.validatePromo(promo?{...promo,uses:promoUses(promo.id,orderId)}:null,{dateIso:businessDateIso(),subtotal:before.subtotal,pending:promo?promoPending(promo.id,orderId):0})}
 catch(e){persist({audit:[...state.audit,event('promo.rejected',orderId,{code:normalized,reason:e.message})]});throw e}
 const updated={...order,discount:spec,promo:{id:promo.id,code:promo.code,name:promo.name},discountReason:'کد تخفیف '+promo.code,updatedAt:nowIso()};
 const bill=C.computeBill(updated,billRates());
 persist({orders:replaceOrder(updated),audit:[...state.audit,event('promo.applied',orderId,{promoId:promo.id,code:promo.code,discount:bill.promoDiscount,total:bill.total})]});
 return bill;
}
function removeRestaurantPromo(orderId){assertRestaurantPermission('discount',orderId,{action:'remove_promo'});const order=findOrder(orderId);if(!order.promo)throw Error('کد تخفیفی روی این سفارش نیست.');if(order.invoiceId)throw Error('سفارش تسویه شده است.');const updated={...order,discount:{type:'none',value:0},promo:null,discountReason:'',updatedAt:nowIso()};persist({orders:replaceOrder(updated),audit:[...state.audit,event('promo.removed',orderId,{code:order.promo.code})]});return RC().computeBill(updated,billRates())}
function assertPromoStillValid(order){
 if(!order.promo)return;const promo=state.promos.find(p=>p.id===order.promo.id);
 const bill=RC().computeBill({...order,discount:{type:'none',value:0},loyaltyDiscount:0},billRates());
 PLUS().validatePromo(promo?{...promo,uses:promoUses(promo.id,order.id)}:null,{dateIso:businessDateIso(),subtotal:bill.subtotal,pending:0});
}

/* ---------- باشگاه مشتریان ---------- */
const walkInId=()=>parties.find(x=>x.name==='مشتری حضوری'&&['customer','both'].includes(x.type))?.id||null;
function findRestaurantCustomerByPhone(phone){const p=PLUS().normalizePhone(phone),key=p.replace(/^0/,'');return parties.find(x=>['customer','both'].includes(x.type)&&x.phone&&String(digits(x.phone)).replace(/\D/g,'').replace(/^98/,'').replace(/^0/,'')===key)||null}
function restaurantCustomerProfile(partyId){const party=parties.find(x=>x.id===partyId);if(!party)throw Error('مشتری پیدا نشد.');const cfg=loyaltyRules(),expiring=cfg.expiryMonths>0?LOY().expiringPoints(state.loyalty,partyId,businessDateIso(),cfg.expiryMonths):0;return {...PLUS().customerProfile(state.orders,partyId,LOY().balance(state.loyalty,partyId)),name:party.name,phone:party.phone||'',reserved:reservedPoints(partyId),expiring,usable:Math.max(0,usablePoints(partyId)-reservedPoints(partyId))}}
const reservedPoints=(partyId,excludeOrderId)=>state.orders.filter(o=>o.id!==excludeOrderId&&o.partyId===partyId&&o.loyaltyRedeem&&ACTIVE_STATUSES.includes(o.status)&&!o.invoiceId&&!state.loyalty.some(x=>x.kind==='redeem'&&x.orderId===o.id)).reduce((n,o)=>n+Number(o.loyaltyRedeem.points||0),0);
/** پیوند سفارش به مشتری با شماره تلفن؛ اگر مشتری نباشد و نام داده شود، از مسیر اشخاص هسته ساخته می‌شود. */
function attachRestaurantCustomer(orderId,d={}){
 const order=findOrder(orderId);if(order.invoiceId||!ACTIVE_STATUSES.includes(order.status))throw Error('سفارش بسته شده است.');
 const phone=PLUS().normalizePhone(d.phone);let party=findRestaurantCustomerByPhone(phone),created=false;
 if(!party){const name=clean(d.name,120);if(name.length<2)throw Error('مشتری با این شماره پیدا نشد؛ برای عضویت، نام مشتری را هم وارد کن.');party=createParty({name,type:'customer',phone});created=true}
 const updated={...order,partyId:party.id,customerName:order.serviceType==='delivery'?order.customerName:party.name,customerPhone:phone,updatedAt:nowIso()};
 if(order.partyId!==party.id){delete updated.loyaltyRedeem;updated.loyaltyDiscount=0}
 persist({orders:replaceOrder(updated),audit:[...state.audit,event('loyalty.customer.linked',orderId,{partyId:party.id,created})]});
 return {order:copy(updated),party:copy(party),created,profile:restaurantCustomerProfile(party.id)};
}
function redeemRestaurantPoints(orderId,points,opts={}){
 const C=RC(),order=findOrder(orderId),cfg=loyaltyRules();
 if(order.invoiceId||!ACTIVE_STATUSES.includes(order.status))throw Error('سفارش بسته شده است.');
 const isSplit=!!(order.split&&order.split.guests&&order.split.guests.length);
 if(isSplit&&order.split.guests.some(g=>g.invoiceId||g.status==='settled'))throw Error('بخشی از صورت‌حساب تقسیم‌شده تسویه شده است؛ امتیاز دیگر قابل تغییر نیست.');
 let guest=null;if(isSplit){guest=Number(opts.guest||0);if(!Number.isInteger(guest)||guest<1||guest>order.split.guestCount)throw Error('صورت‌حساب تقسیم شده است؛ مهمانی را که از امتیاز استفاده می‌کند انتخاب کن.')}
 const resplit=updated=>isSplit?{...updated,split:buildRestaurantSplit(updated,{...splitSpecOf(order),loyaltyGuest:guest})}:updated;
 const n=Number(digits(String(points??0)));if(!Number.isSafeInteger(n)||n<0)throw Error('تعداد امتیاز معتبر نیست.');
 if(n===0){const updated=resplit({...order,loyaltyRedeem:null,loyaltyDiscount:0,updatedAt:nowIso()});persist({orders:replaceOrder(updated),audit:[...state.audit,event('loyalty.redeem.cleared',orderId,{})]});return C.computeBill({...updated,split:undefined},billRates())}
 if(!cfg.enabled)throw Error('باشگاه مشتریان فعال نیست.');
 if(!(cfg.pointValue>0))throw Error('ارزش ریالی هر امتیاز تعریف نشده است؛ ابتدا در تنظیمات باشگاه «ارزش هر امتیاز» را تعیین کن.');
 if(!order.partyId||order.partyId===walkInId())throw Error('ابتدا سفارش را با شماره تلفن به مشتری عضو باشگاه پیوند بده.');
 if(cfg.minRedeem&&n<cfg.minRedeem)throw Error('حداقل امتیاز قابل استفاده '+cfg.minRedeem+' است.');
 const available=usablePoints(order.partyId)-reservedPoints(order.partyId,orderId);
 if(n>available)throw Error('امتیاز کافی نیست (قابل استفاده: '+Math.max(0,available)+').');
 const value=Money().mulRatio(n,cfg.pointValue,1);
 const base={...order,loyaltyRedeem:{points:n,value,pointValue:cfg.pointValue,partyId:order.partyId,...(guest?{guest}:{})},loyaltyDiscount:value,updatedAt:nowIso()};
 const bill=C.computeBill({...base,split:undefined},billRates());
 const updated=resplit(base);
 persist({orders:replaceOrder(updated),audit:[...state.audit,event('loyalty.redeem.applied',orderId,{partyId:order.partyId,points:n,value,...(guest?{guest}:{})})]});
 return isSplit?{...bill,split:copy(updated.split)}:bill;
}
/** پیش از ثبت فاکتور: امتیاز رزروشده سفارش هنوز معتبر و برابر تخفیف صورت‌حساب باشد. */
function assertRedeemStillValid(order,bill){
 const rd=order.loyaltyRedeem;if(!rd||!(rd.points>0))return;
 if(bill.loyaltyDiscount!==rd.value)throw Error('ارزش امتیاز سفارش با صورت‌حساب برابر نیست؛ تسویه متوقف شد.');
 const available=usablePoints(rd.partyId||order.partyId)-reservedPoints(rd.partyId||order.partyId,order.id);
 if(rd.points>available)throw Error('امتیاز مشتری دیگر کافی نیست؛ ابتدا استفاده از امتیاز را اصلاح کن.');
}

/* ---------- گزارش‌ها ---------- */
const hourLocal=iso=>{const d=new Date(iso);return Number.isFinite(d.getTime())?d.getHours():0};
function menuUnitCost(goodsId,warehouseId){
 const row=menuRow(goodsId),good=goods.find(g=>g.id===goodsId);if(!good)return null;
 const wh=warehouseId||warehouses.find(w=>w.active!==false)?.id;
 const uc=gid=>{const g=goods.find(x=>x.id===gid);if(!g)return null;const w=wh?averageUnitCost(gid,wh,stock):0;return w>0?w:Number(g.cost||0)};
 const recipe=row?.recipeId?recipes.find(r=>r.id===row.recipeId):null;
 if(recipe){let total=0;for(const i of recipe.inputs||[]){const c=uc(i.goodsId);if(c===null)return null;total+=Number(i.quantity)*c}return total/Number(recipe.outputQuantity||1)}
 const c=uc(goodsId);return c>0?c:null;
}
function restaurantSalesAnalysis(range={}){
 const P=PLUS(),from=isoOrJalali(range.from),to=isoOrJalali(range.to);
 const b=P.salesBreakdown(state.orders,{from,to,categoryOf:g=>menuCategory(g)||'بدون دسته',hourOf:range.hourOf||hourLocal,waiterName:w=>employees.find(e=>e.id===w)?.name||'نامشخص',paymentLabel:cashLabel});
 const me=P.menuEngineering(b.byItem,g=>menuUnitCost(g,range.warehouseId));
 return {...b,menuEngineering:me,bestSellers:P.bestSellers(b.byItem,range.top||5)};
}
function restaurantSalesCsv(range={},dimension='item'){
 const a=restaurantSalesAnalysis(range);
 const dims={item:['قلم',a.byItem.map(r=>[r.name,r.category,r.quantity,r.net])],category:['دسته',a.byCategory.map(r=>[r.label,'',r.quantity,r.net])],hour:['ساعت',a.byHour.map(r=>[r.label,'',r.count,r.net])],type:['نوع سفارش',a.byOrderType.map(r=>[r.label,'',r.count,r.net])],waiter:['پیشخدمت',a.byWaiter.map(r=>[r.label,'',r.count,r.net])],payment:['روش پرداخت',a.byPayment.map(r=>[r.label,'',r.count,r.amount])],menu:['مهندسی منو',a.menuEngineering.items.map(r=>[r.name,r.classLabel,r.quantity,r.totalMargin??''])]};
 const d=dims[dimension];if(!d)throw Error('بعد گزارش معتبر نیست.');
 return PLUS().toCsv([[d[0],dimension==='menu'?'کلاس':'دسته',dimension==='item'||dimension==='category'||dimension==='menu'?'تعداد':'تعداد سفارش',dimension==='payment'?'مبلغ':dimension==='menu'?'حاشیه کل':'فروش خالص'],...d[1]]);
}
function restaurantZReport(date,opts={}){
 const actor=assertRestaurantPermission('z_report',date||'today');
 const iso=businessDateIso(date),rep=restaurantReport({from:iso,to:iso}),b=PLUS().salesBreakdown(state.orders,{from:iso,to:iso,paymentLabel:cashLabel});
 const open=state.orders.filter(o=>ACTIVE_STATUSES.includes(o.status)&&!o.invoiceId).map(o=>{let total=0;try{total=RC().computeBill(o,billRates()).total}catch{}return {number:o.number,where:o.tableName||RC().SERVICE_TYPES[o.serviceType]||'',total}});
 const settled=state.orders.filter(o=>o.status==='settled'&&o.settlement&&o.settlement.businessDate===iso);
 const z=PLUS().zReport({date:iso,generatedAt:nowIso(),by:actor?actor.name:'',report:rep,breakdown:b,openOrders:open,loyaltyRedeemed:Money().sum(state.loyalty.filter(r=>r.kind==='redeem'&&r.date===iso).map(r=>Number(r.discount||0))),promoUses:settled.filter(o=>o.promo).length});
 if(opts.audit!==false)persist({audit:[...state.audit,event('report.z',iso,{total:z.total,orderCount:z.orderCount,openOrderCount:z.openOrderCount})]});
 return z;
}
function restaurantZReportHtml(date,opts={}){const z=restaurantZReport(date,opts);return PLUS().zReportHtml(z,{fmt:n=>typeof n==='number'?new Intl.NumberFormat('fa-IR').format(n):String(n),width:opts.width,dateText:clean(opts.dateText,20)||z.date,businessName:'گزارش Z پایان روز رستوران'})}
function restaurantZReportCsv(date,opts={}){return PLUS().toCsv(PLUS().zReportRows(restaurantZReport(date,opts)))}

/* ---------- سطح نگهداری و پیشنهاد خرید ---------- */
/**
 * یک جریان سفارش مجدد: سطح نگهداری صریح (کالا + انبار، با زمان تأمین و تأمین‌کننده) و در نبود آن «حداقل موجودی» کالا
 * (goods.minStock که از فرم راه‌اندازی/خرید رستوران ثبت می‌شود) برای همه انبارها. هشدار کمبود، پیشنهاد خرید و هشدار پنل خرید
 * همه از همین فهرست خوانده می‌شوند.
 */
function reorderPars(){
 const explicit=state.par.filter(p=>p.active!==false),keys=new Set(explicit.map(p=>p.goodsId+'|'+p.warehouseId)),implicit=[];
 for(const g of goods.filter(x=>x.kind==='goods'&&x.active!==false&&Number(x.minStock)>0))for(const w of warehouses.filter(x=>x.active!==false))if(!keys.has(g.id+'|'+w.id))implicit.push({id:'min-'+g.id+'-'+w.id,goodsId:g.id,warehouseId:w.id,par:Number(g.minStock),leadDays:0,supplierId:null,active:true,source:'minStock'});
 return [...explicit.map(p=>({...copy(p),source:'par'})),...implicit];
}
const reorderLevelFor=(goodsId,warehouseId)=>reorderPars().find(p=>p.goodsId===goodsId&&p.warehouseId===warehouseId)||null;
function restaurantParLevels(){return reorderPars().map(p=>({...copy(p),name:goods.find(g=>g.id===p.goodsId)?.name||'',unit:goods.find(g=>g.id===p.goodsId)?.unit||'',warehouseName:warehouses.find(w=>w.id===p.warehouseId)?.name||'',balance:stockBalance(p.goodsId,p.warehouseId)}))}
function setRestaurantParLevel(d={}){
 const n=PLUS().normalizePar(d);if(!goods.some(g=>g.id===n.goodsId&&g.kind==='goods'&&g.active!==false))throw Error('کالای انبارپذیر معتبر نیست.');if(!warehouses.some(w=>w.id===n.warehouseId&&w.active!==false))throw Error('انبار معتبر نیست.');
 if(n.supplierId&&!parties.some(p=>p.id===n.supplierId&&['supplier','both'].includes(p.type)))throw Error('تأمین‌کننده باید شخص با نقش تأمین‌کننده باشد.');
 const existing=state.par.find(p=>p.active!==false&&p.goodsId===n.goodsId&&p.warehouseId===n.warehouseId);
 const row={...(existing||{id:id(),createdAt:nowIso(),active:true}),...n,updatedAt:nowIso()};
 persist({par:existing?state.par.map(p=>p.id===row.id?row:p):[...state.par,row],audit:[...state.audit,event('par.set',row.id,{goodsId:n.goodsId,warehouseId:n.warehouseId,par:n.par,leadDays:n.leadDays})]});return copy(row);
}
function removeRestaurantParLevel(parId){if(!state.par.some(p=>p.id===parId))throw Error('سطح نگهداری پیدا نشد.');persist({par:state.par.map(p=>p.id===parId?{...p,active:false,updatedAt:nowIso()}:p),audit:[...state.audit,event('par.removed',parId,{})]});return true}
function restaurantLowStock(){return PLUS().lowStock(reorderPars(),(g,w)=>stockBalance(g,w)).map(r=>({...r,name:goods.find(g=>g.id===r.goodsId)?.name||'',unit:goods.find(g=>g.id===r.goodsId)?.unit||'',warehouseName:warehouses.find(w=>w.id===r.warehouseId)?.name||''}))}
const NON_CONSUMPTION=/transfer|adjust|opening|purchase|refund-restock|recipe-output|production-output/;
function consumedQuantity(goodsId,warehouseId,days,today){
 const end=new Date((today||businessDateIso())+'T00:00:00Z');const start=new Date(end.getTime()-(days-1)*86400000).toISOString().slice(0,10),last=end.toISOString().slice(0,10);
 return stock.filter(r=>r.goodsId===goodsId&&r.warehouseId===warehouseId&&Number(r.quantity)<0&&!NON_CONSUMPTION.test(String(r.type||''))&&String(r.date||'')>=start&&String(r.date||'')<=last).reduce((n,r)=>n-Number(r.quantity),0);
}
function restaurantPurchaseSuggestion(opts={}){
 const days=Number(opts.days||14),today=businessDateIso(opts.date);
 return PLUS().purchaseSuggestion(reorderPars(),(g,w)=>stockBalance(g,w),(g,w,dd)=>consumedQuantity(g,w,dd,today),{days,unitCost:(g,w)=>{const a=averageUnitCost(g,w,stock);return a>0?a:Number(goods.find(x=>x.id===g)?.cost||0)}}).map(r=>({...r,name:goods.find(g=>g.id===r.goodsId)?.name||'',unit:goods.find(g=>g.id===r.goodsId)?.unit||''}));
}
/** پیش‌نویس فاکتور خرید از مسیر پیش‌نویس مشترک هسته (saveBusinessDraft)؛ از بخش بازرگانی بارگذاری، ویرایش و قطعی می‌شود. */
async function createRestaurantPurchaseDraft(d={}){
 assertWritable();
 const supplier=parties.find(p=>p.id===String(d.supplierId||'')&&['supplier','both'].includes(p.type));if(!supplier)throw Error('تأمین‌کننده معتبر برای پیش‌نویس خرید انتخاب کن.');
 const warehouseId=String(d.warehouseId||'');if(!warehouses.some(w=>w.id===warehouseId&&w.active!==false))throw Error('انبار پیش‌نویس خرید معتبر نیست.');
 const source=Array.isArray(d.lines)&&d.lines.length?d.lines:restaurantPurchaseSuggestion({days:d.days,date:d.date}).filter(r=>r.warehouseId===warehouseId&&(!r.supplierId||r.supplierId===supplier.id));
 if(!source.length)throw Error('برای این انبار و تأمین‌کننده پیشنهاد خریدی وجود ندارد.');
 const lines=source.map(r=>{const g=goods.find(x=>x.id===r.goodsId&&x.kind==='goods');if(!g)throw Error('کالای پیشنهاد خرید پیدا نشد.');const q=Number(r.quantity);if(!(q>0))throw Error('مقدار پیشنهاد خرید معتبر نیست.');return {goodsId:g.id,unit:g.unit||'عدد',quantity:q,unitPrice:Math.max(0,Math.round(Number(r.unitCost??r.unitPrice??g.cost??0))),discount:0}});
 const payload={type:'purchase',number:'',date:dateNow(),partyId:supplier.id,originalInvoiceId:null,warehouseId,paid:'0',cashCode:'1001',description:'پیشنهاد خرید رستوران بر اساس سطح نگهداری',costCenterId:'',projectId:'',lines};
 const draft=await saveBusinessDraft('invoice',payload);
 await persistDurable({audit:[...state.audit,event('purchase.draft.created',draft.id,{supplierId:supplier.id,warehouseId,lineCount:lines.length})]});
 return {draftId:draft.id,lines:copy(lines),supplierId:supplier.id,warehouseId};
}

/** پیش‌نویس‌های خرید ساخته‌شده از پیشنهاد خرید رستوران (همان پیش‌نویس مشترک فاکتور هسته). */
function restaurantPurchaseDrafts(){
 const out=[];for(const d of listBusinessDrafts('invoice')){const row=getBusinessDraft(d.id),p=row&&row.payload;if(!p||p.type!=='purchase'||!String(p.description||'').startsWith('پیشنهاد خرید رستوران'))continue;
  const lines=(p.lines||[]).map(l=>({...l,name:goods.find(g=>g.id===l.goodsId)?.name||''}));out.push({id:d.id,updatedAt:d.updatedAt,supplierId:p.partyId,supplierName:parties.find(x=>x.id===p.partyId)?.name||'',warehouseId:p.warehouseId,warehouseName:warehouses.find(w=>w.id===p.warehouseId)?.name||'',lines,total:lines.reduce((n,l)=>n+Math.max(0,Math.round(Number(l.quantity)*Number(l.unitPrice))-Number(l.discount||0)),0)})}
 return out;
}
/* ---------- منوی دیجیتال ---------- */
function restaurantDigitalMenuHtml(d={}){
 const P=PLUS(),rows=restaurantMenu().filter(m=>m.active!==false&&goods.some(g=>g.id===m.goodsId&&g.active!==false));
 const groups=OPS().groupMenuByCategory(rows).map(g=>({category:g.category,items:g.items.map(i=>({name:i.name,price:i.price,available:i.available!==false,modifiers:(i.modifiers||[]).map(m=>({name:m.name,price:m.price}))}))}));
 const url=clean(d.url,200);let qrSvg='';
 if(url){if(!/^(https?:\/\/|tel:|mailto:)/i.test(url))throw Error('نشانی QR باید با http(s):// شروع شود.');qrSvg=P.qrSvg(url,{label:'کد QR منو'})}
 return P.menuHtml(groups,{title:clean(d.title,80)||'منوی کافه',fmt:n=>new Intl.NumberFormat('fa-IR').format(Number(n)||0),dateText:dateNow(),qrSvg,url});
}

/* ---------- KDS و چاپ حرارتی ---------- */
function restaurantKdsBoard(now,opts={}){const list=opts.stationId?PLUS().ticketsForStation(state.tickets,opts.stationId,state.stations):state.tickets;const sla=kdsSlaMinutes();return OPS().kdsBoard(list,state.orders,now===undefined||now===null?Date.now():now,{warnSeconds:sla.warnMinutes*60,lateSeconds:sla.lateMinutes*60})}
function restaurantEscPosLayout(kind,orderId,d={}){
 const P=window.HesabyarEscPos||(typeof require==='function'?require('./restaurant-escpos.js'):null);if(!P)throw Error('ماژول چاپ حرارتی بارگذاری نشده است.');
 const C=RC(),order=findOrder(orderId);
 if(kind==='kot'){let own=state.tickets.filter(t=>t.orderId===orderId);if(d.stationId)own=PLUS().ticketsForStation(own,d.stationId,state.stations);if(!own.length)throw Error('تیکتی برای چاپ این سفارش وجود ندارد.');const round=d.round?Number(d.round):Math.max(...own.map(t=>Number(t.round||1)));return P.kotLayout(order,own.filter(t=>Number(t.round||1)===round),{fmt:qtyFmt,dateText:dateNow(),serviceLabel:C.SERVICE_TYPES[order.serviceType]})}
 const bill=C.computeBill({...order,split:undefined},billRates()),s=order.settlement;
 return P.billLayout(order,bill,{fmt:qtyFmt,businessName:clean(d.title,60)||'صورت‌حساب رستوران',dateText:s?String(s.businessDate||''):dateNow(),invoiceNumber:s?.invoiceNumber,serviceLabel:C.SERVICE_TYPES[order.serviceType],payments:(s?.payments||[]).map(p=>({...p,label:payLabel(p)})),due:s?.due,tip:s?.tip,total:s?.total});
}

/* ---------- گزارش و چاپ ---------- */
const isoOrJalali=v=>{const s=digits(String(v||'').trim());if(!s)return '';if(/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number(s.slice(0,4))>1700)return s;const iso=toIso(s);if(!validDate(iso))throw Error('تاریخ بازه گزارش معتبر نیست.');return iso};
function restaurantReport(range={}){
 const from=isoOrJalali(range.from),to=isoOrJalali(range.to),rep=RC().buildReport(state.orders,{from,to,hourOf:range.hourOf});
 const inRange=d=>(!from||String(d)>=from)&&(!to||String(d)<=to),M=Money();
 rep.byWaiter=OPS().waiterReport(state.orders,state.tips,{from,to},Object.fromEntries(employees.map(e=>[e.id,e.name])));
 // فروش دسته‌ها از روی ردیف‌های تسویه‌شده و دسته ثبت‌شده منو؛ بدون تخمین بهای تمام‌شده.
 const menuCategory=new Map(state.menu.map(m=>[m.goodsId,clean(m.category,60)||'منو']));
 const categories=new Map();
 for(const item of rep.byItem){const category=menuCategory.get(item.goodsId)||'بدون دسته‌بندی';const row=categories.get(category)||{category,quantity:0,net:0,itemCount:0};row.quantity=Math.round((row.quantity+Number(item.quantity||0))*1000)/1000;row.net=Money().add(row.net,Number(item.net||0));row.itemCount++;categories.set(category,row)}
 rep.byCategory=[...categories.values()].sort((a,b)=>b.net-a.net||a.category.localeCompare(b.category)).map(x=>({...x,sharePercent:rep.netSales>0?Math.round(x.net*10000/rep.netSales)/100:0}));
 const tips=state.tips.filter(t=>(t.kind==='tip'||!t.kind)&&inRange(t.date));
 rep.tips=M.sum(tips.map(t=>t.amount));rep.tipsCash=M.sum(tips.filter(t=>t.method==='cash').map(t=>t.amount));rep.tipsCard=M.sum(tips.filter(t=>t.method!=='cash').map(t=>t.amount));
 rep.refunds=state.orders.flatMap(o=>(o.refunds||[]).filter(r=>inRange(r.date)).map(r=>({orderNumber:o.number,invoiceNumber:r.invoiceNumber,total:r.total,paid:r.paid,restock:r.restock,reason:r.reason,date:r.date})));
 rep.refundCount=rep.refunds.length;rep.refundTotal=M.sum(rep.refunds.map(r=>r.total));rep.netAfterRefunds=rep.total-rep.refundTotal;
 rep.waste=state.waste.filter(w=>inRange(w.date)).map(w=>({id:w.id,source:w.source,orderNumber:w.orderNumber||'',reasonCode:w.reasonCode,note:w.note||'',total:w.total,items:copy(w.items||[]),date:w.date}));
 rep.wasteCount=rep.waste.length;rep.wasteTotal=M.sum(rep.waste.map(w=>w.total));
 return rep;
}
const payLabel=p=>p&&p.method==='card2card'?'کارت‌به‌کارت · '+cashLabel(p.cashCode)+(p.ref?' · پیگیری '+p.ref:''):cashLabel(p&&p.cashCode);
const cashLabel=code=>({'1001':'صندوق اصلی','1002':'صندوق دوم','2306':'کارت هدیه','2307':'بیعانه رزرو','2308':'کیف پول'}[code]||banks.find(b=>b.accountCode===code)?.name||code);
function restaurantBillHtml(orderId,d={}){const C=RC(),order=findOrder(orderId),bill=C.computeBill(order,billRates()),s=order.settlement;return C.billHtml(order,bill,{fmt:qtyFmt,businessName:clean(d.title,60)||'صورت‌حساب رستوران',dateText:s?String(s.businessDate||''):dateNow(),invoiceNumber:s?.invoiceNumber,payments:(s?.payments||[]).map(p=>({...p,label:payLabel(p)})),due:s?.due})}
function restaurantKotHtml(orderId,d={}){const C=RC(),order=findOrder(orderId);let own=state.tickets.filter(t=>t.orderId===orderId);if(d.stationId)own=PLUS().ticketsForStation(own,d.stationId,state.stations);if(!own.length)throw Error(d.stationId?'تیکتی برای این ایستگاه در این سفارش وجود ندارد.':'تیکتی برای چاپ این سفارش وجود ندارد.');const round=d.round?Number(d.round):Math.max(...own.map(t=>Number(t.round||1)));return C.kotHtml(order,own.filter(t=>Number(t.round||1)===round),{fmt:qtyFmt,dateText:dateNow(),stationName:d.stationId?stationName(d.stationId):''})}
function restaurantSnapshot(){return copy({tables:state.tables,orders:state.orders,tickets:state.tickets,audit:state.audit,menu:state.menu,reservations:state.reservations,waste:state.waste,tips:state.tips,zones:state.zones,stations:state.stations,promos:state.promos,loyalty:state.loyalty,par:state.par,staff:restaurantStaff(),loyaltyRules:state.loyaltyRules})}

/* ---------- رابط کاربری ---------- */
function mountRestaurantUI(section){
 const C=RC(),api=window.HesabyarBusiness;
 if(!document.getElementById('restPhase2Style')){const st=document.createElement('style');st.id='restPhase2Style';st.textContent='.rest-chip{display:inline-flex;align-items:center;gap:6px;padding:4px 10px;border:1px solid var(--line);border-radius:999px;background:var(--panel2);font-size:12px;color:var(--text);cursor:pointer}.rest-chip input{width:auto;min-height:0}.rest-line-modopts{grid-column:1/-1;display:flex;flex-wrap:wrap;gap:6px}.rest-sync-banner{display:flex;flex-wrap:wrap;gap:8px;align-items:center;padding:10px 12px;margin:8px 0;border:1px solid var(--gold);border-radius:12px;background:var(--panel2);color:var(--text)}.rest-sync-banner[hidden]{display:none}.rest-kds{position:fixed;inset:0;z-index:2000;background:var(--bg,#eef2f7);color:var(--text);overflow:auto;padding:16px;direction:rtl}.rest-kds-head{display:flex;flex-wrap:wrap;gap:12px;align-items:center;justify-content:space-between;margin-bottom:12px}.rest-kds-head h2{margin:0;font-size:20px}.rest-kds-clock{font-variant-numeric:tabular-nums;color:var(--muted)}.rest-kds-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(260px,1fr));gap:12px}.rest-kds-card{background:var(--panel);border:1px solid var(--line);border-top:5px solid var(--green);border-radius:14px;padding:12px;box-shadow:0 2px 8px rgba(23,36,58,.06)}.rest-kds-card[data-level=warn]{border-top-color:#b7791f}.rest-kds-card[data-level=late]{border-top-color:var(--red)}.rest-kds-card header{display:flex;justify-content:space-between;gap:8px;margin-bottom:8px;font-size:16px}.rest-kds-elapsed{font-weight:700;font-variant-numeric:tabular-nums}.rest-kds-card[data-level=late] .rest-kds-elapsed{color:var(--red)}.rest-kds-ticket{display:flex;justify-content:space-between;align-items:center;gap:8px;padding:8px 0;border-top:1px dashed var(--line)}.rest-kds-ticket[data-status=ready] b{color:var(--green)}.rest-kds-note{font-size:12px;color:var(--muted)}@media print{.rest-kds{display:none}}';document.head.append(st)}
 section.innerHTML='<div class="heading"><h2>مدیریت سالن، سفارش و آشپزخانه</h2><span class="hint">منو و دستور تهیه · میزها · رزرو · سفارش و دورها · KOT/KDS · تقسیم صورت‌حساب · انعام · برگشت و ضایعات · گزارش روزانه</span></div>'+
 '<div class="actions" style="display:flex;flex-wrap:wrap;gap:8px;margin:8px 0"><button class="primary" id="restOpenKds" type="button">نمایش آشپزخانه (KDS)</button><span class="rest-chip" id="rpOperatorBadge" role="status" title="کاربر فعلی رستوران"></span></div><div id="restSyncBanner" class="rest-sync-banner" role="status" aria-live="polite" hidden><span id="restSyncText">داده‌ها در تب دیگری تغییر کرد.</span><button class="secondary" id="restSyncNow" type="button">تازه‌خوانی</button></div>'+
 '<div id="restOverview" class="metric-grid" aria-live="polite"></div>'+
 '<div class="panel" style="margin-top:12px" data-restaurant-page="rest-setup" data-restaurant-group="setup"><div class="heading"><h3>راه‌اندازی مستقل رستوران</h3><span class="hint">تعریف انبار، کالاهای منو و مشتری بدون ورود به بخش بازرگانی</span></div><div class="grid"><form id="restSetupWarehouseForm"><h4>انبار رستوران</h4><div class="field"><label for="restSetupWarehouseName">نام انبار</label><input id="restSetupWarehouseName" required maxlength="100" placeholder="انبار اصلی رستوران"></div><button class="secondary" type="submit">ایجاد انبار</button></form><form id="restSetupPartyForm"><h4>مشتری</h4><div class="field"><label for="restSetupPartyName">نام مشتری</label><input id="restSetupPartyName" required maxlength="120" placeholder="مشتری حضوری"></div><button class="secondary" type="submit">ثبت مشتری</button></form><form id="restSetupGoodForm"><h4>کالای منو یا ماده اولیه</h4><div class="field"><label for="restSetupGoodName">نام کالا</label><input id="restSetupGoodName" required maxlength="120"></div><div class="field"><label for="restSetupGoodRole">نوع کالا</label><select id="restSetupGoodRole"><option value="finished">محصول منو</option><option value="raw">ماده اولیه</option></select></div><div class="field"><label for="restSetupGoodUnit">واحد</label><input id="restSetupGoodUnit" value="عدد" maxlength="20" required></div><div class="field"><label for="restSetupGoodCost">بهای واحد (تومان)</label><input id="restSetupGoodCost" type="number" min="0" step="1" value="0" required></div><div class="field"><label for="restSetupGoodPrice">قیمت فروش (تومان)</label><input id="restSetupGoodPrice" type="number" min="0" step="1" value="0" required></div><div class="field"><label for="restSetupGoodTax">مالیات فروش (درصد)</label><input id="restSetupGoodTax" type="number" min="0" max="100" step="0.01" value="0" required></div><div class="field"><label for="restSetupGoodQty">موجودی اولیه</label><input id="restSetupGoodQty" type="number" min="0" step="0.001" value="0" required></div><div class="field"><label for="restSetupGoodMinStock">حداقل موجودی / نقطه سفارش</label><input id="restSetupGoodMinStock" type="number" min="0" step="0.001" value="0" required></div><div class="field"><label for="restSetupGoodWarehouse">انبار</label><select id="restSetupGoodWarehouse" required></select></div><button class="secondary" type="submit">ثبت کالا</button></form></div><div id="restSetupStatus" class="hint" aria-live="polite"></div></div>'+
 '<div class="panel" style="margin-top:12px" data-restaurant-page="rest-procurement" data-restaurant-group="procurement"><div class="heading"><h3>خرید و تأمین مواد اولیه</h3><span class="hint">ثبت خرید مستقیماً موجودی و حساب پرداختنی را به‌روزرسانی می‌کند</span></div><form id="restSupplierForm"><div class="field"><label for="restSupplierName">نام تأمین‌کننده</label><input id="restSupplierName" required maxlength="120"></div><div class="field"><label for="restSupplierPhone">تلفن</label><input id="restSupplierPhone" maxlength="30" inputmode="tel"></div><button class="secondary" type="submit">ثبت تأمین‌کننده</button></form><hr style="border-color:var(--line);margin:14px 0"><form id="restPurchaseForm"><div class="field"><label for="restPurchaseSupplier">تأمین‌کننده</label><select id="restPurchaseSupplier" required></select></div><div class="field"><label for="restPurchaseWarehouse">انبار مقصد</label><select id="restPurchaseWarehouse" required></select></div><div class="field"><label for="restPurchaseDate">تاریخ شمسی</label><input id="restPurchaseDate" required maxlength="10"></div><div class="field"><label for="restPurchasePaid">پرداخت هم‌زمان (تومان)</label><input id="restPurchasePaid" type="number" min="0" step="1" value="0" required></div><div class="field"><label for="restPurchaseCash">حساب پرداخت</label><select id="restPurchaseCash"><option value="1001">صندوق</option><option value="1002">بانک</option></select></div><div class="field full"><label>اقلام خرید</label><div id="restPurchaseLines"></div><button class="secondary" id="restPurchaseAddLine" type="button">＋ افزودن ماده اولیه</button><strong id="restPurchaseTotal">جمع خرید: ۰ تومان</strong></div><div class="field full"><button class="primary" type="submit">ثبت خرید + افزایش موجودی + سند حسابداری</button></div></form><div id="restPurchaseHistory" class="hint" aria-live="polite"></div><div id="restSupplierBalances" class="hint" aria-live="polite" style="margin-top:8px"></div><div id="restPurchaseStockLevels" class="hint" aria-live="polite" style="margin-top:8px"></div></div>'+
 '<div class="panel" data-restaurant-page="rest-menu" data-restaurant-group="menu"><h3>منو و دستور تهیه</h3><p class="hint">برای قلم دارای دستور تهیه، مواد اولیه هنگام تسویه به بهای میانگین موزون از انبار سفارش کسر و بهای تمام‌شده غذا ثبت می‌شود.</p><form id="restMenuForm"><div class="field"><label for="restMenuName">نام قلم منو</label><input id="restMenuName" required maxlength="120" placeholder="کاپوچینو"></div><div class="field"><label for="restMenuPrice">قیمت فروش (تومان)</label><input id="restMenuPrice" type="number" min="0" step="1" required></div><div class="field"><label for="restMenuTax">نرخ مالیات (٪)</label><input id="restMenuTax" type="number" min="0" max="100" step="0.01" value="0"></div><div class="field"><label for="restMenuCategory">دسته منو</label><input id="restMenuCategory" maxlength="60" value="منو"></div><div class="field full"><label>مواد اولیه دستور تهیه (برای هر ۱ واحد)</label><div id="restMenuIngredients"></div><button class="secondary" id="restMenuAddIngredient" type="button">＋ افزودن ماده اولیه</button></div><div class="field full"><label>افزودنی‌ها (اختیاری؛ مبلغ اضافه و مصرف ماده برای هر واحد)</label><div id="restMenuModifiers"></div><button class="secondary" id="restMenuAddModifier" type="button">＋ افزودن افزودنی</button></div><div class="field full"><button class="primary" type="submit">افزودن قلم منو</button></div></form>'+
 '<form id="restLinkForm" style="margin-top:10px"><div class="field"><label for="restLinkGood">پیوند / ترمیم کالای موجود به منو</label><select id="restLinkGood"></select></div><div class="field"><label for="restLinkRecipe">دستور تهیه</label><select id="restLinkRecipe"><option value="">بدون دستور تهیه</option></select></div><div class="field"><label for="restLinkCategory">دسته منو</label><input id="restLinkCategory" maxlength="60" placeholder="منو"></div><div class="field"><button class="secondary" type="submit" id="restLinkSubmit">پیوند / ترمیم قلم منو</button></div></form><div id="restMenuList"></div></div>'+
 '<div class="panel" style="margin-top:12px" data-restaurant-page="rest-menu-cost" data-restaurant-group="menu"><div class="heading"><h3>کنترل بهای تمام‌شده منو</h3><span class="hint">برآورد بر اساس رسپی و بهای مواد اولیه</span></div><div id="restMenuCost"></div><div class="hint">این ارقام برآورد مدیریتی‌اند؛ تولید ثبت‌شده از همین پنل، گردش موجودی و سند حسابداری را ایجاد می‌کند.</div></div>'+
 '<div class="panel" style="margin-top:12px" data-restaurant-page="rest-production" data-restaurant-group="stock"><div class="heading"><h3>رسپی تولید و ثبت تولید واقعی</h3><span class="hint">برای اقلامی که از پیش تولید و در انبار نگهداری می‌شوند</span></div><form id="restRecipeForm"><div class="field"><label for="restRecipeName">نام رسپی</label><input id="restRecipeName" required maxlength="120"></div><div class="field"><label for="restRecipeOutput">محصول منو</label><select id="restRecipeOutput" required></select></div><div class="field"><label for="restRecipeOutputQty">مقدار خروجی هر بچ</label><input id="restRecipeOutputQty" value="1" inputmode="decimal" required></div><div class="field full"><div id="restRecipeLines"></div><button class="secondary" id="restAddRecipeLine" type="button">＋ افزودن ماده اولیه</button></div><div class="field full"><button class="primary" type="submit">ذخیره رسپی</button></div></form><hr style="border-color:var(--line);margin:18px 0"><form id="restProductionForm"><div class="field"><label for="restProductionRecipe">رسپی</label><select id="restProductionRecipe" required></select></div><div class="field"><label for="restProductionBatches">تعداد بچ</label><input id="restProductionBatches" value="1" inputmode="numeric" required></div><div class="field"><label for="restProductionWarehouse">انبار</label><select id="restProductionWarehouse" required></select></div><div class="field"><label for="restProductionDate">تاریخ شمسی</label><input id="restProductionDate" maxlength="10" required></div><div class="field"><label for="restProductionOverhead">هزینه سربار (تومان)</label><input id="restProductionOverhead" value="0" inputmode="numeric"></div><div class="field"><label for="restProductionOverheadAccount">ثبت سربار از</label><select id="restProductionOverheadAccount"><option value="1001">صندوق</option><option value="2002">پرداختنی</option></select></div><div class="field full"><button class="primary" type="submit">ثبت تولید، کسر مواد و افزایش موجودی محصول</button></div></form><div id="restProductionList"></div></div>'+
 '<div class="panel" style="margin-top:12px" data-restaurant-page="rest-floor-tables" data-restaurant-group="floor"><h3>تعریف میز</h3><form id="restTableForm"><div class="field"><label for="restTableName">نام میز</label><input id="restTableName" required maxlength="40" placeholder="میز ۱"></div><div class="field"><label for="restTableArea">بخش سالن</label><input id="restTableArea" value="سالن" maxlength="60"></div><div class="field"><label for="restTableSeats">ظرفیت</label><input id="restTableSeats" type="number" min="1" max="100" value="4"></div><div class="field full"><button class="primary" type="submit">افزودن میز</button></div></form><div id="restTables" class="metric-grid"></div></div>'+
 '<div class="panel" style="margin-top:12px" data-restaurant-page="rest-floor-reservations" data-restaurant-group="floor"><h3>رزرو میز</h3><form id="restResForm"><div class="field"><label for="restResDate">تاریخ</label><input id="restResDate" maxlength="10" required></div><div class="field"><label for="restResTime">ساعت</label><input id="restResTime" type="time" required value="20:00"></div><div class="field"><label for="restResDuration">مدت (دقیقه)</label><input id="restResDuration" type="number" min="15" max="480" value="90"></div><div class="field"><label for="restResParty">تعداد نفرات</label><input id="restResParty" type="number" min="1" max="100" value="2" required></div><div class="field"><label for="restResName">نام رزروکننده</label><input id="restResName" maxlength="120" required></div><div class="field"><label for="restResPhone">تلفن</label><input id="restResPhone" inputmode="tel" maxlength="20" required></div><div class="field"><label for="restResTable">میز</label><select id="restResTable"><option value="">بدون میز مشخص</option></select></div><div class="field"><label for="restResNote">یادداشت</label><input id="restResNote" maxlength="240"></div><div class="field full"><button class="primary" type="submit">ثبت رزرو</button></div></form><div id="restReservations"></div></div>'+
 '<div class="panel" style="margin-top:12px" data-restaurant-page="rest-order-create" data-restaurant-group="orders"><h3>ثبت سفارش جدید</h3><form id="restOrderForm"><div class="field"><label for="restService">نوع سرویس</label><select id="restService"><option value="dine_in">داخل سالن</option><option value="takeaway">بیرون‌بر</option><option value="counter">پیشخوان (سفارش حضوری)</option><option value="delivery">ارسال</option></select></div><div class="field"><label for="restTable">میز (برای سالن)</label><select id="restTable"><option value="">انتخاب میز آزاد</option></select></div><div class="field"><label for="restCovers">تعداد نفرات (اختیاری)</label><input id="restCovers" type="number" min="1" max="500" step="1" inputmode="numeric"></div><div class="field"><label for="restParty">مشتری</label><select id="restParty"><option value="">مشتری حضوری</option></select></div><div class="field"><label for="restWarehouse">انبار</label><select id="restWarehouse" required></select></div><div class="field"><label for="restWaiter">پیشخدمت</label><select id="restWaiter"><option value="">بدون پیشخدمت</option></select></div><div class="field"><label for="restCustomer">نام مشتری / گیرنده</label><input id="restCustomer" maxlength="120"></div>'+
 '<div id="restDeliveryFields" class="field full" hidden><div class="metric-grid"><div class="field"><label for="restDeliveryPhone">تلفن گیرنده</label><input id="restDeliveryPhone" inputmode="tel" maxlength="20"></div><div class="field"><label for="restCourier">نام پیک</label><input id="restCourier" maxlength="80"></div><div class="field full"><label for="restDeliveryAddress">نشانی ارسال</label><input id="restDeliveryAddress" maxlength="300"></div><div class="field"><label for="restDeliveryFee">هزینه ارسال (تومان)</label><input id="restDeliveryFee" type="number" min="0" step="1" value="0"></div></div></div>'+
 '<div class="field full"><label>اقلام سفارش</label><div id="restLines"></div><button class="secondary" id="restAddLine" type="button">＋ افزودن قلم</button></div><div class="field full"><label for="restNote">یادداشت سفارش / حساسیت غذایی</label><input id="restNote" maxlength="240"></div><div class="field full"><button class="primary" type="submit">ثبت سفارش</button></div></form></div>'+
 '<div class="panel" style="margin-top:12px" data-restaurant-page="rest-orders-open" data-restaurant-group="orders"><div class="heading"><h3>سفارش‌های باز و گردش آشپزخانه</h3><button class="secondary" id="restRefresh" type="button">به‌روزرسانی</button></div><div id="restOrders"></div></div>'+
 '<div class="panel" style="margin-top:12px" data-restaurant-page="rest-kitchen-tickets" data-restaurant-group="kitchen"><h3>تیکت‌های آشپزخانه (KOT)</h3><div id="restKitchen"></div></div>'+
 '<div class="panel" style="margin-top:12px" data-restaurant-page="rest-order-archive" data-restaurant-group="orders"><h3>سفارش‌های تسویه‌شده اخیر و فاکتورهای صادرشده</h3><div id="restInvoiceArchive"><div id="restSettled"></div></div></div>'+
 '<div class="panel" style="margin-top:12px" data-restaurant-page="rest-stock-waste" data-restaurant-group="stock"><h3>ضایعات مواد اولیه</h3><p class="hint">ضایعات به بهای میانگین موزون از انبار کسر و در حساب «هزینه ضایعات مواد غذایی» (۵۱۰۴) ثبت می‌شود. قلم ابطال‌شده‌ای که آماده‌سازی شده بود از کارت سفارش ثبت می‌شود.</p><form id="restWasteForm"><div class="field"><label for="restWasteGood">ماده / کالا</label><select id="restWasteGood" required></select></div><div class="field"><label for="restWasteWarehouse">انبار</label><select id="restWasteWarehouse" required></select></div><div class="field"><label for="restWasteQty">مقدار</label><input id="restWasteQty" type="number" min="0.001" step="0.001" required></div><div class="field"><label for="restWasteReason">علت</label><select id="restWasteReason"><option value="spoilage">فساد / تاریخ گذشته</option><option value="spill">ریختن / شکستن</option><option value="quality">کیفیت نامناسب</option><option value="other">سایر</option></select></div><div class="field full"><label for="restWasteNote">توضیح</label><input id="restWasteNote" maxlength="240"></div><div class="field full"><button class="primary" type="submit">ثبت ضایعات</button></div></form><div id="restWasteList"></div></div>'+
 '<div class="panel" style="margin-top:12px" data-restaurant-page="rest-people-tips" data-restaurant-group="people"><h3>انعام پیشخدمت‌ها</h3><p class="hint">انعام درآمد نیست و در «انعام دریافتی پرداختنی به کارکنان» (۲۳۰۴) نگهداری می‌شود؛ پرداخت به پیشخدمت از همین‌جا ثبت می‌شود.</p><div id="restTipBalances" class="metric-grid"></div><form id="restTipForm" style="margin-top:8px"><div class="field"><label for="restTipWaiter">پیشخدمت</label><select id="restTipWaiter"></select></div><div class="field"><label for="restTipAmount">مبلغ پرداخت (تومان)</label><input id="restTipAmount" type="number" min="1" step="1" required></div><div class="field"><label for="restTipAccount">از حساب</label><select id="restTipAccount"></select></div><div class="field"><button class="primary" type="submit">پرداخت انعام</button></div></form></div>'+
 '<div class="panel" style="margin-top:12px" data-restaurant-page="rest-printer" data-restaurant-group="reports"><h3>چاپگر حرارتی (ESC/POS)</h3><p class="hint">چاپ فارسی و راست‌به‌چپ روی رول ۵۸ یا ۸۰ میلی‌متری؛ عرض چاپ متناسب با انتخاب تنظیم می‌شود. در مرورگر بدون Web Serial/WebUSB یا بدون چاپگر انتخاب‌شده، چاپ معمولی باز می‌شود.</p><div class="field"><label for="restPrintWidth">عرض رول چاپگر</label><select id="restPrintWidth"><option value="58">۵۸ میلی‌متر</option><option value="80">۸۰ میلی‌متر</option></select></div><div id="restPrinterStatus"></div></div>'+
 '<div class="panel" style="margin-top:12px" data-restaurant-page="rest-daily-report" data-restaurant-group="reports"><h3>گزارش روزانه رستوران</h3><form id="restReportForm" class="report-filter-grid"><div class="field"><label for="restReportFrom">از تاریخ</label><input id="restReportFrom" maxlength="10" placeholder="۱۴۰۵/۰۹/۰۱"></div><div class="field"><label for="restReportTo">تا تاریخ</label><input id="restReportTo" maxlength="10"></div><div class="field"><button class="primary" type="submit" id="restReportRun">نمایش گزارش</button></div></form><div id="restReport" aria-live="polite"></div></div>';

 section.innerHTML+='<div class="panel" style="margin-top:12px" id="restShiftPanel" data-restaurant-page="rest-shifts" data-restaurant-group="people"><div class="heading"><h3>صندوق و شیفت کاری</h3><span class="hint">موجودی اول شیفت، فروش نقدی، پرداخت‌ها و گزارش بستن صندوق</span></div><form id="restShiftOpenForm" class="grid"><div class="field"><label for="restShiftCashier">صندوقدار شیفت</label><select id="restShiftCashier" required></select></div><div class="field"><label for="restShiftOpening">موجودی اول شیفت (تومان)</label><input id="restShiftOpening" type="number" min="0" step="1" value="0" required></div><div class="field"><label for="restShiftCashCode">صندوق</label><select id="restShiftCashCode"><option value="1001">صندوق اصلی</option><option value="1002">صندوق دوم</option></select></div><div class="field"><button class="primary" type="submit">شروع شیفت</button></div></form><div id="restShiftList" aria-live="polite"></div></div>'; section.innerHTML+='<div class="panel" style="margin-top:12px" id="restStaffPanel" data-restaurant-page="rest-staff" data-restaurant-group="people"><div class="heading"><h3>کارکنان کافه و رستوران</h3><span class="hint">ثبت کارکنان و آماده‌سازی فهرست پیشخدمت‌ها و صندوقدارها</span></div><form id="restEmployeeForm" class="grid"><div class="field"><label for="restEmployeeName">نام و نام خانوادگی</label><input id="restEmployeeName" required minlength="2" maxlength="120"></div><div class="field"><label for="restEmployeePhone">تلفن</label><input id="restEmployeePhone" maxlength="30" inputmode="tel"></div><div class="field"><label for="restEmployeeRole">سمت در کافه/رستوران</label><select id="restEmployeeRole"><option value="waiter">پیشخدمت</option><option value="cashier">صندوقدار</option><option value="barista">باریستا</option><option value="cook">آشپز</option><option value="manager">مدیر</option></select></div><div class="field"><label for="restEmployeeSalary">حقوق پایه ماهانه (تومان)</label><input id="restEmployeeSalary" type="number" min="0" step="1" value="0" required></div><div class="field"><button class="primary" type="submit">ثبت کارمند</button></div></form><div id="restEmployeeList"></div></div>';
 section.insertAdjacentHTML('beforeend',window.HesabyarRestaurantPlusUI?.panelsHtml?.()||'');
 section.insertAdjacentHTML('beforeend',window.HesabyarRestaurantBackofficeUI?.panelsHtml?.()||'');
 section.insertAdjacentHTML('beforeend',window.HesabyarDataImportUI?.panelsHtml?.()||'');
 // Convert the legacy long form into real, navigable restaurant workspaces.
 const buildRestaurantWorkspace=()=>{
  if(section.querySelector('#restWorkspaceNav'))return;
  // Break the initial restaurant setup into clear, task-sized cards without changing
  // the existing forms, IDs, handlers, storage keys, or accounting behavior.
  const setupPanel=section.querySelector('#restSetupWarehouseForm')?.closest('.panel');
  if(setupPanel&&!setupPanel.dataset.setupCards){
   const grid=setupPanel.querySelector(':scope > .grid');
   const status=setupPanel.querySelector('#restSetupStatus');
   const formGroups=[
    {id:'restSetupWarehouseForm',title:'انبارها',description:'انبار محل نگهداری مواد اولیه و محصولات را تعریف کنید.'},
    {id:'restSetupPartyForm',title:'مشتریان',description:'مشتریان پیش‌فرض و طرف‌حساب‌های فروش رستوران را ثبت کنید.'},
    {id:'restSetupGoodForm',title:'کالاها و مواد اولیه',description:'محصولات منو و مواد اولیه را با واحد، قیمت و موجودی اولیه تعریف کنید.'}
   ];
   if(grid&&formGroups.every(item=>grid.querySelector('#'+item.id))){
    const cards=document.createElement('div');cards.className='rest-setup-cards';
    cards.style.cssText='display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,260px),1fr));gap:12px;align-items:start';
    for(const item of formGroups){
     const card=document.createElement('section');card.className='panel rest-setup-card';card.dataset.restaurantPage=({restSetupWarehouseForm:'rest-setup-warehouse',restSetupPartyForm:'rest-setup-customers',restSetupGoodForm:'rest-setup-goods'})[item.id];card.dataset.restaurantGroup='setup';card.style.cssText='margin:0;min-width:0';
     const heading=document.createElement('h4');heading.textContent=item.title;
     const hint=document.createElement('p');hint.className='hint';hint.textContent=item.description;
     card.append(heading,hint,grid.querySelector('#'+item.id));cards.append(card);
    }
    grid.replaceWith(cards);
    if(status)setupPanel.append(status);
    const heading=setupPanel.querySelector(':scope > .heading h3');
    if(heading)heading.textContent='اطلاعات پایه رستوران';
    const intro=setupPanel.querySelector(':scope > .heading .hint');
    if(intro)intro.textContent='هر بخش را جداگانه تکمیل کنید؛ اطلاعات ثبت‌شده در عملیات رستوران استفاده می‌شود.';
    setupPanel.dataset.setupCards='yes';
   }
  }
  const panels=[...section.children].filter(node=>node.classList?.contains('panel'));
  if(!panels.length)return;
  const style=document.createElement('style');style.id='restWorkspaceStyle';
  style.textContent=`
   #restaurantSection .rest-workspace{display:grid;grid-template-columns: minmax(0,210px) minmax(0,1fr);gap:14px;align-items:start;margin-top:12px}
   #restaurantSection .rest-workspace-nav{position:sticky;top:12px;display:grid;gap:7px;padding:10px;background:var(--panel);border:1px solid var(--line);border-radius:16px}
   #restaurantSection .rest-workspace-nav{position:sticky;z-index:35}
   #restaurantSection .rest-workspace-primary{display:grid;gap:7px;min-width:0}
   #restaurantSection .rest-workspace-nav button[data-workspace-more-toggle]{border-color:var(--line);background:var(--panel2);font-weight:800}
   #restaurantSection .rest-workspace-more{position:absolute;inset-inline-start:0;top:calc(100% + 6px);width:min(420px,calc(100vw - 32px));display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px;padding:9px;background:var(--panel);border:1px solid var(--line);border-radius:14px;box-shadow:0 14px 36px #0005}
   #restaurantSection .rest-workspace-more[hidden]{display:none!important}
   #restaurantSection .rest-workspace-nav button{display:flex;align-items:center;gap:9px;justify-content:flex-start;text-align:right;min-height:46px;padding:10px 12px;border:1px solid transparent;border-radius:11px;background:transparent;color:var(--text);font:inherit;cursor:pointer}
   #restaurantSection .rest-workspace-nav button[aria-current=page]{background:var(--panel2);border-color:var(--gold);color:var(--gold);font-weight:800}
   #restaurantSection .rest-workspace-nav button .rest-nav-icon{width:26px;height:26px;display:grid;place-items:center;border-radius:8px;background:var(--panel2);font-size:15px;flex:none}
   #restaurantSection .rest-workspace-main{min-width:0}
   #restaurantSection .rest-workspace-page[hidden]{display:none!important}
   #restaurantSection .rest-workspace-page>.panel:first-child{margin-top:0!important}
   #restaurantSection .rest-workspace-overview{margin-top:10px}
   #restaurantSection .rest-workspace-title{display:flex;align-items:center;justify-content:space-between;gap:10px;margin:0 0 12px}
   #restaurantSection .rest-workspace-title h3{margin:0;font-size:19px;color:var(--text)}
   @media(max-width:760px){
    #restaurantSection .rest-workspace{grid-template-columns:minmax(0,1fr);gap:10px}
    #restaurantSection .rest-workspace-nav{position:sticky;top:0;z-index:30;display:flex;align-items:center;overflow:visible;gap:6px;padding:7px;border-radius:12px}
    #restaurantSection .rest-workspace-primary{display:flex;flex:1;min-width:0;overflow-x:auto;gap:6px;scrollbar-width:thin}
    #restaurantSection .rest-workspace-more{position:absolute;inset-inline-start:0;top:calc(100% + 5px);width:min(440px,calc(100vw - 24px));grid-template-columns:repeat(2,minmax(0,1fr));overflow:visible}
    #restaurantSection .rest-workspace-nav button{white-space:nowrap;min-height:42px;padding:8px 11px;flex:none}
    #restaurantSection .rest-workspace-nav button .rest-nav-icon{width:23px;height:23px}
   }
  `;
  document.head.append(style);
  const iconPaths={
    dashboard:'M3 3h8v8H3z M13 3h8v5h-8z M13 10h8v11h-8z M3 13h8v8H3z',
    orders:'M6 2h9l5 5v15H6z M14 2v6h6 M9 13h8 M9 17h8',
    floor:'M3 21V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v16 M3 10h18 M8 10v11 M16 10v11',
    menu:'M4 5h16 M4 12h16 M4 19h16',
    kitchen:'M6 21h12 M8 21V11a4 4 0 0 1 8 0v10 M4 7a8 8 0 0 1 16 0',
    stock:'M3 7 12 2l9 5v10l-9 5-9-5z M3 7l9 5 9-5 M12 12v10',
    procurement:'M3 4h2l2 12h10l3-8H6 M9 20a1 1 0 1 0 0-2 1 1 0 0 0 0 2 M17 20a1 1 0 1 0 0-2 1 1 0 0 0 0 2',
    people:'M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2 M10 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8 M20 8v6 M17 11h6',
    reports:'M4 3h16v18H4z M8 7h8 M8 11h8 M8 15h5',
    settings:'M4 4h16v16H4z M8 8h8 M8 12h8 M8 16h5',
    more:'M5 12h.01 M12 12h.01 M19 12h.01'
   };
   const CAFE_ICON={dashboard:'home',orders:'pos',floor:'tables',menu:'menu',kitchen:'kitchen',stock:'box',people:'users',reports:'reports',settings:'settings',more:'apps',club:'star',manage:'more',customers:'group'};
   const makeNavIcon=name=>{const TI=window.HesabyarCafeIcons;if(TI&&TI.has(CAFE_ICON[name]||name)){const svg=TI.element(CAFE_ICON[name]||name,20,1.8);svg.setAttribute('width','20');svg.setAttribute('height','20');return svg}const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('width','20');svg.setAttribute('height','20');svg.setAttribute('fill','none');svg.setAttribute('stroke','currentColor');svg.setAttribute('stroke-width','1.8');svg.setAttribute('stroke-linecap','round');svg.setAttribute('stroke-linejoin','round');svg.setAttribute('aria-hidden','true');const path=document.createElementNS('http://www.w3.org/2000/svg','path');path.setAttribute('d',iconPaths[name]||iconPaths.more);svg.append(path);return svg};
   const groups=[
    {id:'home',label:'امروز',icon:'dashboard'},
    {id:'orders',label:'سفارش',icon:'orders'},
    {id:'floor',label:'میزها',icon:'floor'},
    {id:'menu',label:'منو و رسپی',icon:'menu'},
    {id:'kitchen',label:'آشپزخانه',icon:'kitchen'},
    {id:'procurement',label:'خرید و تأمین',icon:'procurement'},
    {id:'stock',label:'انبار و تولید',icon:'stock'},
    {id:'setup',label:'تنظیمات پایه',icon:'settings'},
    {id:'people',label:'کارکنان و انعام',icon:'people'},
    {id:'reports',label:'گزارش و چاپ',icon:'reports'},
    {id:'other',label:'سایر ابزارها',icon:'more'}
   ];
   {const PX=window.HesabyarRestaurantPlusUI;if(PX){iconPaths.club=PX.CLUB_GROUP.path;groups.splice(groups.findIndex(g=>g.id==='people'),0,{id:PX.CLUB_GROUP.id,label:PX.CLUB_GROUP.label,icon:PX.CLUB_GROUP.icon});}}
  const workspace=document.createElement('div');workspace.className='rest-workspace';
  const nav=document.createElement('nav');nav.className='rest-workspace-nav';nav.id='restWorkspaceNav';nav.setAttribute('aria-label','بخش‌های پنل کافه و رستوران');
  const primaryNav=document.createElement('div');primaryNav.className='rest-workspace-primary';primaryNav.setAttribute('aria-label','دسترسی سریع');nav.append(primaryNav);
  const main=document.createElement('div');main.className='rest-workspace-main';
  const pages=new Map();
  const primaryWorkspaceIds=new Set(['home','orders','floor','kitchen','menu']);
  const moreWorkspaceIds=new Set(groups.filter(group=>!primaryWorkspaceIds.has(group.id)).map(group=>group.id));
  const morePanel=document.createElement('div');morePanel.className='rest-workspace-more';morePanel.id='restWorkspaceMore';morePanel.setAttribute('aria-label','سایر بخش‌های پنل');morePanel.hidden=true;
  for(const group of groups){const page=document.createElement('section');page.className='rest-workspace-page';page.dataset.workspacePage=group.id;page.hidden=group.id!=='home';const title=document.createElement('div');title.className='rest-workspace-title';const h=document.createElement('h3');h.textContent=group.label;title.append(h);page.append(title);pages.set(group.id,page);main.append(page);const button=document.createElement('button');button.type='button';button.dataset.workspaceTarget=group.id;button.setAttribute('aria-current',group.id==='home'?'page':'false');const icon=document.createElement('span');icon.className='rest-nav-icon';icon.append(makeNavIcon(group.icon));const label=document.createElement('span');label.textContent=group.label;button.append(icon,label);button.addEventListener('click',()=>showWorkspace(group.id));(primaryWorkspaceIds.has(group.id)?primaryNav:morePanel).append(button)}
  const moreToggle=document.createElement('button');moreToggle.type='button';moreToggle.dataset.workspaceMoreToggle='true';moreToggle.setAttribute('aria-controls',morePanel.id);moreToggle.setAttribute('aria-expanded','false');const moreIcon=document.createElement('span');moreIcon.className='rest-nav-icon';moreIcon.append(makeNavIcon('more'));const moreLabel=document.createElement('span');moreLabel.textContent='بیشتر';moreToggle.append(moreIcon,moreLabel);moreToggle.addEventListener('click',()=>{const open=morePanel.hidden;morePanel.hidden=!open;moreToggle.setAttribute('aria-expanded',String(open))});nav.append(moreToggle,morePanel);
  function showWorkspace(id){if(!pages.has(id))return;for(const [key,page] of pages)page.hidden=key!==id;nav.querySelectorAll('button[data-workspace-target]').forEach(button=>button.setAttribute('aria-current',button.dataset.workspaceTarget===id?'page':'false'));const showMore=moreWorkspaceIds.has(id);morePanel.hidden=!showMore;moreToggle.setAttribute('aria-expanded',String(showMore));const active=pages.get(id);const heading=active?.querySelector('.rest-workspace-title h3');if(heading){heading.tabIndex=-1;heading.focus({preventScroll:true});}section.dispatchEvent(new CustomEvent('hesabyar:workspace',{detail:{id}}));}
  section.__showRestaurantWorkspace=id=>showWorkspace(id);
  const overview=document.createElement('div');overview.className='rest-workspace-overview';
  const preserved=[...section.children].filter(node=>!node.classList?.contains('panel'));
  preserved.forEach(node=>overview.append(node));
  pages.get('home').append(overview);
  const dash=document.createElement('section');dash.className='rest-live-dashboard';
  dash.innerHTML='<div class="rest-live-head"><div><small>مدیریت کافه و رستوران</small><h2>نمای کلی عملیات</h2><p>وضعیت لحظه‌ای سالن، سفارش‌ها و آشپزخانه</p></div><span class="rest-live-mark" aria-hidden="true"></span></div><div class="rest-live-kpis" aria-live="polite"></div><div class="rest-live-tasks" aria-live="polite"><div class="rest-live-tasks-head"><h3>کارهای نیازمند رسیدگی</h3><span>بر اساس وضعیت ثبت‌شده در سیستم</span></div><div class="rest-live-task-list"></div></div><div class="rest-live-shortcuts"><button type="button" data-go="orders">سفارش جدید</button><button type="button" data-go="floor">سالن و میزها</button><button type="button" data-go="kitchen">آشپزخانه</button><button type="button" data-go="menu">مدیریت منو</button></div>';dash.querySelector('.rest-live-mark').append(makeNavIcon('dashboard'));
  const dashStyle=document.createElement('style');dashStyle.textContent=`
   #restaurantSection .rest-live-dashboard{background:linear-gradient(135deg,var(--panel),var(--panel2));border:1px solid var(--line);border-radius:18px;padding:18px;margin:0 0 14px}
   #restaurantSection .rest-live-head{display:flex;align-items:center;justify-content:space-between;gap:12px}
   #restaurantSection .rest-live-head small{color:var(--gold);font-weight:800}
   #restaurantSection .rest-live-head h2{margin:5px 0;font-size:23px}
   #restaurantSection .rest-live-head p{margin:0;color:var(--muted)}
   #restaurantSection .rest-live-mark{font-size:30px;width:58px;height:58px;display:grid;place-items:center;border-radius:16px;background:var(--panel);border:1px solid var(--line)}
   #restaurantSection .rest-live-kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(145px,1fr));gap:9px;margin:16px 0}
   #restaurantSection .rest-live-kpi{padding:12px;border:1px solid var(--line);border-radius:13px;background:var(--panel);min-width:0}
   #restaurantSection .rest-live-kpi b{display:block;font-size:24px;margin-top:5px;font-variant-numeric:tabular-nums}
   #restaurantSection .rest-live-kpi span{font-size:12px;color:var(--muted)}
   #restaurantSection .rest-live-tasks{border-top:1px solid var(--line);padding-top:12px;margin:12px 0}
   #restaurantSection .rest-live-tasks-head{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:8px}
   #restaurantSection .rest-live-tasks-head h3{margin:0;font-size:15px}
   #restaurantSection .rest-live-tasks-head span{font-size:11px;color:var(--muted)}
   #restaurantSection .rest-live-task-list{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,230px),1fr));gap:8px}
   #restaurantSection .rest-live-task{display:flex;align-items:center;justify-content:space-between;gap:10px;min-width:0;padding:10px 12px;border:1px solid var(--line);border-radius:12px;background:var(--panel)}
   #restaurantSection .rest-live-task strong{display:block;font-size:13px}
   #restaurantSection .rest-live-task small{display:block;color:var(--muted);font-size:11px;margin-top:3px}
   #restaurantSection .rest-live-task button{flex:none;min-height:36px;padding:6px 10px;border:1px solid var(--line);border-radius:9px;background:var(--panel2);color:var(--text);font:inherit;font-size:12px;font-weight:700;cursor:pointer}
   #restaurantSection .rest-live-empty{padding:12px;border:1px dashed var(--line);border-radius:12px;color:var(--muted);font-size:13px}
   #restaurantSection .rest-workspace,#restaurantSection .rest-workspace-main,#restaurantSection .rest-workspace-page{min-width:0;max-width:100%}
   #restaurantSection .rest-workspace-main{overflow-x:clip}
   #restaurantSection .rest-live-shortcuts{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px}
   #restaurantSection .rest-live-shortcuts button{min-height:44px;border:1px solid var(--line);border-radius:11px;background:var(--panel);color:var(--text);font:inherit;font-weight:700;cursor:pointer}
   @media(max-width:760px){#restaurantSection .rest-live-kpis{grid-template-columns:repeat(2,minmax(0,1fr))}#restaurantSection .rest-live-shortcuts{grid-template-columns:repeat(2,minmax(0,1fr))}#restaurantSection .rest-live-head h2{font-size:19px}}
  `;dash.prepend(dashStyle);overview.prepend(dash);
  dash.querySelectorAll('[data-go]').forEach(b=>b.addEventListener('click',()=>showWorkspace(b.dataset.go)));
  const refreshDash=()=>{try{const api=window.HesabyarBusiness,snap=api?.restaurantSnapshot?.()||{};const tables=snap.tables||[],orders=snap.orders||[],tickets=snap.tickets||[],menu=snap.menu||[],reservations=snap.reservations||[];const occupied=tables.filter(t=>t.status==='occupied'||t.currentOrderId).length;const activeOrders=orders.filter(o=>!['settled','cancelled','closed','merged'].includes(String(o.status||'').toLowerCase()));const kitchen=tickets.filter(t=>['queued','preparing','sent_to_kitchen'].includes(String(t.status||'').toLowerCase()));const activeMenu=menu.filter(m=>m.active!==false).length;let report={};try{report=api?.restaurantReport?.({from:dateNow(),to:dateNow()})||{}}catch{}const money=n=>new Intl.NumberFormat('fa-IR').format(Math.max(0,Number(n)||0))+' تومان';const average=report.orderCount>0?Math.round((Number(report.total)||0)/report.orderCount):0;const fa=n=>new Intl.NumberFormat('fa-IR').format(Math.max(0,Number(n)||0));const values=[['فروش امروز',money(report.total)],['میانگین فاکتور',money(average)],['میزهای فعال',fa(occupied)+' از '+fa(tables.length)],['سفارش‌های باز',fa(activeOrders.length)],['در جریان آشپزخانه',fa(kitchen.length)],['اقلام منو',fa(activeMenu)]];dash.querySelector('.rest-live-kpis').replaceChildren(...values.map(([label,value])=>{const card=document.createElement('div');card.className='rest-live-kpi';const span=document.createElement('span');span.textContent=label;const b=document.createElement('b');b.textContent=String(value);card.append(span,b);return card}));const today=dateNow(),todayReservations=reservations.filter(r=>r.date===today&&['booked','confirmed'].includes(String(r.status||''))),exceptions=activeOrders.filter(o=>o.status==='exception'),lowStock=typeof api?.restaurantLowStock==='function'?api.restaurantLowStock():[];const tasks=[{count:exceptions.length,label:'سفارش‌های نیازمند بررسی',detail:'سفارش‌هایی که وضعیت استثنا دارند',target:'orders',action:'بررسی سفارش‌ها'},{count:kitchen.length,label:'تیکت‌های در جریان آشپزخانه',detail:'اقلام در صف یا در حال آماده‌سازی',target:'kitchen',action:'رفتن به آشپزخانه'},{count:lowStock.length,label:'اقلام زیر نقطه سفارش',detail:'مواد اولیه و کالاهای دارای هشدار موجودی',target:'stock',action:'بررسی موجودی'},{count:todayReservations.length,label:'رزروهای فعال امروز',detail:'رزروهای ثبت‌شده یا تأییدشده',target:'floor',action:'مدیریت رزروها'}].filter(t=>t.count>0);const list=dash.querySelector('.rest-live-task-list');if(tasks.length){list.replaceChildren(...tasks.map(t=>{const row=document.createElement('div');row.className='rest-live-task';const copy=document.createElement('div'),strong=document.createElement('strong'),small=document.createElement('small'),btn=document.createElement('button');strong.textContent=t.label+' · '+new Intl.NumberFormat('fa-IR').format(t.count);small.textContent=t.detail;copy.append(strong,small);btn.type='button';btn.textContent=t.action;btn.addEventListener('click',()=>showWorkspace(t.target));row.append(copy,btn);return row}))}else{const empty=document.createElement('div');empty.className='rest-live-empty';empty.textContent='مورد فوری برای رسیدگی ثبت نشده است.';list.replaceChildren(empty)}}catch{}};
  refreshDash();
  section.__refreshRestaurantDashboard=refreshDash;

  for(const panel of panels){const groupId=panel.dataset.restaurantGroup;const group=groups.find(g=>g.id===groupId&&g.id!=='home'&&g.id!=='other');if(!group){panel.dataset.restaurantGroup='other';console.warn('[HesabYar] Unclassified restaurant panel:',panel.dataset.restaurantPage||panel.id||'unknown');pages.get('other').append(panel);continue;}pages.get(group.id).append(panel)}
  for(const group of groups){if(group.id==='home')continue;const page=pages.get(group.id);if(page&&!page.querySelector('.panel')){page.remove();pages.delete(group.id);nav.querySelector('[data-workspace-target="'+group.id+'"]')?.remove()}}
  // بازطراحی کافه (فاز ۱): صفحه هاب «مدیریت» و «مشتریان»؛ ترتیب ناوبری: چهار مقصد روزانه، سپس مدیریت و زیرصفحه‌هایش.
  for(const extra of [{id:'manage',label:'مدیریت',icon:'manage'},{id:'customers',label:'مشتریان',icon:'customers'}]){if(pages.has(extra.id))continue;const page=document.createElement('section');page.className='rest-workspace-page';page.dataset.workspacePage=extra.id;page.hidden=true;const title=document.createElement('div');title.className='rest-workspace-title';const h=document.createElement('h3');h.textContent=extra.label;title.append(h);page.append(title);pages.set(extra.id,page);main.append(page);const button=document.createElement('button');button.type='button';button.dataset.workspaceTarget=extra.id;button.setAttribute('aria-current','false');const icon=document.createElement('span');icon.className='rest-nav-icon';icon.append(makeNavIcon(extra.icon));const label=document.createElement('span');label.textContent=extra.label;button.append(icon,label);button.addEventListener('click',()=>showWorkspace(extra.id));if(extra.id==='manage')primaryNav.append(button);else{moreWorkspaceIds.add(extra.id);morePanel.append(button)}}
  {const order=['home','floor','orders','kitchen','manage','menu','stock','customers','club','people','reports','setup','other'];const buttons=[...nav.querySelectorAll('button[data-workspace-target]')];const rank=b=>{const i=order.indexOf(b.dataset.workspaceTarget);return i<0?order.length:i};buttons.sort((a,b)=>rank(a)-rank(b));const heading=document.createElement('div');heading.className='rest-nav-section';heading.textContent='کسب‌وکار';heading.setAttribute('aria-hidden','true');for(const b of buttons){if(b.dataset.workspaceTarget==='manage')nav.append(heading);nav.append(b)}}
  workspace.append(nav,main);section.append(workspace);
 };
 buildRestaurantWorkspace();
 const el=x=>document.getElementById(x);
 const restaurantRoleEmployees=role=>employeesActive().filter(x=>!x.restaurantRole||x.restaurantRole===role||x.restaurantRole==='manager');
 const make=(tag,props={},children=[])=>{const n=document.createElement(tag);for(const [k,v] of Object.entries(props)){if(k==='text')n.textContent=v;else if(k==='aria')n.setAttribute('aria-label',v);else if(k==='style')n.style.cssText=v;else n[k]=v}for(const c of children)if(c)n.append(c);return n};
 const button=(label,fn,cls='secondary',aria)=>{const b=make('button',{type:'button',className:cls,text:label});if(aria)b.setAttribute('aria-label',aria);b.addEventListener('click',fn);return b};
 const fill=(select,rows,placeholder)=>{const prev=select.value;select.replaceChildren();if(placeholder!==undefined)select.append(make('option',{value:'',text:placeholder}));for(const r of rows)select.append(make('option',{value:r.id,text:r.name}));if([...select.options].some(o=>o.value===prev))select.value=prev};
 const saleGoods=()=>goods.filter(x=>x.kind==='goods'&&x.active!==false);
 const run=async(fn,ok,options={})=>{busy++;try{const r=await fn();if(options.flush!==false)await window.HesabyarVault?.flush?.();busy--;markClean();render();if(ok)notify(typeof ok==='function'?ok(r):ok);return r}catch(e){busy--;notify(e.message,true)}};
 const PRINT_WIDTH_KEY='hesabyar_restaurant_print_width_v1';
 const printWidth=()=>el('restPrintWidth')?.value==='58'?'58':'80';
 const sizedHtml=(html)=>{const w=printWidth(),explicitWidth=/<body[^>]*data-print-width="(58|80)"/.test(html);if(explicitWidth)return html;const page='@page{size:'+w+'mm auto;margin:'+(w==='58'?3:4)+'mm}';let out=/@page\{[^}]*\}/.test(html)?html.replace(/@page\{[^}]*\}/,page):html.replace('<style>','<style>'+page);if(!/<style>/.test(out))out=out.replace('</head>','<style>'+page+'</style></head>');return out.replace(/<body(?![^>]*data-print-ready)/,'<body data-print-ready="yes" data-print-width="'+w+'"')};
 const printHtml=(html,kind,ref)=>{const w=window.open('','_blank','width=420,height=700');if(!w)throw Error('پنجره چاپ باز نشد؛ اجازه باز شدن پنجره را بده.');w.document.open();w.document.write(sizedHtml(html));w.document.close();w.focus();setTimeout(()=>{try{if(!w.closed)w.print()}catch{}},300);if(kind){try{api.recordRestaurantPrint(kind,ref)}catch(e){notify(e.message,true)}}return w};
 const printGuestInvoice=async(order,guestNo)=>{
  const guest=order&&order.split&&order.split.guests&&order.split.guests.find(x=>Number(x.guest)===Number(guestNo));
  if(!guest||guest.status!=='settled'||!guest.invoiceId)throw Error('فاکتور تسویه‌شده این مهمان پیدا نشد.');
  const invoice=invoices.find(x=>x.id===guest.invoiceId)||JSON.parse(localStorage.getItem(K.invoices)||'[]').find(x=>x.id===guest.invoiceId);
  if(!invoice)throw Error('سند فاکتور مهمان در دفتر فروش پیدا نشد.');
  const safe=C.escapeHtml,rows=(invoice.lines||[]).map(line=>'<tr><td>'+safe(line.name||line.title||'قلم سفارش')+'</td><td>'+safe(qtyFmt(line.quantity||0))+'</td><td>'+safe(fmt(line.unitPrice||0))+'</td><td>'+safe(fmt(line.total??Math.max(0,Number(line.quantity||0)*Number(line.unitPrice||0)-Number(line.discount||0))))+'</td></tr>').join('');
  const payments=(guest.payments||[]).map(p=>'<tr><td>پرداخت · '+safe(payLabel(p))+'</td><td colspan="3">'+safe(fmt(p.amount||0))+' تومان</td></tr>').join('');
  const sum=(label,value)=>'<tr><th colspan="3">'+safe(label)+'</th><td>'+safe(fmt(value||0))+'</td></tr>';
  const body='<h1>فاکتور فروش · مهمان '+safe(guest.guest)+'</h1><p>سفارش '+safe(order.number)+' · فاکتور '+safe(guest.invoiceNumber||invoice.number)+'<br>'+safe(guest.businessDate||invoice.date||dateNow())+' · '+safe(order.tableName||C.SERVICE_TYPES[order.serviceType]||'')+'</p><table><thead><tr><th>شرح</th><th>تعداد</th><th>فی</th><th>مبلغ</th></tr></thead><tbody>'+rows+'</tbody></table><table>'+sum('جمع فاکتور',guest.total)+sum('پرداخت‌شده',guest.paid)+sum('مانده',guest.due)+payments+'</table><p>از انتخاب شما سپاسگزاریم.</p>';
  const html='<!doctype html><html lang="fa" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>فاکتور '+safe(guest.invoiceNumber||invoice.number)+'</title><style>body{font-family:Tahoma,Arial,sans-serif;direction:rtl;color:#111;margin:0 auto;padding:12px;width:calc(100% - 24px);max-width:520px}h1{text-align:center;font-size:18px}p{font-size:12px;line-height:1.9;text-align:center}table{width:100%;border-collapse:collapse;margin:12px 0;font-size:11px}th,td{border-bottom:1px solid #bbb;padding:7px 3px;text-align:right}th:last-child,td:last-child{text-align:left}@media print{body{width:auto;margin:0}}</style></head><body>'+body+'</body></html>';
  const pref=P?P.readPreference():null,sup=P?P.support():{serial:false,usb:false};
  if(pref&&(sup.serial||sup.usb)){
   try{
    if(!P.guestInvoiceLayout)throw Error('چیدمان چاپ فاکتور مهمان در دسترس نیست.');
    const layout=P.guestInvoiceLayout(order,guest,invoice,{fmt, dateText:guest.businessDate||invoice.date||dateNow()});
    const bytes=P.jobFromLayout(layout,{feed:4,width:printWidth()==='58'?384:576});
    const sent=await P.sendToPrinter(bytes,{allowPick:false});
    if(sent.sent){try{api.recordRestaurantPrint('invoice',guest.invoiceId)}catch(e){notify(e.message,true)}notify('فاکتور مهمان به چاپگر حرارتی ارسال شد.');return 'escpos'}
   }catch(e){notify('چاپ حرارتی فاکتور مهمان ناموفق بود ('+e.message+')؛ چاپ معمولی باز می‌شود.',true)}
  }
  return printHtml(html,'invoice',guest.invoiceId);
 };
 const accounts=()=>{const out=[{id:'1001',name:'صندوق اصلی · 1001'},{id:'1002',name:'صندوق دوم · 1002'}];for(const b of banks.filter(x=>x.active!==false))if(!out.some(o=>o.id===String(b.accountCode)))out.push({id:String(b.accountCode),name:b.name+' · '+b.accountCode});return out};
 const statusFa={open:'باز',sent_to_kitchen:'ارسال‌شده',preparing:'در حال آماده‌سازی',ready:'آماده',served:'سرو شد',exception:'نیازمند بررسی',queued:'در صف',cancelled:'لغو'};
 const goodSelect=(aria)=>{const s=make('select',{required:true,aria});s.append(make('option',{value:'',text:'انتخاب کالا'}));for(const g of saleGoods())s.append(make('option',{value:g.id,text:g.name}));return s};
 const addIngredient=()=>{const s=make('select',{className:'rest-ing-good',aria:'ماده اولیه'});s.append(make('option',{value:'',text:'انتخاب ماده اولیه'}));for(const g of saleGoods())s.append(make('option',{value:g.id,text:g.name+' ('+(g.unit||'')+')'}));const q=make('input',{type:'number',min:'0.001',step:'0.001',value:'1',className:'rest-ing-qty',aria:'مقدار مصرف'});const row=make('div',{className:'rest-ing-line',style:'display:grid;grid-template-columns:minmax(140px,2fr) minmax(80px,1fr) auto;gap:8px;margin:8px 0'},[s,q]);row.append(button('حذف',()=>row.remove()));el('restMenuIngredients').append(row)};
 const addLine=()=>{const goodsList=saleGoods(),row=make('div',{className:'rest-order-line',style:'display:grid;grid-template-columns:minmax(140px,2fr) minmax(70px,1fr) minmax(100px,1fr) minmax(120px,1.5fr) minmax(120px,1.5fr) auto;gap:8px;margin:8px 0'});const good=goodSelect('کالای منو');good.classList.add('rest-line-good');fillOrderGoods(good,'');const qty=make('input',{type:'number',min:'0.001',step:'0.001',value:'1',required:true,className:'rest-line-qty',aria:'تعداد'});const price=make('input',{type:'number',min:'0',step:'1',required:true,className:'rest-line-price',aria:'قیمت واحد'});const note=make('input',{maxLength:240,className:'rest-line-note',aria:'یادداشت قلم',placeholder:'یادداشت (مثلاً کم‌شکر)'});const mods=make('input',{maxLength:300,className:'rest-line-mods',aria:'افزودنی‌ها',placeholder:'افزودنی‌ها با ویرگول'});const modBox=make('div',{className:'rest-line-modopts',hidden:true});modBox.setAttribute('aria-label','افزودنی‌های قلم');good.onchange=()=>{const g=menuGood(good.value);price.value=String(g?.price||0);modifierChoices(modBox,good.value)};const hold=make('label',{className:'rest-chip'},[make('input',{type:'checkbox',className:'rest-line-hold'}),document.createTextNode('ارسال بعدی')]);hold.title='نگه‌داشتن برای ارسال بعدی (کورس بعد)';row.append(good,qty,price,note,mods,hold,button('حذف',()=>row.remove()),modBox);el('restLines').append(row);const firstOption=[...good.options].find(o=>o.value);if(goodsList.length&&firstOption){good.value=firstOption.value;good.dispatchEvent(new Event('change'))}};
 const syncService=()=>{const svc=el('restService').value;el('restDeliveryFields').hidden=svc!=='delivery';el('restTable').disabled=svc!=='dine_in';if(svc!=='dine_in')el('restTable').value=''};
 const billText=(bill)=>'جمع اقلام: '+fmt(bill.subtotal)+(bill.discount?' · تخفیف: '+fmt(bill.discount):'')+(bill.serviceCharge?' · حق سرویس: '+fmt(bill.serviceCharge):'')+(bill.deliveryFee?' · ارسال: '+fmt(bill.deliveryFee):'')+(bill.tax?' · مالیات: '+fmt(bill.tax):'')+' · قابل پرداخت: '+fmt(bill.total)+' تومان';
 /* ---------- فاز دوم: رابط کاربری ---------- */
 const O=OPS(),P=window.HesabyarEscPos||null;
 const employeesActive=()=>{
  // Employee writes are committed through the shared business store. Read the
  // persisted collection for panel refreshes so role selectors cannot retain a
  // stale module snapshot after a successful write or vault flush.
  let rows=employees;
  try{const stored=JSON.parse(localStorage.getItem('hesabyar_business_employees_v1')||'null');if(Array.isArray(stored))rows=stored}catch{}
  return rows.filter(e=>e&&e.active!==false);
 };
 const menuRows=()=>restaurantMenu();
 const reqId=prefix=>prefix+'-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,8);
 let uiDirty=false,busy=0,kdsOpen=false,kdsTimer=0,kdsTick=0,kdsSig='',pendingExternal=false;
 restaurantUiHooks.isBusy=()=>busy>0;
 const banner=el('restSyncBanner');
 const markClean=()=>{uiDirty=false};
 const isOpen=()=>section.classList.contains('menu-page-open')||kdsOpen;
 /* گروه‌بندی کالاهای قابل سفارش بر اساس دسته منو؛ اقلام ناموجود (۸۶) در ورود سفارش نمایش داده نمی‌شوند. */
 function fillOrderGoods(select,keep){
  const prev=keep===undefined?select.value:keep,menu=menuRows(),goods=new Set(saleGoods().map(g=>g.id));
  select.replaceChildren(make('option',{value:'',text:'انتخاب از منوی رستوران'}));
  // سفارش رستوران فقط باید از اقلام فعالِ منوی تأییدشده ساخته شود؛ کالاهای عمومی انبار/فروش
  // تا زمانی که صراحتاً به منوی رستوران پیوند نخورده‌اند، نباید در صندوق سفارش ظاهر شوند.
  for(const group of O.groupMenuByCategory(menu.filter(m=>m.available!==false&&goods.has(m.goodsId)))){const og=make('optgroup',{label:group.category});for(const m of group.items)og.append(make('option',{value:m.goodsId,text:m.name}));select.append(og)}
  if([...select.options].some(o=>o.value===prev))select.value=prev;
 }
 function modifierChoices(box,goodsId){
  box.replaceChildren();const row=menuRows().find(m=>m.goodsId===goodsId);const mods=row?.modifiers||[];
  box.hidden=!mods.length;
  for(const m of mods){const cb=make('input',{type:'checkbox',value:m.id,className:'rest-mod-choice'});cb.setAttribute('aria-label','افزودنی '+m.name);const lab=make('label',{className:'rest-chip'},[cb,make('span',{text:m.name+(m.price?' (+'+fmt(m.price)+')':'')})]);box.append(lab)}
 }
 const selectedModifiers=row=>[...row.querySelectorAll('.rest-mod-choice:checked')].map(x=>x.value);
 function modifierEditorRow(container,m={}){
  const name=make('input',{maxLength:60,value:m.name||'',className:'rest-mod-name',aria:'نام افزودنی',placeholder:'نام افزودنی (مثلاً شات اضافه)'});
  const price=make('input',{type:'number',min:'0',step:'1',value:String(m.price||0),className:'rest-mod-price',aria:'مبلغ افزودنی'});
  const ing=make('select',{className:'rest-mod-ing',aria:'کالای مصرفی افزودنی'});ing.append(make('option',{value:'',text:'بدون مصرف ماده'}));for(const g of saleGoods())ing.append(make('option',{value:g.id,text:g.name+' ('+(g.unit||'')+')'}));
  const first=(m.ingredients||[])[0];if(first)ing.value=first.goodsId;
  const qty=make('input',{type:'number',min:'0.001',step:'0.001',value:String(first?first.quantity:''),className:'rest-mod-qty',aria:'میزان کالای افزودنی',placeholder:'مقدار'});
  const r=make('div',{className:'rest-mod-line',style:'display:grid;grid-template-columns:minmax(120px,2fr) minmax(90px,1fr) minmax(120px,2fr) minmax(80px,1fr) auto;gap:8px;margin:6px 0'},[name,price,ing,qty]);
  r.append(button('حذف',()=>r.remove(),'smallbtn'));container.append(r);return r;
 }
 const collectModifiers=container=>[...container.querySelectorAll('.rest-mod-line')].map(r=>({name:r.querySelector('.rest-mod-name').value,price:Number(r.querySelector('.rest-mod-price').value||0),ingredients:r.querySelector('.rest-mod-ing').value?[{goodsId:r.querySelector('.rest-mod-ing').value,quantity:Number(r.querySelector('.rest-mod-qty').value)}]:[]})).filter(x=>String(x.name).trim());
 /* چاپ: اگر چاپگر حرارتی به‌خاطرسپرده شده و مرورگر پشتیبانی می‌کند ESC/POS، وگرنه چاپ HTML. */
 async function printDoc(kind,orderId,options={}){
  const pref=P?P.readPreference():null,sup=P?P.support():{serial:false,usb:false};
  const auditRef=options.auditRef||orderId;
  const html=()=>kind==='kot'?api.restaurantKotHtml(orderId,options):api.restaurantBillHtml(orderId,options);
  if(!pref||!(sup.serial||sup.usb)){printHtml(html(),kind,auditRef);return 'html'}
  try{const bytes=P.jobFromLayout(api.restaurantEscPosLayout(kind,orderId,options),{feed:4,width:printWidth()==='58'?384:576});const r=await P.sendToPrinter(bytes,{allowPick:false});if(r.sent){try{api.recordRestaurantPrint(kind,auditRef)}catch{}notify((kind==='kot'?'KOT':'صورت‌حساب')+' به چاپگر حرارتی ارسال شد.');return 'escpos'}}catch(e){notify('چاپ حرارتی ناموفق بود ('+e.message+')؛ چاپ معمولی باز می‌شود.',true)}
  printHtml(html(),kind,auditRef);return 'html';
 }
 const printBtn=(label,kind,orderId,cls='secondary')=>button(label,()=>{printDoc(kind,orderId).catch(e=>notify(e.message,true))},cls);
 function renderPrinter(){
  const widthSelect=el('restPrintWidth');if(widthSelect){const saved=localStorage.getItem(PRINT_WIDTH_KEY);widthSelect.value=saved==='58'?'58':'80';widthSelect.onchange=()=>localStorage.setItem(PRINT_WIDTH_KEY,widthSelect.value)}
  const box=el('restPrinterStatus');if(!box)return;box.replaceChildren();
  const sup=P?P.support():{serial:false,usb:false},pref=P?P.readPreference():null;
  box.append(make('p',{className:'hint',text:'پشتیبانی مرورگر: Web Serial '+(sup.serial?'✓':'✗')+' · WebUSB '+(sup.usb?'✓':'✗')+(pref?' · چاپگر انتخاب‌شده: '+(pref.kind==='usb'?'USB':'Serial')+(pref.label?' ('+pref.label+')':''):' · چاپگری انتخاب نشده؛ چاپ معمولی (HTML) استفاده می‌شود.')}));
  const row=make('div',{className:'actions',style:'display:flex;flex-wrap:wrap;gap:8px'});
  if(sup.serial)row.append(button('انتخاب چاپگر Serial',()=>run(async()=>{await P.choosePrinter('serial');renderPrinter()},'چاپگر Serial ذخیره شد.')));
  if(sup.usb)row.append(button('انتخاب چاپگر USB',()=>run(async()=>{await P.choosePrinter('usb');renderPrinter()},'چاپگر USB ذخیره شد.')));
  if(pref)row.append(button('فراموش کردن چاپگر',()=>run(()=>{P.writePreference(null);renderPrinter()},'تنظیم چاپگر حذف شد.'),'secondary danger'));
  box.append(row);
 }
 /* ---------- تقسیم صورت‌حساب در کارت سفارش ---------- */
 /* مبلغ، حساب و انعامِ مهمانی که هنوز تسویه نشده با رندر مجدد (مثلاً پس از ذخیره تسویه مهمان دیگر) پاک نمی‌شود؛
    وگرنه حسابی که صندوق‌دار در همان لحظه انتخاب کرده بی‌صدا به حساب پیش‌فرض برمی‌گشت. */
 const guestDrafts=new Map();
 function splitSection(order,bill){
  const box=make('div',{className:'rest-split',style:'margin-top:10px;border-top:1px dashed var(--line);padding-top:8px'});
  box.append(make('strong',{text:'تقسیم صورت‌حساب بین مهمانان'}));
  if(order.split&&order.split.guests&&order.split.guests.length){
   const s=order.split;box.append(make('p',{className:'hint',text:'روش: '+(s.mode==='equal'?'مساوی':'بر اساس قلم و مقدار')+' · جمع سهم‌ها: '+fmt(s.total)+' تومان'+(s.taxRoundingDelta?' · اختلاف گرد کردن مالیات: '+fmt(s.taxRoundingDelta):'')}));
   for(const g of s.guests){
    const row=make('div',{className:'actions rest-guest',style:'display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-top:6px'});row.dataset.guest=String(g.guest);
    row.append(make('span',{text:'مهمان '+g.guest+': '+g.lines.map(l=>l.name+' × '+qtyFmt(l.quantity)).join('، ')+' · '+fmt(g.total)+' تومان'+(g.loyaltyDiscount?' · امتیاز باشگاه −'+fmt(g.loyaltyDiscount):'')+(g.status==='settled'?' · تسویه شد ('+g.invoiceNumber+')'+(g.due?' · مانده '+fmt(g.due):''):'')}));
    if(g.status!=='settled'){
     const dk=order.id+':'+g.guest,draft=guestDrafts.get(dk)||{};
     const amt=make('input',{type:'number',min:'0',step:'1',value:draft.amount!==undefined?draft.amount:String(g.total),aria:'مبلغ مهمان '+g.guest,style:'max-width:150px'});
     const acc=make('select',{aria:'حساب مهمان '+g.guest});fill(acc,accounts());if(draft.cashCode&&[...acc.options].some(o=>o.value===draft.cashCode))acc.value=draft.cashCode;
     const tip=make('input',{type:'number',min:'0',step:'1',value:draft.tip!==undefined?draft.tip:'0',aria:'انعام مهمان '+g.guest,style:'max-width:120px'});
     const keep=()=>guestDrafts.set(dk,{amount:amt.value,cashCode:acc.value,tip:tip.value});
     amt.addEventListener('input',keep);acc.addEventListener('change',keep);tip.addEventListener('input',keep);
     row.append(amt,acc,tip,button('تسویه مهمان '+g.guest,()=>run(async()=>{const r=await api.settleRestaurantGuest(order.id,g.guest,{date:dateNow(),payments:[{amount:Number(amt.value),cashCode:acc.value}],tip:Number(tip.value)?{amount:Number(tip.value),cashCode:acc.value}:null});guestDrafts.delete(dk);api.refresh();return r},r=>'فاکتور '+r.invoice.number+' صادر شد'+(r.allSettled?'؛ همه مهمانان تسویه شدند.':'.')),'primary'));
    }
    box.append(row);
   }
   if(!s.guests.some(g=>g.invoiceId))box.append(button('لغو تقسیم',()=>run(()=>api.cancelRestaurantSplit(order.id),'تقسیم لغو شد.'),'secondary'));
   return box;
  }
  const count=make('input',{type:'number',min:'2',max:'30',step:'1',value:'2',aria:'تعداد مهمانان',style:'max-width:110px'});
  const mode=make('select',{aria:'روش تقسیم'});mode.append(make('option',{value:'equal',text:'سهم مساوی'}),make('option',{value:'items',text:'بر اساس قلم و مقدار'}));
  const grid=make('div',{className:'table-wrap rest-split-grid'});
  const drawGrid=()=>{grid.replaceChildren();if(mode.value!=='items')return;const N=Math.max(2,Math.min(30,Number(count.value)||2));const t=make('table'),b=make('tbody');t.append(make('thead',{},[make('tr',{},['قلم','تعداد',...Array.from({length:N},(_,i)=>'مهمان '+(i+1))].map(x=>make('th',{text:x})))]));bill.lines.filter(x=>x.state!=='void').forEach(x=>{const tr=make('tr',{},[make('td',{text:x.name}),make('td',{text:qtyFmt(x.quantity)})]);for(let g=1;g<=N;g++){const inp=make('input',{type:'number',min:'0',step:'0.001',value:g===1?String(x.quantity):'0',className:'rest-split-qty',aria:'سهم مهمان '+g+' از '+x.name,style:'max-width:90px'});inp.dataset.line=String(x.index);inp.dataset.guest=String(g);tr.append(make('td',{},[inp]))}b.append(tr)});t.append(b);grid.append(t)};
  mode.onchange=drawGrid;count.oninput=drawGrid;
  const hasPoints=!!(order.loyaltyRedeem&&order.loyaltyRedeem.points>0);
  const lg=make('select',{aria:'مهمان استفاده‌کننده از امتیاز',title:'تخفیف امتیاز باشگاه فقط روی فاکتور این مهمان می‌نشیند'});
  const drawLg=()=>{const N=Math.max(2,Math.min(30,Number(count.value)||2)),prev=lg.value||String(order.loyaltyRedeem?.guest||1);lg.replaceChildren(...Array.from({length:N},(_,i)=>make('option',{value:String(i+1),text:'امتیاز برای مهمان '+(i+1)})));lg.value=Number(prev)<=N?prev:'1'};
  if(hasPoints){drawLg();count.addEventListener('input',drawLg)}
  box.append(make('div',{className:'actions',style:'display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-top:6px'},[count,mode,hasPoints?lg:null,button('تقسیم صورت‌حساب',()=>run(()=>api.createRestaurantSplit(order.id,{mode:mode.value,guests:Number(count.value),...(hasPoints?{loyaltyGuest:Number(lg.value)}:{}),assignments:[...grid.querySelectorAll('.rest-split-qty')].map(i=>({lineIndex:Number(i.dataset.line),guest:Number(i.dataset.guest),quantity:Number(i.value||0)}))}),s=>'صورت‌حساب بین '+s.guestCount+' مهمان تقسیم شد.'))]),grid);
  return box;
 }
 /* ---------- برگشت / استرداد سفارش تسویه‌شده ---------- */
 function refundForm(o){
  const box=make('div',{className:'panel rest-refund',style:'margin:8px 0'});
  const sources=o.split&&o.split.guests&&o.split.guests.some(g=>g.invoiceId)?o.split.guests.filter(g=>g.invoiceId).map(g=>({id:g.invoiceId,name:'مهمان '+g.guest+' · '+g.invoiceNumber})):[{id:o.invoiceId,name:o.settlement?.invoiceNumber||''}];
  const src=make('select',{aria:'فاکتور مبدأ برگشت'});fill(src,sources);
  const lines=make('div',{className:'table-wrap'}),reason=make('input',{maxLength:240,aria:'دلیل برگشت',placeholder:'دلیل برگشت (الزامی)'});
  const restock=make('input',{type:'checkbox',checked:true});restock.setAttribute('aria-label','بازگرداندن مواد اولیه و کالا به انبار');
  const amount=make('input',{type:'number',min:'0',step:'1',aria:'مبلغ استرداد',placeholder:'مبلغ استرداد (خالی = کل)',style:'max-width:170px'});
  const acc=make('select',{aria:'حساب استرداد'});fill(acc,accounts());
  const draw=()=>{lines.replaceChildren();const inv=invoices.find(x=>x.id===src.value);if(!inv)return;const done=O.refundedMilli(o.refunds||[],inv.id);const t=make('table'),b=make('tbody');t.append(make('thead',{},[make('tr',{},['قلم','فروخته','قابل برگشت','مقدار برگشت'].map(x=>make('th',{text:x})))]));inv.lines.forEach((l,i)=>{const left=Math.round((Number(l.baseQuantity??l.quantity)*1000-(done[i]||0)))/1000;const q=make('input',{type:'number',min:'0',max:String(left),step:'0.001',value:'0',className:'rest-refund-qty',aria:'مقدار برگشت '+l.name,disabled:left<=0,style:'max-width:100px'});q.dataset.index=String(i);b.append(make('tr',{},[make('td',{text:l.name}),make('td',{text:qtyFmt(l.quantity)}),make('td',{text:qtyFmt(left)}),make('td',{},[q])]))});t.append(b);lines.append(t)};
  src.onchange=draw;draw();
  const rid=reqId('refund');
  const submit=full=>run(async()=>{const req={invoiceId:src.value,reason:reason.value,restock:restock.checked,requestId:rid+(full?'-full':''),date:dateNow()};if(amount.value!=='')req.payments=[{cashCode:acc.value,amount:Number(amount.value)}];else req.cashCode=acc.value;if(full)req.full=true;else req.lines=[...lines.querySelectorAll('.rest-refund-qty')].map(q=>({invoiceLineIndex:Number(q.dataset.index),quantity:Number(q.value||0)})).filter(x=>x.quantity>0);const r=await api.refundRestaurantOrder(o.id,req);api.refresh();return r},r=>'برگشت '+r.refund.invoiceNumber+' به مبلغ '+fmt(r.refund.total)+' تومان ثبت شد'+(r.refund.restock?'؛ موجودی بازگشت.':'؛ به ضایعات رفت.')+(r.refund.pointsRestored?' '+fmt(r.refund.pointsRestored)+' امتیاز استفاده‌شده به مشتری برگشت.':'')+(r.refund.pointsReversed?' '+fmt(r.refund.pointsReversed)+' امتیاز کسب‌شده کم شد.':''));
  box.append(make('strong',{text:'برگشت / استرداد سفارش '+o.number}),make('div',{className:'actions',style:'display:flex;flex-wrap:wrap;gap:8px;margin:6px 0'},[src]),lines,
   make('div',{className:'actions',style:'display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-top:6px'},[reason,make('label',{className:'rest-chip'},[restock,make('span',{text:'بازگرداندن مواد اولیه/کالا به انبار'})]),amount,acc,button('ثبت برگشت',()=>submit(false),'primary'),button('برگشت کامل باقیمانده',()=>submit(true),'secondary danger')]));
  if((o.refunds||[]).length)box.append(make('p',{className:'hint',text:'برگشت‌های قبلی: '+o.refunds.map(r=>r.invoiceNumber+' ('+fmt(r.total)+')').join('، ')}));
  return box;
 }
 /* ---------- رزرو ---------- */
 const resStatusFa=O.RESERVATION_STATUS;
 function renderReservations(snap){
  const list=el('restReservations');if(!list)return;list.replaceChildren();
  fill(el('restResTable'),snap.tables.filter(x=>x.active!==false).map(x=>({id:x.id,name:x.name+' · '+x.area+' · '+x.seats+' نفر'})),'بدون میز مشخص');
  const rows=snap.reservations.slice().sort((a,b)=>(a.date+a.time).localeCompare(b.date+b.time));
  if(!rows.length){list.append(make('p',{className:'empty',text:'رزروی ثبت نشده است.'}));return}
  for(const r of rows){
   const row=make('div',{className:'tx rest-reservation'});row.dataset.reservation=r.name;
   row.append(make('span',{text:r.date+' · '+r.time+' ('+r.durationMinutes+' دقیقه) · '+r.name+' · '+r.partySize+' نفر · '+r.phone+(r.tableName?' · '+r.tableName:'')+' · '+(resStatusFa[r.status]||r.status)}));
   const acts=make('div',{className:'actions',style:'display:flex;flex-wrap:wrap;gap:6px'});
   if(r.status==='booked')acts.append(button('تأیید',()=>run(()=>api.setRestaurantReservationStatus(r.id,'confirmed'),'رزرو تأیید شد.'),'smallbtn','تأیید رزرو '+r.name));
   if(['booked','confirmed'].includes(r.status)){acts.append(button('نشاندن و باز کردن سفارش',()=>run(()=>api.seatRestaurantReservation(r.id,{warehouseId:el('restWarehouse').value||undefined,waiterId:el('restWaiter').value||null}),x=>'مهمان نشست؛ سفارش '+x.order.number+' باز شد.'),'smallbtn','نشاندن رزرو '+r.name),button('لغو',()=>run(()=>api.setRestaurantReservationStatus(r.id,'cancelled'),'رزرو لغو شد.'),'smallbtn danger','لغو رزرو '+r.name),button('نیامد',()=>run(()=>api.setRestaurantReservationStatus(r.id,'no_show'),'عدم حضور ثبت شد.'),'smallbtn','عدم حضور '+r.name))
    // ویرایش رزرو فعال (تاریخ، ساعت، مدت، تعداد، میز) با همان کنترل تداخل
    const ed=make('details',{className:'rest-res-edit'});ed.append(make('summary',{text:'ویرایش'}));
    const dt=make('input',{value:r.date,maxLength:10,aria:'تاریخ رزرو '+r.name,style:'max-width:120px'}),tm=make('input',{type:'time',value:r.time,aria:'ساعت رزرو '+r.name}),du=make('input',{type:'number',min:'15',max:'600',step:'5',value:String(r.durationMinutes),aria:'مدت رزرو '+r.name,style:'max-width:90px'}),ps=make('input',{type:'number',min:'1',max:'100',step:'1',value:String(r.partySize),aria:'تعداد نفرات رزرو '+r.name,style:'max-width:80px'}),tb=make('select',{aria:'میز رزرو '+r.name});
    fill(tb,snap.tables.filter(x=>x.active!==false).map(x=>({id:x.id,name:x.name+' · '+x.area})),'بدون میز مشخص');tb.value=r.tableId||'';
    ed.append(make('div',{className:'actions',style:'display:flex;flex-wrap:wrap;gap:6px;margin-top:6px'},[dt,tm,du,ps,tb,button('ذخیره رزرو',()=>run(()=>api.updateRestaurantReservation(r.id,{date:dt.value,time:tm.value,durationMinutes:Number(du.value),partySize:Number(ps.value),tableId:tb.value||null}),'رزرو به‌روز شد.'),'smallbtn primary','ذخیره ویرایش رزرو '+r.name)]));
    acts.append(ed)}
   row.append(acts);list.append(row);
  }
 }
 /* ---------- ضایعات و انعام ---------- */
 function renderWasteAndTips(snap){
  const wg=el('restWasteGood');if(wg){const prev=wg.value;wg.replaceChildren(make('option',{value:'',text:'انتخاب ماده/کالا'}));for(const g of saleGoods())wg.append(make('option',{value:g.id,text:g.name+' ('+(g.unit||'')+')'}));if([...wg.options].some(o=>o.value===prev))wg.value=prev}
  const ww=el('restWasteWarehouse');if(ww)fill(ww,warehouses.map(x=>({id:x.id,name:x.name})));
  const wl=el('restWasteList');if(wl){wl.replaceChildren();const rows=snap.waste.slice(-10).reverse();if(!rows.length)wl.append(make('p',{className:'empty',text:'ضایعاتی ثبت نشده است.'}));for(const w of rows)wl.append(make('div',{className:'tx'},[make('span',{text:w.date+' · '+({void:'ابطال آماده‌شده',manual:'دستی',refund:'برگشتی'}[w.source]||w.source)+(w.orderNumber?' · '+w.orderNumber:'')+' · '+(w.items||[]).map(i=>i.name+' '+qtyFmt(i.quantity)).join('، ')+' · '+fmt(w.total)+' تومان'+(w.note?' · '+w.note:'')})]))}
  const tw=el('restTipWaiter');if(tw)fill(tw,restaurantRoleEmployees('waiter').map(e=>({id:e.id,name:e.name})),'بدون پیشخدمت');
  const ta=el('restTipAccount');if(ta)fill(ta,accounts());
  const tb=el('restTipBalances');if(tb){tb.replaceChildren();const rows=api.restaurantTipBalances();if(!rows.length)tb.append(make('p',{className:'empty',text:'انعامی ثبت نشده است.'}));for(const r of rows)tb.append(make('div',{className:'metric-card'},[make('span',{text:r.name}),make('strong',{text:fmt(r.balance)+' تومان'})]))}
 }
 /* ---------- نمایش آشپزخانه (KDS) ---------- */
 const nextKds={queued:['preparing','شروع آماده‌سازی'],preparing:['ready','آماده شد'],ready:['served','تحویل شد']};
 function renderKds(force){
  const host=el('restKds');if(!host)return;
  const stationId=el('restKdsStation')?.value||undefined,board=api.restaurantKdsBoard(undefined,{stationId}),sig=(stationId||'')+JSON.stringify(board.map(g=>[g.orderId,g.tickets.map(t=>t.id+t.status)]));
  if(!force&&sig===kdsSig){for(const g of board){const e=host.querySelector('[data-kds-order="'+g.orderId+'"]');if(e){e.querySelector('.rest-kds-elapsed').textContent=g.elapsed;e.dataset.level=g.level}}const c=host.querySelector('.rest-kds-clock');if(c)c.textContent=new Date().toLocaleTimeString('fa-IR');return}
  kdsSig=sig;const grid=host.querySelector('.rest-kds-grid');grid.replaceChildren();
  host.querySelector('.rest-kds-count').textContent=board.length?board.length+' سفارش فعال':'سفارش فعالی در آشپزخانه نیست.';
  for(const g of board){
   const card=make('article',{className:'rest-kds-card'});card.dataset.kdsOrder=g.orderId;card.dataset.level=g.level;card.setAttribute('aria-label','سفارش '+g.orderNumber);
   card.append(make('header',{},[make('strong',{text:g.orderNumber+' · '+(g.tableName||C.SERVICE_TYPES[g.serviceType]||'')}),make('span',{className:'rest-kds-elapsed',text:g.elapsed})]));
   if(g.notes)card.append(make('p',{className:'rest-kds-note',text:g.notes}));
   for(const t of g.tickets){
    const li=make('div',{className:'rest-kds-ticket'});li.dataset.status=t.status;
    li.append(make('div',{},[make('b',{text:qtyFmt(t.quantity)+'× '+t.itemName}),make('small',{text:' · دور '+t.round+' · '+(statusFa[t.status]||t.status)}),(t.modifiers.length||t.note)?make('div',{className:'rest-kds-note',text:[t.modifiers.join('، '),t.note].filter(Boolean).join(' · ')}):null]));
    const nx=nextKds[t.status];if(nx)li.append(button(nx[1],()=>run(()=>api.updateKitchenTicket(t.id,nx[0])).then(()=>renderKds(true)),'primary',nx[1]+' '+t.itemName+' '+g.orderNumber));
    card.append(li);
   }
   grid.append(card);
  }
 }
 function openKds(){
  if(kdsOpen)return;kdsOpen=true;kdsSig='';
  const host=make('div',{id:'restKds',className:'rest-kds',role:'dialog'});host.setAttribute('aria-modal','true');host.setAttribute('aria-labelledby','restKdsTitle');
  host.append(make('div',{className:'rest-kds-head'},[make('h2',{id:'restKdsTitle',text:'نمایش آشپزخانه (KDS)'}),make('span',{className:'rest-kds-count',text:''}),make('span',{className:'rest-kds-clock',text:new Date().toLocaleTimeString('fa-IR')}),(()=>{const s=make('select',{id:'restKdsStation',aria:'ایستگاه نمایش آشپزخانه'});fill(s,api.restaurantStations().map(x=>({id:x.id,name:x.name})),'همه ایستگاه‌ها');s.addEventListener('change',()=>renderKds(true));return s})(),button('بستن نمایش آشپزخانه',closeKds,'secondary')]),make('div',{className:'rest-kds-grid',role:'list'}));
  document.body.append(host);renderKds(true);host.querySelector('.rest-kds-head button')?.focus();
  kdsTimer=setInterval(()=>renderKds(false),1000);kdsTick=setInterval(()=>renderKds(true),15000);
 }
 function closeKds(){if(!kdsOpen)return;kdsOpen=false;clearInterval(kdsTimer);clearInterval(kdsTick);el('restKds')?.remove();el('restOpenKds')?.focus();render()}
 document.addEventListener('keydown',e=>{if(e.key==='Escape'&&kdsOpen)closeKds()});
 /* ---------- همگام‌سازی بین تب‌ها ---------- */
 async function refreshExternal(force){
  if(!isOpen()){pendingExternal=true;try{return (await refreshRestaurantInBackground()).refreshed}catch(e){return false}}
  const vault=window.HesabyarVault;
  if(!force&&(uiDirty||busy>0||vault?.dirty)){banner.hidden=false;el('restSyncText').textContent='داده‌ها در تب یا دستگاه دیگری تغییر کرد. پس از ذخیره یا رها کردن ورودی‌های این صفحه، «تازه‌خوانی» را بزن.';return false}
  try{if(typeof api.refreshFromVault==='function')await api.refreshFromVault();reloadState();pendingExternal=false;uiDirty=false;banner.hidden=true;render();if(kdsOpen)renderKds(true);return true}
  catch(e){banner.hidden=false;el('restSyncText').textContent='تازه‌خوانی انجام نشد: '+e.message;return false}
 }
 window.addEventListener('hesabyar:vault-external-change',()=>{refreshExternal(false)});
 section.addEventListener('input',e=>{if(e.target&&e.target.closest&&e.target.closest('#restaurantSection'))uiDirty=true});

 /* دلیل ابطال/مهمانی در حال تایپ با رندر مجدد (مثلاً پس از ذخیره در مخزن) پاک نمی‌شود. */
 const reasonDrafts=new Map();
 function orderCard(order,snap){
  const card=make('div',{className:'panel rest-order-card',style:'margin-top:10px'});card.dataset.order=order.number;
  const where=order.tableName||C.SERVICE_TYPES[order.serviceType]||'سفارش';
  card.append(make('strong',{text:order.number+' · '+where+(order.customerName?' · '+order.customerName:'')}));
  card.append(make('p',{text:order.lines.map(x=>x.name+' × '+x.quantity).join('، ')+' · وضعیت: '+(statusFa[order.status]||order.status)}));
  {const ws=make('select',{aria:'پیشخدمت سفارش'});fill(ws,restaurantRoleEmployees('waiter').map(e=>({id:e.id,name:e.name})),'بدون پیشخدمت');ws.value=order.waiterId||'';card.append(make('div',{className:'actions',style:'display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:4px 0'},[make('span',{className:'hint',text:'پیشخدمت: '+(order.waiterName||'تعیین نشده')}),ws,button('ثبت پیشخدمت',()=>run(()=>api.setRestaurantOrderWaiter(order.id,ws.value||null),'پیشخدمت سفارش ثبت شد.'),'smallbtn')]))}
  if(order.serviceType==='delivery'&&order.delivery)card.append(make('p',{className:'hint',text:'ارسال به: '+order.delivery.address+' · تلفن: '+order.delivery.phone+(order.delivery.courier?' · پیک: '+order.delivery.courier:' · پیک: تعیین نشده')}));
  let bill=null;try{bill=C.computeBill(order,billRates())}catch(e){card.append(make('p',{className:'hint',text:e.message}))}
  const reason=make('input',{maxLength:240,aria:'دلیل ابطال یا مهمانی',placeholder:'دلیل ابطال / مهمانی',value:reasonDrafts.get(order.id)||''});reason.addEventListener('input',()=>reasonDrafts.set(order.id,reason.value));
  const list=make('div',{className:'table-wrap'}),table=make('table'),tbody=make('tbody');
  table.append(make('thead',{},[make('tr',{},['قلم','تعداد','دور','آشپزخانه','وضعیت','عملیات'].map(t=>make('th',{text:t})))]));
  order.lines.forEach((line,i)=>{const ticket=snap.tickets.find(t=>t.orderId===order.id&&t.lineIndex===i);const extra=[(line.modifiers||[]).join('، '),line.note].filter(Boolean).join(' · ');const st=C.lineState(line);const actions=make('td');if(st==='void'&&line.preparedBeforeVoid){if(line.wasteId)actions.append(make('span',{className:'hint',text:'ضایعات ثبت شد'}));else actions.append(button('ثبت ضایعات',()=>run(()=>api.recordRestaurantLineWaste(order.id,i,{date:dateNow()}),r=>'ضایعات '+fmt(r.waste.total)+' تومان ثبت شد.'),'smallbtn','ثبت ضایعات '+line.name))}if(st==='active'){actions.append(button('ابطال',()=>run(()=>(()=>{const r=api.voidRestaurantOrderLine(order.id,i,{mode:'void',reason:reason.value});reasonDrafts.delete(order.id);return r})(),'قلم ابطال شد و از صورت‌حساب خارج شد.'),'smallbtn danger','ابطال '+line.name),button('مهمانی',()=>run(()=>(()=>{const r=api.voidRestaurantOrderLine(order.id,i,{mode:'comp',reason:reason.value});reasonDrafts.delete(order.id);return r})(),'قلم به‌عنوان مهمانی ثبت شد.'),'smallbtn','مهمانی '+line.name))}tbody.append(make('tr',{},[make('td',{text:line.name+(extra?' — '+extra:'')}),make('td',{text:qtyFmt(line.quantity)}),make('td',{text:String(line.round||1)}),make('td',{text:ticket?(statusFa[ticket.status]||ticket.status):'ارسال‌نشده'}),make('td',{text:st==='active'?'فعال':C.LINE_STATES[st]+(line.voidReason?' · '+line.voidReason:'')}),actions]))});
  table.append(tbody);list.append(table);card.append(list,reason);
  const unsent=C.unsentLineIndexes(order,snap.tickets);
  const actions=make('div',{className:'actions',style:'display:flex;flex-wrap:wrap;gap:8px;margin-top:8px'});
  if(unsent.length)actions.append(button('ارسال به آشپزخانه',()=>run(()=>api.sendRestaurantOrderToKitchen(order.id))));
  if(snap.tickets.some(t=>t.orderId===order.id))actions.append(printBtn('چاپ KOT','kot',order.id));
  if(bill)actions.append(printBtn('چاپ صورت‌حساب','bill',order.id));
  if(bill&&order.lines.some(x=>x.state!=='void'))try{const co=section.__cafeCheckout;if(co)actions.prepend(co.opener(order))}catch{}
  card.append(actions);
  const round=make('div',{className:'actions',style:'display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-top:8px'});const rg=goodSelect('قلم دور جدید');const rq=make('input',{type:'number',min:'0.001',step:'0.001',value:'1',aria:'تعداد دور جدید',style:'max-width:110px'});const rn=make('input',{maxLength:240,aria:'یادداشت دور جدید',placeholder:'یادداشت / افزودنی'});
  fillOrderGoods(rg,'');const rmods=make('div',{className:'rest-line-modopts',hidden:true});rg.addEventListener('change',()=>modifierChoices(rmods,rg.value));
  round.append(rg,rq,rn,button('افزودن به سفارش (دور جدید)',()=>run(()=>api.addRestaurantOrderItems(order.id,[{goodsId:rg.value,quantity:Number(rq.value),note:rn.value,modifierIds:selectedModifiers(rmods)}]),'قلم جدید اضافه شد؛ برای ارسال به آشپزخانه دکمه ارسال را بزن.')),rmods);card.append(round);
  const adj=make('div',{className:'actions',style:'display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-top:8px'});const dt=make('select',{aria:'نوع تخفیف سفارش'});for(const [v,t] of [['none','بدون تخفیف'],['amount','تخفیف مبلغی'],['percent','تخفیف درصدی']])dt.append(make('option',{value:v,text:t}));dt.value=order.discount?.type||'none';const dv=make('input',{type:'number',min:'0',step:'0.01',value:String(order.discount?.value||0),aria:'مقدار تخفیف سفارش',style:'max-width:120px'});const sc=make('input',{type:'number',min:'0',max:'100',step:'0.01',value:String(order.serviceChargePercent||0),aria:'درصد حق سرویس',style:'max-width:110px'});adj.append(dt,dv,sc);let df=null;if(order.serviceType==='delivery'){df=make('input',{type:'number',min:'0',step:'1',value:String(order.deliveryFee||0),aria:'هزینه ارسال سفارش',style:'max-width:130px'});adj.append(df)}
  adj.append(button('اعمال تخفیف و سرویس',()=>run(()=>api.setRestaurantBillAdjustments(order.id,{discountType:dt.value,discountValue:dv.value,serviceChargePercent:sc.value,deliveryFee:df?df.value:0}),b=>'صورت‌حساب به‌روز شد: '+fmt(b.total)+' تومان')));card.append(adj);
  if(order.serviceType==='delivery'){const cr=make('input',{maxLength:80,value:order.delivery?.courier||'',aria:'پیک سفارش',placeholder:'نام پیک'});card.append(make('div',{className:'actions',style:'display:flex;gap:8px;margin-top:8px'},[cr,button('ثبت پیک',()=>run(()=>api.setRestaurantDeliveryInfo(order.id,{courier:cr.value}),'پیک ثبت شد.'))]))}
  if(order.serviceType==='dine_in'){const tt=make('select',{aria:'میز مقصد انتقال'});tt.append(make('option',{value:'',text:'انتقال به میز…'}));for(const t of snap.tables.filter(x=>x.active!==false&&x.status==='available'))tt.append(make('option',{value:t.id,text:t.name+' · '+t.area}));const mt=make('select',{aria:'سفارش مقصد ادغام'});mt.append(make('option',{value:'',text:'ادغام در سفارش…'}));for(const o of snap.orders.filter(x=>x.id!==order.id&&x.serviceType==='dine_in'&&['open','sent_to_kitchen','preparing','ready','served','exception'].includes(x.status)))mt.append(make('option',{value:o.id,text:o.number+' · '+(o.tableName||'')}));card.append(make('div',{className:'actions',style:'display:flex;flex-wrap:wrap;gap:8px;margin-top:8px'},[tt,button('انتقال میز',()=>run(()=>api.transferRestaurantOrder(order.id,tt.value),'سفارش به میز جدید منتقل شد.')),mt,button('ادغام سفارش',()=>run(()=>api.mergeRestaurantOrders(mt.value,order.id),'سفارش‌ها ادغام شدند.'))]))}
  {const px=window.HesabyarRestaurantPlusUI?.orderExtras?.(order,bill,snap);if(px)card.append(px)}
  let shortage=null;try{shortage=restaurantStockCheck(order.id).shortages}catch{}
  if(shortage&&shortage.length)card.append(make('p',{className:'hint',role:'alert',style:'color:#b42318',text:'هشدار: '+C.shortageMessage(shortage,qtyFmt)}));
  if(bill)card.append(make('p',{className:'hint rest-bill-summary',text:billText(bill)}));
  const hasSplit=!!(order.split&&order.split.guests&&order.split.guests.length);
  if(bill&&['ready','served'].includes(order.status)&&!unsent.length&&order.lines.some(x=>x.state!=='void'))card.append(splitSection(order,bill));
  if(bill&&['ready','served'].includes(order.status)&&!unsent.length&&!hasSplit){
   const total=bill.total,pay=make('div',{className:'actions',style:'display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-top:10px'});
   const amount=make('input',{type:'number',min:'0',max:String(total),step:'1',value:String(total),required:true,aria:'مبلغ دریافتی به تومان',placeholder:'مبلغ دریافتی (تومان)',style:'max-width:190px'});
   const account=make('select',{aria:'حساب دریافت وجه'});fill(account,accounts());
   const extra=make('div',{className:'rest-extra-payments',style:'display:flex;flex-direction:column;gap:6px;width:100%'});let n=1;
   const addPay=button('＋ پرداخت ترکیبی',()=>{n++;const a=make('input',{type:'number',min:'0',step:'1',value:'0',aria:'مبلغ پرداخت '+n,style:'max-width:190px'});const s=make('select',{aria:'حساب پرداخت '+n});fill(s,accounts());extra.append(make('div',{className:'actions rest-pay-row',style:'display:flex;gap:8px'},[a,s]))});
   const tipAmount=make('input',{type:'number',min:'0',step:'1',value:'0',aria:'مبلغ انعام',placeholder:'انعام',style:'max-width:130px'});const tipAccount=make('select',{aria:'حساب انعام'});fill(tipAccount,accounts());
   // روش «کارت‌به‌کارت»: مبلغ به حساب بانکی انتخاب‌شده واریز می‌شود و شماره پیگیری/چهار رقم آخر کارت روی تسویه، گزارش و Z می‌ماند.
   const c2cWrap=make('div',{className:'rest-c2c',style:'display:flex;flex-wrap:wrap;gap:8px;align-items:center;width:100%'});
   const c2cToggle=make('input',{type:'checkbox',id:'restC2c-'+order.id,className:'rest-c2c-toggle'});const c2cLabel=make('label',{className:'rest-c2c-label',text:'کارت‌به‌کارت'});c2cLabel.htmlFor=c2cToggle.id;c2cLabel.prepend(c2cToggle);
   const c2cAmount=make('input',{type:'number',min:'0',step:'1',value:'0',aria:'مبلغ کارت‌به‌کارت',placeholder:'مبلغ کارت‌به‌کارت',style:'max-width:170px',hidden:true});
   const c2cAccount=make('select',{aria:'حساب بانکی کارت‌به‌کارت',hidden:true});fill(c2cAccount,accounts().filter(a=>!isCashBox(a.id)),'ابتدا یک حساب بانکی تعریف کن');if(c2cAccount.options.length>1)c2cAccount.selectedIndex=1;
   const c2cRef=make('input',{type:'text',maxLength:40,inputMode:'numeric',aria:'شماره پیگیری یا چهار رقم آخر کارت',placeholder:'شماره پیگیری / ۴ رقم آخر کارت',style:'max-width:220px',hidden:true});
   c2cToggle.addEventListener('change',()=>{const on=c2cToggle.checked;for(const x of [c2cAmount,c2cAccount,c2cRef])x.hidden=!on;if(on){if(!Number(c2cAmount.value)){c2cAmount.value=amount.value;amount.value='0'}}else{if(Number(c2cAmount.value)&&!Number(amount.value))amount.value=c2cAmount.value;c2cAmount.value='0'}});
   c2cWrap.append(c2cLabel,c2cAmount,c2cAccount,c2cRef);
   const submit=button('ثبت پرداخت و صدور فاکتور',()=>run(async()=>{const rows=[{amount:amount.value,cashCode:account.value}];for(const r of extra.querySelectorAll('.rest-pay-row'))rows.push({amount:r.querySelector('input').value,cashCode:r.querySelector('select').value});if(c2cToggle.checked&&Number(c2cAmount.value)){if(!c2cAccount.value)throw Error('برای کارت‌به‌کارت ابتدا یک حساب بانکی تعریف و انتخاب کن.');rows.push({amount:c2cAmount.value,cashCode:c2cAccount.value,method:'card2card',ref:c2cRef.value})}for(const r of rows){const v=Number(r.amount);if(!Number.isSafeInteger(v)||v<0)throw Error('مبلغ هر پرداخت باید عدد صحیح نامنفی باشد.')}const tipValue=Number(tipAmount.value||0);const result=await api.settleRestaurantOrder(order.id,{date:dateNow(),payments:rows,tip:tipValue?{amount:tipValue,cashCode:tipAccount.value}:null});api.refresh();return result},r=>r.invoice.due===0?'پرداخت کامل و فاکتور '+r.invoice.number+' صادر شد.':r.invoice.paid===0?'فاکتور نسیه صادر شد؛ کل مبلغ در حساب دریافتنی ثبت شد.':'پرداخت ثبت شد؛ مانده '+fmt(r.invoice.due)+' تومان در حساب دریافتنی مشتری قرار گرفت.'),'primary');
   pay.append(amount,account,addPay,make('span',{className:'hint',text:'انعام:'}),tipAmount,tipAccount,submit,extra,c2cWrap);card.append(pay,make('small',{text:'مبلغ فاکتور: '+fmt(total)+' تومان · مبلغ پرداخت‌نشده به‌عنوان مانده مشتری ثبت می‌شود.'}));
  }
  const sent=snap.tickets.some(t=>t.orderId===order.id);
  if((order.status==='open'&&!sent)||order.lines.every(x=>x.state==='void'))card.append(button('لغو سفارش',()=>run(()=>api.cancelRestaurantOrder(order.id,reason.value||'لغو توسط اپراتور'))));
  return card;
 }
 function renderMenu(){const box=el('restMenuList');box.replaceChildren();const rows=restaurantMenu();
  const lg=el('restLinkGood');if(lg){const prev=lg.value;lg.replaceChildren(make('option',{value:'',text:'انتخاب کالا'}));for(const g of saleGoods())lg.append(make('option',{value:g.id,text:g.name+(rows.some(m=>m.goodsId===g.id)?' (در منو)':'')}));if([...lg.options].some(o=>o.value===prev))lg.value=prev;const lr=el('restLinkRecipe'),pr=lr.value;lr.replaceChildren(make('option',{value:'',text:'بدون دستور تهیه'}));for(const r of recipes.filter(r=>r.outputGoodId===lg.value))lr.append(make('option',{value:r.id,text:r.name}));if([...lr.options].some(o=>o.value===pr))lr.value=pr}
  if(!rows.length){box.append(make('p',{className:'empty',text:'هنوز قلمی به منو اضافه نشده است.'}));return}
  for(const group of O.groupMenuByCategory(rows)){const table=make('table'),tbody=make('tbody');table.append(make('caption',{text:group.category}),make('thead',{},[make('tr',{},['قلم','قیمت','دستور تهیه','افزودنی‌ها','وضعیت','عملیات'].map(t=>make('th',{text:t})))]));
   for(const m of group.items){const ops=make('td');ops.append(button(m.available?'ناموجود کن (۸۶)':'موجود کن',()=>run(()=>api.setRestaurantMenuAvailability(m.goodsId,!m.available),m.available?m.name+' ناموجود شد و از ورود سفارش پنهان است.':m.name+' دوباره قابل سفارش است.'),'smallbtn'+(m.available?' danger':''),(m.available?'ناموجود کردن ':'موجود کردن ')+m.name),button('ویرایش افزودنی‌ها',()=>{const ed=make('tr',{className:'rest-mod-editor'});const cell=make('td',{colSpan:6});const holder=make('div');for(const x of m.modifiers)modifierEditorRow(holder,x);cell.append(holder,make('div',{className:'actions',style:'display:flex;gap:8px'},[button('＋ افزودنی',()=>modifierEditorRow(holder),'smallbtn'),button('ذخیره افزودنی‌ها',()=>run(()=>api.setRestaurantMenuModifiers(m.goodsId,collectModifiers(holder)),'افزودنی‌های '+m.name+' ذخیره شد.'),'smallbtn primary','ذخیره افزودنی‌های '+m.name)]));ed.append(cell);tr.after(ed)},'smallbtn','ویرایش افزودنی‌های '+m.name));
    const tr=make('tr',{},[make('td',{text:m.name}),make('td',{text:fmt(m.price)}),make('td',{text:m.recipe?m.recipe.inputs.map(x=>x.name+' '+qtyFmt(x.quantity)+' '+(x.unit||'')).join('، '):'بدون دستور (از موجودی کالا)'}),make('td',{text:m.modifiers.length?m.modifiers.map(x=>x.name+(x.price?' (+'+fmt(x.price)+')':'')).join('، '):'—'}),make('td',{text:m.available?'موجود':'ناموجود (۸۶)'}),ops]);tbody.append(tr)}
   table.append(tbody);box.append(make('div',{className:'table-wrap',style:'margin-top:8px'},[table]))}}
 function renderReport(rep){const box=el('restReport');box.replaceChildren();const metric=(k,v)=>make('div',{className:'metric-card'},[make('span',{text:k}),make('strong',{text:v})]);box.append(make('div',{className:'metric-grid'},[metric('تعداد سفارش',fmt(rep.orderCount)),metric('فروش ناخالص اقلام',fmt(rep.gross)),metric('تخفیف‌ها',fmt(rep.discount)),metric('حق سرویس',fmt(rep.serviceCharge)),metric('هزینه ارسال',fmt(rep.deliveryFee)),metric('مالیات',fmt(rep.tax)),metric('جمع صورت‌حساب‌ها',fmt(rep.total)),metric('فروش خالص',fmt(rep.netSales)),metric('بهای تمام‌شده غذا',fmt(rep.foodCost)),metric('سود ناخالص',fmt(rep.grossMargin)+' ('+rep.marginPercent+'٪)'),metric('ابطال‌ها',fmt(rep.voidCount)+' قلم · '+fmt(rep.voidValue)),metric('مهمانی',fmt(rep.compCount)+' قلم · '+fmt(rep.compValue)),metric('انعام (نقد/کارت)',fmt(rep.tips||0)+' ('+fmt(rep.tipsCash||0)+' / '+fmt(rep.tipsCard||0)+')'),metric('برگشت از فروش',fmt(rep.refundCount||0)+' مورد · '+fmt(rep.refundTotal||0)),metric('فروش پس از برگشت',fmt(rep.netAfterRefunds??rep.total)),metric('ضایعات',fmt(rep.wasteCount||0)+' مورد · '+fmt(rep.wasteTotal||0))]));const tableOf=(title,head,rows)=>{const t=make('table'),b=make('tbody');t.append(make('caption',{text:title}),make('thead',{},[make('tr',{},head.map(h=>make('th',{text:h})))]));for(const r of rows)b.append(make('tr',{},r.map(c=>make('td',{text:String(c)}))));if(!rows.length)b.append(make('tr',{},[make('td',{text:'موردی نیست',colSpan:head.length})]));t.append(b);return make('div',{className:'table-wrap',style:'margin-top:10px'},[t])};box.append(tableOf('فروش به تفکیک دسته منو',['دسته','تعداد فروش','تعداد قلم','فروش خالص','سهم از فروش خالص'],(rep.byCategory||[]).map(x=>[x.category,qtyFmt(x.quantity),fmt(x.itemCount),fmt(x.net),x.sharePercent+'٪'])),tableOf('فروش به تفکیک قلم',['قلم','تعداد','مهمانی','فروش خالص'],rep.byItem.map(x=>[x.name,qtyFmt(x.quantity),qtyFmt(x.compQuantity),fmt(x.net)])),tableOf('فروش به تفکیک نوع سرویس',['نوع','تعداد','جمع','فروش خالص'],rep.byService.map(x=>[x.label,fmt(x.count),fmt(x.total),fmt(x.netSales)])),tableOf('فروش به تفکیک ساعت',['ساعت','تعداد','جمع'],rep.byHour.map(x=>[String(x.hour).padStart(2,'0')+':00',fmt(x.count),fmt(x.total)])),tableOf('ابطال و مهمانی',['سفارش','قلم','تعداد','مبلغ','دلیل'],[...rep.voids.map(x=>[x.orderNumber,x.name+' (ابطال)',qtyFmt(x.quantity),fmt(x.value),x.reason]),...rep.comps.map(x=>[x.orderNumber,x.name+' (مهمانی)',qtyFmt(x.quantity),fmt(x.value),x.reason])]),tableOf('فروش و انعام به تفکیک پیشخدمت',['پیشخدمت','تعداد سفارش','فروش','فروش خالص','انعام','انعام نقدی','انعام کارتی','پرداخت‌شده'],(rep.byWaiter||[]).map(x=>[x.name,fmt(x.orderCount),fmt(x.sales),fmt(x.netSales),fmt(x.tips),fmt(x.tipsCash),fmt(x.tipsCard),fmt(x.tipsPaidOut)])),tableOf('برگشت‌ها',['سفارش','سند برگشت','مبلغ','موجودی','دلیل'],(rep.refunds||[]).map(x=>[x.orderNumber,x.invoiceNumber,fmt(x.total),x.restock?'بازگشت به انبار':'ضایعات',x.reason])),tableOf('ضایعات',['تاریخ','نوع','اقلام','ارزش','توضیح'],(rep.waste||[]).map(x=>[x.date,({void:'ابطال آماده‌شده',manual:'دستی',refund:'برگشتی'}[x.source]||x.source),x.items.map(i=>i.name+' '+qtyFmt(i.quantity)).join('، '),fmt(x.total),x.note])))}
 function renderStaffAndShifts(){
 const staffRows=employeesActive();fill(el('restShiftCashier'),restaurantRoleEmployees('cashier').map(x=>({id:x.id,name:x.name})),'انتخاب صندوقدار');el('restEmployeeList').innerHTML=staffRows.length?staffRows.map(x=>'<div class="tx"><div><b>'+esc(x.name)+'</b><div class="tx-meta">'+(x.phone?esc(x.phone)+' · ':'')+({waiter:'پیشخدمت',cashier:'صندوقدار',barista:'باریستا',cook:'آشپز',manager:'مدیر'}[x.restaurantRole]||'سمت تعیین‌نشده')+' · حقوق پایه '+fmt(x.baseSalary||0)+' تومان</div></div><span class="hint">فعال</span></div>').join(''):'<div class="empty">هنوز کارمندی ثبت نشده است.</div>';
 const shiftHost=el('restShiftList'),shiftRows=api.cashShifts().slice().reverse().slice(0,8);
 shiftHost.innerHTML=shiftRows.length?shiftRows.map(s=>{let report=s.report||{};if(s.status==='open'){try{report=api.currentShiftReport(s.id)}catch{}}
  return '<div class="tx"><div><b>'+esc(s.cashier)+' · '+(s.status==='open'?'شیفت باز':'شیفت بسته')+'</b><div class="tx-meta">'+esc(new Date(s.openedAt).toLocaleString('fa-IR'))+' · فروش نقدی '+fmt(report.salesCash||0)+' · تعداد فروش '+fmt(report.salesCount||0)+' · موجودی مورد انتظار '+fmt(s.status==='open'?report.expectedCash||0:s.expectedCash||0)+' تومان'+(s.status==='closed'?' · اختلاف '+fmt(s.variance||0)+' تومان':'')+'</div></div>'+(s.status==='open'?'<div class="tx-right"><input data-shift-count="'+esc(s.id)+'" type="number" min="0" step="1" placeholder="نقد شمارش‌شده" aria-label="نقد شمارش‌شده"><button class="smallbtn" type="button" data-shift-close="'+esc(s.id)+'">بستن شیفت</button></div>':'')+'</div>';
 }).join(''):'<div class="empty">هنوز شیفتی ثبت نشده است.</div>';
 }
 function render(){
  const snap=restaurantSnapshot();
  try{section.__cafePos?.refresh()}catch{}
  try{section.__cafeCheckout?.refresh()}catch{}
  try{section.__cafeKds?.refresh()}catch{}
  fill(el('restTable'),snap.tables.filter(x=>x.active!==false&&x.status==='available').map(x=>({id:x.id,name:x.name+' · '+x.area})),'انتخاب میز آزاد');
  fill(el('restWarehouse'),warehouses.map(x=>({id:x.id,name:x.name})),'انتخاب انبار');


  fill(el('restParty'),parties.filter(x=>['customer','both'].includes(x.type)).map(x=>({id:x.id,name:x.name})),'مشتری حضوری');
  fill(el('restWaiter'),restaurantRoleEmployees('waiter').map(e=>({id:e.id,name:e.name})),'بدون پیشخدمت');
  const goodsList=saleGoods();
  for(const row of el('restLines').querySelectorAll('.rest-order-line')){const select=row.querySelector('select'),selected=select.value;fillOrderGoods(select,selected);if(select.value!==selected||!selected){const first=[...select.options].find(o=>o.value);if(first){select.value=first.value;select.dispatchEvent(new Event('change'))}}else{const box=row.querySelector('.rest-line-modopts');const checked=selectedModifiers(row);modifierChoices(box,selected);for(const cb of box.querySelectorAll('.rest-mod-choice'))cb.checked=checked.includes(cb.value)}}
  for(const row of el('restMenuIngredients').querySelectorAll('.rest-ing-line')){const select=row.querySelector('select'),selected=select.value;select.replaceChildren();select.append(make('option',{value:'',text:'انتخاب ماده اولیه'}));for(const g of goodsList)select.append(make('option',{value:g.id,text:g.name+' ('+(g.unit||'')+')'}));if(goodsList.some(g=>g.id===selected))select.value=selected}
  const tablesEl=el('restTables');tablesEl.replaceChildren();for(const t of snap.tables)tablesEl.append(make('div',{className:'metric-card'},[make('strong',{text:t.name+' · '+t.area}),make('span',{text:(t.status==='available'?'آزاد':'اشغال')+' · '+t.seats+' نفر'})]));
  const ordersEl=el('restOrders');ordersEl.replaceChildren();const open=snap.orders.filter(x=>!['settled','cancelled','merged'].includes(x.status)).slice().reverse();if(!open.length)ordersEl.append(make('p',{className:'empty',text:'سفارش بازی وجود ندارد.'}));for(const order of open)ordersEl.append(orderCard(order,snap));
  const kitchen=el('restKitchen');kitchen.replaceChildren();for(const ticket of snap.tickets.filter(x=>x.status!=='served'&&!(x.status==='cancelled'&&(x.voided||!['exception'].includes(snap.orders.find(o=>o.id===x.orderId)?.status)))).slice().reverse()){const row=make('div',{className:'actions'});const extra=[(ticket.modifiers||[]).join('، '),ticket.note].filter(Boolean).join(' · ');row.append(make('span',{},[make('bdi',{dir:'ltr',text:String(ticket.orderNumber||'')}),document.createTextNode(' · '+(ticket.tableName||C.SERVICE_TYPES[ticket.serviceType]||'')+' · دور '+(ticket.round||1)+' · '+ticket.itemName+' × '+qtyFmt(ticket.quantity)+(extra?' · '+extra:'')+' · وضعیت: '+(statusFa[ticket.status]||ticket.status))]));row.dataset.status=ticket.status;row.append(button('چاپ فیش آشپزخانه',()=>{printDoc('kot',ticket.orderId,{round:ticket.round||1,auditRef:ticket.id}).catch(e=>notify(e.message,true))},'smallbtn'));if(ticket.status==='cancelled')row.append(button('بازگردانی به صف آشپزخانه',()=>run(()=>api.requeueKitchenTicket(ticket.id),'تیکت به صف آشپزخانه بازگشت.')));else{const next={queued:['preparing','شروع آماده‌سازی'],preparing:['ready','آماده شد'],ready:['served','تحویل شد']}[ticket.status];if(next)row.append(button(next[1],()=>run(()=>api.updateKitchenTicket(ticket.id,next[0]))))}kitchen.append(row)}
  const settledEl=el('restSettled');settledEl.replaceChildren();const settled=snap.orders.filter(x=>x.status==='settled').slice(-10).reverse();if(!settled.length)settledEl.append(make('p',{className:'empty',text:'هنوز سفارشی تسویه نشده است.'}));for(const o of settled){const s=o.settlement||{};const wrap=make('div',{className:'rest-settled-row'});wrap.dataset.order=o.number;const holder=make('div');const actions=[printBtn('چاپ مجدد صورت‌حساب','bill',o.id,'smallbtn'),button('چاپ مجدد فاکتور',()=>{printDoc('invoice',o.id,{title:'فاکتور فروش'}).catch(e=>notify(e.message,true))},'smallbtn')];if(o.split&&Array.isArray(o.split.guests))for(const g of o.split.guests)if(g.status==='settled'&&g.invoiceId)actions.push(button('چاپ فاکتور مهمان '+g.guest,()=>{printGuestInvoice(o,g.guest).catch(e=>notify(e.message,true))},'smallbtn'));actions.push(button('برگشت / استرداد',()=>{if(holder.firstChild)holder.replaceChildren();else holder.append(refundForm(o))},'smallbtn','برگشت سفارش '+o.number));wrap.append(make('div',{className:'tx'},[make('span',{text:(s.invoiceNumber||'REST-'+o.number)+' · '+(o.tableName||C.SERVICE_TYPES[o.serviceType]||'')+' · '+fmt(s.total||0)+' تومان'+(s.due?' · مانده '+fmt(s.due):'')+(s.tip?' · انعام '+fmt(s.tip):'')+(o.refundedTotal?' · برگشت '+fmt(o.refundedTotal):'')}),make('div',{className:'actions',style:'display:flex;gap:6px;flex-wrap:wrap'},actions)]),holder);settledEl.append(wrap)}
  renderMenu();renderReservations(snap);renderWasteAndTips(snap);renderPrinter();renderSetupAndCost(snap);
  window.HesabyarRestaurantPlusUI?.render?.(snap);
  try{window.HesabyarRestaurantBackofficeUI?.render?.(snap)}catch(e){console.error('Restaurant back-office render failed.',e)}
  try{window.HesabyarDataImportUI?.refresh?.()}catch(e){console.error('Data import refresh failed.',e)}
  section.__refreshRestaurantDashboard?.();section.dispatchEvent(new CustomEvent('hesabyar:restaurant-render'));
 }
 const recipeGoods=()=>goods.filter(g=>g.kind==='goods'&&g.active!==false);
 const addPurchaseLine=()=>{const host=el('restPurchaseLines'),s=make('select',{aria:'ماده اولیه خرید'}),q=make('input',{type:'number',min:'0.001',step:'0.001',value:'1',aria:'مقدار خرید'}),p=make('input',{type:'number',min:'0',step:'1',value:'0',aria:'قیمت واحد خرید'}),d=make('input',{type:'number',min:'0',step:'1',value:'0',aria:'تخفیف ردیف خرید'});const row=make('div',{className:'rest-purchase-line',style:'display:grid;grid-template-columns:minmax(130px,2fr) minmax(75px,.8fr) minmax(100px,1fr) minmax(90px,.9fr) 32px;gap:6px;margin:8px 0'},[s,q,p,d]);row.append(button('×',()=>{if(host.children.length>1)row.remove();updatePurchaseTotal()},'smallbtn danger','حذف ردیف خرید'));for(const input of [q,p,d])input.addEventListener('input',updatePurchaseTotal);s.addEventListener('change',updatePurchaseTotal);host.append(row);return row};
 function updatePurchaseTotal(){let total=0;for(const row of el('restPurchaseLines').querySelectorAll('.rest-purchase-line')){const q=Number(row.querySelectorAll('input')[0].value||0),p=Number(row.querySelectorAll('input')[1].value||0),d=Number(row.querySelectorAll('input')[2].value||0);if(Number.isFinite(q)&&Number.isFinite(p)&&Number.isFinite(d))total+=Math.max(0,Math.round(q*p)-d)}el('restPurchaseTotal').textContent='جمع خرید: '+fmt(total)+' تومان'}
 const addRecipeLine=()=>{const host=el('restRecipeLines'),s=make('select',{aria:'ماده اولیه رسپی'}),q=make('input',{value:'1',inputMode:'decimal',aria:'مقدار مصرف ماده اولیه'});fill(s,recipeGoods().map(g=>({id:g.id,name:g.name})),'انتخاب ماده اولیه');const row=make('div',{className:'rest-recipe-line',style:'display:grid;grid-template-columns:minmax(130px,2fr) minmax(85px,1fr) 32px;gap:6px;margin:8px 0'},[s,q]);row.append(button('×',()=>{if(host.children.length>1)row.remove()},'smallbtn danger','حذف ماده اولیه'));host.append(row)};
 function renderSetupAndCost(snap){
  const whs=warehouses.filter(x=>x.active!==false).map(x=>({id:x.id,name:x.name})),gl=recipeGoods();
  const procurement=api.restaurantProcurementSnapshot();fill(el('restPurchaseSupplier'),procurement.suppliers.map(x=>({id:x.id,name:x.name})),'انتخاب تأمین‌کننده');fill(el('restPurchaseWarehouse'),procurement.warehouses.map(x=>({id:x.id,name:x.name})),'انتخاب انبار مقصد');
  for(const row of el('restPurchaseLines').querySelectorAll('.rest-purchase-line select')){const selected=row.value;fill(row,procurement.goods.map(g=>({id:g.id,name:g.name+' · '+(g.unit||'عدد')})),'انتخاب ماده اولیه');if(procurement.goods.some(g=>g.id===selected))row.value=selected}
  if(!el('restPurchaseLines').children.length)addPurchaseLine();
  if(!el('restPurchaseDate').value)el('restPurchaseDate').value=dateNow();
  const recentPurchases=procurement.purchaseInvoices||[],openSupplierBalances=(procurement.supplierBalances||[]).filter(x=>x.payable>0);el('restPurchaseHistory').textContent=(recentPurchases.length?'آخرین خریدها: '+recentPurchases.slice(-5).reverse().map(x=>x.number+' · '+fmt(x.total)+' تومان').join(' | '):'هنوز خریدی از پنل رستوران ثبت نشده است.')+(openSupplierBalances.length?'\nمانده بدهی تأمین‌کنندگان: '+openSupplierBalances.map(x=>x.name+' · '+fmt(x.payable)+' تومان').join(' | '):'\nبدهی باز به تأمین‌کنندگان وجود ندارد.');const supplierBalances=(procurement.supplierBalances||[]).filter(x=>x.payable||x.receivable);el('restSupplierBalances').textContent=supplierBalances.length?'مانده تأمین‌کنندگان: '+supplierBalances.map(x=>x.name+' · پرداختنی '+fmt(x.payable)+' · دریافتنی '+fmt(x.receivable)+' تومان').join(' | '):'مانده باز تأمین‌کننده‌ای وجود ندارد.';const stockLevels=(procurement.stockLevels||[]);const reorderRows=stockLevels.filter(x=>x.reorderNeeded);el('restPurchaseStockLevels').textContent=(stockLevels.length?'موجودی انبار: '+stockLevels.map(x=>x.goodsName+' · '+fmt(x.quantity)+' '+x.unit+' · '+x.warehouseName+' · نقطه سفارش '+fmt(x.minStock)).join(' | '):'هنوز کالایی برای نمایش موجودی ثبت نشده است.')+(reorderRows.length?'\n⚠️ نیاز به سفارش مجدد: '+reorderRows.map(x=>x.goodsName+' ('+fmt(x.quantity)+' از حداقل '+fmt(x.minStock)+' '+x.unit+')').join('، '):'\nهشدار کمبود موجودی ندارید.');

  fill(el('restSetupGoodWarehouse'),whs,'انتخاب انبار برای کالا');fill(el('restProductionWarehouse'),whs,'انتخاب انبار تولید');
  fill(el('restRecipeOutput'),gl.map(g=>({id:g.id,name:g.name})),'انتخاب محصول منو');
  fill(el('restProductionRecipe'),recipes.map(r=>({id:r.id,name:r.name+' · '+r.outputGoodName})),'انتخاب رسپی');
  for(const s of el('restRecipeLines').querySelectorAll('.rest-recipe-line select'))fill(s,gl.map(g=>({id:g.id,name:g.name})),'انتخاب ماده اولیه');
  if(!el('restRecipeLines').children.length)addRecipeLine();
  if(!el('restProductionDate').value)el('restProductionDate').value=dateNow();
  const pl=el('restProductionList');pl.replaceChildren();const prods=productions.slice().reverse().slice(0,8);if(!prods.length)pl.append(make('div',{className:'empty',text:'هنوز تولیدی ثبت نشده است.'}));for(const p of prods)pl.append(make('div',{className:'tx'},[make('div',{},[make('strong',{text:p.number+' · '+p.recipeName}),make('div',{className:'tx-meta',text:p.date+' · '+(p.warehouseName||'')+' · خروجی: '+fmt(p.quantity)+' · بهای تمام‌شده: '+fmt(p.totalCost)+' تومان'})])]));
  const ov=el('restOverview');ov.replaceChildren();const todayKey=toIso(dateNow())||dateNow();const todaySales=invoices.filter(x=>x.type==='sale'&&x.status==='posted'&&x.date===todayKey).reduce((n,x)=>n+(Number.isSafeInteger(x.total)&&x.total>0?x.total:0),0);
  const activeOrders=snap.orders.filter(x=>!['settled','cancelled','merged'].includes(x.status)),activeTickets=snap.tickets.filter(x=>!['served','cancelled'].includes(x.status));
  for(const [k,v] of [['میزهای فعال',snap.tables.filter(x=>x.active!==false).length],['میزهای اشغال',snap.tables.filter(x=>x.active!==false&&x.status==='occupied').length],['سفارش‌های باز',activeOrders.length],['تیکت‌های در جریان',activeTickets.length],['فروش امروز',fmt(todaySales)+' تومان']])ov.append(make('div',{className:'metric-card'},[make('strong',{text:typeof v==='number'?fmt(v):v}),make('span',{text:k})]));
  const mc=el('restMenuCost');mc.replaceChildren();const costWh=el('restWarehouse').value||warehouses[0]?.id||'';const menuRecipes=recipes.filter(r=>gl.some(g=>g.id===r.outputGoodId));
  if(!menuRecipes.length)mc.append(make('div',{className:'empty',text:'هنوز برای هیچ قلم منو رسپی ثبت نشده است؛ بدون رسپی، بهای مواد اولیه و درصد هزینه غذا قابل محاسبه نیست.'}));
  for(const r of menuRecipes){const out=goods.find(g=>g.id===r.outputGoodId),price=Number(out?.price||0);let batch=0;const missing=[];for(const input of r.inputs){const m=goods.find(g=>g.id===input.goodsId&&g.active!==false);if(!m){missing.push(input.name||'ماده حذف‌شده');continue}const wac=costWh?averageUnitCost(m.id,costWh,stock):0,uc=wac>0?wac:Number(m.cost||0);if(!Number.isFinite(uc)||uc<0){missing.push(m.name);continue}batch+=Number(input.quantity)*uc}
   const unit=r.outputQuantity>0?batch/r.outputQuantity:0,fc=price>0?unit/price*100:null;
   mc.append(make('div',{className:'tx'},[make('div',{},[make('strong',{text:r.outputGoodName}),make('div',{className:'tx-meta',text:'رسپی: '+r.name+' · مقدار خروجی: '+fmt(r.outputQuantity)})]),make('div',{className:'tx-right'},[make('strong',{text:'بهای مواد هر واحد: '+fmt(Math.round(unit))+' تومان'}),make('div',{className:'tx-meta',text:missing.length?'هزینه ناقص: '+missing.join('، '):fc===null?'قیمت فروش ثبت نشده':'Food Cost: '+fc.toFixed(1)+'٪ · حاشیه قبل از هزینه‌های سربار: '+fmt(Math.round(price-unit))+' تومان'})])]))}
 }
 renderStaffAndShifts();
 try{el('restPrintWidth').value=localStorage.getItem(PRINT_WIDTH_KEY)==='58'?'58':'80'}catch{}
 el('restPrintWidth').onchange=()=>{try{localStorage.setItem(PRINT_WIDTH_KEY,printWidth())}catch{}};
 el('restAddRecipeLine').onclick=addRecipeLine;
 el('restSetupWarehouseForm').onsubmit=async e=>{e.preventDefault();await run(()=>{const row=api.createWarehouse({name:el('restSetupWarehouseName').value});e.target.reset();el('restSetupStatus').textContent='انبار «'+row.name+'» ایجاد شد.';return row});api.refresh?.()};
 el('restSetupPartyForm').onsubmit=async e=>{e.preventDefault();await run(()=>{const row=api.createParty({name:el('restSetupPartyName').value,type:'customer'});e.target.reset();el('restSetupStatus').textContent='مشتری «'+row.name+'» ثبت شد.';return row});api.refresh?.()};
 el('restSetupGoodForm').onsubmit=async e=>{e.preventDefault();await run(()=>{const warehouseId=el('restSetupGoodWarehouse').value;if(!warehouseId)throw Error('ابتدا از همین پنل انبار رستوران را ایجاد کنید.');const role=el('restSetupGoodRole').value,row=api.createGood({name:el('restSetupGoodName').value,kind:'goods',role,unit:el('restSetupGoodUnit').value,cost:Number(el('restSetupGoodCost').value),price:Number(el('restSetupGoodPrice').value),taxRate:Number(el('restSetupGoodTax').value),initialQty:Number(el('restSetupGoodQty').value),minStock:Number(el('restSetupGoodMinStock').value||0),warehouseId,category:role==='raw'?'مواد اولیه رستوران':'منوی رستوران'});e.target.reset();el('restSetupGoodUnit').value='عدد';el('restSetupGoodQty').value='0';el('restSetupStatus').textContent='کالای «'+row.name+'» ثبت شد.';return row});api.refresh?.()};

 el('restEmployeeForm').onsubmit=async e=>{e.preventDefault();const form=e.currentTarget;await run(async()=>{const row=await api.saveRestaurantStaff({name:el('restEmployeeName').value,phone:el('restEmployeePhone').value,baseSalary:el('restEmployeeSalary').value,role:el('restEmployeeRole').value});form.reset();el('restEmployeeSalary').value='0';return row},r=>'کارمند «'+r.name+'» ثبت شد و در فهرست کارکنان و انتخاب نقش قرار گرفت.');renderStaffAndShifts()};
 el('restShiftOpenForm').onsubmit=async e=>{e.preventDefault();await run(()=>{const cashier=restaurantRoleEmployees('cashier').find(x=>x.id===el('restShiftCashier').value);if(!cashier)throw Error('ابتدا یک صندوقدار از فهرست کارکنان انتخاب کن.');const row=api.openCashShift({cashier:cashier.name,cashierEmployeeId:cashier.id,openingFloat:el('restShiftOpening').value,cashCode:el('restShiftCashCode').value});e.target.reset();el('restShiftOpening').value='0';return row},r=>'شیفت صندوق برای '+r.cashier+' آغاز شد.');renderStaffAndShifts()};
 el('restShiftList').addEventListener('click',async e=>{const btn=e.target.closest('[data-shift-close]');if(!btn)return;const id=btn.dataset.shiftClose,input=[...el('restShiftList').querySelectorAll('[data-shift-count]')].find(x=>x.dataset.shiftCount===id);if(!input)return;await run(()=>api.closeCashShiftAndPost(id,{countedCash:input.value}),r=>'شیفت بسته شد؛ اختلاف صندوق '+fmt(r.variance)+' تومان'+(r.variance?(r.voucherError?' — ثبت سند اختلاف انجام نشد: '+r.voucherError:' و سند '+(r.variance<0?'کسری':'اضافه')+' صندوق ثبت شد'):'')+'.');renderStaffAndShifts()});
 el('restRecipeForm').onsubmit=async e=>{e.preventDefault();await run(()=>{const inputs=[...el('restRecipeLines').querySelectorAll('.rest-recipe-line')].map(r=>({goodsId:r.querySelector('select').value,quantity:r.querySelector('input').value}));if(!inputs.length||inputs.some(x=>!x.goodsId))throw Error('برای همه ردیف‌های رسپی ماده اولیه انتخاب کن.');const row=api.createRecipe({name:el('restRecipeName').value,outputGoodId:el('restRecipeOutput').value,outputQuantity:el('restRecipeOutputQty').value,inputs});e.target.reset();el('restRecipeOutputQty').value='1';el('restRecipeLines').replaceChildren();return row},r=>'رسپی '+r.name+' ذخیره شد.');api.refresh?.()};
 el('restSupplierForm').onsubmit=async e=>{e.preventDefault();await run(()=>{const row=api.createParty({name:el('restSupplierName').value,type:'supplier',phone:el('restSupplierPhone').value});e.target.reset();return row},r=>'تأمین‌کننده «'+r.name+'» ثبت شد.');api.refresh?.()};
 el('restPurchaseAddLine').onclick=()=>addPurchaseLine();
 el('restPurchaseForm').onsubmit=async e=>{e.preventDefault();await run(async()=>{const lines=[...el('restPurchaseLines').querySelectorAll('.rest-purchase-line')].map(row=>{const fields=row.querySelectorAll('input');return {goodsId:row.querySelector('select').value,quantity:fields[0].value,unitPrice:fields[1].value,discount:fields[2].value}});if(!lines.length||lines.some(x=>!x.goodsId))throw Error('برای همه ردیف‌های خرید، ماده اولیه انتخاب کن.');const payload={type:'purchase',partyId:el('restPurchaseSupplier').value,warehouseId:el('restPurchaseWarehouse').value,date:el('restPurchaseDate').value,paid:el('restPurchasePaid').value,cashCode:el('restPurchaseCash').value,lines};payload.requestId=pendingBusinessRequestId('restaurant-purchase',payload);const invoice=await api.postRestaurantPurchaseDurable(payload);clearPendingBusinessRequestId('restaurant-purchase');e.target.reset();el('restPurchasePaid').value='0';el('restPurchaseDate').value=dateNow();el('restPurchaseLines').replaceChildren();addPurchaseLine();return invoice},r=>'خرید '+r.number+' ثبت شد؛ موجودی و سند حسابداری به‌روزرسانی شد.');api.refresh?.()};
 el('restProductionForm').onsubmit=async e=>{e.preventDefault();await run(async()=>{const payload={recipeId:el('restProductionRecipe').value,batchCount:el('restProductionBatches').value,warehouseId:el('restProductionWarehouse').value,date:el('restProductionDate').value,overhead:el('restProductionOverhead').value,overheadAccount:el('restProductionOverheadAccount').value};payload.requestId=pendingBusinessRequestId('restaurant-production',payload);const row=await api.runProductionDurable(payload);clearPendingBusinessRequestId('restaurant-production');e.target.reset();el('restProductionDate').value=dateNow();el('restProductionBatches').value='1';el('restProductionOverhead').value='0';return row},r=>'تولید '+r.number+' ثبت شد؛ مواد اولیه کسر و محصول نهایی به موجودی اضافه شد.');api.refresh?.()};
 el('restMenuAddIngredient').onclick=addIngredient;
 el('restMenuAddModifier').onclick=()=>modifierEditorRow(el('restMenuModifiers'));
 el('restOpenKds').onclick=openKds;
 el('restSyncNow').onclick=()=>refreshExternal(true);
 el('restLinkGood').onchange=()=>renderMenu();
 el('restLinkForm').onsubmit=async e=>{e.preventDefault();await run(()=>api.linkRestaurantMenuItem({goodsId:el('restLinkGood').value,recipeId:el('restLinkRecipe').value||null,category:el('restLinkCategory').value}),r=>'قلم منو پیوند/ترمیم شد'+(r.recipeId?' (با دستور تهیه).':'.'))};
 el('restResDate').value=dateNow();
 let restReservationSubmitPending=false;el('restResForm').onsubmit=async e=>{e.preventDefault();if(restReservationSubmitPending)return;restReservationSubmitPending=true;const submitButton=e.target.querySelector('button[type="submit"]');if(submitButton){submitButton.disabled=true;submitButton.setAttribute('aria-busy','true')}try{await run(()=>api.createRestaurantReservation({date:el('restResDate').value,time:el('restResTime').value,durationMinutes:el('restResDuration').value,partySize:el('restResParty').value,name:el('restResName').value,phone:el('restResPhone').value,tableId:el('restResTable').value||null,note:el('restResNote').value}),r=>{el('restResName').value='';el('restResPhone').value='';el('restResNote').value='';return 'رزرو '+r.name+' برای '+r.date+' ساعت '+r.time+' ثبت شد.'})}finally{restReservationSubmitPending=false;if(submitButton){submitButton.disabled=false;submitButton.removeAttribute('aria-busy')}}};
 let wasteRequest=reqId('waste');
 el('restWasteForm').onsubmit=async e=>{e.preventDefault();await run(()=>api.recordRestaurantManualWaste({goodsId:el('restWasteGood').value,warehouseId:el('restWasteWarehouse').value,quantity:el('restWasteQty').value,reasonCode:el('restWasteReason').value,note:el('restWasteNote').value,requestId:wasteRequest,date:dateNow()}),r=>{wasteRequest=reqId('waste');el('restWasteQty').value='';el('restWasteNote').value='';return 'ضایعات '+fmt(r.waste.total)+' تومان ثبت شد.'})};
 let tipRequest=reqId('tip');
 el('restTipForm').onsubmit=async e=>{e.preventDefault();await run(()=>api.payoutRestaurantTips({waiterId:el('restTipWaiter').value||null,amount:el('restTipAmount').value,cashCode:el('restTipAccount').value,requestId:tipRequest,date:dateNow()}),r=>{tipRequest=reqId('tip');el('restTipAmount').value='';return 'پرداخت انعام '+fmt(r.payout.amount)+' تومان ثبت شد.'})};
 el('restMenuForm').onsubmit=async e=>{e.preventDefault();const ingredients=[...el('restMenuIngredients').querySelectorAll('.rest-ing-line')].map(r=>({goodsId:r.querySelector('select').value,quantity:Number(r.querySelector('input').value)})).filter(x=>x.goodsId);await run(()=>api.createRestaurantMenuItem({name:el('restMenuName').value,price:el('restMenuPrice').value,taxRate:el('restMenuTax').value,category:el('restMenuCategory').value,ingredients,modifiers:collectModifiers(el('restMenuModifiers'))}),r=>{e.target.reset();el('restMenuCategory').value='منو';el('restMenuTax').value='0';el('restMenuIngredients').replaceChildren();el('restMenuModifiers').replaceChildren();return 'قلم منو '+r.good.name+(r.recipe?' با دستور تهیه':'')+' ثبت شد.'});api.refresh?.()};
 el('restTableForm').onsubmit=async e=>{e.preventDefault();await run(()=>{api.createDiningTable({name:el('restTableName').value,area:el('restTableArea').value,seats:el('restTableSeats').value});e.target.reset();el('restTableArea').value='سالن';el('restTableSeats').value='4'})};
 el('restAddLine').onclick=addLine;
 el('restService').onchange=syncService;
 let restOrderSubmitPending=false;el('restOrderForm').onsubmit=async e=>{e.preventDefault();if(restOrderSubmitPending)return;restOrderSubmitPending=true;const submitButton=e.target.querySelector('button[type="submit"]');if(submitButton){submitButton.disabled=true;submitButton.setAttribute('aria-busy','true')}try{await run(()=>{const serviceType=el('restService').value,lines=[...el('restLines').querySelectorAll('.rest-order-line')].map(row=>({goodsId:row.querySelector('.rest-line-good').value,quantity:Number(row.querySelector('.rest-line-qty').value),unitPrice:Number(row.querySelector('.rest-line-price').value),note:row.querySelector('.rest-line-note').value,modifiers:row.querySelector('.rest-line-mods').value,modifierIds:selectedModifiers(row),hold:row.querySelector('.rest-line-hold')?.checked===true}));if(!lines.length||lines.some(x=>!x.goodsId))throw Error('حداقل یک قلم معتبر به سفارش اضافه کنید.');const order=api.openRestaurantOrder({serviceType,covers:el('restCovers')?.value||undefined,tableId:serviceType==='dine_in'?el('restTable').value:null,partyId:el('restParty').value||undefined,customerName:el('restCustomer').value,warehouseId:el('restWarehouse').value,notes:el('restNote').value,delivery:serviceType==='delivery'?{phone:el('restDeliveryPhone').value,address:el('restDeliveryAddress').value,courier:el('restCourier').value}:null,deliveryFee:serviceType==='delivery'?el('restDeliveryFee').value:0,waiterId:el('restWaiter').value||null,lines});e.target.reset();el('restLines').replaceChildren();addLine();syncService();const shortages=restaurantStockCheck(order.id).shortages;return {order,shortages}},r=>'سفارش '+r.order.number+' ثبت شد.'+(r.shortages.length?' هشدار: '+C.shortageMessage(r.shortages,qtyFmt):''))}finally{restOrderSubmitPending=false;if(submitButton){submitButton.disabled=false;submitButton.removeAttribute('aria-busy')}}};
 el('restRefresh').onclick=render;
 el('restReportForm').onsubmit=e=>{e.preventDefault();try{renderReport(restaurantReport({from:el('restReportFrom').value,to:el('restReportTo').value}))}catch(err){notify(err.message,true)}};
 el('restReportFrom').value=dateNow();el('restReportTo').value=dateNow();
 {const PX=window.HesabyarRestaurantPlusUI;if(PX)PX.mount({api,el,make,button,fill,run,notify,printHtml,printDoc,fmt,qtyFmt,dateNow,statusFa,section,
  menuGoods:()=>restaurantMenu().map(m=>({id:m.goodsId,name:m.name})),stockGoods:()=>goods.filter(g=>g.kind==='goods'&&g.active!==false),warehouses:()=>warehouses.filter(w=>w.active!==false),
  suppliers:()=>parties.filter(p=>['supplier','both'].includes(p.type)),parties:()=>parties,employees:()=>employeesActive(),refreshStaff:renderStaffAndShifts,
  goPage:id=>section.querySelector('[data-workspace-target="'+id+'"]')?.click(),
  startOrderAtTable:tableId=>{section.querySelector('[data-workspace-target="orders"]')?.click();el('restService').value='dine_in';syncService();fill(el('restTable'),restaurantSnapshot().tables.filter(x=>x.active!==false&&x.status==='available').map(x=>({id:x.id,name:x.name+' · '+x.area})),'انتخاب میز آزاد');el('restTable').value=tableId;el('restTable').focus()},
  focusOrder:number=>{section.querySelector('[data-workspace-target="orders"]')?.click();const card=[...section.querySelectorAll('.rest-order-card')].find(c=>c.dataset.order===number);if(card){card.scrollIntoView({block:'center'});card.querySelector('button,select,input')?.focus({preventScroll:true})}},
  loadPurchaseDraft:d=>{section.querySelector('[data-workspace-target="stock"]')?.click();el('restPurchaseSupplier').value=d.supplierId;el('restPurchaseWarehouse').value=d.warehouseId;el('restPurchaseLines').replaceChildren();for(const l of d.lines){const row=addPurchaseLine(),inputs=row.querySelectorAll('input');fill(row.querySelector('select'),goods.filter(g=>g.kind==='goods'&&g.active!==false).map(g=>({id:g.id,name:g.name+' · '+(g.unit||'عدد')})),'انتخاب ماده اولیه');row.querySelector('select').value=l.goodsId;inputs[0].value=String(l.quantity);inputs[1].value=String(l.unitPrice);inputs[2].value='0'}updatePurchaseTotal();notify('پیش‌نویس به فرم خرید منتقل شد؛ پس از بازبینی «ثبت خرید» را بزن. پیش‌نویس تا ثبت قطعی در فهرست می‌ماند.')}})}
 {const BX=window.HesabyarRestaurantBackofficeUI;if(BX)BX.mount({api,el,make,button,fill,run,notify,printHtml,fmt,qtyFmt,dateNow,section,cashAccounts:accounts,menuGoods:()=>restaurantMenu().map(m=>({id:m.goodsId,name:m.name,price:m.price})),stockGoods:()=>goods.filter(g=>g.kind==='goods'&&g.active!==false),warehouses:()=>warehouses.filter(w=>w.active!==false),employees:()=>employeesActive(),goPage:id=>section.querySelector('[data-workspace-target="'+id+'"]')?.click()})}
 {const DX=window.HesabyarDataImportUI;if(DX)try{DX.mount({api,run,notify,dateNow})}catch(e){console.error('Data import mount failed.',e)}}
 {const POS=window.HesabyarCafePos;if(POS)POS.mount({api,section,notify,run,printDoc,warehouseId:()=>{const v=el('restWarehouse')?.value;if(v&&warehouses.some(w=>w.id===v&&w.active!==false))return v;return warehouses.find(w=>w.active!==false)?.id||''}})}
 {const CO=window.HesabyarCafeCheckout;if(CO)section.__cafeCheckout=CO.mount({api,section,notify,run,printDoc,dateNow,isCashBox,accounts:()=>accounts(),billOf:orderId=>{const o=api.restaurantSnapshot().orders.find(x=>x.id===orderId);if(!o)throw Error('سفارش پیدا نشد.');return RC().computeBill(o,billRates())}})}
 {const KDS=window.HesabyarCafeKds;if(KDS)KDS.mount({api,section,notify,run,printDoc})}
 {const KI=window.HesabyarCafeKiosk;if(KI)section.__cafeKiosk=KI.mount({api,section,notify,run})}
 addLine();syncService();render();
 let wasOpen=section.classList.contains('menu-page-open');
 if(typeof MutationObserver==='function')new MutationObserver(()=>{const open=section.classList.contains('menu-page-open');if(open&&!wasOpen){if(pendingExternal)refreshExternal(false);else render()}wasOpen=open}).observe(section,{attributes:true,attributeFilter:['class']});
 return {render,openKds,closeKds,refreshExternal};
}

/* ---------- فاز پنجم: بک‌آفیس (ست، برنامه زمانی منو، سفارش QR، انبارگردانی، کارت هدیه، بیعانه، صندوق انعام، SLA، داشبورد، پایان روز) ---------- */
const BOF=()=>{let c=window.HesabyarRestaurantBackoffice;if(!c&&typeof module!=='undefined'&&module.exports&&typeof require==='function'){try{c=require('./restaurant-backoffice.js')}catch{}}if(!c)throw Error('ماژول بک‌آفیس رستوران (restaurant-backoffice.js) بارگذاری نشده است.');return c};
const MoneyP5=()=>window.HesabyarMoney||(typeof require==='function'?require('./domain/money.js'):null);
const p5Date=v=>{const iso=v?isoOrJalali(v):businessDateIso();if(!validDate(iso))throw Error('تاریخ معتبر نیست.');return iso};
const p5Cash=code=>{const c=String(code||'1001');if(!validCashAccount(c))throw Error('حساب دریافت/پرداخت باید صندوق یا بانک فعال باشد.');return c};
const p5Rid=(prefix,requestId)=>prefix+'-'+(requestId?clean(requestId,60).replace(/[^A-Za-z0-9_-]/g,''):id());
const p5Settings=()=>restaurantSettingsRow();
function saveP5Settings(patch,action){const row={...p5Settings(),id:'restaurant',...patch,updatedAt:nowIso()};persist({settings:[...state.settings.filter(x=>!(x&&x.id==='restaurant')),row],audit:[...state.audit,event(action,'settings',patch)]});return copy(row)}

/* منوی ست (کمبو): اجزا با قیمت مستقل و «تخفیف ست» تخصیص‌یافته؛ درآمد هر جزء = سهم آن از قیمت ست (IFRS 15). */
const comboPriceOf=gid=>{const row=menuRow(gid),g=menuGood(gid);if(!row||!g)throw Error('اجزای ست باید از اقلام منو باشند.');return Number(g.price||0)};
function saveRestaurantCombo(d={}){
 assertWritable();assertRestaurantPermission('promo_manage','combo',{name:clean(d.name,80)});
 const v=BOF().normalizeCombo(d,comboPriceOf),existing=d.id?state.combos.find(c=>c.id===String(d.id)):null;
 if(d.id&&!existing)throw Error('منوی ست پیدا نشد.');
 if(state.combos.some(c=>c.id!==existing?.id&&c.active!==false&&c.name===v.name))throw Error('منوی ستی با این نام وجود دارد.');
 const comps=v.components.map(c=>({...c,name:goods.find(g=>g.id===c.goodsId)?.name||''}));
 const row={...(existing||{id:'cmb-'+id(),createdAt:nowIso()}),...v,components:comps,updatedAt:nowIso()};
 persist({combos:existing?state.combos.map(c=>c.id===row.id?row:c):[...state.combos,row],audit:[...state.audit,event(existing?'combo.updated':'combo.created',row.id,{name:row.name,price:row.price,components:comps.length})]});
 return copy(row);
}
function setRestaurantComboActive(comboId,active){assertRestaurantPermission('promo_manage','combo');const c=state.combos.find(x=>x.id===String(comboId));if(!c)throw Error('منوی ست پیدا نشد.');const next={...c,active:active!==false,updatedAt:nowIso()};persist({combos:state.combos.map(x=>x.id===c.id?next:x),audit:[...state.audit,event(next.active?'combo.activated':'combo.deactivated',c.id,{})]});return copy(next)}
function restaurantCombos(){return state.combos.map(c=>{let available=true,reason='';try{for(const comp of c.components){const row=menuRow(comp.goodsId);OPS().assertOrderable(row,comp.name);if(row&&!BOF().scheduleAllows(row.schedule,Date.now()))throw Error('«'+comp.name+'» خارج از ساعت سرو است.')}}catch(e){available=false;reason=e.message}let standaloneTotal=0;try{standaloneTotal=c.components.reduce((n,x)=>n+Math.round(comboPriceOf(x.goodsId)*x.quantity),0)}catch{}return {...copy(c),standaloneTotal,saving:Math.max(0,standaloneTotal-c.price),available,unavailableReason:reason}})}
/** ورودی سفارش با comboId به ردیف‌های اجزا باز می‌شود (هر ست یک شناسه نمونه دارد تا در صورت‌حساب و KOT کنار هم دیده شوند). */
function expandComboInputs(lines){
 const out=[];
 for(const x of Array.isArray(lines)?lines:[]){
  if(!x||!x.comboId){out.push(x);continue}
  const combo=state.combos.find(c=>c.id===String(x.comboId)&&c.active!==false);if(!combo)throw Error('منوی ست پیدا نشد یا غیرفعال است.');
  const instance='ci-'+id(),rows=BOF().comboLines(combo,x.quantity===undefined?1:x.quantity,gid=>{const g=menuGood(gid);if(!g)throw Error('یکی از اجزای ست «'+combo.name+'» دیگر در منو نیست.');return Number(g.price||0)});
  for(const r of rows)out.push({goodsId:r.goodsId,quantity:r.quantity,discount:r.discount,note:clean(['ست '+combo.name,x.note].filter(Boolean).join(' · '),240),hold:x.hold===true,_combo:{id:combo.id,name:combo.name,instance,share:r.comboShare}});
 }
 return out;
}

/* برنامه زمانی موجود بودن منو (صبحانه/ناهار/شام). */
function setRestaurantMenuSchedule(goodsId,schedule){
 assertRestaurantPermission('promo_manage','menu-schedule',{goodsId});
 const row=menuRow(String(goodsId||''));if(!row)throw Error('قلم منو پیدا نشد؛ ابتدا کالا را به منو پیوند بده.');
 const next={...row,schedule:BOF().normalizeSchedule(schedule),updatedAt:nowIso()};
 persist({menu:state.menu.map(m=>m.id===row.id?next:m),audit:[...state.audit,event('menu.item.schedule',row.id,{goodsId:row.goodsId,windows:next.schedule.length})]});
 return copy(next);
}
function assertScheduled(row,name,at){if(row&&Array.isArray(row.schedule)&&row.schedule.length&&!BOF().scheduleAllows(row.schedule,at===undefined?Date.now():at))throw Error('«'+(name||'قلم')+'» الان سرو نمی‌شود (برنامه: '+BOF().scheduleText(row.schedule)+').')}

/* ---------- سفارش QR مهمان: کد آفلاین → صندوق QR → تأیید کارکنان ---------- */
/** شماره صف روزانه هم از سفارش‌ها و هم از سفارش‌های کیوسک در انتظار تأیید خوانده می‌شود تا شماره‌ای که به مشتری داده شده تکرار نشود. */
const queueHolders=()=>[...state.orders,...state.selfOrders.filter(s=>s&&s.source==='kiosk'&&Number.isSafeInteger(s.queueNumber))];
const KIOSK_TYPES=Object.freeze(['counter','takeaway']);
/** کاتالوگ کیوسک: فقط نام، دسته، قیمت فروش و موجود بودن؛ بها، رسپی، موجودی انبار و هیچ داده کارکنان ارسال نمی‌شود. */
function restaurantKioskCatalog(){return restaurantSelfOrderCatalog().map(i=>({goodsId:i.goodsId,name:i.name,price:i.price,category:i.category,available:i.available}))}
function restaurantKioskSettings(){const s=p5Settings();const n=Number(s.kioskIdleSeconds);return {idleSeconds:Number.isInteger(n)&&n>=15&&n<=600?n:60}}
function setRestaurantKioskSettings(d={}){assertWritable();assertRestaurantPermission('staff_manage','kiosk');const n=Number(digits(String(d.idleSeconds??60)));if(!Number.isInteger(n)||n<15||n>600)throw Error('زمان بازگشت خودکار کیوسک باید بین ۱۵ تا ۶۰۰ ثانیه باشد.');return saveP5Settings({kioskIdleSeconds:n},'settings.kiosk')}
/**
 * سفارش کیوسک (همان رایانه یا پنجره دوم): مستقیم در صندوق «در انتظار تأیید» می‌نشیند و شماره صف روزانه می‌گیرد.
 * به آشپزخانه نمی‌رود و ثبت مالی ندارد؛ صندوق‌دار تأیید می‌کند و پرداخت را می‌گیرد. با requestId تکرارناپذیر است.
 */
function submitRestaurantKioskOrder(d={}){
 assertWritable();
 const serviceType=String(d.serviceType||'');if(!KIOSK_TYPES.includes(serviceType))throw Error('نوع سفارش کیوسک باید «اینجا می‌خورم» یا «بیرون‌بر» باشد.');
 const requestId=d.requestId?clean(d.requestId,80):null;
 if(requestId){const prior=state.selfOrders.find(x=>x.source==='kiosk'&&x.requestId===requestId);if(prior)return {...copy(prior),replay:true}}
 const cat=restaurantSelfOrderCatalog(),merged=new Map();
 for(const it of Array.isArray(d.items)?d.items:[]){const q=Number(it&&it.quantity);if(!Number.isInteger(q)||q<1||q>99)throw Error('تعداد هر قلم کیوسک باید عدد صحیح ۱ تا ۹۹ باشد.');const gid=String(it.goodsId||'');merged.set(gid,(merged.get(gid)||0)+q)}
 if(!merged.size)throw Error('سبد سفارش خالی است.');
 const items=[...merged].map(([gid,q])=>{const m=cat.find(c=>c.goodsId===gid);if(!m)throw Error('یکی از اقلام در منوی فعلی نیست.');if(!m.available)throw Error('«'+m.name+'» الان موجود نیست.');if(q>99)throw Error('تعداد هر قلم کیوسک حداکثر ۹۹ است.');return {goodsId:m.goodsId,name:m.name,quantity:q,price:m.price}});
 const queueDate=businessDateIso(d.date),queueNumber=PLUS().nextQueueNumber(queueHolders(),queueDate);
 const total=items.reduce((n,i)=>n+i.price*i.quantity,0);
 const row={id:'ks-'+id(),code:'KIOSK-'+queueDate+'-'+queueNumber,source:'kiosk',serviceType,tableId:null,tableName:null,queueDate,queueNumber,items,total,note:clean(d.note,80),requestId,status:'pending',createdAt:nowIso()};
 persist({selfOrders:[...state.selfOrders,row],audit:[...state.audit,event('selforder.received',row.id,{source:'kiosk',serviceType,queueNumber,items:items.length})]});
 return copy(row);
}
/** بررسی یک‌باره PIN مدیر (برای خروج از کیوسک)؛ کاربر واردشده عوض نمی‌شود. اگر PIN تعریف نشده باشد خروج آزاد است. */
async function verifyRestaurantManagerPin(managerId,pin){
 const P=PLUS(),members=restaurantMembers();if(!P.permissionsEnforced(members))return true;
 const m=staffMember(String(managerId||''));if(!m||m.role!=='manager'||!m.pinHash)return false;
 const ok=await P.verifyPin(m,String(pin||''));
 if(!ok){try{persist({audit:[...state.audit,event('kiosk.exit.failed','kiosk',{managerId:m.id})]})}catch{}}
 return !!ok;
}
const tableCodeOf=t=>BOF().shortCode('table:'+t.id);
function restaurantSelfOrderCatalog(){const now=Date.now();return restaurantMenu().filter(m=>m.active!==false).map(m=>({goodsId:m.goodsId,name:m.name,price:m.price,category:m.category||'منو',code:BOF().shortCode(m.goodsId),available:m.available!==false&&BOF().scheduleAllows(m.schedule,now)}))}
function restaurantSelfOrderHtml(tableId,meta={}){
 const t=state.tables.find(x=>x.id===String(tableId)&&x.active!==false);if(!t)throw Error('میز پیدا نشد.');
 const cat=restaurantSelfOrderCatalog(),groups=[];for(const it of cat){let g=groups.find(x=>x.category===it.category);if(!g){g={category:it.category,items:[]};groups.push(g)}g.items.push(it)}
 return BOF().selfOrderMenuHtml(groups,{title:clean(meta.title,80)||'سفارش از میز',tableName:t.name,tableCode:tableCodeOf(t),scripts:meta.scripts||[],fmt:meta.fmt});
}
function submitRestaurantSelfOrder(code,d={}){
 assertWritable();
 const text=String(code||'').trim(),o=BOF().decodeSelfOrder(text);
 const table=state.tables.find(t=>t.active!==false&&tableCodeOf(t)===o.table);if(!table)throw Error('میز این کد سفارش پیدا نشد؛ ممکن است QR میز قدیمی باشد.');
 if(state.selfOrders.some(s=>s.code===text&&s.status!=='rejected'))throw Error('این کد سفارش قبلاً دریافت شده است.');
 const cat=restaurantSelfOrderCatalog();
 const items=o.items.map(i=>{const m=cat.find(c=>c.code===i.code);if(!m)throw Error('یکی از اقلام این کد در منوی فعلی نیست؛ از مهمان بخواه منو را دوباره باز کند.');return {goodsId:m.goodsId,name:m.name,quantity:i.quantity,price:m.price}});
 const row={id:'qr-'+id(),code:text,tableId:table.id,tableName:table.name,items,note:o.note,status:'pending',source:d.source==='kiosk'?'kiosk':'qr',createdAt:nowIso()};
 persist({selfOrders:[...state.selfOrders,row],audit:[...state.audit,event('selforder.received',row.id,{tableId:table.id,items:items.length})]});
 return copy(row);
}
function restaurantSelfOrders(filter={}){return copy(state.selfOrders.filter(s=>!filter.status||s.status===filter.status).slice().reverse())}
function acceptRestaurantSelfOrder(selfOrderId,d={}){
 const row=state.selfOrders.find(s=>s.id===String(selfOrderId));if(!row)throw Error('سفارش QR پیدا نشد.');if(row.status!=='pending')throw Error('این سفارش QR قبلاً بررسی شده است.');
 if(row.source==='kiosk'&&KIOSK_TYPES.includes(row.serviceType)){
  const klines=row.items.map(i=>({goodsId:i.goodsId,quantity:i.quantity,note:row.note?'کیوسک: '+row.note:'کیوسک'}));
  const warehouseId=String(d.warehouseId||warehouses.find(w=>w.active!==false)?.id||'');
  const order=openRestaurantOrder({serviceType:row.serviceType,warehouseId,customerName:'کیوسک '+row.queueNumber,notes:'سفارش کیوسک'+(row.note?' · '+row.note:''),lines:klines,_reservedQueue:{date:row.queueDate,number:row.queueNumber},_beforePersist:(next,o)=>{const accepted={...row,status:'accepted',orderId:o.id,acceptedAt:nowIso(),actor:currentActor()?.name||''};next.selfOrders=state.selfOrders.map(s=>s.id===row.id?accepted:s);next.audit=[...(next.audit||state.audit),event('selforder.accepted',row.id,{orderId:o.id,source:'kiosk',queueNumber:o.queueNumber})]}});
  return {order,selfOrder:copy(state.selfOrders.find(s=>s.id===row.id))};
 }
 const lines=row.items.map(i=>({goodsId:i.goodsId,quantity:i.quantity,note:row.note?'QR: '+row.note:'QR'}));
 const open=state.orders.find(o=>o.tableId===row.tableId&&!o.invoiceId&&ACTIVE_STATUSES.includes(o.status));
 const mark=(next,orderId)=>{const accepted={...row,status:'accepted',orderId,acceptedAt:nowIso(),actor:currentActor()?.name||''};next.selfOrders=state.selfOrders.map(s=>s.id===row.id?accepted:s);next.audit=[...(next.audit||state.audit),event('selforder.accepted',row.id,{orderId})]};
 let order;
 if(open)order=addRestaurantOrderItems(open.id,lines,{_beforePersist:next=>mark(next,open.id)});
 else{const table=state.tables.find(t=>t.id===row.tableId);if(!table||table.status!=='available')throw Error('میز «'+row.tableName+'» آزاد نیست و سفارش بازی هم ندارد؛ وضعیت میز را بررسی کن.');const warehouseId=String(d.warehouseId||warehouses.find(w=>w.active!==false)?.id||'');order=openRestaurantOrder({serviceType:'dine_in',tableId:row.tableId,warehouseId,waiterId:d.waiterId||null,customerName:'سفارش QR',notes:'سفارش QR مهمان'+(row.note?' · '+row.note:''),lines,_beforePersist:(next,o)=>mark(next,o.id)})}
 return {order,selfOrder:copy(state.selfOrders.find(s=>s.id===row.id))};
}
function rejectRestaurantSelfOrder(selfOrderId,reason){const row=state.selfOrders.find(s=>s.id===String(selfOrderId));if(!row)throw Error('سفارش QR پیدا نشد.');if(row.status!=='pending')throw Error('این سفارش QR قبلاً بررسی شده است.');const r=clean(reason,200);if(r.length<3)throw Error('دلیل رد سفارش QR را بنویس.');const next={...row,status:'rejected',reason:r,rejectedAt:nowIso()};persist({selfOrders:state.selfOrders.map(s=>s.id===row.id?next:s),audit:[...state.audit,event('selforder.rejected',row.id,{reason:r})]});return copy(next)}

/* ---------- انبارگردانی (شمارش فیزیکی) ---------- */
function startRestaurantStockCount(d={}){
 assertWritable();
 const w=warehouses.find(x=>x.id===String(d.warehouseId||'')&&x.active!==false);if(!w)throw Error('انبار شمارش معتبر نیست.');
 if(state.counts.some(c=>c.warehouseId===w.id&&c.status==='open'))throw Error('برای این انبار یک شمارش باز وجود دارد؛ ابتدا آن را ثبت یا لغو کن.');
 const ids=Array.isArray(d.goodsIds)&&d.goodsIds.length?d.goodsIds.map(String):goods.filter(g=>g.kind==='goods'&&g.active!==false).map(g=>g.id);
 const lines=ids.map(gid=>{const g=goods.find(x=>x.id===gid&&x.kind==='goods'&&x.active!==false);if(!g)throw Error('کالای شمارش انبارپذیر یا فعال نیست.');return {goodsId:g.id,name:g.name,unit:g.unit||'عدد',systemQty:Math.round(stockBalance(g.id,w.id)*1000)/1000,countedQty:null}});
 if(!lines.length)throw Error('کالایی برای شمارش نیست.');
 const row={id:'cnt-'+id(),number:'C-'+String(state.counts.length+1).padStart(5,'0'),warehouseId:w.id,warehouseName:w.name,status:'open',lines,startedAt:nowIso(),by:currentActor()?.name||''};
 persist({counts:[...state.counts,row],audit:[...state.audit,event('count.started',row.id,{warehouseId:w.id,items:lines.length})]});return copy(row);
}
function saveRestaurantCountLines(countId,entries){
 const c=state.counts.find(x=>x.id===String(countId));if(!c||c.status!=='open')throw Error('شمارش باز پیدا نشد.');
 const map=new Map((entries||[]).map(e=>[String(e.goodsId),e.countedQty]));
 const lines=c.lines.map(l=>{if(!map.has(l.goodsId))return l;const v=map.get(l.goodsId);return {...l,countedQty:v===''||v===null||v===undefined?null:BOF().toQty(v,'مقدار شمارش «'+l.name+'»')}});
 const next={...c,lines,updatedAt:nowIso()};persist({counts:state.counts.map(x=>x.id===c.id?next:x)});return copy(next);
}
function cancelRestaurantStockCount(countId){const c=state.counts.find(x=>x.id===String(countId));if(!c||c.status!=='open')throw Error('شمارش باز پیدا نشد.');const next={...c,status:'cancelled',cancelledAt:nowIso()};persist({counts:state.counts.map(x=>x.id===c.id?next:x),audit:[...state.audit,event('count.cancelled',c.id,{})]});return copy(next)}
/**
 * ثبت شمارش: اختلاف هر قلم نسبت به موجودی دفتری لحظه ثبت؛ کسری: ۵۱۰۵ بدهکار / موجودی بستانکار (ارزش دفتری خارج‌شده)،
 * اضافی: موجودی بدهکار / ۵۱۰۵ بستانکار (به بهای میانگین موزون). یک سند با sourceKey یکتا؛ تکرار سند نمی‌سازد.
 */
async function postRestaurantStockCount(countId,d={}){
 assertWritable();assertRestaurantPermission('stock_count',String(countId||''));
 const c=state.counts.find(x=>x.id===String(countId));if(!c)throw Error('شمارش پیدا نشد.');if(c.status==='posted')return {count:copy(c),replay:true};if(c.status!=='open')throw Error('شمارش لغو شده است.');
 if(c.lines.some(l=>l.countedQty===null||l.countedQty===undefined))throw Error('مقدار شمارش همه اقلام را وارد کن (برای قلمی که نداری ۰ بزن).');
 const sourceKey='business:restaurant-count:'+c.id,w=warehouses.find(x=>x.id===c.warehouseId);if(!w)throw Error('انبار شمارش دیگر وجود ندارد.');
 const isoDate=p5Date(d.date);let result=null;
 if(!journalEntries.some(v=>v.sourceKey===sourceKey)&&!stock.some(r=>r.restaurantCountId===c.id)){
  await runDurableBusinessTransaction(()=>{
   const vr=BOF().countVariance(c.lines.map(l=>({...l,systemQty:Math.round(stockBalance(l.goodsId,w.id)*1000)/1000,unitCost:averageUnitCost(l.goodsId,w.id)||Number(goods.find(g=>g.id===l.goodsId)?.cost||0)})));
   let next=stock.slice();const acc={};const add=(code,v)=>{acc[code]=(acc[code]||0)+v};
   for(const r of vr.rows){if(!r.delta)continue;const g=goods.find(x=>x.id===r.goodsId),stockAcct=g?.stockAccount||'1301';const before=Math.round(stockCarryingValue(r.goodsId,w.id,next));next=applyStockMovement(next,{goodsId:r.goodsId,warehouseId:w.id,quantity:r.delta,unitCost:r.unitCost,type:'stock-count',date:isoDate,reference:c.number,note:'انبارگردانی '+c.number,restaurantCountId:c.id});const value=Math.round(stockCarryingValue(r.goodsId,w.id,next))-before;r.value=value;add(stockAcct,value)}
   const lines=[];let net=0;for(const [code,v] of Object.entries(acc)){if(v>0)lines.push({accountCode:code,debit:v});else if(v<0)lines.push({accountCode:code,credit:-v});net+=v}
   if(net>0)lines.push({accountCode:'5105',credit:net});else if(net<0)lines.push({accountCode:'5105',debit:-net});
   const persistNext={stock:next};
   if(lines.length>=2){const chart=stagedRestaurantChart(['countVar']);if(chart)persistNext.chartAccounts=chart;persistNext.voucher=makeVoucher({voucherId:'biz-restcount-'+c.id,date:isoDate,description:'انبارگردانی '+c.number+' · '+w.name,lines,sourceKey,branchId:w.branchId||null})}
   atomicPersist(persistNext);result={rows:vr.rows,shortage:vr.rows.filter(r=>r.value<0).reduce((n,r)=>n-r.value,0),surplus:vr.rows.filter(r=>r.value>0).reduce((n,r)=>n+r.value,0)};
  });
 }
 if(!result){const rows=stock.filter(r=>r.restaurantCountId===c.id);const vr=c.lines.map(l=>{const m=rows.find(r=>r.goodsId===l.goodsId);return {...l,delta:m?Number(m.quantity):0,value:m?Math.round(Number(m.quantity)*Number(m.unitCost||0)):0}});result={rows:vr,shortage:vr.filter(r=>r.value<0).reduce((n,r)=>n-r.value,0),surplus:vr.filter(r=>r.value>0).reduce((n,r)=>n+r.value,0)}}
 const prev=state.counts.filter(x=>x.warehouseId===c.warehouseId&&x.status==='posted').sort((a,b)=>String(b.postedAt).localeCompare(String(a.postedAt)))[0];
 const markIdx=stock.findIndex(r=>r.restaurantCountId===c.id),endIdx=markIdx>=0?markIdx:stock.length;
 const ledgerWindow=stock.slice(prev&&Number.isInteger(prev.ledgerMark)?prev.ledgerMark:0,endIdx).filter(r=>r.warehouseId===c.warehouseId);
 const usage=BOF().usageVariance(ledgerWindow,result.rows.map(r=>({...r,warehouseId:c.warehouseId})));
 const posted={...c,status:'posted',postedAt:nowIso(),date:isoDate,lines:result.rows.map(r=>({goodsId:r.goodsId,name:r.name,unit:r.unit,systemQty:r.systemQty,countedQty:r.countedQty,delta:r.delta,unitCost:r.unitCost,value:r.value})),shortageValue:result.shortage,surplusValue:result.surplus,usage,ledgerMark:stock.length,voucherSourceKey:journalEntries.some(v=>v.sourceKey===sourceKey)?sourceKey:null,by:currentActor()?.name||''};
 await persistDurable({counts:state.counts.map(x=>x.id===c.id?posted:x),audit:[...state.audit,event('count.posted',c.id,{shortage:posted.shortageValue,surplus:posted.surplusValue})]});
 return {count:copy(posted),replay:false};
}
function restaurantStockCounts(){return copy(state.counts.slice().reverse())}

/* ---------- تاریخچه قیمت خرید و بازبینی بهای منو ---------- */
function restaurantPriceHistory(goodsId){const h=BOF().purchasePriceHistory(invoices);return goodsId?copy(h.get(String(goodsId))||[]):BOF().priceChanges(h)}
function restaurantMenuCostReview(opts={}){
 const h=BOF().purchasePriceHistory(invoices),last=gid=>{const rows=h.get(gid);return rows&&rows.length?rows[rows.length-1].unitPrice:0};
 const basis=opts.basis==='average'?'average':'last';
 const avg=gid=>{const ws=warehouses.filter(w=>w.active!==false).map(w=>[stockBalance(gid,w.id),averageUnitCost(gid,w.id)]).filter(([q])=>q>0);const q=ws.reduce((n,[x])=>n+x,0);return q>0?ws.reduce((n,[x,c])=>n+x*c,0)/q:Number(goods.find(g=>g.id===gid)?.cost||0)};
 const priceOf=gid=>basis==='last'?(last(gid)||avg(gid)):avg(gid);
 const items=restaurantMenu().filter(m=>m.recipeId).map(m=>{let unitCost=0,error='';try{unitCost=BOF().recipeUnitCost(m.recipeId,recipes,priceOf,{rollup:true}).unitCost}catch(e){error=e.message}return {goodsId:m.goodsId,name:m.name,price:m.price,unitCost,approvedCost:m.approvedCost??null,error}});
 return {basis,targetPct:Number(opts.targetPct||p5Settings().foodCostTarget||30),items:BOF().menuCostReview(items,opts.targetPct||p5Settings().foodCostTarget||30)};
}
function approveRestaurantMenuCosts(opts={}){assertRestaurantPermission('promo_manage','menu-cost');const r=restaurantMenuCostReview(opts),map=new Map(r.items.filter(i=>!i.error).map(i=>[i.goodsId,i.unitCost]));persist({menu:state.menu.map(m=>map.has(m.goodsId)?{...m,approvedCost:map.get(m.goodsId),approvedCostAt:nowIso()}:m),audit:[...state.audit,event('menu.cost.approved','menu',{items:map.size,basis:r.basis})]});return map.size}
/* آیتم آماده‌سازی (سس، خمیر، شربت پایه…): کالا + دستور تهیه؛ پخت دسته‌ای با تولید واقعی هسته. */
async function createRestaurantPrepItem(d={}){
 assertWritable();const name=clean(d.name,120);if(name.length<2)throw Error('نام آیتم آماده‌سازی معتبر نیست.');
 const inputs=(Array.isArray(d.ingredients)?d.ingredients:[]).filter(x=>x&&x.goodsId);if(!inputs.length)throw Error('آیتم آماده‌سازی باید حداقل یک ماده اولیه داشته باشد.');
 return runDurableBusinessTransaction(()=>{const good=createGood({name,kind:'goods',role:'raw',unit:clean(d.unit,20)||'کیلوگرم',price:0,cost:0,taxRate:0,category:'آماده‌سازی'});const recipe=createRecipe({name:'آماده‌سازی '+name,outputGoodId:good.id,outputQuantity:d.yieldQuantity||1,inputs:inputs.map(x=>({goodsId:String(x.goodsId),quantity:x.quantity})),description:'prep'});return {good:copy(goods.find(g=>g.id===good.id)),recipe:copy(recipe)}});
}
function restaurantPrepItems(){const menuIds=new Set(state.menu.map(m=>m.goodsId));return recipes.filter(r=>!menuIds.has(r.outputGoodId)).map(r=>{let unitCost=0;try{unitCost=BOF().recipeUnitCost(r.id,recipes,gid=>{const ws=warehouses.filter(w=>w.active!==false);const q=ws.reduce((n,w)=>n+stockBalance(gid,w.id),0);return q>0?ws.reduce((n,w)=>n+stockBalance(gid,w.id)*averageUnitCost(gid,w.id),0)/q:Number(goods.find(g=>g.id===gid)?.cost||0)},{rollup:false}).unitCost}catch{}return {recipeId:r.id,name:r.outputGoodName||r.name,goodsId:r.outputGoodId,unit:goods.find(g=>g.id===r.outputGoodId)?.unit||'',yieldQuantity:r.outputQuantity,inputs:copy(r.inputs),unitCost,onHand:Math.round(stockBalance(r.outputGoodId)*1000)/1000}})}
function batchRestaurantPrep(d={}){assertWritable();return runProductionDurable({recipeId:String(d.recipeId||''),warehouseId:String(d.warehouseId||''),batchCount:Number(d.batches||1),date:d.date||dateNow(),requestId:d.requestId||undefined})}

/* ---------- کارت هدیه (پیش‌دریافت ۲۳۰۶، شکست ۴۰۱۴) و بیعانه رزرو (۲۳۰۷، ضبط ۴۰۱۵) ---------- */
/** تسویه بخشی از مانده فاکتور فروش از محل بدهی پیش‌دریافت (کارت هدیه/بیعانه): بدهکار بدهی، بستانکار ۱۱۰۱. داخل تراکنش پایدار. */
function applyInvoiceCreditInTransaction(p){
 const inv=invoices.find(x=>x.id===p.invoiceId&&x.status==='posted'&&x.type==='sale');if(!inv)throw Error('فاکتور فروش ثبت‌شده پیدا نشد.');
 if(!(p.amount>0)||p.amount>inv.due)throw Error('مبلغ ('+p.amount+') باید بیشتر از صفر و حداکثر برابر مانده فاکتور ('+inv.due+') باشد.');
 if(journalEntries.some(v=>v.sourceKey===p.sourceKey))throw Error('این تسویه قبلاً ثبت شده است.');
 const payment={id:makeId(),invoiceId:inv.id,amount:p.amount,cashCode:p.liabilityCode,method:p.method,date:p.date,sourceKey:p.sourceKey,createdAt:nowIso()};
 let remaining=p.amount;const nextInstallments=installments.map(item=>{if(item.invoiceId!==inv.id||item.status==='cancelled'||remaining<=0)return item;const due=Math.max(0,item.amount-item.paid),allocated=Math.min(due,remaining);if(!allocated)return item;remaining-=allocated;const paid=item.paid+allocated;return {...item,paid,status:paid>=item.amount?'paid':'partial',paidAt:p.date}});
 const voucher=makeVoucher({voucherId:'biz-rcredit-'+p.sourceKey.split(':').slice(2).join('-'),date:p.date,description:p.description+' · '+inv.number,lines:[{accountCode:p.liabilityCode,debit:p.amount},{accountCode:'1101',credit:p.amount},...(p.extraLines||[])],sourceKey:p.sourceKey,branchId:inv.branchId||null});if(p.walletRequest)voucher.walletRequest=copy(p.walletRequest);
 const next={invoices:invoices.map(x=>x.id===inv.id?{...inv,paid:inv.paid+p.amount,due:inv.due-p.amount}:x),payments:[...payments,payment],installments:nextInstallments,voucher};
 if(p.chart)next.chartAccounts=p.chart;atomicPersist(next);return inv;
}
/** پس از اعمال اعتبار، خلاصه تسویه سفارش (برای گزارش Z و تحلیل فروش) هم به‌روز می‌شود. */
function noteOrderCredit(invoiceId,amount,code,sourceKey){const o=state.orders.find(x=>x.invoiceId===invoiceId&&x.settlement);if(!o)return state.orders;const s=o.settlement,payments=s.payments||[];if(sourceKey&&payments.some(p=>p&&p.sourceKey===sourceKey))return state.orders;return state.orders.map(x=>x.id===o.id?{...x,settlement:{...s,payments:[...payments,{cashCode:code,amount,sourceKey:sourceKey||null}],paid:Number(s.paid||0)+amount,due:Math.max(0,Number(s.due||0)-amount)}}:x)}
const restaurantInvoice=invoiceId=>{const inv=invoices.find(x=>x.id===String(invoiceId||'')&&x.type==='sale'&&x.status==='posted');if(!inv||!/^REST-/.test(String(inv.number)))throw Error('فاکتور فروش رستوران پیدا نشد.');return inv};
function restaurantUnpaidInvoices(){return copy(invoices.filter(x=>x.type==='sale'&&x.status==='posted'&&/^REST-/.test(String(x.number))&&x.due>0).map(x=>({id:x.id,number:x.number,partyName:x.partyName,total:x.total,due:x.due,date:x.date})))}
const giftByCode=code=>{const c=BOF().normalizeGiftCode(code);return state.giftCards.find(g=>g.code===c)||null};
const p5Today=()=>businessDateIso();
function addMonthsIso(iso,months){const d=new Date(iso+'T00:00:00Z');d.setUTCMonth(d.getUTCMonth()+months);return d.toISOString().slice(0,10)}
function setRestaurantGiftSettings(d={}){assertRestaurantPermission('gift_card','settings');const bp=Math.round(Number(digits(String(d.breakagePercent??0)))*100),m=Number(digits(String(d.expiryMonths??0)));if(!Number.isInteger(bp)||bp<0||bp>9000)throw Error('نرخ شکست مورد انتظار باید بین ۰ تا ۹۰ درصد باشد.');if(!Number.isInteger(m)||m<0||m>60)throw Error('اعتبار کارت هدیه باید بین ۰ تا ۶۰ ماه باشد.');return saveP5Settings({giftBreakageBp:bp,giftExpiryMonths:m},'giftcard.settings')}
async function issueRestaurantGiftCard(d={}){
 assertWritable();
 const amount=BOF().toMoney(d.amount,'مبلغ کارت هدیه');if(amount<1000)throw Error('مبلغ کارت هدیه باید حداقل ۱٬۰۰۰ تومان باشد.');
 const cashCode=p5Cash(d.cashCode),cardId=p5Rid('gc',d.requestId);
 const existing=state.giftCards.find(g=>g.id===cardId);if(existing)return {card:copy(existing),replay:true};
 let code=d.code?BOF().normalizeGiftCode(d.code):BOF().makeGiftCode();while(!d.code&&state.giftCards.some(g=>g.code===code))code=BOF().makeGiftCode();
 if(state.giftCards.some(g=>g.code===code))throw Error('این کد کارت هدیه قبلاً صادر شده است.');
 const isoDate=p5Date(d.date),sourceKey='business:restaurant-gift-issue:'+cardId,months=Number(p5Settings().giftExpiryMonths||0);
 if(!journalEntries.some(v=>v.sourceKey===sourceKey))await runDurableBusinessTransaction(()=>{const chart=stagedRestaurantChart(['gift']);const next={voucher:makeVoucher({voucherId:'biz-restgift-'+cardId,date:isoDate,description:'فروش کارت هدیه '+code,lines:[{accountCode:cashCode,debit:amount},{accountCode:'2306',credit:amount}],sourceKey})};if(chart)next.chartAccounts=chart;atomicPersist(next)});
 const card={id:cardId,code,status:'active',customerName:clean(d.customerName,120),phone:clean(d.phone,20),breakageBp:Number(p5Settings().giftBreakageBp||0),issuedOn:isoDate,expiresOn:months>0?addMonthsIso(isoDate,months):null,events:[{id:'e-'+id(),kind:'issue',amount,cashCode,sourceKey,date:isoDate,createdAt:nowIso()}],createdAt:nowIso()};
 await persistDurable({giftCards:[...state.giftCards,card],audit:[...state.audit,event('giftcard.issued',cardId,{code,amount,cashCode})]});
 return {card:copy(card),replay:false};
}
function restaurantGiftCards(){return state.giftCards.map(g=>({...copy(g),...BOF().giftCardState(g)})).reverse()}
function restaurantGiftCard(code){const g=giftByCode(code);if(!g)throw Error('کارت هدیه‌ای با این کد پیدا نشد.');return {...copy(g),...BOF().giftCardState(g)}}
async function redeemRestaurantGiftCard(d={}){
 assertWritable();
 const card=giftByCode(d.code);if(!card)throw Error('کارت هدیه‌ای با این کد پیدا نشد.');
 if(card.status!=='active')throw Error('کارت هدیه فعال نیست ('+(card.status==='expired'?'منقضی':'مسترد')+').');
 if(card.expiresOn&&card.expiresOn<p5Today())throw Error('اعتبار این کارت هدیه در '+card.expiresOn+' تمام شده است.');
 const inv=restaurantInvoice(d.invoiceId),st=BOF().giftCardState(card),amount=d.amount===undefined||d.amount===''?Math.min(st.customerBalance,inv.due):BOF().toMoney(d.amount,'مبلغ استفاده');
 const plan=BOF().giftRedeemPlan(card,amount,card.breakageBp),eid=p5Rid('gr',d.requestId),sourceKey='business:restaurant-gift-redeem:'+eid;
 if(card.events.some(e=>e.sourceKey===sourceKey))return {card:restaurantGiftCard(card.code),replay:true};
 const isoDate=p5Date(d.date);
 if(!journalEntries.some(v=>v.sourceKey===sourceKey))await runDurableBusinessTransaction(()=>{const kinds=plan.breakageDelta?['gift','giftBreakage']:['gift'];const extra=plan.breakageDelta>0?[{accountCode:'2306',debit:plan.breakageDelta},{accountCode:'4014',credit:plan.breakageDelta}]:plan.breakageDelta<0?[{accountCode:'4014',debit:-plan.breakageDelta},{accountCode:'2306',credit:-plan.breakageDelta}]:[];applyInvoiceCreditInTransaction({invoiceId:inv.id,amount:plan.amount,liabilityCode:'2306',extraLines:extra,sourceKey,date:isoDate,description:'تسویه با کارت هدیه '+card.code,method:'gift_card',chart:stagedRestaurantChart(kinds)})});
 const ev={id:eid,kind:'redeem',amount:plan.amount,breakage:plan.breakageDelta,invoiceId:inv.id,invoiceNumber:inv.number,sourceKey,date:isoDate,createdAt:nowIso()};
 await persistDurable({giftCards:state.giftCards.map(g=>g.id===card.id?{...g,events:[...g.events,ev]}:g),orders:noteOrderCredit(inv.id,plan.amount,'2306'),audit:[...state.audit,event('giftcard.redeemed',card.id,{invoiceNumber:inv.number,amount:plan.amount,breakage:plan.breakageDelta})]});
 const fresh=invoices.find(x=>x.id===inv.id);if(fresh&&fresh.due===0)await window.HesabyarBusiness?.awardRestaurantLoyaltyDurable?.(fresh);
 return {card:restaurantGiftCard(card.code),invoice:copy(fresh),replay:false};
}
/** انقضای کارت‌های سررسیده: مانده بدهی دفتری → درآمد شکست کارت هدیه (۴۰۱۴). برای هر کارت یک‌بار. */
async function expireRestaurantGiftCards(d={}){
 assertWritable();const asOf=d.asOf?isoOrJalali(d.asOf):p5Today();let count=0,value=0;
 for(const card of state.giftCards.filter(g=>g.status==='active'&&g.expiresOn&&g.expiresOn<asOf)){
  const plan=BOF().giftExpirePlan(card),sourceKey='business:restaurant-gift-expire:'+card.id;
  if(plan.amount>0&&!journalEntries.some(v=>v.sourceKey===sourceKey))await runDurableBusinessTransaction(()=>{const chart=stagedRestaurantChart(['gift','giftBreakage']);const next={voucher:makeVoucher({voucherId:'biz-restgiftexp-'+card.id,date:card.expiresOn,description:'انقضای کارت هدیه '+card.code,lines:[{accountCode:'2306',debit:plan.amount},{accountCode:'4014',credit:plan.amount}],sourceKey})};if(chart)next.chartAccounts=chart;atomicPersist(next)});
  const ev={id:'gx-'+card.id,kind:'expire',amount:plan.customerBalance,breakage:plan.amount,sourceKey,date:card.expiresOn,createdAt:nowIso()};
  await persistDurable({giftCards:state.giftCards.map(g=>g.id===card.id?{...g,status:'expired',events:[...g.events,ev]}:g),audit:[...state.audit,event('giftcard.expired',card.id,{breakage:plan.amount})]});
  count++;value+=plan.amount;
 }
 return {count,value};
}
/** استرداد مانده کارت به مشتری (مثلاً به حکم قانون یا رضایت مدیر): بدهی دفتری بدهکار، برگشت شکست شناسایی‌شده (۴۰۱۴) بدهکار، صندوق بستانکار. */
async function refundRestaurantGiftCard(code,d={}){
 assertWritable();const card=giftByCode(code);if(!card)throw Error('کارت هدیه‌ای با این کد پیدا نشد.');if(card.status!=='active')throw Error('فقط کارت فعال قابل استرداد است.');
 assertRestaurantPermission('gift_card',card.id,{action:'refund'});const reason=clean(d.reason,200);if(reason.length<3)throw Error('دلیل استرداد کارت هدیه را بنویس.');
 const st=BOF().giftCardState(card),cashCode=p5Cash(d.cashCode),sourceKey='business:restaurant-gift-refund:'+card.id,isoDate=p5Date(d.date);if(!(st.customerBalance>0))throw Error('مانده‌ای برای استرداد نیست.');
 if(!journalEntries.some(v=>v.sourceKey===sourceKey))await runDurableBusinessTransaction(()=>{const lines=[{accountCode:'2306',debit:st.bookLiability},{accountCode:'4014',debit:st.breakage},{accountCode:cashCode,credit:st.customerBalance}];const chart=stagedRestaurantChart(st.breakage?['gift','giftBreakage']:['gift']);const next={voucher:makeVoucher({voucherId:'biz-restgiftref-'+card.id,date:isoDate,description:'استرداد کارت هدیه '+card.code,lines,sourceKey})};if(chart)next.chartAccounts=chart;atomicPersist(next)});
 const ev={id:'gf-'+card.id,kind:'refund',amount:st.customerBalance,breakage:-st.breakage,cashCode,reason,sourceKey,date:isoDate,createdAt:nowIso()};
 await persistDurable({giftCards:state.giftCards.map(g=>g.id===card.id?{...g,status:'refunded',events:[...g.events,ev]}:g),audit:[...state.audit,event('giftcard.refunded',card.id,{amount:st.customerBalance,reason})]});
 return restaurantGiftCard(card.code);
}
async function takeRestaurantDeposit(reservationId,d={}){
 assertWritable();const r=state.reservations.find(x=>x.id===String(reservationId||''));if(!r)throw Error('رزرو پیدا نشد.');
 if(!['booked','confirmed','seated'].includes(r.status))throw Error('بیعانه فقط برای رزرو فعال دریافت می‌شود.');
 if(state.deposits.some(x=>x.reservationId===r.id&&x.status==='held'))throw Error('برای این رزرو بیعانه نگه‌داشته‌شده وجود دارد.');
 const amount=BOF().toMoney(d.amount,'مبلغ بیعانه');if(!amount)throw Error('مبلغ بیعانه باید بیشتر از صفر باشد.');
 const cashCode=p5Cash(d.cashCode),depId=p5Rid('dep',d.requestId),sourceKey='business:restaurant-deposit:'+depId,isoDate=p5Date(d.date);
 const existing=state.deposits.find(x=>x.id===depId);if(existing)return copy(existing);
 if(!journalEntries.some(v=>v.sourceKey===sourceKey))await runDurableBusinessTransaction(()=>{const chart=stagedRestaurantChart(['deposit']);const next={voucher:makeVoucher({voucherId:'biz-restdep-'+depId,date:isoDate,description:'بیعانه رزرو '+r.name+' · '+r.date+' '+r.time,lines:[{accountCode:cashCode,debit:amount},{accountCode:'2307',credit:amount}],sourceKey})};if(chart)next.chartAccounts=chart;atomicPersist(next)});
 const row={id:depId,reservationId:r.id,name:r.name,phone:r.phone||'',reservationDate:r.date,amount,remaining:amount,status:'held',cashCode,events:[{kind:'received',amount,cashCode,sourceKey,date:isoDate,createdAt:nowIso()}],createdAt:nowIso()};
 await persistDurable({deposits:[...state.deposits,row],audit:[...state.audit,event('deposit.received',depId,{reservationId:r.id,amount,cashCode})]});
 return copy(row);
}
function restaurantDeposits(){return copy(state.deposits.slice().reverse().map(d=>({...d,statusLabel:BOF().DEPOSIT_STATUS[d.status]||d.status,reservationStatus:state.reservations.find(r=>r.id===d.reservationId)?.status||''})))}
/** اعمال بیعانه روی فاکتور سفارشِ همان رزرو (۲۳۰۷ بدهکار / ۱۱۰۱ بستانکار)؛ اگر بیعانه بیشتر از مانده باشد بقیه نگه‌داشته می‌ماند. */
async function applyRestaurantDeposit(depositId,d={}){
 assertWritable();const dep=state.deposits.find(x=>x.id===String(depositId||''));BOF().depositTransition(dep,'applied');
 const r=state.reservations.find(x=>x.id===dep.reservationId),order=r&&r.orderId?state.orders.find(o=>o.id===r.orderId):null;
 const invIds=order?[order.invoiceId,...((order.split&&order.split.guests)||[]).map(g=>g.invoiceId)].filter(Boolean):[];
 const invoiceId=d.invoiceId?String(d.invoiceId):invIds.find(i=>(invoices.find(x=>x.id===i)?.due||0)>0);
 if(!invoiceId||!invIds.includes(invoiceId))throw Error('بیعانه فقط روی فاکتور سفارشِ همین رزرو (پس از تسویه با مانده) اعمال می‌شود.');
 const inv=restaurantInvoice(invoiceId),amount=Math.min(dep.remaining,inv.due);if(!amount)throw Error('فاکتور این رزرو مانده پرداخت‌نشده ندارد.');
 const eid=p5Rid('da',d.requestId),sourceKey='business:restaurant-deposit-apply:'+eid,isoDate=p5Date(d.date);
 if(!journalEntries.some(v=>v.sourceKey===sourceKey))await runDurableBusinessTransaction(()=>applyInvoiceCreditInTransaction({invoiceId:inv.id,amount,liabilityCode:'2307',sourceKey,date:isoDate,description:'اعمال بیعانه رزرو '+dep.name,method:'deposit',chart:stagedRestaurantChart(['deposit'])}));
 const remaining=dep.remaining-amount,next={...dep,remaining,status:remaining?'held':'applied',events:[...dep.events,{kind:'applied',amount,invoiceId:inv.id,invoiceNumber:inv.number,sourceKey,date:isoDate,createdAt:nowIso()}]};
 await persistDurable({deposits:state.deposits.map(x=>x.id===dep.id?next:x),orders:noteOrderCredit(inv.id,amount,'2307'),audit:[...state.audit,event('deposit.applied',dep.id,{invoiceNumber:inv.number,amount})]});
 const fresh=invoices.find(x=>x.id===inv.id);if(fresh&&fresh.due===0)await window.HesabyarBusiness?.awardRestaurantLoyaltyDurable?.(fresh);
 return copy(next);
}
/** استرداد (۲۳۰۷ بدهکار / صندوق بستانکار) یا ضبط بیعانه (۲۳۰۷ بدهکار / ۴۰۱۵ بستانکار)، با دلیل و مجوز مدیر. */
async function closeRestaurantDeposit(depositId,action,d={}){
 assertWritable();const dep=state.deposits.find(x=>x.id===String(depositId||''));BOF().depositTransition(dep,action);if(action==='applied')throw Error('برای اعمال از «اعمال روی فاکتور» استفاده کن.');
 assertRestaurantPermission('gift_card',dep.id,{action});const reason=clean(d.reason,200);if(reason.length<3)throw Error('دلیل '+(action==='refunded'?'استرداد':'ضبط')+' بیعانه را بنویس.');
 const amount=dep.remaining,isoDate=p5Date(d.date),sourceKey='business:restaurant-deposit-'+(action==='refunded'?'refund':'forfeit')+':'+dep.id,cashCode=action==='refunded'?p5Cash(d.cashCode||dep.cashCode):null;
 if(!journalEntries.some(v=>v.sourceKey===sourceKey))await runDurableBusinessTransaction(()=>{const chart=stagedRestaurantChart(action==='forfeited'?['deposit','depositForfeit']:['deposit']);const next={voucher:makeVoucher({voucherId:'biz-restdep'+(action==='refunded'?'ref':'forf')+'-'+dep.id,date:isoDate,description:(action==='refunded'?'استرداد':'ضبط')+' بیعانه رزرو '+dep.name,lines:[{accountCode:'2307',debit:amount},{accountCode:action==='refunded'?cashCode:'4015',credit:amount}],sourceKey})};if(chart)next.chartAccounts=chart;atomicPersist(next)});
 const next={...dep,remaining:0,status:action,events:[...dep.events,{kind:action,amount,cashCode,reason,sourceKey,date:isoDate,createdAt:nowIso()}]};
 await persistDurable({deposits:state.deposits.map(x=>x.id===dep.id?next:x),audit:[...state.audit,event('deposit.'+action,dep.id,{amount,reason})]});
 return copy(next);
}
/** گردش نقدی کارت هدیه و بیعانه برای گزارش شیفت صندوق (دریافت مثبت، استرداد منفی). */
/* ---------- بازطراحی کافه فاز ۳: تأیید تخفیف با PIN مدیر و کیف پول مشتری (۲۳۰۸) ---------- */
/** تخفیف مدیر-محور با PIN یک‌باره: PIN مدیر بررسی می‌شود و تخفیف با نام تأییدکننده در رویدادها ثبت می‌شود؛ کاربر واردشده عوض نمی‌شود. */
async function applyRestaurantDiscountWithPin(orderId,d={},approval={}){
 assertWritable();const P=PLUS(),members=restaurantMembers(),m=staffMember(String(approval.managerId||''));
 if(!P.permissionsEnforced(members))return adjustRestaurantBill(orderId,d,null);
 if(!m||m.role!=='manager'||!m.pinHash)throw Error('مدیر تأییدکننده با PIN پیدا نشد.');
 const actor=P.actorFor(m);if(!P.can(members,actor,'discount'))throw Error(P.deniedMessage('discount',actor));
 if(!(await P.verifyPin(m,String(approval.pin||'')))){try{persist({audit:[...state.audit,event('discount.approval.failed',String(orderId||''),{managerId:m.id,name:m.name})]})}catch{}throw Error('PIN مدیر درست نیست؛ تخفیف اعمال نشد.')}
 return adjustRestaurantBill(orderId,d,{id:m.id,name:m.name});
}
const WALLET_PREFIX='business:restaurant-wallet-';
const walletKeyParts=key=>{const k=String(key||'');if(!k.startsWith(WALLET_PREFIX))return null;const [kind,partyId,eid]=k.slice(WALLET_PREFIX.length).split(':');return kind&&partyId&&eid?{kind,partyId,eid}:null};
function walletVouchers(partyId){return journalEntries.filter(v=>{const k=walletKeyParts(v.sourceKey);return k&&(!partyId||k.partyId===String(partyId))})}
/** مانده کیف پول مستقیم از دفتر کل خوانده می‌شود (بستانکار منهای بدهکار ۲۳۰۸ در اسناد کیف پول همان مشتری). */
function restaurantWalletBalance(partyId){if(!partyId)return 0;return walletVouchers(partyId).reduce((n,v)=>n+v.lines.filter(x=>x.accountCode==='2308').reduce((m,x)=>m+Number(x.credit||0)-Number(x.debit||0),0),0)}
function restaurantWalletHistory(partyId){return walletVouchers(partyId).map(v=>{const k=walletKeyParts(v.sourceKey),w=v.lines.find(x=>x.accountCode==='2308')||{},other=v.lines.find(x=>x.accountCode!=='2308');return {id:k.eid,kind:k.kind,amount:Number(w.credit||0)-Number(w.debit||0),cashCode:other?other.accountCode:null,date:v.date,description:v.description,createdAt:v.createdAt}}).reverse()}
const walletParty=pid=>{const p=parties.find(x=>x.id===String(pid||'')&&['customer','both'].includes(x.type)&&x.active!==false);if(!p)throw Error('برای کیف پول ابتدا یک مشتری ثبت‌شده انتخاب کن.');return p};
const walletFingerprint=payload=>stableFinancialValue({version:1,...payload});
function walletReplay(sourceKey,fingerprint,requestId,operation){
 const prior=journalEntries.find(v=>v&&(v.sourceKey===sourceKey||(v.walletRequest?.requestId===requestId&&v.walletRequest?.operation===operation)));
 if(!prior)return null;
 const meta=prior.walletRequest;
 if(prior.sourceKey!==sourceKey||!meta||meta.version!==1||meta.operation!==operation||meta.requestId!==requestId||meta.fingerprint!==fingerprint)throw Error('شناسه درخواست کیف پول قبلاً با اطلاعات متفاوت استفاده شده است؛ درخواست جدید رد شد.');
 return prior;
}
async function withRestaurantWalletLock(work){
 const locks=globalThis.navigator?.locks;
 if(!locks||typeof locks.request!=='function')throw Error('این مرورگر قفل امن عملیات کیف پول را پشتیبانی نمی‌کند؛ عملیات مالی انجام نشد.');
 const vault=window.HesabyarVault;
 if(typeof vault?.assertCurrent!=='function')throw Error('بررسی تازگی مخزن امن برای کیف پول در دسترس نیست.');
 const lockName='hesabyar-business-operation:'+selectedWorkspaceIdForBusinessDraft()+':shared-operations';
 return locks.request(lockName,{mode:'exclusive'},async()=>{
  try{await vault.assertCurrent()}catch(error){
   if(!String(error?.message||error).includes('عقب'))throw error;
   if(typeof vault.refreshLatest!=='function')throw Error('تازه‌خوانی مخزن امن برای عملیات کیف پول در دسترس نیست.');
   await vault.refreshLatest.call(vault);await vault.assertCurrent();
  }
  const readArray=(key,current)=>{const raw=localStorage.getItem(key);if(raw===null)return current;let value;try{value=JSON.parse(raw)}catch(error){throw Error('داده کیف پول/دفتر کل آسیب‌دیده است؛ عملیات مالی متوقف شد.')}if(!Array.isArray(value))throw Error('ساختار داده '+key+' معتبر نیست؛ عملیات کیف پول متوقف شد.');return value};
  parties=readArray('hesabyar_business_parties_v1',parties);invoices=readArray('hesabyar_business_invoices_v1',invoices);payments=readArray('hesabyar_business_payments_v1',payments);installments=readArray('hesabyar_business_installments_v1',installments);banks=readArray('hesabyar_business_bank_accounts_v1',banks);
  chartAccounts=readArray('hesabyar_chart_accounts_v1',chartAccounts);journalEntries=readArray('hesabyar_journal_entries_v1',journalEntries);reloadState();assertWritable();
  return await work();
 });
}
/** شارژ کیف پول: بدهکار صندوق/بانک، بستانکار کیف پول مشتریان (۲۳۰۸)؛ درآمد نیست. با requestId تکراری دوباره ثبت نمی‌شود. */
async function topUpRestaurantWallet(d={}){
 const partyId=String(d.partyId||''),amount=BOF().toMoney(d.amount,'مبلغ شارژ کیف پول');if(!amount)throw Error('مبلغ شارژ کیف پول باید بیشتر از صفر باشد.');
 const eid=p5Rid('wt',d.requestId),isoDate=p5Date(d.date);
 return withRestaurantWalletLock(async()=>{
  const party=walletParty(partyId),cashCode=p5Cash(d.cashCode),sourceKey=WALLET_PREFIX+'topup:'+party.id+':'+eid;
  const fingerprint=walletFingerprint({operation:'topup',partyId:party.id,amount,cashCode,date:isoDate});
  const result=await runDurableBusinessTransaction(()=>{
   if(walletReplay(sourceKey,fingerprint,eid,'topup'))return {replay:true};
   const chart=stagedRestaurantChart(['wallet']),voucher=makeVoucher({voucherId:'biz-restwallet-'+eid,date:isoDate,description:('شارژ کیف پول · '+party.name).slice(0,240),lines:[{accountCode:cashCode,debit:amount},{accountCode:'2308',credit:amount}],sourceKey});
   voucher.walletRequest={version:1,operation:'topup',fingerprint,requestId:eid,partyId:party.id,amount};
   const next={voucher};if(chart)next.chartAccounts=chart;atomicPersist(next);return {replay:false};
  });
  if(!state.audit.some(e=>e.action==='wallet.topup'&&e.entityId===party.id&&e.details?.requestId===eid))await persistDurable({audit:[...state.audit,event('wallet.topup',party.id,{amount,cashCode,requestId:eid})]});
  return {balance:restaurantWalletBalance(party.id),replay:result.replay};
 });
}
/** پرداخت مانده فاکتور رستوران از کیف پول همان مشتری (مثل مسیر کارت هدیه): بدهکار ۲۳۰۸، بستانکار دریافتنی ۱۱۰۱. */
async function payRestaurantInvoiceFromWallet(d={}){
 const invoiceId=String(d.invoiceId||''),eid=p5Rid('wr',d.requestId),isoDate=p5Date(d.date),hasAmount=d.amount!==undefined&&d.amount!=='',requestedAmount=hasAmount?BOF().toMoney(d.amount,'مبلغ پرداخت از کیف پول'):null;
 return withRestaurantWalletLock(async()=>{
  const inv=restaurantInvoice(invoiceId);if(!inv.partyId)throw Error('فاکتور مشتری ندارد.');
  const sourceKey=WALLET_PREFIX+'redeem:'+inv.partyId+':'+eid,fingerprint=walletFingerprint({operation:'redeem',partyId:inv.partyId,invoiceId:inv.id,amount:hasAmount?requestedAmount:'auto',date:isoDate});
  const result=await runDurableBusinessTransaction(()=>{
   const fresh=restaurantInvoice(invoiceId);if(fresh.partyId!==inv.partyId)throw Error('مشتری فاکتور در زمان پرداخت تغییر کرده است؛ عملیات متوقف شد.');
   const prior=walletReplay(sourceKey,fingerprint,eid,'redeem');if(prior)return {replay:true,amount:Number(prior.walletRequest.amount||0)};
   const balance=restaurantWalletBalance(fresh.partyId),amount=hasAmount?requestedAmount:Math.min(balance,fresh.due);
   if(!(amount>0))throw Error('مبلغی برای پرداخت از کیف پول نیست.');
   if(amount>balance)throw Error('موجودی کیف پول ('+balance+') کمتر از مبلغ ('+amount+') است.');
   if(amount>fresh.due)throw Error('مبلغ پرداخت از کیف پول بیشتر از مانده فاکتور است.');
   const walletRequest={version:1,operation:'redeem',fingerprint,requestId:eid,partyId:fresh.partyId,invoiceId:fresh.id,amount};
   applyInvoiceCreditInTransaction({invoiceId:fresh.id,amount,liabilityCode:'2308',sourceKey,date:isoDate,description:'پرداخت از کیف پول مشتری',method:'wallet',chart:stagedRestaurantChart(['wallet']),walletRequest});
   return {replay:false,amount};
  });
  const fresh=invoices.find(x=>x.id===invoiceId),orders=noteOrderCredit(invoiceId,result.amount,'2308',sourceKey),auditExists=state.audit.some(e=>e.action==='wallet.redeemed'&&e.entityId===inv.partyId&&e.details?.requestId===eid);
  if(orders!==state.orders||!auditExists)await persistDurable({orders,audit:auditExists?state.audit:[...state.audit,event('wallet.redeemed',inv.partyId,{invoiceNumber:inv.number,amount:result.amount,requestId:eid})]});
  const current=invoices.find(x=>x.id===invoiceId);if(current&&current.due===0)await window.HesabyarBusiness?.awardRestaurantLoyaltyDurable?.(current);
  return {balance:restaurantWalletBalance(inv.partyId),invoice:copy(current||fresh),replay:result.replay};
 });
}
/** بازپرداخت موجودی کیف پول به مشتری (نقد/بانک): فقط با دسترسی «برگشت/استرداد». */
async function refundRestaurantWallet(d={}){
 const partyId=String(d.partyId||''),eid=p5Rid('wc',d.requestId),isoDate=p5Date(d.date),hasAmount=d.amount!==undefined&&d.amount!=='',requestedAmount=hasAmount?BOF().toMoney(d.amount,'مبلغ بازپرداخت کیف پول'):null;
 return withRestaurantWalletLock(async()=>{
  const party=walletParty(partyId);assertRestaurantPermission('refund',party.id,{action:'wallet-refund'});const cashCode=p5Cash(d.cashCode),sourceKey=WALLET_PREFIX+'cashout:'+party.id+':'+eid;
  const fingerprint=walletFingerprint({operation:'cashout',partyId:party.id,amount:hasAmount?requestedAmount:'auto',cashCode,date:isoDate});
  const result=await runDurableBusinessTransaction(()=>{
   const prior=walletReplay(sourceKey,fingerprint,eid,'cashout');if(prior)return {replay:true,amount:Number(prior.walletRequest.amount||0)};
   const balance=restaurantWalletBalance(party.id),amount=hasAmount?requestedAmount:balance;
   if(!(amount>0))throw Error('موجودی‌ای برای بازپرداخت نیست.');if(amount>balance)throw Error('مبلغ بازپرداخت بیشتر از موجودی کیف پول است.');
   const chart=stagedRestaurantChart(['wallet']),voucher=makeVoucher({voucherId:'biz-restwalletout-'+eid,date:isoDate,description:('بازپرداخت کیف پول · '+party.name).slice(0,240),lines:[{accountCode:'2308',debit:amount},{accountCode:cashCode,credit:amount}],sourceKey});
   voucher.walletRequest={version:1,operation:'cashout',fingerprint,requestId:eid,partyId:party.id,amount};
   const next={voucher};if(chart)next.chartAccounts=chart;atomicPersist(next);return {replay:false,amount};
  });
  if(!state.audit.some(e=>e.action==='wallet.refunded'&&e.entityId===party.id&&e.details?.requestId===eid))await persistDurable({audit:[...state.audit,event('wallet.refunded',party.id,{amount:result.amount,cashCode,requestId:eid})]});
  return {balance:restaurantWalletBalance(party.id),replay:result.replay};
 });
}
function walletCashMovements(){const out=[];for(const v of walletVouchers()){const k=walletKeyParts(v.sourceKey);if(k.kind!=='topup'&&k.kind!=='cashout')continue;const other=v.lines.find(x=>x.accountCode!=='2308');if(!other)continue;out.push({cashCode:other.accountCode,amount:Number(other.debit||0)-Number(other.credit||0),createdAt:v.createdAt,kind:'restaurant-wallet'})}return out}
/** سطح مشتری (برنزی/نقره‌ای/طلایی) فقط‌خواندنی از جمع فروش‌های تسویه‌شده ۱۲ ماه اخیر؛ امتیاز و حساب‌ها تغییری نمی‌کنند. */
function restaurantCustomerTier(partyId,opts={}){const T=window.HesabyarCafeCheckoutCore;if(!T||!partyId)return null;return T.customerTier(state.orders,String(partyId),{now:opts.now})}
function backofficeCashMovements(){const out=[];for(const g of state.giftCards)for(const e of g.events||[])if(e.cashCode&&(e.kind==='issue'||e.kind==='refund'))out.push({cashCode:e.cashCode,amount:e.kind==='refund'?-e.amount:e.amount,createdAt:e.createdAt,kind:'restaurant-gift'});for(const dp of state.deposits)for(const e of dp.events||[])if(e.cashCode&&(e.kind==='received'||e.kind==='refunded'))out.push({cashCode:e.cashCode,amount:e.kind==='refunded'?-e.amount:e.amount,createdAt:e.createdAt,kind:'restaurant-deposit'});return out}

/* ---------- صندوق انعام (tip pooling) ---------- */
function restaurantTipPoolPreview(d={}){
 const from=d.from?isoOrJalali(d.from):p5Today(),to=d.to?isoOrJalali(d.to):from;if(from>to)throw Error('بازه صندوق انعام نامعتبر است.');
 const tips=state.tips.filter(t=>t.kind==='tip'&&!t.pooledIn&&t.date>=from&&t.date<=to),total=tips.reduce((n,t)=>n+Number(t.amount||0),0);
 const parts=(d.participants||[]).filter(p=>p&&p.employeeId).map(p=>{const e=employees.find(x=>x.id===String(p.employeeId)&&x.active!==false);if(!e)throw Error('کارمند انتخاب‌شده در فهرست کارکنان فعال نیست.');return {employeeId:e.id,name:e.name,role:e.restaurantRole||'waiter',hours:p.hours,weight:p.weight}});
 return {from,to,tips,total,shares:parts.length&&total?BOF().tipPoolShares(total,parts):[]};
}
function createRestaurantTipPool(d={}){
 assertWritable();assertRestaurantPermission('staff_manage','tip-pool');
 const pv=restaurantTipPoolPreview(d);if(!pv.total)throw Error('انعام تقسیم‌نشده‌ای در این بازه نیست.');if(!pv.shares.length)throw Error('حداقل یک نفر برای تقسیم انعام انتخاب کن.');
 const poolId='pool-'+id(),now=nowIso(),out=new Map();for(const t of pv.tips)out.set(t.waiterId||'',(out.get(t.waiterId||'')||0)+Number(t.amount));
 const ids=new Set(pv.tips.map(t=>t.id));
 const rows=[...[...out.entries()].map(([w,amount])=>({id:'po-'+id(),kind:'pool_out',poolId,orderId:null,waiterId:w||null,waiterName:w?employees.find(e=>e.id===w)?.name||'':'',amount,date:pv.to,createdAt:now})),...pv.shares.filter(s=>s.share>0).map(s=>({id:'pi-'+id(),kind:'pool_in',poolId,orderId:null,waiterId:s.employeeId,waiterName:s.name,amount:s.share,hours:s.hours,weight:s.weight,date:pv.to,createdAt:now}))];
 persist({tips:[...state.tips.map(t=>ids.has(t.id)?{...t,pooledIn:poolId}:t),...rows],audit:[...state.audit,event('tips.pooled',poolId,{from:pv.from,to:pv.to,total:pv.total,participants:pv.shares.length})]});
 return {poolId,from:pv.from,to:pv.to,total:pv.total,shares:pv.shares.map(s=>({employeeId:s.employeeId,name:s.name,hours:s.hours,weight:s.weight,share:s.share}))};
}

/* ---------- SLA آشپزخانه، داشبورد، پایان روز، خروجی مودیان ---------- */
async function setRestaurantKdsSla(warn,late){
 return runKitchenTicketTransaction(async()=>{
  assertRestaurantPermission('staff_manage','kds-sla');
  const patch=BOF().normalizeSlaMinutes(warn,late),row={...p5Settings(),id:'restaurant',...patch,updatedAt:nowIso()};
  persist({settings:[...state.settings.filter(x=>!(x&&x.id==='restaurant')),row],audit:[...state.audit,event('kds.sla','settings',patch)]});
  return copy(row);
 });
}
const kdsSlaMinutes=()=>{const s=p5Settings();try{return BOF().normalizeSlaMinutes(s.warnMinutes??10,s.lateMinutes??15)}catch{return {warnMinutes:10,lateMinutes:15}}};
function restaurantKdsSla(d={}){const from=d.from?isoOrJalali(d.from):p5Today(),to=d.to?isoOrJalali(d.to):from;const day=t=>String(t.createdAt||'').slice(0,10);return {...BOF().kdsSla(state.tickets.filter(t=>day(t)>=from&&day(t)<=to),kdsSlaMinutes()),...kdsSlaMinutes(),from,to,stations:state.stations.map(s=>({id:s.id,name:s.name}))}}
function restaurantSalesDashboard(d={}){const from=d.from?isoOrJalali(d.from):p5Today(),to=d.to?isoOrJalali(d.to):from;return BOF().salesDashboard(state.orders,{from,to})}
function restaurantEodStatus(d={}){
 const iso=d.date?isoOrJalali(d.date):p5Today(),man=(state.eod.find(x=>x.date===iso)||{}).manual||{};
 const unpaid=invoices.filter(x=>x.type==='sale'&&x.status==='posted'&&/^REST-/.test(String(x.number))&&x.date===iso&&x.due>0).length;
 const ctx={openOrders:state.orders.filter(o=>ACTIVE_STATUSES.includes(o.status)&&!o.invoiceId).length,openTickets:state.tickets.filter(t=>['queued','preparing'].includes(t.status)).length,openShifts:shifts.filter(s=>s.status==='open').length,unpaidInvoices:unpaid,staleDeposits:state.deposits.filter(x=>x.status==='held'&&x.reservationDate&&x.reservationDate<iso).length,pendingQr:state.selfOrders.filter(s=>s.status==='pending').length,unpaidTips:Math.max(0,restaurantTipBalances().reduce((n,b)=>n+b.balance,0)),zDone:state.audit.some(e=>e.action==='report.z'&&String(e.details?.date||e.entityId||'').includes(iso)),countDone:state.counts.some(c=>c.status==='posted'&&String(c.date||'')===iso),backupDone:man.backup===true,manual:man};
 return {date:iso,...BOF().eodChecklist(ctx),closedAt:(state.eod.find(x=>x.date===iso)||{}).closedAt||null};
}
function setRestaurantEodItem(date,itemId,checked){const iso=date?isoOrJalali(date):p5Today();const row=state.eod.find(x=>x.date===iso)||{id:'eod-'+iso,date:iso,manual:{}};const next={...row,manual:{...row.manual,[clean(itemId,20)]:checked===true},updatedAt:nowIso()};persist({eod:[...state.eod.filter(x=>x.date!==iso),next],audit:[...state.audit,event('eod.item',next.id,{item:itemId,checked:checked===true})]});return restaurantEodStatus({date:iso})}
function closeRestaurantDay(date){const st=restaurantEodStatus({date});if(!st.complete)throw Error('چک‌لیست پایان روز کامل نیست: '+st.items.filter(i=>!i.ok).map(i=>i.label).join('، '));const row=state.eod.find(x=>x.date===st.date)||{id:'eod-'+st.date,date:st.date,manual:{}};const next={...row,closedAt:nowIso(),closedBy:currentActor()?.name||''};persist({eod:[...state.eod.filter(x=>x.date!==st.date),next],audit:[...state.audit,event('eod.closed',next.id,{date:st.date})]});return {...st,closedAt:next.closedAt}}
function restaurantTaxExportCsv(d={}){const from=d.from?isoOrJalali(d.from):'',to=d.to?isoOrJalali(d.to):'';return PLUS().toCsv(BOF().taxExportRows(invoices.filter(x=>/^REST-/.test(String(x.number))||invoices.some(o=>o.id===x.originalInvoiceId&&/^REST-/.test(String(o.number)))),{from,to}))}

/* ---------- ورود از اکسل/CSV (اقلام منو، کالا، مشتری، تأمین‌کننده، موجودی اول دوره) ----------
 * فایل در رابط خوانده و پیش‌نمایش می‌شود؛ اینجا داده دوباره با داده روز اعتبارسنجی و همه ردیف‌ها در یک تراکنش پایدار
 * (atomicPersist + flush مخزن) ثبت می‌شوند. requestId تکرار کلیک یا ارسال دوباره همان دسته را بی‌اثر می‌کند. */
const IMP=()=>{let c=window.HesabyarDataImport;if(!c&&typeof module!=='undefined'&&module.exports&&typeof require==='function'){try{c=require('./data-import.js')}catch{}}if(!c)throw Error('ماژول ورود اطلاعات (data-import.js) بارگذاری نشده است.');return c};
function dataImportContext(){return {goods,parties,warehouses:warehouses.filter(w=>w&&w.active!==false),stock,menu:state.menu.map(m=>({goodsId:m.goodsId})),stations:state.stations.filter(s=>s.active!==false)}}
function dataImportTemplate(entity){return IMP().templateCsv(entity)}
function previewDataImport(entity,rows){return IMP().previewFromTable(entity,rows,dataImportContext())}
function validateDataImport(entity,records){return IMP().validateRecords(entity,records,dataImportContext())}
const importGoodRow=(v,overrides={})=>{const kind=v.kind==='service'?'service':'goods',role=kind==='service'?'service':(v.role==='finished'?'finished':'raw'),unit=String(v.unit||'عدد').trim().slice(0,20)||'عدد',price=Number(v.price||0);return {id:makeId(),name:v.name,code:v.code||'',unit,units:normalizeGoodUnits(unit),kind,role,prices:{consumer:price,retail:0,wholesale:0,agent:0},priceTiers:[],trackSerials:false,category:String(v.category||'سایر').trim().slice(0,80)||'سایر',stockAccount:kind==='service'?'5001':(role==='finished'?'1302':'1301'),price,cost:Number(v.cost||0),taxRate:Number(v.taxRate||0),minStock:Number(v.minStock||0),active:true,createdAt:new Date().toISOString(),...overrides}};
const updateGoodRow=(g,v)=>{const next={...g,name:v.name||g.name};if(v.price!==null&&v.price!==undefined){next.price=v.price;next.prices={...(g.prices||{}),consumer:v.price}}if(v.cost!==null&&v.cost!==undefined)next.cost=v.cost;if(v.taxRate!==null&&v.taxRate!==undefined)next.taxRate=v.taxRate;if(v.minStock!==null&&v.minStock!==undefined)next.minStock=v.minStock;if(v.category)next.category=String(v.category).slice(0,80);if(v.code&&!g.code)next.code=v.code;return next};
async function importData(entity,records,opts={}){
 assertWritable();
 const I=IMP();I.ENTITIES[entity]||(()=>{throw Error('نوع داده ورودی معتبر نیست.')})();
 const requestId=String(opts.requestId||'').trim();if(!requestId||requestId.length>128)throw Error('شناسه درخواست ورود اطلاعات لازم است (۱ تا ۱۲۸ نویسه).');
 if(!Array.isArray(records)||!records.length)throw Error('ردیفی برای ثبت وجود ندارد.');
 if(records.length>I.MAX_ROWS)throw Error('تعداد ردیف‌ها بیش از سقف '+I.MAX_ROWS+' ردیف است؛ فایل را به چند بخش تقسیم کن.');
 const mode=opts.duplicates==='update'?'update':'skip';
 const cleanRecords=records.map(r=>{const o={};for(const c of I.ENTITIES[entity].columns)o[c.key]=String(r&&r[c.key]!==undefined&&r[c.key]!==null?r[c.key]:'');return o});
 const payload={entity,mode,date:entity==='opening'?String(opts.date||''):'',records:cleanRecords};
 const prior=findBusinessReplay(auditEvents,'data-import',requestId,payload);if(prior)return {...copy(prior.details.summary),replayed:true};
 assertRestaurantPermission('data_import','import:'+entity,{entity,rows:cleanRecords.length});
 const restKeys=[KEY.menu,KEY.stations,KEY.audit],restBefore=restKeys.map(k=>localStorage.getItem(k)),restMemory={menu:copy(state.menu),stations:copy(state.stations),audit:copy(state.audit)};
 const restoreRestaurant=()=>{state.menu=restMemory.menu;state.stations=restMemory.stations;state.audit=restMemory.audit;restKeys.forEach((k,i)=>{try{if(restBefore[i]===null)localStorage.removeItem(k);else localStorage.setItem(k,restBefore[i])}catch(e){console.error('Import rollback failed for '+k,e)}})};
 let restaurantTouched=false;
 try{
  return await runDurableBusinessTransaction(()=>{
   const replay=findBusinessReplay(auditEvents,'data-import',requestId,payload);if(replay)return {...copy(replay.details.summary),replayed:true};
   const preview=I.validateRecords(entity,cleanRecords,dataImportContext()),bad=preview.rows.filter(r=>r.status==='error');
   if(bad.length)throw Error('ورود اطلاعات انجام نشد؛ '+bad.length+' ردیف خطا دارد (نخستین: ردیف '+(bad[0].index+2)+' — '+bad[0].errors[0]+').');
   const plan=I.planImport(preview,mode),batchId=makeId(),now=new Date().toISOString();
   const summary={entity,batchId,created:plan.create.length,updated:plan.update.length,skipped:plan.skip.length,total:cleanRecords.length,voucherId:null,value:0};
   const next={};let voucher=null;
   if(entity==='goods'||entity==='menu'){
    let nextGoods=goods.slice();const createdIds=[];
    for(const r of plan.create){const v=r.values,row=importGoodRow(entity==='menu'?{...v,kind:'goods',role:'finished',cost:0}:v);nextGoods.push(row);createdIds.push([r,row.id])}
    for(const r of plan.update){nextGoods=nextGoods.map(g=>g.id===r.matchId?updateGoodRow(g,r.values):g)}
    next.goods=nextGoods;
    if(entity==='menu'){
     let menu=state.menu.slice(),stations=state.stations.slice();const touched=[...createdIds.map(([r,gid])=>[r,gid]),...plan.update.map(r=>[r,r.matchId])];
     for(const [r,gid] of touched){const v=r.values,existing=menu.find(m=>m.goodsId===gid);if(existing){if(v.category)menu=menu.map(m=>m.id===existing.id?{...m,category:String(v.category).slice(0,60),updatedAt:now}:m)}else menu.push({id:id(),goodsId:gid,recipeId:null,category:String(v.category||'').slice(0,60)||'منو',active:true,available:true,modifiers:[],createdAt:now,updatedAt:now});
      if(v.stationId){stations=stations.map(s=>{const ids=(s.goodsIds||[]).filter(x=>x!==gid);if(s.id===v.stationId)ids.push(gid);return ids.length===(s.goodsIds||[]).length&&s.id!==v.stationId?s:{...s,goodsIds:ids,updatedAt:now}});const st=stations.find(s=>s.id===v.stationId);if((st.goodsIds||[]).length>500)throw Error('ایستگاه «'+st.name+'» بیش از ۵۰۰ قلم اختصاصی می‌شود.')}}
     state.menu=menu;state.stations=stations;state.audit=[...state.audit,event('menu.items.imported',batchId,{created:summary.created,updated:summary.updated,skipped:summary.skipped})];restaurantTouched=true;
    }
   }else if(entity==='customers'||entity==='suppliers'){
    const type=entity==='customers'?'customer':'supplier';let nextParties=parties.slice();
    for(const r of plan.create){const v=r.values;nextParties.push({id:makeId(),name:v.name,type,priceGroup:'consumer',phone:v.phone||'',nationalId:v.nationalId||'',address:v.address||'',createdAt:now})}
    for(const r of plan.update){const v=r.values;nextParties=nextParties.map(p=>p.id!==r.matchId?p:{...p,name:v.name||p.name,type:p.type===type||p.type==='both'?p.type:'both',nationalId:v.nationalId||p.nationalId||'',address:v.address||p.address||''})}
    next.parties=nextParties;
   }else if(entity==='opening'){
    const date=opts.date?toIso(opts.date):todayIsoSafe();if(!validDate(date))throw Error('تاریخ سند افتتاحیه معتبر نیست.');
    const rows=[],byAccount={};let total=0;const branchIds=new Set();
    for(const r of plan.create){const v=r.values,value=Math.round(v.quantity*v.unitCost);rows.push({id:makeId(),goodsId:v.goodsId,warehouseId:v.warehouseId,quantity:v.quantity,unitCost:v.unitCost,type:'opening',date,reference:'OPEN-IMPORT',note:'موجودی اول دوره (ورود از اکسل)',importBatchId:batchId});if(value>0){byAccount[v.stockAccount]=(byAccount[v.stockAccount]||0)+value;total+=value}branchIds.add(warehouses.find(w=>w.id===v.warehouseId)?.branchId||null)}
    next.stock=[...stock,...rows];summary.value=total;
    if(total>0){ensureChart();const lines=[...Object.entries(byAccount).sort().map(([accountCode,debit])=>({accountCode,debit})),{accountCode:'3001',credit:total}];voucher=makeVoucher({voucherId:'biz-opening-import-'+batchId,date,description:'موجودی اول دوره · ورود از اکسل ('+rows.length+' ردیف)',lines,sourceKey:'business:opening-import:'+batchId,branchId:branchIds.size===1?[...branchIds][0]:null});summary.voucherId=voucher.id||voucher.voucherId||('biz-opening-import-'+batchId)}
   }
   const audit={...createAuditEvent('data-import.committed',{entity,mode,summary}),requestKey:'data-import:'+requestId,requestHash:businessPayloadFingerprint(payload)};
   atomicPersist({...next,auditEvents:[...auditEvents,audit],voucher});
   if(restaurantTouched){write(KEY.menu,state.menu);write(KEY.stations,state.stations);write(KEY.audit,state.audit)}
   return copy(summary);
  });
 }catch(error){if(restaurantTouched)restoreRestaurant();throw error}
}

const api=window.HesabyarBusiness;
if(api)Object.assign(api,{dataImportTemplate,previewDataImport,validateDataImport,importData});
if(api){Object.assign(api,{createDiningTable,openRestaurantOrder,findRestaurantPosOrder,sendRestaurantOrderToKitchen,submitRestaurantPosDurable,updateKitchenTicket,requeueKitchenTicket,bumpRestaurantKitchenTickets,undoRestaurantKitchenBump,recordRestaurantPrint,settleRestaurantOrder,cancelRestaurantOrder,restaurantSnapshot,addRestaurantOrderItems,voidRestaurantOrderLine,setRestaurantBillAdjustments,setRestaurantDeliveryInfo,transferRestaurantOrder,mergeRestaurantOrders,restaurantBill,restaurantStockCheck,restaurantReport,restaurantBillHtml,restaurantKotHtml,createRestaurantMenuItem,linkRestaurantMenuItem,restaurantMenu,mountRestaurantUI,reloadRestaurantState:reloadState,refreshRestaurantInBackground,
  setRestaurantMenuAvailability,setRestaurantMenuModifiers,setRestaurantOrderWaiter,recordRestaurantLineWaste,recordRestaurantManualWaste,payoutRestaurantTips,restaurantTipBalances,setRestaurantLoyaltyRules,restaurantLoyaltyOverview,awardRestaurantLoyalty,awardRestaurantLoyaltyDurable,createRestaurantSplit,cancelRestaurantSplit,settleRestaurantGuest,refundRestaurantOrder,createRestaurantReservation,updateRestaurantReservation,setRestaurantReservationStatus,seatRestaurantReservation,restaurantKdsBoard,restaurantEscPosLayout,
  restaurantStaff,saveRestaurantStaff,removeRestaurantStaff,restaurantSignIn,restaurantSignOut,restaurantOperator,restaurantPermissionState,setRestaurantPinSession,touchRestaurantSession,restaurantLockIfIdle,expireRestaurantLoyalty,restaurantDeliveryOrders,assignRestaurantCourier,advanceRestaurantDispatch,restaurantDispatches,restaurantCourierReport,restaurantZones,createRestaurantZone,ensureRestaurantZones,renameRestaurantZone,removeRestaurantZone,updateDiningTable,removeDiningTable,requestRestaurantBill,restaurantTableMap,restaurantPickupBoard,markRestaurantPickedUp,restaurantStations,ensureRestaurantStations,saveRestaurantStation,removeRestaurantStation,fireRestaurantHeldItems,restaurantPricing,saveRestaurantPriceRule,saveRestaurantPromo,setRestaurantPricingActive,setRestaurantLineDiscount,applyRestaurantPromo,removeRestaurantPromo,setRestaurantLoyaltyConfig,restaurantLoyaltyConfig:loyaltyRules,findRestaurantCustomerByPhone,restaurantCustomerProfile,attachRestaurantCustomer,redeemRestaurantPoints,restaurantSalesAnalysis,restaurantSalesCsv,restaurantZReport,restaurantZReportHtml,restaurantZReportCsv,restaurantParLevels,setRestaurantParLevel,removeRestaurantParLevel,restaurantLowStock,restaurantPurchaseSuggestion,createRestaurantPurchaseDraft,restaurantPurchaseDrafts,restaurantDigitalMenuHtml,restaurantMenuUnitCost:menuUnitCost});
 Object.assign(api,{saveRestaurantCombo,setRestaurantComboActive,restaurantCombos,setRestaurantMenuSchedule,restaurantSelfOrderCatalog,restaurantSelfOrderHtml,submitRestaurantSelfOrder,restaurantKioskCatalog,restaurantKioskSettings,setRestaurantKioskSettings,submitRestaurantKioskOrder,verifyRestaurantManagerPin,restaurantPayFirstEnabled,setRestaurantPayFirst,restaurantSettleState,restaurantSelfOrders,acceptRestaurantSelfOrder,rejectRestaurantSelfOrder,startRestaurantStockCount,saveRestaurantCountLines,cancelRestaurantStockCount,postRestaurantStockCount,restaurantStockCounts,restaurantPriceHistory,restaurantMenuCostReview,approveRestaurantMenuCosts,createRestaurantPrepItem,restaurantPrepItems,batchRestaurantPrep,restaurantUnpaidInvoices,setRestaurantGiftSettings,issueRestaurantGiftCard,restaurantGiftCards,restaurantGiftCard,redeemRestaurantGiftCard,expireRestaurantGiftCards,refundRestaurantGiftCard,takeRestaurantDeposit,restaurantDeposits,applyRestaurantDeposit,closeRestaurantDeposit,restaurantTipPoolPreview,createRestaurantTipPool,setRestaurantKdsSla,restaurantKdsSla,restaurantSalesDashboard,restaurantEodStatus,setRestaurantEodItem,closeRestaurantDay,restaurantTaxExportCsv,restaurantBackofficeSettings:()=>({...kdsSlaMinutes(),giftBreakagePercent:Number(p5Settings().giftBreakageBp||0)/100,giftExpiryMonths:Number(p5Settings().giftExpiryMonths||0)})});
 api.restaurantEmployeesForProfit=()=>copy(employees.filter(e=>e.active!==false).map(e=>({id:e.id,baseSalary:Number(e.baseSalary)||0,active:true})));
 api.restaurantCustomerList=()=>{const CC=window.HesabyarCafeCore;if(!CC)return [];return copy(CC.customerRows(parties,state.orders,id=>{try{return LOY().balance(state.loyalty,id)}catch{return 0}}))};
 api._shiftCashMovements=()=>[...OPS().tipCashMovements(state.tips),...backofficeCashMovements(),...walletCashMovements()];
 Object.assign(api,{applyRestaurantDiscountWithPin,restaurantWalletBalance,restaurantWalletHistory,topUpRestaurantWallet,payRestaurantInvoiceFromWallet,refundRestaurantWallet,restaurantCustomerTier});
 try{restoreOperatorSession()}catch{}
 {const baseSnapshot=api.restaurantProcurementSnapshot;if(typeof baseSnapshot==='function')api.restaurantProcurementSnapshot=()=>{const snap=baseSnapshot();snap.stockLevels=(snap.stockLevels||[]).map(x=>{const p=reorderLevelFor(x.goodsId,x.warehouseId);return {...x,minStock:p?p.par:0,par:p?p.par:0,parSource:p?p.source:null,reorderNeeded:!!p&&x.quantity<p.par}});return snap}}
 api._restaurantWalkInParty=()=>{const p=api._restaurantParties?.().find(x=>x.name==='مشتری حضوری'&&['customer','both'].includes(x.type));return p?.id||api.createParty({name:'مشتری حضوری',type:'customer'}).id};api._restaurantParties=()=>{try{return JSON.parse(localStorage.getItem('hesabyar_business_parties_v1')||'[]')}catch{return []}};
}
})();

if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',ensureUI,{once:true});else ensureUI();

})();