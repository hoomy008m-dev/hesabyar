'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
global.window={HesabyarVault:{flush:async()=>{}},alert:()=>{}};
const storage=new Map();
global.localStorage={getItem(k){return storage.has(k)?storage.get(k):null},setItem(k,v){storage.set(k,String(v))},removeItem(k){storage.delete(k)}};
global.document={readyState:'loading',addEventListener(){}};
global.chartAccounts=[{code:'1001',name:'صندوق',type:'asset'},{code:'4001',name:'فروش',type:'revenue'},{code:'5001',name:'هزینه',type:'expense'}];
global.journalEntries=[];global.syncAccountingSources=()=>true;
global.todayJalali=()=>'1405/09/24';global.jalaliToIso=()=>'2026-12-15';global.todayIso=()=>'2026-12-15';global.fmt=n=>String(n);global.alert=()=>{};
require('../apparel-variants.js');
const core=require('../business-operations.js');
const B=()=>global.window.HesabyarBusiness||core;

test('apparel variants create one good per size/color and refuse duplicates',()=>{
 const api=B();
 assert.equal(typeof api.createApparelVariants,'function');
 const res=api.createApparelVariants({name:'مانتو',sizes:'S,M',colors:'سیاه,سرمه‌ای',code:'MT',price:2000000,cost:1200000,qty:0,min:1});
 assert.equal(res.length,4);
 assert.deepEqual(res.map(g=>g.name).sort(),['مانتو · M · سرمه‌ای','مانتو · M · سیاه','مانتو · S · سرمه‌ای','مانتو · S · سیاه'].sort());
 assert.throws(()=>api.createApparelVariants({name:'مانتو',sizes:'S',colors:'سیاه',code:'MT',price:1,cost:1,qty:0,min:0}));
 assert.ok(api.apparelBases().length>=1);
 assert.equal(typeof api.serialItems('', '').length,'number');
});

test('apparel and serial panels define every element id their handlers use',()=>{
 const src=require('node:fs').readFileSync(require('node:path').join(__dirname,'..','business-operations.js'),'utf8');
 const refs=new Set([...src.matchAll(/\$\('((?:bizAp|bizSr)\w*)'\)/g)].map(m=>m[1]));
 assert.ok(refs.size>=10);
 for(const id of refs)assert.ok(src.includes('id="'+id+'"'),id);
});
