create schema if not exists rls_pay; grant usage on schema rls_pay to anon, authenticated, service_role;
create or replace function rls_pay.denied(q text, expected_state text default '42501') returns boolean language plpgsql as $$
declare n bigint; actual_state text; begin execute q; get diagnostics n = row_count; return n = 0; exception when others then
  get stacked diagnostics actual_state = returned_sqlstate;
  if actual_state = expected_state then return true; end if;
  raise;
end $$;
create or replace function rls_pay.as_user(uid uuid) returns void language plpgsql as $$$
begin perform set_config('request.jwt.claim.sub', coalesce(uid::text,''), false); end $$;
grant execute on all functions in schema rls_pay to anon, authenticated, service_role;
do $$
declare o uuid := gen_random_uuid(); m uuid := gen_random_uuid(); x uuid := gen_random_uuid(); w uuid; i1 record; i2 record; s1 uuid; s2 uuid; e1 timestamptz; e2 timestamptz;
begin
  insert into auth.users(id,email) values (o,'po@example.com'),(m,'pm@example.com'),(x,'px@example.com');
  select workspace_id into w from public.workspace_members where user_id=o and role='owner';
  insert into public.workspace_members(workspace_id,user_id,role) values (w,m,'viewer');
  insert into public.plans(code,name,period,price_toman) values ('pm','ماهانه','monthly',150000),('py','سالانه','yearly',1500000);
  update public.plans set active=true;

  set local role service_role;
  assert rls_pay.denied(format('select * from public.start_payment_intent(%L,%L,%L)', w, m, 'pm')), 'viewer cannot pay';
  assert rls_pay.denied(format('select * from public.start_payment_intent(%L,%L,%L)', w, x, 'pm')), 'outsider cannot pay';
  assert rls_pay.denied(format('select * from public.start_payment_intent(%L,%L,%L)', w, o, 'trial'), '22023'), 'free plan is not purchasable';
  assert rls_pay.denied(format('select * from public.start_payment_intent(%L,%L,%L)', w, o, 'nope'), '22023'), 'unknown plan rejected';
  select * into i1 from public.start_payment_intent(w, o, 'pm');
  assert i1.amount_toman = 150000, 'amount comes from the plan';
  perform public.attach_payment_authority(i1.intent_id, 'A-1');
  assert (select status from public.payment_intent_by_authority('A-1')) = 'pending';
  assert rls_pay.denied('select public.activate_paid_subscription(''A-1'','''')', '22023'), 'gateway ref is required';
  assert rls_pay.denied('select public.activate_paid_subscription(''A-unknown'',''r'')', '22023'), 'unknown authority rejected';
  s1 := public.activate_paid_subscription('A-1', 'REF-1');
  assert s1 is not null, 'subscription created';
  assert public.activate_paid_subscription('A-1', 'REF-1') = s1, 'second activation returns the same subscription';
  assert (select count(*) from public.subscriptions where workspace_id=w and payment_ref='REF-1') = 1, 'exactly one subscription per payment';
  select period_end into e1 from public.subscriptions where id=s1;
  -- early renewal (yearly) extends from the current end
  select * into i2 from public.start_payment_intent(w, o, 'py');
  perform public.attach_payment_authority(i2.intent_id, 'A-2');
  s2 := public.activate_paid_subscription('A-2', 'REF-2');
  select period_end into e2 from public.subscriptions where id=s2;
  assert e2 = e1 + interval '365 days', 'renewal extends from the running period end';
  -- failed intents cannot be activated
  select * into i1 from public.start_payment_intent(w, o, 'pm');
  perform public.attach_payment_authority(i1.intent_id, 'A-3');
  perform public.fail_payment_intent(i1.intent_id, 'A-3');
  assert rls_pay.denied('select public.activate_paid_subscription(''A-3'',''REF-3'')', '22023'), 'failed payment cannot activate';
  select * into i1 from public.start_payment_intent(w, o, 'pm');
  perform public.attach_payment_authority(i1.intent_id, 'A-4');
  reset role;

  -- browsers can never run any of it, and members only read their own intents
  perform rls_pay.as_user(o); set local role authenticated;
  assert rls_pay.denied(format('select * from public.start_payment_intent(%L,%L,%L)', w, o, 'pm')), 'authenticated cannot start payments directly';
  assert rls_pay.denied('select public.activate_paid_subscription(''A-4'',''x'')'), 'authenticated cannot activate a pending payment';
  assert (select count(*) from public.payment_intents) = 4, 'owner reads own workspace intents';
  assert rls_pay.denied(format('update public.payment_intents set status=%L', 'paid')), 'authenticated cannot edit intents';
  reset role;
  perform rls_pay.as_user(x); set local role authenticated;
  assert (select count(*) from public.payment_intents) = 0, 'outsider sees no intents';
  reset role;
  set local role anon;
  assert rls_pay.denied('select 1 from public.payment_intents'), 'anon sees no intents';
  assert rls_pay.denied('select public.activate_paid_subscription(''A-4'',''x'')'), 'anon cannot activate a pending payment';
  reset role;
  assert (select status from public.payment_intents where authority='A-4') = 'pending', 'pending payment untouched by browsers';
  raise notice 'payments: all checks passed';
end $$;
drop schema rls_pay cascade;
