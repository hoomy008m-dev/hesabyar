'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.join(__dirname,'..');
const shell=fs.readFileSync(path.join(root,'retail-shell.js'),'utf8');
const boot=fs.readFileSync(path.join(root,'vault-bootstrap.js'),'utf8');
const sw=fs.readFileSync(path.join(root,'sw.js'),'utf8');
const pkg=JSON.parse(fs.readFileSync(path.join(root,'package.json'),'utf8'));

test('retail has its own operational navigation rather than the shared guild tab renderer',()=>{
  for(const id of ['home','pos','goods','inventory','customers','shifts','reports'])assert.match(shell,new RegExp("['\"]"+id+"['\"]"));
  assert.match(shell,/id:'hesabyarRetailShell'/);
  assert.match(shell,/پنل مستقل فروشگاه/);
  assert.match(shell,/businessSection/);
  assert.match(shell,/ROLE_PAGE=\\{pos:'sale',goods:'stock',inventory:'stock',customers:'parties',shifts:'sale',reports:'reports'\\}/);
  assert.match(shell,/HesabyarRoleAccess\\?\\.canPage/);
});

test('retail sales use the durable shared financial transaction API',()=>{
  assert.match(shell,/quickSaleDurable\(/);
  assert.match(shell,/createGood\(/);\n  assert.match(shell,/createWarehouse\(/);
  assert.match(shell,/createParty\(/);
  assert.match(shell,/closeCashShiftAndPost\(/);
  assert.doesNotMatch(shell,/localStorage\.setItem\(/);
});

test('retail workspace is loaded after the business API and included in PWA precache',()=>{
  assert.ok(boot.indexOf("loadScript('./business-operations.js')")<boot.indexOf("loadScript('./retail-shell.js')"));
  assert.ok(boot.includes("loadScript('./retail-shell.js')"));
  assert.ok(sw.includes("'./retail-shell.js'"));
  assert.match(sw,/hesabyar-pwa-v242/);
  assert.match(pkg.scripts['test:syntax'],/node --check retail-shell\.js/);
});
