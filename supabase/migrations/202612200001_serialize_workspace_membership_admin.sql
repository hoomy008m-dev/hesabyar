-- Serialize membership administration with row locks so concurrent role changes
-- and removals cannot authorize against a stale membership row.
create or replace function public.set_hesabyar_member_role(target_workspace uuid,target_user uuid,new_role text)
returns boolean language plpgsql security definer set search_path=''
as $$
declare actor_role text; target_role text;
begin
 select role into actor_role
 from public.workspace_members
 where workspace_id=target_workspace and user_id=auth.uid()
 for update;

 select role into target_role
 from public.workspace_members
 where workspace_id=target_workspace and user_id=target_user
 for update;

 if target_role is null then raise exception 'عضو پیدا نشد'; end if;
 if new_role is null or new_role not in ('admin','editor','viewer') then raise exception 'نقش جدید معتبر نیست'; end if;

 if actor_role='owner' then
   if target_role='owner' then raise exception 'تغییر نقش مالک اصلی مجاز نیست'; end if;
 elsif actor_role='admin' then
   if target_role not in ('editor','viewer') or new_role not in ('editor','viewer') then
     raise exception 'مدیر فقط می‌تواند نقش ویرایشگر یا مشاهده‌گر را مدیریت کند';
   end if;
 else
   raise exception 'اجازه تغییر نقش را نداری';
 end if;

 update public.workspace_members
 set role=new_role
 where workspace_id=target_workspace and user_id=target_user;
 return true;
end $$;

create or replace function public.remove_hesabyar_member(target_workspace uuid,target_user uuid)
returns boolean language plpgsql security definer set search_path=''
as $$
declare actor_role text; target_role text;
begin
 select role into actor_role
 from public.workspace_members
 where workspace_id=target_workspace and user_id=auth.uid()
 for update;

 select role into target_role
 from public.workspace_members
 where workspace_id=target_workspace and user_id=target_user
 for update;

 if target_role is null then return false; end if;
 if target_role='owner' then raise exception 'حذف مالک اصلی مجاز نیست'; end if;

 if actor_role='owner' or (actor_role='admin' and target_role in ('editor','viewer')) then
   delete from public.workspace_members
   where workspace_id=target_workspace and user_id=target_user;
   return true;
 end if;

 raise exception 'اجازه حذف این عضو را نداری';
end $$;

revoke all on function public.set_hesabyar_member_role(uuid,uuid,text) from public;
revoke all on function public.remove_hesabyar_member(uuid,uuid) from public;
grant execute on function public.set_hesabyar_member_role(uuid,uuid,text) to authenticated;
grant execute on function public.remove_hesabyar_member(uuid,uuid) to authenticated;


-- Serialize encrypted-vault writes with membership revocation and role changes.
-- FOR SHARE conflicts with UPDATE/DELETE of the membership row, so a write
-- either completes before a revocation/demotion or observes the new role.
create or replace function public.guard_hesabyar_vault_membership()
returns trigger language plpgsql security definer set search_path=''
as $$
declare member_role text;
begin
 select role into member_role
 from public.workspace_members
 where workspace_id=new.workspace_id and user_id=(select auth.uid())
 for share;

 if member_role is null or member_role not in ('owner','admin','editor') then
   raise exception 'عضویت یا سطح دسترسی این حساب برای تغییر نسخه ابری معتبر نیست';
 end if;
 if new.updated_by is distinct from (select auth.uid()) then
   raise exception 'ثبت‌کننده نسخه ابری با حساب واردشده مطابقت ندارد';
 end if;
 return new;
end $$;

revoke all on function public.guard_hesabyar_vault_membership() from public;
drop trigger if exists guard_hesabyar_vault_membership on public.encrypted_vaults;
create trigger guard_hesabyar_vault_membership
before insert or update on public.encrypted_vaults
for each row execute function public.guard_hesabyar_vault_membership();
