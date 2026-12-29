-- Tenant isolation test: runs after all migrations on plain Postgres with the stubs in 00_supabase_stub.sql.
-- Every check raises an exception on failure; psql is run with ON_ERROR_STOP so CI turns red.
create schema if not exists rls_test;
grant usage on schema rls_test to anon, authenticated;
-- RLS may reject writes by affecting zero rows or by raising an expected authorization/
-- constraint exception. Do not swallow syntax, missing-object, or other unexpected SQL errors:
-- those must fail the test instead of being mistaken for a successful denial.
create or replace function rls_test.denied(q text) returns boolean language plpgsql as $$
declare n bigint;
begin
  execute q;
  get diagnostics n = row_count;
  return n = 0;
exception
  when raise_exception then
    if sqlerrm in ('اجازه دعوت عضو را نداری', 'اجازه تغییر نقش را نداری', 'اجازه حذف عضو را نداری', 'حذف مالک اصلی مجاز نیست', 'authentication required') then return true; end if;
    raise;
  when insufficient_privilege
    or check_violation
    or foreign_key_violation
    or unique_violation
    or invalid_parameter_value
  then return true;
end $$;
create or replace function rls_test.allowed(q text) returns boolean language plpgsql as $$
declare n bigint;
begin
  execute q;
  get diagnostics n = row_count;
  return n > 0;
exception
  when raise_exception then
    if sqlerrm in ('اجازه دعوت عضو را نداری', 'اجازه تغییر نقش را نداری', 'اجازه حذف عضو را نداری', 'حذف مالک اصلی مجاز نیست') then return false; end if;
    raise;
  when insufficient_privilege
    or check_violation
    or foreign_key_violation
    or unique_violation
    or invalid_parameter_value
  then return false;
end $$;
create or replace function rls_test.as_user(uid uuid) returns void language plpgsql as $$
begin perform set_config('request.jwt.claim.sub', coalesce(uid::text, ''), false); perform set_config('request.jwt.claim.role', case when uid is null then 'anon' else 'authenticated' end, false); end $$;
grant execute on all functions in schema rls_test to anon, authenticated;

create or replace function rls_test.envelope() returns jsonb language sql as $$
select jsonb_build_object('format','hesabyar-vault','version','1','algorithm','AES-256-GCM','kdf','PBKDF2-SHA-256','iterations',250000,'salt','AAAAAAAAAAAAAAAAAAAAAA==','iv','AAAAAAAAAAAAAAAA','ciphertext','AAAAAAAAAAAAAAAAAAAAAAAA') $$;

do $$
declare
  a uuid := gen_random_uuid(); b uuid := gen_random_uuid(); c uuid := gen_random_uuid();
  wa uuid; wb uuid; ok boolean;
begin
  insert into auth.users(id,email) values (a,'a@example.com'),(b,'b@example.com'),(c,'c@example.com');
  select workspace_id into wa from public.workspace_members where user_id=a and role='owner';
  select workspace_id into wb from public.workspace_members where user_id=b and role='owner';
  assert wa is not null and wb is not null and wa<>wb, 'signup must create one private workspace per user';

  -- owner A stores a vault in own workspace
  perform rls_test.as_user(a); set local role authenticated;
  assert rls_test.allowed(format('insert into public.encrypted_vaults(workspace_id,envelope,updated_by) values (%L,%L,%L) returning 1', wa, rls_test.envelope(), a)), 'owner must be able to create own vault';
  assert not rls_test.allowed(format('insert into public.encrypted_vaults(workspace_id,envelope,updated_by) values (%L,%L,%L) returning 1', wa, rls_test.envelope()||'{"extra":1}'::jsonb, a)), 'malformed envelope must be rejected';
  reset role;
  insert into public.encrypted_vaults(workspace_id,envelope,updated_by) values (wb, rls_test.envelope(), b);

  -- B cannot see or touch A
  perform rls_test.as_user(b); set local role authenticated;
  assert (select count(*) from public.workspaces)=1, 'B sees only own workspace';
  assert (select count(*) from public.workspaces where id=wa)=0, 'B must not read A workspace';
  assert (select count(*) from public.encrypted_vaults where workspace_id=wa)=0, 'B must not read A vault';
  assert (select count(*) from public.workspace_members where workspace_id=wa)=0, 'B must not read A members';
  assert (select count(*) from public.profiles where id=a)=0, 'B must not read A profile';
  assert rls_test.denied(format('update public.encrypted_vaults set revision=revision+1, updated_by=%L where workspace_id=%L', b, wa)), 'B must not update A vault';
  assert rls_test.denied(format('delete from public.encrypted_vaults where workspace_id=%L', wa)), 'B must not delete A vault';
  assert rls_test.denied(format('insert into public.encrypted_vaults(workspace_id,envelope,updated_by) values (%L,%L,%L)', wa, rls_test.envelope(), b)), 'B must not insert into A workspace';
  assert rls_test.denied(format('update public.workspaces set name=%L where id=%L', 'hacked', wa)), 'B must not rename A workspace';
  assert rls_test.denied(format('insert into public.workspace_members(workspace_id,user_id,role) values (%L,%L,%L)', wa, b, 'owner')), 'B must not add self to A workspace';
  assert rls_test.denied(format('update public.workspace_members set role=%L where user_id=%L', 'owner', a)), 'B must not escalate roles in A workspace';
  assert rls_test.denied(format('select public.create_hesabyar_invitation(%L,%L,%L)', wa, 'x@example.com', 'owner')), 'B must not invite into A workspace';
  assert rls_test.denied(format('select public.set_hesabyar_member_role(%L,%L,%L)', wa, a, 'viewer')), 'B must not change roles in A workspace';
  assert rls_test.denied(format('select public.remove_hesabyar_member(%L,%L)', wa, a)), 'B must not remove A';
  reset role;
  assert (select name from public.workspaces where id=wa) <> 'hacked', 'A workspace name unchanged';

  -- viewer / editor separation inside one workspace
  insert into public.workspace_members(workspace_id,user_id,role) values (wa,b,'viewer'),(wa,c,'editor');
  perform rls_test.as_user(b); set local role authenticated;
  assert (select count(*) from public.encrypted_vaults where workspace_id=wa)=1, 'viewer can read vault';
  assert rls_test.denied(format('update public.encrypted_vaults set revision=revision+1, updated_by=%L where workspace_id=%L', b, wa)), 'viewer must not write vault';
  assert rls_test.denied(format('update public.workspaces set name=%L where id=%L', 'x', wa)), 'viewer must not rename workspace';
  reset role;
  perform rls_test.as_user(c); set local role authenticated;
  assert rls_test.allowed(format('update public.encrypted_vaults set revision=revision+1, updated_by=%L where workspace_id=%L returning 1', c, wa)), 'editor can write vault';
  assert rls_test.denied(format('update public.workspaces set name=%L where id=%L', 'x', wa)), 'editor must not rename workspace';
  assert rls_test.denied(format('update public.encrypted_vaults set revision=revision+1, updated_by=%L where workspace_id=%L', a, wa)), 'editor cannot forge updated_by';
  reset role;

  -- anonymous users get nothing
  perform rls_test.as_user(null); set local role anon;
  assert rls_test.denied('select 1 from public.encrypted_vaults'), 'anon must not read vaults';
  assert rls_test.denied('select 1 from public.workspaces'), 'anon must not read workspaces';
  assert rls_test.denied('select 1 from public.workspace_members'), 'anon must not read members';
  assert rls_test.denied(format('insert into public.workspaces(name,created_by) values (%L,%L)', 'x', a)), 'anon must not create workspaces';
  assert rls_test.denied('select public.create_hesabyar_workspace(''x'')'), 'anon must not call workspace RPC';
  reset role;
  raise notice 'tenant isolation: all checks passed';
end $$;

drop schema rls_test cascade;
