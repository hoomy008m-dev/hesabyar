'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const R=require('../role-access.js');
const W=require('../industry-workspaces.js');
const root=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8');

test('owner, admin and unknown-local (no role) see everything',()=>{
 for(const r of ['owner','admin',null,undefined,'']){
  for(const p of ['treasury','people','sale','reports'])assert.equal(R.canPage(r,p),true,String(r)+p);
  assert.equal(R.canTarget(r,'backupSection'),true);
  assert.equal(R.canWrite(r),true);
 }
});

test('editor cannot open treasury, payroll or admin sections but can sell and manage stock',()=>{
 for(const p of ['treasury','people','costs'])assert.equal(R.canPage('editor',p),false,p);
 for(const p of ['sale','stock','variants','serial','parties','reports','home'])assert.equal(R.canPage('editor',p),true,p);
 for(const t of ['accountingSection','backupSection','accountsSection','transactionsSection'])assert.equal(R.canTarget('editor',t),false,t);
 assert.equal(R.canTarget('editor','businessSection'),true);
 assert.equal(R.canWrite('editor'),true);
});

test('viewer is read-only: only home, stock and reports pages',()=>{
 const pages=W.pagesFor('apparel');
 const ids=R.filterPages('viewer',pages).map(p=>p.id);
 assert.deepEqual(ids.sort(),['home','reports','stock']);
 assert.equal(R.canWrite('viewer'),false);
 assert.equal(R.canTarget('viewer','reportsSection'),true);
 assert.equal(R.canTarget('viewer','backupSection'),false);
});

test('commission rule management is unavailable to read-only viewers',()=>{
 assert.equal(R.canPage('viewer','commission'),false);
 assert.equal(R.canPage('editor','commission'),true);
 assert.equal(R.canPage('owner','commission'),true);
});

test('an unrecognised role string fails closed to viewer',()=>{
 assert.equal(R.normalize('superuser'),'viewer');
 assert.equal(R.canPage('superuser','treasury'),false);
});

test('role is persisted by account.js, cleared on sign-out and consumed by the guild shell',()=>{
 const acct=root('account.js');
 assert.ok(acct.includes("localStorage.setItem('hesabyar_active_workspace_role_v1',role)"));
 assert.ok(acct.includes("localStorage.removeItem('hesabyar_active_workspace_role_v1')"));
 assert.ok(root('industry-workspaces.js').includes('ra.canPage(role,p.id)'));
 const boot=root('vault-bootstrap.js');
 assert.ok(boot.indexOf('role-access.js')>0&&boot.indexOf('role-access.js')<boot.indexOf('industry-workspaces.js'));
 assert.ok(root('sw.js').includes('./role-access.js'));
 assert.ok(root('package.json').includes('node --check role-access.js'));
 assert.equal(R.KEY,'hesabyar_active_workspace_role_v1');
});
