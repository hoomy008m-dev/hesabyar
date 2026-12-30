'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const read=name=>fs.readFileSync(path.join(__dirname,'..',name),'utf8');

test('restaurant station UI receives the existing thermal print dispatcher',()=>{
 const source=read('business-operations.js');
 assert.match(source,/PX\.mount\(\{api,el,make,button,fill,run,notify,printHtml,printDoc,fmt/);
});

test('station KOT respects the configured printer mode and keeps station routing',()=>{
 const source=read('restaurant-plus-ui.js');
 assert.match(source,/const station=api\.restaurantStations\(\)\.find\(x=>x\.id===sid\)/);
 assert.match(source,/station\?\.printer==='escpos'/);
 assert.match(source,/ctx\.printDoc\('kot',g\.orderId,\{stationId:sid\}\)/);
 assert.match(source,/ctx\.printHtml\(api\.restaurantKotHtml\(g\.orderId,\{stationId:sid\}\),'kot',g\.orderId\)/);
});
