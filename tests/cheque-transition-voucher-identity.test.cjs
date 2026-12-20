'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');

const source=fs.readFileSync(path.join(__dirname,'..','business-operations.js'),'utf8');
const start=source.indexOf('function transitionCheque(');
const end=source.indexOf('\n }',start);
assert.notEqual(start,-1,'transitionCheque implementation must exist');
assert.notEqual(end,-1,'transitionCheque implementation must have a closing boundary');
const transition=source.slice(start,end);

test('each repeated cheque status transition gets a distinct journal source key and voucher id',()=>{
 assert.match(transition,/sourceKey:'business:cheque:'\+cheque\.id\+': '\+status\+': '\+cheque\.history\.length/);
 assert.match(transition,/voucherId:'biz-cheque-'\+cheque\.id\+'-'\+status\+'-'\+cheque\.history\.length/);
});

test('cheque event idempotency remains separate from journal transition identity',()=>{
 assert.match(transition,/requestKey\?\('cheque-event:'/);
 assert.match(transition,/requestHash\?payloadFingerprint\(eventPayload\)/);
});
