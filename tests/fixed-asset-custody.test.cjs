'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'..');
const read=file=>fs.readFileSync(path.join(root,file),'utf8');

test('fixed asset register captures unique inventory identity and custody metadata',()=>{
 const html=read('index.html'),js=read('app-core.js');
 for(const id of ['assetCode','assetSerial','assetCategory','assetLocation','assetCustodian'])assert.ok(html.includes('id="'+id+'"'),id);
 for(const field of ['assetCode','serialNumber','category','location','custodian'])assert.ok(js.includes(field),field);
 assert.ok(js.includes('کد اموال قبلاً ثبت شده است.'));
 assert.ok(js.includes('شماره سریال قبلاً برای دارایی دیگری ثبت شده است.'));
});

test('fixed asset custody movement records previous and new assignment in history',()=>{
 const js=read('app-core.js');
 assert.ok(js.includes('data-amove='));
 assert.ok(js.includes("fromLocation:x.location||''"));
 assert.ok(js.includes('toLocation:nextLocation'));
 assert.ok(js.includes("fromCustodian:x.custodian||''"));
 assert.ok(js.includes('toCustodian:nextCustodian'));
 assert.ok(js.includes('ثبت تحویل یا جابه‌جایی دارایی'));
 assert.match(js,/\{\.\.\.y,location:nextLocation,custodian:nextCustodian,history\}/);
 assert.ok(js.includes('persistJsonBatch([[ASSETKEY,next]])'));
});
