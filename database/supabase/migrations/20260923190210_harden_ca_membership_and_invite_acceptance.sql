
drop policy if exists workspace_members_insert on public.workspace_members;
drop policy if exists workspace_members_update on public.workspace_members;
create policy workspace_members_owner_insert on public.workspace_members
for insert to authenticated
with check (
  user_id=(select auth.uid())
  and exists (
    select 1 from public.workspaces w
    where w.id=workspace_members.workspace_id
      and w.owner_id=(select auth.uid())
  )
);
create policy workspace_members_manager_update on public.workspace_members
for update to authenticated
using ((select public.is_ca_workspace_manager(workspace_id)))
with check (
  (select public.is_ca_workspace_manager(workspace_id))
  and (
    role='user'
    or user_id=(select auth.uid())
    or exists (
      select 1 from public.workspaces w
      where w.id=workspace_members.workspace_id and w.owner_id=user_id
    )
  )
);

create or replace function public.accept_ca_invitation(p_token_hash text)
returns uuid
language plpgsql
security definer
set search_path=public
as $$
declare
  v_inv public.workspace_invites%rowtype;
  v_email text;
  v_workspace_type text;
begin
  if (select auth.uid()) is null then raise exception 'authentication_required'; end if;
  select email into v_email from auth.users where id=(select auth.uid());

  select * into v_inv
  from public.workspace_invites
  where token_hash=p_token_hash
  for update;

  if not found then raise exception 'invitation_invalid'; end if;
  if v_inv.accepted_at is not null or v_inv.expires_at < now() then raise exception 'invitation_invalid'; end if;
  if lower(coalesce(v_email,'')) <> lower(v_inv.email) then raise exception 'invitation_email_mismatch'; end if;

  select workspace_type into v_workspace_type
  from public.workspaces where id=v_inv.workspace_id;
  if v_workspace_type <> 'ca' then raise exception 'ca_workspace_required'; end if;

  if exists (
    select 1 from public.workspace_members
    where workspace_id=v_inv.workspace_id and user_id=(select auth.uid())
  ) then raise exception 'already_member'; end if;

  perform public.enforce_ca_workspace_limits(v_inv.workspace_id,false,true);

  insert into public.workspace_members(workspace_id,user_id,role)
  values(v_inv.workspace_id,(select auth.uid()),'user');

  update public.workspace_invites
  set accepted_at=now()
  where id=v_inv.id and accepted_at is null;

  insert into public.audit_logs(workspace_id,actor_id,action,entity_type,entity_id,metadata)
  values(v_inv.workspace_id,(select auth.uid()),'workspace_invite_accepted','workspace_invite',v_inv.id,'{}'::jsonb);

  return v_inv.workspace_id;
end;
$$;

revoke execute on function public.accept_ca_invitation(text) from public, anon;
grant execute on function public.accept_ca_invitation(text) to authenticated;
