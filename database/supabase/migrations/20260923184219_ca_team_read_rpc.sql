create or replace function public.get_ca_team(p_workspace_id uuid)
returns table(user_id uuid, role public.app_role, client_id uuid, client_name text, created_at timestamptz)
language sql security definer set search_path=public as $$
 select m.user_id,m.role,m.client_id,c.name,m.created_at
 from public.workspace_members m left join public.ca_clients c on c.id=m.client_id
 where m.workspace_id=p_workspace_id;
$$;
revoke all on function public.get_ca_team(uuid) from public,anon,authenticated;
grant execute on function public.get_ca_team(uuid) to authenticated,service_role;
