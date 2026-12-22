const test=require('node:test'),assert=require('node:assert/strict'),V=require('../module-vouchers.js');
const sum=(v,k)=>v.lines.reduce((n,l)=>n+(l[k]||0),0);
const net=(v,code)=>v.lines.filter(l=>l.accountCode===code).reduce((n,l)=>n+(l.debit||0)-(l.credit||0),0);

test('shift variance: shortage is an expense, overage is other income, zero is rejected',()=>{
  const s=V.shiftVarianceVoucher(-100);assert.equal(net(s,'5001'),100);assert.equal(net(s,'1001'),-100);
  const o=V.shiftVarianceVoucher(250);assert.equal(net(o,'1001'),250);assert.equal(net(o,'4101'),-250);
  assert.throws(()=>V.shiftVarianceVoucher(0),/صفر/);assert.throws(()=>V.shiftVarianceVoucher(1.5),/معتبر/);
});
test('commission maps to a dedicated expense account, not payroll wages',()=>{
  assert.equal(V.DEFAULTS.commissionExpense,'5103');
});
test('commission voucher accrues expense against payable',()=>{
  const v=V.commissionVoucher(65000);assert.equal(net(v,'5103'),65000);assert.equal(net(v,'2002'),-65000);
  assert.throws(()=>V.commissionVoucher(-1),/مبلغ/);assert.throws(()=>V.commissionVoucher(0),/بدون مبلغ/);
});
test('tuition lifecycle nets the receivable to zero: enroll, partial pay, cancel with refund',()=>{
  const all=[V.tuitionEnrollmentVoucher(1000),V.tuitionPaymentVoucher(400,'1002'),V.tuitionCancellationVoucher(1000,400)];
  all.forEach(v=>assert.equal(sum(v,'debit'),sum(v,'credit')));
  assert.equal(all.reduce((n,v)=>n+net(v,'1101'),0),0);          // مطالبات صفر
  assert.equal(all.reduce((n,v)=>n+net(v,'4001')+net(v,'4010'),0),0); // درآمد خالص صفر
  assert.equal(all.reduce((n,v)=>n+net(v,'2001'),0),-400);        // بدهی استرداد = پرداخت‌شده
  assert.equal(net(all[1],'1002'),400);
  assert.throws(()=>V.tuitionCancellationVoucher(100,200),/بیشتر/);
});
test('progress statement voucher balances (numbers match the contracting module: 40% of 1,000,000 with 10% advance, 5% retention, 10% tax)',()=>{
  const s={number:1,work:400000,tax:40000,advanceRecovery:40000,retention:20000,net:380000};
  const v=V.progressStatementVoucher(s);
  assert.equal(sum(v,'debit'),sum(v,'credit'));
  assert.equal(net(v,'1101'),380000);assert.equal(net(v,'4001'),-400000);assert.equal(net(v,'2202'),-40000);
  assert.equal(net(v,'2301'),40000);assert.equal(net(v,'1103'),20000);
  assert.throws(()=>V.progressStatementVoucher({...s,net:1}),/متوازن نیست/);
});
test('retention release moves the held amount to receivable; missingAccounts flags codes absent from the chart',()=>{
  const r=V.retentionReleaseVoucher(50000);assert.equal(net(r,'1101'),50000);assert.equal(net(r,'1103'),-50000);
  const chart=[{code:'1101'},{code:'4001'},{code:'2202'}];
  const s=V.progressStatementVoucher({work:100,tax:10,advanceRecovery:20,retention:5,net:85});
  assert.deepEqual(V.missingAccounts(chart,s).sort(),['1103','2301']);
  assert.deepEqual(V.missingAccounts(chart,V.commissionVoucher(1)).sort(),['2002','5103']);
});
test('account overrides are honoured',()=>{
  const v=V.commissionVoucher(10,{commissionExpense:'5999',payable:'2999'});
  assert.equal(net(v,'5999'),10);assert.equal(net(v,'2999'),-10);
});

test('toPostingRequest matches the unified posting contract shape and rejects incomplete metadata',()=>{
  const v=V.tuitionPaymentVoucher(400,'1002');
  const r=V.toPostingRequest(v,{operationId:'pay-1',source:'education.tuition-payment',sourceId:'enrollment-1/payment-1',occurredOn:'2026-12-19',dimensions:{branchId:'b1'}});
  assert.deepEqual(Object.keys(r).sort(),['description','dimensions','lines','occurredOn','operationId','source','sourceId']);
  assert.deepEqual(r.lines,[{accountCode:'1002',debit:400},{accountCode:'1101',credit:400}]);
  assert.equal(r.lines.every(l=>(l.debit>0)!==(l.credit>0)),true);
  assert.throws(()=>V.toPostingRequest(v,{source:'x',sourceId:'y',occurredOn:'2026-12-19'}),/operationId/);
  assert.throws(()=>V.toPostingRequest(v,{operationId:'a',source:'x',sourceId:'y',occurredOn:'2026-02-30'}),/تاریخ/);
  assert.throws(()=>V.toPostingRequest({description:'x',lines:[{accountCode:'1',debit:1}]},{operationId:'a',source:'x',sourceId:'y',occurredOn:'2026-12-19'}),/دو ردیف/);
  assert.equal(V.toPostingRequest(V.commissionVoucher(10),{operationId:'a',source:'s',sourceId:'i',occurredOn:'2026-12-19'}).dimensions,undefined);
});

test('industry voucher adapter preserves branch and cost-center dimensions for centralized posting',()=>{
 const voucher=V.tuitionPaymentVoucher(25000,'1002');
 const request=V.toPostingRequest(voucher,{operationId:'tuition-payment-1',source:'education.tuition-payment',sourceId:'enrollment-1/payment-1',occurredOn:'2026-12-22',dimensions:{branchId:'branch-1',costCenterId:'center-1'}});
 assert.deepEqual(request.dimensions,{branchId:'branch-1',costCenterId:'center-1'});
 assert.throws(()=>V.toPostingRequest(voucher,{operationId:'x',source:'x',sourceId:'x',occurredOn:'2026-12-22',dimensions:{regionId:'r1'}}),/ابعاد مالی/);
 assert.throws(()=>V.toPostingRequest(voucher,{operationId:'x',source:'x',sourceId:'x',occurredOn:'2026-12-22',dimensions:{branchId:12}}),/شناسه branchId/);
});
