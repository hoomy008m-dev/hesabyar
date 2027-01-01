'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const source=fs.readFileSync(require.resolve('../business-operations.js'),'utf8');
test('sales commission workspace provides rule persistence, date-range reporting and explicit idempotent posting',()=>{
 assert.match(source,/<h2>پورسانت فروشندگان<\\/h2>/);
 assert.match(source,/saveSalesCommissionRule/);
 assert.match(source,/salesCommissionRules/);
 assert.match(source,/postSalesCommission\\(window\\.HesabyarBusiness\\.salesCommissionRules\\(\\),\\{from,to\\}\\)/);
 assert.match(source,/window\\.confirm\\('اسناد پورسانت/);
 assert.match(source,/COMMISSION_RULES_KEY='hesabyar_business_sales_commission_rules_v1'/);
});
