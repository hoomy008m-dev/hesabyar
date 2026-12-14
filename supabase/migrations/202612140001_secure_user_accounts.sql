-- Hesabyar cloud accounts: encrypted-at-rest user vaults with workspace isolation.
-- Apply in Supabase SQL Editor or through Supabase CLI migrations.

create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.workspaces (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(trim(name)) between 1 and 100),
  created_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.workspace_members (
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('owner','admin','editor','viewer')),
  created_at timestamptz not null default now(),
  primary key (workspace_id, user_id)
);

-- Only the encrypted Hesabyar envelope is stored remotely. Financial records,
-- account names and transaction descriptions are never stored as plaintext.
create table if not exists public.encrypted_vaults (
  workspace_id uuid primary key references public.workspaces(id) on delete cascade,
  envelope jsonb not null,
  revision bigint not null default 1 check (revision > 0),
  updated_by uuid not null references auth.users(id) on delete restrict,
  updated_at timestamptz not null default now(),
  constraint encrypted_vault_envelope_format check (
    (envelope->>'format' = 'hesabyar-vault'
    and envelope->>'version' = '1'
    and jsonb_typeof(envelope) = 'object'
    and jsonb_object_length(envelope) = 8
    and jsonb_typeof(envelope->'iterations') = 'number'
    and (envelope->>'iterations')::numeric between 200000 and 1000000
    and trunc((envelope->>'iterations')::numeric) = (envelope->>'iterations')::numeric
    and envelope->>'algorithm' = 'AES-256-GCM'
    and envelope->>'kdf' = 'PBKDF2-SHA-256'
    and jsonb_typeof(envelope->'ciphertext') = 'string'
    and jsonb_typeof(envelope->'salt') = 'string'
    and jsonb_typeof(envelope->'iv') = 'string'
    and length(envelope->>'salt') = 24
    and envelope->>'salt' ~ '^[A-Za-z0-9+/]{22}==    and length(envelope->>'iv') = 16
    and envelope->>'iv' ~ '^[A-Za-z0-9+/]{16}    and length(envelope->>'ciphertext') between 24 and 69905068
    and mod(length(envelope->>'ciphertext'),4) = 0
    and envelope->>'ciphertext' ~ '^[A-Za-z0-9+/]+={0,2}
    ) is true
  )
);

create index if not exists workspace_members_user_id_idx on public.workspace_members(user_id);
create index if not exists workspaces_created_by_idx on public.workspaces(created_by);

create or replace function public.is_workspace_member(target_workspace uuid)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.workspace_members m
    where m.workspace_id = target_workspace and m.user_id = (select auth.uid())
  );
$$;

create or replace function public.has_workspace_role(target_workspace uuid, allowed_roles text[])
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.workspace_members m
    where m.workspace_id = target_workspace
      and m.user_id = (select auth.uid())
      and m.role = any(allowed_roles)
  );
$$;

revoke all on function public.is_workspace_member(uuid) from public;
revoke all on function public.has_workspace_role(uuid, text[]) from public;
grant execute on function public.is_workspace_member(uuid) to authenticated;
grant execute on function public.has_workspace_role(uuid, text[]) to authenticated;

create or replace function public.create_hesabyar_workspace(workspace_name text default 'فضای مالی من')
returns uuid
language plpgsql security definer
set search_path = ''
as $$
declare
  new_workspace_id uuid;
  clean_name text := trim(coalesce(workspace_name, 'فضای مالی من'));
begin
  if auth.uid() is null then
    raise exception 'authentication required';
  end if;
  if char_length(clean_name) < 1 or char_length(clean_name) > 100 then
    raise exception 'workspace name must contain 1 to 100 characters';
  end if;
  insert into public.workspaces(name, created_by)
  values (clean_name, auth.uid())
  returning id into new_workspace_id;
  insert into public.workspace_members(workspace_id, user_id, role)
  values (new_workspace_id, auth.uid(), 'owner');
  return new_workspace_id;
end;
$$;

revoke all on function public.create_hesabyar_workspace(text) from public;
grant execute on function public.create_hesabyar_workspace(text) to authenticated;

create or replace function public.handle_new_hesabyar_user()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
declare
  new_workspace_id uuid;
  user_display_name text;
begin
  user_display_name := coalesce(
    nullif(trim(new.raw_user_meta_data->>'display_name'), ''),
    nullif(split_part(coalesce(new.email, ''), '@', 1), ''),
    'کاربر حساب‌یار'
  );
  insert into public.profiles(id, display_name)
  values (new.id, left(user_display_name, 80))
  on conflict (id) do nothing;

  insert into public.workspaces(name, created_by)
  values ('فضای مالی من', new.id)
  returning id into new_workspace_id;

  insert into public.workspace_members(workspace_id, user_id, role)
  values (new_workspace_id, new.id, 'owner');
  return new;
end;
$$;

drop trigger if exists on_auth_user_created_hesabyar on auth.users;
create trigger on_auth_user_created_hesabyar
  after insert on auth.users
  for each row execute procedure public.handle_new_hesabyar_user();

alter table public.profiles enable row level security;
alter table public.workspaces enable row level security;
alter table public.workspace_members enable row level security;
alter table public.encrypted_vaults enable row level security;

drop policy if exists "profile_select_own" on public.profiles;
create policy "profile_select_own" on public.profiles
  for select to authenticated using (id = (select auth.uid()));
drop policy if exists "profile_update_own" on public.profiles;
create policy "profile_update_own" on public.profiles
  for update to authenticated using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

drop policy if exists "workspace_read_member" on public.workspaces;
create policy "workspace_read_member" on public.workspaces
  for select to authenticated using (public.is_workspace_member(id));
drop policy if exists "workspace_update_admin" on public.workspaces;
create policy "workspace_update_admin" on public.workspaces
  for update to authenticated using (public.has_workspace_role(id, array['owner','admin']))
  with check (public.has_workspace_role(id, array['owner','admin']));

drop policy if exists "membership_read_self_or_admin" on public.workspace_members;
create policy "membership_read_self_or_admin" on public.workspace_members
  for select to authenticated using (
    user_id = (select auth.uid())
    or public.has_workspace_role(workspace_id, array['owner','admin'])
  );

drop policy if exists "vault_read_workspace_member" on public.encrypted_vaults;
create policy "vault_read_workspace_member" on public.encrypted_vaults
  for select to authenticated using (public.is_workspace_member(workspace_id));
drop policy if exists "vault_insert_workspace_editor" on public.encrypted_vaults;
create policy "vault_insert_workspace_editor" on public.encrypted_vaults
  for insert to authenticated with check (
    public.has_workspace_role(workspace_id, array['owner','admin','editor'])
    and updated_by = (select auth.uid())
  );
drop policy if exists "vault_update_workspace_editor" on public.encrypted_vaults;
create policy "vault_update_workspace_editor" on public.encrypted_vaults
  for update to authenticated
  using (public.has_workspace_role(workspace_id, array['owner','admin','editor']))
  with check (
    public.has_workspace_role(workspace_id, array['owner','admin','editor'])
    and updated_by = (select auth.uid())
  );

grant select on public.profiles to authenticated;
grant update (display_name, updated_at) on public.profiles to authenticated;
grant select on public.workspaces to authenticated;
grant update (name, updated_at) on public.workspaces to authenticated;
grant select on public.workspace_members to authenticated;
grant select, insert, update on public.encrypted_vaults to authenticated;

-- No anonymous access and no client-side delete of a workspace or encrypted vault.
revoke all on public.profiles, public.workspaces, public.workspace_members, public.encrypted_vaults from anon;

    and length(envelope->>'iv') between 16 and 20
    and length(envelope->>'ciphertext') between 24 and 69905068
    ) is true
  )
);

create index if not exists workspace_members_user_id_idx on public.workspace_members(user_id);
create index if not exists workspaces_created_by_idx on public.workspaces(created_by);

create or replace function public.is_workspace_member(target_workspace uuid)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.workspace_members m
    where m.workspace_id = target_workspace and m.user_id = (select auth.uid())
  );
$$;

create or replace function public.has_workspace_role(target_workspace uuid, allowed_roles text[])
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.workspace_members m
    where m.workspace_id = target_workspace
      and m.user_id = (select auth.uid())
      and m.role = any(allowed_roles)
  );
$$;

revoke all on function public.is_workspace_member(uuid) from public;
revoke all on function public.has_workspace_role(uuid, text[]) from public;
grant execute on function public.is_workspace_member(uuid) to authenticated;
grant execute on function public.has_workspace_role(uuid, text[]) to authenticated;

create or replace function public.create_hesabyar_workspace(workspace_name text default 'فضای مالی من')
returns uuid
language plpgsql security definer
set search_path = ''
as $$
declare
  new_workspace_id uuid;
  clean_name text := trim(coalesce(workspace_name, 'فضای مالی من'));
begin
  if auth.uid() is null then
    raise exception 'authentication required';
  end if;
  if char_length(clean_name) < 1 or char_length(clean_name) > 100 then
    raise exception 'workspace name must contain 1 to 100 characters';
  end if;
  insert into public.workspaces(name, created_by)
  values (clean_name, auth.uid())
  returning id into new_workspace_id;
  insert into public.workspace_members(workspace_id, user_id, role)
  values (new_workspace_id, auth.uid(), 'owner');
  return new_workspace_id;
end;
$$;

revoke all on function public.create_hesabyar_workspace(text) from public;
grant execute on function public.create_hesabyar_workspace(text) to authenticated;

create or replace function public.handle_new_hesabyar_user()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
declare
  new_workspace_id uuid;
  user_display_name text;
begin
  user_display_name := coalesce(
    nullif(trim(new.raw_user_meta_data->>'display_name'), ''),
    nullif(split_part(coalesce(new.email, ''), '@', 1), ''),
    'کاربر حساب‌یار'
  );
  insert into public.profiles(id, display_name)
  values (new.id, left(user_display_name, 80))
  on conflict (id) do nothing;

  insert into public.workspaces(name, created_by)
  values ('فضای مالی من', new.id)
  returning id into new_workspace_id;

  insert into public.workspace_members(workspace_id, user_id, role)
  values (new_workspace_id, new.id, 'owner');
  return new;
end;
$$;

drop trigger if exists on_auth_user_created_hesabyar on auth.users;
create trigger on_auth_user_created_hesabyar
  after insert on auth.users
  for each row execute procedure public.handle_new_hesabyar_user();

alter table public.profiles enable row level security;
alter table public.workspaces enable row level security;
alter table public.workspace_members enable row level security;
alter table public.encrypted_vaults enable row level security;

drop policy if exists "profile_select_own" on public.profiles;
create policy "profile_select_own" on public.profiles
  for select to authenticated using (id = (select auth.uid()));
drop policy if exists "profile_update_own" on public.profiles;
create policy "profile_update_own" on public.profiles
  for update to authenticated using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

drop policy if exists "workspace_read_member" on public.workspaces;
create policy "workspace_read_member" on public.workspaces
  for select to authenticated using (public.is_workspace_member(id));
drop policy if exists "workspace_update_admin" on public.workspaces;
create policy "workspace_update_admin" on public.workspaces
  for update to authenticated using (public.has_workspace_role(id, array['owner','admin']))
  with check (public.has_workspace_role(id, array['owner','admin']));

drop policy if exists "membership_read_self_or_admin" on public.workspace_members;
create policy "membership_read_self_or_admin" on public.workspace_members
  for select to authenticated using (
    user_id = (select auth.uid())
    or public.has_workspace_role(workspace_id, array['owner','admin'])
  );

drop policy if exists "vault_read_workspace_member" on public.encrypted_vaults;
create policy "vault_read_workspace_member" on public.encrypted_vaults
  for select to authenticated using (public.is_workspace_member(workspace_id));
drop policy if exists "vault_insert_workspace_editor" on public.encrypted_vaults;
create policy "vault_insert_workspace_editor" on public.encrypted_vaults
  for insert to authenticated with check (
    public.has_workspace_role(workspace_id, array['owner','admin','editor'])
    and updated_by = (select auth.uid())
  );
drop policy if exists "vault_update_workspace_editor" on public.encrypted_vaults;
create policy "vault_update_workspace_editor" on public.encrypted_vaults
  for update to authenticated
  using (public.has_workspace_role(workspace_id, array['owner','admin','editor']))
  with check (
    public.has_workspace_role(workspace_id, array['owner','admin','editor'])
    and updated_by = (select auth.uid())
  );

grant select on public.profiles to authenticated;
grant update (display_name, updated_at) on public.profiles to authenticated;
grant select on public.workspaces to authenticated;
grant update (name, updated_at) on public.workspaces to authenticated;
grant select on public.workspace_members to authenticated;
grant select, insert, update on public.encrypted_vaults to authenticated;

-- No anonymous access and no client-side delete of a workspace or encrypted vault.
revoke all on public.profiles, public.workspaces, public.workspace_members, public.encrypted_vaults from anon;

    and length(envelope->>'ciphertext') between 24 and 69905068
    ) is true
  )
);

create index if not exists workspace_members_user_id_idx on public.workspace_members(user_id);
create index if not exists workspaces_created_by_idx on public.workspaces(created_by);

create or replace function public.is_workspace_member(target_workspace uuid)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.workspace_members m
    where m.workspace_id = target_workspace and m.user_id = (select auth.uid())
  );
$$;

create or replace function public.has_workspace_role(target_workspace uuid, allowed_roles text[])
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.workspace_members m
    where m.workspace_id = target_workspace
      and m.user_id = (select auth.uid())
      and m.role = any(allowed_roles)
  );
$$;

revoke all on function public.is_workspace_member(uuid) from public;
revoke all on function public.has_workspace_role(uuid, text[]) from public;
grant execute on function public.is_workspace_member(uuid) to authenticated;
grant execute on function public.has_workspace_role(uuid, text[]) to authenticated;

create or replace function public.create_hesabyar_workspace(workspace_name text default 'فضای مالی من')
returns uuid
language plpgsql security definer
set search_path = ''
as $$
declare
  new_workspace_id uuid;
  clean_name text := trim(coalesce(workspace_name, 'فضای مالی من'));
begin
  if auth.uid() is null then
    raise exception 'authentication required';
  end if;
  if char_length(clean_name) < 1 or char_length(clean_name) > 100 then
    raise exception 'workspace name must contain 1 to 100 characters';
  end if;
  insert into public.workspaces(name, created_by)
  values (clean_name, auth.uid())
  returning id into new_workspace_id;
  insert into public.workspace_members(workspace_id, user_id, role)
  values (new_workspace_id, auth.uid(), 'owner');
  return new_workspace_id;
end;
$$;

revoke all on function public.create_hesabyar_workspace(text) from public;
grant execute on function public.create_hesabyar_workspace(text) to authenticated;

create or replace function public.handle_new_hesabyar_user()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
declare
  new_workspace_id uuid;
  user_display_name text;
begin
  user_display_name := coalesce(
    nullif(trim(new.raw_user_meta_data->>'display_name'), ''),
    nullif(split_part(coalesce(new.email, ''), '@', 1), ''),
    'کاربر حساب‌یار'
  );
  insert into public.profiles(id, display_name)
  values (new.id, left(user_display_name, 80))
  on conflict (id) do nothing;

  insert into public.workspaces(name, created_by)
  values ('فضای مالی من', new.id)
  returning id into new_workspace_id;

  insert into public.workspace_members(workspace_id, user_id, role)
  values (new_workspace_id, new.id, 'owner');
  return new;
end;
$$;

drop trigger if exists on_auth_user_created_hesabyar on auth.users;
create trigger on_auth_user_created_hesabyar
  after insert on auth.users
  for each row execute procedure public.handle_new_hesabyar_user();

alter table public.profiles enable row level security;
alter table public.workspaces enable row level security;
alter table public.workspace_members enable row level security;
alter table public.encrypted_vaults enable row level security;

drop policy if exists "profile_select_own" on public.profiles;
create policy "profile_select_own" on public.profiles
  for select to authenticated using (id = (select auth.uid()));
drop policy if exists "profile_update_own" on public.profiles;
create policy "profile_update_own" on public.profiles
  for update to authenticated using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

drop policy if exists "workspace_read_member" on public.workspaces;
create policy "workspace_read_member" on public.workspaces
  for select to authenticated using (public.is_workspace_member(id));
drop policy if exists "workspace_update_admin" on public.workspaces;
create policy "workspace_update_admin" on public.workspaces
  for update to authenticated using (public.has_workspace_role(id, array['owner','admin']))
  with check (public.has_workspace_role(id, array['owner','admin']));

drop policy if exists "membership_read_self_or_admin" on public.workspace_members;
create policy "membership_read_self_or_admin" on public.workspace_members
  for select to authenticated using (
    user_id = (select auth.uid())
    or public.has_workspace_role(workspace_id, array['owner','admin'])
  );

drop policy if exists "vault_read_workspace_member" on public.encrypted_vaults;
create policy "vault_read_workspace_member" on public.encrypted_vaults
  for select to authenticated using (public.is_workspace_member(workspace_id));
drop policy if exists "vault_insert_workspace_editor" on public.encrypted_vaults;
create policy "vault_insert_workspace_editor" on public.encrypted_vaults
  for insert to authenticated with check (
    public.has_workspace_role(workspace_id, array['owner','admin','editor'])
    and updated_by = (select auth.uid())
  );
drop policy if exists "vault_update_workspace_editor" on public.encrypted_vaults;
create policy "vault_update_workspace_editor" on public.encrypted_vaults
  for update to authenticated
  using (public.has_workspace_role(workspace_id, array['owner','admin','editor']))
  with check (
    public.has_workspace_role(workspace_id, array['owner','admin','editor'])
    and updated_by = (select auth.uid())
  );

grant select on public.profiles to authenticated;
grant update (display_name, updated_at) on public.profiles to authenticated;
grant select on public.workspaces to authenticated;
grant update (name, updated_at) on public.workspaces to authenticated;
grant select on public.workspace_members to authenticated;
grant select, insert, update on public.encrypted_vaults to authenticated;

-- No anonymous access and no client-side delete of a workspace or encrypted vault.
revoke all on public.profiles, public.workspaces, public.workspace_members, public.encrypted_vaults from anon;

    and length(envelope->>'iv') between 16 and 20
    and length(envelope->>'ciphertext') between 24 and 69905068
    ) is true
  )
);

create index if not exists workspace_members_user_id_idx on public.workspace_members(user_id);
create index if not exists workspaces_created_by_idx on public.workspaces(created_by);

create or replace function public.is_workspace_member(target_workspace uuid)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.workspace_members m
    where m.workspace_id = target_workspace and m.user_id = (select auth.uid())
  );
$$;

create or replace function public.has_workspace_role(target_workspace uuid, allowed_roles text[])
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.workspace_members m
    where m.workspace_id = target_workspace
      and m.user_id = (select auth.uid())
      and m.role = any(allowed_roles)
  );
$$;

revoke all on function public.is_workspace_member(uuid) from public;
revoke all on function public.has_workspace_role(uuid, text[]) from public;
grant execute on function public.is_workspace_member(uuid) to authenticated;
grant execute on function public.has_workspace_role(uuid, text[]) to authenticated;

create or replace function public.create_hesabyar_workspace(workspace_name text default 'فضای مالی من')
returns uuid
language plpgsql security definer
set search_path = ''
as $$
declare
  new_workspace_id uuid;
  clean_name text := trim(coalesce(workspace_name, 'فضای مالی من'));
begin
  if auth.uid() is null then
    raise exception 'authentication required';
  end if;
  if char_length(clean_name) < 1 or char_length(clean_name) > 100 then
    raise exception 'workspace name must contain 1 to 100 characters';
  end if;
  insert into public.workspaces(name, created_by)
  values (clean_name, auth.uid())
  returning id into new_workspace_id;
  insert into public.workspace_members(workspace_id, user_id, role)
  values (new_workspace_id, auth.uid(), 'owner');
  return new_workspace_id;
end;
$$;

revoke all on function public.create_hesabyar_workspace(text) from public;
grant execute on function public.create_hesabyar_workspace(text) to authenticated;

create or replace function public.handle_new_hesabyar_user()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
declare
  new_workspace_id uuid;
  user_display_name text;
begin
  user_display_name := coalesce(
    nullif(trim(new.raw_user_meta_data->>'display_name'), ''),
    nullif(split_part(coalesce(new.email, ''), '@', 1), ''),
    'کاربر حساب‌یار'
  );
  insert into public.profiles(id, display_name)
  values (new.id, left(user_display_name, 80))
  on conflict (id) do nothing;

  insert into public.workspaces(name, created_by)
  values ('فضای مالی من', new.id)
  returning id into new_workspace_id;

  insert into public.workspace_members(workspace_id, user_id, role)
  values (new_workspace_id, new.id, 'owner');
  return new;
end;
$$;

drop trigger if exists on_auth_user_created_hesabyar on auth.users;
create trigger on_auth_user_created_hesabyar
  after insert on auth.users
  for each row execute procedure public.handle_new_hesabyar_user();

alter table public.profiles enable row level security;
alter table public.workspaces enable row level security;
alter table public.workspace_members enable row level security;
alter table public.encrypted_vaults enable row level security;

drop policy if exists "profile_select_own" on public.profiles;
create policy "profile_select_own" on public.profiles
  for select to authenticated using (id = (select auth.uid()));
drop policy if exists "profile_update_own" on public.profiles;
create policy "profile_update_own" on public.profiles
  for update to authenticated using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

drop policy if exists "workspace_read_member" on public.workspaces;
create policy "workspace_read_member" on public.workspaces
  for select to authenticated using (public.is_workspace_member(id));
drop policy if exists "workspace_update_admin" on public.workspaces;
create policy "workspace_update_admin" on public.workspaces
  for update to authenticated using (public.has_workspace_role(id, array['owner','admin']))
  with check (public.has_workspace_role(id, array['owner','admin']));

drop policy if exists "membership_read_self_or_admin" on public.workspace_members;
create policy "membership_read_self_or_admin" on public.workspace_members
  for select to authenticated using (
    user_id = (select auth.uid())
    or public.has_workspace_role(workspace_id, array['owner','admin'])
  );

drop policy if exists "vault_read_workspace_member" on public.encrypted_vaults;
create policy "vault_read_workspace_member" on public.encrypted_vaults
  for select to authenticated using (public.is_workspace_member(workspace_id));
drop policy if exists "vault_insert_workspace_editor" on public.encrypted_vaults;
create policy "vault_insert_workspace_editor" on public.encrypted_vaults
  for insert to authenticated with check (
    public.has_workspace_role(workspace_id, array['owner','admin','editor'])
    and updated_by = (select auth.uid())
  );
drop policy if exists "vault_update_workspace_editor" on public.encrypted_vaults;
create policy "vault_update_workspace_editor" on public.encrypted_vaults
  for update to authenticated
  using (public.has_workspace_role(workspace_id, array['owner','admin','editor']))
  with check (
    public.has_workspace_role(workspace_id, array['owner','admin','editor'])
    and updated_by = (select auth.uid())
  );

grant select on public.profiles to authenticated;
grant update (display_name, updated_at) on public.profiles to authenticated;
grant select on public.workspaces to authenticated;
grant update (name, updated_at) on public.workspaces to authenticated;
grant select on public.workspace_members to authenticated;
grant select, insert, update on public.encrypted_vaults to authenticated;

-- No anonymous access and no client-side delete of a workspace or encrypted vault.
revoke all on public.profiles, public.workspaces, public.workspace_members, public.encrypted_vaults from anon;

    ) is true
  )
);

create index if not exists workspace_members_user_id_idx on public.workspace_members(user_id);
create index if not exists workspaces_created_by_idx on public.workspaces(created_by);

create or replace function public.is_workspace_member(target_workspace uuid)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.workspace_members m
    where m.workspace_id = target_workspace and m.user_id = (select auth.uid())
  );
$$;

create or replace function public.has_workspace_role(target_workspace uuid, allowed_roles text[])
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.workspace_members m
    where m.workspace_id = target_workspace
      and m.user_id = (select auth.uid())
      and m.role = any(allowed_roles)
  );
$$;

revoke all on function public.is_workspace_member(uuid) from public;
revoke all on function public.has_workspace_role(uuid, text[]) from public;
grant execute on function public.is_workspace_member(uuid) to authenticated;
grant execute on function public.has_workspace_role(uuid, text[]) to authenticated;

create or replace function public.create_hesabyar_workspace(workspace_name text default 'فضای مالی من')
returns uuid
language plpgsql security definer
set search_path = ''
as $$
declare
  new_workspace_id uuid;
  clean_name text := trim(coalesce(workspace_name, 'فضای مالی من'));
begin
  if auth.uid() is null then
    raise exception 'authentication required';
  end if;
  if char_length(clean_name) < 1 or char_length(clean_name) > 100 then
    raise exception 'workspace name must contain 1 to 100 characters';
  end if;
  insert into public.workspaces(name, created_by)
  values (clean_name, auth.uid())
  returning id into new_workspace_id;
  insert into public.workspace_members(workspace_id, user_id, role)
  values (new_workspace_id, auth.uid(), 'owner');
  return new_workspace_id;
end;
$$;

revoke all on function public.create_hesabyar_workspace(text) from public;
grant execute on function public.create_hesabyar_workspace(text) to authenticated;

create or replace function public.handle_new_hesabyar_user()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
declare
  new_workspace_id uuid;
  user_display_name text;
begin
  user_display_name := coalesce(
    nullif(trim(new.raw_user_meta_data->>'display_name'), ''),
    nullif(split_part(coalesce(new.email, ''), '@', 1), ''),
    'کاربر حساب‌یار'
  );
  insert into public.profiles(id, display_name)
  values (new.id, left(user_display_name, 80))
  on conflict (id) do nothing;

  insert into public.workspaces(name, created_by)
  values ('فضای مالی من', new.id)
  returning id into new_workspace_id;

  insert into public.workspace_members(workspace_id, user_id, role)
  values (new_workspace_id, new.id, 'owner');
  return new;
end;
$$;

drop trigger if exists on_auth_user_created_hesabyar on auth.users;
create trigger on_auth_user_created_hesabyar
  after insert on auth.users
  for each row execute procedure public.handle_new_hesabyar_user();

alter table public.profiles enable row level security;
alter table public.workspaces enable row level security;
alter table public.workspace_members enable row level security;
alter table public.encrypted_vaults enable row level security;

drop policy if exists "profile_select_own" on public.profiles;
create policy "profile_select_own" on public.profiles
  for select to authenticated using (id = (select auth.uid()));
drop policy if exists "profile_update_own" on public.profiles;
create policy "profile_update_own" on public.profiles
  for update to authenticated using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

drop policy if exists "workspace_read_member" on public.workspaces;
create policy "workspace_read_member" on public.workspaces
  for select to authenticated using (public.is_workspace_member(id));
drop policy if exists "workspace_update_admin" on public.workspaces;
create policy "workspace_update_admin" on public.workspaces
  for update to authenticated using (public.has_workspace_role(id, array['owner','admin']))
  with check (public.has_workspace_role(id, array['owner','admin']));

drop policy if exists "membership_read_self_or_admin" on public.workspace_members;
create policy "membership_read_self_or_admin" on public.workspace_members
  for select to authenticated using (
    user_id = (select auth.uid())
    or public.has_workspace_role(workspace_id, array['owner','admin'])
  );

drop policy if exists "vault_read_workspace_member" on public.encrypted_vaults;
create policy "vault_read_workspace_member" on public.encrypted_vaults
  for select to authenticated using (public.is_workspace_member(workspace_id));
drop policy if exists "vault_insert_workspace_editor" on public.encrypted_vaults;
create policy "vault_insert_workspace_editor" on public.encrypted_vaults
  for insert to authenticated with check (
    public.has_workspace_role(workspace_id, array['owner','admin','editor'])
    and updated_by = (select auth.uid())
  );
drop policy if exists "vault_update_workspace_editor" on public.encrypted_vaults;
create policy "vault_update_workspace_editor" on public.encrypted_vaults
  for update to authenticated
  using (public.has_workspace_role(workspace_id, array['owner','admin','editor']))
  with check (
    public.has_workspace_role(workspace_id, array['owner','admin','editor'])
    and updated_by = (select auth.uid())
  );

grant select on public.profiles to authenticated;
grant update (display_name, updated_at) on public.profiles to authenticated;
grant select on public.workspaces to authenticated;
grant update (name, updated_at) on public.workspaces to authenticated;
grant select on public.workspace_members to authenticated;
grant select, insert, update on public.encrypted_vaults to authenticated;

-- No anonymous access and no client-side delete of a workspace or encrypted vault.
revoke all on public.profiles, public.workspaces, public.workspace_members, public.encrypted_vaults from anon;

    and length(envelope->>'iv') between 16 and 20
    and length(envelope->>'ciphertext') between 24 and 69905068
    ) is true
  )
);

create index if not exists workspace_members_user_id_idx on public.workspace_members(user_id);
create index if not exists workspaces_created_by_idx on public.workspaces(created_by);

create or replace function public.is_workspace_member(target_workspace uuid)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.workspace_members m
    where m.workspace_id = target_workspace and m.user_id = (select auth.uid())
  );
$$;

create or replace function public.has_workspace_role(target_workspace uuid, allowed_roles text[])
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.workspace_members m
    where m.workspace_id = target_workspace
      and m.user_id = (select auth.uid())
      and m.role = any(allowed_roles)
  );
$$;

revoke all on function public.is_workspace_member(uuid) from public;
revoke all on function public.has_workspace_role(uuid, text[]) from public;
grant execute on function public.is_workspace_member(uuid) to authenticated;
grant execute on function public.has_workspace_role(uuid, text[]) to authenticated;

create or replace function public.create_hesabyar_workspace(workspace_name text default 'فضای مالی من')
returns uuid
language plpgsql security definer
set search_path = ''
as $$
declare
  new_workspace_id uuid;
  clean_name text := trim(coalesce(workspace_name, 'فضای مالی من'));
begin
  if auth.uid() is null then
    raise exception 'authentication required';
  end if;
  if char_length(clean_name) < 1 or char_length(clean_name) > 100 then
    raise exception 'workspace name must contain 1 to 100 characters';
  end if;
  insert into public.workspaces(name, created_by)
  values (clean_name, auth.uid())
  returning id into new_workspace_id;
  insert into public.workspace_members(workspace_id, user_id, role)
  values (new_workspace_id, auth.uid(), 'owner');
  return new_workspace_id;
end;
$$;

revoke all on function public.create_hesabyar_workspace(text) from public;
grant execute on function public.create_hesabyar_workspace(text) to authenticated;

create or replace function public.handle_new_hesabyar_user()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
declare
  new_workspace_id uuid;
  user_display_name text;
begin
  user_display_name := coalesce(
    nullif(trim(new.raw_user_meta_data->>'display_name'), ''),
    nullif(split_part(coalesce(new.email, ''), '@', 1), ''),
    'کاربر حساب‌یار'
  );
  insert into public.profiles(id, display_name)
  values (new.id, left(user_display_name, 80))
  on conflict (id) do nothing;

  insert into public.workspaces(name, created_by)
  values ('فضای مالی من', new.id)
  returning id into new_workspace_id;

  insert into public.workspace_members(workspace_id, user_id, role)
  values (new_workspace_id, new.id, 'owner');
  return new;
end;
$$;

drop trigger if exists on_auth_user_created_hesabyar on auth.users;
create trigger on_auth_user_created_hesabyar
  after insert on auth.users
  for each row execute procedure public.handle_new_hesabyar_user();

alter table public.profiles enable row level security;
alter table public.workspaces enable row level security;
alter table public.workspace_members enable row level security;
alter table public.encrypted_vaults enable row level security;

drop policy if exists "profile_select_own" on public.profiles;
create policy "profile_select_own" on public.profiles
  for select to authenticated using (id = (select auth.uid()));
drop policy if exists "profile_update_own" on public.profiles;
create policy "profile_update_own" on public.profiles
  for update to authenticated using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

drop policy if exists "workspace_read_member" on public.workspaces;
create policy "workspace_read_member" on public.workspaces
  for select to authenticated using (public.is_workspace_member(id));
drop policy if exists "workspace_update_admin" on public.workspaces;
create policy "workspace_update_admin" on public.workspaces
  for update to authenticated using (public.has_workspace_role(id, array['owner','admin']))
  with check (public.has_workspace_role(id, array['owner','admin']));

drop policy if exists "membership_read_self_or_admin" on public.workspace_members;
create policy "membership_read_self_or_admin" on public.workspace_members
  for select to authenticated using (
    user_id = (select auth.uid())
    or public.has_workspace_role(workspace_id, array['owner','admin'])
  );

drop policy if exists "vault_read_workspace_member" on public.encrypted_vaults;
create policy "vault_read_workspace_member" on public.encrypted_vaults
  for select to authenticated using (public.is_workspace_member(workspace_id));
drop policy if exists "vault_insert_workspace_editor" on public.encrypted_vaults;
create policy "vault_insert_workspace_editor" on public.encrypted_vaults
  for insert to authenticated with check (
    public.has_workspace_role(workspace_id, array['owner','admin','editor'])
    and updated_by = (select auth.uid())
  );
drop policy if exists "vault_update_workspace_editor" on public.encrypted_vaults;
create policy "vault_update_workspace_editor" on public.encrypted_vaults
  for update to authenticated
  using (public.has_workspace_role(workspace_id, array['owner','admin','editor']))
  with check (
    public.has_workspace_role(workspace_id, array['owner','admin','editor'])
    and updated_by = (select auth.uid())
  );

grant select on public.profiles to authenticated;
grant update (display_name, updated_at) on public.profiles to authenticated;
grant select on public.workspaces to authenticated;
grant update (name, updated_at) on public.workspaces to authenticated;
grant select on public.workspace_members to authenticated;
grant select, insert, update on public.encrypted_vaults to authenticated;

-- No anonymous access and no client-side delete of a workspace or encrypted vault.
revoke all on public.profiles, public.workspaces, public.workspace_members, public.encrypted_vaults from anon;

    and length(envelope->>'ciphertext') between 24 and 69905068
    ) is true
  )
);

create index if not exists workspace_members_user_id_idx on public.workspace_members(user_id);
create index if not exists workspaces_created_by_idx on public.workspaces(created_by);

create or replace function public.is_workspace_member(target_workspace uuid)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.workspace_members m
    where m.workspace_id = target_workspace and m.user_id = (select auth.uid())
  );
$$;

create or replace function public.has_workspace_role(target_workspace uuid, allowed_roles text[])
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.workspace_members m
    where m.workspace_id = target_workspace
      and m.user_id = (select auth.uid())
      and m.role = any(allowed_roles)
  );
$$;

revoke all on function public.is_workspace_member(uuid) from public;
revoke all on function public.has_workspace_role(uuid, text[]) from public;
grant execute on function public.is_workspace_member(uuid) to authenticated;
grant execute on function public.has_workspace_role(uuid, text[]) to authenticated;

create or replace function public.create_hesabyar_workspace(workspace_name text default 'فضای مالی من')
returns uuid
language plpgsql security definer
set search_path = ''
as $$
declare
  new_workspace_id uuid;
  clean_name text := trim(coalesce(workspace_name, 'فضای مالی من'));
begin
  if auth.uid() is null then
    raise exception 'authentication required';
  end if;
  if char_length(clean_name) < 1 or char_length(clean_name) > 100 then
    raise exception 'workspace name must contain 1 to 100 characters';
  end if;
  insert into public.workspaces(name, created_by)
  values (clean_name, auth.uid())
  returning id into new_workspace_id;
  insert into public.workspace_members(workspace_id, user_id, role)
  values (new_workspace_id, auth.uid(), 'owner');
  return new_workspace_id;
end;
$$;

revoke all on function public.create_hesabyar_workspace(text) from public;
grant execute on function public.create_hesabyar_workspace(text) to authenticated;

create or replace function public.handle_new_hesabyar_user()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
declare
  new_workspace_id uuid;
  user_display_name text;
begin
  user_display_name := coalesce(
    nullif(trim(new.raw_user_meta_data->>'display_name'), ''),
    nullif(split_part(coalesce(new.email, ''), '@', 1), ''),
    'کاربر حساب‌یار'
  );
  insert into public.profiles(id, display_name)
  values (new.id, left(user_display_name, 80))
  on conflict (id) do nothing;

  insert into public.workspaces(name, created_by)
  values ('فضای مالی من', new.id)
  returning id into new_workspace_id;

  insert into public.workspace_members(workspace_id, user_id, role)
  values (new_workspace_id, new.id, 'owner');
  return new;
end;
$$;

drop trigger if exists on_auth_user_created_hesabyar on auth.users;
create trigger on_auth_user_created_hesabyar
  after insert on auth.users
  for each row execute procedure public.handle_new_hesabyar_user();

alter table public.profiles enable row level security;
alter table public.workspaces enable row level security;
alter table public.workspace_members enable row level security;
alter table public.encrypted_vaults enable row level security;

drop policy if exists "profile_select_own" on public.profiles;
create policy "profile_select_own" on public.profiles
  for select to authenticated using (id = (select auth.uid()));
drop policy if exists "profile_update_own" on public.profiles;
create policy "profile_update_own" on public.profiles
  for update to authenticated using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

drop policy if exists "workspace_read_member" on public.workspaces;
create policy "workspace_read_member" on public.workspaces
  for select to authenticated using (public.is_workspace_member(id));
drop policy if exists "workspace_update_admin" on public.workspaces;
create policy "workspace_update_admin" on public.workspaces
  for update to authenticated using (public.has_workspace_role(id, array['owner','admin']))
  with check (public.has_workspace_role(id, array['owner','admin']));

drop policy if exists "membership_read_self_or_admin" on public.workspace_members;
create policy "membership_read_self_or_admin" on public.workspace_members
  for select to authenticated using (
    user_id = (select auth.uid())
    or public.has_workspace_role(workspace_id, array['owner','admin'])
  );

drop policy if exists "vault_read_workspace_member" on public.encrypted_vaults;
create policy "vault_read_workspace_member" on public.encrypted_vaults
  for select to authenticated using (public.is_workspace_member(workspace_id));
drop policy if exists "vault_insert_workspace_editor" on public.encrypted_vaults;
create policy "vault_insert_workspace_editor" on public.encrypted_vaults
  for insert to authenticated with check (
    public.has_workspace_role(workspace_id, array['owner','admin','editor'])
    and updated_by = (select auth.uid())
  );
drop policy if exists "vault_update_workspace_editor" on public.encrypted_vaults;
create policy "vault_update_workspace_editor" on public.encrypted_vaults
  for update to authenticated
  using (public.has_workspace_role(workspace_id, array['owner','admin','editor']))
  with check (
    public.has_workspace_role(workspace_id, array['owner','admin','editor'])
    and updated_by = (select auth.uid())
  );

grant select on public.profiles to authenticated;
grant update (display_name, updated_at) on public.profiles to authenticated;
grant select on public.workspaces to authenticated;
grant update (name, updated_at) on public.workspaces to authenticated;
grant select on public.workspace_members to authenticated;
grant select, insert, update on public.encrypted_vaults to authenticated;

-- No anonymous access and no client-side delete of a workspace or encrypted vault.
revoke all on public.profiles, public.workspaces, public.workspace_members, public.encrypted_vaults from anon;

    and length(envelope->>'iv') between 16 and 20
    and length(envelope->>'ciphertext') between 24 and 69905068
    ) is true
  )
);

create index if not exists workspace_members_user_id_idx on public.workspace_members(user_id);
create index if not exists workspaces_created_by_idx on public.workspaces(created_by);

create or replace function public.is_workspace_member(target_workspace uuid)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.workspace_members m
    where m.workspace_id = target_workspace and m.user_id = (select auth.uid())
  );
$$;

create or replace function public.has_workspace_role(target_workspace uuid, allowed_roles text[])
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.workspace_members m
    where m.workspace_id = target_workspace
      and m.user_id = (select auth.uid())
      and m.role = any(allowed_roles)
  );
$$;

revoke all on function public.is_workspace_member(uuid) from public;
revoke all on function public.has_workspace_role(uuid, text[]) from public;
grant execute on function public.is_workspace_member(uuid) to authenticated;
grant execute on function public.has_workspace_role(uuid, text[]) to authenticated;

create or replace function public.create_hesabyar_workspace(workspace_name text default 'فضای مالی من')
returns uuid
language plpgsql security definer
set search_path = ''
as $$
declare
  new_workspace_id uuid;
  clean_name text := trim(coalesce(workspace_name, 'فضای مالی من'));
begin
  if auth.uid() is null then
    raise exception 'authentication required';
  end if;
  if char_length(clean_name) < 1 or char_length(clean_name) > 100 then
    raise exception 'workspace name must contain 1 to 100 characters';
  end if;
  insert into public.workspaces(name, created_by)
  values (clean_name, auth.uid())
  returning id into new_workspace_id;
  insert into public.workspace_members(workspace_id, user_id, role)
  values (new_workspace_id, auth.uid(), 'owner');
  return new_workspace_id;
end;
$$;

revoke all on function public.create_hesabyar_workspace(text) from public;
grant execute on function public.create_hesabyar_workspace(text) to authenticated;

create or replace function public.handle_new_hesabyar_user()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
declare
  new_workspace_id uuid;
  user_display_name text;
begin
  user_display_name := coalesce(
    nullif(trim(new.raw_user_meta_data->>'display_name'), ''),
    nullif(split_part(coalesce(new.email, ''), '@', 1), ''),
    'کاربر حساب‌یار'
  );
  insert into public.profiles(id, display_name)
  values (new.id, left(user_display_name, 80))
  on conflict (id) do nothing;

  insert into public.workspaces(name, created_by)
  values ('فضای مالی من', new.id)
  returning id into new_workspace_id;

  insert into public.workspace_members(workspace_id, user_id, role)
  values (new_workspace_id, new.id, 'owner');
  return new;
end;
$$;

drop trigger if exists on_auth_user_created_hesabyar on auth.users;
create trigger on_auth_user_created_hesabyar
  after insert on auth.users
  for each row execute procedure public.handle_new_hesabyar_user();

alter table public.profiles enable row level security;
alter table public.workspaces enable row level security;
alter table public.workspace_members enable row level security;
alter table public.encrypted_vaults enable row level security;

drop policy if exists "profile_select_own" on public.profiles;
create policy "profile_select_own" on public.profiles
  for select to authenticated using (id = (select auth.uid()));
drop policy if exists "profile_update_own" on public.profiles;
create policy "profile_update_own" on public.profiles
  for update to authenticated using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

drop policy if exists "workspace_read_member" on public.workspaces;
create policy "workspace_read_member" on public.workspaces
  for select to authenticated using (public.is_workspace_member(id));
drop policy if exists "workspace_update_admin" on public.workspaces;
create policy "workspace_update_admin" on public.workspaces
  for update to authenticated using (public.has_workspace_role(id, array['owner','admin']))
  with check (public.has_workspace_role(id, array['owner','admin']));

drop policy if exists "membership_read_self_or_admin" on public.workspace_members;
create policy "membership_read_self_or_admin" on public.workspace_members
  for select to authenticated using (
    user_id = (select auth.uid())
    or public.has_workspace_role(workspace_id, array['owner','admin'])
  );

drop policy if exists "vault_read_workspace_member" on public.encrypted_vaults;
create policy "vault_read_workspace_member" on public.encrypted_vaults
  for select to authenticated using (public.is_workspace_member(workspace_id));
drop policy if exists "vault_insert_workspace_editor" on public.encrypted_vaults;
create policy "vault_insert_workspace_editor" on public.encrypted_vaults
  for insert to authenticated with check (
    public.has_workspace_role(workspace_id, array['owner','admin','editor'])
    and updated_by = (select auth.uid())
  );
drop policy if exists "vault_update_workspace_editor" on public.encrypted_vaults;
create policy "vault_update_workspace_editor" on public.encrypted_vaults
  for update to authenticated
  using (public.has_workspace_role(workspace_id, array['owner','admin','editor']))
  with check (
    public.has_workspace_role(workspace_id, array['owner','admin','editor'])
    and updated_by = (select auth.uid())
  );

grant select on public.profiles to authenticated;
grant update (display_name, updated_at) on public.profiles to authenticated;
grant select on public.workspaces to authenticated;
grant update (name, updated_at) on public.workspaces to authenticated;
grant select on public.workspace_members to authenticated;
grant select, insert, update on public.encrypted_vaults to authenticated;

-- No anonymous access and no client-side delete of a workspace or encrypted vault.
revoke all on public.profiles, public.workspaces, public.workspace_members, public.encrypted_vaults from anon;
