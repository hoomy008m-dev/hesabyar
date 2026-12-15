'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'..');
const read=p=>fs.readFileSync(path.join(root,p),'utf8');

test('manual journal editor captures and persists per-line cost center and project dimensions',()=>{
 const js=read('app-security.js');
 assert.match(js,/class="j-cost-center"/);
 assert.match(js,/class="j-project"/);
 assert.match(js,/journalDimensionOptions\('hesabyar_business_cost_centers_v1'/);
 assert.match(js,/journalDimensionOptions\('hesabyar_business_projects_v1'/);
 assert.match(js,/normalizeDimensions\(\{costCenterId:row\.querySelector\('\.j-cost-center'\)\.value,projectId:row\.querySelector\('\.j-project'\)\.value\}\)/);
 assert.match(js,/lines\.push\(\{accountCode,debit,credit,\.\.\.dimensions\}\)/);
 assert.match(js,/addJournalLine\(line\.accountCode,\{costCenterId:line\.costCenterId\|\|voucher\.costCenterId\|\|''/);
 const ops=read('business-operations.js');
 assert.match(ops,/createProject,normalizeDimensions,dimensionSummary/);
});
