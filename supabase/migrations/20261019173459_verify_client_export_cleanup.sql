-- Client deletion must not accept a forged physical-file cleanup receipt.
CREATE OR REPLACE FUNCTION public.finish_ca_client_deletion(p_workspace uuid, p_client uuid, p_removed_exports uuid[] DEFAULT '{}'::uuid[])
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare c public.ca_clients%rowtype;v_remaining integer;v_shared uuid[];
begin
 if auth.uid() is null or not public.is_ca_workspace_manager(p_workspace) or not exists(select 1 from public.workspaces where id=p_workspace and workspace_type='ca') then raise exception 'workspace_manager_required' using errcode='42501'; end if;
 perform pg_advisory_xact_lock(hashtextextended(p_workspace::text,915));
 select * into c from public.ca_clients where id=p_client and workspace_id=p_workspace for update;
 if c.id is null then return jsonb_build_object('deleted',true,'alreadyDeleted',true); end if;
 if c.deletion_started_at is null then raise exception 'client_deletion_not_started'; end if;
 -- Keep the recovery record until Storage confirms the object is absent.
 if exists(
  select 1 from public.exports e join storage.objects o
   on o.bucket_id='bankverto-exports'
   and o.name=coalesce(e.storage_path,e.workspace_id::text||'/'||e.id::text||'/bankverto-export.'||e.format)
  where e.workspace_id=p_workspace and e.client_id=c.id and e.id=any(p_removed_exports)
 ) then raise exception 'client_storage_cleanup_required'; end if;
 delete from public.exports where id=any(p_removed_exports) and client_id=c.id and workspace_id=p_workspace and status<>'processing';
 select count(*) into v_remaining from public.client_documents link join public.documents doc on doc.id=link.document_id
 where link.client_id=c.id and doc.workspace_id=p_workspace and not exists(select 1 from public.client_documents other where other.document_id=link.document_id and other.client_id<>c.id);
 v_remaining:=v_remaining+(select count(*) from public.exports where client_id=c.id and workspace_id=p_workspace);
 if v_remaining>0 then return jsonb_build_object('deleted',false,'pending',true,'remaining',v_remaining); end if;
 select coalesce(array_agg(document_id),'{}') into v_shared from public.client_documents where client_id=c.id;
 -- Shared sources stay with the remaining clients. Client-scoped portal seats,
 -- reopened review history, retired request history and export snapshots go.
 delete from public.client_documents where client_id=c.id;
 delete from public.workspace_members where client_id=c.id and workspace_id=p_workspace and role<>'admin';
 delete from public.review_periods where client_id=c.id and workspace_id=p_workspace and reopened_at is not null;
 delete from public.ca_document_requests where client_id=c.id and workspace_id=p_workspace;
 delete from public.ca_clients where id=c.id and workspace_id=p_workspace;
 update public.documents doc set deletion_in_progress=false where doc.id=any(v_shared) and not exists(
  select 1 from public.client_documents link join public.ca_clients other on other.id=link.client_id where link.document_id=doc.id and other.deletion_started_at is not null);
 insert into public.audit_logs(workspace_id,actor_id,action,entity_type,entity_id,metadata)
 values(p_workspace,auth.uid(),'client_deleted','ca_client',c.id,jsonb_build_object('included_statements',true,'shared_statements_kept',cardinality(v_shared)));
 return jsonb_build_object('deleted',true,'sharedStatementsKept',cardinality(v_shared));
end; $function$;

revoke all on function public.finish_ca_client_deletion(uuid,uuid,uuid[]) from public,anon;
grant execute on function public.finish_ca_client_deletion(uuid,uuid,uuid[]) to authenticated;
