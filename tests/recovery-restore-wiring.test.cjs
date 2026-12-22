'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const read=file=>fs.readFileSync(path.join(__dirname,'..',file),'utf8');

test('encrypted portable restore verifies and persists recovery unlock after shared backup validation',()=>{
 const source=read('crypto-backup.js');
 const validation=source.indexOf('validateBackupStorage(data.storage)');
 const commit=source.indexOf('await window.HesabyarVault?.flush?.();',validation);
 const unlock=source.indexOf('business.verifyRecoveryAfterRestore({backupRestored:true})',commit);
 const reload=source.indexOf("location.reload();",unlock);
 assert.ok(validation>=0&&commit>validation&&unlock>commit&&reload>unlock,'the restore path must validate, persist, clear the lock, then reload');
 assert.match(source.slice(commit,unlock),/await window\.HesabyarVault\?\.flush\?\.\(\)/);
});

test('emergency vault recovery removes only a well-formed recovery marker after backup validation',()=>{
 const source=read('vault-bootstrap.js');
 const validation=source.indexOf('window.HesabyarBackupValidation.validateStorage(storage)');
 const markerRead=source.indexOf('const recoveryRaw=storage[RECOVERY_KEY]',validation);
 const markerDelete=source.indexOf('delete storage[RECOVERY_KEY]',markerRead);
 const encrypt=source.indexOf("crypto.subtle.encrypt({name:'AES-GCM'",markerDelete);
 assert.ok(validation>=0&&markerRead>validation&&markerDelete>markerRead&&encrypt>markerDelete,'emergency restore must validate before clearing the recovery marker and encrypting the restored vault');
 assert.match(source.slice(markerRead,markerDelete),/typeof recoveryMarker\.required!=='boolean'/);
});

test('legacy JSON restore verifies recovery before declaring the restored data committed to the UI',()=>{
 const source=read('app-core.js');
 const commit=source.indexOf('syncAccountingSources();backupCommitted=true;');
 const unlock=source.indexOf('window.HesabyarBusiness.verifyRecoveryAfterRestore({backupRestored:true})',commit);
 const render=source.indexOf('renderAccounting(true)',unlock);
 assert.ok(commit>=0&&unlock>commit&&render>unlock,'legacy restore must verify and persist the recovery unlock before normal view rendering');
});
