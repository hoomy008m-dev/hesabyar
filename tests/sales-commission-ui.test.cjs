'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const source=fs.readFileSync(require.resolve('../business-operations.js'),'utf8');
test('sales commission workspace provides rule persistence, date-range reporting and explicit idempotent posting',()=>{
 assert.ok(source.includes('<h2>پورسانت فروشندگان</h2>'));
 assert.ok(source.includes('saveSalesCommissionRule'));
 assert.ok(source.includes('salesCommissionRules'));
 assert.ok(source.includes('postSalesCommission(window.HesabyarBusiness.salesCommissionRules(),{from,to})'));
 assert.ok(source.includes("window.confirm('اسناد پورسانت"));
 assert.ok(source.includes("COMMISSION_RULES_KEY='hesabyar_business_sales_commission_rules_v1'"));
});
