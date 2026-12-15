-- Keep compare-and-swap revisions monotonic and prevent moving a vault
-- between workspaces through a client-side UPDATE.
create or replace function public.guard_hesabyar_vault_revision()
returns trigger
language plpgsql
set search_path=''
as $$
begin
  if tg_op = 'INSERT' then
    if new.revision is distinct from 1 then
      raise exception 'encrypted vault must start at revision 1';
    end if;
  else
    if new.workspace_id is distinct from old.workspace_id then
      raise exception 'encrypted vault workspace cannot be changed';
    end if;
    if new.revision is distinct from old.revision + 1 then
      raise exception 'encrypted vault revision must increase by exactly one';
    end if;
  end if;
  return new;
end;
$$;

revoke all on function public.guard_hesabyar_vault_revision() from public;

drop trigger if exists guard_hesabyar_vault_revision on public.encrypted_vaults;
create trigger guard_hesabyar_vault_revision
before insert or update on public.encrypted_vaults
for each row execute function public.guard_hesabyar_vault_revision();

-- The client may insert a vault for a workspace, but cannot move it later.
-- Restrict UPDATE to the exact columns used by the revisioned sync protocol.
revoke insert, update on public.encrypted_vaults from authenticated;
grant insert (workspace_id, envelope, revision, updated_by)
  on public.encrypted_vaults to authenticated;
grant update (envelope, revision, updated_by, updated_at)
  on public.encrypted_vaults to authenticated;
