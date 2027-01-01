'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.join(__dirname,'..');
const shell=fs.readFileSync(path.join(root,'retail-shell.js'),'utf8');
const boot=fs.readFileSync(path.join(root,'vault-bootstrap.js'),'utf8');
const mode=fs.readFileSync(path.join(root,'industry-mode.js'),'utf8');
const sw=fs.readFileSync(path.join(root,'sw.js'),'utf8');
const pkg=JSON.parse(fs.readFileSync(path.join(root,'package.json'),'utf8'));

test('retail has a separately rendered workspace and dedicated operational screens',()=>{
 for(const id of ['home','pos','goods','inventory','customers','shifts','purchases','returns','reports'])assert.ok(shell.includes("['"+id+"'"),id);
 for(const fn of ['renderHome','renderPos','renderGoods','renderInventory','renderCustomers','renderShifts','renderPurchases','renderReturns','renderReports'])assert.match(shell,new RegExp('function '+fn+'\\('));
 assert.match(shell,/id:'hesabyarRetailShell'/);
 assert.match(shell,/پنل مستقل فروشگاه/);
 assert.match(shell,/PROFILE\(\)==='retail'/);
});

test('retail sales and cash shifts use shared durable business APIs',()=>{
 assert.match(shell,/quickSaleDurable\(/);
 assert.match(shell,/findGoodByCode/);
 assert.match(shell,/closeCashShiftAndPost\(/);
 assert.match(shell,/inventoryProcurementSnapshot\(\)/);
 assert.doesNotMatch(shell,/restaurantProcurementSnapshot/);
 assert.match(shell,/openCashShift\(\{cashier:cashier\.value[\s\S]*?HesabyarVault\?\.flush\?\.\(\)/);
 assert.match(shell,/r\.voucherError\?' هشدار ثبت سند: '/);
 assert.match(shell,/createGood\(/);
 assert.match(shell,/createWarehouse\(/);
 assert.match(shell,/createParty\(/);
 assert.doesNotMatch(shell,/localStorage\.setItem\(/);
});

test('retail purchases and returns use durable invoice posting and link returns to original sales',()=>{
 assert.match(shell,/postInvoiceDurable\(\{type:'purchase'/);
 assert.match(shell,/postInvoiceDurable\(\{type:'sale_return',[\s\S]*?originalInvoiceId:inv\.id/);
 assert.match(shell,/function renderPurchases\(/);
 assert.match(shell,/function renderReturns\(/);
});

test('retail workspace is loaded after business APIs and refreshed when industry changes',()=>{
 assert.ok(boot.indexOf("loadScript('./business-operations.js')")<boot.indexOf("loadScript('./retail-shell.js')"));
 assert.ok(boot.includes("loadScript('./retail-shell.js')"));
 assert.match(mode,/HesabyarRetailWorkspace\?\.refresh\?\.\(\)/);
 assert.match(shell,/ROLE_PAGE=\{pos:'sale',goods:'stock',inventory:'stock',customers:'parties',shifts:'sale',purchases:'sale',returns:'sale',reports:'reports'\}/);
 assert.match(shell,/HesabyarRoleAccess\?\.canPage/);
 assert.ok(sw.includes("'./retail-shell.js'"));
 assert.match(pkg.scripts['test:syntax'],/node --check retail-shell\.js/);
});
