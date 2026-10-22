-- Repair accounts whose Personal workspace or owner membership is missing.
-- The unique index makes concurrent sign-ins idempotent.
create unique index if not exists workspaces_one_personal_per_owner
  on public.workspaces (owner_id) where workspace_type = 'personal';

create or replace function public.ensure_personal_workspace()
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_workspace uuid;
begin
  if v_user is null then
    raise exception 'authentication_required';
  end if;
  insert into public.workspaces (name, owner_id, workspace_type)
  values ('Personal', v_user, 'personal')
  on conflict (owner_id) where workspace_type = 'personal' do nothing;
  select id into v_workspace from public.workspaces
  where owner_id = v_user and workspace_type = 'personal'
  order by created_at asc limit 1;
  if v_workspace is null then
    raise exception 'personal_workspace_unavailable';
  end if;
  insert into public.workspace_members(workspace_id,user_id,role)
  values(v_workspace,v_user,'user')
  on conflict (workspace_id,user_id) do nothing;
  return v_workspace;
end;
$$;
revoke all on function public.ensure_personal_workspace() from public, anon;
grant execute on function public.ensure_personal_workspace() to authenticated;
