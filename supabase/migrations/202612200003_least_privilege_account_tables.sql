-- Enforce least-privilege table grants explicitly, independent of Supabase
-- project default privileges or grants left by earlier schema revisions.
-- RLS remains the row-level boundary; these grants narrow the columns exposed
-- through PostgREST and prevent accidental table-level privilege inheritance.

revoke all on table
  public.profiles,
  public.workspaces,
  public.workspace_members,
  public.encrypted_vaults,
  public.workspace_invitations
from anon, authenticated;

-- Profiles: users may read their own identity/display name and update only
-- the editable profile fields.
grant select (id, display_name) on public.profiles to authenticated;
grant update (display_name, updated_at) on public.profiles to authenticated;

-- Workspace metadata: the client lists these fields and may rename a workspace.
grant select (id, name, created_at) on public.workspaces to authenticated;
grant update (name, updated_at) on public.workspaces to authenticated;

-- Membership rows are read-only through PostgREST. All membership mutations
-- must go through the SECURITY DEFINER RPCs with their explicit lock checks.
grant select (workspace_id, user_id, role, created_at)
  on public.workspace_members to authenticated;

-- Only encrypted envelopes are exposed. Clients cannot delete a vault, change
-- its workspace key, or modify fields outside the revisioned sync protocol.
grant select (workspace_id, envelope, revision, updated_at)
  on public.encrypted_vaults to authenticated;
grant insert (workspace_id, envelope, revision, updated_by)
  on public.encrypted_vaults to authenticated;
grant update (envelope, revision, updated_by, updated_at)
  on public.encrypted_vaults to authenticated;

-- Invitation token hashes and inviter identifiers are never returned by the
-- admin listing endpoint. Creation/revocation/acceptance remain RPC-only.
grant select (id, workspace_id, email, role, created_at, expires_at, accepted_at, revoked_at)
  on public.workspace_invitations to authenticated;
