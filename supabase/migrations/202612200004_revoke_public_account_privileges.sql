-- Remove any inherited PUBLIC privileges as well as role-specific grants.
-- Column-level authenticated grants from the preceding migration remain intact.
revoke all on table
  public.profiles,
  public.workspaces,
  public.workspace_members,
  public.encrypted_vaults,
  public.workspace_invitations
from public;

-- This function is trigger-only. Explicitly remove its default PUBLIC EXECUTE
-- privilege so future privilege changes cannot expose it as an RPC surface.
revoke all on function public.handle_new_hesabyar_user() from public;
