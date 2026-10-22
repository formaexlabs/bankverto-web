-- Explicit manager-controlled removal for ordinary CA workspace members.
create or replace function public.remove_ca_workspace_member(p_workspace_id uuid,p_user_id uuid)
returns void language plpgsql security definer set search_path=public as $$
declare v_role public.app_role; v_owner uuid;
begin
 if auth.uid() is null or not public.is_ca_workspace_manager(p_workspace_id) then raise exception 'workspace_manager_required'; end if;
 select owner_id into v_owner from public.workspaces where id=p_workspace_id and workspace_type='ca';
 if v_owner is null then raise exception 'ca_workspace_not_found'; end if;
 select role into v_role from public.workspace_members where workspace_id=p_workspace_id and user_id=p_user_id for update;
 if v_role is null then raise exception 'member_not_found'; end if;
 if p_user_id=v_owner or v_role='admin' then raise exception 'manager_removal_denied'; end if;
 delete from public.workspace_members where workspace_id=p_workspace_id and user_id=p_user_id and role='user';
 if not found then raise exception 'member_not_found'; end if;
end; $$;
revoke all on function public.remove_ca_workspace_member(uuid,uuid) from public,anon;
grant execute on function public.remove_ca_workspace_member(uuid,uuid) to authenticated;
