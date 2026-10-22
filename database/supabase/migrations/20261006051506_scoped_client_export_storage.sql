-- Managers may remove a client export only after the scoped cascade is reserved.
-- Keep this cleanup on the authenticated session; no web service-role key needed.
create function public.can_remove_client_export(p_path text) returns boolean
language sql stable security definer set search_path=public as $$
 select auth.uid() is not null and exists(
  select 1 from public.exports e join public.ca_clients c on c.id=e.client_id and c.workspace_id=e.workspace_id
  where c.deletion_started_at is not null and e.status<>'processing'
   and public.is_ca_workspace_manager(e.workspace_id)
   and p_path=coalesce(e.storage_path,e.workspace_id::text||'/'||e.id::text||'/bankverto-export.'||e.format)
   and p_path like e.workspace_id::text||'/'||e.id::text||'/%'
 );
$$;
revoke all on function public.can_remove_client_export(text) from public,anon;
grant execute on function public.can_remove_client_export(text) to authenticated;
create policy client_export_cleanup_select on storage.objects for select to authenticated
 using(bucket_id='bankverto-exports' and public.can_remove_client_export(name));
create policy client_export_cleanup_delete on storage.objects for delete to authenticated
 using(bucket_id='bankverto-exports' and public.can_remove_client_export(name));
