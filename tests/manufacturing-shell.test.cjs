'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.join(__dirname,'..');
const shell=fs.readFileSync(path.join(root,'manufacturing-shell.js'),'utf8');
const boot=fs.readFileSync(path.join(root,'vault-bootstrap.js'),'utf8');
const mode=fs.readFileSync(path.join(root,'industry-mode.js'),'utf8');
const sw=fs.readFileSync(path.join(root,'sw.js'),'utf8');
const pkg=JSON.parse(fs.readFileSync(path.join(root,'package.json'),'utf8'));

test('manufacturing has a separately rendered workspace and dedicated production screens',()=>{
 for(const id of ['home','recipes','production','planning','quality','materials','reports'])assert.ok(shell.includes("['"+id+"'"),id);
 for(const fn of ['renderHome','renderRecipes','renderProduction','renderPlanning','renderQuality','renderMaterials','renderReports'])assert.match(shell,new RegExp('function '+fn+'\\('));
 assert.match(shell,/id:'hesabyarManufacturingShell'/);
 assert.match(shell,/پنل مستقل تولید و صنعت/);
 assert.match(shell,/profile==='manufacturing'/);
});

test('manufacturing workflows use shared durable production and inventory APIs',()=>{
 for(const api of ['createRecipe','runProductionDurable','addWorkCenter','addProdOrder','inspectProduction','productionSchedule','productionYield'])assert.ok(shell.includes(api),api);
 assert.match(shell,/HesabyarVault\?\.flush\?\.\(\)/);
 assert.doesNotMatch(shell,/localStorage\.setItem\(/);
});

test('manufacturing consumes the generic inventory contract, not a restaurant API',()=>{\n assert.match(shell,/inventoryProcurementSnapshot/);\n assert.doesNotMatch(shell,/restaurantProcurementSnapshot/);\n const business=fs.readFileSync(path.join(root,'business-operations.js'),'utf8');\n assert.match(business,/inventoryProcurementSnapshot:/);\n assert.match(business,/restaurantProcurementSnapshot:\\(\\)=>window\\.HesabyarBusiness\\.inventoryProcurementSnapshot\\(\\)/);\n});\n\ntest('manufacturing workspace loads after business APIs and is PWA cached',()=>{
 assert.ok(boot.indexOf("loadScript('./business-operations.js')")<boot.indexOf("loadScript('./manufacturing-shell.js')"));
 assert.ok(boot.includes("loadScript('./manufacturing-shell.js')"));
 assert.match(mode,/HesabyarManufacturingWorkspace\?\.refresh\?\.\(\)/);
 assert.ok(sw.includes("'./manufacturing-shell.js'"));
 assert.match(pkg.scripts['test:syntax'],/node --check manufacturing-shell\.js/);
});
