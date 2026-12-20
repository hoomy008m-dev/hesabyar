'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const source=fs.readFileSync(require.resolve('../app-security.js'),'utf8');

test('internal backup restore validates accounting structure before confirmation or mutation',()=>{
 const start=source.indexOf('async function restoreInternalBackup(id){');
 const end=source.indexOf('\nfunction renderInternalBackups()',start);
 assert.ok(start>=0&&end>start,'restoreInternalBackup function must exist');
 const body=source.slice(start,end);
 const validator=body.indexOf('window.HesabyarBackupValidation.validateStorage(target)');
 const confirm=body.indexOf("if(!confirm('این نسخه جایگزین اطلاعات فعلی شود؟");
 const backup=body.indexOf("createInternalBackup('پیش از بازیابی')");
 assert.ok(validator>0,'internal restore must call the shared backup validator');
 assert.ok(confirm>validator,'validation must finish before asking to replace current data');
 assert.ok(backup>confirm,'pre-restore backup must only be created after validation and confirmation');
 assert.match(body,/اعتبارسنج مشترک نسخه پشتیبان بارگذاری نشده است/);
});
