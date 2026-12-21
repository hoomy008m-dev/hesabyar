'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');

const source=fs.readFileSync(path.join(__dirname,'..','app-security.js'),'utf8');
const start=source.indexOf('function syncAccountingSources(){');
const end=source.indexOf('\n\nfunction fsYearRange',start);
if(start<0||end<0)throw Error('Could not isolate syncAccountingSources wrapper from app-security.js');
const wrapperSource=source.slice(start,end);

function makeSync({failRollback}){
 const storage=new Map([['chart','old-chart'],['journal','old-journal'],['assets','old-assets'],['liabilities','old-liabilities'],['debts','old-debts'],['opening','old-opening']]);
 let liabilityWrites=0;
 const localStorage={
  getItem:key=>storage.has(key)?storage.get(key):null,
  removeItem:key=>storage.delete(key),
  setItem(key,value){
   if(key==='liabilities'){
    liabilityWrites++;
    if(failRollback||liabilityWrites===1)throw Error('simulated accounting storage failure');
   }
   storage.set(key,String(value));
  }
 };
 const window={};
 const keys={CHARTKEY:'chart',JOURNALKEY:'journal',ASSETKEY:'assets',LIABILITYKEY:'liabilities',DEBTKEY:'debts',OPEN_DATE_KEY:'opening'};
 const chartAccounts=[],journalEntries=[],assets=[],liabilities=[],debts=[],openingDates={},errors=[];
 const console={error:(...args)=>errors.push(args.map(String).join(' '))};
 const build=new Function('localStorage','chartAccounts','journalEntries','assets','liabilities','debts','openingDates','accountingSyncSuppressed','pendingAccountingBatch','accountingSaveInProgress','rollbackPendingAccountingBatch','syncAccountingSourcesInternal','CHARTKEY','JOURNALKEY','ASSETKEY','LIABILITYKEY','DEBTKEY','OPEN_DATE_KEY','window','console',wrapperSource+';return syncAccountingSources;');
 const sync=build(localStorage,chartAccounts,journalEntries,assets,liabilities,debts,openingDates,false,null,false,()=>{},()=>{localStorage.setItem('assets','new-assets');localStorage.setItem('liabilities','new-liabilities');throw Error('simulated ledger sync failure')},keys.CHARTKEY,keys.JOURNALKEY,keys.ASSETKEY,keys.LIABILITYKEY,keys.DEBTKEY,keys.OPEN_DATE_KEY,window,console);
 return {sync,storage,window,errors};
}

test('ledger sync persists a recovery lock when rollback itself fails',()=>{
 const state=makeSync({failRollback:true});
 assert.throws(()=>state.sync(),error=>error.code==='HESABYAR_RECOVERY_REQUIRED');
 assert.equal(state.window.__hesabyarRecoveryRequired,true);
 const marker=JSON.parse(state.storage.get('hesabyar_business_recovery_required_v1'));
 assert.equal(marker.source,'accounting-sync');
 assert.deepEqual(marker.failedKeys,['liabilities']);
 assert.equal(state.storage.get('assets'),'old-assets');
});

test('ledger sync does not create a recovery lock when rollback succeeds',()=>{
 const state=makeSync({failRollback:false});
 assert.throws(()=>state.sync(),/simulated accounting storage failure/);
 assert.equal(state.window.__hesabyarRecoveryRequired,undefined);
 assert.equal(state.storage.has('hesabyar_business_recovery_required_v1'),false);
 assert.equal(state.storage.get('assets'),'old-assets');
 assert.equal(state.storage.get('liabilities'),'old-liabilities');
});


test('ledger sync preserves centrally posted financial vouchers',()=>{
 assert.match(source,/String\(v\.sourceKey\)\.startsWith\('financial-posting:'\)/);
});
