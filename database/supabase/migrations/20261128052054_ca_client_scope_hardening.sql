-- A client-only membership must never confer CA-wide manager access.
-- Existing workspace owners and the explicit platform owner remain authorised.
create or replace function public.is_ca_workspace_manager(p_workspace_id uuid)
returns boolean language sql stable security definer set search_path to 'public'
as $function$
 select exists(select 1 from public.workspaces w where w.id=p_workspace_id and w.workspace_type='ca' and w.deleted_at is null
 and (public.is_admin() or w.owner_id=(select auth.uid()) or exists(select 1 from public.workspace_members wm where wm.workspace_id=w.id and wm.user_id=(select auth.uid()) and wm.role='admin' and wm.client_id is null and public.is_workspace_member(w.id))));
$function$;

alter table public.workspace_members add constraint workspace_members_client_not_admin
 check (role <> 'admin'::public.app_role or client_id is null);

-- Check caller scope before acquiring document locks. Client-only users can
-- attach only their own newly uploaded document to their own active client,
-- and only while their workspace membership is still effective.
create or replace function public.assign_ca_document_client(p_document_id uuid, p_client_id uuid)
returns void language plpgsql security definer set search_path to 'public'
as $function$
declare d public.documents%rowtype;
begin
 if auth.uid() is null then raise exception 'workspace_access_denied' using errcode='42501'; end if;
 select doc.* into d from public.documents doc join public.workspaces w on w.id=doc.workspace_id
 where doc.id=p_document_id and w.workspace_type='ca' and w.deleted_at is null
 and (public.is_ca_workspace_manager(doc.workspace_id) or (
   doc.uploaded_by=auth.uid() and doc.status='uploaded'
   and public.is_workspace_member(doc.workspace_id)
   and exists(select 1 from public.workspace_members m where m.workspace_id=doc.workspace_id and m.user_id=auth.uid() and m.client_id=p_client_id)))
 for update of doc;
 if d.id is null then raise exception 'workspace_access_denied' using errcode='42501'; end if;
 if not exists(select 1 from public.ca_clients c where c.id=p_client_id and c.workspace_id=d.workspace_id and c.status='active' and c.deletion_started_at is null) then raise exception 'client_not_found'; end if;
 insert into public.client_documents(document_id,client_id) values(p_document_id,p_client_id) on conflict do nothing;
end;
$function$;
