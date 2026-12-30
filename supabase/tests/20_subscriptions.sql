-- Subscription access tests (run after migrations and 10_tenant_isolation.sql helpers are gone, so define its own).
create schema if not exists rls_sub; grant usage on schema rls_sub to anon, authenticated;
create or replace function rls_sub.denied(q text, expected_state text default '42501') returns boolean language plpgsql as $$
declare n bigint; actual_state text; begin execute q; get diagnostics n = row_count; return n = 0; exception when others then
  get stacked diagnostics actual_state = returned_sqlstate;
  if actual_state = expected_state then return true; end if;
  raise;
end $$;
create or replace function rls_sub.as_user(uid uuid) returns void language plpgsql as $$
begin perform set_config('request.jwt.claim.sub', coalesce(uid::text,''), false); perform set_config('request.jwt.claim.role', case when uid is null then 'anon' else 'authenticated' end, false); end $$;
grant execute on all functions in schema rls_sub to anon, authenticated;
do $$
declare a uuid := gen_random_uuid(); b uuid := gen_random_uuid(); wa uuid; wb uuid; r record;
begin
  insert into auth.users(id,email) values (a,'sa@example.com'),(b,'sb@example.com');
  select workspace_id into wa from public.workspace_members where user_id=a and role='owner';
  select workspace_id into wb from public.workspace_members where user_id=b and role='owner';
  insert into public.plans(code,name,period,price_toman) values ('monthly','ماهانه','monthly',1000),('hidden','پنهان','yearly',1);
  update public.plans set active=false where code='hidden';
  -- New owner workspaces must receive their trial from the migration trigger.
  assert (select count(*) from public.subscriptions where workspace_id=wb and plan_code='trial' and status='trialing' and period_end > period_start) = 1,
    'new workspace automatically receives one trial subscription';
  insert into public.subscriptions(workspace_id,plan_code,status,period_start,period_end,payment_ref)
    values (wa,'monthly','active',now()-interval '10 days',now()+interval '20 days','pay-1'),
           (wa,'monthly','canceled',now()-interval '40 days',now()+interval '90 days',null);

  perform rls_sub.as_user(a); set local role authenticated;
  assert (select count(*) from public.subscriptions)=3, 'A sees only own trial, active and canceled subscriptions';
  assert (select count(*) from public.plans where code='hidden')=0, 'inactive plans are hidden';
  select * into r from public.workspace_entitlement(wa);
  assert r.has_access and r.plan_code='monthly' and r.status='active', 'valid active subscription wins over later-ending canceled subscription';
  assert (select count(*) from public.workspace_entitlement(wb))=0, 'A cannot read B entitlement';
  assert rls_sub.denied(format('insert into public.subscriptions(workspace_id,plan_code,status,period_start,period_end) values (%L,%L,%L,now(),now()+interval ''30 days'')', wa,'monthly','active')), 'clients cannot create subscriptions';
  assert rls_sub.denied(format('update public.subscriptions set period_end=period_end+interval ''365 days'' where workspace_id=%L', wa)), 'clients cannot extend subscriptions';
  assert rls_sub.denied(format('delete from public.subscriptions where workspace_id=%L', wa)), 'clients cannot delete subscriptions';
  assert rls_sub.denied(format('update public.plans set price_toman=0 where code=%L','monthly')), 'clients cannot edit plans';
  assert rls_sub.denied(format('insert into public.plans(code,name,period) values (%L,%L,%L)','free','x','monthly')), 'clients cannot create plans';
  reset role;

  -- Expire the automatically provisioned trial before asserting that access is denied.
  update public.subscriptions
    set status='expired', period_start=now()-interval '30 days',
        period_end=now()-interval '1 day', grace_until=null
    where workspace_id=wb and plan_code='trial';
  perform rls_sub.as_user(b); set local role authenticated;
  select * into r from public.workspace_entitlement(wb);
  assert r.plan_code='trial' and not r.has_access, 'expired trial has no access (data stays readable)';
  assert (select count(*) from public.subscriptions where workspace_id=wa)=0, 'B cannot read A subscription';
  reset role;

  -- grace period and duplicate payment protection
  update public.subscriptions set status='past_due', period_end=now()-interval '1 day', grace_until=now()+interval '2 days' where workspace_id=wb;
  perform rls_sub.as_user(b); set local role authenticated;
  assert (select has_access from public.workspace_entitlement(wb)), 'past_due inside grace keeps access';
  reset role;
  begin
    insert into public.subscriptions(workspace_id,plan_code,status,period_start,period_end,payment_ref) values (wb,'monthly','active',now(),now()+interval '30 days','pay-1');
    raise exception 'duplicate payment_ref must be rejected';
  exception when unique_violation then null; end;

  perform rls_sub.as_user(null); set local role anon;
  assert rls_sub.denied('select 1 from public.plans'), 'anon cannot read plans';
  assert rls_sub.denied('select 1 from public.subscriptions'), 'anon cannot read subscriptions';
  assert rls_sub.denied(format('select * from public.workspace_entitlement(%L)', wa)), 'anon cannot call entitlement';
  reset role;
  raise notice 'subscriptions: all checks passed';
end $$;
drop schema rls_sub cascade;
