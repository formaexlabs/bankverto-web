-- Generated export downloads stay scoped to their requester and current access.
create or replace function public.can_download_transaction_export(p_path text)
returns boolean language sql stable security definer set search_path=public as $$
 select exists(
  select 1 from public.exports e join public.workspaces w on w.id=e.workspace_id
  where e.storage_path=p_path and e.requested_by=auth.uid() and e.status='completed'
   and e.expires_at>now()
   and (w.owner_id=auth.uid() or public.is_workspace_member(w.id))
 );
$$;
revoke all on function public.can_download_transaction_export(text) from public,anon;
grant execute on function public.can_download_transaction_export(text) to authenticated;
drop policy if exists exports_requester_download on storage.objects;
create policy exports_requester_download on storage.objects for select to authenticated
 using(bucket_id='bankverto-exports' and public.can_download_transaction_export(name));

create or replace function public.fail_transaction_export_dispatch(p_export_id uuid)
returns boolean language plpgsql security definer set search_path=public as $$
declare changed integer;
begin
 if auth.uid() is null then return false; end if;
 update public.exports set status='failed',error_code='export_dispatch_unavailable'
  where id=p_export_id and requested_by=auth.uid() and status='queued' and attempts=0 and worker_id is null;
 get diagnostics changed=row_count;
 return changed=1;
end; $$;
revoke all on function public.fail_transaction_export_dispatch(uuid) from public,anon;
grant execute on function public.fail_transaction_export_dispatch(uuid) to authenticated;
