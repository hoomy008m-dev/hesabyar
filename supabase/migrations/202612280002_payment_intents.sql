-- Server-only payment flow. Browsers can neither create nor change payments; every function below is executable by
-- service_role only. The amount always comes from the plan row, never from the client, and activation is atomic and idempotent.

create table if not exists public.payment_intents (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  plan_code text not null references public.plans(code),
  amount_toman bigint not null check (amount_toman > 0),
  authority text unique,
  status text not null default 'pending' check (status in ('pending','paid','failed')),
  ref_id text,
  created_by uuid not null,
  created_at timestamptz not null default now(),
  paid_at timestamptz,
  check ((status = 'paid') = (paid_at is not null))
);
alter table public.payment_intents enable row level security;
drop policy if exists "payment_intents_read_member" on public.payment_intents;
create policy "payment_intents_read_member" on public.payment_intents for select to authenticated using (public.is_workspace_member(workspace_id));
revoke all on public.payment_intents from anon, authenticated;
grant select on public.payment_intents to authenticated;

create or replace function public.start_payment_intent(p_workspace uuid, p_user uuid, p_plan text)
returns table (intent_id uuid, amount_toman bigint)
language plpgsql security definer set search_path = ''
as $$
declare plan_row public.plans%rowtype; new_id uuid;
begin
  if not exists (select 1 from public.workspace_members m where m.workspace_id = p_workspace and m.user_id = p_user and m.role in ('owner','admin')) then
    raise exception 'only an owner or admin can pay for a workspace' using errcode = '42501';
  end if;
  select * into plan_row from public.plans p where p.code = p_plan and p.active and p.period in ('monthly','yearly') and p.price_toman > 0;
  if not found then raise exception 'plan is not purchasable' using errcode = '22023'; end if;
  insert into public.payment_intents (workspace_id, plan_code, amount_toman, created_by) values (p_workspace, plan_row.code, plan_row.price_toman, p_user) returning id into new_id;
  return query select new_id, plan_row.price_toman;
end $$;

create or replace function public.attach_payment_authority(p_intent uuid, p_authority text)
returns boolean language sql security definer set search_path = ''
as $$
  with updated as (
    update public.payment_intents set authority = p_authority
    where id = p_intent and status = 'pending' and authority is null
    returning 1
  ) select exists (select 1 from updated)
$$;

create or replace function public.payment_intent_by_authority(p_authority text)
returns table (intent_id uuid, amount_toman bigint, status text)
language sql stable security definer set search_path = ''
as $$ select id, amount_toman, status from public.payment_intents where authority = p_authority $$;

create or replace function public.fail_payment_intent(p_intent uuid, p_authority text)
returns void language sql security definer set search_path = ''
as $$ update public.payment_intents set status = 'failed' where status = 'pending' and (id = p_intent or authority = p_authority) $$;

-- Verified payment -> one subscription. Safe to call any number of times for the same authority.
create or replace function public.activate_paid_subscription(p_authority text, p_ref_id text)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare intent public.payment_intents%rowtype; plan_row public.plans%rowtype; start_at timestamptz; sub_id uuid;
begin
  select * into intent from public.payment_intents where authority = p_authority for update;
  if not found then raise exception 'unknown payment authority' using errcode = '22023'; end if;
  if intent.status = 'paid' then
    select s.id into sub_id from public.subscriptions s where s.payment_ref = intent.ref_id;
    return sub_id;
  end if;
  if intent.status <> 'pending' then raise exception 'payment is not pending' using errcode = '22023'; end if;
  if coalesce(p_ref_id, '') = '' then raise exception 'gateway reference is required' using errcode = '22023'; end if;
  select * into plan_row from public.plans where code = intent.plan_code;
  -- renewing early extends from the current end; otherwise start now
  select greatest(now(), coalesce(max(s.period_end) filter (where s.status in ('trialing','active','past_due')), now())) into start_at
    from public.subscriptions s where s.workspace_id = intent.workspace_id;
  insert into public.subscriptions (workspace_id, plan_code, status, period_start, period_end, payment_ref)
  values (intent.workspace_id, intent.plan_code, 'active', start_at, start_at + case plan_row.period when 'yearly' then interval '365 days' else interval '30 days' end, p_ref_id)
  returning id into sub_id;
  update public.payment_intents set status = 'paid', ref_id = p_ref_id, paid_at = now() where id = intent.id;
  return sub_id;
end $$;

revoke all on function public.start_payment_intent(uuid, uuid, text) from public, anon, authenticated;
grant execute on function public.start_payment_intent(uuid, uuid, text) to service_role;
revoke all on function public.attach_payment_authority(uuid, text) from public, anon, authenticated;
grant execute on function public.attach_payment_authority(uuid, text) to service_role;
revoke all on function public.payment_intent_by_authority(text) from public, anon, authenticated;
grant execute on function public.payment_intent_by_authority(text) to service_role;
revoke all on function public.fail_payment_intent(uuid, text) from public, anon, authenticated;
grant execute on function public.fail_payment_intent(uuid, text) to service_role;
revoke all on function public.activate_paid_subscription(text, text) from public, anon, authenticated;
grant execute on function public.activate_paid_subscription(text, text) to service_role;
