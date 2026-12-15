-- Secure workspace invitations and membership administration.

-- Resolve pgcrypto from its installed extension schema instead of assuming that
-- CREATE EXTENSION IF NOT EXISTS moved an already-installed extension.
create or replace function public.hesabyar_pgcrypto_random_bytes(byte_count integer)
returns bytea
language plpgsql
security definer
set search_path = ''
as $hesabyar$
declare
  crypto_schema text;
  result bytea;
begin
  if byte_count is null or byte_count < 1 or byte_count > 1024 then
    raise exception 'invalid random byte count';
  end if;
  select n.nspname into crypto_schema
  from pg_catalog.pg_extension e
  join pg_catalog.pg_namespace n on n.oid = e.extnamespace
  where e.extname = 'pgcrypto';
  if crypto_schema is null then
    raise exception 'pgcrypto extension is not installed';
  end if;
  execute pg_catalog.format('select %I.gen_random_bytes($1)', crypto_schema)
    into result using byte_count;
  return result;
end;
$hesabyar$;

create or replace function public.hesabyar_pgcrypto_digest(data text, algorithm text)
returns bytea
language plpgsql
security definer
set search_path = ''
as $hesabyar$
declare
  crypto_schema text;
  result bytea;
begin
  if algorithm is distinct from 'sha256' then
    raise exception 'unsupported digest algorithm';
  end if;
  select n.nspname into crypto_schema
  from pg_catalog.pg_extension e
  join pg_catalog.pg_namespace n on n.oid = e.extnamespace
  where e.extname = 'pgcrypto';
  if crypto_schema is null then
    raise exception 'pgcrypto extension is not installed';
  end if;
  execute pg_catalog.format('select %I.digest($1, $2)', crypto_schema)
    into result using data, algorithm;
  return result;
end;
$hesabyar$;

revoke all on function public.hesabyar_pgcrypto_random_bytes(integer) from public, anon, authenticated;
revoke all on function public.hesabyar_pgcrypto_digest(text, text) from public, anon, authenticated;

create table if not exists public.workspace_invitations (
 id uuid primary key default gen_random_uuid(),
 workspace_id uuid not null references public.workspaces(id) on delete cascade,
 email text not null,
 role text not null check (role in ('admin','editor','viewer')),
 token_hash text not null unique,
 invited_by uuid not null references auth.users(id) on delete restrict,
 created_at timestamptz not null default now(),
 expires_at timestamptz not null,
 accepted_at timestamptz,
 revoked_at timestamptz,
 check (expires_at > created_at)
);
create index if not exists workspace_invitations_workspace_idx on public.workspace_invitations(workspace_id,created_at desc);
create unique index if not exists workspace_invitations_one_pending_email_idx on public.workspace_invitations(workspace_id,lower(email)) where accepted_at is null and revoked_at is null;
alter table public.workspace_invitations enable row level security;
revoke all on public.workspace_invitations from anon, authenticated;
grant select on public.workspace_invitations to authenticated;
drop policy if exists workspace_invitation_admin_read on public.workspace_invitations;
create policy workspace_invitation_admin_read on public.workspace_invitations
 for select to authenticated using (public.has_workspace_role(workspace_id,array['owner','admin']));

create or replace function public.create_hesabyar_invitation(target_workspace uuid, invite_email text, invite_role text default 'viewer')
returns table(invitation_id uuid, invitation_token text, invitation_email text, invitation_expires_at timestamptz)
language plpgsql security definer set search_path=''
as $$
declare
 actor_role text;
 clean_email text := lower(trim(coalesce(invite_email,'')));
 raw_token text := encode(public.hesabyar_pgcrypto_random_bytes(32),'hex');
 new_id uuid;
 expiry timestamptz := now()+interval '7 days';
begin
 if auth.uid() is null then raise exception 'authentication required'; end if;
 select m.role into actor_role from public.workspace_members m where m.workspace_id=target_workspace and m.user_id=auth.uid();
 if actor_role is null or actor_role not in ('owner','admin') then raise exception 'اجازه دعوت عضو را نداری'; end if;
 if clean_email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' then raise exception 'ایمیل معتبر نیست'; end if;
 if invite_role is null or invite_role not in ('editor','viewer','admin') then raise exception 'نقش انتخابی معتبر نیست'; end if;
 if actor_role='admin' and invite_role='admin' then raise exception 'فقط مالک می‌تواند مدیر جدید دعوت کند'; end if;
 if exists(select 1 from public.workspace_members m join auth.users u on u.id=m.user_id where m.workspace_id=target_workspace and lower(u.email)=clean_email) then raise exception 'این ایمیل از قبل عضو این فضاست'; end if;
 update public.workspace_invitations set revoked_at=now() where workspace_id=target_workspace and lower(email)=clean_email and accepted_at is null and revoked_at is null;
 insert into public.workspace_invitations(workspace_id,email,role,token_hash,invited_by,expires_at)
 values(target_workspace,clean_email,invite_role,encode(public.hesabyar_pgcrypto_digest(raw_token,'sha256'),'hex'),auth.uid(),expiry)
 returning id into new_id;
 return query select new_id,raw_token,clean_email,expiry;
end $$;

create or replace function public.accept_hesabyar_invitation(invitation_token text)
returns uuid language plpgsql security definer set search_path=''
as $$
declare inv public.workspace_invitations%rowtype; caller_email text;
begin
 if auth.uid() is null then raise exception 'authentication required'; end if;
 caller_email:=lower(coalesce(auth.jwt()->>'email',''));
 select * into inv from public.workspace_invitations i
 where i.token_hash=encode(public.hesabyar_pgcrypto_digest(coalesce(invitation_token,''),'sha256'),'hex')
 for update;
 if not found or inv.revoked_at is not null or inv.accepted_at is not null or inv.expires_at<=now() then raise exception 'دعوت‌نامه نامعتبر، منقضی یا قبلاً استفاده شده است'; end if;
 if caller_email='' or caller_email<>lower(inv.email) or not exists(select 1 from auth.users u where u.id=auth.uid() and u.email_confirmed_at is not null and lower(u.email)=caller_email) then raise exception 'برای پذیرش دعوت باید با همان ایمیل تأییدشده وارد شوی'; end if;
 insert into public.workspace_members(workspace_id,user_id,role) values(inv.workspace_id,auth.uid(),inv.role)
 on conflict(workspace_id,user_id) do nothing;
 if not found then raise exception 'عضویت از قبل وجود دارد'; end if;
 update public.workspace_invitations set accepted_at=now() where id=inv.id;
 return inv.workspace_id;
end $$;

create or replace function public.set_hesabyar_member_role(target_workspace uuid,target_user uuid,new_role text)
returns boolean language plpgsql security definer set search_path=''
as $$
declare actor_role text; target_role text; owner_count integer;
begin
 select role into actor_role from public.workspace_members where workspace_id=target_workspace and user_id=auth.uid();
 select role into target_role from public.workspace_members where workspace_id=target_workspace and user_id=target_user for update;
 if target_role is null then raise exception 'عضو پیدا نشد'; end if;
 if new_role is null or new_role not in ('admin','editor','viewer') then raise exception 'نقش جدید معتبر نیست'; end if;
 if actor_role='owner' then
   if target_role='owner' then raise exception 'تغییر نقش مالک اصلی مجاز نیست'; end if;
 elsif actor_role='admin' then
   if target_role not in ('editor','viewer') or new_role not in ('editor','viewer') then raise exception 'مدیر فقط می‌تواند نقش ویرایشگر یا مشاهده‌گر را مدیریت کند'; end if;
 else raise exception 'اجازه تغییر نقش را نداری';
 end if;
 update public.workspace_members set role=new_role where workspace_id=target_workspace and user_id=target_user;
 return true;
end $$;

create or replace function public.remove_hesabyar_member(target_workspace uuid,target_user uuid)
returns boolean language plpgsql security definer set search_path=''
as $$
declare actor_role text; target_role text;
begin
 select role into actor_role from public.workspace_members where workspace_id=target_workspace and user_id=auth.uid();
 select role into target_role from public.workspace_members where workspace_id=target_workspace and user_id=target_user;
 if target_role is null then return false; end if;
 if target_role='owner' then raise exception 'حذف مالک اصلی مجاز نیست'; end if;
 if actor_role='owner' or (actor_role='admin' and target_role in ('editor','viewer')) then
   delete from public.workspace_members where workspace_id=target_workspace and user_id=target_user;
   return true;
 end if;
 raise exception 'اجازه حذف این عضو را نداری';
end $$;

create or replace function public.revoke_hesabyar_invitation(target_invitation uuid)
returns boolean language plpgsql security definer set search_path=''
as $$
declare inv public.workspace_invitations%rowtype; actor_role text;
begin
 select * into inv from public.workspace_invitations where id=target_invitation for update;
 if not found then return false; end if;
 select role into actor_role from public.workspace_members where workspace_id=inv.workspace_id and user_id=auth.uid();
 if actor_role is null or actor_role not in ('owner','admin') then raise exception 'اجازه لغو دعوت را نداری'; end if;
 if actor_role='admin' and exists(select 1 from public.workspace_invitations where id=target_invitation and role='admin') then raise exception 'مدیر نمی‌تواند دعوت مدیر را لغو کند'; end if;
 update public.workspace_invitations set revoked_at=now() where id=target_invitation and accepted_at is null and revoked_at is null;
 return true;
end $$;

revoke all on function public.create_hesabyar_invitation(uuid,text,text) from public;
revoke all on function public.accept_hesabyar_invitation(text) from public;
revoke all on function public.set_hesabyar_member_role(uuid,uuid,text) from public;
revoke all on function public.remove_hesabyar_member(uuid,uuid) from public;
revoke all on function public.revoke_hesabyar_invitation(uuid) from public;
grant execute on function public.create_hesabyar_invitation(uuid,text,text) to authenticated;
grant execute on function public.accept_hesabyar_invitation(text) to authenticated;
grant execute on function public.set_hesabyar_member_role(uuid,uuid,text) to authenticated;
grant execute on function public.remove_hesabyar_member(uuid,uuid) to authenticated;
grant execute on function public.revoke_hesabyar_invitation(uuid) to authenticated;
