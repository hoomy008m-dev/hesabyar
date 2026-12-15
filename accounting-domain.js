/* Hesabyar ERP domain layer — reference-derived, local-first accounting primitives.
 * All records are stored through the vault-patched localStorage API.
 * Monetary values are integer minor units (rial by default); never use floats for postings.
 */
(()=>{
'use strict';
const PREFIX='hesabyar_erp_v1_';
const TABLES=['parties','items','warehouses','stockMoves','invoices','invoiceLines','vouchers','voucherLines','taxRates'];
const read=(name)=>{try{const v=JSON.parse(localStorage.getItem(PREFIX+name)||'[]');return Array.isArray(v)?v:[]}catch{return[]}};
const write=(name,rows)=>localStorage.setItem(PREFIX+name,JSON.stringify(rows));
const id=()=>globalThis.crypto?.randomUUID?.()||('erp-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,10));
const money=(v)=>{const n=Number(v);if(!Number.isSafeInteger(n))throw new TypeError('مبلغ باید عدد صحیح در کوچک‌ترین واحد پولی باشد.');return n};
const text=(v,label)=>{const s=String(v??'').trim();if(!s)throw new TypeError(label+' الزامی است.');return s};
const roundTax=(base,bps)=>Math.round(base*bps/10000);
const all=(name)=>read(name);
const save=(name,rows)=>write(name,rows);
function addMaster(table,data){const rows=read(table),row={id:id(),createdAt:new Date().toISOString(),...data};rows.push(row);save(table,rows);return row}
function updateMaster(table,key,data){const rows=read(table),i=rows.findIndex(x=>x.id===key);if(i<0)throw Error('رکورد پیدا نشد.');rows[i]={...rows[i],...data,updatedAt:new Date().toISOString()};save(table,rows);return rows[i]}
function removeMaster(table,key){const rows=read(table),next=rows.filter(x=>x.id!==key);if(next.length===rows.length)throw Error('رکورد پیدا نشد.');save(table,next);return true}
function accountBalances(lines){const map=new Map();for(const l of lines){const key=text(l.accountCode,'کد حساب');const v=map.get(key)||{accountCode:key,debit:0,credit:0};v.debit+=money(l.debit||0);v.credit+=money(l.credit||0);map.set(key,v)}return [...map.values()]}
function postVoucher(input){
 const lines=(input.lines||[]).map(l=>({accountCode:text(l.accountCode,'کد حساب'),description:String(l.description||''),debit:money(l.debit||0),credit:money(l.credit||0),partyId:l.partyId||null}));
 if(lines.length<2)throw Error('سند باید حداقل دو ردیف داشته باشد.');
 for(const l of lines){if(l.debit<0||l.credit<0||(l.debit>0&&l.credit>0)||(!l.debit&&!l.credit))throw Error('هر ردیف باید فقط یک طرف بدهکار یا بستانکار داشته باشد.')}
 const debit=lines.reduce((s,l)=>s+l.debit,0),credit=lines.reduce((s,l)=>s+l.credit,0);
 if(!Number.isSafeInteger(debit)||!Number.isSafeInteger(credit)||debit!==credit||debit<=0)throw Error('سند تراز نیست یا مبلغ آن نامعتبر است.');
 const vouchers=read('vouchers'),voucher={id:id(),number:String(input.number||('V-'+(vouchers.length+1).toString().padStart(6,'0'))),date:text(input.date||new Date().toISOString().slice(0,10),'تاریخ'),description:String(input.description||''),status:'posted',debit,credit,source:input.source||'manual',createdAt:new Date().toISOString()};
 vouchers.push(voucher);save('vouchers',vouchers);const rows=read('voucherLines');save('voucherLines',rows.concat(lines.map((l,i)=>({...l,id:id(),voucherId:voucher.id,lineNo:i+1}))));return voucher;
}
function invoice(input){
 const type=input.type;if(!['sale','purchase','sale-return','purchase-return'].includes(type))throw Error('نوع فاکتور نامعتبر است.');
 const party=read('parties').find(x=>x.id===input.partyId);if(!party)throw Error('طرف حساب انتخاب‌شده وجود ندارد.');
 const lines=(input.lines||[]).map(l=>{const qty=Number(l.quantity),unit=money(l.unitPrice);if(!Number.isFinite(qty)||qty<=0||!Number.isSafeInteger(unit)||unit<0)throw Error('تعداد یا قیمت ردیف نامعتبر است.');const item=read('items').find(x=>x.id===l.itemId);if(!item)throw Error('کالا/خدمت ردیف پیدا نشد.');const base=Math.round(qty*unit);const discount=money(l.discount||0);if(discount<0||discount>base)throw Error('تخفیف ردیف نامعتبر است.');const taxRateBps=Number(l.taxRateBps??item.taxRateBps??0);if(!Number.isInteger(taxRateBps)||taxRateBps<0||taxRateBps>10000)throw Error('نرخ مالیات نامعتبر است.');const taxable=base-discount;const tax=roundTax(taxable,taxRateBps);return {id:id(),itemId:item.id,sku:item.sku||'',title:item.name,quantity:qty,unitPrice:unit,base,discount,taxRateBps,tax,total:taxable+tax,warehouseId:l.warehouseId||null}});
 const subtotal=lines.reduce((s,l)=>s+l.base,0),discount=lines.reduce((s,l)=>s+l.discount,0),tax=lines.reduce((s,l)=>s+l.tax,0),total=subtotal-discount+tax;
 const docs=read('invoices'),doc={id:id(),number:String(input.number||((type==='sale'||type==='sale-return'?'S-':'P-')+(docs.length+1).toString().padStart(6,'0'))),type,partyId:party.id,partyName:party.name,date:text(input.date||new Date().toISOString().slice(0,10),'تاریخ'),status:'draft',currency:input.currency||'IRR',subtotal,discount,tax,total,paid:0,createdAt:new Date().toISOString()};
 docs.push(doc);save('invoices',docs);save('invoiceLines',read('invoiceLines').concat(lines.map(l=>({...l,invoiceId:doc.id}))));return {...doc,lines};
}
function postInvoice(invoiceId){
 const docs=read('invoices'),doc=docs.find(x=>x.id===invoiceId);if(!doc)throw Error('فاکتور پیدا نشد.');if(doc.status==='posted')throw Error('فاکتور قبلاً قطعی شده است.');
 const lines=read('invoiceLines').filter(x=>x.invoiceId===doc.id);if(!lines.length)throw Error('فاکتور ردیف ندارد.');
 const sale=doc.type==='sale'||doc.type==='sale-return',sign=doc.type.endsWith('return')?-1:1;
 const receivable=sale?'1101':'2001',revenue=sale?'4001':'5001',taxAccount='2201';
 const postings=[{accountCode:receivable,debit:sale?doc.total*sign:0,credit:sale?0:doc.total*sign},{accountCode:revenue,debit:sale?0:(doc.subtotal-doc.discount)*sign,credit:sale?(doc.subtotal-doc.discount)*sign:0}];
 if(doc.tax)postings.push({accountCode:taxAccount,debit:sale?0:doc.tax*sign,credit:sale?doc.tax*sign:0});
 // Returns reverse the normal debit/credit direction while preserving a balanced voucher.
 const normalized=postings.map(p=>p.debit<0?{...p,debit:0,credit:-p.debit}:p.credit<0?{...p,credit:0,debit:-p.credit}:p);
 const voucher=postVoucher({date:doc.date,description:'ثبت فاکتور '+doc.number,source:'invoice:'+doc.id,lines:normalized});
 doc.status='posted';doc.voucherId=voucher.id;save('invoices',docs);
 return {invoice:doc,voucher};
}
function stockMove(input){
 const item=read('items').find(x=>x.id===input.itemId);if(!item)throw Error('کالا پیدا نشد.');
 const warehouse=read('warehouses').find(x=>x.id===input.warehouseId);if(!warehouse)throw Error('انبار پیدا نشد.');
 const quantity=Number(input.quantity);if(!Number.isFinite(quantity)||quantity<=0)throw Error('مقدار گردش انبار باید مثبت باشد.');
 const rows=read('stockMoves');const move={id:id(),itemId:item.id,warehouseId:warehouse.id,type:input.type||'receipt',quantity,unitCost:money(input.unitCost||0),reference:input.reference||'',date:text(input.date||new Date().toISOString().slice(0,10),'تاریخ'),createdAt:new Date().toISOString()};
 if(!['receipt','issue','adjustment','transfer-in','transfer-out','sale','purchase','return'].includes(move.type))throw Error('نوع گردش انبار نامعتبر است.');
 if(['issue','transfer-out','sale'].includes(move.type)){const balance=rows.filter(x=>x.itemId===item.id&&x.warehouseId===warehouse.id).reduce((s,x)=>s+(['receipt','transfer-in','purchase','return','adjustment'].includes(x.type)?x.quantity:-x.quantity),0);if(balance<quantity)throw Error('موجودی انبار کافی نیست.')}
 rows.push(move);save('stockMoves',rows);return move;
}
function stockOnHand(itemId,warehouseId){return read('stockMoves').filter(x=>x.itemId===itemId&&(!warehouseId||x.warehouseId===warehouseId)).reduce((s,x)=>s+(['receipt','transfer-in','purchase','return','adjustment'].includes(x.type)?x.quantity:-x.quantity),0)}
function trialBalance(){const lines=read('voucherLines'),map=new Map();for(const l of lines){const v=map.get(l.accountCode)||{accountCode:l.accountCode,debit:0,credit:0};v.debit+=l.debit;v.credit+=l.credit;map.set(l.accountCode,v)}return [...map.values()].map(x=>({...x,balance:x.debit-x.credit})).sort((a,b)=>a.accountCode.localeCompare(b.accountCode))}
function ledger(accountCode){const vouchers=new Map(read('vouchers').map(v=>[v.id,v]));let balance=0;return read('voucherLines').filter(l=>l.accountCode===String(accountCode)).map(l=>{const v=vouchers.get(l.voucherId);balance+=l.debit-l.credit;return {...l,date:v?.date||'',voucherNumber:v?.number||'',description:v?.description||'',balance}})}
function incomeStatement(){const rows=trialBalance();const revenue=rows.filter(x=>x.accountCode.startsWith('4')).reduce((s,x)=>s-x.balance,0),expense=rows.filter(x=>x.accountCode.startsWith('5')).reduce((s,x)=>s+x.balance,0);return {revenue,expense,netProfit:revenue-expense}}
function audit(){const vouchers=read('vouchers'),lines=read('voucherLines'),errors=[];for(const v of vouchers){const r=lines.filter(x=>x.voucherId===v.id),d=r.reduce((s,x)=>s+x.debit,0),c=r.reduce((s,x)=>s+x.credit,0);if(d!==c||d!==v.debit||c!==v.credit)errors.push({voucherId:v.id,issue:'unbalanced-or-mismatched'})}for(const l of lines)if(!vouchers.some(v=>v.id===l.voucherId))errors.push({lineId:l.id,issue:'orphan-line'});return {ok:errors.length===0,vouchers:vouchers.length,lines:lines.length,errors};}
const api={
 version:'1.0.0',reference:'DB11405 domain coverage',
 tables:()=>Object.fromEntries(TABLES.map(t=>[t,read(t).length])),
 parties:{list:()=>read('parties'),create:d=>addMaster('parties',{name:text(d.name,'نام طرف حساب'),kind:d.kind||'customer-supplier',nationalId:d.nationalId||'',phone:d.phone||'',address:d.address||'',openingBalance:money(d.openingBalance||0),active:true}),update:(i,d)=>updateMaster('parties',i,d),remove:i=>removeMaster('parties',i)},
 items:{list:()=>read('items'),create:d=>addMaster('items',{name:text(d.name,'نام کالا/خدمت'),sku:String(d.sku||''),kind:d.kind||'goods',unit:d.unit||'عدد',purchasePrice:money(d.purchasePrice||0),salePrice:money(d.salePrice||0),taxRateBps:Number(d.taxRateBps||0),trackInventory:d.trackInventory!==false,active:true}),update:(i,d)=>updateMaster('items',i,d),remove:i=>removeMaster('items',i)},
 warehouses:{list:()=>read('warehouses'),create:d=>addMaster('warehouses',{name:text(d.name,'نام انبار'),code:String(d.code||''),active:true})},
 invoices:{list:()=>read('invoices'),get:i=>{const d=read('invoices').find(x=>x.id===i);return d?{...d,lines:read('invoiceLines').filter(x=>x.invoiceId===i)}:null},create:invoice,post:postInvoice},
 inventory:{moves:()=>read('stockMoves'),move:stockMove,onHand:stockOnHand},
 vouchers:{list:()=>read('vouchers'),lines:()=>read('voucherLines'),post:postVoucher,trialBalance,ledger},
 reports:{trialBalance,incomeStatement,audit},
 storage:{export:()=>Object.fromEntries(TABLES.map(t=>[t,read(t)])),import:obj=>{for(const t of TABLES)if(Array.isArray(obj?.[t]))save(t,obj[t]);return api.tables()}},
};
window.HesabyarERP=Object.freeze(api);
})();
