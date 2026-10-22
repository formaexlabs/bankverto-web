drop policy if exists bank_statements_select on storage.objects;
drop policy if exists bank_statements_insert on storage.objects;
drop policy if exists bank_statements_delete on storage.objects;

create policy bank_statements_select on storage.objects for select to authenticated
using (
 bucket_id='bank-statements'
 and exists (
   select 1 from public.documents d
   where d.id=((storage.foldername(name))[2])::uuid
     and d.workspace_id=((storage.foldername(name))[1])::uuid
     and (
       (exists (select 1 from public.workspaces w join public.workspace_members wm on wm.workspace_id=w.id and wm.user_id=(select auth.uid()) where w.id=d.workspace_id and w.workspace_type='personal'))
       or public.can_access_ca_document(d.id)
       or public.is_admin()
     )
 )
);

create policy bank_statements_insert on storage.objects for insert to authenticated
with check (
 bucket_id='bank-statements'
 and exists (
   select 1 from public.documents d
   where d.id=((storage.foldername(name))[2])::uuid
     and d.workspace_id=((storage.foldername(name))[1])::uuid
     and (
       (exists (select 1 from public.workspaces w join public.workspace_members wm on wm.workspace_id=w.id and wm.user_id=(select auth.uid()) where w.id=d.workspace_id and w.workspace_type='personal'))
       or public.can_access_ca_document(d.id)
       or public.is_admin()
     )
 )
);

create policy bank_statements_delete on storage.objects for delete to authenticated
using (
 bucket_id='bank-statements'
 and exists (
   select 1 from public.documents d
   where d.id=((storage.foldername(name))[2])::uuid
     and d.workspace_id=((storage.foldername(name))[1])::uuid
     and (
       (exists (select 1 from public.workspaces w join public.workspace_members wm on wm.workspace_id=w.id and wm.user_id=(select auth.uid()) where w.id=d.workspace_id and w.workspace_type='personal'))
       or public.is_ca_workspace_manager(d.workspace_id)
       or public.is_admin()
     )
 )
);
