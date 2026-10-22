-- Manager-only team directory with a usable member identity.
create or replace function public.get_ca_team_directory(p_workspace_id uuid)
returns table(user_id uuid,email text,role public.app_role,client_id uuid,client_name text,created_at timestamptz)
language sql stable security definer set search_path=public,auth as $$
  select m.user_id,u.email,m.role,m.client_id,c.name,m.created_at
  from public.workspace_members m
  join auth.users u on u.id=m.user_id
  left join public.ca_clients c on c.id=m.client_id
  where m.workspace_id=p_workspace_id
    and exists(select 1 from public.workspaces w where w.id=p_workspace_id and w.workspace_type='ca')
    and public.is_ca_workspace_manager(p_workspace_id)
  order by m.created_at,m.user_id;
$$;
revoke all on function public.get_ca_team_directory(uuid) from public,anon;
grant execute on function public.get_ca_team_directory(uuid) to authenticated;
