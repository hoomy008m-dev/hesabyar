'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'..');
const read=name=>fs.readFileSync(path.join(root,name),'utf8');
test('light theme consistently styles drawer, dashboard hero, net worth and mobile navigation',()=>{
 const html=read('index.html');
 for(const selector of ['.drawer-head{background:#fff!important','.nav-link .nav-icon{background:#edf4ff!important','.brand-intro,.networth-card{background:linear-gradient(145deg,#fff,#f5f8fd)!important','.mobile-nav{background:rgba(255,255,255,.97)!important'])
  assert.ok(html.includes(selector),'missing final light theme selector: '+selector);
 assert.ok(html.includes('color-scheme:light'));
 assert.ok(html.includes('<title>حساب‌یار | حسابداری و مدیریت کسب‌وکار</title>'));
 assert.ok(html.includes('سامانه جامع حسابداری و مدیریت کسب‌وکار'));
});
test('service worker cache namespace advances when the app shell theme changes',()=>{
 const sw=read('sw.js');
 assert.match(sw,/const C='hesabyar-pwa-v226';/);
 assert.ok(sw.includes("'./index.html'"),'index.html must be in the updated app-shell precache');
});
