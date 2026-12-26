-- Industry identity belongs to each workspace (tenant), never to the user profile.
-- Existing workspaces retain a null industry key so any previously saved local panel profile remains intact.
alter table public.workspaces
  add column if not exists industry_key text;

-- Preserve any existing local industry profile. New workspaces default to general.
alter table public.workspaces alter column industry_key set default 'general';

alter table public.workspaces
  drop constraint if exists workspaces_industry_key_check;

alter table public.workspaces
  add constraint workspaces_industry_key_check
  check (industry_key in (
    'general',
    'restaurant',
    'retail',
    'manufacturing',
    'services',
    'clinic',
    'education'
  ));

-- Preserve the existing one-argument RPC for older clients. New clients may
-- create a workspace with its industry in the same transaction.
create or replace function public.create_hesabyar_workspace(
  workspace_name text,
  workspace_industry text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  new_workspace_id uuid;
  clean_name text := trim(coalesce(workspace_name, 'فضای مالی من'));
  clean_industry text := lower(trim(coalesce(workspace_industry, '')));
begin
  if auth.uid() is null then
    raise exception 'authentication required';
  end if;

  if char_length(clean_name) < 1 or char_length(clean_name) > 100 then
    raise exception 'workspace name must contain 1 to 100 characters';
  end if;

  if clean_industry not in (
    'general', 'restaurant', 'retail', 'manufacturing',
    'services', 'clinic', 'education'
  ) then
    raise exception 'unsupported workspace industry';
  end if;

  insert into public.workspaces(name, created_by, industry_key)
  values (clean_name, auth.uid(), clean_industry)
  returning id into new_workspace_id;

  insert into public.workspace_members(workspace_id, user_id, role)
  values (new_workspace_id, auth.uid(), 'owner');

  return new_workspace_id;
end;
$$;

revoke all on function public.create_hesabyar_workspace(text, text) from public;
grant execute on function public.create_hesabyar_workspace(text, text) to authenticated;

-- The industry is visible to workspace members; only owners/admins may change it.
grant select (industry_key) on public.workspaces to authenticated;
grant update (industry_key) on public.workspaces to authenticated;
