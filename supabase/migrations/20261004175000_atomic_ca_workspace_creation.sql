-- Record creation and its audit entry in one authenticated transaction.
-- app_role contains user/admin; ownership lives on workspaces.owner_id.
create or replace function public.create_ca_workspace(p_name text)
returns uuid language plpgsql security definer set search_path=public as $$
declare v_owner uuid:=auth.uid();v_workspace uuid;
begin
 if v_owner is null then raise exception 'authentication_required';end if;
 if p_name is null or length(trim(p_name))<2 or length(trim(p_name))>100 then raise exception 'invalid_workspace_name';end if;
 insert into public.workspaces(name,owner_id,workspace_type)
 values(trim(p_name),v_owner,'ca') returning id into v_workspace;
 insert into public.workspace_members(workspace_id,user_id,role)
 values(v_workspace,v_owner,'admin');
 insert into public.audit_logs(workspace_id,actor_id,action,entity_type,entity_id,metadata)
 values(v_workspace,v_owner,'ca_workspace_created','workspace',v_workspace,jsonb_build_object('name',trim(p_name)));
 return v_workspace;
end;$$;
revoke all on function public.create_ca_workspace(text) from public,anon;
grant execute on function public.create_ca_workspace(text) to authenticated;
