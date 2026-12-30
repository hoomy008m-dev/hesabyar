'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const C=require('../cafe-core.js');

function fakeButton(disabled=false){const attrs=new Map();return {disabled,setAttribute:(k,v)=>attrs.set(k,String(v)),getAttribute:k=>attrs.has(k)?attrs.get(k):null,removeAttribute:k=>attrs.delete(k),attrs}}

test('café submit lock ignores a second press while the first write is pending',async()=>{
 const lock=C.createSubmitLock();const b=fakeButton();let calls=0,release;
 const first=lock.run(b,()=>{calls++;return new Promise(r=>{release=r})});
 assert.equal(lock.isPending(),true);
 assert.equal(b.disabled,true);
 assert.equal(b.getAttribute('aria-busy'),'true');
 const second=await lock.run(b,()=>{calls++;return 'second'});
 assert.equal(second,undefined);
 release('done');
 assert.equal(await first,'done');
 assert.equal(calls,1);
 assert.equal(lock.isPending(),false);
 assert.equal(b.disabled,false);
 assert.equal(b.getAttribute('aria-busy'),null);
});

test('café submit lock restores buttons after a failed write and allows a retry',async()=>{
 const lock=C.createSubmitLock();const a=fakeButton(),already=fakeButton(true);
 await assert.rejects(lock.run([a,already,null],async()=>{throw Error('boom')}),/boom/);
 assert.equal(a.disabled,false);
 assert.equal(already.disabled,true,'a button disabled before the write stays disabled');
 assert.equal(a.getAttribute('aria-busy'),null);
 assert.equal(await lock.run(a,()=>42),42);
});

test('separate café locks do not block each other',async()=>{
 const one=C.createSubmitLock(),two=C.createSubmitLock();let release;
 const p=one.run(fakeButton(),()=>new Promise(r=>{release=r}));
 assert.equal(await two.run(fakeButton(),()=>'ok'),'ok');
 release();await p;
});
