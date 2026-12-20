-- Serialize invitation administration with concurrent membership role changes.
-- Lock the acting membership before touching invitation rows so demotion/removal
-- and invitation creation/revocation have a consistent lock order.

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
 select m.role into actor_role
 from public.workspace_members m
 where m.workspace_id=target_workspace and m.user_id=auth.uid()
 for share;
 if actor_role is null or actor_role not in ('owner','admin') then raise exception 'اجازه دعوت عضو را نداری'; end if;
 if clean_email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' then raise exception 'ایمیل معتبر نیست'; end if;
 if invite_role is null or invite_role not in ('editor','viewer','admin') then raise exception 'نقش انتخابی معتبر نیست'; end if;
 if actor_role='admin' and invite_role='admin' then raise exception 'فقط مالک می‌تواند مدیر جدید دعوت کند'; end if;
 if exists(select 1 from public.workspace_members m join auth.users u on u.id=m.user_id where m.workspace_id=target_workspace and lower(u.email)=clean_email) then raise exception 'این ایمیل از قبل عضو این فضاست'; end if;
 update public.workspace_invitations set revoked_at=now()
 where workspace_id=target_workspace and lower(email)=clean_email and accepted_at is null and revoked_at is null;
 insert into public.workspace_invitations(workspace_id,email,role,token_hash,invited_by,expires_at)
 values(target_workspace,clean_email,invite_role,encode(public.hesabyar_pgcrypto_digest(raw_token,'sha256'),'hex'),auth.uid(),expiry)
 returning id into new_id;
 return query select new_id,raw_token,clean_email,expiry;
end $$;

create or replace function public.revoke_hesabyar_invitation(target_invitation uuid)
returns boolean language plpgsql security definer set search_path=''
as $$
declare inv public.workspace_invitations%rowtype; actor_role text; invitation_workspace uuid;
begin
 if auth.uid() is null then raise exception 'authentication required'; end if;
 select workspace_id into invitation_workspace
 from public.workspace_invitations where id=target_invitation;
 if not found then return false; end if;
 select m.role into actor_role
 from public.workspace_members m
 where m.workspace_id=invitation_workspace and m.user_id=auth.uid()
 for share;
 if actor_role is null or actor_role not in ('owner','admin') then raise exception 'اجازه لغو دعوت را نداری'; end if;
 select * into inv from public.workspace_invitations where id=target_invitation for update;
 if not found then return false; end if;
 if inv.workspace_id is distinct from invitation_workspace then raise exception 'فضای دعوت‌نامه تغییر کرده است؛ دوباره تلاش کن'; end if;
 if actor_role='admin' and inv.role='admin' then raise exception 'مدیر نمی‌تواند دعوت مدیر را لغو کند'; end if;
 update public.workspace_invitations set revoked_at=now()
 where id=inv.id and accepted_at is null and revoked_at is null;
 return true;
end $$;

revoke all on function public.create_hesabyar_invitation(uuid,text,text) from public;
revoke all on function public.revoke_hesabyar_invitation(uuid) from public;
grant execute on function public.create_hesabyar_invitation(uuid,text,text) to authenticated;
grant execute on function public.revoke_hesabyar_invitation(uuid) to authenticated;
