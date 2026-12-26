/* بسته فروشگاهی: شیفت صندوق و گزارش Z.
 * ماژول خالص (بدون storage و بدون دفتر کل موازی): فقط از فاکتورها و پرداخت‌های هسته‌ی مشترک
 * گزارش می‌سازد. ذخیره‌سازی شیفت‌ها با فراخواننده است. */
(function(root){
'use strict';
const isMoney=v=>Number.isSafeInteger(v)&&v>=0;
const toTime=v=>{const t=Date.parse(v);return Number.isFinite(t)?t:NaN};
const copy=v=>JSON.parse(JSON.stringify(v));
function makeId(){return 'sh-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,8)}

function openShift(shifts,d){
  if(!Array.isArray(shifts))throw Error('فهرست شیفت‌ها نامعتبر است.');
  const cashier=String(d?.cashier||'').trim();
  if(cashier.length<2||cashier.length>80)throw Error('نام صندوقدار باید بین ۲ تا ۸۰ نویسه باشد.');
  if(!isMoney(d.openingFloat))throw Error('موجودی اول شیفت باید عدد صحیح نامنفی باشد.');
  const cashCode=String(d.cashCode||'1001');
  if(!Number.isFinite(toTime(d.openedAt)))throw Error('زمان شروع شیفت معتبر نیست.');
  if(shifts.some(s=>s.status==='open'&&s.cashCode===cashCode))throw Error('برای این صندوق شیفت باز وجود دارد؛ ابتدا آن را ببند.');
  const last=shifts.filter(s=>s.cashCode===cashCode&&s.closedAt).map(s=>toTime(s.closedAt)).sort((a,b)=>b-a)[0];
  if(last!==undefined&&toTime(d.openedAt)<last)throw Error('شیفت جدید نمی‌تواند پیش از بسته‌شدن شیفت قبلی شروع شود.');
  const cashierEmployeeId=d?.cashierEmployeeId===undefined||d?.cashierEmployeeId===null||d?.cashierEmployeeId===''?null:String(d.cashierEmployeeId).trim();if(cashierEmployeeId&&cashierEmployeeId.length>100)throw Error('شناسه صندوقدار معتبر نیست.');
  const row={id:makeId(),cashier,...(cashierEmployeeId?{cashierEmployeeId}:{}),cashCode,branchId:d.branchId||null,openingFloat:d.openingFloat,openedAt:new Date(toTime(d.openedAt)).toISOString(),closedAt:null,status:'open'};
  return {shifts:[...shifts,row],shift:row};
}

// فروش/برگشت نقدی از فاکتورهای همین صندوق و پرداخت‌های بعدی، در بازه‌ی شیفت.
// movements (اختیاری): گردش نقدی خارج از فاکتور مانند انعام رستوران [{cashCode,amount(علامت‌دار),createdAt}].
function shiftReport(shift,invoices,payments,until,cheques,movements){
  if(!shift||typeof shift!=='object')throw Error('شیفت معتبر نیست.');
  const from=toTime(shift.openedAt),to=toTime(until||shift.closedAt);
  if(!Number.isFinite(from)||!Number.isFinite(to)||to<from)throw Error('بازه‌ی شیفت معتبر نیست.');
  const inWin=v=>{const t=toTime(v);return Number.isFinite(t)&&t>=from&&t<=to};
  const posted=(Array.isArray(invoices)?invoices:[]).filter(x=>x&&x.status==='posted');
  const pays=Array.isArray(payments)?payments:[],chqs=Array.isArray(cheques)?cheques:[];
  // invoice.paid با تسویه‌های بعدی بزرگ می‌شود؛ پرداخت اولیه = paid منهای تسویه‌ها و چک‌های وصل‌شده.
  const laterSettled=id=>pays.filter(p=>p&&p.invoiceId===id).reduce((n,p)=>n+p.amount,0)+chqs.filter(c=>c&&c.invoiceId===id&&c.invoiceSettlementActive).reduce((n,c)=>n+c.amount,0);
  let salesCash=0,returnsCash=0,salesCount=0,returnsCount=0,salesTotal=0,creditSales=0;
  const salesByAccount={},returnsByAccount={},settlementsByAccount={};
  for(const x of posted){
    if(!inWin(x.createdAt))continue;
    if(x.type==='sale'){
      const initial=Math.max(0,(x.paid||0)-laterSettled(x.id)),cash=x.cashCode===shift.cashCode?initial:0,code=String(x.cashCode||'');
      salesCount++;salesTotal+=x.total;salesCash+=cash;creditSales+=x.total-cash;if(initial>0)salesByAccount[code]=(salesByAccount[code]||0)+initial;
    }else if(x.type==='sale_return'){
      returnsCount++;if(x.cashCode===shift.cashCode)returnsCash+=x.paid||0;if(x.paid>0){const code=String(x.cashCode||'');returnsByAccount[code]=(returnsByAccount[code]||0)+(x.paid||0)}
    }
  }
  const saleIds=new Set(posted.filter(x=>x.type==='sale').map(x=>x.id));
  let settlementsCash=0;
  for(const p of pays){if(p&&saleIds.has(p.invoiceId)&&inWin(p.createdAt)){if(p.cashCode===shift.cashCode)settlementsCash+=p.amount;const code=String(p.cashCode||'');settlementsByAccount[code]=(settlementsByAccount[code]||0)+p.amount}}
  let otherCash=0;const otherCashByKind={};
  for(const m of Array.isArray(movements)?movements:[]){if(m&&m.cashCode===shift.cashCode&&Number.isSafeInteger(m.amount)&&inWin(m.createdAt)){otherCash+=m.amount;const kind=String(m.kind||'other');otherCashByKind[kind]=(otherCashByKind[kind]||0)+m.amount}}
  const expectedCash=shift.openingFloat+salesCash+settlementsCash-returnsCash+otherCash;
  const out={salesCount,returnsCount,salesTotal,salesCash,settlementsCash,returnsCash,creditSales,expectedCash,salesByAccount,settlementsByAccount,returnsByAccount};
  if(Array.isArray(movements)){out.otherCash=otherCash;out.otherCashByKind=otherCashByKind}
  return out;
}

function closeShift(shifts,id,d){
  const shift=shifts.find(s=>s.id===id);
  if(!shift)throw Error('شیفت پیدا نشد.');
  if(shift.status!=='open')throw Error('این شیفت قبلاً بسته شده است.');
  if(!isMoney(d?.countedCash))throw Error('موجودی شمارش‌شده باید عدد صحیح نامنفی باشد.');
  const closedAt=new Date(toTime(d.closedAt)).toISOString();
  if(!Number.isFinite(toTime(d.closedAt)))throw Error('زمان پایان شیفت معتبر نیست.');
  const report=shiftReport(shift,d.invoices,d.payments,closedAt,d.cheques,d.movements);
  const closed={...copy(shift),status:'closed',closedAt,countedCash:d.countedCash,expectedCash:report.expectedCash,variance:d.countedCash-report.expectedCash,report};
  return {shifts:shifts.map(s=>s.id===id?closed:s),shift:closed,report};
}

/** تجمیع عملکرد صندوقدار از شیفت‌های بسته‌شده؛ بدون ساخت دفترکل موازی. */
function cashierPerformance(shifts,range={}){
  if(!Array.isArray(shifts))throw Error('فهرست شیفت‌ها نامعتبر است.');
  const from=String(range.from||''),to=String(range.to||'');
  const inRange=s=>{const d=String(s.closedAt||'').slice(0,10);return !!d&&(!from||d>=from)&&(!to||d<=to)};
  const map=new Map();
  const add=(a,b)=>{const n=Number(b||0);if(!Number.isSafeInteger(n))throw Error('مقدار گزارش شیفت معتبر نیست.');const v=a+n;if(!Number.isSafeInteger(v))throw Error('جمع گزارش صندوقدار از محدوده امن خارج شد.');return v};
  for(const s of shifts){
    if(!s||s.status!=='closed'||!inRange(s))continue;
    const employeeId=s.cashierEmployeeId?String(s.cashierEmployeeId):null;
    const key=employeeId?'employee:'+employeeId:'name:'+String(s.cashier||'بدون نام').trim().toLocaleLowerCase();
    if(!map.has(key))map.set(key,{cashierEmployeeId:employeeId,cashier:s.cashier||'بدون نام',shiftCount:0,salesCount:0,returnsCount:0,salesTotal:0,salesCash:0,settlementsCash:0,returnsCash:0,expectedCash:0,countedCash:0,variance:0});
    const r=map.get(key),p=s.report||{};
    r.shiftCount++;
    for(const k of ['salesCount','returnsCount','salesTotal','salesCash','settlementsCash','returnsCash','expectedCash'])r[k]=add(r[k],p[k]);
    r.countedCash=add(r.countedCash,s.countedCash);
    r.variance=add(r.variance,s.variance);
  }
  return [...map.values()].sort((a,b)=>b.salesTotal-a.salesTotal||Math.abs(b.variance)-Math.abs(a.variance)||a.cashier.localeCompare(b.cashier));
}

const api={openShift,closeShift,shiftReport,cashierPerformance};
root.HesabyarRetailShifts=api;
if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
