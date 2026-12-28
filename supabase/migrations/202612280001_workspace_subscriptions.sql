-- Workspace subscriptions: plans and per-workspace subscription state.
-- Clients can only READ. Every write (trial start, payment confirmation, renewal, cancellation) must come from a
-- trusted server using the service role after server-to-server payment verification; a browser redirect proves nothing.

create table if not exists public.plans (
  code text primary key check (code ~ '^[a-z][a-z0-9_]{1,40}$'),
  name text not null check (char_length(name) between 1 and 80),
  period text not null check (period in ('trial','monthly','yearly')),
  price_toman bigint not null default 0 check (price_toman >= 0),
  trial_days integer check (trial_days is null or trial_days between 1 and 90),
  features jsonb not null default '{}'::jsonb check (jsonb_typeof(features) = 'object'),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  check ((period = 'trial') = (trial_days is not null))
);

create table if not exists public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  plan_code text not null references public.plans(code),
  status text not null check (status in ('trialing','active','past_due','canceled','expired')),
  period_start timestamptz not null,
  period_end timestamptz not null,
  grace_until timestamptz,
  payment_ref text,
  created_at timestamptz not null default now(),
  check (period_end > period_start),
  check (grace_until is null or grace_until >= period_end)
);
create index if not exists subscriptions_workspace_idx on public.subscriptions (workspace_id, period_end desc);
-- the same verified payment can never activate two subscriptions
create unique index if not exists subscriptions_payment_ref_key on public.subscriptions (payment_ref) where payment_ref is not null;

alter table public.plans enable row level security;
alter table public.subscriptions enable row level security;

drop policy if exists "plans_read_active" on public.plans;
create policy "plans_read_active" on public.plans for select to authenticated using (active);

drop policy if exists "subscriptions_read_member" on public.subscriptions;
create policy "subscriptions_read_member" on public.subscriptions for select to authenticated using (public.is_workspace_member(workspace_id));

revoke all on public.plans, public.subscriptions from anon, authenticated;
grant select on public.plans, public.subscriptions to authenticated;

-- Entitlement of a workspace right now. Expiry only limits subscription features; it never deletes data.
create or replace function public.workspace_entitlement(target_workspace uuid)
returns table (plan_code text, status text, has_access boolean, period_end timestamptz, grace_until timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select s.plan_code, s.status,
         (s.status in ('trialing','active') and now() < s.period_end)
           or (s.status in ('active','past_due') and s.grace_until is not null and now() < s.grace_until),
         s.period_end, s.grace_until
  from public.subscriptions s
  where s.workspace_id = target_workspace
    and public.is_workspace_member(target_workspace)
  order by
    case
      when (s.status in ('trialing','active') and now() < s.period_end)
        or (s.status in ('active','past_due') and s.grace_until is not null and now() < s.grace_until)
      then 0 else 1
    end,
    case s.status when 'active' then 0 when 'trialing' then 1 when 'past_due' then 2 when 'expired' then 3 else 4 end,
    s.period_end desc
  limit 1
$$;
revoke all on function public.workspace_entitlement(uuid) from public;
revoke all on function public.workspace_entitlement(uuid) from anon;
grant execute on function public.workspace_entitlement(uuid) to authenticated;

insert into public.plans (code, name, period, price_toman, trial_days, features)
values ('trial', 'دوره آزمایشی', 'trial', 0, 14, '{"workspaces":1,"members":3}'::jsonb)
on conflict (code) do nothing;
