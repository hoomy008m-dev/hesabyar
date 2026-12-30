/* پوشاک: تنوع کالا (سایز × رنگ). هر ترکیب یک کالای مستقل با موجودی، قیمت و بارکد خودش است.
 * نام هر تنوع «پایه · سایز · رنگ» است و دسته‌ی آن «پوشاک · پایه»؛ ماتریس موجودی از همین قرارداد ساخته می‌شود.
 * ماژول خالص است (بدون ذخیره‌سازی)؛ ساخت واقعی کالا با createGood هسته انجام می‌شود. */
(function(root){
 'use strict';
 const SEP=' · ',CAT='پوشاک · ',MAX_EACH=12,MAX_VARIANTS=60;
 const clean=s=>String(s??'').replace(/[\u0000-\u001f]/g,' ').replace(/\s+/g,' ').trim();
 function parseList(text,label){
  const items=Array.isArray(text)?text:String(text||'').split(/[،,;\n]/);
  const out=[],seen=new Set();
  for(const raw of items){
   const v=clean(raw);if(!v)continue;
   if(v.includes(SEP.trim()))throw Error((label||'مقدار')+' نباید شامل «·» باشد: '+v);
   if(v.length>20)throw Error((label||'مقدار')+' بیش از ۲۰ نویسه است: '+v);
   const key=v.toLocaleLowerCase();if(seen.has(key))continue;seen.add(key);out.push(v);
  }
  if(out.length>MAX_EACH)throw Error('حداکثر '+MAX_EACH+' '+(label||'مقدار')+' مجاز است.');
  return out;
 }
 /* d: {name, sizes, colors, code?}. خروجی: ردیف‌هایی برای createGood (بدون قیمت/موجودی؛ فراخواننده اضافه می‌کند). */
 function expand(d){
  const base=clean(d&&d.name);
  if(base.length<2||base.length>80)throw Error('نام کالای پایه باید ۲ تا ۸۰ نویسه باشد.');
  if(base.includes(SEP.trim()))throw Error('نام کالا نباید شامل «·» باشد.');
  const sizes=parseList(d.sizes,'سایز'),colors=parseList(d.colors,'رنگ');
  if(!sizes.length&&!colors.length)throw Error('حداقل یک سایز یا یک رنگ لازم است.');
  const S=sizes.length?sizes:[''],C=colors.length?colors:[''];
  if(S.length*C.length>MAX_VARIANTS)throw Error('حداکثر '+MAX_VARIANTS+' تنوع در هر بار مجاز است.');
  const prefix=clean(d.code),rows=[];let n=0;
  for(const size of S)for(const color of C){
   n++;
   rows.push({base,size,color,name:[base,size,color].filter(Boolean).join(SEP),category:CAT+base,code:prefix?prefix+'-'+n:''});
  }
  return rows;
 }
 const baseOf=g=>String(g&&g.category||'').startsWith(CAT)?String(g.category).slice(CAT.length):null;
 const bases=goods=>[...new Set((goods||[]).map(baseOf).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'fa'));
 /* ماتریس سایز×رنگ یک کالای پایه. qtyOf(goodsId) موجودی کل را می‌دهد. */
 function matrix(base,goods,qtyOf){
  const sizes=[],colors=[],cells={};let total=0;
  for(const g of goods||[]){
   if(baseOf(g)!==base||g.active===false)continue;
   const rest=String(g.name).startsWith(base+SEP)?String(g.name).slice(base.length+SEP.length).split(SEP):[];
   const size=rest.length>=2?rest[0]:'',color=rest.length>=2?rest[1]:(rest[0]||'');
   if(!sizes.includes(size))sizes.push(size);if(!colors.includes(color))colors.push(color);
   const qty=Number(qtyOf?qtyOf(g.id):0)||0;cells[size+'\u0001'+color]={goodsId:g.id,qty,low:Number(g.minStock||0)>0&&qty<=Number(g.minStock)};total+=qty;
  }
  return {base,sizes,colors,cells,total};
 }
 const api={SEP,CATEGORY_PREFIX:CAT,MAX_EACH,MAX_VARIANTS,parseList,expand,bases,matrix,baseOf};
 root.HesabyarApparelVariants=api;
 if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
